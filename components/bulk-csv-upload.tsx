'use client'

import { useState, type FormEvent, type ReactNode } from 'react'
import { CsvDropZone } from '@/components/csv-drop-zone'
import { parseCsv } from '@/lib/csv'
import { downloadCsv } from '@/lib/csv-download'
import {
  PROBLEM_COLUMN,
  countBulkResults,
  planBatches,
  type BulkIntent,
  type BulkRowResult,
  type BulkUploadState,
} from '@/lib/bulk-upload'

type Props = {
  action: (prev: BulkUploadState, formData: FormData) => Promise<BulkUploadState>
  batchSize: number // rows per request — BULK_BATCH_SIZE in lib/bulk-upload.ts
  noun: { one: string; many: string } // e.g. club / clubs
  formatHelp: ReactNode
  template: { fileName: string; rows: string[][] }
  checkHeader: (header: string[]) => string | null
  options?: ReactNode // extra form fields that apply when saving
  onClose: () => void
}

// The "Bulk CSV Upload" tab of the Add Gatekeeper and Create New Club modals.
// Steps: choose a file (its header is checked at once) → "Check file" shows
// every row as ready or with its problem, saving nothing → "Register N" saves
// the ready rows and skips the rest → results, with the failed rows as a
// download to fix and upload again. "Upload another file" starts over.
export function BulkCsvUpload(props: Props) {
  const [attempt, setAttempt] = useState(0)
  return <BulkCsvUploadSteps key={attempt} {...props} onRestart={() => setAttempt(a => a + 1)} />
}

const code = 'rounded bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[11px]'
export const plural = (n: number, noun: { one: string; many: string }) => `${n} ${n === 1 ? noun.one : noun.many}`
export const rows = (n: number) => `${n} ${n === 1 ? 'row' : 'rows'}`

// The uploaded file's own rows that failed, with a "problem" column saying
// why. Both uploads ignore that column, so the fixed file can go straight back.
async function downloadFailedRows(file: File, results: BulkRowResult[], fileName: string) {
  const problems = new Map(results.filter(r => r.status === 'failed').map(r => [r.row, r.error ?? '']))
  const [header, ...dataRows] = parseCsv(await file.text())
  const withoutProblem = (cells: string[]) =>
    header.cells[header.cells.length - 1]?.toLowerCase() === PROBLEM_COLUMN ? cells.slice(0, header.cells.length - 1) : cells
  downloadCsv(fileName, [
    [...withoutProblem(header.cells), PROBLEM_COLUMN],
    ...dataRows.filter(r => problems.has(r.line)).map(r => [...withoutProblem(r.cells), problems.get(r.line)!]),
  ])
}

type UploadSetup = Pick<Props, 'action' | 'batchSize' | 'checkHeader' | 'noun'>

// The upload's state and steps, shared by this screen (Gatekeepers) and the
// redesigned Clubs panel (clubs/bulk-club-upload.tsx), which only look different.
export function useBulkCsvUpload({ action, batchSize, checkHeader, noun }: UploadSetup) {
  const [state, setState] = useState<BulkUploadState>(null)
  const [file, setFile] = useState<File | null>(null)
  const [headerError, setHeaderError] = useState<string | null>(null)
  const [pendingIntent, setPendingIntent] = useState<BulkIntent>('check')
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const isPending = progress !== null

  const step: 'choose' | 'preview' | 'done' = state?.results ? (state.intent === 'save' ? 'done' : 'preview') : 'choose'
  const counts = countBulkResults(state?.results ?? [])

  // Sends the file once per batch with that batch's line numbers, so each
  // request stays short (see BULK_BATCH_SIZE in lib/bulk-upload.ts), and
  // collects the results. A failure part-way keeps what earlier batches did.
  const run = async (intent: BulkIntent, formData: FormData) => {
    if (!file) return
    const lines = parseCsv(await file.text()).slice(1).map(r => r.line)
    const batches = planBatches(lines, batchSize)
    const results: BulkRowResult[] = []
    setPendingIntent(intent)
    setProgress({ done: 0, total: lines.length })
    try {
      for (const batch of batches) {
        const data = new FormData()
        formData.forEach((value, key) => data.append(key, value))
        data.set('csv_file', file)
        data.set('intent', intent)
        data.set('lines', batch.join(','))
        let outcome: BulkUploadState
        try {
          outcome = await action(null, data)
        } catch {
          outcome = { error: 'The connection was interrupted.' }
        }
        if (outcome?.error) {
          // Nothing handled yet: the whole file was rejected (wrong header,
          // too many rows…). Otherwise report what earlier batches did.
          setState(results.length === 0
            ? { error: outcome.error }
            : { intent, results, stopped: `${outcome.error} Stopped at row ${batch[0]}; rows from there on weren't ${intent === 'save' ? 'registered' : 'checked'}.` })
          return
        }
        results.push(...(outcome?.results ?? []))
        setProgress({ done: Math.min(results.length, lines.length), total: lines.length })
      }
      setState({ intent, results })
    } finally {
      setProgress(null)
    }
  }

  const chooseFile = async (chosen: File | null) => {
    setFile(chosen)
    setHeaderError(null)
    if (!chosen) return
    const [header] = parseCsv(await chosen.text())
    setHeaderError(header ? checkHeader(header.cells.map(h => h.toLowerCase())) : 'The CSV file is empty.')
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const submitter = (event.nativeEvent as SubmitEvent).submitter
    // Form fields (e.g. the welcome-email checkbox) plus the clicked button's
    // intent. The file is sent from state, since the picker isn't on screen
    // after the check.
    const formData = new FormData(event.currentTarget, submitter)
    formData.delete('csv_file')
    void run(formData.get('intent') === 'save' ? 'save' : 'check', formData)
  }

  const failedFileName = `${noun.many}-failed-rows.csv`
  const downloadFailed = () => {
    if (file && state?.results) void downloadFailedRows(file, state.results, failedFileName)
  }

  return { state, file, headerError, pendingIntent, progress, isPending, step, counts, chooseFile, submit, downloadFailed }
}

function BulkCsvUploadSteps({ action, noun, formatHelp, template, checkHeader, options, batchSize, onClose, onRestart }: Props & { onRestart: () => void }) {
  const { state, file, headerError, pendingIntent, progress, isPending, step, counts, chooseFile, submit, downloadFailed } =
    useBulkCsvUpload({ action, batchSize, checkHeader, noun })

  return (
    <form onSubmit={submit} className="flex flex-1 flex-col overflow-hidden">
      <div className="flex flex-1 flex-col gap-4 overflow-y-auto bg-[#F8FAFC] p-6">
        {state?.error && step === 'choose' && (
          <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{state.error}</div>
        )}

        {step === 'choose' ? (
          <div className="flex flex-col gap-3 rounded-xl bg-white p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[11px] font-bold uppercase tracking-[0.55px] text-[#64748B]">CSV Format</h2>
              <button
                type="button"
                onClick={() => downloadCsv(template.fileName, template.rows)}
                className="text-[12px] font-semibold text-[#003495] underline-offset-2 hover:underline"
              >
                Download template
              </button>
            </div>
            {formatHelp}
            <CsvDropZone fileName={file?.name ?? null} onFile={chooseFile} />
            {headerError && <p className="text-[12px] text-[#DC2626]" role="alert">{headerError}</p>}
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-white px-5 py-3 text-[13px]">
            <span className="min-w-0 truncate font-medium text-[#0F172A]">{file?.name}</span>
            {step === 'preview' && !isPending && (
              <button type="button" onClick={onRestart} className="shrink-0 text-[12px] font-semibold text-[#003495] underline-offset-2 hover:underline">
                Change file
              </button>
            )}
          </div>
        )}

        <div role="status" aria-live="polite" className="flex flex-col gap-4">
          {step !== 'choose' && state?.results && (
            <div className="flex flex-col gap-2 rounded-xl bg-white p-5">
              <h2 className="text-[13px] font-semibold text-[#0F172A]">
                {step === 'preview'
                  ? counts.failed === 0
                    ? `All ${rows(counts.ready)} are ready to register.`
                    : `${rows(counts.ready)} ready. ${rows(counts.failed)} ${counts.failed === 1 ? 'has a problem' : 'have problems'} and will be skipped.`
                  : `${plural(counts.created, noun)} registered${counts.failed ? `, ${counts.failed} failed` : ''}.`}
              </h2>
              {state.stopped && (
                <p className="rounded-lg bg-red-50 p-3 text-[12px] text-red-700" role="alert">{state.stopped}</p>
              )}
              {step === 'preview' && counts.ready === 0 && !state.stopped && (
                <p className="text-[12px] text-[#475569]">Nothing can be registered yet. Fix the problems below, then choose the file again.</p>
              )}
              <ResultList results={state.results} />
              {step === 'done' && counts.failed > 0 && (
                <p className="text-[12px] text-[#475569]">
                  Download the failed rows: the last column, <code className={code}>{PROBLEM_COLUMN}</code>, explains each one. Fix
                  them and upload that file. Rows already registered aren&apos;t in it.
                </p>
              )}
            </div>
          )}
        </div>

        {step === 'preview' && counts.ready > 0 && !state?.stopped && options}
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#E2E8F0] px-6 py-4">
        {step === 'done' ? (
          <>
            {counts.failed > 0 && file && (
              <button type="button" onClick={downloadFailed} className="mr-auto text-[13px] font-semibold text-[#003495] underline-offset-2 hover:underline">
                Download failed rows
              </button>
            )}
            <button type="button" onClick={onRestart} className="flex h-10 items-center rounded-lg bg-[#F1F5F9] px-4 text-[13px] font-medium text-[#0F172A] transition-colors hover:bg-[#E2E8F0]">
              Upload another file
            </button>
            <button type="button" onClick={onClose} className="flex h-10 items-center rounded-lg bg-[#F4AC1E] px-5 text-[13px] font-semibold text-on-amber shadow-[0_1px_1px_rgba(0,0,0,0.05)] hover:bg-[#E09B0F]">
              Close
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={onClose} disabled={isPending} className="flex h-10 items-center rounded-lg bg-[#F1F5F9] px-4 text-[13px] font-medium text-[#0F172A] transition-colors hover:bg-[#E2E8F0] disabled:opacity-60">
              Cancel
            </button>
            {step === 'choose' ? (
              <button
                type="submit" name="intent" value="check" disabled={isPending || !file || !!headerError}
                className="flex h-10 items-center rounded-lg bg-[#F4AC1E] px-5 text-[13px] font-semibold text-on-amber shadow-[0_1px_1px_rgba(0,0,0,0.05)] transition-colors hover:bg-[#E09B0F] disabled:opacity-60"
              >
                {isPending ? `Checking… ${progress?.done ?? 0} of ${rows(progress?.total ?? 0)}` : 'Check file'}
              </button>
            ) : counts.ready > 0 && !state?.stopped ? (
              <button
                type="submit" name="intent" value="save" disabled={isPending}
                className="flex h-10 items-center rounded-lg bg-[#F4AC1E] px-5 text-[13px] font-semibold text-on-amber shadow-[0_1px_1px_rgba(0,0,0,0.05)] transition-colors hover:bg-[#E09B0F] disabled:opacity-60"
              >
                {isPending && pendingIntent === 'save' ? `Registering… ${progress?.done ?? 0} of ${rows(progress?.total ?? 0)}` : `Register ${plural(counts.ready, noun)}`}
              </button>
            ) : null}
          </>
        )}
      </div>
    </form>
  )
}

function ResultList({ results }: { results: BulkRowResult[] }) {
  return (
    <ul className="flex flex-col gap-1">
      {results.map(r => (
        <li key={r.row} className="flex flex-col gap-0.5 text-[12px]">
          <div className={`flex gap-2 ${r.status === 'failed' ? 'text-[#DC2626]' : 'text-[#0D8275]'}`}>
            <span className="shrink-0 font-mono">Row {r.row}</span>
            <span className="shrink-0 font-medium">{r.label}</span>
            <span>{r.status === 'ready' ? 'Ready' : r.status === 'created' ? '✓ Created' : `✗ ${r.error}`}</span>
          </div>
          {r.note && <div className="ml-6 text-[11px] text-[#64748B]">{r.note}</div>}
        </li>
      ))}
    </ul>
  )
}
