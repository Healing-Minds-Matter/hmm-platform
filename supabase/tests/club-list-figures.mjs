// Database tests for club_list_figures() (Release Readiness row V, HMM-457,
// migration 20261204000001): the Clubs and Champions lists' per-club counts.
// Checks the counts match the portal's old rules (count the rows, certified =
// any current valid/expiring-soon certificate), and who may call it: it runs
// with the caller's own access rules, so nobody counts what they can't see.
//
//   node supabase/tests/club-list-figures.mjs     (from the project root)
//
// LOCAL SUPABASE ONLY (refuses otherwise).
import './_local-only.mjs'

const { admin, newAnonClient, rlsSuite } = await import('./_rls-helpers.mjs')
const { check, mkClub, mkUser, onCleanup, run } = rlsSuite('rvclf')

const slToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo' }).format(new Date())
const daysFrom = (n) => new Date(Date.parse(slToday) + n * 864e5).toISOString().slice(0, 10)

// The pages' old way: read the rows and count them.
async function oldWay(clubId) {
  const { data: members } = await admin.from('profiles').select('id, role').eq('club_id', clubId).eq('is_active', true).in('role', ['champion', 'gatekeeper'])
  const ids = (members ?? []).map(m => m.id)
  const { data: certs } = ids.length
    ? await admin.from('certificate_statuses').select('holder_id, status').eq('is_current', true).is('removed_at', null).in('holder_id', ids)
    : { data: [] }
  const ok = new Set((certs ?? []).filter(c => c.status === 'valid' || c.status === 'expiring_soon').map(c => c.holder_id))
  return {
    gatekeepers: (members ?? []).filter(m => m.role === 'gatekeeper').length,
    people: ids.length,
    certified: ids.filter(id => ok.has(id)).length,
  }
}
const asNumbers = (r) => r && { gatekeepers: Number(r.gatekeepers), people: Number(r.people), certified: Number(r.certified) }
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

await run(async () => {
  const A = await mkClub('A')
  const B = await mkClub('B')
  const chA = await mkUser('chA', 'champion', A)
  const chA2 = await mkUser('chA2', 'champion', A)
  const gkA1 = await mkUser('gkA1', 'gatekeeper', A)
  const gkA2 = await mkUser('gkA2', 'gatekeeper', A)
  await mkUser('gkA3', 'gatekeeper', A)
  const gkAoff = await mkUser('gkAoff', 'gatekeeper', A)
  const gkB = await mkUser('gkB', 'gatekeeper', B)
  await mkUser('chB', 'champion', B)
  const sa = await mkUser('sa', 'super_admin', null)
  await admin.from('profiles').update({ is_active: false, deactivation_reason: 'manual' }).eq('id', gkAoff.id)

  // Certificates of different ages (their expiry comes from the type's
  // validity), one on an inactive holder (gkAoff) and one in club B.
  const certIds = []
  onCleanup(async () => {
    if (certIds.length) {
      await admin.from('certificate_events').delete().in('certificate_id', certIds)
      await admin.from('certificates').delete().in('id', certIds)
    }
  })
  const { data: type } = await admin.from('certification_types').select('id').limit(1).maybeSingle()
  check('a certification type exists to test with', !!type)
  for (const [holder, achieved] of [
    [gkA1, slToday],
    [chA2, daysFrom(-300)],
    [gkA2, daysFrom(-1500)],
    [gkAoff, slToday],
    [gkB, slToday],
  ]) {
    const { data, error } = await admin.from('certificates').insert({ holder_id: holder.id, type_id: type.id, achieved_on: achieved }).select('id').single()
    check('test certificate added', !error, error?.message)
    if (data) certIds.push(data.id)
  }

  const call = (db, ids) => db.rpc('club_list_figures', { p_club_ids: ids })
  const byClub = (data) => new Map((data ?? []).map(r => [r.club_id, asNumbers(r)]))

  // ── Super Admin: same numbers as the old way, both clubs ──
  const s = await call(sa.db, [A, B])
  check('Super Admin: may call it', !s.error, s.error?.message)
  const sMap = byClub(s.data)
  const oldA = await oldWay(A)
  const oldB = await oldWay(B)
  check('club A: matches the old count', same(sMap.get(A), oldA), `${JSON.stringify(sMap.get(A))} vs ${JSON.stringify(oldA)}`)
  check('club A: 3 active Gatekeepers and 5 active people (inactive left out)', sMap.get(A)?.gatekeepers === 3 && sMap.get(A)?.people === 5, JSON.stringify(sMap.get(A)))
  check('club A: someone is certified', sMap.get(A)?.certified >= 1, JSON.stringify(sMap.get(A)))
  check('club B: matches the old count', same(sMap.get(B), oldB), `${JSON.stringify(sMap.get(B))} vs ${JSON.stringify(oldB)}`)
  const only = await call(sa.db, [B])
  check('only the clubs asked about are returned', (only.data ?? []).length === 1 && only.data[0].club_id === B, JSON.stringify(only.data))

  // ── Champion: never more than their own access rules show ──
  const c = await call(chA.db, [A, B])
  check('Champion: may call it', !c.error, c.error?.message)
  const cMap = byClub(c.data)
  check('Champion A: gets nothing for club B', !cMap.has(B), JSON.stringify(c.data))
  const { data: visible } = await chA.db.from('profiles').select('id, role').eq('club_id', A).eq('is_active', true).in('role', ['champion', 'gatekeeper'])
  check('Champion A: counts only the club A people they can read', cMap.get(A)?.people === (visible ?? []).length, `${cMap.get(A)?.people} vs ${(visible ?? []).length}`)
  check('Champion A: club A Gatekeeper count is right', cMap.get(A)?.gatekeepers === 3, JSON.stringify(cMap.get(A)))

  // ── Gatekeeper: nothing beyond what they can read ──
  const g = await call(gkB.db, [A, B])
  check('Gatekeeper B: gets nothing for club A', !byClub(g.data).has(A), JSON.stringify(g.data))

  // ── Not signed in: can't call it ──
  const anon = await call(newAnonClient(), [A, B])
  check('not signed in: can’t call it', !!anon.error && (anon.error.code === 'PGRST202' || /permission denied/i.test(anon.error.message)), JSON.stringify(anon.error))

  // ── Read-only ──
  const { data: after } = await admin.from('profiles').select('id').in('club_id', [A, B])
  check('calling it changes no data', (after ?? []).length === 8, `${(after ?? []).length} profiles`)
})
