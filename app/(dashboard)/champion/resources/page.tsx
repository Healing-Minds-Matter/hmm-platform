import { redirect } from 'next/navigation'
import { loginPath } from '@/lib/login-redirect.server'
import { createClient } from '@/lib/supabase/server'
import { loadChampionResources } from './resource-data'
import { ResourcesList } from './resources-list'

export const metadata = { title: 'Resources — HMM Champion' }

// Champion Learning Resources (Champion redesign 14; design: the prototype's
// Resources page). Read only. Champions browse every resource the database
// lets them read: published, visible to Champions, go-live date reached, not
// deleted (platform-wide, not club-scoped); this page also asks for published
// ones only, as before. Loaded once; resources-list.tsx searches, filters,
// orders and lays them out.
export default async function ChampionResourcesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(await loginPath())

  const { rows, failed } = await loadChampionResources(supabase, { withLinks: true })
  return <ResourcesList rows={rows} loadFailed={failed} />
}
