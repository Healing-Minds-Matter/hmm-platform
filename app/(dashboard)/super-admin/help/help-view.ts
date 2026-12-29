// Pure helpers for the Super Admin Help page (HMM-489). Search itself is
// searchManual in lib/help/topics.ts, shared with the Champion help page.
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

/** "12 answers", "1 answer"; what the search found, for the line under the box. */
export function answerCount(sections: HelpSection[]): string {
  const n = sections.reduce((sum, s) => sum + s.articles.length, 0)
  return n === 0 ? 'No answers' : `${n} ${n === 1 ? 'answer' : 'answers'}`
}

/** The page a section is about, for its "Open …" link; null when it has none. */
export function sectionPage(section: HelpSection): string | null {
  return section.paths[0] ?? null
}

/** The section a URL hash points at, or null (e.g. an old or mistyped link). */
export function sectionFromHash(sections: HelpSection[], hash: string): string | null {
  let id = hash.replace(/^#/, '')
  try { id = decodeURIComponent(id) } catch { /* not valid encoding: compare as it is */ }
  return sections.find(s => s.id === id)?.id ?? null
}
