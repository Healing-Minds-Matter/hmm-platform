'use server'

import { revalidatePath } from 'next/cache'
import { loginPath } from '@/lib/login-redirect.server'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { writeAuditLog } from '@/lib/audit'
import { requireRole, type Caller } from '@/lib/auth/guards.server'
import { invalid, type FieldErrors } from '@/lib/form-errors'
import { readCsvUpload } from '@/lib/csv'
import { batchLines, bulkIntent, type BulkUploadState } from '@/lib/bulk-upload'
import { dbErrorState, logDbError } from '@/lib/db-errors'
import { normaliseDistrict } from '@/lib/districts'
import {
  createClubsFromCsv,
  describeClubInsertError,
  findClubConflict,
  validateClubContact,
  validateClubFields,
  clubConflictField,
  type ClubField,
  type ClubFields,
  type ExistingClub,
} from '@/lib/club-rules'

async function getActorId() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  return user?.id
}

export type ClubFormValues = {
  club_code: string
  name: string
  location: string
  district: string
  description: string
  contact_email: string
  contact_phone: string
}

export type ClubActionState = { error?: string; fieldErrors?: FieldErrors; success?: boolean; values?: ClubFormValues } | null

export async function createClubAction(
  _prev: ClubActionState,
  formData: FormData
): Promise<ClubActionState> {
  const clubCode   = (formData.get('club_code')   as string | null)?.trim()
  const name       = (formData.get('name')         as string | null)?.trim()
  const location   = (formData.get('location')     as string | null)?.trim()
  const district   = (formData.get('district')     as string | null)?.trim()
  const description = (formData.get('description') as string | null)?.trim() || null
  const contactEmail = (formData.get('contact_email') as string | null)?.trim() || null
  const contactPhone = (formData.get('contact_phone') as string | null)?.trim() || null

  // React resets a form after its action finishes — even when the action
  // returns an error — so every error hands the entered values back for the
  // form to re-fill, instead of wiping everything over one bad field.
  const values: ClubFormValues = {
    club_code: clubCode ?? '',
    name: name ?? '',
    location: location ?? '',
    district: district ?? '',
    description: description ?? '',
    contact_email: contactEmail ?? '',
    contact_phone: contactPhone ?? '',
  }
  // field = the input the error belongs to, shown next to it (sheet row 32).
  const fail = (error: string, field?: ClubField | null): ClubActionState =>
    ({ error, values, ...(field ? { fieldErrors: { [field]: error } } : {}) })

  // Same rules as the bulk upload below — see lib/club-rules.ts.
  const checked = validateClubFields({
    name, code: clubCode, address: location, district, contactEmail, contactPhone, description,
  })
  if ('error' in checked) return fail(checked.error, checked.field)
  const fields = checked.club

  // Release step 20: the shared guard first (signed in, active, Super Admin).
  // RLS also limits club inserts to Super Admins.
  const caller = await superAdminOrError('Only Super Admins can add clubs.')
  if ('error' in caller) return fail(caller.error)
  const { supabase } = caller

  const conflict = findClubConflict(fields, await listExistingClubs(supabase))
  if (conflict) return fail(conflict, clubConflictField(conflict))

  const inserted = await insertClub(supabase, fields, caller.id)
  if ('error' in inserted) return fail(inserted.error, clubConflictField(inserted.error))

  await logClubCreated(caller.id, inserted.id, fields)

  // Without this the list kept its cached render, so the new club only
  // appeared after a manual refresh (every other create action does this).
  revalidatePath('/super-admin/clubs')
  return { success: true }
}

type ServerClient = Awaited<ReturnType<typeof createClient>>

async function listExistingClubs(supabase: ServerClient): Promise<ExistingClub[]> {
  const { data } = await supabase.from('clubs').select('name, club_code')
  return data ?? []
}

async function insertClub(
  supabase: ServerClient,
  fields: ClubFields,
  actorId: string
): Promise<{ id: string } | { error: string }> {
  const { data, error } = await supabase
    .from('clubs')
    .insert({ ...fields, created_by: actorId })
    .select('id')
    .single()
  if (error || !data) return { error: describeClubInsertError(error ?? { message: '' }, fields) }
  return { id: data.id as string }
}

async function logClubCreated(actorId: string, clubId: string, fields: ClubFields, extra?: Record<string, unknown>) {
  await writeAuditLog({
    actorId,
    action: 'club.created',
    entityType: 'club',
    entityId: clubId,
    details: { club_code: fields.club_code, name: fields.name, district: fields.district, ...extra },
  })
}

// Bulk CSV upload of clubs — Super Admin only. The role is checked here, not
// just by hiding the tab: server actions can be called directly, so the
// UI alone isn't a guard (RLS also limits club inserts to Super Admins).
// Two steps (see lib/bulk-upload.ts): intent=check previews, intent=save
// re-checks and creates the rows that pass.
export async function createClubsBulkAction(
  _prev: BulkUploadState,
  formData: FormData
): Promise<BulkUploadState> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(await loginPath())

  const { data: caller } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (caller?.role !== 'super_admin') return { error: 'Only Super Admins can add clubs.' }

  const upload = await readCsvUpload(formData.get('csv_file') as File | null)
  if ('error' in upload) return { error: upload.error }

  const intent = bulkIntent(formData)
  const outcome = await createClubsFromCsv(upload, {
    existingClubs: await listExistingClubs(supabase),
    insertClub: fields => insertClub(supabase, fields, user.id),
    onCreated: (id, fields) => logClubCreated(user.id, id, fields, { source: 'bulk_csv' }),
  }, intent, batchLines(formData))
  if ('error' in outcome) return { error: outcome.error }

  if (outcome.results.some(r => r.status === 'created')) revalidatePath('/super-admin/clubs')
  return { intent, results: outcome.results }
}

export async function updateClubAction(
  _prev: ClubActionState,
  formData: FormData
): Promise<ClubActionState> {
  const clubId     = formData.get('club_id')    as string
  const name       = (formData.get('name')      as string | null)?.trim()
  const location   = (formData.get('location')  as string | null)?.trim()
  const districtInput = (formData.get('district') as string | null)?.trim() || null
  const description = (formData.get('description') as string | null)?.trim() || null
  const contactEmail = (formData.get('contact_email') as string | null)?.trim() || null
  const contactPhone = (formData.get('contact_phone') as string | null)?.trim() || null

  if (!name)     return invalid('name', 'Club name is required.')
  if (!location) return invalid('location', 'Location is required.')
  // Optional when editing (clubs made before districts existed may not have
  // one yet), but it must be one of the list when given.
  const district = districtInput === null ? null : normaliseDistrict(districtInput)
  if (districtInput !== null && !district) return invalid('district', 'Choose one of the 25 Sri Lanka districts or Maldives.')
  // HMM-147: the same email and phone checks as creating a club.
  const contact = validateClubContact(contactEmail, contactPhone)
  if ('error' in contact) return invalid(contact.field, contact.error)

  // Release step 20: the shared guard first (signed in, active, Super Admin).
  const caller = await superAdminOrError('Only Super Admins can edit clubs.')
  if ('error' in caller) return { error: caller.error }

  const { data: updated, error } = await caller.supabase
    .from('clubs')
    .update({ name, location, district, description, contact_email: contact.contact_email, contact_phone: contact.contact_phone })
    .eq('id', clubId)
    .select('id')

  if (error) {
    if (error.code === '23505') return invalid('name', 'A club with that name already exists.')
    logDbError('updateClubAction', error)
    return dbErrorState(error, { fallback: 'The club could not be saved. Please try again.' })
  }
  // The database saves nothing (and says nothing) when the club doesn't exist
  // or the caller may not change it: don't report success or write an audit
  // entry for a change that didn't happen.
  if (!updated || updated.length === 0) return { error: 'Club not found.' }

  await writeAuditLog({
    actorId: caller.id,
    action: 'club.updated',
    entityType: 'club',
    entityId: clubId,
    details: { name, location, district },
  })

  revalidatePath(`/super-admin/clubs/${clubId}`)
  revalidatePath('/super-admin/clubs')
  return { success: true }
}

export type ClubStatusResult = { success: true } | { error: string } | undefined

// Review Finding 6: one database call (set_club_active) changes the club, its
// members (the existing trigger ends their sessions), their delegations and
// the audit log together, in one transaction — a failure part-way leaves
// nothing changed. The database checks the caller again (active Super Admin)
// and records them as the actor.
async function setClubActive(formData: FormData, active: boolean): Promise<ClubStatusResult> {
  const clubId = formData.get('club_id')

  const caller = await requireSuperAdminForClubs()
  if (!caller) return { error: 'Only Super Admins can change a club’s status.' }
  if (typeof clubId !== 'string' || !UUID_RE.test(clubId)) return { error: 'Club not found.' }

  const { error } = await caller.supabase.rpc('set_club_active', { p_club_id: clubId, p_active: active })
  if (error) {
    if (error.code === 'P0002') return { error: 'Club not found.' }
    return { error: active ? 'The club couldn’t be reactivated. Nothing was changed — please try again.' : 'The club couldn’t be deactivated. Nothing was changed — please try again.' }
  }

  revalidatePath(`/super-admin/clubs/${clubId}`)
  revalidatePath('/super-admin/clubs')
  return { success: true }
}

export async function deactivateClubAction(formData: FormData): Promise<ClubStatusResult> {
  return setClubActive(formData, false)
}

export async function reactivateClubAction(formData: FormData): Promise<ClubStatusResult> {
  return setClubActive(formData, true)
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** For actions that return a message: the caller, or the guard's message. */
async function superAdminOrError(message: string): Promise<Caller | { error: string }> {
  const guard = await requireRole(['super_admin'], message)
  if (guard.ok) return guard.caller
  if (guard.reason === 'unauthenticated') redirect(await loginPath())
  return { error: guard.message }
}

async function requireSuperAdminForClubs() {
  const guard = await requireRole(['super_admin'])
  if (!guard.ok) {
    if (guard.reason === 'unauthenticated') redirect(await loginPath())
    return null
  }
  return guard.caller
}
