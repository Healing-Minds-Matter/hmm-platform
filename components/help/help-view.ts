// Pure helpers for the Champion Help page (Champion redesign 2). Copies of the
// Super Admin Help page's helpers (app/(dashboard)/super-admin/help/help-view.ts),
// kept here so the Champion page doesn't depend on the Super Admin folder.
// Search itself is searchManual in lib/help/topics.ts, as before.
import type { HelpSection } from '@/lib/help/types'

export type TextPart = { text: string; hit: boolean }

/** `text` cut into parts, marking every word of `query` (case-insensitive). */
export function highlightParts(text: string, query: string): TextPart[] {
  // Longest first, so "passwords" is marked whole when both it and "pass" are searched.
  const words = [...new Set(query.toLowerCase().split(/\s+/).filter(Boolean))].sort((a, b) => b.length - a.length)
  if (!words.length) return [{ text, hit: false }]
  const re = new RegExp(`(${words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi')
  // Splitting on a capturing group puts the matches at the odd positions.
  return text.split(re).map((part, i) => ({ text: part, hit: i % 2 === 1 })).filter(p => p.text !== '')
}

/** The anchor of one answer, as before: "<section>-<answer>". */
export const answerAnchor = (sectionId: string, articleId: string) => `${sectionId}-${articleId}`

/**
 * What a URL hash points at: a section (the header's ? icon links to
 * #<section>), or one answer in it (#<section>-<answer>). Null for an old or
 * mistyped link.
 */
export function hashTarget(sections: HelpSection[], hash: string): { section: string; answer: string | null } | null {
  let id = hash.replace(/^#/, '')
  try { id = decodeURIComponent(id) } catch { /* not valid encoding: compare as it is */ }
  if (!id) return null
  for (const s of sections) {
    if (s.id === id) return { section: s.id, answer: null }
    const a = s.articles.find(a => answerAnchor(s.id, a.id) === id)
    if (a) return { section: s.id, answer: a.id }
  }
  return null
}

/**
 * The page a section is about, for its "Open …" link, named as in the
 * sidebar. Signing in has no page of its own, so no link.
 */
export const SECTION_PAGE_NAME: Record<string, string> = {
  dashboard: 'Dashboard',
  gatekeepers: 'Gatekeepers',
  certifications: 'Certifications',
  events: 'Events',
  announcements: 'Announcements',
  resources: 'Resources',
}

export function sectionPage(section: HelpSection): { href: string; name: string } | null {
  const name = SECTION_PAGE_NAME[section.id]
  const href = section.paths[0]
  return name && href ? { href, name } : null
}
