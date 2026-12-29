// Final check of the Champion redesign (HMM-548): small things that are easy to
// lose again, checked in the source.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const CHAMPION = join('app', '(dashboard)', 'champion')
const read = (...p: string[]) => readFileSync(join(...p), 'utf8')

describe('Champion final check', () => {
  it('the New / Edit sheets name the browser tab as their full pages do', () => {
    for (const [area, page, title] of [
      ['events', 'new', 'Schedule Event'], ['events', '[id]/edit', 'Edit Event'],
      ['announcements', 'new', 'New Announcement'], ['announcements', '[id]/edit', 'Edit Announcement'],
    ]) {
      const metadata = `export const metadata = { title: '${title} — HMM Champion' }`
      expect(read(CHAMPION, area, page, 'page.tsx')).toContain(metadata)
      expect(read(CHAMPION, area, '@modal', `(.)${page}`, 'page.tsx')).toContain(metadata)
    }
  })

  it('Events: search and filters come before the calendar card, and the short time stays on one line', () => {
    const page = read(CHAMPION, 'events', 'events-page.tsx')
    expect(page.indexOf('<ListToolbar')).toBeLessThan(page.indexOf('aria-label="Event calendar"'))
    expect(page).toMatch(/whitespace-nowrap[^>]*>\{shortTime\(/)
  })

  it('the phone menu is visible as soon as it opens, so its close button can take focus', () => {
    const drawer = read('components', 'mobile-nav-drawer.tsx')
    expect(drawer).toContain("open ? 'visible translate-x-0 transition-transform' : 'invisible -translate-x-full transition-[transform,visibility]'")
  })
})
