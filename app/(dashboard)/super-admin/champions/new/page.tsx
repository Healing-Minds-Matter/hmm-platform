import { createClient } from '@/lib/supabase/server'
import { CreateChampionForm } from '../create-champion-form'

export const metadata = { title: 'Create Champion — HMM Super Admin' }

export default async function NewChampionPage() {
  const supabase = await createClient()
  const { data: clubs } = await supabase
    .from('clubs')
    .select('id, name')
    .eq('is_active', true)
    .order('name')

  return (
    // Opened directly (not from the Champions list): the same panel, as a card.
    <div data-hmm-page className="p-6 max-sm:p-4">
      <div className="mx-auto h-[min(900px,calc(100dvh-120px))] max-w-[500px] overflow-hidden rounded-2xl">
        <CreateChampionForm clubs={clubs ?? []} />
      </div>
    </div>
  )
}
