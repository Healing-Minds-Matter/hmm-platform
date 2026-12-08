import { createClient } from '@/lib/supabase/server'
import { AccessView } from './access-view'
import { loadAccess } from './load-access'
import { PersonSearch } from './person-search'

export const metadata = { title: 'Check a Person’s Access — HMM Super Admin' }

// Opened directly (a link in a new tab, or a refresh): the same as the sheet,
// in a card on the page.
export default async function CheckAccessPage({ searchParams }: { searchParams: Promise<{ user?: string | string[] }> }) {
  const { user } = await searchParams
  const result = await loadAccess(await createClient(), user)
  return (
    <section aria-labelledby="check-title" className="hmm-card mx-auto flex w-full max-w-[620px] flex-col gap-5 p-6 hover:transform-none! max-sm:p-4">
      <div>
        <h2 id="check-title" className="m-0 font-[family-name:var(--font-inter)]! text-[18px] font-bold! tracking-[-0.01em]! text-hmm-ink">Check a person’s access</h2>
        <p className="m-0 mt-0.5 text-[12.5px] text-hmm-muted">See exactly what one person can do, and why.</p>
      </div>
      <PersonSearch currentId={result.kind === 'person' ? result.person.id : undefined} />
      <AccessView result={result} />
    </section>
  )
}
