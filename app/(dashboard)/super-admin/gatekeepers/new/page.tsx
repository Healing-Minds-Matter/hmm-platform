import { createClient } from '@/lib/supabase/server'
import { awardableTypes } from '@/lib/certifications.server'
import { AddGatekeeperSheet } from '../add-gatekeeper-sheet'

export const metadata = { title: 'Add Gatekeeper — HMM Super Admin' }

export default async function NewGatekeeperPage() {
  const supabase = await createClient()
  const [{ data: clubs }, { data: champions }, certTypes] = await Promise.all([
    supabase.from('clubs').select('id, name, club_code').eq('is_active', true).order('name'),
    supabase.from('profiles').select('id, full_name, club_id').eq('role', 'champion').eq('is_active', true).order('full_name'),
    awardableTypes(supabase),
  ])

  return (
    // Opened directly (not from the Gatekeepers list): the same panel, as a card.
    <div data-hmm-page className="p-6 max-sm:p-4">
      <div className="mx-auto h-[min(900px,calc(100dvh-120px))] max-w-[560px] overflow-hidden rounded-2xl">
        <AddGatekeeperSheet clubs={clubs ?? []} champions={champions ?? []} certTypes={certTypes} />
      </div>
    </div>
  )
}
