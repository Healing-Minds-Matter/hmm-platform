'use server'

import { revalidatePath } from 'next/cache'
import { loginPath } from '@/lib/login-redirect.server'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { writeAuditLog } from '@/lib/audit'
import { orgDateTimeToIso } from '@/lib/org-date'
import { describeDbError } from '@/lib/db-errors'
import { SCHEDULE_EVENTS_PERMISSION, requirePermission } from '@/lib/auth/permissions.server'
import {
  EVENT_CLUBS_EMBED,
  MSG_CANT_MANAGE,
  canManageEvent,
  checkClubChoice,
  eventClubIds,
  readClubChoice,
  type EventCaller,
} from '@/lib/event-clubs'

export type EventActionState = { error?: string; fieldErrors?: Record<string, string>; success?: boolean } | null

// A failed save tied to the form field it's about (sheet row 32).
const fieldFail = (field: string, error: string) => ({ error, fieldErrors: { [field]: error } })

// "Other" needs a short description of the type (sheet row 43).
const TYPE_DESCRIPTION_MAX = 120

function readFields(formData: FormData) {
  const title        = (formData.get('title') as string | null)?.trim()
  const type         = formData.get('type') as string | null
  const eventDate    = formData.get('event_date') as string | null
  const startTime    = formData.get('start_time') as string | null
  const endTime      = (formData.get('end_time') as string | null) || null
  const facilitator  = (formData.get('facilitator') as string | null)?.trim() || null
  const venue        = (formData.get('venue') as string | null)?.trim()
  const virtualLink  = (formData.get('virtual_link') as string | null)?.trim() || null
  const description  = (formData.get('description') as string | null)?.trim() || null
  const maxParticipants = (formData.get('max_participants') as string | null) || null
  const typeDescription = (formData.get('type_description') as string | null)?.replace(/\s+/g, ' ').trim() || null

  return { title, type, typeDescription, eventDate, startTime, endTime, facilitator, venue, virtualLink, description, maxParticipants }
}

function validate(fields: ReturnType<typeof readFields>): { error: string; fieldErrors: Record<string, string> } | null {
  const { title, type, typeDescription, eventDate, startTime, endTime, facilitator, venue } = fields
  if (!title) return fieldFail('title', 'Event title is required.')
  if (!type) return fieldFail('type', 'Event type is required.')
  if (type === 'other' && !typeDescription) return fieldFail('type_description', 'Describe the event type.')
  if (typeDescription && typeDescription.length > TYPE_DESCRIPTION_MAX) {
    return fieldFail('type_description', `Keep the event type description to ${TYPE_DESCRIPTION_MAX} characters or fewer.`)
  }
  if (!eventDate) return fieldFail('event_date', 'Event date is required.')
  if (!startTime) return fieldFail('start_time', 'Start time is required.')
  if (endTime && endTime <= startTime) return fieldFail('end_time', 'End time must be after the start time.')
  if (!facilitator) return fieldFail('facilitator', 'Primary facilitator is required.')
  if (!venue) return fieldFail('venue', 'Venue / location is required.')
  return null
}

type ServerClient = Awaited<ReturnType<typeof createClient>>

async function getCaller(supabase: ServerClient): Promise<EventCaller> {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(await loginPath())
  const { data: profile } = await supabase.from('profiles').select('role, club_id').eq('id', user.id).single()
  return { id: user.id, role: profile?.role ?? null, club_id: profile?.club_id ?? null }
}

// Champions need "Schedule Events" for every kind of event (HMM-544); the database checks it too.
function maySchedule(supabase: ServerClient, caller: EventCaller, doing: string, eventId?: string) {
  return requirePermission({ id: caller.id, role: caller.role, supabase }, {
    anyOf: [SCHEDULE_EVENTS_PERMISSION], doing, entityType: 'event', entityId: eventId,
  })
}

async function activeClubIds(supabase: ServerClient): Promise<Set<string>> {
  const { data } = await supabase.from('clubs').select('id').eq('is_active', true)
  return new Set((data ?? []).map(c => c.id as string))
}

// The event as the caller can see it (RLS), with its clubs.
async function loadEvent(supabase: ServerClient, eventId: string) {
  const { data } = await supabase
    .from('events')
    .select(`id, title, created_by, is_cancelled, ${EVENT_CLUBS_EMBED}`)
    .eq('id', eventId)
    .maybeSingle()
  return data
}

// The database refuses anything the checks above miss (RLS, save_event,
// the "all clubs or at least one club" trigger); turn those into plain words.
function describeSaveError(error: { code?: string; message?: string }): string {
  const message = error.message ?? ''
  if (message.includes('row-level security')) return "You don't have permission to do that for this event or club."
  // Our own rule messages (e.g. "Describe the event type.") pass through;
  // Postgres's own wording never does (Review Finding 13a).
  return describeDbError(error, { fallback: 'The event could not be saved. Please try again.' }).message
}

// The database refusing a missing type description belongs next to that field.
function saveFailure(error: { code?: string; message?: string }): EventActionState {
  const message = describeSaveError(error)
  return /event type/.test(message) ? fieldFail('type_description', message) : { error: message }
}

function saveArgs(fields: ReturnType<typeof readFields>, allClubs: boolean, clubIds: string[]) {
  // The form's date and times are Sri Lanka time (see lib/org-date.ts).
  const startsAt = orgDateTimeToIso(fields.eventDate!, fields.startTime!)
  const endsAt = fields.endTime ? orgDateTimeToIso(fields.eventDate!, fields.endTime) : null
  return {
    p_title: fields.title,
    p_type: fields.type,
    p_type_description: fields.type === 'other' ? fields.typeDescription : null,
    p_starts_at: startsAt,
    p_ends_at: endsAt,
    p_venue: fields.venue,
    p_description: fields.description,
    p_max_participants: fields.maxParticipants ? parseInt(fields.maxParticipants, 10) : null,
    p_facilitator: fields.facilitator,
    p_virtual_link: fields.virtualLink,
    p_is_all_clubs: allClubs,
    p_club_ids: clubIds,
  }
}

function revalidateEvents() {
  revalidatePath('/super-admin/events')
  revalidatePath('/champion/events')
  revalidatePath('/super-admin')
  revalidatePath('/champion')
}

// Super Admin: all clubs or any active clubs. Champion: their own club only.
// save_event creates the event and its clubs in one transaction, under the
// caller's own RLS.
export async function createEventAction(
  _prev: EventActionState,
  formData: FormData
): Promise<EventActionState> {
  const fields = readFields(formData)
  const validationError = validate(fields)
  if (validationError) return validationError

  const supabase = await createClient()
  const caller = await getCaller(supabase)
  const allowed = await maySchedule(supabase, caller, 'schedule events')
  if (!allowed.ok) return { error: allowed.message }
  const choice = readClubChoice(formData)
  const clubError = checkClubChoice(caller, choice, await activeClubIds(supabase))
  if (clubError) return fieldFail('club_ids', clubError)

  const args = saveArgs(fields, choice.allClubs, choice.clubIds)
  const { data: eventId, error } = await supabase.rpc('save_event', { p_event_id: null, ...args })
  if (error || !eventId) return saveFailure(error ?? {})

  await writeAuditLog({
    actorId: caller.id,
    action: 'event.created',
    entityType: 'event',
    entityId: eventId as string,
    details: { title: fields.title, type: fields.type, starts_at: args.p_starts_at, all_clubs: choice.allClubs, club_ids: choice.clubIds },
  })

  revalidateEvents()
  return { success: true }
}

// Super Admin: any event, including its clubs. Champion: only an event they
// created for their own club alone, and its club stays their club.
export async function updateEventAction(
  _prev: EventActionState,
  formData: FormData
): Promise<EventActionState> {
  const eventId = formData.get('event_id') as string
  const fields = readFields(formData)
  const validationError = validate(fields)
  if (validationError) return validationError

  const supabase = await createClient()
  const caller = await getCaller(supabase)
  const event = await loadEvent(supabase, eventId)
  if (!event) return { error: 'Event not found.' }
  if (!canManageEvent(caller, event)) return { error: MSG_CANT_MANAGE }
  const allowed = await maySchedule(supabase, caller, 'edit events', eventId)
  if (!allowed.ok) return { error: allowed.message }

  const choice = readClubChoice(formData)
  const clubError = checkClubChoice(caller, choice, await activeClubIds(supabase), eventClubIds(event))
  if (clubError) return fieldFail('club_ids', clubError)

  const args = saveArgs(fields, choice.allClubs, choice.clubIds)
  const { error } = await supabase.rpc('save_event', { p_event_id: eventId, ...args })
  if (error) return saveFailure(error)

  await writeAuditLog({
    actorId: caller.id,
    action: 'event.updated',
    entityType: 'event',
    entityId: eventId,
    details: { title: fields.title, type: fields.type, starts_at: args.p_starts_at, all_clubs: choice.allClubs, club_ids: choice.clubIds },
  })

  revalidateEvents()
  return { success: true }
}

// Events are cancelled, never deleted (Story 6.1 / checklist 2.4).
export async function cancelEventAction(
  _prev: EventActionState,
  formData: FormData
): Promise<EventActionState> {
  const eventId = formData.get('event_id') as string

  const supabase = await createClient()
  const caller = await getCaller(supabase)
  const event = await loadEvent(supabase, eventId)
  if (!event) return { error: 'Event not found.' }
  if (!canManageEvent(caller, event)) return { error: MSG_CANT_MANAGE }
  const allowed = await maySchedule(supabase, caller, 'cancel events', eventId)
  if (!allowed.ok) return { error: allowed.message }

  const { data: updated, error } = await supabase
    .from('events')
    .update({ is_cancelled: true })
    .eq('id', eventId)
    .select('id')

  if (error) return { error: describeSaveError(error) }
  if (!updated || updated.length === 0) return { error: MSG_CANT_MANAGE }

  await writeAuditLog({
    actorId: caller.id,
    action: 'event.cancelled',
    entityType: 'event',
    entityId: eventId,
    details: { title: event.title },
  })

  revalidateEvents()
  return { success: true }
}
