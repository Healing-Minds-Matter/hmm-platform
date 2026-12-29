'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { loginPath } from '@/lib/login-redirect.server'
import { writeAuditLog } from '@/lib/audit'
import { readClubChoice } from '@/lib/event-clubs'
import type { FieldErrors } from '@/lib/form-errors'
import { resolveSchedule } from '@/lib/announcement-schedule'
import { describeDbError, logDbError } from '@/lib/db-errors'
import { inBatches } from '@/lib/fetch-all-rows'
import { searchActivePeople } from '@/lib/people-search.server'
import type { PickerPerson } from '@/lib/permission-form-view'
import {
  ANNOUNCEMENT_CLUBS_EMBED,
  announcementClubIds,
  readRecipientIds,
  resolveAnnouncementScope,
  type AnnouncementScope,
} from '@/lib/announcement-clubs'

export type AnnouncementActionState = { error?: string; fieldErrors?: FieldErrors; success?: boolean } | null

// Permission keys (Permissions screen) a Champion needs (sheet row 61).
// Super Admins always may.
const PUBLISH_PERMISSION = 'publish_club_announcements'
const DELETE_PERMISSION = 'delete_announcements'

const PRIORITIES = ['standard', 'mandatory', 'urgent']
const AUDIENCES = ['all', 'champions', 'gatekeepers', 'specific_clubs']

function readFields(formData: FormData) {
  const title       = (formData.get('title') as string | null)?.trim()
  const body        = (formData.get('body') as string | null)?.trim()
  const scheduleMode = formData.get('schedule_mode') === 'later' ? 'later' as const : 'now' as const
  const publishDate = (formData.get('publish_date') as string | null) || null
  const publishTime = (formData.get('publish_time') as string | null) || null
  const expiryDate  = (formData.get('expiry_date') as string | null) || null
  const expiryTime  = (formData.get('expiry_time') as string | null) || null
  const priority    = (formData.get('priority') as string | null) || 'standard'
  const audience    = (formData.get('audience') as string | null) || 'all'
  const clubChoice  = readClubChoice(formData) // "Specific Cohort" only
  const recipientIds = readRecipientIds(formData)
  // HMM-W1: explicit choice from the form. Missing (older form) = decided by
  // whether anyone was picked, as before.
  const modeRaw     = formData.get('people_mode')
  const peopleMode  = modeRaw === 'chosen' || modeRaw === 'everyone' ? modeRaw : null
  const intent      = (formData.get('intent') as string | null) || 'publish'
  const isPinned    = formData.get('is_pinned') ? true : false

  return { title, body, scheduleMode, publishDate, publishTime, expiryDate, expiryTime, priority, audience, clubChoice, recipientIds: peopleMode === 'everyone' ? [] : recipientIds, peopleMode, intent, isPinned }
}

type Fields = ReturnType<typeof readFields>
const MSG_PICK_SOMEONE = 'Pick at least one person, or choose Everyone.'
type Failure = { error: string; fieldErrors?: FieldErrors }
const fieldFail = (field: string, error: string): Failure => ({ error, fieldErrors: { [field]: error } })

function validate(fields: Fields): Failure | null {
  if (!fields.title) return fieldFail('title', 'Title is required.')
  if (!fields.body) return fieldFail('body', 'Content is required.')
  if (!PRIORITIES.includes(fields.priority)) return fieldFail('priority', 'Choose a priority level.')
  if (!AUDIENCES.includes(fields.audience)) return fieldFail('audience', 'Choose who the announcement is for.')
  if (fields.peopleMode === 'chosen' && fields.recipientIds.length === 0) return fieldFail('recipient_ids', MSG_PICK_SOMEONE)
  return null
}

function schedule(fields: Fields, existingPublishIso?: string | null) {
  const r = resolveSchedule({
    mode: fields.scheduleMode, publishDate: fields.publishDate, publishTime: fields.publishTime,
    expiryDate: fields.expiryDate, expiryTime: fields.expiryTime, existingPublishIso,
  })
  return r.ok ? r : fieldFail(r.field, r.error)
}

type ServerClient = Awaited<ReturnType<typeof createClient>>

async function getCaller(supabase: ServerClient) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(await loginPath())
  const { data: profile } = await supabase.from('profiles').select('role, club_id').eq('id', user.id).single()
  return { id: user.id, role: profile?.role ?? null, club_id: profile?.club_id ?? null }
}

// Champions need the permission (the database checks it too); Super Admins always may.
async function mayUse(supabase: ServerClient, role: string | null, permission: string): Promise<boolean> {
  if (role === 'super_admin') return true
  if (role !== 'champion') return false
  const { data } = await supabase.rpc('cert_can', { p_permission: permission })
  return data === true
}

async function activeClubIds(supabase: ServerClient): Promise<Set<string>> {
  const { data } = await supabase.from('clubs').select('id').eq('is_active', true)
  return new Set((data ?? []).map(c => c.id as string))
}

// The database refuses anything the checks above miss (RLS, save_announcement).
function describeSaveError(error: { code?: string; message?: string }): Failure {
  const message = error.message ?? ''
  if (message.includes('row-level security')) return { error: "You don't have permission to do that for this announcement or club." }
  if (/expiry date and time/.test(message)) return fieldFail('expiry_date', message)
  if (/publication time/.test(message)) return fieldFail('publish_time', message)
  if (/pick must be an active|Pick at least one person/.test(message)) return fieldFail('recipient_ids', message)
  if (/own club/.test(message)) return { error: message }
  if (/at least one club/.test(message)) return fieldFail('club_ids', message)
  // Our own rule messages pass through; Postgres's own wording never does (Review Finding 13a).
  return { error: describeDbError(error, { fallback: 'The announcement could not be saved. Please try again.' }).message }
}

// save_announcement saves the announcement, its clubs and its people in one
// transaction, under the caller's own RLS (migrations 20261031000000, 20261110000001).
async function save(
  supabase: ServerClient,
  announcementId: string | null,
  fields: Fields,
  scope: AnnouncementScope,
  when: { publishIso: string; expiryIso: string | null },
) {
  return supabase.rpc('save_announcement', {
    p_announcement_id: announcementId,
    p_title: fields.title,
    p_body: fields.body,
    p_publish_date: when.publishIso,
    p_expiry_date: when.expiryIso,
    p_priority: fields.priority,
    p_audience: scope.audience,
    p_status: fields.intent === 'draft' ? 'draft' : 'published',
    p_is_pinned: fields.isPinned,
    p_is_all_clubs: scope.allClubs,
    p_club_ids: scope.clubIds,
    p_recipient_ids: scope.recipientIds,
    // Chosen people only applies to "Specific Cohort" with clubs picked.
    p_for_chosen_people: scope.audience === 'specific_clubs' && !scope.allClubs
      ? (fields.peopleMode === null ? scope.recipientIds.length > 0 : fields.peopleMode === 'chosen')
      : false,
  })
}

function revalidateAnnouncements() {
  revalidatePath('/super-admin/announcements')
  revalidatePath('/champion/announcements')
}

function auditDetails(fields: Fields, scope: AnnouncementScope, when: { publishIso: string; expiryIso: string | null }) {
  return {
    title: fields.title, publish_date: when.publishIso, expiry_date: when.expiryIso, priority: fields.priority,
    audience: scope.audience, all_clubs: scope.allClubs, club_ids: scope.clubIds, recipient_ids: scope.recipientIds,
    is_pinned: fields.isPinned, status: fields.intent === 'draft' ? 'draft' : 'published',
  }
}

export async function createAnnouncementAction(
  _prev: AnnouncementActionState,
  formData: FormData
): Promise<AnnouncementActionState> {
  const fields = readFields(formData)
  const invalid = validate(fields)
  if (invalid) return invalid
  const when = schedule(fields)
  if ('error' in when) return when

  const supabase = await createClient()
  const caller = await getCaller(supabase)
  if (!(await mayUse(supabase, caller.role, PUBLISH_PERMISSION))) {
    return { error: "You don't have permission to publish announcements." }
  }
  const scope = resolveAnnouncementScope(caller, fields.audience, fields.clubChoice, await activeClubIds(supabase), [], fields.recipientIds)
  if ('error' in scope) return fieldFail('club_ids', scope.error)

  const { data: announcementId, error } = await save(supabase, null, fields, scope, when)
  if (error || !announcementId) return describeSaveError(error ?? {})

  await writeAuditLog({
    actorId: caller.id,
    action: 'announcement.created',
    entityType: 'announcement',
    entityId: announcementId as string,
    details: auditDetails(fields, scope, when),
  })

  revalidateAnnouncements()
  return { success: true }
}

export async function updateAnnouncementAction(
  _prev: AnnouncementActionState,
  formData: FormData
): Promise<AnnouncementActionState> {
  const announcementId = formData.get('announcement_id') as string
  const fields = readFields(formData)
  const invalid = validate(fields)
  if (invalid) return invalid

  const supabase = await createClient()
  const caller = await getCaller(supabase)
  if (!(await mayUse(supabase, caller.role, PUBLISH_PERMISSION))) {
    return { error: "You don't have permission to edit announcements." }
  }
  const { data: existing } = await supabase
    .from('announcements')
    .select(`id, publish_date, ${ANNOUNCEMENT_CLUBS_EMBED}`)
    .eq('id', announcementId)
    .maybeSingle()
  if (!existing) return { error: 'Announcement not found.' }

  const when = schedule(fields, existing.publish_date as string)
  if ('error' in when) return when

  const scope = resolveAnnouncementScope(
    caller, fields.audience, fields.clubChoice, await activeClubIds(supabase), announcementClubIds(existing), fields.recipientIds
  )
  if ('error' in scope) return fieldFail('club_ids', scope.error)

  const { error } = await save(supabase, announcementId, fields, scope, when)
  if (error) return describeSaveError(error)

  await writeAuditLog({
    actorId: caller.id,
    action: 'announcement.updated',
    entityType: 'announcement',
    entityId: announcementId,
    details: auditDetails(fields, scope, when),
  })

  revalidateAnnouncements()
  return { success: true }
}

// How many people an announcement will reach, each counted once (sheet row 38).
export async function countAnnouncementRecipientsAction(input: {
  audience: string
  allClubs: boolean
  clubIds: string[]
  recipientIds: string[]
}): Promise<{ count: number } | { error: string }> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('announcement_recipient_count', {
    p_audience: AUDIENCES.includes(input.audience) ? input.audience : 'all',
    p_is_all_clubs: input.allClubs,
    p_club_ids: input.clubIds,
    p_recipient_ids: input.recipientIds,
  })
  if (error) return { error: "Couldn't count the recipients." }
  return { count: Number(data ?? 0) }
}

// Active Champions and Gatekeepers in the chosen clubs, for the people picker
// (sheet row 38). HMM-632: searched as you type (the first 25), and the people
// already picked are looked up by id, instead of loading everyone at once.
// A Champion's access rules hide the club's other Champions, but they may
// pick them (sheet row 38) — so for a Champion the people are read on the
// server, always limited to their own club, names and roles only.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function cohortScope(clubIds: string[]) {
  const asked = (Array.isArray(clubIds) ? clubIds : []).filter(id => typeof id === 'string' && UUID_RE.test(id))
  if (!asked.length) return null
  const supabase = await createClient()
  const caller = await getCaller(supabase)
  if (caller.role !== 'super_admin' && caller.role !== 'champion') return null
  const scopeIds = caller.role === 'champion' ? (caller.club_id ? [caller.club_id] : []) : asked.slice(0, 200)
  if (!scopeIds.length) return null
  return { db: caller.role === 'champion' ? createAdminClient() : supabase, scopeIds }
}

/** People in the chosen clubs whose name or email contains `query` ('' = the first ones, by name). */
export async function searchCohortPeopleAction(clubIds: string[], query: string): Promise<PickerPerson[]> {
  const scope = await cohortScope(clubIds)
  if (!scope) return []
  // HMM-W1: a failed search must not look like "nobody to pick": it throws, and the picker says so.
  return searchActivePeople(scope.db, String(query ?? ''), { clubIds: scope.scopeIds })
}

/** Which of these picked people are still active in the chosen clubs, with their names. */
export async function cohortPeopleByIdsAction(clubIds: string[], ids: string[]): Promise<PickerPerson[]> {
  const wanted = [...new Set((Array.isArray(ids) ? ids : []).filter(id => typeof id === 'string' && UUID_RE.test(id)))]
  if (!wanted.length) return []
  const scope = await cohortScope(clubIds)
  if (!scope) return []
  const found = await Promise.all(inBatches(wanted).map(async batch => {
    const { data, error } = await scope.db
      .from('profiles')
      .select('id, full_name, role, club_id')
      .in('id', batch)
      .in('club_id', scope.scopeIds)
      .in('role', ['champion', 'gatekeeper'])
      .eq('is_active', true)
    if (error) {
      logDbError('cohortPeopleByIdsAction', error)
      throw new Error("Couldn't load the people in these clubs.")
    }
    return (data ?? []) as PickerPerson[]
  }))
  return found.flat().sort((a, b) => a.full_name.localeCompare(b.full_name))
}

// HMM-464: returns a message when the delete doesn't go through, so the
// button can say why instead of failing silently.
export async function deleteAnnouncementAction(formData: FormData): Promise<{ error?: string }> {
  const announcementId = formData.get('announcement_id') as string

  const supabase = await createClient()
  const caller = await getCaller(supabase)
  // Champions need delete_announcements (row 61); the database checks it too.
  if (!(await mayUse(supabase, caller.role, DELETE_PERMISSION))) return { error: DELETE_DENIED }

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(announcementId ?? '')) return { error: DELETE_NOT_FOUND }

  // Soft delete (decision 3, after Security Finding 6): the database function
  // re-checks who may delete it, hides it from everyone, records the real
  // caller and writes the audit entry.
  const { data: deleted, error } = await supabase.rpc('soft_delete_announcement', { p_id: announcementId })
  if (error) {
    logDbError('deleteAnnouncementAction', error)
    return { error: describeDbError(error, { permission: DELETE_DENIED, fallback: DELETE_FAILED }).message }
  }
  if (deleted === false) return { error: DELETE_NOT_FOUND }

  revalidateAnnouncements()
  return {}
}

const DELETE_DENIED = "You don't have permission to delete announcements."
const DELETE_NOT_FOUND = 'This announcement was not found. It may already have been deleted. Refresh the page.'
const DELETE_FAILED = 'This announcement could not be deleted. Please try again.'
