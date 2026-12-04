'use client'

import { downloadCsv } from '@/lib/csv-download'

export type ExportRow = {
  full_name: string
  email: string
  phone: string | null
  title: string | null
  club_name: string
  gatekeepers: number
  is_active: boolean
}

/** The export's rows. Written out by the shared, formula-safe CSV helper (Review Finding 13b). */
export function championsCsvRows(rows: ExportRow[]): (string | number)[][] {
  return [
    ['Full Name', 'Email', 'Phone', 'Title', 'Assigned Club', 'Gatekeepers in Club', 'Status'],
    ...rows.map(r => [
      r.full_name,
      r.email,
      r.phone ?? '',
      r.title ?? '',
      r.club_name,
      r.gatekeepers,
      r.is_active ? 'Active' : 'Inactive',
    ]),
  ]
}

// Client-side CSV export of the champion rows currently displayed on the
// page — no server round-trip, no fabricated feature (real data already
// fetched), same pattern as export-clubs-button.tsx.
export function ExportChampionsButton({ rows }: { rows: ExportRow[] }) {
  const handleExport = () =>
    downloadCsv(`champions-export-${new Date().toISOString().split('T')[0]}.csv`, championsCsvRows(rows))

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
