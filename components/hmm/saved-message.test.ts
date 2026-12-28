// @vitest-environment jsdom
// The shared "saved" message (HMM-496): timing, focus and screen-reader behaviour.
import { createElement as h, useState } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { SAVED_MESSAGE_MS, SavedMessageProvider, useSavedMessage } from './saved-message'
import { SideSheet } from './side-sheet'

beforeAll(() => {
  HTMLElement.prototype.getClientRects = () => [{}] as unknown as DOMRectList
})
beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { cleanup(); vi.useRealTimers() })

function Save({ text = 'Exception granted', onSave }: { text?: string; onSave?: () => void }) {
  const showSaved = useSavedMessage()
  return h('button', { type: 'button', onClick: () => { showSaved(text); onSave?.() } }, `Save ${text}`)
}
const provider = (...children: React.ReactNode[]) => h(SavedMessageProvider, { children: h('div', null, ...children) })
const box = () => screen.getByRole('status')
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })

describe('saved message', () => {
  it('has an empty polite live region ready before anything is saved', () => {
    render(provider(h(Save)))
    expect(box().getAttribute('aria-live')).toBe('polite')
    expect(box().textContent).toBe('')
    expect(box().parentElement).toBe(document.body)
  })

  it('shows for about 2.6 seconds, then goes', () => {
    render(provider(h(Save)))
    fireEvent.click(screen.getByRole('button'))
    expect(box().textContent).toBe('Exception granted')
    wait(SAVED_MESSAGE_MS - 1)
    expect(box().textContent).toBe('Exception granted')
    wait(300)
    expect(box().textContent).toBe('')
  })

  it('never takes focus or blocks clicks, and has nothing to tab to', () => {
    render(provider(h(Save)))
    const button = screen.getByRole('button')
    button.focus()
    fireEvent.click(button)
    expect(document.activeElement).toBe(button)
    expect(box().className).toContain('pointer-events-none')
    expect(box().querySelector('a, button, input, [tabindex]')).toBeNull()
  })

  it('a newer message replaces the old one and gets its full time', () => {
    render(provider(h(Save), h(Save, { text: 'Exception revoked' })))
    fireEvent.click(screen.getByRole('button', { name: 'Save Exception granted' }))
    wait(2000)
    fireEvent.click(screen.getByRole('button', { name: 'Save Exception revoked' }))
    wait(2000)
    expect(box().textContent).toBe('Exception revoked')
    wait(1000)
    expect(box().textContent).toBe('')
  })

  it('the same words twice are added again, so they are read out twice', () => {
    render(provider(h(Save)))
    fireEvent.click(screen.getByRole('button'))
    const first = box().firstElementChild
    fireEvent.click(screen.getByRole('button'))
    expect(box().textContent).toBe('Exception granted')
    expect(box().firstElementChild).not.toBe(first)
  })

  it('survives the sheet that saved closing, and sits above it', () => {
    function Page() {
      const [open, setOpen] = useState(true)
      return open ? h(SideSheet, { title: 'Add', onClose: () => setOpen(false), children: h(Save, { onSave: () => setOpen(false) }) }) : null
    }
    render(provider(h(Page)))
    fireEvent.click(screen.getByRole('button', { name: /^Save/ }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(box().textContent).toBe('Exception granted')
    expect(box().className).toContain('z-[90]') // sheets and dialogs are z-50
  })

  it('respects reduced motion and the phone safe area', () => {
    render(provider(h(Save)))
    fireEvent.click(screen.getByRole('button'))
    expect(box().firstElementChild?.className).toContain('motion-reduce:animate-none')
    expect(box().firstElementChild?.className).toContain('motion-reduce:transition-none')
    expect(box().className).toContain('env(safe-area-inset-bottom,0px)')
  })

  it('renders on the server, and does nothing without a provider', () => {
    expect(renderToString(provider('Page'))).toContain('Page')
    render(h(Save))
    fireEvent.click(screen.getByRole('button'))
    expect(screen.queryByRole('status')).toBeNull()
  })
})
