// Supabase sends back at most 1,000 rows per request and doesn't say it
// stopped there (row V of the 18 Nov web review, HMM-442). Anything that
// needs every row reads them in batches with these helpers instead.

// The server's cap. We ask for this many at a time.
export const ROW_BATCH = 1000

type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>

// Reads every row, one batch at a time, until a batch comes back empty.
// `page(from, to)` must run the same query with `.range(from, to)` and an
// order that ends in a unique column (e.g. `.order('id')`), so no row is
// skipped or read twice between batches. Moving on by the number of rows
// actually returned keeps it right even if the server's cap is lower.
// An error throws: a page that fails is better than numbers that are quietly wrong.
export async function fetchAllRows<T>(page: (from: number, to: number) => Page<T>, batch = ROW_BATCH): Promise<T[]> {
  const all: T[] = []
  for (;;) {
    const { data, error } = await page(all.length, all.length + batch - 1)
    if (error) throw new Error(`Could not read every row: ${error.message}`)
    if (!data?.length) return all
    all.push(...data)
  }
}

// Long `.in(...)` lists make the request address too long, so split them.
export const IN_LIST_BATCH = 200

export function inBatches<T>(items: T[], size = IN_LIST_BATCH): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

// One numbered page of a list whose total the database counted. `pinned`
// rows (the Champion's own row) come first on page 1, ahead of the paged
// rows; `rangeFrom`/`rangeTo` are the paged rows to ask the database for
// (inclusive, for `.range()`), or null when this page has none of them.
export function listPageWindow({ requestedPage, pageSize, pagedTotal, pinned = 0 }: {
  requestedPage: number
  pageSize: number
  pagedTotal: number
  pinned?: number
}) {
  const total = pinned + pagedTotal
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const page = Math.min(Math.max(1, requestedPage), totalPages)
  const from = (page - 1) * pageSize
  const to = Math.min(from + pageSize, total) // exclusive
  const pinnedOnPage = Math.max(0, Math.min(to, pinned) - from)
  const pagedFrom = Math.max(0, from - pinned)
  const pagedCount = to - from - pinnedOnPage
  return {
    page,
    total,
    totalPages,
    showingFrom: total === 0 ? 0 : from + 1,
    showingTo: to,
    pinnedOnPage,
    rangeFrom: pagedCount > 0 ? pagedFrom : null,
    rangeTo: pagedCount > 0 ? pagedFrom + pagedCount - 1 : null,
  }
}


// The number from a `{ count: 'exact', head: true }` query. An error throws
// rather than showing 0.
export function countOf({ count, error }: { count: number | null; error: { message: string } | null }): number {
  if (error) throw new Error(`Could not count rows: ${error.message}`)
  return count ?? 0
}
