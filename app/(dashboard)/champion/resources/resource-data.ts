import 'server-only'
import type { createClient } from '@/lib/supabase/server'
import type { ChampionResource } from './resource-list'
import { isExternalUrl } from './resource-list'

// Loading for the Champion Learning Resources pages (Champion redesign 14),
// with the signed-in Champion's own session only. The database decides what a
// Champion may read (published, visible to Champions, go-live date reached,
// not deleted); these queries also ask for published resources only, as the
// pages did before.

type ServerClient = Awaited<ReturnType<typeof createClient>>

const COLUMNS = 'id, title, description, type, category, publication_date, created_at, content_url, content_text'
/** How long a signed link to a private file lasts: 1 hour, as before. */
export const SIGNED_LINK_SECONDS = 3600

type Row = {
  id: string; title: string; description: string | null; type: string; category: string | null
  publication_date: string; created_at: string; content_url: string | null; content_text: string | null
}

/**
 * The link that opens a resource, exactly as before: an external link as it
 * is, or a 1-hour signed link to the private file made for this viewer;
 * null when there is nothing to open (or signing failed).
 */
export async function resourceLink(supabase: ServerClient, contentUrl: string | null): Promise<string | null> {
  if (!contentUrl) return null
  if (isExternalUrl(contentUrl)) return contentUrl
  const { data } = await supabase.storage.from('resources').createSignedUrl(contentUrl, SIGNED_LINK_SECONDS)
  return data?.signedUrl ?? null
}

const toResource = (r: Row, link: string | null): ChampionResource => ({
  id: r.id, title: r.title, description: r.description, type: r.type, category: r.category,
  publication_date: r.publication_date, created_at: r.created_at, content_url: r.content_url,
  has_text: !!r.content_text?.trim(), link,
})

/** Every resource the Champion can read; `withLinks` also makes each one's open link. */
export async function loadChampionResources(supabase: ServerClient, { withLinks }: { withLinks: boolean }): Promise<{ rows: ChampionResource[]; failed: boolean }> {
  const { data, error } = await supabase.from('resources').select(COLUMNS).eq('status', 'published')
  const rows = (data ?? []) as Row[]
  return {
    rows: await Promise.all(rows.map(async r => toResource(r, withLinks ? await resourceLink(supabase, r.content_url) : null))),
    failed: !!error,
  }
}

/** One resource with its text and open link, or null when the Champion can't read it. */
export async function loadChampionResource(supabase: ServerClient, id: string): Promise<(ChampionResource & { content_text: string | null }) | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null
  const { data } = await supabase.from('resources').select(COLUMNS).eq('id', id).eq('status', 'published').maybeSingle()
  if (!data) return null
  const r = data as Row
  return { ...toResource(r, await resourceLink(supabase, r.content_url)), content_text: r.content_text }
}
