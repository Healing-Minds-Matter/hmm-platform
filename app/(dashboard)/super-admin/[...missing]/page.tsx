import { notFound } from 'next/navigation'

// HMM-555: an address in this portal that doesn't exist shows the portal's own
// "Page not found" (with the menu), not the framework's plain black page.
// Every real page is more specific, so it always wins over this one.
// The tab title comes from here: Next writes page metadata, not the
// not-found file's.
export const metadata = { title: 'Page not found — HMM Super Admin' }

export default function MissingPage() {
  notFound()
}
