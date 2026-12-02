'use client'

import { downloadCsv } from '@/lib/csv-download'

export type ExportRow = {
  name: string
  club_code: string | null
  location: string
  district: string | null
  is_active: boolean
  gatekeepers: number
  champions: string
  certified_pct: number | null
}

/** The export's rows. Written out by the shared, formula-safe CSV helper (Review Finding 13b). */
export function clubsCsvRows(rows: ExportRow[]): (string | number)[][] {
  return [
    ['Club Name', 'Club Code', 'Location', 'District', 'Status', 'Gatekeepers', 'Assigned Champions', 'Certification Readiness (%)'],
    ...rows.map(r => [
      r.name,
      r.club_code ?? '',
      r.location,
      r.district ?? '',
      r.is_active ? 'Active' : 'Paused',
      r.gatekeepers,
      r.champions,
      r.certified_pct === null ? '' : r.certified_pct,
    ]),
  ]
}

// Client-side CSV export of the club rows currently displayed on the page —
// no server round-trip, no fabricated feature (real data already fetched).
export function ExportClubsButton({ rows }: { rows: ExportRow[] }) {
  const handleExport = () =>
    downloadCsv(`clubs-export-${new Date().toISOString().split('T')[0]}.csv`, clubsCsvRows(rows))

  return (
    <button
      type="button"
      onClick={handleExport}
      disabled={rows.length === 0}
      className="inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] border border-hmm-line-strong bg-hmm-glass-strong px-4 text-[13.5px] font-semibold text-hmm-ink backdrop-blur transition-colors hover:bg-hmm-subtle focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hmm-focus disabled:cursor-not-allowed disabled:opacity-50"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-[17px] w-[17px]"><path d="M12 3v12M7 10l5 5 5-5M5 21h14" /></svg>
      Export
    </button>
  )
}
