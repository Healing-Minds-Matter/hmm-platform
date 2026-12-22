'use client'

// "View all clubs" pop-up for the dashboard's per-club charts: every club in a
// table that sorts by any column. Uses the shared ModalOverlay (Esc, focus kept
// inside, focus back to the button), rendered into <body> so a card's frosted
// background or hover lift can't trap it.

import { useState } from 'react'
import { createPortal } from 'react-dom'
import { ModalOverlay } from '@/components/modal-overlay'
import { ScrollTable } from '@/components/scroll-table'

export type ClubColumn<Row> = {
  key: string
  label: string
  value: (row: Row) => number
  /** Text colour class for the numbers in this column. */
  tone?: string
}

export function ClubTableModal<Row extends { club_id: string; club_name: string }>({
  title,
  heading,
  rows,
  columns,
  defaultSort,
  onClose,
}: {
  title: string
  /** The whole pop-up title, when it shouldn't read "{title}: all clubs". */
  heading?: string
  rows: Row[]
  columns: ClubColumn<Row>[]
  defaultSort: string
  onClose: () => void
}) {
  const [sortKey, setSortKey] = useState(defaultSort)
  const [asc, setAsc] = useState(false)

  const column = columns.find(c => c.key === sortKey)
  const sorted = [...rows].sort((a, b) => {
    const d = column ? column.value(a) - column.value(b) : a.club_name.localeCompare(b.club_name)
    return asc ? d : -d
  })
  const sortBy = (key: string) => {
    if (key === sortKey) setAsc(v => !v)
    else { setSortKey(key); setAsc(key === 'name') }
  }
  const ariaSort = (key: string) => (key === sortKey ? (asc ? 'ascending' : 'descending') : 'none')
  const arrow = (key: string) => (key === sortKey ? (asc ? ' ↑' : ' ↓') : '')
  const th = 'px-4 py-2.5 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-hmm-muted'
  const sortButton = 'cursor-pointer rounded hover:text-hmm-ink focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus'

  return createPortal(
    <ModalOverlay onClose={onClose} maxWidth={560}>
      <div className="hmm-chrome hmm-pop flex max-h-[80vh] flex-col overflow-hidden rounded-[20px] border border-hmm-line bg-hmm-surface text-hmm-ink shadow-hmm-lg font-[family-name:var(--font-inter)]">
        <div className="flex items-center justify-between gap-3 border-b border-hmm-line px-5 py-4">
          <h2 className="font-[family-name:var(--font-inter)]! text-[15.5px] font-semibold! tracking-[-0.01em]!">{heading ?? `${title}: all clubs`}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-8 w-8 place-items-center rounded-lg text-hmm-muted hover:bg-hmm-subtle hover:text-hmm-ink focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true" className="h-4 w-4"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </div>
        <ScrollTable label="All clubs" minWidth={columns.length > 1 ? 460 : 340} className="overflow-auto">
          <table className="min-w-full text-[13.5px]">
            <thead className="sticky top-0 bg-hmm-surface">
              <tr className="border-b border-hmm-line">
                <th scope="col" aria-sort={ariaSort('name')} className={`${th} text-left`}>
                  <button type="button" onClick={() => sortBy('name')} className={sortButton}>Club{arrow('name')}</button>
                </th>
                {columns.map(c => (
                  <th key={c.key} scope="col" aria-sort={ariaSort(c.key)} className={`${th} text-right`}>
                    <button type="button" onClick={() => sortBy(c.key)} className={sortButton}>{c.label}{arrow(c.key)}</button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sorted.map(row => (
                <tr key={row.club_id} className="border-b border-hmm-line last:border-0 hover:bg-hmm-subtle">
                  <td className="px-4 py-2.5">{row.club_name}</td>
                  {columns.map(c => (
                    <td key={c.key} className={`px-4 py-2.5 text-right font-medium tabular-nums ${c.tone ?? 'text-hmm-ink-2'}`}>{c.value(row)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollTable>
      </div>
    </ModalOverlay>,
    document.body,
  )
}
