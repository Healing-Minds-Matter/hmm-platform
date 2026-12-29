'use client'

// The "Only people I pick" list for announcements (sheet row 38), HMM-632:
// people are searched on the server as you type (the first 25), and the people
// already picked are looked up by id, instead of loading everyone in the
// chosen clubs at once (Supabase stops at 1,000 rows).

import { useEffect, useState } from 'react'
import { cohortPeopleByIdsAction, searchCohortPeopleAction } from '@/actions/announcements'
import { PEOPLE_SEARCH_LIMIT, type PickerPerson } from '@/lib/permission-form-view'

/** How long typing pauses before the server is asked (ms). */
const SEARCH_DELAY_MS = 200

export type CohortPeople = {
  /** The picked people still in the chosen clubs (all of `selected` until that is known). */
  chosen: string[]
  /** People to show: the picked ones first, then the search results. */
  shown: PickerPerson[]
  /** Both the picked people and the search have answered for these clubs. */
  loaded: boolean
  failed: boolean
  /** The search stopped at its limit: there may be more people. */
  more: boolean
  /** The picked people have been checked for these clubs (without an error). */
  checked: boolean
}

export function useCohortPeople(clubIds: string[], selected: string[], query: string): CohortPeople {
  const key = [...clubIds].sort().join(',')
  const selectedKey = [...selected].sort().join(',')
  const [picked, setPicked] = useState<{ key: string; people: PickerPerson[]; failed: boolean } | null>(null)
  // `seen`: everyone any search returned for these clubs, so a person just
  // ticked stays picked when the next search no longer lists them.
  const [results, setResults] = useState<{ key: string; query: string; people: PickerPerson[]; seen: PickerPerson[]; failed: boolean } | null>(null)

  // The picked people: still active in these clubs?
  useEffect(() => {
    let live = true
    const ids = selectedKey ? selectedKey.split(',') : []
    const clubs = key ? key.split(',') : []
    const ask = !ids.length || !clubs.length ? Promise.resolve([]) : cohortPeopleByIdsAction(clubs, ids)
    ask.then(people => { if (live) setPicked({ key, people, failed: false }) }, () => { if (live) setPicked({ key, people: [], failed: true }) })
    return () => { live = false }
  }, [key, selectedKey])

  // The search.
  useEffect(() => {
    let live = true
    const clubs = key ? key.split(',') : []
    const timer = setTimeout(() => {
      const ask = !clubs.length ? Promise.resolve([]) : searchCohortPeopleAction(clubs, query)
      const save = (people: PickerPerson[], failed: boolean) => {
        if (live) setResults(prev => ({ key, query, people, failed, seen: [...(prev?.key === key ? prev.seen : []), ...people] }))
      }
      ask.then(people => save(people, false), () => save([], true))
    }, query ? SEARCH_DELAY_MS : 0)
    return () => { live = false; clearTimeout(timer) }
  }, [key, query])

  const pickedNow = picked?.key === key ? picked : null
  const resultsNow = results?.key === key ? results : null
  const failed = !!pickedNow?.failed || !!resultsNow?.failed
  const loaded = !!pickedNow && !!resultsNow && resultsNow.query === query

  // A person is known to be valid if the database just returned them for these clubs.
  const valid = new Map<string, PickerPerson>()
  for (const p of pickedNow?.people ?? []) valid.set(p.id, p)
  for (const p of resultsNow?.seen ?? []) valid.set(p.id, p)
  const chosen = pickedNow && !failed ? selected.filter(id => valid.has(id)) : selected

  const found = resultsNow?.people ?? []
  const chosenPeople = chosen.flatMap(id => (valid.has(id) ? [valid.get(id)!] : []))
    .sort((a, b) => a.full_name.localeCompare(b.full_name))
  const q = query.trim()
  // Picked people stay in view (so they can be unticked), unless a search leaves them out.
  const pickedShown = q ? chosenPeople.filter(p => found.some(f => f.id === p.id)) : chosenPeople
  const shown = [...pickedShown, ...found.filter(p => !pickedShown.some(c => c.id === p.id))]

  return { chosen, shown, loaded, failed, more: found.length >= PEOPLE_SEARCH_LIMIT, checked: !!pickedNow && !failed }
}
