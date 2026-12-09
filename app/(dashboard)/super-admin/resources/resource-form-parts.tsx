'use client'

// Fields shared by the Create and Edit Resource sheets (portal redesign, Dec
// 2026, HMM-340): the type chooser, the file drop zone and the audience
// options, in the prototype's style. Field names are the ones the server
// actions read (actions/resources.ts), unchanged.

import { useRef, useState } from 'react'
import { RESOURCE_FILE_RULES } from '@/lib/resource-file-types'
import { RI, Svg, typeIcon } from './resource-parts'
import { HELP } from './resource-sheet'

const TYPES = [
  { value: 'video', label: 'Video' },
  { value: 'article', label: 'Article' },
  { value: 'document', label: 'Document' },
]

/** Video / Article / Document as real radio buttons (arrow keys move between them). */
export function TypeChooser({ value, onChange }: { value: string; onChange: (type: string) => void }) {
  return (
    <fieldset className="m-0 border-0 p-0">
      <legend className="sr-only">Resource type</legend>
      <div className="grid grid-cols-3 gap-2 max-sm:grid-cols-1">
        {TYPES.map(t => (
          <label key={t.value} className="relative cursor-pointer">
            <input
              type="radio"
              name="type"
              value={t.value}
              checked={value === t.value}
              onChange={() => onChange(t.value)}
              className="peer sr-only"
            />
            <span className="flex items-center gap-2.5 rounded-xl border border-hmm-line-strong bg-hmm-surface px-3 py-2.5 text-[13.5px] font-semibold text-hmm-ink-2 transition-colors hover:border-hmm-ink-2 peer-checked:border-hmm-amber peer-checked:bg-hmm-amber-tint peer-checked:text-hmm-ink peer-focus-visible:outline-2 peer-focus-visible:outline-solid peer-focus-visible:outline-offset-2 peer-focus-visible:outline-hmm-focus">
              <span aria-hidden="true" className="grid h-8 w-8 flex-none place-items-center rounded-lg bg-hmm-subtle text-hmm-ink">
                <Svg>{typeIcon(t.value)}</Svg>
              </span>
              {t.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** The file picker with drag and drop (Create). Same input name, accepted types and help text as today. */
export function FileDropZone({ type }: { type: string }) {
  const rule = type === 'video' ? RESOURCE_FILE_RULES.video : RESOURCE_FILE_RULES.document
  const [fileName, setFileName] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  return (
    <div>
      <label
        htmlFor="file"
        onDragOver={e => { e.preventDefault(); setIsDragging(true) }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={e => {
          e.preventDefault()
          setIsDragging(false)
          const file = e.dataTransfer.files?.[0]
          if (file && inputRef.current) {
            const dt = new DataTransfer()
            dt.items.add(file)
            inputRef.current.files = dt.files
            setFileName(file.name)
          }
        }}
        className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed p-4 text-center transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-solid has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-hmm-focus ${
          isDragging ? 'border-hmm-amber bg-hmm-amber-tint' : 'border-hmm-line-strong bg-hmm-surface hover:bg-hmm-subtle'
        }`}
      >
        <input
          ref={inputRef}
          id="file"
          type="file"
          name="file"
          accept={rule.accept}
          className="sr-only"
          onChange={e => setFileName(e.target.files?.[0]?.name ?? null)}
        />
        <span aria-hidden="true" className="grid h-9 w-9 place-items-center rounded-full bg-hmm-subtle text-hmm-ink-2">
          <Svg>{RI.upload}</Svg>
        </span>
        <span className="text-[13px] font-semibold text-hmm-ink">{fileName ?? 'Drag & drop a file, or click to browse'}</span>
        <span className="text-[12px] text-hmm-ink-2">Supports {rule.label} (Max 50MB)</span>
      </label>
    </div>
  )
}

export function UploadHelp({ type }: { type: string }) {
  const rule = type === 'video' ? RESOURCE_FILE_RULES.video : RESOURCE_FILE_RULES.document
  return <p className={HELP}>Supports {rule.label} (Max 50MB).</p>
}

/** Champions / Gatekeepers ticks (Create only; editing them later is HMM-136). */
export function AudienceOptions() {
  return (
    <fieldset className="m-0 grid grid-cols-2 gap-2.5 border-0 p-0 max-sm:grid-cols-1">
      <legend className="sr-only">Target audience and visibility</legend>
      <AudienceOption name="visible_to_champions" icon={RI.champ} title="Champions" sub="Web portal & admin suite" />
      <AudienceOption name="visible_to_gatekeepers" icon={RI.gk} title="Gatekeepers" sub="Mobile field app" />
    </fieldset>
  )
}

function AudienceOption({ name, icon, title, sub }: { name: string; icon: React.ReactNode; title: string; sub: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-hmm-line-strong bg-hmm-surface p-3 has-[:checked]:border-hmm-amber has-[:checked]:bg-hmm-amber-tint">
      <input type="checkbox" name={name} defaultChecked className="mt-1 h-4 w-4 flex-none accent-[#F4AC1E] focus:outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-hmm-focus" />
      <span aria-hidden="true" className="grid h-8 w-8 flex-none place-items-center rounded-lg bg-hmm-subtle text-hmm-ink"><Svg>{icon}</Svg></span>
      <span className="flex min-w-0 flex-col">
        <b className="text-[13.5px] text-hmm-ink">{title}</b>
        <small className="text-[12px] text-hmm-ink-2">{sub}</small>
      </span>
    </label>
  )
}
