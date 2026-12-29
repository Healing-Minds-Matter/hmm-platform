'use client'

import { useState, type FormEvent } from 'react'
import { parseCsv } from '@/lib/csv'
import {
  PROBLEM_COLUMN,
  countBulkResults,
  planBatches,
  type BulkIntent,
  type BulkRowResult,
  type BulkUploadState,
} from '@/lib/bulk-upload'
import { downloadCsv } from '@/lib/csv-download'

// The "Bulk CSV Upload" steps of the Add Gatekeeper and Create New Club panels:
// choose a file (its header is checked at once) → "Check file" shows every
// row as ready or with its problem, saving nothing → "Register N" saves the
// ready rows and skips the rest → results, with the failed rows as a download
// to fix and upload again. Only the state and steps live here; each panel
// draws them its own way (Champion: components/champion-gatekeepers/
// gatekeeper-csv-upload.tsx; Super Admin: clubs/bulk-club-upload.tsx,
// gatekeepers/bulk-gatekeeper-upload.tsx).

type Props = {
  action: (prev: BulkUploadState, formData: FormData) => Promise<BulkUploadState>
  batchSize: number // rows per request — BULK_BATCH_SIZE in lib/bulk-upload.ts
  noun: { one: string; many: string } // e.g. club / clubs
  checkHeader: (header: string[]) => string | null
}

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
