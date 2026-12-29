'use client'

// "Bulk CSV Upload" in the Add New Gatekeeper panel (portal redesign, Dec
// 2026; design: the prototype's three-step upload). Same checks, server action
// and CSV columns as before (createGatekeepersBulkAction): the steps come from
// useBulkCsvUpload, and Step / Results are the Create club panel's.

import { useState } from 'react'
import { createGatekeepersBulkAction } from '@/actions/gatekeepers'
import { plural, rows, useBulkCsvUpload } from '@/components/bulk-csv-upload'
import { CsvDropZone } from '@/components/csv-drop-zone'
import { BULK_BATCH_SIZE } from '@/lib/bulk-upload'
import { BULK_UPLOAD_MAX_ROWS } from '@/lib/csv'
import { downloadCsv } from '@/lib/csv-download'
import { GATEKEEPER_CSV_COLUMNS, gatekeeperCsvHeaderError } from '@/lib/gatekeeper-csv'
import { ALERT, P, P_SM, Results, Step, code } from '../clubs/bulk-club-upload'
import { BTN_PRIMARY, BTN_SECONDARY, Icon, SI, SheetFooter } from '../clubs/club-sheet'
import type { Club } from './add-gatekeeper-sheet'

const NOUN = { one: 'gatekeeper', many: 'gatekeepers' }
const COLUMNS = GATEKEEPER_CSV_COLUMNS.super_admin
const checkHeader = (header: string[]) => gatekeeperCsvHeaderError(header, 'super_admin')

export function BulkGatekeeperUpload({ clubs, onClose }: { clubs: Club[]; onClose: () => void }) {
  // A new key starts the whole upload again ("Remove file", "Upload another").
  const [attempt, setAttempt] = useState(0)
  return <BulkGatekeeperSteps key={attempt} clubs={clubs} onClose={onClose} onRestart={() => setAttempt(a => a + 1)} />
}

function BulkGatekeeperSteps({ clubs, onClose, onRestart }: { clubs: Club[]; onClose: () => void; onRestart: () => void }) {
  const { state, file, headerError, pendingIntent, progress, isPending, step, counts, chooseFile, submit, downloadFailed } =
    useBulkCsvUpload({ action: createGatekeepersBulkAction, batchSize: BULK_BATCH_SIZE.gatekeepers, checkHeader, noun: NOUN })

  const fileOk = !!file && !headerError
  const checked = step !== 'choose'
  const canRegister = step === 'preview' && counts.ready > 0 && !state?.stopped
  const progressText = progress ? `${progress.done} of ${rows(progress.total)}` : ''
  const example: Record<string, string> = {
    full_name: 'Kasuni Perera', email: 'kasuni.perera@example.com', phone: '077 123 4567', club_id: clubs[0]?.club_code || clubs[0]?.id || '',
  }
  const template = { fileName: 'gatekeepers-template.csv', rows: [COLUMNS, COLUMNS.map(c => example[c])] }

  return (
    <form onSubmit={submit} className="flex flex-1 flex-col overflow-hidden">
      <div className="flex flex-1 flex-col overflow-y-auto px-6 pb-5 pt-2 max-sm:px-4">
        <ol className="m-0 flex list-none flex-col p-0">
          <Step n={1} title="Get the template" done={!!file} current={!file}>
            <p className={P}>Your file needs this header row. Every column is required.</p>
            <div className="flex flex-wrap gap-1.5">
              {COLUMNS.map(c => (
                <span key={c} className="rounded-lg border border-hmm-amber/40 bg-hmm-amber-tint px-[9px] py-[3px] font-mono text-[12px] font-medium text-hmm-amber-ink">
                  {c}<span aria-hidden="true"> *</span><span className="sr-only"> (required)</span>
                </span>
              ))}
            </div>
            <p className={P_SM}>
              <code className={code}>club_id</code> can be the club&apos;s code (e.g. <code className={code}>PAN-CA</code>) or its ID. Every row needs its own{' '}
              <code className={code}>phone</code> number. Add certifications afterwards, from each person&apos;s Certifications section.
            </p>
            <details className="text-[12.5px] text-hmm-ink-2">
              <summary className="cursor-pointer rounded font-semibold text-hmm-link focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus">Active club codes and IDs</summary>
              <ul className="m-0 mt-2 flex max-h-44 list-none flex-col gap-1 overflow-y-auto rounded-xl border border-hmm-line bg-hmm-subtle p-2.5">
                {clubs.map(c => (
                  <li key={c.id} className="flex min-w-0 flex-col">
                    <span className="text-hmm-ink">{c.name}</span>
                    <span className="break-all font-mono text-[11.5px] text-hmm-muted">{c.club_code ? `${c.club_code} · ` : ''}{c.id}</span>
                  </li>
                ))}
              </ul>
            </details>
            <button type="button" onClick={() => downloadCsv(template.fileName, template.rows)} className={`${BTN_SECONDARY} h-9! self-start`}>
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

          <Step n={3} title={step === 'done' ? 'Registered' : 'Check and register'} done={step === 'done' && counts.created > 0} current={checked} last>
            <div role="status" aria-live="polite" className="flex flex-col gap-2.5">
              {isPending ? (
                <p className={P}>{pendingIntent === 'save' ? 'Registering' : 'Checking'} {progressText}…</p>
              ) : !state?.results ? (
                <p className={P}>We check every row before anyone is registered.</p>
              ) : (
                <Results step={step} results={state.results} counts={counts} stopped={state.stopped} noun={NOUN} />
              )}
            </div>
            {canRegister && (
              // Applies when registering, shown just before it (as before).
              <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-hmm-navy-soft px-3.5 py-3">
                <input type="checkbox" name="send_welcome_email" defaultChecked className="mt-0.5 h-4 w-4 flex-none accent-hmm-amber" />
                <span className="text-[12.5px] leading-[1.45] text-hmm-ink-2">
                  <b className="font-semibold text-hmm-ink">Send the welcome email now</b> (every row). Untick to send it later from each gatekeeper&apos;s page.
                </span>
              </label>
            )}
          </Step>
        </ol>
      </div>

      <SheetFooter hint={`Up to ${BULK_UPLOAD_MAX_ROWS} rows per file`}>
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
            {canRegister ? (
              <button type="submit" name="intent" value="save" disabled={isPending} className={BTN_PRIMARY}>
                {!isPending && <Icon className="h-4 w-4">{SI.plus}</Icon>}
                {isPending ? 'Registering…' : `Register ${plural(counts.ready, NOUN)}`}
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
