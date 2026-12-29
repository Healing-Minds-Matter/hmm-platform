import { createClient } from '@/lib/supabase/server'
import { AccessView } from './access-view'
import { loadAccess } from './load-access'
import { PersonSearch } from './person-search'

export type CheckPageProps = { searchParams: Promise<{ user?: string | string[] }> }

// "Check a person's access" as a full page: the same as the sheet, in a card.
// Choosing a person here goes to /check/person, not /check: the sheet route
// (@modal/(.)check) catches every in-app move to /check from a Permissions
// address, this page included, and would open over it (HMM-502).
export async function CheckPage({ searchParams }: CheckPageProps) {
  const { user } = await searchParams
  const result = await loadAccess(await createClient(), user)
  return (
    <section aria-labelledby="check-title" className="hmm-card mx-auto flex w-full max-w-[620px] flex-col gap-5 p-6 hover:transform-none! max-sm:p-4">
      <div>
        <h2 id="check-title" className="m-0 font-[family-name:var(--font-inter)]! text-[18px] font-bold! tracking-[-0.01em]! text-hmm-ink">Check a person’s access</h2>
        <p className="m-0 mt-0.5 text-[12.5px] text-hmm-muted">See exactly what one person can do, and why.</p>
      </div>
      <PersonSearch path="/super-admin/permissions/check/person" currentId={result.kind === 'person' ? result.person.id : undefined} />
      <AccessView result={result} />
    </section>
  )
}
