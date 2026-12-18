'use client'

// A type's design versions on the redesigned type page (Story 10.4; portal
// redesign, Dec 2026): version, when and by whom it was saved, certificates
// issued with it, and View / Download PDF / Print. View opens a side sheet
// that can switch versions, show placeholders and edit a copy. Also shown
// under the designer, where the version being copied is marked.

import { useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { ModalOverlay } from '@/components/modal-overlay'
import { ScrollTable } from '@/components/scroll-table'
import { Badge } from '@/components/certifications/cert-ui'
import { CertificatePreview } from '@/components/certifications/certificate-preview'
import { downloadBlob, fetchPdf, printBlob } from '@/components/certifications/pdf-actions'
import { EDIT_COPY_HINT, EDIT_COPY_LABEL, designLabel, type Design, type PlaceholderValues } from '@/lib/certificate-design'
import { formatCertDate } from '@/lib/certification-types'
import { isoToOrgDateTime } from '@/lib/org-date'
import { BTN_PRIMARY, BTN_SECONDARY, CONTROL, Icon, LABEL, Sheet, SheetFooter, SheetHeader } from '../../clubs/club-sheet'

export type VersionRow = { version: number; design: Design; created_at: string; created_by_name: string | null; issued: number }

const DOWNLOAD = <><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M5 21h14" /></>
const PRINT = <><path d="M6 9V3h12v6" /><rect x="3" y="9" width="18" height="8" rx="2" /><path d="M6 14h12v7H6z" /></>
const IMAGE = <><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="2" /><path d="m21 16-5-5-9 9" /></>

const th = 'whitespace-nowrap border-b border-hmm-line px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-hmm-muted'
const td = 'border-b border-hmm-line px-4 py-3 align-middle'
const iconBtn = 'grid h-8 w-8 place-items-center rounded-lg text-hmm-muted transition-colors hover:bg-hmm-subtle hover:text-hmm-ink focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus disabled:opacity-50'
const savedOn = (v: VersionRow) => formatCertDate(isoToOrgDateTime(v.created_at).date)
const editHref = (typeId: string, version: number, current: number | undefined) =>
  version === current ? `/super-admin/certifications/${typeId}/design` : `/super-admin/certifications/${typeId}/design?from=${version}`

function usePdf(typeId: string) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const run = async (version: number, mode: 'download' | 'print', placeholders = false) => {
    setBusy(true); setError(null)
    try {
      const blob = await fetchPdf(`/super-admin/certifications/${typeId}/design/pdf?version=${version}${placeholders ? '&placeholders=1' : ''}`)
      if (mode === 'download') downloadBlob(blob, `certificate-design-v${version}.pdf`)
      else printBlob(blob)
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  return { busy, error, run }
}

export function TypeVersions({ typeId, typeName, versions, assets, sample, placeholders, canEdit, editingFrom = null }: {
  typeId: string
  typeName: string
  versions: VersionRow[]          // newest first
  assets: Record<string, string>
  sample: PlaceholderValues
  placeholders: PlaceholderValues
  canEdit: boolean
  editingFrom?: number | null     // on the designer: the version being edited as a copy
}) {
  const [viewing, setViewing] = useState<number | null>(null)
  const { busy, error, run } = usePdf(typeId)
  const current = versions[0]?.version
  return (
    <>
      {error && <p role="alert" className="mb-3 rounded-xl bg-hmm-err-soft px-3.5 py-2.5 text-[13px] text-hmm-err">{error}</p>}
      <ScrollTable label="Design versions" minWidth={520} className="relative overflow-x-auto rounded-xl border border-hmm-line">
        <table className="w-full border-collapse text-[13.5px] text-hmm-ink">
          <thead>
            <tr>
              <th scope="col" className={th}>Version</th>
              <th scope="col" className={th}>Saved</th>
              <th scope="col" className={`${th} text-right`}>Certificates issued</th>
              <th scope="col" className={`${th} text-right`}><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {versions.map(v => (
              <tr key={v.version} className="transition-colors hover:bg-hmm-subtle [&:last-child>*]:border-b-0">
                <th scope="row" className={`${td} text-left font-normal`}>
                  <span className="flex flex-wrap items-center gap-2">
                    <b className="font-semibold">v{v.version}</b>
                    {v.version === current && <Badge tone="ok" theme="hmm">Current</Badge>}
                    {v.version === editingFrom && <Badge tone="info" theme="hmm">Editing a copy</Badge>}
                  </span>
                  <small className="text-[12px] text-hmm-muted">{designLabel(v.design)}</small>
                </th>
                <td className={`${td} whitespace-nowrap`}>
                  <span className="flex flex-col">
                    <span>{savedOn(v)}</span>
                    <small className="text-[12px] text-hmm-muted">{v.created_by_name ?? '—'}</small>
                  </span>
                </td>
                <td className={`${td} text-right tabular-nums`}>{v.issued}</td>
                <td className={`${td} text-right`}>
                  <span className="inline-flex items-center justify-end gap-1">
                    <button type="button" onClick={() => setViewing(v.version)} className={`${BTN_SECONDARY} h-8 rounded-lg px-3 text-[12.5px]`}>View</button>
                    <button type="button" disabled={busy} onClick={() => run(v.version, 'download')} aria-label={`Download PDF of version ${v.version}`} title="Download PDF" className={iconBtn}>
                      <Icon>{DOWNLOAD}</Icon>
                    </button>
                    <button type="button" disabled={busy} onClick={() => run(v.version, 'print')} aria-label={`Print version ${v.version}`} title="Print" className={iconBtn}>
                      <Icon>{PRINT}</Icon>
                    </button>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollTable>
      {/* Rendered into <body>: the card around this table moves on hover
          (.hmm-card:hover transform), which would trap a fixed overlay inside it. */}
      {viewing !== null && createPortal(
        <ModalOverlay onClose={() => setViewing(null)} variant="sheet" maxWidth={820}>
          <VersionViewer typeId={typeId} typeName={typeName} versions={versions} start={viewing} assets={assets} sample={sample}
            placeholders={placeholders} canEdit={canEdit} onClose={() => setViewing(null)} />
        </ModalOverlay>,
        document.body,
      )}
    </>
  )
}

function VersionViewer({ typeId, typeName, versions, start, assets, sample, placeholders, canEdit, onClose }: {
  typeId: string; typeName: string; versions: VersionRow[]; start: number; assets: Record<string, string>
  sample: PlaceholderValues; placeholders: PlaceholderValues; canEdit: boolean; onClose: () => void
}) {
  const [version, setVersion] = useState(start)
  const [asPlaceholders, setAsPlaceholders] = useState(false)
  const { busy, error, run } = usePdf(typeId)
  const v = versions.find(x => x.version === version) ?? versions[0]
  const current = versions[0]?.version
  return (
    <Sheet>
      <SheetHeader
        badge={<Icon className="h-5 w-5">{IMAGE}</Icon>}
        title={`${typeName} · v${v.version}`}
        sub={<>{designLabel(v.design)} · saved {savedOn(v)}{v.created_by_name ? ` by ${v.created_by_name}` : ''} · {v.issued} certificate{v.issued === 1 ? '' : 's'} issued with it</>}
        onClose={onClose}
      />
      <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-6 py-5 max-sm:px-4">
        {error && <p role="alert" className="rounded-xl bg-hmm-err-soft px-3.5 py-2.5 text-[13px] text-hmm-err">{error}</p>}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
          <label className="flex items-center gap-2">
            <span className={LABEL}>Version</span>
            <select value={v.version} onChange={e => setVersion(Number(e.target.value))} className={`${CONTROL} h-9 w-auto pl-3 pr-8`}>
              {versions.map(x => <option key={x.version} value={x.version}>v{x.version}{x.version === current ? ' (current)' : ''}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 text-[13px] text-hmm-ink-2">
            <input type="checkbox" checked={asPlaceholders} onChange={e => setAsPlaceholders(e.target.checked)} className="h-4 w-4 accent-[var(--hmm-amber)]" />
            Show placeholders
          </label>
        </div>
        <div className="grid place-items-center rounded-[14px] bg-hmm-subtle p-[18px]">
          <CertificatePreview design={v.design} values={asPlaceholders ? placeholders : sample} assets={assets} maxWidth={720} />
        </div>
        {canEdit && <p id="viewer-copy-hint" className="m-0 text-[12.5px] text-hmm-muted">{EDIT_COPY_HINT}</p>}
      </div>
      <SheetFooter hint="">
        <button type="button" disabled={busy} onClick={() => run(v.version, 'download', asPlaceholders)} className={BTN_SECONDARY}><Icon>{DOWNLOAD}</Icon>Download PDF</button>
        <button type="button" disabled={busy} onClick={() => run(v.version, 'print', asPlaceholders)} className={BTN_SECONDARY}><Icon>{PRINT}</Icon>Print</button>
        {canEdit && (
          <Link href={editHref(typeId, v.version, current)} className={BTN_PRIMARY} aria-label={`${EDIT_COPY_LABEL} of version ${v.version}`} aria-describedby="viewer-copy-hint">
            {EDIT_COPY_LABEL}
          </Link>
        )}
      </SheetFooter>
    </Sheet>
  )
}
