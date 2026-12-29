// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MAX_AGE_NOTICE_MS, SESSION_MAX_AGE_MS, maxAgeNoticeAt } from './session-policy'
import { MaxSessionNotice, signOutTimeLabel } from '@/components/max-session-notice'

afterEach(cleanup)
const signedIn = Date.parse('2026-12-29T00:00:00Z')
const end = signedIn + SESSION_MAX_AGE_MS

describe('HMM-573: notice 5 minutes before the 12-hour limit', () => {
  it('is due only in the last 5 minutes', () => {
    expect(maxAgeNoticeAt(end - MAX_AGE_NOTICE_MS - 1, signedIn)).toBeNull()
    expect(maxAgeNoticeAt(end - MAX_AGE_NOTICE_MS, signedIn)).toBe(end)
    expect(maxAgeNoticeAt(end - 1000, signedIn)).toBe(end)
    expect(maxAgeNoticeAt(end, signedIn)).toBeNull()
  })
  it('never for "Keep me signed in" or an unknown sign-in time', () => {
    expect(maxAgeNoticeAt(end - 1000, signedIn, true)).toBeNull()
    expect(maxAgeNoticeAt(end - 1000, null)).toBeNull()
  })
  it('shows the Sri Lanka time and only an OK button', () => {
    // 12:00 UTC = 5:30 pm in Sri Lanka
    expect(signOutTimeLabel(end)).toBe('5:30 pm')
    const onOk = vi.fn()
    render(h(MaxSessionNotice, { endsAt: end, onOk }))
    expect(screen.getByRole('alertdialog').textContent).toContain("For your security, you'll be signed out at 5:30 pm (Sri Lanka time). Save your work.")
    expect(screen.getAllByRole('button').map(b => b.textContent)).toEqual(['OK'])
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'OK' }))
    fireEvent.click(screen.getByRole('button', { name: 'OK' }))
    expect(onOk).toHaveBeenCalledTimes(1)
  })
})
