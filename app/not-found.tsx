import { NotFoundPanel } from '@/components/not-found-panel'
import { createClient } from '@/lib/supabase/server'

// The root not-found file may set the tab title (Next docs).
export const metadata = { title: 'Page not found — HMM Platform' }

// HMM-555: any other address that doesn't exist. The link goes to the
// person's own dashboard, or to sign in when nobody is signed in.
export default async function NotFound() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  let home = { href: '/', label: 'Go to sign in' }
  if (user) {
    const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
    if (profile?.role === 'super_admin') home = { href: '/super-admin', label: 'Go to your dashboard' }
    else if (profile?.role === 'champion') home = { href: '/champion', label: 'Go to your dashboard' }
  }
  return (
    <main className="flex min-h-screen items-start justify-center bg-hmm-page">
      <NotFoundPanel homeHref={home.href} homeLabel={home.label} />
    </main>
  )
}
