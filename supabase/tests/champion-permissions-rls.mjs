// Database tests for the Champion permissions (HMM-544), migration
// 20261222000000: edit_gatekeeper_profiles, deactivate_gatekeepers and
// schedule_qpr_sessions, each on and off, calling Supabase directly as each
// kind of user. Local Supabase only (CI): it never runs against the live project.
//
//   node supabase/tests/champion-permissions-rls.mjs     (from the project root)
import './_local-only.mjs'
import { admin, rlsSuite } from './_rls-helpers.mjs'

const { check, mkClub, mkUser, onCleanup, run } = rlsSuite('chperm')
const EDIT = 'edit_gatekeeper_profiles', DEACTIVATE = 'deactivate_gatekeepers', SCHEDULE = 'schedule_qpr_sessions'
const REFUSED = '42501'

await run(async () => {
  const A = await mkClub('A')
  const sa = await mkUser('sa', 'super_admin', null)
  const ch = await mkUser('ch', 'champion', A)
  const other = await mkUser('ch2', 'champion', A)
  const gk = await mkUser('gk', 'gatekeeper', A)
  // Never deactivated: deactivating someone also ends their sign-in.
  const reader = await mkUser('reader', 'gatekeeper', A)
  const groups = []
  onCleanup(async () => {
    await admin.from('events').delete().in('created_by', [ch.id, sa.id])
    await admin.from('role_delegations').delete().eq('delegate_id', ch.id)
    await admin.from('role_overrides').delete().in('user_id', [ch.id, other.id])
    for (const g of groups) await admin.from('permission_groups').delete().eq('id', g)
  })
  const must = ({ data, error }) => { if (error) throw error; return data }

  const setException = async (who, permission, value) => {
    must(await admin.from('role_overrides').delete().eq('user_id', who.id).eq('permission', permission))
    if (value !== null) must(await admin.from('role_overrides').insert({ user_id: who.id, permission, is_enabled: value, updated_by: sa.id }))
  }
  const profile = async () => must(await admin.from('profiles').select('full_name, is_active, club_id').eq('id', gk.id).single())
  let n = 0
  const edit = async () => {
    const name = `ZZ RLS renamed ${++n}`
    const { error } = await ch.db.from('profiles').update({ full_name: name }).eq('id', gk.id)
    return { saved: (await profile()).full_name === name, error }
  }
  const setActive = async (active, extra = {}) => {
    const { error } = await ch.db.from('profiles').update({ is_active: active, deactivation_reason: active ? null : 'manual', ...extra }).eq('id', gk.id)
    return { saved: (await profile()).is_active === active, error }
  }
  const saveEvent = (who, type = 'workshop', eventId = null) => who.db.rpc('save_event', {
    p_event_id: eventId, p_title: `ZZ RLS chperm ${++n}`, p_type: type, p_type_description: type === 'other' ? 'Test' : null,
    p_starts_at: new Date(Date.now() + 864e5).toISOString(), p_ends_at: null, p_venue: 'Test', p_description: null,
    p_max_participants: null, p_facilitator: 'Test', p_virtual_link: null, p_is_all_clubs: false, p_club_ids: [A],
  })

  // ── Migration contents ──
  const defaults = must(await admin.from('permissions').select('permission, is_enabled').eq('role', 'champion'))
  for (const key of ['manage_gatekeepers_add', 'bulk_import_gatekeepers', EDIT, DEACTIVATE, SCHEDULE]) {
    check(`Champion default is on: ${key}`, defaults.find(d => d.permission === key)?.is_enabled === true)
  }
  const label = must(await admin.from('permission_catalog').select('label').eq('key', SCHEDULE).single()).label
  check('the scheduling permission is labelled "Schedule Events"', label === 'Schedule Events', label)

  // ── On (role defaults) ──
  let r = await edit()
  check('edit on: can edit a Gatekeeper', r.saved, r.error?.message)
  r = await setActive(false)
  check('deactivate on: can deactivate', r.saved, r.error?.message)
  r = await setActive(true)
  check('deactivate on: can reactivate', r.saved, r.error?.message)

  // ── Edit off, deactivate on ──
  await setException(ch, EDIT, false)
  r = await edit()
  check('edit off: editing is refused, nothing saved', !r.saved && r.error?.code === REFUSED, r.error?.message ?? 'no error')
  check('…with a plain message', /permission to edit Gatekeepers/.test(r.error?.message ?? ''), r.error?.message)
  r = await setActive(false)
  check('edit off: deactivating still works', r.saved, r.error?.message)
  r = await setActive(true, { club_id: A })
  check('edit off: reactivating into the same club still works (what the web app sends)', r.saved, r.error?.message)
  const before = (await profile()).full_name
  r = await setActive(false, { full_name: 'ZZ RLS smuggled' })
  check('edit off: an edit can’t be hidden inside a deactivation', !r.saved && r.error?.code === REFUSED && (await profile()).full_name === before, r.error?.message ?? 'no error')
  await setException(ch, EDIT, null)

  // ── Deactivate off, edit on ──
  await setException(ch, DEACTIVATE, false)
  r = await setActive(false)
  check('deactivate off: deactivating is refused', !r.saved && r.error?.code === REFUSED, r.error?.message ?? 'no error')
  must(await admin.from('profiles').update({ is_active: false, deactivation_reason: 'manual' }).eq('id', gk.id))
  r = await setActive(true)
  check('deactivate off: reactivating is refused', !r.saved && r.error?.code === REFUSED, r.error?.message ?? 'no error')
  must(await admin.from('profiles').update({ is_active: true, deactivation_reason: null }).eq('id', gk.id))
  r = await edit()
  check('deactivate off: editing still works', r.saved, r.error?.message)
  await setException(ch, DEACTIVATE, null)

  // ── Events on: every type ──
  let eventId
  for (const type of ['qpr_session', 'awareness_program', 'workshop', 'other']) {
    const res = await saveEvent(ch, type)
    check(`schedule on: can create (${type})`, !res.error, res.error?.message)
    eventId = res.data ?? eventId
  }
  let ev = await saveEvent(ch, 'workshop', eventId)
  check('schedule on: can edit own event', !ev.error, ev.error?.message)

  // ── Events off ──
  const count = async () => (await admin.from('events').select('id', { count: 'exact', head: true }).eq('created_by', ch.id)).count
  const eventRow = async () => must(await admin.from('events').select('title, is_cancelled').eq('id', eventId).single())
  await setException(ch, SCHEDULE, false)
  const had = await count()
  for (const type of ['qpr_session', 'awareness_program', 'workshop', 'other']) {
    const res = await saveEvent(ch, type)
    check(`schedule off: creating is refused (${type})`, res.error?.code === REFUSED, res.error?.message ?? 'saved')
  }
  check('schedule off: no event was created', (await count()) === had)
  const title = (await eventRow()).title
  ev = await saveEvent(ch, 'workshop', eventId)
  check('schedule off: editing own event is refused', !!ev.error && (await eventRow()).title === title, 'saved')
  ev = await ch.db.from('events').update({ is_cancelled: true }).eq('id', eventId)
  check('schedule off: cancelling own event is refused', ev.error?.code === REFUSED && !(await eventRow()).is_cancelled, ev.error?.message ?? 'no error')
  for (const [who, name] of [[ch, 'the Champion'], [reader, 'a Gatekeeper']]) {
    const seen = await who.db.from('events').select('id').eq('id', eventId).maybeSingle()
    check(`schedule off: ${name} can still read the event`, seen.data?.id === eventId, seen.error?.message)
  }

  // ── Resolution order: exception > group (deny wins) > role default ──
  const mkGroup = async (value) => {
    const g = must(await admin.from('permission_groups').insert({ name: `ZZ RLS chperm ${++n} ${Date.now()}`, created_by: sa.id }).select('id').single()).id
    groups.push(g)
    must(await admin.from('group_permissions').insert({ group_id: g, permission: SCHEDULE, is_enabled: value, updated_by: sa.id }))
    must(await admin.from('group_members').insert({ group_id: g, user_id: ch.id, added_by: sa.id }))
  }
  await setException(ch, SCHEDULE, null)
  await mkGroup(false)
  check('a group Deny beats the role default', !!(await saveEvent(ch)).error)
  await mkGroup(true)
  check('between groups, Deny wins', !!(await saveEvent(ch)).error)
  await setException(ch, SCHEDULE, true)
  ev = await saveEvent(ch)
  check('an individual Allow beats a group Deny', !ev.error, ev.error?.message)
  await setException(ch, SCHEDULE, false)
  check('an individual Deny is refused again straight away', !!(await saveEvent(ch)).error)

  // ── Delegation (Story 9.4): borrows the delegator's access while active ──
  must(await admin.from('role_delegations').insert({
    delegator_id: other.id, delegate_id: ch.id, created_by: sa.id,
    starts_at: new Date(Date.now() - 3600e3).toISOString(), ends_at: new Date(Date.now() + 3600e3).toISOString(),
  }))
  ev = await saveEvent(ch)
  check('an active delegation from an allowed Champion lets them schedule', !ev.error, ev.error?.message)

  // ── Everyone else is unaffected ──
  let own = await reader.db.from('profiles').update({ full_name: 'ZZ RLS own name', preferred_language: 'si' }).eq('id', reader.id).select('full_name')
  check('Gatekeeper (mobile): can still edit their own profile', own.data?.[0]?.full_name === 'ZZ RLS own name', own.error?.message)
  await setException(other, EDIT, false)
  own = await other.db.from('profiles').update({ full_name: 'ZZ RLS champion own' }).eq('id', other.id).select('full_name')
  check('Champion with edit off: can still edit their own profile', own.data?.[0]?.full_name === 'ZZ RLS champion own', own.error?.message)
  const bySa = await sa.db.from('profiles').update({ is_active: false, deactivation_reason: 'manual' }).eq('id', gk.id).select('is_active')
  check('Super Admin: can still deactivate', bySa.data?.[0]?.is_active === false, bySa.error?.message)
  ev = await saveEvent(sa)
  check('Super Admin: can still create events', !ev.error, ev.error?.message)
})
