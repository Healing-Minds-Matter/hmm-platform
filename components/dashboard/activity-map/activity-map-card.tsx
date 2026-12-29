// Super Admin dashboard: "Gatekeeper activity across Sri Lanka" map card
// (portal redesign, Dec 2026). Reads, with the signed-in Super Admin's client
// so RLS applies as everywhere else, what the map needs: active clubs and
// their districts, the active Champions and Gatekeepers in them, their current
// certificates, and events in the next 30 days. lib/dashboard-activity-map.ts
// turns the rows into the figures.

import { createClient } from '@/lib/supabase/server'
import { loadCertSummary } from '@/lib/cert-summary.server'
import { EVENT_CLUBS_EMBED } from '@/lib/event-clubs'
import { MAP_EVENT_DAYS, activityMapData, type MapEvent, type MapPerson } from '@/lib/dashboard-activity-map'
import { dataOf, tryLoad } from '@/lib/load-error'
import { LoadErrorCard } from '@/components/load-error'
import { ActivityMap } from './activity-map'

export async function ActivityMapCard() {
  const data = await tryLoad(loadActivityMap)
  // HMM-631: a failed read is not shown as an empty map.
  if (!data) return <LoadErrorCard title="Gatekeeper activity across Sri Lanka" delay={240} />
  return <ActivityMap data={data} />
}

async function loadActivityMap() {
  const supabase = await createClient()
  const clubs = dataOf(await supabase.from('clubs').select('id, name, district').eq('is_active', true), 'clubs')
  const clubIds = (clubs ?? []).map(c => c.id)
  const now = new Date()
  const until = new Date(now.getTime() + MAP_EVENT_DAYS * 24 * 60 * 60 * 1000)

  const [people, certs, events] = await Promise.all([
    clubIds.length
      ? supabase.from('profiles').select('id, full_name, role, club_id').in('role', ['champion', 'gatekeeper']).eq('is_active', true).in('club_id', clubIds)
        .then(r => dataOf(r, 'people'))
      : Promise.resolve([] as MapPerson[]),
    loadCertSummary(supabase),
    supabase.from('events').select(`id, ${EVENT_CLUBS_EMBED}`).eq('is_cancelled', false)
      .gt('starts_at', now.toISOString()).lte('starts_at', until.toISOString())
      .then(r => dataOf(r, 'events')),
  ])

  return activityMapData({
    clubs: clubs ?? [],
    people: (people ?? []) as MapPerson[],
    certsByHolder: certs.byHolder,
    events: (events ?? []) as MapEvent[],
  })
}
