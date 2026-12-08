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
        className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-[17px] py-[9px] text-[12px] font-semibold tracking-[0.24px] text-[#0F172A] shadow-[0_1px_1px_rgba(0,0,0,0.05)] transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4AC1E] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {busy ? (
          <span aria-hidden="true" className="h-3 w-3 animate-spin rounded-full border-2 border-[#94A3B8] border-t-transparent" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src="/icons/export.svg" alt="" width={12} height={12} />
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
        <p id={errorId} role="alert" className="absolute right-0 top-full z-10 mt-1 w-max max-w-[min(280px,80vw)] rounded-md border border-[#FECACA] bg-white px-2 py-1 text-right text-[12px] text-[#B91C1C] shadow-sm max-sm:static max-sm:w-auto max-sm:max-w-[calc(100vw-2rem)] max-sm:text-left">
          {error}
        </p>
      )}
    </div>
  )
}
