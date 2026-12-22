'use client'

// Shows that a list is updating after a filter, sort, search or page change
// (portal redesign, Dec 2026). Each change is a server round trip that can take
// a few seconds; without a cue the click looks like it did nothing.
// Wrap the list in <PendingNavProvider>, navigate with usePendingNav().navigate
// or <PendingLink>, and put the part that changes inside <PendingArea>.

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createContext, useContext, useTransition, type ComponentProps, type ReactNode } from 'react'

type PendingNav = { pending: boolean; navigate: (href: string, opts?: { replace?: boolean }) => void }

const Ctx = createContext<PendingNav | null>(null)

export function PendingNavProvider({ children }: { children: ReactNode }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  // Inside a transition, `pending` stays true until the new page has rendered.
  const navigate = (href: string, opts?: { replace?: boolean }) =>
    startTransition(() => {
      if (opts?.replace) router.replace(href, { scroll: false })
      else router.push(href, { scroll: false })
    })
  return <Ctx.Provider value={{ pending, navigate }}>{children}</Ctx.Provider>
}

export function usePendingNav(): PendingNav {
  const nav = useContext(Ctx)
  if (!nav) throw new Error('usePendingNav must be used inside <PendingNavProvider>')
  return nav
}

/** A Link that marks the list as updating. Modified clicks (new tab etc.) behave as normal links. */
export function PendingLink({ href, onClick, ...rest }: Omit<ComponentProps<typeof Link>, 'href'> & { href: string }) {
  const { navigate } = usePendingNav()
  return (
    <Link
      href={href}
      scroll={false}
      {...rest}
      onClick={e => {
        onClick?.(e)
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
        e.preventDefault()
        navigate(href)
      }}
    />
  )
}

/** Dims its content and shows a thin loading bar while the list updates. */
export function PendingArea({ children, label = 'Updating the list…' }: { children: ReactNode; label?: string }) {
  const { pending } = usePendingNav()
  return (
    <div aria-busy={pending} className="relative">
      <span role="status" className="sr-only">{pending ? label : ''}</span>
      {pending && (
        <div aria-hidden="true" className="absolute inset-x-0 top-0 z-10 h-[3px] overflow-hidden">
          <span className="block h-full w-full animate-pulse bg-hmm-amber motion-reduce:animate-none" />
        </div>
      )}
      <div className={`transition-opacity duration-150 ${pending ? 'pointer-events-none opacity-50' : ''}`}>{children}</div>
    </div>
  )
}
