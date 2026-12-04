// @vitest-environment jsdom
// HMM-456: the event detail pop-up uses the shared pop-up, so Tab stays
// inside and Esc closes it the same way as the X (back to the calendar).
import { createElement as h } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))
vi.mock('@/actions/events', () => ({ cancelEventAction: vi.fn() }))

import { EventDetailPanel } from './event-detail-panel'

beforeAll(() => {
  HTMLElement.prototype.getClientRects = function () {
    return [{}] as unknown as DOMRectList
  }
})
afterEach(() => {
  cleanup()
  push.mockReset()
})

const event = {
  id: 'e1',
  title: 'ZZ Test Event',
  type: 'workshop',
  starts_at: '2026-12-10T04:00:00Z',
  ends_at: '2026-12-10T06:00:00Z',
  venue: 'ZZ Hall',
  description: null,
  max_participants: null,
  club_name: 'ZZ Club',
  facilitator: null,
  virtual_link: null,
}

const key = (k: string, shift = false) => fireEvent.keyDown(document.activeElement ?? document.body, { key: k, shiftKey: shift })

describe('EventDetailPanel pop-up', () => {
  it('is a dialog named by the event title, with focus moved inside', () => {
    render(h(EventDetailPanel, { event, closeHref: '/super-admin/events', editHref: '/super-admin/events/e1/edit' }))
    const dialog = screen.getByRole('dialog', { name: 'ZZ Test Event' })
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(dialog.contains(document.activeElement)).toBe(true)
  })

  it('keeps Tab inside and closes on Esc by going back to the calendar', () => {
    render(h(EventDetailPanel, { event, closeHref: '/super-admin/events?month=2026-12', editHref: '/super-admin/events/e1/edit' }))
    const dialog = screen.getByRole('dialog')
    for (let i = 0; i < 6; i++) {
      key('Tab')
      expect(dialog.contains(document.activeElement)).toBe(true)
    }
    for (let i = 0; i < 6; i++) {
      key('Tab', true)
      expect(dialog.contains(document.activeElement)).toBe(true)
    }
    key('Escape')
    expect(push).toHaveBeenCalledWith('/super-admin/events?month=2026-12', { scroll: false })
  })

  it('returns focus to the event that opened it when it closes', () => {
    const view = render(h('div', null, h('a', { href: '#e1' }, 'ZZ Test Event chip')))
    const opener = screen.getByText('ZZ Test Event chip')
    opener.focus()
    view.rerender(h('div', null, h('a', { href: '#e1' }, 'ZZ Test Event chip'), h(EventDetailPanel, { event, closeHref: '/super-admin/events' })))
    expect(document.activeElement).not.toBe(opener)
    view.rerender(h('div', null, h('a', { href: '#e1' }, 'ZZ Test Event chip')))
    expect(document.activeElement).toBe(opener)
  })
})
