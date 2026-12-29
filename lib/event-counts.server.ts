import 'server-only'
// HMM-632: the figures on the Events pages are counted by the database, so
// they stay right past 1,000 events (a plain select stops at 1,000 rows).

import type { createClient } from '@/lib/supabase/server'
import { EVENT_TYPE_OPTIONS } from '@/app/(dashboard)/super-admin/events/event-type'

type ServerClient = Awaited<ReturnType<typeof createClient>>

export type EventCounts = {
  /** Events (not cancelled) of each type. */
  typeCounts: Record<string, number>
  /** All events that aren't cancelled. */
  total: number
  /** Events starting in the window (null when they couldn't be counted). */
  inWindow: number | null
}

export async function loadEventCounts(supabase: ServerClient, window: { from: string; to: string }): Promise<EventCounts> {
  const live = () => supabase.from('events').select('id', { count: 'exact', head: true }).eq('is_cancelled', false)
  const [total, perType, inWindow] = await Promise.all([
    live(),
    Promise.all(EVENT_TYPE_OPTIONS.map(t => live().eq('type', t.value))),
    live().gte('starts_at', window.from).lt('starts_at', window.to),
  ])
  const typeCounts: Record<string, number> = {}
  EVENT_TYPE_OPTIONS.forEach((t, i) => { typeCounts[t.value] = perType[i].count ?? 0 })
  return {
    typeCounts,
    total: total.count ?? 0,
    inWindow: inWindow.error ? null : (inWindow.count ?? 0),
  }
}
