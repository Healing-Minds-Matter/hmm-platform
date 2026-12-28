'use client'

// "Bulk CSV Upload" in the Create New Club panel (portal redesign, Dec 2026;
// design: the prototype's three-step upload). Same checks, server action and
// CSV columns as before: the steps come from useBulkCsvUpload. Step and
// Results are shared with the redesigned Gatekeepers upload
// (gatekeepers/bulk-gatekeeper-upload.tsx).

import { useState, type ReactNode } from 'react'
import { createClubsBulkAction } from '@/actions/clubs'
import { plural, rows, useBulkCsvUpload } from '@/components/bulk-csv-upload'
import { CsvDropZone } from '@/components/csv-drop-zone'
import { BULK_BATCH_SIZE, PROBLEM_COLUMN, type BulkRowResult } from '@/lib/bulk-upload'
import { downloadCsv } from '@/lib/csv-download'
import { CLUB_CSV_COLUMNS, clubCsvHeaderError } from '@/lib/club-rules'
import { BTN_PRIMARY, BTN_SECONDARY, Icon, SI, SheetFooter } from './club-sheet'

const NOUN = { one: 'club', many: 'clubs' }
const REQUIRED: readonly string[] = ['name', 'code', 'address', 'district']

const TEMPLATE = {
  fileName: 'clubs-template.csv',
  rows: [
    [...CLUB_CSV_COLUMNS],
    ['Rotaract Club of Colombo', 'RAC-001', '12 Galle Rd, Colombo 03', 'Colombo', 'colombo@example.com', '077 123 4567', 'Example row: replace or delete it'],
  ],
}

export const code = 'rounded-md bg-hmm-subtle px-1.5 py-0.5 font-mono text-[11.5px] text-hmm-ink-2'
export const P = 'm-0 text-[13px] leading-[1.55] text-hmm-ink-2'
export const P_SM = 'm-0 text-[12.5px] leading-[1.55] text-hmm-muted'
export const ALERT = 'flex items-start gap-2.5 rounded-xl border border-hmm-err/30 bg-hmm-err-soft px-3.5 py-3 text-[13px] text-hmm-err'

export function BulkClubUpload({ onClose }: { onClose: () => void }) {
  // A new key starts the whole upload again ("Remove file", "Upload another file").
  const [attempt, setAttempt] = useState(0)
  return <BulkClubSteps key={attempt} onClose={onClose} onRestart={() => setAttempt(a => a + 1)} />
}

function BulkClubSteps({ onClose, onRestart }: { onClose: () => void; onRestart: () => void }) {
  const { state, file, headerError, pendingIntent, progress, isPending, step, counts, chooseFile, submit, downloadFailed } =
    useBulkCsvUpload({ action: createClubsBulkAction, batchSize: BULK_BATCH_SIZE.clubs, checkHeader: clubCsvHeaderError, noun: NOUN })

  const fileOk = !!file && !headerError
  const checked = step !== 'choose'
  const canCreate = step === 'preview' && counts.ready > 0 && !state?.stopped
  const progressText = progress ? `${progress.done} of ${rows(progress.total)}` : ''

  return (
    <form onSubmit={submit} className="flex flex-1 flex-col overflow-hidden">
      <div className="flex flex-1 flex-col overflow-y-auto px-6 pb-5 pt-2 max-sm:px-4">
        <ol className="m-0 flex list-none flex-col p-0">
          <Step n={1} title="Get the template" done={!!file} current={!file}>
            <p className={P}>Your file needs this header row, in this order. Highlighted columns are required.</p>
            <div className="flex flex-wrap gap-1.5">
              {CLUB_CSV_COLUMNS.map(c => {
                const req = REQUIRED.includes(c)
                return (
                  <span key={c} className={`rounded-lg border px-[9px] py-[3px] font-mono text-[12px] font-medium ${req ? 'border-hmm-amber/40 bg-hmm-amber-tint text-hmm-amber-ink' : 'border-hmm-line bg-hmm-subtle text-hmm-ink-2'}`}>
                    {c}{req && <><span aria-hidden="true"> *</span><span className="sr-only"> (required)</span></>}
                  </span>
                )
              })}
            </div>
            <p className={P_SM}>
              District is one of Sri Lanka&apos;s 25 districts (e.g. <code className={code}>Nuwara Eliya</code>) or{' '}
              <code className={code}>Maldives</code>. Names and codes must be unique. Put quotes around any value with a comma, e.g.{' '}
              <code className={code}>&quot;12 Galle Rd, Colombo 03&quot;</code>. Phone numbers without a country code are treated as Sri Lankan.
            </p>
            <button type="button" onClick={() => downloadCsv(TEMPLATE.fileName, TEMPLATE.rows)} className={`${BTN_SECONDARY} h-9! self-start`}>
              <Icon className="h-4 w-4">{SI.download}</Icon>
              Download template
            </button>
          </Step>

          <Step n={2} title="Upload your file" done={fileOk && checked} current={!!file && !checked}>
            {file ? (
              <div className="flex items-center gap-3 rounded-xl border border-hmm-line-strong bg-hmm-subtle px-3 py-2.5">
                <span className="grid h-[34px] w-[34px] flex-none place-items-center rounded-[10px] bg-hmm-teal-soft text-hmm-teal">
                  <Icon className="h-[17px] w-[17px]">{SI.file}</Icon>
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <b className="truncate text-[13.5px] font-semibold text-hmm-ink">{file.name}</b>
                  <small className="text-[12px] text-hmm-muted">{(file.size / 1024).toFixed(1)} KB</small>
                </span>
                {step !== 'done' && !isPending && (
                  <button
                    type="button"
                    onClick={onRestart}
                    aria-label="Remove file"
                    className="grid h-8 w-8 flex-none place-items-center rounded-lg text-hmm-ink-2 transition-colors hover:bg-hmm-glass-strong focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus"
                  >
                    <Icon className="h-4 w-4">{SI.x}</Icon>
                  </button>
                )}
              </div>
            ) : (
              <CsvDropZone look="sheet" fileName={null} onFile={chooseFile} />
            )}
            {headerError && <p role="alert" className="m-0 text-[12.5px] text-hmm-err">{headerError}</p>}
            {state?.error && step === 'choose' && (
              <div role="alert" className={ALERT}>
                <Icon className="mt-px h-4 w-4 flex-none">{SI.warn}</Icon>
                <span>{state.error}</span>
              </div>
            )}
          </Step>

          <Step n={3} title={step === 'done' ? 'Created' : 'Check and create'} done={step === 'done' && counts.created > 0} current={checked} last>
            <div role="status" aria-live="polite" className="flex flex-col gap-2.5">
              {isPending ? (
                <p className={P}>{pendingIntent === 'save' ? 'Creating' : 'Checking'} {progressText}…</p>
              ) : !state?.results ? (
                <p className={P}>We check every row before anything is created.</p>
              ) : (
                <Results step={step} results={state.results} counts={counts} stopped={state.stopped} noun={NOUN} />
              )}
            </div>
          </Step>
        </ol>
      </div>

      <SheetFooter hint="Every club is created as Active">
        {step === 'done' ? (
          <>
            {counts.failed > 0 && (
              <button type="button" onClick={downloadFailed} className={BTN_SECONDARY}>
                <Icon className="h-4 w-4">{SI.download}</Icon>
                Failed rows
              </button>
            )}
            <button type="button" onClick={onRestart} className={BTN_SECONDARY}>Upload another</button>
            <button type="button" onClick={onClose} className={BTN_PRIMARY}>Close</button>
          </>
        ) : (
          <>
            <button type="button" onClick={onClose} disabled={isPending} className={BTN_SECONDARY}>Cancel</button>
            {canCreate ? (
              <button type="submit" name="intent" value="save" disabled={isPending} className={BTN_PRIMARY}>
                {!isPending && <Icon className="h-4 w-4">{SI.plus}</Icon>}
                {isPending ? 'Creating…' : `Create ${plural(counts.ready, NOUN)}`}
              </button>
            ) : step === 'choose' ? (
              <button type="submit" name="intent" value="check" disabled={isPending || !fileOk} className={BTN_PRIMARY}>
                {isPending ? 'Checking…' : 'Check file'}
              </button>
            ) : null}
          </>
        )}
      </SheetFooter>
    </form>
  )
}

/** One numbered step, joined to the next by a line (green once done). */
export function Step({ n, title, done, current, last, children }: {
  n: number
  title: string
  done: boolean
  current: boolean
  last?: boolean
  children: ReactNode
}) {
  return (
    <li aria-current={current ? 'step' : undefined} className={`relative grid grid-cols-[30px_1fr] gap-3.5 ${last ? '' : 'pb-[22px]'}`}>
      {!last && <span aria-hidden="true" className={`absolute bottom-0.5 left-[14px] top-8 w-0.5 ${done ? 'bg-hmm-ok' : 'bg-hmm-line'}`} />}
      <span
        aria-hidden="true"
        className={`z-[1] grid h-[30px] w-[30px] place-items-center rounded-full border-2 text-[13px] font-bold ${
          done
            ? 'border-hmm-ok bg-hmm-ok text-white'
            : current
              ? 'border-hmm-amber bg-hmm-surface text-hmm-amber-ink shadow-[0_0_0_4px_var(--hmm-amber-tint)]'
              : 'border-hmm-line-strong bg-hmm-surface text-hmm-muted'
        }`}
      >
        {done ? <Icon className="h-[15px] w-[15px]">{SI.check}</Icon> : n}
      </span>
      <div className="flex min-w-0 flex-col gap-2.5 pt-1">
        <h3 className="m-0 font-[family-name:var(--font-inter)]! text-[15px] font-semibold! tracking-normal! text-hmm-ink">
          <span className="sr-only">Step {n}{done ? ', done' : ''}: </span>{title}
        </h3>
        {children}
      </div>
    </li>
  )
}

export function Results({ step, results, counts, stopped, noun }: {
  step: 'choose' | 'preview' | 'done'
  results: BulkRowResult[]
  counts: { ready: number; created: number; failed: number }
  stopped?: string
  noun: { one: string; many: string }
}) {
  const saved = step === 'done'
  const good = saved ? counts.created : counts.ready
  // Rows that need fixing first, as in the design.
  const ordered = [...results.filter(r => r.status === 'failed'), ...results.filter(r => r.status !== 'failed')]
  return (
    <>
      <div className="grid grid-cols-2 gap-2.5">
        <Tile n={good} label={saved ? `${good === 1 ? noun.one : noun.many} created` : 'ready to create'} tone="ok" />
        <Tile n={counts.failed} label={saved ? 'failed' : 'need fixing'} tone={counts.failed ? 'bad' : undefined} />
      </div>

      {stopped && (
        <div role="alert" className={ALERT}>
          <Icon className="mt-px h-4 w-4 flex-none">{SI.warn}</Icon>
          <span>{stopped}</span>
        </div>
      )}

      {ordered.length > 0 && (
        <ul className="m-0 max-h-60 list-none overflow-y-auto rounded-[14px] border border-hmm-line p-0">
          {ordered.map(r => <ResultRow key={r.row} r={r} />)}
        </ul>
      )}

      {!saved && counts.failed > 0 && counts.ready > 0 && !stopped && (
        <p className={P_SM}>Rows that need fixing are skipped. Fix them and upload them again later.</p>
      )}
      {!saved && counts.ready === 0 && !stopped && (
        <p className={P}>Nothing can be created yet. Fix the problems above, then choose the file again.</p>
      )}
      {saved && counts.failed > 0 && (
        <p className={P_SM}>
          Download the failed rows: the last column, <code className={code}>{PROBLEM_COLUMN}</code>, explains each one. Fix them and
          upload that file. {noun.many[0].toUpperCase() + noun.many.slice(1)} already created aren&apos;t in it.
        </p>
      )}
    </>
  )
}

function Tile({ n, label, tone }: { n: number; label: string; tone?: 'ok' | 'bad' }) {
  return (
    <div className={`flex flex-col rounded-[14px] border px-3.5 py-3 ${
      tone === 'ok' ? 'border-hmm-ok/35 bg-hmm-ok-soft' : tone === 'bad' ? 'border-hmm-err/35 bg-hmm-err-soft' : 'border-hmm-line bg-hmm-subtle'
    }`}>
      <b className={`text-[26px] font-extrabold leading-[1.1] tabular-nums ${tone === 'ok' ? 'text-hmm-ok' : tone === 'bad' ? 'text-hmm-err' : 'text-hmm-ink'}`}>{n}</b>
      <span className="text-[12.5px] text-hmm-ink-2">{label}</span>
    </div>
  )
}

function ResultRow({ r }: { r: BulkRowResult }) {
  const bad = r.status === 'failed'
  const status = r.status === 'ready' ? 'Ready' : r.status === 'created' ? 'Created' : r.error
  return (
    <li className={`flex items-center gap-3 border-t border-hmm-line px-3.5 py-2.5 text-[13px] first:border-t-0 ${bad ? 'bg-hmm-err-soft/40' : ''}`}>
      <span className="grid h-[22px] min-w-[26px] flex-none place-items-center rounded-md bg-hmm-subtle px-1 font-mono text-[11.5px] font-semibold text-hmm-muted">
        <span className="sr-only">Row </span>{r.row}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <b className="truncate font-semibold text-hmm-ink">{r.label || '—'}</b>
        <small className={`text-[12px] ${bad ? 'text-hmm-err' : 'text-hmm-muted'}`}>{status}</small>
        {r.note && <small className="text-[12px] text-hmm-muted">{r.note}</small>}
      </span>
      <Icon className={`h-4 w-4 flex-none ${bad ? 'text-hmm-err' : 'text-hmm-ok'}`}>{bad ? SI.warn : SI.check}</Icon>
    </li>
  )
}
