'use server'

// Official certificates on profiles (Epic 10, Stories 10.5–10.8, 10.10).
// Rows are written with the signed-in user's own client, so the database's
// rules (cert_can, cert_in_scope, triggers) decide what is allowed and who is
// notified. Attachments go into the private 'certification-files' bucket via
// the admin client, but only after the database has said this user may add
// or edit that person's certificates (and, for a file, manage attachments);
// a failed save deletes the file again.

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireUser } from '@/lib/auth/guards.server'
import { todayDateString } from '@/lib/org-date'
import { TYPE_COLUMNS, formatCertDate, type CertificationTypeRow } from '@/lib/certification-types'
import { currentDesignVersions, issueCertificatePdf } from '@/lib/certificate-issue.server'
import { ATTACHMENT_CONTENT_TYPES, attachmentContentError, checkAttachment, describeCertError, validateAward, validateRemoval, type CertificateFormat } from '@/lib/certificates'
import { signAttachmentUpload, verifyUploadedAttachment, type AttachmentMeta } from '@/lib/certificate-attachment.server'

type ServerClient = Awaited<ReturnType<typeof createClient>>

export type CertActionState = { error?: string; success?: boolean; message?: string } | null

// Release step 20: the shared guard (signed in, active, not waiting to replace
// a temporary password) runs before the database is asked. The database still
// decides permission and scope for the row itself (RLS).
async function signedInClient(): Promise<ServerClient | { error: string }> {
  const guard = await requireUser()
  return guard.ok ? guard.caller.supabase : { error: guard.message }
}

const BUCKET = 'certification-files'
const PDF_BATCH = 4   // certificate PDFs drawn at once when adding to several people
const str = (formData: FormData, key: string) => ((formData.get(key) as string | null) ?? '').trim()
const UUID_RE = /^[0-9a-f-]{36}$/i

function revalidateProfiles() {
  // Certificates show on several profile pages and lists; refresh them all.
  revalidatePath('/super-admin/gatekeepers', 'layout')
  revalidatePath('/super-admin/champions', 'layout')
  revalidatePath('/champion/gatekeepers', 'layout')
  revalidatePath('/super-admin/certifications', 'layout')
}

async function can(supabase: ServerClient, permission: string, holderId: string): Promise<boolean> {
  const [{ data: ok }, { data: inScope }] = await Promise.all([
    supabase.rpc('cert_can', { p_permission: permission }),
    supabase.rpc('cert_in_scope', { p_holder: holderId }),
  ])
  return ok === true && inScope === true
}

// Story 10.15 Sc01: uploading or replacing an official certificate's attachment
// needs "Manage certificate attachments" as well as Add / Edit official
// certificates. Club scope is already checked by can(). The database refuses
// it too (trg_certificates_attachments). Self-reported uploads (the holder's
// own, from the app) follow certifications.self.manage instead.
const ATTACHMENTS_PERMISSION = 'certifications.attachments.manage'
const NO_ATTACHMENT_PERMISSION = 'You don’t have permission to add or replace certificate attachments. Save it without a file, or ask a Super Admin.'

function sendsAttachment(formData: FormData): boolean {
  const file = formData.get('attachment')
  return !!str(formData, 'attachment_path') || !!checkAttachment(file && typeof file === 'object' ? file as File : null)
}

async function canManageAttachments(supabase: ServerClient): Promise<boolean> {
  const { data } = await supabase.rpc('cert_can', { p_permission: ATTACHMENTS_PERMISSION })
  return data === true
}

// Date achieved of each person's current certificate of a type.
// HMM-634: read with the admin client, because adding needs it even when the
// user may add certificates but not view them (the database only shows a
// Champion certificates with "View certification journeys"). Callers ask only
// after checking the user may add certificates; only the date is used.
async function currentAchievedOn(holderIds: string[], typeId: string): Promise<Map<string, string>> {
  const { data } = await createAdminClient().from('certificate_statuses').select('holder_id, achieved_on').eq('type_id', typeId).eq('is_current', true).in('holder_id', holderIds)
  return new Map((data ?? []).map(r => [r.holder_id as string, r.achieved_on as string]))
}

type NewCertificate = {
  holder_id: string; type_id: string; achieved_on: string; format: CertificateFormat
  attachment_path?: string | null; design_version?: number | null
}

// HMM-634: saves a certificate with the user's own client (the database's
// rules decide), without reading the row back: reading it back is refused to
// someone who may add but not view certificates. The id is chosen here; the
// number the database gave it is read with the admin client once the save
// went through.
async function insertCertificate(supabase: ServerClient, row: NewCertificate):
  Promise<{ id: string; certificate_number: string | null; error?: undefined } | { error: { code?: string; message?: string } | null }> {
  const id = crypto.randomUUID()
  const { error } = await supabase.from('certificates').insert({ id, ...row })
  if (error) return { error }
  if (row.design_version == null) return { id, certificate_number: null }
  const { data } = await createAdminClient().from('certificates').select('certificate_number').eq('id', id).maybeSingle()
  return { id, certificate_number: (data?.certificate_number as string | null | undefined) ?? null }
}

async function loadType(supabase: ServerClient, id: string): Promise<CertificationTypeRow | null> {
  if (!UUID_RE.test(id)) return null
  const { data } = await supabase.from('certification_type_statuses').select(TYPE_COLUMNS).eq('id', id).maybeSingle()
  return (data as CertificationTypeRow | null) ?? null
}

// Uploads the form's attachment (if any). Returns the stored path, null for no file, or an error.
async function uploadAttachment(formData: FormData, holderId: string): Promise<{ path: string | null } | { error: string }> {
  // HMM-559: the browser already uploaded it (any size up to 10 MB).
  const uploadedPath = str(formData, 'attachment_path')
  if (uploadedPath) return verifyUploadedAttachment(uploadedPath, `certificates/${holderId}`)
  const file = formData.get('attachment') as File | null
  const checked = checkAttachment(file && typeof file === 'object' ? file : null)
  if (!checked) return { path: null }
  if ('error' in checked) return checked
  // A server action's File has to become a Buffer for storage uploads (see actions/resources.ts).
  const bytes = Buffer.from(await file!.arrayBuffer())
  const badContent = attachmentContentError(bytes, checked.ext)
  if (badContent) return { error: badContent }
  const path = `certificates/${holderId}/${crypto.randomUUID()}.${checked.ext}`
  const admin = createAdminClient()
  const { error } = await admin.storage.from(BUCKET).upload(path, bytes, {
    contentType: ATTACHMENT_CONTENT_TYPES[checked.ext],
  })
  if (error) return { error: 'The attachment couldn’t be uploaded. Please try again.' }
  return { path }
}

// HMM-559: a one-time upload address for an official certificate's file.
// The same checks as saving: allowed to add or edit this person's
// certificates, and to manage attachments.
export async function startCertificateAttachmentUploadAction(
  target: { holderId?: string; certificateId?: string },
  meta: AttachmentMeta,
): Promise<{ path: string; token: string } | { error: string }> {
  const supabase = await createClient()
  let holderId = target.holderId ?? ''
  let permission = 'certifications.award'
  if (target.certificateId) {
    if (!UUID_RE.test(target.certificateId)) return { error: 'Certificate not found.' }
    const { data: cert } = await supabase.from('certificate_statuses').select('holder_id').eq('id', target.certificateId).maybeSingle()
    if (!cert) return { error: 'Certificate not found.' }
    holderId = cert.holder_id as string
    permission = 'certifications.official.edit'
  }
  if (!UUID_RE.test(holderId)) return { error: 'Person not found.' }
  if (!(await can(supabase, permission, holderId))) return { error: 'You don’t have permission to change this person’s certificates.' }
  if (!(await canManageAttachments(supabase))) return { error: NO_ATTACHMENT_PERMISSION }
  return signAttachmentUpload(`certificates/${holderId}`, meta)
}

async function deleteFile(path: string | null) {
  if (path) await createAdminClient().storage.from(BUCKET).remove([path])
}

// Digital or Both generates the certificate PDF from the type's current design (Story 10.5 Sc04);
// without a design, a certificate can only be recorded as physical (Story 10.4 Sc02).
// Used by adding one certificate and by adding to several people (Sc07: same rules).
async function designVersionFor(type: Pick<CertificationTypeRow, 'id' | 'name'>, format: string): Promise<{ version: number | null } | { error: string }> {
  if (format === 'physical') return { version: null }
  const version = (await currentDesignVersions([type.id]))[type.id] ?? null
  if (!version) return { error: `${type.name} has no digital certificate design yet, so it can only be recorded as physical.` }
  return { version }
}

// ── Add / renew ──────────────────────────────────────────────────────────────
// A renewal is an ordinary new certificate of the same type with a later date;
// the database works out that it's a renewal (audit + notification).
export async function addCertificateAction(_prev: CertActionState, formData: FormData): Promise<CertActionState> {
  const holderId = str(formData, 'holder_id')
  const renewsId = str(formData, 'renews_id')
  const supabase = await createClient()
  if (!UUID_RE.test(holderId)) return { error: 'Person not found.' }
  if (!(await can(supabase, 'certifications.award', holderId))) return { error: 'You don’t have permission to add certificates for this person.' }
  if (sendsAttachment(formData) && !(await canManageAttachments(supabase))) return { error: NO_ATTACHMENT_PERMISSION }

  let typeId = str(formData, 'type_id')
  if (renewsId) {
    const { data: old } = await supabase.from('certificate_statuses').select('type_id, holder_id, is_current').eq('id', renewsId).maybeSingle()
    if (!old || old.holder_id !== holderId) return { error: 'Certificate not found.' }
    if (!old.is_current) return { error: 'This certificate has already been renewed.' }
    typeId = old.type_id
  }
  const type = await loadType(supabase, typeId)
  // Adding a type the person already holds renews it (Story 10.5 Sc06), so the date must follow the current one.
  const previous = type ? (await currentAchievedOn([holderId], type.id)).get(holderId) ?? null : null
  const renewal = !!previous
  const achievedOn = str(formData, 'achieved_on')
  const format = str(formData, 'format') || 'physical'
  const invalid = validateAward({ achievedOn, format }, type, todayDateString(), previous)
  if (invalid) return { error: invalid }
  const digital = format !== 'physical'
  const design = await designVersionFor(type!, format)
  if ('error' in design) return { error: design.error }
  const designVersion = design.version

  const uploaded = await uploadAttachment(formData, holderId)
  if ('error' in uploaded) return { error: uploaded.error }

  const inserted = await insertCertificate(supabase, {
    holder_id: holderId, type_id: typeId, achieved_on: achievedOn, format: format as CertificateFormat, attachment_path: uploaded.path,
    design_version: designVersion,
  })
  if (inserted.error !== undefined) {
    await deleteFile(uploaded.path)
    return { error: describeCertError(inserted.error) }
  }
  revalidateProfiles()
  const done = renewal ? `${type!.name} renewed.` : `${type!.name} added.`
  if (digital) {
    const issued = await issueCertificatePdf(inserted.id)
    if ('error' in issued) {
      return { success: true, message: `${done} Certificate ${inserted.certificate_number} was numbered, but its PDF couldn’t be made (${issued.error}) Use Edit → re-issue the PDF to try again.` }
    }
    return { success: true, message: `${done} Digital certificate ${inserted.certificate_number} is ready.` }
  }
  return { success: true, message: done }
}

// ── Edit (Story 10.6) ────────────────────────────────────────────────────────
export async function editCertificateAction(_prev: CertActionState, formData: FormData): Promise<CertActionState> {
  const id = str(formData, 'certificate_id')
  const reason = str(formData, 'reason')
  const supabase = await createClient()
  const { data: cert } = UUID_RE.test(id)
    ? await supabase.from('certificate_statuses').select('holder_id, type_id, achieved_on, format, attachment_path, removed_at, certificate_number, design_version').eq('id', id).maybeSingle()
    : { data: null }
  if (!cert) return { error: 'Certificate not found.' }
  if (cert.removed_at) return { error: 'A removed certificate can’t be edited.' }
  if (!(await can(supabase, 'certifications.official.edit', cert.holder_id))) return { error: 'You don’t have permission to edit this certificate.' }
  if (sendsAttachment(formData) && !(await canManageAttachments(supabase))) return { error: NO_ATTACHMENT_PERMISSION }

  const type = await loadType(supabase, cert.type_id)
  const achievedOn = str(formData, 'achieved_on')
  const format = str(formData, 'format')
  // A retired type can still have its certificates corrected, so check the date rules as if it were active.
  // Corrections aren't new awards, so the programme's Offered until doesn't apply.
  const invalid = validateAward({ achievedOn, format }, type && { ...type, status: 'active' }, todayDateString(), null, { edit: true })
  if (invalid) return { error: invalid }
  if (!reason) return { error: 'Give a reason for the change. The person will see it.' }

  // The PDF (Story 10.6 Sc03): 'keep' it, or re-issue it with the 'original' design version or the
  // 'current' one. A certificate with no PDF yet that becomes Digital or Both gets one from the current design.
  const pdfChoice = str(formData, 'pdf') || 'keep'
  const hasNumber = !!cert.certificate_number
  const needsFirstPdf = !hasNumber && format !== 'physical'
  let designVersion: number | null = null
  if (needsFirstPdf || (hasNumber && pdfChoice === 'current')) {
    designVersion = (await currentDesignVersions([cert.type_id]))[cert.type_id] ?? null
    if (!designVersion) return { error: `${type?.name ?? 'This type'} has no digital certificate design yet, so it can only be recorded as physical.` }
  } else if (hasNumber && pdfChoice === 'original') {
    designVersion = cert.design_version
  }
  const reissue = designVersion != null

  const hasFile = sendsAttachment(formData)
  if (achievedOn === cert.achieved_on && format === cert.format && !hasFile && !reissue) return { error: 'Nothing has changed.' }

  const uploaded = await uploadAttachment(formData, cert.holder_id)
  if ('error' in uploaded) return { error: uploaded.error }

  const { error } = await supabase.rpc('edit_certificate', {
    p_id: id, p_achieved_on: achievedOn, p_format: format, p_attachment_path: uploaded.path,
    p_reissue: reissue, p_design_version: designVersion, p_reason: reason,
  })
  if (error) {
    await deleteFile(uploaded.path)
    return { error: describeCertError(error) }
  }
  // The old attachment is kept: earlier versions of a certificate stay part of its history.
  revalidateProfiles()
  if (reissue) {
    const issued = await issueCertificatePdf(id)
    if ('error' in issued) return { success: true, message: `Certificate updated, but its PDF couldn’t be made (${issued.error}) Try re-issuing it again.` }
    return { success: true, message: needsFirstPdf ? 'Certificate updated and its digital certificate generated.' : 'Certificate updated and its PDF re-issued.' }
  }
  return { success: true, message: 'Certificate updated.' }
}

// A short-lived link to an issued certificate's PDF (Story 10.6 Sc01). The
// user's own client must be able to see the certificate; only then is it signed.
export async function certificatePdfLinkAction(certificateId: string): Promise<string | null> {
  if (!UUID_RE.test(certificateId)) return null
  const supabase = await createClient()
  const { data } = await supabase.from('certificates').select('pdf_path').eq('id', certificateId).maybeSingle()
  if (!data?.pdf_path) return null
  const { data: signed } = await createAdminClient().storage.from(BUCKET).createSignedUrl(data.pdf_path, 300)
  return signed?.signedUrl ?? null
}

// ── Remove (Story 10.7) and undo (Story 10.8) ────────────────────────────────
export async function removeCertificateAction(_prev: CertActionState, formData: FormData): Promise<CertActionState> {
  const id = str(formData, 'certificate_id')
  const category = str(formData, 'category')
  const reason = str(formData, 'reason')
  const invalid = validateRemoval(category, reason)
  if (invalid) return { error: invalid }
  const supabase = await signedInClient()
  if ('error' in supabase) return { error: supabase.error }
  const { error } = await supabase.rpc('remove_certificate', { p_id: id, p_category: category, p_reason: reason })
  if (error) return { error: describeCertError(error) }
  revalidateProfiles()
  return { success: true, message: 'Certificate removed.' }
}

export async function restoreCertificateAction(_prev: CertActionState, formData: FormData): Promise<CertActionState> {
  const supabase = await signedInClient()
  if ('error' in supabase) return { error: supabase.error }
  const { error } = await supabase.rpc('restore_certificate', { p_id: str(formData, 'certificate_id') })
  if (error) return { error: describeCertError(error) }
  revalidateProfiles()
  return { success: true, message: 'Removal undone.' }
}

// ── Add to several people (Story 10.5 Sc06) ──────────────────────────────────
// One type and date for everyone selected. Each person is added on their own,
// so one refusal (e.g. a later certificate already on record) doesn't stop the rest.
// Someone who already holds the type gets it renewed, as in Story 10.5 Sc06.
export type BulkAwardState = { error?: string; done?: { name: string; ok: boolean; note?: string }[] } | null

export async function addCertificateToManyAction(_prev: BulkAwardState, formData: FormData): Promise<BulkAwardState> {
  const holderIds = [...new Set(formData.getAll('holder_ids').map(String).filter(id => UUID_RE.test(id)))]
  if (!holderIds.length) return { error: 'Select at least one person.' }
  if (holderIds.length > 200) return { error: 'Select at most 200 people at a time.' }
  const supabase = await signedInClient()
  if ('error' in supabase) return { error: supabase.error }
  const type = await loadType(supabase, str(formData, 'type_id'))
  const achievedOn = str(formData, 'achieved_on')
  const format = str(formData, 'format') || 'physical'
  const invalid = validateAward({ achievedOn, format }, type, todayDateString())
  if (invalid) return { error: invalid }
  const { data: allowed } = await supabase.rpc('cert_can', { p_permission: 'certifications.award' })
  if (allowed !== true) return { error: 'You don’t have permission to add certificates.' }
  // HMM-538: Digital or Both follows the single award's rules (Story 10.5 Sc04, Sc07):
  // the type's current design version is saved with each certificate, so the database
  // numbers it, and its PDF is made below. The database also refuses a design version
  // without this permission; asking once here gives one message instead of one per person.
  const digital = format !== 'physical'
  const design = await designVersionFor(type!, format)
  if ('error' in design) return { error: design.error }
  if (digital) {
    const { data: mayGenerate } = await supabase.rpc('cert_can', { p_permission: 'certifications.digital.generate' })
    if (mayGenerate !== true) return { error: 'You don’t have permission to generate digital certificates.' }
  }

  const [{ data: people }, previous] = await Promise.all([
    supabase.from('profiles').select('id, full_name').in('id', holderIds),
    currentAchievedOn(holderIds, type!.id),
  ])
  const names = new Map((people ?? []).map(p => [p.id, p.full_name as string]))

  const done: NonNullable<BulkAwardState>['done'] = []
  const issued: { row: number; id: string; number: string | null; renewed: boolean }[] = []
  for (const id of holderIds) {
    const name = names.get(id) ?? 'Unknown person'
    // Release step 20: the same per-person check as adding one certificate
    // (a Champion only for their own club's people). RLS refuses it too.
    // Checked first, so nothing about someone out of scope is reported.
    const { data: inScope } = await supabase.rpc('cert_in_scope', { p_holder: id })
    if (inScope !== true) { done.push({ name, ok: false, note: 'You can’t add certificates for this person.' }); continue }
    const prev = previous.get(id)
    if (prev && achievedOn <= prev) { done.push({ name, ok: false, note: `Already has ${type!.name} from ${formatCertDate(prev)}` }); continue }
    if (!digital) {
      const { error } = await supabase.from('certificates').insert({ holder_id: id, type_id: type!.id, achieved_on: achievedOn, format: format as CertificateFormat })
      done.push(error ? { name, ok: false, note: describeCertError(error) } : { name, ok: true, note: prev ? 'Renewed' : undefined })
      continue
    }
    const inserted = await insertCertificate(supabase, {
      holder_id: id, type_id: type!.id, achieved_on: achievedOn, format: format as CertificateFormat, design_version: design.version,
    })
    if (inserted.error !== undefined) { done.push({ name, ok: false, note: describeCertError(inserted.error) }); continue }
    issued.push({ row: done.length, id: inserted.id, number: inserted.certificate_number, renewed: !!prev })
    done.push({ name, ok: true })
  }
  if (done.some(d => d.ok)) revalidateProfiles()

  // The PDFs, a few at a time so a large session stays inside the request's time.
  // A failed PDF leaves the certificate saved and numbered, as with a single award.
  for (let i = 0; i < issued.length; i += PDF_BATCH) {
    await Promise.all(issued.slice(i, i + PDF_BATCH).map(async c => {
      const pdf = await issueCertificatePdf(c.id)
      const lead = c.renewed ? 'Renewed · ' : ''
      done[c.row].note = 'error' in pdf
        ? `${lead}Certificate ${c.number} was numbered, but its PDF couldn’t be made. Use Edit → re-issue the PDF.`
        : `${lead}Certificate ${c.number}`
    }))
  }
  return { done }
}

// ── Attachments ──────────────────────────────────────────────────────────────
// A short-lived link to a certificate's attachment. Review Finding 13h: the
// browser names the certificate, never the file — the path is read from the
// certificate row the user can see (RLS), and signed with the user's own
// client, so storage checks again that the file is in that holder's folder.
export async function attachmentLinkAction(kind: 'official' | 'self', certificateId: string): Promise<string | null> {
  if (!UUID_RE.test(certificateId) || (kind !== 'official' && kind !== 'self')) return null
  const supabase = await createClient()
  const table = kind === 'official' ? 'certificates' : 'self_reported_certificates'
  const { data: row } = await supabase.from(table).select('attachment_path').eq('id', certificateId).maybeSingle()
  const path = (row as { attachment_path: string | null } | null)?.attachment_path
  if (!path) return null
  const { data } = await supabase.storage.from(BUCKET).createSignedUrl(path, 300)
  return data?.signedUrl ?? null
}

// ── Notifications (Story 10.12) ──────────────────────────────────────────────
export async function markNotificationsReadAction(ids: string[]): Promise<void> {
  const clean = ids.filter(id => UUID_RE.test(id))
  if (!clean.length) return
  const supabase = await createClient()
  await supabase.from('notifications').update({ read_at: new Date().toISOString() }).in('id', clean).is('read_at', null)
}
