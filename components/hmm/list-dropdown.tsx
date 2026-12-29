'use client'

// Redesign filter/sort dropdown (portal redesign, Dec 2026): a button that
// opens a listbox, like the prototype's "DD". Keyboard: Arrow keys/Home/End
// move, Enter or Space picks, Esc closes, Tab leaves, a letter jumps to the
// next option starting with it. Reusable by any redesigned list page.

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'

export type DropdownOption = {
  value: string
  label: string
  /** Shown as a small count badge. */
  count?: number
  /** A line under this option (e.g. after "All districts"). */
  separator?: boolean
}

const chevron = <path d="m6 9 6 6 6-6" />
const check = <path d="M5 12.5l4.5 4.5L19 7.5" />
const Svg = ({ children, className }: { children: ReactNode; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>{children}</svg>
)

export function ListDropdown({
  label, icon, value, options, onChange, highlight = false, heading = false, showLabel = true, disabled = false, className = '',
}: {
  /** What it chooses, e.g. "District". */
  label: string
  /** SVG paths for the 24×24 icon. */
  icon: ReactNode
  value: string
  options: DropdownOption[]
  onChange: (value: string) => void
  /** Amber tint, e.g. while a filter is in use. */
  highlight?: boolean
  /** Repeat the label as a heading at the top of the list. */
  heading?: boolean
  /** Show "Label:" before the choice. The Champion design shows only the choice (the label is still read out). */
  showLabel?: boolean
  /** Can't be opened (e.g. a status filter while "No certifications" is chosen). */
  disabled?: boolean
  className?: string
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const current = options.find(o => o.value === value) ?? options[0]

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  useEffect(() => {
    if (!open) return
    list.current?.focus()
    list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [open, active])

  function show() {
    setActive(Math.max(0, options.findIndex(o => o.value === value)))
    setOpen(true)
  }
  function close(focusButton: boolean) {
    setOpen(false)
    if (focusButton) button.current?.focus()
  }
  function pick(i: number) {
    close(true)
    if (options[i] && options[i].value !== value) onChange(options[i].value)
  }

  function onButtonKey(e: KeyboardEvent) {
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); show() }
  }
  function onListKey(e: KeyboardEvent) {
    const last = options.length - 1
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(i => Math.min(last, i + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(i => Math.max(0, i - 1)) }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0) }
    else if (e.key === 'End') { e.preventDefault(); setActive(last) }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(active) }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true) }
    else if (e.key === 'Tab') setOpen(false)
    else if (e.key.length === 1) {
      const k = e.key.toLowerCase()
      const starts = (o: DropdownOption) => o.label.toLowerCase().startsWith(k)
      const next = options.findIndex((o, i) => i > active && starts(o))
      const found = next >= 0 ? next : options.findIndex(starts)
      if (found >= 0) setActive(found)
    }
  }

  return (
    <div ref={root} className={`relative ${className}`}>
      <button
        ref={button}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-label={`${label}: ${current?.label ?? ''}`}
        disabled={disabled || undefined}
        onClick={() => (open ? close(false) : show())}
        onKeyDown={onButtonKey}
        className={`inline-flex h-[38px] w-full items-center gap-2 whitespace-nowrap rounded-[10px] border pl-3 pr-2.5 text-[13.5px] text-hmm-ink transition-colors focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-hmm-focus ${
          open ? 'border-hmm-amber shadow-[0_0_0_3px_var(--hmm-amber-tint)]' : highlight ? 'border-hmm-amber/45 bg-hmm-amber-tint' : 'border-hmm-line-strong bg-hmm-glass-strong hover:border-hmm-ink-2'
        }${disabled ? ' cursor-not-allowed opacity-50' : ''}`}
      >
        <Svg className={`h-4 w-4 flex-none ${highlight ? 'text-hmm-amber-ink' : 'text-hmm-muted'}`}>{icon}</Svg>
        {showLabel && <span className="font-medium text-hmm-muted">{label}:</span>}
        <span className="max-w-[150px] flex-1 truncate text-left font-semibold max-sm:max-w-none">{current?.label}</span>
        <Svg className={`h-3.5 w-3.5 flex-none text-hmm-muted transition-transform ${open ? 'rotate-180' : ''}`}>{chevron}</Svg>
      </button>
      {open && (
        <div
          ref={list}
          id={`${id}-list`}
          role="listbox"
          tabIndex={-1}
          aria-label={label}
          aria-activedescendant={`${id}-o${active}`}
          onKeyDown={onListKey}
          className="hmm-pop absolute left-0 top-[calc(100%+6px)] z-40 max-h-80 w-max min-w-full max-w-[280px] overflow-auto rounded-[14px] border border-hmm-line bg-hmm-surface p-1.5 shadow-[var(--hmm-shadow-lg)] focus:outline-none"
        >
          {heading && <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-hmm-muted">{label}</div>}
          {options.map((o, i) => (
            <div
              key={o.value}
              id={`${id}-o${i}`}
              data-i={i}
              role="option"
              aria-selected={o.value === value}
              onMouseDown={e => e.preventDefault()}
              onClick={() => pick(i)}
              onMouseEnter={() => setActive(i)}
              className={`relative flex min-w-[200px] cursor-pointer items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-[13.5px] text-hmm-ink ${
                i === active ? 'bg-hmm-subtle' : ''
              } ${o.value === value ? 'font-semibold' : ''} ${
                o.separator ? 'mb-1.5 after:absolute after:inset-x-1.5 after:-bottom-1 after:h-px after:bg-hmm-line' : ''
              }`}
            >
              <span className="flex-1">{o.label}</span>
              {o.count != null && <span className="rounded-full bg-hmm-subtle px-[7px] py-px text-[12px] tabular-nums text-hmm-muted">{o.count}</span>}
              <Svg className={`h-4 w-4 flex-none text-hmm-amber-ink ${o.value === value ? '' : 'invisible'}`}>{check}</Svg>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
