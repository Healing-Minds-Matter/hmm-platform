import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { ChampionPermissionsCard } from './champion-permissions-card'
import { loadChampionPermissions } from './load-champion-permissions'

export const metadata = { title: 'Champion Permissions — HMM Super Admin' }

export default async function ChampionPermissionsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()

  const { data: champion } = await supabase
    .from('profiles')
    .select('id, full_name, is_active')
    .eq('id', id)
    .eq('role', 'champion')
    .maybeSingle()

  if (!champion) notFound()

  const { rows, error } = await loadChampionPermissions(supabase, id)

  return (
    // Opened directly (not from the champion page): the same panel, as a card.
    <div data-hmm-page className="p-6 max-sm:p-4">
      <div className="mx-auto h-[min(900px,calc(100dvh-120px))] max-w-[760px] overflow-hidden rounded-2xl">
        <ChampionPermissionsCard
          champion={champion}
          rows={rows}
          error={error}
        />
      </div>
    </div>
  )
}
