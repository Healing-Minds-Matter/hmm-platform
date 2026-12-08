// HMM-463: build a PostgREST `.or()` filter that searches several columns for
// what a person typed, treating the text as plain text.
//
// Before, the typed text was put straight into the filter string, so a comma,
// full stop, colon or bracket could break the search or add filter conditions
// of the person's own. Now:
//   1. LIKE wildcards (`%`, `_`) and the LIKE escape `\` are escaped, so they
//      match themselves.
//   2. The whole pattern is wrapped in double quotes (PostgREST's way to keep
//      `, . : ( )` inside a value), with `"` and `\` escaped inside the quotes.
// Note: PostgREST also reads `*` in a like pattern as "anything"; it can't be
// escaped, so a `*` can only widen the matches, never change the query.

/** Escape LIKE wildcards so the text matches itself. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`)
}

/** Quote a value for a PostgREST filter string (logic trees such as `or`). */
export function quoteFilterValue(value: string): string {
  return `"${value.replace(/[\\"]/g, (c) => `\\${c}`)}"`
}

/**
 * `col1.ilike."%text%",col2.ilike."%text%"` for `.or()`: any column contains
 * the typed text (case-insensitive). Returns null when there's nothing to search.
 */
export function orIlikeContains(columns: readonly string[], text: string | null | undefined): string | null {
  const trimmed = (text ?? '').trim()
  if (!trimmed || columns.length === 0) return null
  const pattern = quoteFilterValue(`%${escapeLike(trimmed)}%`)
  return columns.map((col) => `${col}.ilike.${pattern}`).join(',')
}
