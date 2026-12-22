'use client'

// "Bulk CSV Upload" in the Champion's Add New Gatekeeper panel (redesign step
// 4b; design: the prototype's three steps). Only the look changed: the same
// upload logic (useBulkCsvUpload, shared with Super Admin and unchanged), the
// same server action (createGatekeepersBulkAction), 50-row limit, template,
// header check, "Check file" then "Register", failed-rows download and
// messages as before.

import { useState, type ReactNode } from 'react'
import { createGatekeepersBulkAction } from '@/actions/gatekeepers'
import { plural, rows, useBulkCsvUpload } from '@/components/bulk-csv-upload'
import { CsvDropZone } from '@/components/csv-drop-zone'
import { BULK_BATCH_SIZE, PROBLEM_COLUMN, type BulkRowResult } from '@/lib/bulk-upload'
import { downloadCsv } from '@/lib/csv-download'
import { GATEKEEPER_CSV_COLUMNS, gatekeeperCsvHeaderError } from '@/lib/gatekeeper-csv'
import { fill, GATEKEEPER_FORMS_TEXT } from '@/lib/champion/text'
import { BODY, I, Icon, Note, PanelFoot, PRIMARY_BTN, SECONDARY_BTN, LINK_BTN } from './panel-ui'

const T = GATEKEEPER_FORMS_TEXT.csv
const F = GATEKEEPER_FORMS_TEXT
const NOUN = { one: 'gatekeeper', many: 'gatekeepers' }
const COLUMNS = GATEKEEPER_CSV_COLUMNS.champion
const EXAMPLE: Record<string, string> = { full_name: 'Maya Lin', email: 'maya.lin@example.com', phone: '077 123 4567', club_id: '' }
const TEMPLATE = { fileName: 'gatekeepers-template.csv', rows: [COLUMNS, COLUMNS.map(c => EXAMPLE[c])] }
const checkHeader = (header: string[]) => gatekeeperCsvHeaderError(header, 'champion')
const PHONE_COLUMN = 'phone'
const CODE = 'rounded-md border border-hmm-line bg-hmm-subtle px-1.5 py-px font-mono text-[11.5px] text-hmm-ink-2'

export function GatekeeperCsvUpload({ clubName, onClose }: { clubName: string; onClose: () => void }) {
  // A new key starts the whole upload again ("Change file", "Upload another file").
  const [attempt, setAttempt] = useState(0)
  return <CsvSteps key={attempt} clubName={clubName} onClose={onClose} onRestart={() => setAttempt(a => a + 1)} />
}

type StepState = 'done' | 'cur' | ''

function Step({ n, state, title, children }: { n: number; state: StepState; title: string; children: ReactNode }) {
  return (
    <li className={`relative grid grid-cols-[30px_minmax(0,1fr)] gap-3.5 pb-[22px] last:pb-0 [&:not(:last-child)]:before:absolute [&:not(:last-child)]:before:bottom-0.5 [&:not(:last-child)]:before:left-3.5 [&:not(:last-child)]:before:top-8 [&:not(:last-child)]:before:w-0.5 [&:not(:last-child)]:before:content-[''] ${state === 'done' ? '[&:not(:last-child)]:before:bg-hmm-ok' : '[&:not(:last-child)]:before:bg-hmm-line'}`}>
      <span
        aria-hidden="true"
        className={`z-[1] grid h-[30px] w-[30px] place-items-center rounded-full border-2 text-[13px] font-bold ${
          state === 'done' ? 'border-hmm-ok bg-hmm-ok text-white [.hmm-dark_&]:text-hmm-page'
            : state === 'cur' ? 'border-hmm-amber bg-hmm-surface text-hmm-amber-ink shadow-[0_0_0_4px_var(--hmm-amber-tint)]'
              : 'border-hmm-line-strong bg-hmm-surface text-hmm-muted'
        }`}
      >
        {state === 'done' ? <Icon className="h-[15px] w-[15px]">{I.check}</Icon> : n}
      </span>
      <div className="flex min-w-0 flex-col gap-2.5 pt-1">
        <h3 className="m-0 font-[family-name:var(--font-inter)]! text-[15px] font-bold! leading-normal tracking-normal! text-hmm-ink">{title}</h3>
        {children}
      </div>
    </li>
  )
}

function Counts({ a, b, labelA, labelB }: { a: number; b: number; labelA: string; labelB: string }) {
  return (
    <div className="grid grid-cols-2 gap-2.5">
      <p className="m-0 flex flex-col rounded-[14px] border border-hmm-ok/35 bg-hmm-ok-soft px-3.5 py-3">
        <b className="font-[family-name:var(--font-hmm-display)] text-[26px] font-extrabold leading-[1.1] text-hmm-ok tabular-nums">{a}</b>
        <span className="text-[12.5px] text-hmm-ink-2">{labelA}</span>
      </p>
      <p className={`m-0 flex flex-col rounded-[14px] border px-3.5 py-3 ${b ? 'border-hmm-err/35 bg-hmm-err-soft' : 'border-hmm-line bg-hmm-subtle'}`}>
        <b className={`font-[family-name:var(--font-hmm-display)] text-[26px] font-extrabold leading-[1.1] tabular-nums ${b ? 'text-hmm-err' : 'text-hmm-ink'}`}>{b}</b>
        <span className="text-[12.5px] text-hmm-ink-2">{labelB}</span>
      </p>
    </div>
  )
}

function ResultList({ results }: { results: BulkRowResult[] }) {
  return (
    <ul className="m-0 max-h-[240px] list-none overflow-y-auto rounded-[14px] border border-hmm-line p-0">
      {results.map(r => {
        const bad = r.status === 'failed'
        return (
          <li key={r.row} className={`flex items-center gap-3 border-t border-hmm-line px-3.5 py-2.5 text-[13px] first:border-t-0 ${bad ? 'bg-hmm-err-soft/40' : ''}`}>
            <span className="grid h-[22px] min-w-[26px] flex-none place-items-center rounded-md bg-hmm-subtle px-1 font-mono text-[11.5px] font-semibold text-hmm-ink-2">
              <span className="sr-only">{fill(T.row, { n: '' })}</span>{r.row}
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <b className="font-semibold text-hmm-ink [overflow-wrap:anywhere]">{r.label}</b>
              <small className={`text-[12px] ${bad ? 'text-hmm-err' : 'text-hmm-ok'}`}>
                {r.status === 'ready' ? T.ready : r.status === 'created' ? T.rowCreated : fill(T.rowFailed, { error: r.error ?? '' })}
              </small>
              {r.note && <small className="text-[11.5px] text-hmm-muted">{r.note}</small>}
            </span>
            <Icon className={`h-4 w-4 ${bad ? 'text-hmm-err' : 'text-hmm-ok'}`}>{bad ? I.warn : I.check}</Icon>
          </li>
        )
      })}
    </ul>
  )
}

function CsvSteps({ clubName, onClose, onRestart }: { clubName: string; onClose: () => void; onRestart: () => void }) {
  const { state, file, headerError, pendingIntent, progress, isPending, step, counts, chooseFile, submit, downloadFailed } =
    useBulkCsvUpload({ action: createGatekeepersBulkAction, batchSize: BULK_BATCH_SIZE.gatekeepers, checkHeader, noun: NOUN })
  const progressText = (text: string) => fill(text, { done: progress?.done ?? 0, rows: rows(progress?.total ?? 0) })

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
      <div className={BODY}>
        {state?.error && step === 'choose' && <Note tone="err" role="alert">{state.error}</Note>}
        <ol className="m-0 flex list-none flex-col p-0 pt-1">
          <Step n={1} state="done" title={T.format}>
            <p className="m-0 text-[13px] leading-[1.55] text-hmm-ink-2">{T.header}</p>
            <div className="flex flex-wrap gap-1.5">
              {COLUMNS.map(c => <code key={c} className={CODE}>{c}</code>)}
            </div>
            <p className="m-0 text-[12.5px] leading-[1.55] text-hmm-muted">
              {fill(T.clubRows, { club: '\u0000' }).split('\u0000').flatMap((part, i) => i ? [<strong key="c" className="font-semibold text-hmm-ink">{clubName}</strong>, part] : [part])}{' '}
              {fill(T.phoneRows, { phone: '\u0000' }).split('\u0000').flatMap((part, i) => i ? [<code key="p" className={CODE}>{PHONE_COLUMN}</code>, part] : [part])}{' '}
              {T.certsAfter}
            </p>
            <button type="button" onClick={() => downloadCsv(TEMPLATE.fileName, TEMPLATE.rows)} className={`${SECONDARY_BTN} h-9! self-start`}>
              <Icon>{I.file}</Icon>
              {T.template}
            </button>
          </Step>
          <Step n={2} state={step === 'choose' ? 'cur' : 'done'} title={T.choose}>
            {step === 'choose' ? (
              <>
                <CsvDropZone look="sheet" fileName={file?.name ?? null} onFile={chooseFile} />
                {headerError && <p role="alert" className="m-0 text-[12px] font-medium text-hmm-err">{headerError}</p>}
              </>
            ) : (
              <div className="flex items-center gap-3 rounded-xl border border-hmm-line-strong bg-hmm-subtle px-3 py-2.5">
                <span aria-hidden="true" className="grid h-[34px] w-[34px] flex-none place-items-center rounded-[10px] bg-hmm-ok-soft text-hmm-ok">
                  <Icon className="h-[17px] w-[17px]">{I.file}</Icon>
                </span>
                <b className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-hmm-ink">{file?.name}</b>
                {step === 'preview' && !isPending && (
                  <button type="button" onClick={onRestart} className={`${LINK_BTN} flex-none`}>{T.changeFile}</button>
                )}
              </div>
            )}
          </Step>
          <Step n={3} state={step === 'done' ? 'done' : step === 'preview' ? 'cur' : ''} title={T.check}>
            {step === 'choose' && <p className="m-0 text-[13px] leading-[1.55] text-hmm-ink-2">{T.checkFirst}</p>}
            <div role="status" aria-live="polite" className="flex flex-col gap-3">
              {step !== 'choose' && state?.results && (
                <>
                  {step === 'preview'
                    ? <Counts a={counts.ready} b={counts.failed} labelA={T.ready} labelB={T.withProblem} />
                    : <Counts a={counts.created} b={counts.failed} labelA={T.created} labelB={T.failed} />}
                  <h4 className="m-0 font-[family-name:var(--font-inter)]! text-[14px] font-semibold! leading-normal tracking-normal! text-hmm-ink">
                    {step === 'preview'
                      ? counts.failed === 0
                        ? fill(T.allReady, { rows: rows(counts.ready) })
                        : fill(counts.failed === 1 ? T.someReady : T.someReadyMany, { ready: rows(counts.ready), failed: rows(counts.failed) })
                      : counts.failed
                        ? fill(T.registeredFailed, { people: plural(counts.created, NOUN), n: counts.failed })
                        : fill(T.registered, { people: plural(counts.created, NOUN) })}
                  </h4>
                  {state.stopped && <Note tone="err" role="alert">{state.stopped}</Note>}
                  {step === 'preview' && counts.ready === 0 && !state.stopped && (
                    <p className="m-0 text-[12.5px] text-hmm-muted">{T.nothingYet}</p>
                  )}
                  <ResultList results={state.results} />
                  {step === 'done' && counts.failed > 0 && (
                    <p className="m-0 text-[12.5px] leading-[1.55] text-hmm-muted">
                      {T.failedHelpA} <code className={CODE}>{PROBLEM_COLUMN}</code>, {T.failedHelpB}
                    </p>
                  )}
                </>
              )}
            </div>
            {step === 'preview' && counts.ready > 0 && !state?.stopped && (
              <label className="flex cursor-pointer items-start gap-3 rounded-hmm-lg border border-hmm-glass-line bg-hmm-hover px-4 py-3.5 text-[13px] text-hmm-ink">
                <input type="checkbox" name="send_welcome_email" defaultChecked className="mt-px h-[18px] w-[18px] flex-none accent-hmm-amber" />
                <span>{T.welcomeAll}</span>
              </label>
            )}
          </Step>
        </ol>
      </div>
      <PanelFoot>
        {step === 'done' ? (
          <>
            {counts.failed > 0 && file && (
              <button type="button" onClick={downloadFailed} className={SECONDARY_BTN}>
                <Icon>{I.download}</Icon>
                {T.downloadFailed}
              </button>
            )}
            <button type="button" onClick={onRestart} className={SECONDARY_BTN}>{T.uploadAnother}</button>
            <button type="button" onClick={onClose} className={PRIMARY_BTN}>{F.close}</button>
          </>
        ) : (
          <>
            <button type="button" onClick={onClose} disabled={isPending} className={SECONDARY_BTN}>{F.cancel}</button>
            {step === 'choose' ? (
              <button type="submit" name="intent" value="check" disabled={isPending || !file || !!headerError} className={PRIMARY_BTN}>
                {!isPending && <Icon>{I.upload}</Icon>}
                {isPending ? progressText(T.checking) : T.checkFile}
              </button>
            ) : counts.ready > 0 && !state?.stopped ? (
              <button type="submit" name="intent" value="save" disabled={isPending} className={PRIMARY_BTN}>
                {!(isPending && pendingIntent === 'save') && <Icon>{I.plus}</Icon>}
                {isPending && pendingIntent === 'save' ? progressText(T.registeringN) : fill(T.registerN, { people: plural(counts.ready, NOUN) })}
              </button>
            ) : null}
          </>
        )}
      </PanelFoot>
    </form>
  )
}
