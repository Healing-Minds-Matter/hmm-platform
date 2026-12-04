import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { ChampionPermissionsCard } from './champion-permissions-card'
import { type EffectiveRow } from '@/app/(dashboard)/super-admin/permissions/effective/effective-permissions-table'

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

  const { data: rows, error } = await supabase.rpc('list_effective_permissions', { p_user_id: id })

  return (
    // Opened directly (not from the champion page): the same panel, as a card.
    <div data-hmm-page className="p-6 max-sm:p-4">
      <div className="mx-auto h-[min(900px,calc(100dvh-120px))] max-w-[760px] overflow-hidden rounded-2xl">
        <ChampionPermissionsCard
          champion={champion}
          rows={(rows ?? []) as EffectiveRow[]}
          error={error ? "This person’s permissions couldn’t be loaded. Please refresh the page and try again." : undefined}
        />
      </div>
    </div>
  )
}
