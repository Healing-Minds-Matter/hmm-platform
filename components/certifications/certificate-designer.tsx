'use client'

// The certificate designer (Story 10.3): start from a layout or own artwork,
// edit every text box, add and move images, preview with a sample person or the
// placeholders, download or print exactly what's shown, and save as a new version.
// Portal redesign (Dec 2026): page header with the breadcrumb and Save, a
// settings card beside a sticky preview. Behaviour is unchanged.

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CertificatePreview } from '@/components/certifications/certificate-preview'
import { downloadBlob, fetchPdf, printBlob } from '@/components/certifications/pdf-actions'
import { I, Icon, btn } from '@/components/hmm/club-page-parts'
import {
  COLOR_OPTIONS, FONT_OPTIONS, LAYOUTS, PLACEHOLDERS, newItemId, newTextItem,
  type Design, type DesignItem, type ImageItem, type PlaceholderValues, type TextItem,
} from '@/lib/certificate-design'
import { saveDesignAction, uploadDesignAssetAction } from '@/actions/certificate-designs'

const ICON = {
  check: <path d="M20 6 9 17l-5-5" />,
  text: <path d="M4 7V5h16v2M9 19h6M12 5v14" />,
  image: <><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="2" /><path d="m21 16-5-5-9 9" /></>,
  upload: <><path d="M12 15V3" /><path d="m7 8 5-5 5 5" /><path d="M5 21h14" /></>,
  download: <><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M5 21h14" /></>,
  print: <><path d="M6 9V3h12v6" /><rect x="3" y="9" width="18" height="8" rx="2" /><path d="M6 14h12v7H6z" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>,
}

const BTN_PRIMARY = `${btn} bg-hmm-amber text-hmm-on-amber shadow-[0_6px_18px_-8px_rgba(244,172,30,.8)] hover:bg-hmm-amber-hover disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none`
const BTN_SECONDARY = `${btn} border border-hmm-line-strong bg-hmm-glass-strong text-hmm-ink hover:bg-hmm-subtle disabled:cursor-not-allowed disabled:opacity-50`
const BTN_XS = `${BTN_SECONDARY} h-8 rounded-lg px-3 text-[12.5px]`
// Small uppercase section label, as in the design's settings card.
const SEC = 'm-0 mb-2 block p-0 text-[11px] font-semibold uppercase tracking-[0.08em] text-hmm-muted'
const FIELD_LABEL = 'mb-1 block text-[12px] font-medium text-hmm-ink-2'
const CONTROL = 'h-9 w-full rounded-[10px] border border-hmm-line-strong bg-hmm-surface px-3 text-[13px] text-hmm-ink focus:border-transparent focus:outline-2 focus:outline-hmm-focus'
const HINT = 'm-0 mt-1.5 text-[12px] leading-[1.45] text-hmm-muted'
const CHECK = 'h-4 w-4 accent-[var(--hmm-amber)]'
const tag = (on: boolean) => `${on ? 'border-hmm-amber bg-hmm-amber-tint text-hmm-amber-ink' : 'border-hmm-line-strong bg-hmm-surface text-hmm-ink-2 hover:border-hmm-ink-2'}`

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const boxLabel = (it: DesignItem) => (it.kind === 'image' ? `Image: ${it.name}` : (it.text || '(empty)').split('\n')[0]).slice(0, 28)

// Height ÷ width of an uploaded image, measured in the browser.
function measureAspect(file: File): Promise<number> {
  return new Promise(resolve => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => { resolve(img.naturalWidth && img.naturalHeight ? img.naturalHeight / img.naturalWidth : 1); URL.revokeObjectURL(url) }
    img.onerror = () => { resolve(1); URL.revokeObjectURL(url) }
    img.src = url
  })
}

// A two- or three-way switch (Page, Preview with).
function Seg<T extends string | boolean>({ label, value, options, onChange }: {
  label: string; value: T; options: [T, string][]; onChange: (v: T) => void
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex gap-0.5 rounded-[10px] bg-hmm-subtle p-[3px]">
      {options.map(([v, text]) => (
        <button key={String(v)} type="button" aria-pressed={value === v} onClick={() => onChange(v)}
          className={`whitespace-nowrap rounded-[7px] px-2.5 py-[5px] text-[12.5px] transition-colors focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus ${
            value === v ? 'bg-hmm-glass-strong font-semibold text-hmm-ink shadow-[0_1px_3px_rgba(0,0,0,.12)]' : 'font-medium text-hmm-ink-2 hover:text-hmm-ink'
          }`}>
          {text}
        </button>
      ))}
    </div>
  )
}

function Section({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className={SEC}>{legend}</legend>
      {children}
    </fieldset>
  )
}

export function CertificateDesigner({ typeId, typeName, lifetime, start, startLabel, nextVersion, assets: initialAssets, sample, placeholders }: {
  typeId: string
  typeName: string
  lifetime: boolean
  start: Design                  // the version being edited (or the default for a new design)
  startLabel: string             // "New design." / "Editing a copy of version 3 (current). Saving creates version 4."
  nextVersion: number
  assets: Record<string, string>
  sample: PlaceholderValues
  placeholders: PlaceholderValues
}) {
  const router = useRouter()
  const [design, setDesign] = useState<Design>(() => structuredClone(start))
  const [selected, setSelected] = useState<string | null>(null)
  const [asPlaceholders, setAsPlaceholders] = useState(false)
  const [assets, setAssets] = useState(initialAssets)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const isNew = startLabel.startsWith('New')
  // dirty = edited since the page opened. A new design can be saved untouched (its starting
  // layout is a real design), but leaving it untouched loses nothing, so it doesn't warn.
  const dirty = useMemo(() => JSON.stringify(design) !== JSON.stringify(start), [design, start])
  const canSave = isNew || dirty
  const typeHref = `/super-admin/certifications/${typeId}`

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault() }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const set = (patch: Partial<Design>) => setDesign(d => ({ ...d, ...patch }))
  const updateItem = (id: string, patch: Partial<TextItem> | Partial<ImageItem>) =>
    setDesign(d => ({ ...d, items: d.items.map(i => (i.id === id ? ({ ...i, ...patch } as DesignItem) : i)) }))
  const item = design.items.find(i => i.id === selected) ?? null

  const upload = async (file: File, kind: 'template' | 'image') => {
    const fd = new FormData()
    fd.set('type_id', typeId)
    fd.set('kind', kind)
    fd.set('file', file)
    const res = await uploadDesignAssetAction(fd)
    if ('error' in res) throw new Error(res.error)
    setAssets(a => ({ ...a, [res.path]: res.url }))
    return res
  }

  const onTemplate = async (file: File | undefined) => {
    if (!file) return
    setError(null); setBusy('Uploading template…')
    try {
      const res = await upload(file, 'template')
      const aspect = await measureAspect(file)
      set({ bg: res.path, bgName: res.name, orient: aspect > 1 ? 'portrait' : 'landscape' })
    } catch (e) { setError((e as Error).message) } finally { setBusy(null) }
  }

  const onImages = async (files: FileList | null, replaceId?: string) => {
    if (!files?.length) return
    setError(null); setBusy(files.length > 1 ? `Uploading ${files.length} images…` : 'Uploading image…')
    const errors: string[] = []
    for (const file of Array.from(files)) {
      try {
        const [res, aspect] = await Promise.all([upload(file, 'image'), measureAspect(file)])
        if (replaceId) {
          updateItem(replaceId, { src: res.path, name: res.name, aspect })
        } else {
          const id = newItemId()
          setDesign(d => ({ ...d, items: [...d.items, { id, kind: 'image', src: res.path, name: res.name, x: 44, y: 40, w: 12, aspect }] }))
          setSelected(id)
        }
      } catch (e) { errors.push((e as Error).message) }
    }
    setBusy(null)
    if (errors.length) setError(errors.join(' '))
  }

  const pdf = async (mode: 'download' | 'print') => {
    setError(null); setBusy(mode === 'download' ? 'Making the PDF…' : 'Preparing to print…')
    try {
      const blob = await fetchPdf(`/super-admin/certifications/${typeId}/design/pdf`, { design, placeholders: asPlaceholders })
      if (mode === 'download') downloadBlob(blob, `${typeName} certificate design.pdf`)
      else printBlob(blob)
    } catch (e) { setError((e as Error).message) } finally { setBusy(null) }
  }

  const save = async () => {
    setError(null); setBusy('Saving…')
    const res = await saveDesignAction(typeId, design)
    if ('error' in res) { setError(res.error); setBusy(null); return }
    router.push(`/super-admin/certifications/${typeId}?design_saved=${res.version}`)
  }

  const discard = () => { setDesign(structuredClone(start)); setSelected(null); setError(null) }

  const sourceOption = (value: Design['source'], label: string, sub: string) => {
    const on = design.source === value
    return (
      <label className={`flex min-w-0 cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2.5 transition-[border-color,background-color] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-hmm-focus ${
        on ? 'border-hmm-amber bg-hmm-amber-tint' : 'border-hmm-line-strong hover:border-hmm-ink-2'
      }`}>
        <input type="radio" name="source" checked={on} onChange={() => set({ source: value })} className={`mt-0.5 flex-none ${CHECK}`} />
        <span className="flex min-w-0 flex-col">
          <b className="text-[13.5px] font-semibold text-hmm-ink">{label}</b>
          <small className="mt-0.5 text-[12px] leading-[1.45] text-hmm-muted">{sub}</small>
        </span>
      </label>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      {/* ── Header ── */}
      <section className="hmm-rise flex flex-wrap items-end gap-4">
        <div className="min-w-0 flex-[1_1_320px]">
          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[12.5px] text-hmm-muted">
            <Link href={typeHref} className="inline-flex min-w-0 items-center gap-1 rounded font-semibold text-hmm-link hover:underline focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus">
              <Icon className="h-3.5 w-3.5 flex-none">{I.back}</Icon><span className="truncate">{typeName}</span>
            </Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page" className="flex-none text-hmm-ink-2">Digital certificate design</span>
          </nav>
          <h1 className="mt-1.5 min-w-0 break-words font-[family-name:var(--font-jakarta)]! text-[28px] font-extrabold! tracking-[-0.02em]! text-hmm-ink max-sm:text-[24px]">Design · {typeName}</h1>
          <p className="mt-1 max-w-3xl text-[13.5px] text-hmm-ink-2">
            {startLabel}{' '}
            {dirty ? <b className="font-semibold text-hmm-warn">Unsaved changes.</b> : isNew ? 'Not saved yet.' : 'No unsaved changes.'}{' '}
            {!startLabel.includes('Saving creates') && `Saving creates version ${nextVersion}. `}
            Certificates already issued keep the version they were made with.
          </p>
        </div>
        <div className="ml-auto flex flex-wrap gap-2.5 max-sm:ml-0 max-sm:w-full">
          <button type="button" onClick={discard} disabled={!dirty || !!busy} className={`${BTN_SECONDARY} max-sm:flex-1`}>Discard changes</button>
          <button type="button" onClick={save} disabled={!canSave || !!busy} className={`${BTN_PRIMARY} max-sm:flex-1`}><Icon>{ICON.check}</Icon>Save as version {nextVersion}</button>
        </div>
      </section>

      {error && <div role="alert" className="rounded-xl bg-hmm-err-soft px-4 py-2.5 text-[13px] font-medium text-hmm-err">{error}</div>}
      {busy && <div role="status" className="flex items-center gap-2 rounded-xl bg-hmm-navy-soft px-4 py-2.5 text-[13px] font-medium text-hmm-ink"><Icon>{ICON.info}</Icon>{busy}</div>}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
        {/* ── Settings ── */}
        <section className="hmm-card hmm-rise flex min-w-0 flex-col gap-[18px] p-[18px] hover:transform-none!" style={{ '--d': '60ms' } as CSSProperties} aria-label="Design settings">
          <Section legend="Start from">
            <div className="flex flex-col gap-2">
              {sourceOption('layout', 'A built-in layout', 'Pick one of HMM’s layouts.')}
              {sourceOption('template', 'My own template', 'Upload your certificate artwork. Text boxes and images go on top of it.')}
            </div>
          </Section>

          {design.source === 'layout' ? (
            <div>
              <span className={SEC}>Layout</span>
              <div className="grid grid-cols-3 gap-2">
                {LAYOUTS.map(l => (
                  <button key={l.id} type="button" aria-pressed={design.layout === l.id} onClick={() => set({ layout: l.id })}
                    className={`flex flex-col items-center gap-1.5 rounded-[10px] border p-2 text-center text-[12px] font-semibold transition-colors focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus ${tag(design.layout === l.id)}`}>
                    <span className="block rounded-[3px] border border-hmm-line bg-hmm-subtle" style={l.id === 'portrait' ? { width: 26, height: 36 } : { width: 46, height: 32 }} />
                    {l.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              <div>
                <label className={SEC} htmlFor="d-template">Template file</label>
                <label className={`${BTN_SECONDARY} w-full cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-hmm-focus`}>
                  <Icon>{ICON.upload}</Icon><span className="min-w-0 truncate">{design.bgName || 'PNG / JPG'}</span>
                  <input id="d-template" type="file" accept="image/png,image/jpeg" className="sr-only"
                    onChange={e => { void onTemplate(e.target.files?.[0]); e.target.value = '' }} />
                </label>
                <p className={HINT}>{design.bgName ? <>Using <b className="font-semibold text-hmm-ink-2">{design.bgName}</b>. Choose another file to replace it.</> : 'PNG or JPG of the whole A4 page, up to 5 MB. Then move the text boxes to where they belong.'}</p>
              </div>
              <div>
                <span className={SEC}>Page</span>
                <Seg label="Page" value={design.orient} onChange={o => set({ orient: o })}
                  options={[['landscape', 'Landscape'], ['portrait', 'Portrait']]} />
              </div>
            </>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            {([['c1', 'Text colour'], ['c2', 'Accent colour']] as const).map(([k, label]) => (
              <div key={k} className="min-w-0">
                <label className={SEC} htmlFor={`d-${k}`}>{label}</label>
                <span className="flex h-10 items-center gap-2 rounded-[10px] border border-hmm-line-strong bg-hmm-surface px-2 focus-within:outline-2 focus-within:outline-hmm-focus">
                  <input id={`d-${k}`} type="color" value={design[k]} onChange={e => set({ [k]: e.target.value } as Partial<Design>)}
                    className="h-7 w-7 flex-none cursor-pointer rounded-md border-0 bg-transparent p-0 focus:outline-none" />
                  <code className="truncate font-mono text-[12px] text-hmm-ink-2">{design[k].toUpperCase()}</code>
                </span>
              </div>
            ))}
          </div>

          <div>
            <span id="boxes-label" className={SEC}>Text boxes and images</span>
            <div className="flex flex-wrap gap-1.5" role="group" aria-labelledby="boxes-label">
              {design.items.map(i => (
                <button key={i.id} type="button" aria-pressed={i.id === selected} onClick={() => setSelected(i.id)}
                  className={`inline-flex max-w-full items-center gap-1.5 rounded-lg border px-2 py-1 text-[12px] transition-colors focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus ${tag(i.id === selected)} ${i.id === selected ? 'font-semibold' : ''}`}>
                  <Icon className="h-3.5 w-3.5 flex-none">{i.kind === 'image' ? ICON.image : ICON.text}</Icon>
                  <span className="truncate">{boxLabel(i)}</span>
                </button>
              ))}
            </div>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <button type="button" className={BTN_XS} onClick={() => { const t = newTextItem(); setDesign(d => ({ ...d, items: [...d.items, t] })); setSelected(t.id) }}>
                <Icon className="h-3.5 w-3.5">{ICON.text}</Icon>Add text box
              </button>
              <label className={`${BTN_XS} cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-hmm-focus`}>
                <Icon className="h-3.5 w-3.5">{ICON.image}</Icon>Add images
                <input type="file" accept="image/png,image/jpeg,image/svg+xml" multiple className="sr-only" onChange={e => { void onImages(e.target.files); e.target.value = '' }} />
              </label>
            </div>
            <p className={HINT}>Images: PNG, JPG or SVG, up to 2 MB each, for logos, signatures, seals or photos. You can pick several at once.</p>
          </div>

          {item ? <ItemEditor key={item.id} item={item} update={p => updateItem(item.id, p)} onReplace={f => onImages(f, item.id)}
            onDelete={() => { setDesign(d => ({ ...d, items: d.items.filter(i => i.id !== item.id) })); setSelected(null) }} /> : (
            <p className="m-0 rounded-xl bg-hmm-subtle px-3.5 py-3 text-[12.5px] leading-[1.5] text-hmm-ink-2">Click a box on the certificate (or pick one above) to edit it. Drag boxes to move them, or focus one and use the arrow keys (Shift moves further).</p>
          )}

          {/* The open text box already lists the placeholders as Insert buttons. */}
          {(!item || lifetime) && (
            <p className="m-0 text-[12px] leading-[1.7] text-hmm-muted">
              {!item && <>Placeholders are filled in for each person: {PLACEHOLDERS.map(k => <code key={k} className="mr-1 rounded bg-hmm-subtle px-1 font-mono text-[10.5px] text-hmm-ink-2">{`{${k}}`}</code>)}</>}
              {lifetime && `${item ? '' : ' '}For this Lifetime type, {expiry_date} prints “Lifetime”.`}
            </p>
          )}
        </section>

        {/* ── Preview ── */}
        <section className="hmm-card hmm-rise flex min-w-0 flex-col gap-3 p-[18px] hover:transform-none! lg:sticky lg:top-3" style={{ '--d': '120ms' } as CSSProperties} aria-label="Preview">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <b className="text-[14px] font-semibold text-hmm-ink">Preview</b>
            <Seg label="Preview with" value={asPlaceholders} onChange={setAsPlaceholders}
              options={[[false, 'Sample person'], [true, 'Placeholders']]} />
            <span className="flex-1" />
            <button type="button" className={BTN_XS} disabled={!!busy} onClick={() => pdf('download')}><Icon className="h-3.5 w-3.5">{ICON.download}</Icon>Download PDF</button>
            <button type="button" className={BTN_XS} disabled={!!busy} onClick={() => pdf('print')}><Icon className="h-3.5 w-3.5">{ICON.print}</Icon>Print</button>
          </div>
          <div className="grid place-items-center overflow-auto rounded-[14px] bg-hmm-subtle p-[18px] max-sm:p-2.5">
            <CertificatePreview design={design} values={asPlaceholders ? placeholders : sample} assets={assets}
              editor={{
                selected,
                onSelect: setSelected,
                onMove: (id, x, y) => updateItem(id, { x: clamp(x, -20, 100), y: clamp(y, -20, 100) }),
              }} />
          </div>
          <p className="m-0 text-[12px] text-hmm-muted">A4. Download PDF and Print use exactly what the preview shows, including unsaved changes.</p>
        </section>
      </div>
    </div>
  )
}

function ItemEditor({ item, update, onReplace, onDelete }: {
  item: DesignItem
  update: (p: Partial<TextItem> | Partial<ImageItem>) => void
  onReplace: (files: FileList | null) => void
  onDelete: () => void
}) {
  const textRef = useRef<HTMLTextAreaElement>(null)
  const num = (k: 'x' | 'y' | 'w' | 'size', label: string, min: number, max: number, step: number) => (
    <div className="min-w-0">
      <label className={FIELD_LABEL} htmlFor={`it-${k}`}>{label}</label>
      <input id={`it-${k}`} type="number" min={min} max={max} step={step} value={(item as Record<string, unknown>)[k] as number}
        onChange={e => { const v = Number(e.target.value); if (Number.isFinite(v)) update({ [k]: clamp(v, min, max) }) }} className={CONTROL} />
    </div>
  )
  const head = (title: string, del: string) => (
    <div className="flex items-center justify-between gap-2">
      <b className="text-[13px] font-semibold text-hmm-ink">{title}</b>
      <button type="button" onClick={onDelete} className="rounded text-[12.5px] font-semibold text-hmm-err hover:underline focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus">{del}</button>
    </div>
  )
  const box = 'flex flex-col gap-3 rounded-xl border border-hmm-line bg-hmm-subtle p-3.5'
  if (item.kind === 'image') {
    return (
      <div className={box}>
        {head('Image', 'Delete this image')}
        <p className="m-0 truncate text-[12px] text-hmm-ink-2">{item.name}</p>
        <label className={`${BTN_XS} w-fit cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-hmm-focus`}>
          <Icon className="h-3.5 w-3.5">{ICON.upload}</Icon>Replace image
          <input type="file" accept="image/png,image/jpeg,image/svg+xml" className="sr-only" onChange={e => { onReplace(e.target.files); e.target.value = '' }} />
        </label>
        {num('w', 'Width (% of page)', 1, 100, 0.5)}
        <div className="grid grid-cols-2 gap-3">{num('x', 'From left (%)', -20, 100, 0.5)}{num('y', 'From top (%)', -20, 100, 0.5)}</div>
      </div>
    )
  }
  // Puts a placeholder where the cursor is in the text.
  const insert = (token: string) => {
    const ta = textRef.current
    const a = ta?.selectionStart ?? item.text.length
    const b = ta?.selectionEnd ?? item.text.length
    const text = (item.text.slice(0, a) + token + item.text.slice(b)).slice(0, 1000)
    update({ text })
    requestAnimationFrame(() => { ta?.focus(); ta?.setSelectionRange(a + token.length, a + token.length) })
  }
  const sel = <K extends keyof TextItem>(k: K, label: string, opts: { id: string; label: string }[]) => (
    <div className="min-w-0">
      <label className={FIELD_LABEL} htmlFor={`it-${String(k)}`}>{label}</label>
      <select id={`it-${String(k)}`} value={String(item[k])} onChange={e => update({ [k]: e.target.value } as Partial<TextItem>)} className={`${CONTROL} pr-8`}>
        {opts.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
    </div>
  )
  return (
    <div className={box}>
      {head('Text box', 'Delete this text box')}
      <div>
        <label className={FIELD_LABEL} htmlFor="it-text">Text</label>
        <textarea id="it-text" ref={textRef} rows={3} value={item.text} maxLength={1000} onChange={e => update({ text: e.target.value })}
          className="block min-h-[64px] w-full resize-y rounded-[10px] border border-hmm-line-strong bg-hmm-surface px-3 py-2 text-[13px] text-hmm-ink focus:border-transparent focus:outline-2 focus:outline-hmm-focus" />
        <div className="mt-2 flex flex-wrap items-center gap-1" role="group" aria-label="Insert a placeholder">
          <span className="mr-0.5 text-[11.5px] text-hmm-muted">Insert:</span>
          {PLACEHOLDERS.map(k => (
            <button key={k} type="button" onClick={() => insert(`{${k}}`)}
              className="rounded-md border border-hmm-line-strong bg-hmm-surface px-1.5 py-0.5 font-mono text-[10.5px] text-hmm-ink-2 transition-colors hover:border-hmm-amber hover:text-hmm-ink focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus">
              {`{${k}}`}
            </button>
          ))}
        </div>
        <p className={HINT}>Press Enter for a new line. Sinhala and Tamil are supported in both fonts.</p>
      </div>
      <div className="grid grid-cols-2 gap-3">{num('size', 'Text size', 0.4, 15, 0.1)}{num('w', 'Width (% of page)', 2, 100, 1)}</div>
      <div className="grid grid-cols-2 gap-3">{num('x', 'From left (%)', -20, 100, 0.5)}{num('y', 'From top (%)', -20, 100, 0.5)}</div>
      {sel('font', 'Font', FONT_OPTIONS)}
      <div className="grid grid-cols-2 gap-3">
        {sel('weight', 'Weight', [{ id: '400', label: 'Regular' }, { id: '700', label: 'Bold' }])}
        {sel('align', 'Alignment', [{ id: 'left', label: 'Left' }, { id: 'center', label: 'Centre' }, { id: 'right', label: 'Right' }])}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {sel('color', 'Colour', COLOR_OPTIONS)}
        {sel('line', 'Line', [{ id: 'none', label: 'None' }, { id: 'under', label: 'Accent line below' }, { id: 'over', label: 'Signature line above' }])}
      </div>
      <div className="flex gap-4 text-[13px] text-hmm-ink-2">
        <label className="flex items-center gap-1.5"><input type="checkbox" checked={item.italic} onChange={e => update({ italic: e.target.checked })} className={CHECK} /> Italic</label>
        <label className="flex items-center gap-1.5"><input type="checkbox" checked={item.upper} onChange={e => update({ upper: e.target.checked })} className={CHECK} /> Capital letters</label>
      </div>
    </div>
  )
}
