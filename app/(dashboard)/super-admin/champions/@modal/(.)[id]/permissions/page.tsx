import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { ChampionPermissionsModal } from '../../../[id]/permissions/champion-permissions-modal'
import { loadChampionPermissions } from '@/app/(dashboard)/super-admin/champions/[id]/permissions/load-champion-permissions'

// Tab title while this page or its sheet is open (HMM-508).
export const metadata = { title: 'Champion Permissions — HMM Super Admin' }

export default async function InterceptedChampionPermissionsPage({ params }: { params: Promise<{ id: string }> }) {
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
    <ChampionPermissionsModal
      champion={champion}
      rows={rows}
      error={error}
    />
  )
}
