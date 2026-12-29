'use server'

import { clubMoveError } from '@/lib/club-move.server'
import { revalidatePath } from 'next/cache'
import { loginPath } from '@/lib/login-redirect.server'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { writeAuditLog } from '@/lib/audit'
import { invalid, type FieldErrors } from '@/lib/form-errors'
import { createAuthAccount } from '@/lib/create-invited-user'
import { hasSignedIn, issueAccountSetupInvite } from '@/lib/account-setup.server'
import { sendWelcomeOrRemove, welcomeEmailSiteUrl } from '@/lib/welcome-email.server'
import { BULK_SEND_LATER_NOTE, CHAMPION_EMAIL_LOCKED } from '@/lib/account-sign-in'
import { parsePhone } from '@/lib/phone'
import { checkPhoneAvailable, describePhoneDbError, findPhoneClash, loadPhoneOwners, phoneChanged, type PhoneOwner } from '@/lib/phone-uniqueness.server'
import { readCsvUpload } from '@/lib/csv'
import { batchLines, bulkIntent, type BulkRowResult, type BulkUploadState } from '@/lib/bulk-upload'
import { type ClubCodeMatch, gatekeeperCsvHeaderError, indexClubCodes, isClubId, resolveClubCell } from '@/lib/gatekeeper-csv'
import { todayDateString } from '@/lib/org-date'
import { TYPE_COLUMNS, type CertificationTypeRow } from '@/lib/certification-types'
import { describeCertError, validateAward } from '@/lib/certificates'
import { requireClubScope, requireRole, type Caller } from '@/lib/auth/guards.server'
import { GATEKEEPER_PERMISSIONS, requirePermission } from '@/lib/auth/permissions.server'
import { isEmailAvailable, requestAccountEmailChange } from '@/lib/email-change.server'
import { dbErrorState, logDbError } from '@/lib/db-errors'
import { parseNewGatekeeper } from '@/lib/validation/gatekeeper'
import { editedNameError } from '@/lib/validation/person-name'
import { endDelegationsForDeactivatedUser, endDelegationsForMovedUser } from '@/lib/delegations.server'

export type GatekeeperActionState = {
  error?: string
  /** Errors tied to a form field, shown next to it (sheet row 32). */
  fieldErrors?: FieldErrors
  conflict?: boolean
  success?: boolean
  /** Registered without the welcome email ("send later"): the creator sends it from the Gatekeeper's page. */
  inviteDeferred?: boolean
  // Set when the Gatekeeper was registered but a certification couldn't be added.
  warning?: string
  /** Set when a new sign-in email is waiting for the new address to confirm (Security Finding 3). */
  emailPending?: string
} | null

type NewGatekeeper = {
  email: string
  phone: string // already normalised by parsePhone()
  clubId: string
}

// What the checks below need from the database, fetched together for a
// group of rows: one query each for emails and phones, plus one per club.
// The bulk check loads this once per batch — looking everything up row by
// row (one query reading every user's phone, each time) made a 50-row check
// take well over a minute on the live site.
type GatekeeperLookups = {
  takenEmails: Set<string>
  phoneOwners: PhoneOwner[] | null
  clubs: Map<string, { name: string; is_active: boolean }>
}

async function loadGatekeeperLookups(rows: Pick<NewGatekeeper, 'email' | 'clubId'>[]): Promise<GatekeeperLookups> {
  const admin = createAdminClient()
  const emails = [...new Set(rows.map(r => r.email))]
  // One lookup per club rather than a single "in" query: a club_id typed
  // into a CSV may not even be a valid ID, and Postgres rejects the whole
  // query over one bad value.
  const clubIds = [...new Set(rows.map(r => r.clubId))]

  const [emailRows, phoneOwners, clubRows] = await Promise.all([
    emails.length ? admin.from('profiles').select('email').in('email', emails) : { data: [] },
    loadPhoneOwners(),
    Promise.all(clubIds.map(async id => {
      const { data } = await admin.from('clubs').select('name, is_active').eq('id', id).maybeSingle()
      return [id, data] as const
    })),
  ])

  const clubs = new Map<string, { name: string; is_active: boolean }>()
  for (const [id, club] of clubRows) if (club) clubs.set(id, club)
  return {
    takenEmails: new Set((emailRows.data ?? []).map(row => row.email as string)),
    phoneOwners,
    clubs,
  }
}

// Everything that can rule a new Gatekeeper out, checked before any account
// is created or email sent. Also used on its own by the bulk upload's
// "check" step, which must not create anything.
// `field` is the single-create form input the error belongs to (sheet row 32).
// Certification problems go under the Certifications list (`cert_type_id`),
// since its inputs repeat once per row.
type GatekeeperField = 'email' | 'phone' | 'club_id' | 'cert_type_id'
type CheckError = { error: string; field?: GatekeeperField }

const EMAIL_TAKEN = 'An account with this email already exists.'

function checkFailed({ error, field }: CheckError): GatekeeperActionState {
  return field ? invalid(field, error) : { error }
}

async function checkNewGatekeeper(params: NewGatekeeper): Promise<{ club: { name: string } } | CheckError> {
  return checkNewGatekeeperAgainst(params, await loadGatekeeperLookups([params]))
}

function checkNewGatekeeperAgainst(
  params: NewGatekeeper,
  lookups: GatekeeperLookups
): { club: { name: string } } | CheckError {
  if (lookups.takenEmails.has(params.email)) return { error: EMAIL_TAKEN, field: 'email' }

  // Before any account is created or email sent.
  const phoneError = findPhoneClash(params.phone, lookups.phoneOwners, { creatingGatekeeper: true })
  if (phoneError) return { error: phoneError, field: 'phone' }

  // Validate club_id BEFORE creating the auth user / sending the invite
  // email below — clubId reaches here as a raw string typed into a CSV
  // cell (bulk upload) or read straight off form data (single create), so
  // it's never guaranteed to be a real club. Without this check, a bad ID
  // only surfaces as a raw Postgres FK-violation message on the later
  // profiles insert, after an account has already been created that then
  // has to be rolled back.
  const club = lookups.clubs.get(params.clubId)
  if (!club) {
    return { error: 'The selected club could not be found. Double-check the club_id and try again.', field: 'club_id' }
  }
  if (!club.is_active) {
    return { error: `Club "${club.name}" is currently inactive. Reactivate it first or choose a different club.`, field: 'club_id' }
  }
  return { club: { name: club.name } }
}

async function inviteAndCreateGatekeeper(params: {
  fullName: string
  email: string
  phone: string // already normalised by parsePhone()
  preferredLanguage: string
  clubId: string
  actorId: string
  /** The site address for the welcome link (checked by the caller first); null = "send later". */
  welcomeSiteUrl: string | null
}): Promise<CheckError | { id: string; gatekeeper_code: string; inviteDeferred: boolean }> {
  const sendWelcomeEmail = params.welcomeSiteUrl !== null
  const checked = await checkNewGatekeeper(params)
  if ('error' in checked) return checked
  const admin = createAdminClient()

  const { data: gkCode, error: codeError } = await admin.rpc('next_gatekeeper_code')
  if (codeError) return { error: 'Could not create the Gatekeeper. Please try again.' }

  // Review Finding 3: no temporary password. The account gets a random
  // password nobody is told; the Gatekeeper chooses their own from a
  // single-use set-password link, emailed now or later ("send later").
  const invited = await createAuthAccount({ email: params.email, fullName: params.fullName })
  if ('error' in invited) return invited.error === EMAIL_TAKEN ? { error: invited.error, field: 'email' } : { error: invited.error }

  const newUserId = invited.userId

  const { error: profileError } = await admin.from('profiles').insert({
    id: newUserId,
    full_name: params.fullName,
    email: params.email,
    phone: params.phone,
    role: 'gatekeeper',
    club_id: params.clubId,
    preferred_language: params.preferredLanguage,
    gatekeeper_code: gkCode,
    is_active: true,
    // Nothing to change: they choose their first password from the link.
    must_change_password: false,
  })

  if (profileError) {
    await admin.auth.admin.deleteUser(newUserId)
    // The club_id check above should catch this ahead of time, but fall
    // back to a readable message instead of relaying a raw Postgres
    // constraint name if some other FK slips through here in the future.
    if (profileError.code === '23503') {
      return { error: 'Could not save this gatekeeper — one of the referenced records (e.g. the club) no longer exists.' }
    }
    const phoneDbError = describePhoneDbError(profileError)
    return phoneDbError ? { error: phoneDbError, field: 'phone' } : { error: 'Could not save this Gatekeeper. Please try again.' }
  }

  if (params.welcomeSiteUrl !== null) {
    // HMM-636: a failed welcome email means no account is left behind.
    const sent = await sendWelcomeOrRemove({ userId: newUserId, requestedBy: params.actorId, siteUrl: params.welcomeSiteUrl })
    if ('error' in sent) return { error: sent.error }
  }

  await writeAuditLog({
    actorId: params.actorId,
    action: 'gatekeeper.created',
    entityType: 'gatekeeper',
    entityId: newUserId,
    details: { full_name: params.fullName, email: params.email, club_id: params.clubId, gatekeeper_code: gkCode, invite_sent: sendWelcomeEmail },
  })

  return { id: newUserId, gatekeeper_code: gkCode, inviteDeferred: !sendWelcomeEmail }
}

// inviteAndCreateGatekeeper uses the service-role admin client, which
// bypasses RLS entirely — so club scoping for a Champion caller has to be
// enforced here, not left to the database. A Champion's submitted club_id
// (if any) is always ignored in favor of their own club; only a Super Admin
// may target an arbitrary club. Shared by both the Super Admin and Champion
// create-gatekeeper UIs rather than forked into a second action.
async function resolveScopedClubId(
  _supabase: Awaited<ReturnType<typeof createClient>>,
  requestedClubId: string | null
): Promise<{ clubId: string } | CheckError> {
  // Shared guard: signed in, active (Review Finding 3 — a deactivated
  // Champion could otherwise still create accounts here), and a Super Admin
  // or Champion. Role and club come from the database, never the form.
  const guard = await requireRole(['super_admin', 'champion'], 'Only Super Admins and Champions can add Gatekeepers.')
  if (!guard.ok) {
    if (guard.reason === 'unauthenticated') redirect(await loginPath())
    return { error: guard.message }
  }
  const caller = guard.caller
  const allowed = await requirePermission(caller, { anyOf: [GATEKEEPER_PERMISSIONS.add], doing: 'add Gatekeepers', entityType: 'gatekeeper' })
  if (!allowed.ok) return { error: allowed.message }
  if (caller.role === 'champion') {
    if (!caller.clubId) return { error: 'Your account has no assigned club.' }
    return { clubId: caller.clubId }
  }
  if (!requestedClubId) return { error: 'Assigned club is required.', field: 'club_id' }
  return { clubId: requestedClubId }
}

type ServerClient = Awaited<ReturnType<typeof createClient>>

// Checks the Add Gatekeeper form's certifications before anyone is created.
async function checkNewGatekeeperCertificates(supabase: ServerClient, typeIds: string[], dates: string[]):
  Promise<{ rows: { type: CertificationTypeRow; achievedOn: string }[] } | CheckError> {
  const pairs = typeIds.map((typeId, i) => ({ typeId, achievedOn: dates[i] ?? '' })).filter(p => p.typeId || p.achievedOn)
  if (!pairs.length) return { rows: [] }
  const { data: allowed } = await supabase.rpc('cert_can', { p_permission: 'certifications.award' })
  if (allowed !== true) return { error: 'You don’t have permission to add certifications.' }
  const { data } = await supabase.from('certification_type_statuses').select(TYPE_COLUMNS)
  const types = new Map(((data as CertificationTypeRow[] | null) ?? []).map(t => [t.id, t]))
  const today = todayDateString()
  const rows: { type: CertificationTypeRow; achievedOn: string }[] = []
  for (const [i, p] of pairs.entries()) {
    const type = types.get(p.typeId) ?? null
    const invalid = validateAward({ achievedOn: p.achievedOn, format: 'physical' }, type, today)
    if (invalid) return { error: `Certification ${i + 1}: ${invalid}`, field: 'cert_type_id' }
    if (rows.some(r => r.type.id === type!.id)) return { error: `${type!.name} is listed twice.`, field: 'cert_type_id' }
    rows.push({ type: type!, achievedOn: p.achievedOn })
  }
  return { rows }
}

export async function createGatekeeperAction(
  _prev: GatekeeperActionState,
  formData: FormData
): Promise<GatekeeperActionState> {
  // Review Finding 13j: the same schema as every bulk-upload row.
  const parsed = parseNewGatekeeper({
    full_name: formData.get('full_name'),
    email: formData.get('email'),
    phone: formData.get('phone'),
    club_id: formData.get('club_id'),
    preferred_language: formData.get('preferred_language'),
  })
  if (!parsed.ok) return invalid(parsed.field, parsed.error)
  const { full_name: fullName, email, phone, preferred_language: preferredLanguage, club_id: requestedClubId } = parsed.value
  // Certifications to add (Story 10.5 Sc05): repeated type + date pairs, all optional.
  const certTypeIds = formData.getAll('cert_type_id').map(v => String(v).trim())
  const certDates = formData.getAll('cert_achieved_on').map(v => String(v).trim())
  // Per spec: "Automated notification (optional/deferrable)" — a real
  // checkbox on the create form, not always-on. Checkbox fields are only
  // present in FormData when checked, so absence means "off."
  const sendWelcomeEmail = formData.get('send_welcome_email') === 'on'

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(await loginPath())

  const scoped = await resolveScopedClubId(supabase, requestedClubId)
  if ('error' in scoped) return checkFailed(scoped)

  const certs = await checkNewGatekeeperCertificates(supabase, certTypeIds, certDates)
  if ('error' in certs) return checkFailed(certs)

  // HMM-636: the welcome link needs the site address; check it before anything is created.
  let welcomeSiteUrl: string | null = null
  if (sendWelcomeEmail) {
    const site = welcomeEmailSiteUrl()
    if ('error' in site) return { error: site.error }
    welcomeSiteUrl = site.siteUrl
  }

  const result = await inviteAndCreateGatekeeper({
    fullName, email, phone, preferredLanguage, clubId: scoped.clubId, actorId: user.id, welcomeSiteUrl,
  })
  if ('error' in result) return checkFailed(result)

  // Added with the user's own client, so the certificate rules and audit apply as on a profile.
  const failed: string[] = []
  for (const c of certs.rows) {
    const { error } = await supabase.from('certificates').insert({ holder_id: result.id, type_id: c.type.id, achieved_on: c.achievedOn })
    if (error) failed.push(`${c.type.name}: ${describeCertError(error)}`)
  }
  if (failed.length) {
    revalidatePath('/super-admin/gatekeepers')
    revalidatePath('/champion/gatekeepers')
    return {
      success: true, inviteDeferred: result.inviteDeferred,
      warning: `The Gatekeeper was registered, but these certifications couldn’t be added. Add them from their profile. ${failed.join(' ')}`,
    }
  }

  revalidatePath('/super-admin/gatekeepers')
  revalidatePath('/champion/gatekeepers')
  return { success: true, inviteDeferred: result.inviteDeferred }
}

// CSV header: full_name,email,phone,club_id (see lib/gatekeeper-csv.ts). Certificates
// aren't part of registration: they're added from each person's Certifications section.
// phone is required and must be unique (also within the same file);
// club_id must be a real active club: its ID or its club code (e.g. PAN-CA).

// Two steps (see lib/bulk-upload.ts): intent=check runs every check below
// without creating accounts or sending email; intent=save checks again and
// registers the rows that pass, skipping the rest.
export async function createGatekeepersBulkAction(
  _prev: BulkUploadState,
  formData: FormData
): Promise<BulkUploadState> {
  const intent = bulkIntent(formData)
  const sendWelcomeEmail = formData.get('send_welcome_email') === 'on'

  const upload = await readCsvUpload(formData.get('csv_file') as File | null)
  if ('error' in upload) return { error: upload.error }
  const { header, rows: dataRows } = upload

  const col = (name: string) => header.indexOf(name)
  const nameIdx = col('full_name')
  const emailIdx = col('email')
  const phoneIdx = col('phone')
  const clubIdx = col('club_id')
  const langIdx = col('preferred_language') // optional column; English when absent

  // Shared guard: signed in, active (Review Finding 3), Super Admin or Champion.
  const guard = await requireRole(['super_admin', 'champion'], 'Only Super Admins and Champions can add Gatekeepers.')
  if (!guard.ok) {
    if (guard.reason === 'unauthenticated') redirect(await loginPath())
    return { error: guard.message }
  }
  const caller = guard.caller
  // Both steps: a Champion who may not import can't use the check step to look up accounts either.
  const allowed = await requirePermission(caller, { anyOf: [GATEKEEPER_PERMISSIONS.bulkImport], doing: 'import Gatekeepers', entityType: 'gatekeeper' })
  if (!allowed.ok) return { error: allowed.message }
  const user = { id: caller.id }
  // A Champion's rows are always scoped to their own club regardless of any
  // club_id column in the CSV — same rule as the single-gatekeeper form. A
  // Super Admin's CSV still requires a real club_id column, same as before.
  const forcedClubId = caller.role === 'champion' ? caller.clubId : null
  if (caller.role === 'champion' && !forcedClubId) return { error: 'Your account has no assigned club.' }

  const headerError = gatekeeperCsvHeaderError(header, caller.role as 'super_admin' | 'champion')
  if (headerError) return { error: headerError }

  // HMM-636: the welcome links need the site address; check it before any row is created.
  let welcomeSiteUrl: string | null = null
  if (intent === 'save' && sendWelcomeEmail) {
    const site = welcomeEmailSiteUrl()
    if ('error' in site) return { error: site.error }
    welcomeSiteUrl = site.siteUrl
  }

  // club_id cells may hold a club code instead of the ID: load the codes
  // once, and only when some row actually uses one. If the lookup fails, stop
  // the whole request: otherwise every code row would wrongly say "No club
  // has the code".
  let clubCodes = new Map<string, ClubCodeMatch[]>()
  if (!forcedClubId && clubIdx !== -1
    && dataRows.some(({ cells }) => (cells[clubIdx] ?? '').trim() && !isClubId(cells[clubIdx]))) {
    const { data: clubs, error: clubsError } = await createAdminClient().from('clubs').select('id, club_code, is_active')
    if (clubsError) return { error: "Couldn't check club codes right now. Please try again." }
    clubCodes = indexClubCodes(clubs ?? [])
  }

  const results: BulkRowResult[] = []
  // The database can't see other rows in this file before they're saved, so
  // duplicates within the CSV are caught here — in both steps (Review
  // Finding 13j), over the whole file, so rows in different batches are
  // compared too. Duplicates of existing accounts are caught by the database
  // lookups below (check) and in inviteAndCreateGatekeeper (save).
  const phonesInFile = new Map<string, number>()
  const emailsInFile = new Map<string, number>()
  // One batch of rows per request (see lib/bulk-upload.ts). A check still
  // reads every row for the in-file duplicates above, but only looks rows up
  // in the database, and reports them, when they're in this batch.
  const lines = batchLines(formData)
  // Check step: rows that pass the checks above, looked up in the database
  // together once the loop is done. Each holds its place in `results`.
  const toLookUp: { index: number; row: NewGatekeeper }[] = []

  for (const { line: rowNum, cells } of dataRows) {
    const inBatch = !lines || lines.has(rowNum)
    const rawEmail = cells[emailIdx]?.trim().toLowerCase() ?? ''
    const fail = (error: string) => {
      if (inBatch) results.push({ row: rowNum, label: rawEmail || '(missing)', status: 'failed', error })
    }

    // A Super Admin's club_id cell may be a club code: turn it into the ID.
    const clubCell = forcedClubId ? { clubId: forcedClubId } : resolveClubCell(clubIdx !== -1 ? cells[clubIdx] : '', clubCodes)
    if ('error' in clubCell) { fail(clubCell.error); continue }

    // Review Finding 13j: every row through the same schema as the single
    // form. A Champion's rows always go to their own club.
    const parsedRow = parseNewGatekeeper({
      full_name: cells[nameIdx],
      email: cells[emailIdx],
      phone: cells[phoneIdx],
      club_id: clubCell.clubId,
      preferred_language: langIdx !== -1 ? cells[langIdx] : '',
    })
    if (!parsedRow.ok) { fail(parsedRow.error); continue }
    const { full_name: fullName, email, phone, preferred_language: preferredLanguage } = parsedRow.value
    const clubId = parsedRow.value.club_id
    if (!clubId) { fail('Assigned club is required (club_id).'); continue }

    // Duplicates within the file: checked over the whole file in both steps,
    // so a row in a later batch is also compared with rows in earlier ones.
    const firstEmailRow = emailsInFile.get(email)
    if (firstEmailRow) { fail(`Same email as row ${firstEmailRow} in this file.`); continue }
    const firstPhoneRow = phonesInFile.get(phone)
    if (firstPhoneRow) {
      fail(`Same phone number as row ${firstPhoneRow} in this file. Each user needs their own phone number.`)
      continue
    }
    emailsInFile.set(email, rowNum)
    phonesInFile.set(phone, rowNum)
    if (!inBatch) continue

    if (intent === 'check') {
      toLookUp.push({ index: results.length, row: { email, phone, clubId } })
      results.push({ row: rowNum, label: email, status: 'ready' })
      continue
    }

    const result = await inviteAndCreateGatekeeper({
      fullName, email, phone, preferredLanguage, clubId, actorId: user.id, welcomeSiteUrl,
    })
    if ('error' in result) fail(result.error)
    else results.push({ row: rowNum, label: email, status: 'created', ...(result.inviteDeferred ? { note: BULK_SEND_LATER_NOTE } : {}) })
  }

  if (toLookUp.length) {
    const lookups = await loadGatekeeperLookups(toLookUp.map(entry => entry.row))
    for (const { index, row } of toLookUp) {
      const checked = checkNewGatekeeperAgainst(row, lookups)
      if ('error' in checked) results[index] = { ...results[index], status: 'failed', error: checked.error }
    }
  }

  if (results.some(r => r.status === 'created')) {
    revalidatePath('/super-admin/gatekeepers')
    revalidatePath('/champion/gatekeepers')
  }

  return { intent, results }
}

export async function updateGatekeeperAction(
  _prev: GatekeeperActionState,
  formData: FormData
): Promise<GatekeeperActionState> {
  const gatekeeperId = formData.get('gatekeeper_id') as string
  const knownVersion  = parseInt(formData.get('version') as string, 10)
  const fullName = (formData.get('full_name') as string | null)?.trim()
  const email    = (formData.get('email') as string | null)?.trim().toLowerCase()
  const parsedPhone = parsePhone(formData.get('phone') as string | null)
  const preferredLanguage = (formData.get('preferred_language') as string | null) || 'en'
  const clubId   = formData.get('club_id') as string | null

  const target = await guardGatekeeperTarget(gatekeeperId, 'edit', [GATEKEEPER_PERMISSIONS.edit])
  if ('error' in target) return { error: target.error }
  const { caller } = target
  const supabase = caller.supabase

  if (!fullName) return invalid('full_name', 'Full name is required.')
  if (!email)    return invalid('email', 'Email is required.')
  if (!EMAIL_RE.test(email)) return invalid('email', 'Enter a valid email address.')
  if (!parsedPhone.ok) return invalid('phone', parsedPhone.error)
  if (!parsedPhone.value) return invalid('phone', 'Phone number is required.')
  const phone = parsedPhone.value
  if (!['en', 'si', 'ta'].includes(preferredLanguage)) return invalid('preferred_language', 'Select a valid language.')
  if (!clubId)   return invalid('club_id', 'Assigned club is required.')
  if (!UUID_RE.test(clubId)) return invalid('club_id', 'Select a valid club.')

  const { data: current } = await supabase
    .from('profiles')
    .select('version, email, club_id, phone, full_name')
    .eq('id', gatekeeperId)
    .single()

  if (!current) return { error: 'Gatekeeper not found.' }
  if (current.version !== knownVersion) return { conflict: true }
  // HMM-565: a changed name follows the name rule, as when adding one.
  const nameError = editedNameError(fullName, current.full_name)
  if (nameError) return invalid('full_name', nameError)

  // Moving to another club: a Champion can't (own club only); a Super Admin
  // only into an active club.
  if (clubId !== current.club_id) {
    if (!requireClubScope(caller, clubId).ok) return invalid('club_id', 'You can only assign Gatekeepers to your own club.')
    const moveError = await clubMoveError(supabase, current.club_id, clubId, formData.get('original_club_id'))
    if (moveError) return invalid('club_id', moveError)
    const { data: club } = await supabase.from('clubs').select('name, is_active').eq('id', clubId).maybeSingle()
    if (!club) return invalid('club_id', 'Club not found.')
    if (!club.is_active) return invalid('club_id', `Club "${club.name}" is currently inactive. Reactivate the club first or assign an active club.`)
  }

  const emailChanged = email !== current.email.toLowerCase()
  // Review Finding 2 / Release Readiness row G: only a Super Admin may change
  // a Gatekeeper's sign-in email, signed in or not. Otherwise a Champion could
  // point a new Gatekeeper's account (and its set-password link) at an
  // address they control. The database refuses it too.
  if (emailChanged && caller.role !== 'super_admin') return invalid('email', CHAMPION_EMAIL_LOCKED)
  if (emailChanged && !(await isEmailAvailable(email, gatekeeperId))) {
    return invalid('email', 'That email is already used by another account.')
  }

  if (phoneChanged(current.phone, phone)) {
    const phoneError = await checkPhoneAvailable(phone, { excludeUserId: gatekeeperId })
    if (phoneError) return invalid('phone', phoneError)
  }

  // Certifications are no longer edited here: they're managed in the profile's
  // Certifications section (Epic 10), which keeps the older certification dates in step.
  const { data: updated, error: updateError } = await supabase
    .from('profiles')
    // Email is never written here: a new sign-in email only applies once the
    // new address confirms (Security Finding 3; see below).
    .update({
      full_name: fullName,
      phone,
      preferred_language: preferredLanguage,
      club_id: clubId,
    })
    .eq('id', gatekeeperId)
    .eq('version', knownVersion)
    .select('id')

  if (updateError) {
    // Phone first — a phone clash is also a 23505, and isn't an email problem.
    const phoneDbError = describePhoneDbError(updateError)
    if (phoneDbError) return invalid('phone', phoneDbError)
    logDbError('updateGatekeeperAction', updateError)
    return dbErrorState(updateError, {
      constraints: { profiles_email_key: { field: 'email', message: 'An account with this email already exists.' } },
      fallback: 'The Gatekeeper could not be saved. Please try again.',
    })
  }
  if (!updated || updated.length === 0) return { conflict: true }

  await writeAuditLog({
    actorId: caller.id,
    action: 'gatekeeper.updated',
    entityType: 'gatekeeper',
    entityId: gatekeeperId,
    details: { full_name: fullName, club_id: clubId, club_changed: clubId !== current.club_id },
  })

  // HMM-624: delegations stay within one club, so a move ends theirs.
  if (clubId !== current.club_id) await endDelegationsForMovedUser(gatekeeperId, caller.id)

  let emailPending: string | undefined
  if (emailChanged) {
    const started = await requestAccountEmailChange({
      userId: gatekeeperId, currentEmail: current.email, newEmail: email, fullName, requestedBy: caller.id,
    })
    if ('error' in started) {
      revalidateGatekeeper(gatekeeperId)
      return started.field ? invalid('email', started.error) : { error: `Other changes were saved. ${started.error}` }
    }
    emailPending = email
  }

  revalidateGatekeeper(gatekeeperId)
  return { success: true, emailPending }
}

function revalidateGatekeeper(gatekeeperId: string) {
  revalidatePath(`/super-admin/gatekeepers/${gatekeeperId}`)
  revalidatePath('/super-admin/gatekeepers')
  revalidatePath(`/champion/gatekeepers/${gatekeeperId}`)
  revalidatePath('/champion/gatekeepers')
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Shared check for actions on an existing Gatekeeper: an active Super Admin,
// or an active Champion of that Gatekeeper's club holding one of `anyOf`. The
// Gatekeeper and their club are looked up here, never taken from the form.
async function guardGatekeeperTarget(gatekeeperId: string, verb: string, anyOf: readonly string[], doing = `${verb} Gatekeepers`):
  Promise<{ caller: Caller; clubId: string | null } | { error: string }> {
  const guard = await requireRole(['super_admin', 'champion'], `Only Super Admins and Champions can ${verb} Gatekeepers.`)
  if (!guard.ok) {
    if (guard.reason === 'unauthenticated') redirect(await loginPath())
    return { error: guard.message }
  }
  if (!UUID_RE.test(gatekeeperId ?? '')) return { error: 'Gatekeeper not found.' }
  const { data: target } = await guard.caller.supabase
    .from('profiles').select('role, club_id').eq('id', gatekeeperId).maybeSingle()
  if (!target || target.role !== 'gatekeeper') return { error: 'Gatekeeper not found.' }
  const scope = requireClubScope(guard.caller, target.club_id)
  if (!scope.ok) return { error: scope.message }
  const allowed = await requirePermission(guard.caller, { anyOf, doing, entityType: 'gatekeeper', entityId: gatekeeperId })
  if (!allowed.ok) return { error: allowed.message }
  return { caller: guard.caller, clubId: target.club_id }
}

export async function deactivateGatekeeperAction(
  _prev: GatekeeperActionState,
  formData: FormData
): Promise<GatekeeperActionState> {
  const gatekeeperId = formData.get('gatekeeper_id') as string

  const target = await guardGatekeeperTarget(gatekeeperId, 'deactivate', [GATEKEEPER_PERMISSIONS.deactivate])
  if ('error' in target) return { error: target.error }
  const { caller } = target

  const { data: changed, error: updateError } = await caller.supabase
    .from('profiles')
    .update({ is_active: false, deactivation_reason: 'manual' })
    .eq('id', gatekeeperId)
    .select('id')
  if (updateError || !changed?.length) return { error: 'The Gatekeeper could not be deactivated. Please try again.' }

  await writeAuditLog({
    actorId: caller.id,
    action: 'gatekeeper.deactivated',
    entityType: 'gatekeeper',
    entityId: gatekeeperId,
    details: { deactivation_reason: 'manual' },
  })

  // HMM-165 / Story 9.4: a handover this Gatekeeper gave ends now, as it does
  // for a deactivated Champion. Access already stops at the next check; this
  // records the end and writes the audit entry.
  await endDelegationsForDeactivatedUser(gatekeeperId, caller.id)

  revalidateGatekeeper(gatekeeperId)
  return { success: true }
}

export async function reactivateGatekeeperAction(
  _prev: GatekeeperActionState,
  formData: FormData
): Promise<GatekeeperActionState> {
  const gatekeeperId    = formData.get('gatekeeper_id') as string
  const confirmedClubId = formData.get('club_id') as string | null

  const target = await guardGatekeeperTarget(gatekeeperId, 'reactivate', [GATEKEEPER_PERMISSIONS.deactivate])
  if ('error' in target) return { error: target.error }
  const { caller } = target
  const supabase = caller.supabase

  if (!confirmedClubId) return invalid('club_id', 'Club assignment is required.')
  if (!UUID_RE.test(confirmedClubId)) return invalid('club_id', 'Select a valid club.')
  if (!requireClubScope(caller, confirmedClubId).ok) return invalid('club_id', 'You can only assign Gatekeepers to your own club.')

  const { data: club } = await supabase
    .from('clubs')
    .select('is_active, name')
    .eq('id', confirmedClubId)
    .single()

  if (!club) return invalid('club_id', 'Club not found.')
  if (!club.is_active) {
    return invalid('club_id', `Club "${club.name}" is currently inactive. Reactivate the club first or assign an active club.`)
  }

  const { data: changed, error: updateError } = await supabase
    .from('profiles')
    .update({
      is_active: true,
      deactivation_reason: null,
      deactivated_club_id: null,
      club_id: confirmedClubId,
    })
    .eq('id', gatekeeperId)
    .select('id')
  if (updateError || !changed?.length) return { error: 'The Gatekeeper could not be reactivated. Please try again.' }

  await writeAuditLog({
    actorId: caller.id,
    action: 'gatekeeper.reactivated',
    entityType: 'gatekeeper',
    entityId: gatekeeperId,
    details: { confirmed_club_id: confirmedClubId, club_name: club.name },
  })

  // HMM-624: reactivated into another club → delegations they're part of end.
  if (target.clubId !== confirmedClubId) await endDelegationsForMovedUser(gatekeeperId, caller.id)

  revalidateGatekeeper(gatekeeperId)
  return { success: true }
}

// Review Finding 2: "Resend invite" only for a Gatekeeper who has never
// signed in. It emails a single-use set-password link to the account's own
// sign-in address; it never creates, shows or emails a password. Once the
// Gatekeeper has signed in, a forgotten password is reset from the app.
export async function resendGatekeeperInviteAction(
  _prev: GatekeeperActionState,
  formData: FormData
): Promise<GatekeeperActionState> {
  const gatekeeperId = formData.get('gatekeeper_id') as string

  const target = await guardGatekeeperTarget(gatekeeperId, 'invite',
    [GATEKEEPER_PERMISSIONS.add, GATEKEEPER_PERMISSIONS.bulkImport], 'resend invites')
  if ('error' in target) return { error: target.error }
  const { caller } = target

  const { data: gatekeeper } = await createAdminClient()
    .from('profiles').select('is_active').eq('id', gatekeeperId).maybeSingle()
  if (!gatekeeper?.is_active) return { error: 'This Gatekeeper is deactivated. Reactivate them first.' }

  const signedIn = await hasSignedIn(gatekeeperId).catch(() => true)
  if (signedIn) {
    return { error: 'This Gatekeeper has already signed in, so there’s no invite to resend. If they’ve forgotten their password, they can reset it from the app’s sign-in screen.' }
  }

  const result = await issueAccountSetupInvite({ userId: gatekeeperId, requestedBy: caller.id })
  if ('error' in result) return { error: result.error }

  revalidateGatekeeper(gatekeeperId)
  return { success: true }
}
