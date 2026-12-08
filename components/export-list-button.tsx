'use client'

import { useId, useState } from 'react'
import { exportListCsvAction } from '@/actions/exports'
import { downloadCsv } from '@/lib/csv-download'
import type { ExportList } from '@/lib/list-export'

const NOUN: Record<ExportList, [string, string]> = {
  clubs: ['club', 'clubs'],
  champions: ['Champion', 'Champions'],
  gatekeepers: ['Gatekeeper', 'Gatekeepers'],
}

// HMM-164: downloads every row of the list that matches its current search and
// filters (not only the page on screen). The server checks the caller, reads
// the rows and records the download; the file is written here by the shared,
// formula-safe CSV writer.
export function ExportListButton({ list, filters, total }: {
  list: ExportList
  /** The list page's own search and filters, as in its address (?q=…&club=…). */
  filters: Record<string, string | undefined>
  /** How many rows match right now; 0 disables the button. */
  total: number
}) {
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const errorId = useId()
  const [one, many] = NOUN[list]
  const empty = total === 0

  async function handleExport() {
    setBusy(true)
    setError('')
    setStatus(`Preparing the ${many} download…`)
    try {
      const result = await exportListCsvAction(list, filters)
      if (!result.ok) {
        setStatus('')
        setError(result.error)
      } else if (result.rowCount === 0) {
        setStatus('')
        setError(`No ${many} match your filters, so there is nothing to download.`)
      } else {
        downloadCsv(result.fileName, result.rows)
        setStatus(`Downloaded ${result.rowCount} ${result.rowCount === 1 ? one : many}.`)
      }
    } catch {
      setStatus('')
      setError('The download failed. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={handleExport}
        disabled={busy || empty}
        aria-busy={busy}
        aria-describedby={error ? errorId : undefined}
        title={empty ? `No ${many} to download` : `Download all matching ${many} as a CSV file`}
        className="inline-flex h-10 w-full items-center justify-center gap-2 whitespace-nowrap rounded-[10px] border border-hmm-line-strong bg-hmm-glass-strong px-4 text-[13.5px] font-semibold text-hmm-ink backdrop-blur transition-colors hover:bg-hmm-subtle focus:outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-hmm-focus disabled:cursor-not-allowed disabled:opacity-50"
      >
        {busy ? (
          <span aria-hidden="true" className="h-[15px] w-[15px] animate-spin rounded-full border-2 border-hmm-muted border-t-transparent" />
        ) : (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-[17px] w-[17px]"><path d="M12 3v12M7 10l5 5 5-5M5 21h14" /></svg>
        )}
        {busy ? 'Exporting…' : 'Export'}
        <span className="sr-only"> all matching {many}</span>
      </button>
      {/* Progress and success, read out by screen readers. */}
      <span role="status" className="sr-only">{status}</span>
      {error && (
        // Wider screens: floats under the button, lined up with its right edge.
        // Phones: the button can sit at the left of a wrapped row, so the
        // message flows under it instead of hanging off the screen.
        <p id={errorId} role="alert" className="absolute right-0 top-full z-10 mt-1.5 w-max max-w-[min(280px,80vw)] rounded-[10px] border border-hmm-err-soft bg-hmm-surface px-3 py-2 text-right text-[12.5px] font-medium text-hmm-err shadow-[0_10px_30px_-12px_rgba(0,0,0,.35)] max-sm:static max-sm:w-auto max-sm:max-w-[calc(100vw-2rem)] max-sm:text-left">
          {error}
        </p>
      )}
    </div>
  )
}
