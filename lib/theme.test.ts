import { describe, expect, it } from 'vitest'
import { sidebarCollapsedFromCookie, themeFromCookie } from '@/lib/theme'

// Portal redesign: dark unless this browser chose light.
describe('themeFromCookie', () => {
  it('is dark when there is no cookie', () => {
    expect(themeFromCookie(undefined)).toBe('dark')
  })

  it('is light only when the cookie says light', () => {
    expect(themeFromCookie('light')).toBe('light')
    expect(themeFromCookie('dark')).toBe('dark')
    expect(themeFromCookie('anything-else')).toBe('dark')
  })
})

describe('sidebarCollapsedFromCookie', () => {
  it('is open (full width) unless this browser collapsed it', () => {
    expect(sidebarCollapsedFromCookie(undefined)).toBe(false)
    expect(sidebarCollapsedFromCookie('full')).toBe(false)
    expect(sidebarCollapsedFromCookie('mini')).toBe(true)
  })
})
