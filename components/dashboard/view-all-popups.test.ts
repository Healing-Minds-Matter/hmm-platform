// @vitest-environment jsdom
// HMM-456: the three dashboard "All Clubs" pop-ups use the shared pop-up, so
// Tab stays inside, Esc closes, and focus goes back to the "View all" button.
import { createElement as h } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('@/actions/dashboard', () => ({ getOnboardingProgress: vi.fn() }))

import { BarChartWidget } from './bar-chart-widget'
import { StackedBarWidget } from './stacked-bar-widget'
import { OnboardingWidget } from './onboarding-widget'

// jsdom has no layout, so every element reports zero boxes; treat them all as on screen.
beforeAll(() => {
  HTMLElement.prototype.getClientRects = function () {
    return [{}] as unknown as DOMRectList
  }
})
afterEach(() => cleanup())

const clubs = Array.from({ length: 12 }, (_, i) => ({ club_id: `c${i}`, club_name: `ZZ Club ${i}`, count: i + 1 }))
const stacked = clubs.map(c => ({ club_id: c.club_id, club_name: c.club_name, active: c.count, inactive: 1 }))

const key = (k: string, shift = false) => fireEvent.keyDown(document.activeElement ?? document.body, { key: k, shiftKey: shift })

const cases = [
  { name: 'Active Gatekeepers by Club', el: () => h(BarChartWidget, { data: clubs }), button: /View all 12 clubs/, title: 'Active Gatekeepers by Club — All Clubs' },
  { name: 'Gatekeeper Activity by Club', el: () => h(StackedBarWidget, { data: stacked }), button: /View All \(12 clubs\)/, title: 'Gatekeeper Activity by Club — All Clubs' },
  { name: 'Club Onboarding Progress', el: () => h(OnboardingWidget, { initialData: clubs, initialMomChangePct: null }), button: /View all 12 clubs/, title: 'Club Onboarding Progress — All Clubs' },
]

describe.each(cases)('$name "All Clubs" pop-up', ({ el, button, title }) => {
  it('is a named dialog, keeps Tab inside, closes on Esc and returns focus to "View all"', () => {
    render(el())
    const opener = screen.getByRole('button', { name: button })
    opener.focus()
    fireEvent.click(opener)

    const dialog = screen.getByRole('dialog', { name: title })
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(dialog.contains(document.activeElement)).toBe(true)

    // Tab and Shift+Tab never leave the pop-up.
    for (let i = 0; i < 8; i++) {
      key('Tab')
      expect(dialog.contains(document.activeElement)).toBe(true)
    }
    for (let i = 0; i < 8; i++) {
      key('Tab', true)
      expect(dialog.contains(document.activeElement)).toBe(true)
    }

    key('Escape')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(opener)
  })

  it('still closes from the X button', () => {
    render(el())
    fireEvent.click(screen.getByRole('button', { name: button }))
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
