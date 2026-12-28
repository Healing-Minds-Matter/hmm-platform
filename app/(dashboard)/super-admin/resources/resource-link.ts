// Links to a resource's content for the Super Admin Resources pages (portal
// redesign, Dec 2026, HMM-340). The one place these pages make file links:
//
// - An external link (http/https) is used as it is, but only ever opened in a
//   new tab; it is never played or shown inside the page.
// - A stored file lives in the private "resources" bucket. Its link is a
//   short-lived signed link made for this viewer with createSignedUrl, valid
//   for 1 hour (as resource-view.tsx does). Never a public URL, never longer.
//
// The in-page preview on the detail page (Story 4.1 AC3) uses only that
// signed link: a stored MP4 plays in a <video>, a stored PDF shows in an
// <iframe>. Tech Lead review requested (HMM-340).

import { fileExt, isExternalUrl } from './resource-list'

export const BUCKET = 'resources'
/** How long a signed link to a private file lasts: 1 hour. */
export const SIGNED_LINK_SECONDS = 3600

/** The part of a Supabase client this needs: only createSignedUrl. */
export type SignedUrlClient = {
  storage: {
    from: (bucket: string) => {
      createSignedUrl: (path: string, expiresIn: number) => PromiseLike<{ data: { signedUrl: string } | null; error: unknown }>
    }
  }
}

export type ResourceLink =
  | { kind: 'external'; href: string }
  | { kind: 'file'; href: string }

/** The link that opens a resource's content, or null when there is none (or signing failed). */
export async function resourceLink(supabase: SignedUrlClient, contentUrl: string | null | undefined): Promise<ResourceLink | null> {
  if (!contentUrl) return null
  if (isExternalUrl(contentUrl)) return { kind: 'external', href: contentUrl }
  const { data } = await supabase.storage.from(BUCKET).createSignedUrl(contentUrl, SIGNED_LINK_SECONDS)
  return data?.signedUrl ? { kind: 'file', href: data.signedUrl } : null
}

export type PreviewKind = 'video' | 'pdf'

/**
 * Which in-page preview a resource gets: only a stored file (never an
 * external link) of a kind the browser shows itself: MP4 video, PDF.
 */
export function previewKind(type: string, link: ResourceLink | null, contentUrl: string | null | undefined): PreviewKind | null {
  if (!link || link.kind !== 'file') return null
  const ext = fileExt(contentUrl)
  if (type === 'video' && ext === 'MP4') return 'video'
  if (type === 'document' && ext === 'PDF') return 'pdf'
  return null
}
