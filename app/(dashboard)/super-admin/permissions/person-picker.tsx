'use client'

// Choose one Champion or Gatekeeper by typing part of their name (HMM-479).
// A button opens a search box over the people already loaded; nothing is
// fetched. Keyboard: Arrow keys/Home/End move, Enter picks, Esc closes the
// list (not the sheet), Tab leaves. The chosen id is sent under `name` by a
// hidden <select>, so required checks and field errors work as before.

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { useFormErrorsContext } from '@/hooks/use-form-errors'
import { CONTROL, HI, Icon, LABEL } from '@/components/hmm/ui'
import { groupPeople, searchPeople, searchStatus, type PersonOption } from '@/lib/permission-form-view'
import { Avatar, P } from './perm-ui'
import { FOCUS_RING } from './permissions-view'

const chevron = <path d="m6 9 6 6 6-6" />

export function PersonPicker({ name, label, placeholder, people, value, onChange }: {
  /** The form field the person's id is sent as. */
  name: string
  label: string
  placeholder: string
  people: PersonOption[]
  value: string
  onChange: (id: string) => void
}) {
  const id = useId()
  const fe = useFormErrorsContext()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const pop = useRef<HTMLDivElement>(null)

  const chosen = people.find(p => p.id === value) ?? null
  const groups = groupPeople(searchPeople(people, query))
  const shown = groups.flatMap(g => g.people)
  const error = fe?.errors[name]

  useEffect(() => {
    if (!open) return
    // The list can open below the visible part of the sheet.
    pop.current?.scrollIntoView({ block: 'nearest' })
    const onDoc = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  useEffect(() => {
    if (open) pop.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [open, active])

  function show() {
    setQuery('')
    setActive(Math.max(0, groupPeople(people).flatMap(g => g.people).findIndex(p => p.id === value)))
    setOpen(true)
  }
  function close() {
    setOpen(false)
    button.current?.focus()
  }
  function pick(person: PersonOption | undefined) {
    if (!person) return
    onChange(person.id)
    fe?.clear(name)
    close()
  }

  function onSearchKey(e: KeyboardEvent) {
    const last = Math.max(0, shown.length - 1)
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(i => Math.min(last, i + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(i => Math.max(0, i - 1)) }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0) }
    else if (e.key === 'End') { e.preventDefault(); setActive(last) }
    else if (e.key === 'Enter') { e.preventDefault(); pick(shown[active]) } // never submits the form
    else if (e.key === 'Escape') {
      // Only the list closes. The sheet also listens for Escape on the document.
      e.preventDefault()
      e.stopPropagation()
      e.nativeEvent.stopImmediatePropagation()
      close()
    }
    else if (e.key === 'Tab') setOpen(false)
  }

  return (
    <div className="flex flex-col gap-1.5">
      <span id={`${id}-label`} className={LABEL}>{label} <span className="text-hmm-err">*</span></span>
      <div ref={root} className="relative">
        <select
          name={name}
          required
          value={value}
          onChange={e => onChange(e.target.value)}
          onFocus={() => button.current?.focus()}
          aria-label={label}
          aria-hidden="true"
          tabIndex={-1}
          className="pointer-events-none absolute bottom-0 left-0 h-px w-px opacity-0"
        >
          <option value="" />
          {people.map(p => <option key={p.id} value={p.id}>{p.full_name}</option>)}
        </select>
        <button
          ref={button}
          type="button"
          id={`${id}-button`}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-labelledby={`${id}-label ${id}-button`}
          aria-describedby={error ? fe?.errorId(name) : undefined}
          onClick={() => (open ? close() : show())}
          onKeyDown={e => { if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); show() } }}
          className={`flex h-10 w-full items-center gap-2.5 rounded-xl border px-3 text-left text-[13.5px] ${FOCUS_RING} ${
            error ? 'border-hmm-err bg-hmm-err-soft' : 'border-hmm-line-strong bg-hmm-surface'
          }`}
        >
          {chosen ? <Avatar name={chosen.full_name} small /> : <Icon className="h-4 w-4 flex-none text-hmm-muted">{HI.search}</Icon>}
          <span className={`min-w-0 flex-1 truncate ${chosen ? 'text-hmm-ink' : 'text-hmm-muted'}`}>{chosen?.full_name ?? placeholder}</span>
          <Icon className={`h-4 w-4 flex-none text-hmm-muted transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}>{chevron}</Icon>
        </button>
        {open && (
          <div ref={pop} className="absolute inset-x-0 top-[calc(100%+6px)] z-40 flex flex-col gap-1.5 rounded-[14px] border border-hmm-line bg-hmm-surface p-2 shadow-[var(--hmm-shadow-lg)]">
            <div className="relative">
              <Icon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-hmm-muted">{HI.search}</Icon>
              <input
                type="text"
                role="combobox"
                aria-label={`Search ${label.toLowerCase()} by name`}
                aria-expanded="true"
                aria-autocomplete="list"
                aria-controls={`${id}-list`}
                aria-activedescendant={shown[active] ? `${id}-o${active}` : undefined}
                value={query}
                onChange={e => { setQuery(e.target.value); setActive(0) }}
                onKeyDown={onSearchKey}
                placeholder="Search by name…"
                autoComplete="off"
                autoFocus
                className={`${CONTROL} h-9 pl-9 pr-3 focus:outline-solid`}
              />
            </div>
            <p role="status" className={`m-0 px-1 text-[12px] text-hmm-muted ${query.trim() ? '' : 'sr-only'}`}>{searchStatus(query, shown.length)}</p>
            <div id={`${id}-list`} role="listbox" aria-label={label} className="max-h-56 overflow-y-auto">
              {groups.map(g => (
                <div key={g.role} role="group" aria-label={g.title}>
                  <div aria-hidden="true" className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-hmm-muted">{g.title}</div>
                  {g.people.map(p => {
                    const i = shown.indexOf(p)
                    return (
                      <div
                        key={p.id}
                        id={`${id}-o${i}`}
                        data-i={i}
                        role="option"
                        aria-selected={p.id === value}
                        onMouseDown={e => e.preventDefault()}
                        onClick={() => pick(p)}
                        onMouseEnter={() => setActive(i)}
                        className={`flex cursor-pointer items-center gap-2.5 rounded-[9px] px-2.5 py-1.5 text-[13.5px] text-hmm-ink ${i === active ? 'bg-hmm-subtle' : ''} ${p.id === value ? 'font-semibold' : ''}`}
                      >
                        <Avatar name={p.full_name} small />
                        <span className="min-w-0 flex-1 truncate">{p.full_name}</span>
                        <Icon className={`h-4 w-4 flex-none text-hmm-amber-ink ${p.id === value ? '' : 'invisible'}`}>{P.check}</Icon>
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
