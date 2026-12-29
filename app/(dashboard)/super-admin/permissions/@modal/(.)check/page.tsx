import { createClient } from '@/lib/supabase/server'
import { AccessView } from '../../check/access-view'
import { CheckSheet } from '../../check/check-sheet'
import { loadAccess } from '../../check/load-access'
import { PersonSearch } from '../../check/person-search'

// Tab title while this page or its sheet is open (HMM-508).
export const metadata = { title: 'Check a Person’s Access — HMM Super Admin' }

// "Check a person's access" opened from the page: a side sheet over the tab.
export default async function InterceptedCheckAccessPage({ searchParams }: { searchParams: Promise<{ user?: string | string[] }> }) {
  const { user } = await searchParams
  const result = await loadAccess(await createClient(), user)
  return (
    <CheckSheet>
      <PersonSearch currentId={result.kind === 'person' ? result.person.id : undefined} />
      <AccessView result={result} />
    </CheckSheet>
  )
}
