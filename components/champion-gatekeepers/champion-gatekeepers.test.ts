// Champion Gatekeepers list, portal redesign step 4: the list's URL and filter
// chips, the status colours, and the rules agreed for this step (same reads and
// actions as before; the quick view only shows information).
import { readFileSync } from 'node:fs'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import {
  CHAMPION_GATEKEEPER_STATUSES, CHAMPION_STATUS_TONE, championGatekeeperChips, championGatekeeperParams,
  championGatekeepersHref, hasChampionGatekeeperFilters, initials,
} from '@/lib/champion/gatekeepers'
import { withGatekeeperQuickView } from '@/lib/gatekeeper-list'
import { ListDropdown } from '@/components/hmm/list-dropdown'
import { Pill } from './gatekeeper-quick-view'

const read = (p: string) => readFileSync(p, 'utf8')
const PAGE = 'app/(dashboard)/champion/gatekeepers/page.tsx'
const LIST = 'components/champion-gatekeepers/gatekeepers-list.tsx'
const QUICK_VIEW = 'components/champion-gatekeepers/gatekeeper-quick-view.tsx'
const TOOLBAR = 'components/champion-gatekeepers/gatekeeper-toolbar.tsx'
const types = [{ id: 't1', name: 'Mental Health First Aid' }, { id: 't2', name: 'Psychological First Aid' }]

describe('the list URL (same filters as before)', () => {
  const base = championGatekeeperParams({ q: 'nim', status: 'expired', cert: 't1', cstatus: 'valid', page: '3' })

  it('reads q, status, cert, cstatus and page as given', () => {
    expect(base).toEqual({ q: 'nim', status: 'expired', cert: 't1', cstatus: 'valid', page: 3 })
    expect(championGatekeeperParams({ page: 'x' }).page).toBe(1)
    expect(hasChampionGatekeeperFilters(championGatekeeperParams({}))).toBe(false)
    expect(hasChampionGatekeeperFilters(base)).toBe(true)
  })

  it('any change goes back to page 1 and keeps the other filters', () => {
    expect(championGatekeepersHref(base, { status: 'certified' })).toBe('/champion/gatekeepers?q=nim&status=certified&cert=t1&cstatus=valid')
    expect(championGatekeepersHref(base, { q: '' })).toBe('/champion/gatekeepers?status=expired&cert=t1&cstatus=valid')
    expect(championGatekeepersHref(base, { page: 2 })).toBe('/champion/gatekeepers?q=nim&status=expired&cert=t1&cstatus=valid&page=2')
    expect(championGatekeepersHref(championGatekeeperParams({}))).toBe('/champion/gatekeepers')
  })

  it('"No certifications" has no status to filter by', () => {
    expect(championGatekeepersHref(base, { cert: 'none' })).toBe('/champion/gatekeepers?q=nim&status=expired&cert=none')
  })

  it('the quick view only adds gatekeeper=<id>, and a filter change drops it', () => {
    expect(withGatekeeperQuickView('/champion/gatekeepers?status=expired', 'g1')).toBe('/champion/gatekeepers?status=expired&gatekeeper=g1')
    expect(championGatekeepersHref(base, { status: '' })).not.toContain('gatekeeper=')
  })

  it('status tabs: All, then the five statuses of the old dropdown', () => {
    expect(CHAMPION_GATEKEEPER_STATUSES.map(s => s.label)).toEqual(['All', 'Certified', 'Expiring soon', 'Expired', 'No certifications', 'Inactive'])
    expect(CHAMPION_GATEKEEPER_STATUSES.map(s => s.value)).toEqual(['', 'certified', 'expiring_soon', 'expired', 'none', 'inactive'])
  })
})

describe('filter chips', () => {
  it('one removable chip per filter in use, named as in the filters', () => {
    const p = championGatekeeperParams({ q: 'nim', status: 'none', cert: 't2', cstatus: 'expiring_soon' })
    expect(championGatekeeperChips(p, types).map(c => [c.label, c.href])).toEqual([
      ['“nim”', '/champion/gatekeepers?status=none&cert=t2&cstatus=expiring_soon'],
      ['No certifications', '/champion/gatekeepers?q=nim&cert=t2&cstatus=expiring_soon'],
      ['Psychological First Aid', '/champion/gatekeepers?q=nim&status=none&cstatus=expiring_soon'],
      ['Expiring soon', '/champion/gatekeepers?q=nim&status=none&cert=t2'],
    ])
    expect(championGatekeeperChips(championGatekeeperParams({ cert: 'none' }), types)[0].label).toBe('No certifications')
    expect(championGatekeeperChips(championGatekeeperParams({}), types)).toEqual([])
  })
})

describe('looks', () => {
  it('status pills use the design colours ("No certifications" and Inactive grey)', () => {
    expect(CHAMPION_STATUS_TONE).toEqual({ certified: 'ok', expiring_soon: 'warn', expired: 'err', none: 'none', inactive: 'none' })
    expect(renderToStaticMarkup(h(Pill, { tone: 'none', children: 'Inactive' }))).toContain('bg-hmm-none-soft text-hmm-none')
  })

  it('initials', () => {
    expect(initials('Nimal Example')).toBe('NE')
    expect(initials('  ana-maria  silva ')).toBe('AM')
  })

  it('every word comes from lib/champion/text.ts (ready for translation)', () => {
    for (const file of [LIST, QUICK_VIEW, TOOLBAR]) {
      // Text between tags must be a {…} expression, not typed-in English.
      const loose = [...read(file).matchAll(/>\s*([A-Za-z][A-Za-z ,.'’]{2,})\s*</g)].map(m => m[1])
      expect(loose, file).toEqual([])
    }
  })
})

describe('the shared filter dropdown (Super Admin unchanged)', () => {
  const props = { label: 'Certification', icon: null, value: '', options: [{ value: '', label: 'All certifications' }], onChange: () => {} }

  it('shows "Label:" and can be opened by default, as before', () => {
    const html = renderToStaticMarkup(h(ListDropdown, props))
    expect(html).toContain('>Certification:</span>')
    expect(html).not.toContain('disabled')
  })

  it('the Champion design shows only the choice (still read out), and can be turned off', () => {
    const html = renderToStaticMarkup(h(ListDropdown, { ...props, showLabel: false, disabled: true }))
    expect(html).not.toContain('>Certification:</span>')
    expect(html).toContain('aria-label="Certification: All certifications"')
    expect(html).toContain('disabled=""')
  })
})

describe('behaviour kept (redesign changes the look only)', () => {
  it('the page reads with the Champion’s own access, from their own club', () => {
    const src = read(PAGE)
    expect(src).toContain("import { createClient } from '@/lib/supabase/server'")
    expect(src).not.toMatch(/createAdminClient|service_role|SERVICE_ROLE/)
    // The quick view's two extra fields come from the same profiles rows.
    expect(src).toContain("const LIST_COLUMNS = 'id, full_name, email, phone, gatekeeper_code, is_active, preferred_language, deactivation_reason'")
    // A shared quick-view link reads one Gatekeeper, only from the Champion's club.
    expect(src).toContain(".select(LIST_COLUMNS).eq('club_id', clubId).eq('role', 'gatekeeper').eq('id', sharedId).maybeSingle()")
  })

  it('Add Gatekeeper still opens the add form (one person, or its Bulk CSV Upload tab)', () => {
    expect(read(LIST)).toContain('<Link href={`${CHAMPION_GATEKEEPERS_PATH}/new`} className={PRIMARY_BTN}>')
    expect(read('app/(dashboard)/champion/gatekeepers/@modal/(.)new/new-gatekeeper-modal.tsx')).toContain('<CreateGatekeeperForm')
    // Moved to the Champion folder in step 4b; its CSV tab is checked in gatekeeper-forms.test.ts.
    expect(read('app/(dashboard)/champion/gatekeepers/create-gatekeeper-form.tsx')).toContain('<GatekeeperCsvUpload clubName={clubName} onClose={close} />')
  })

  it('Edit for active Gatekeepers and Reactivate for inactive ones, as before', () => {
    const src = read(LIST)
    expect(src).toMatch(/\{g\.is_active && may\.edit && \(\s*<Link href=\{`\$\{href\}\/edit`\}[\s\S]*?\{!g\.is_active && may\.deactivate && \(\s*<Link href=\{`\$\{href\}\/reactivate`\}/)
  })

  it('the quick view adds no way to edit, deactivate or reactivate', () => {
    const src = read(QUICK_VIEW).replace(/\/\/.*$/gm, '')
    expect(src).not.toMatch(/\/edit|\/reactivate|deactivateGatekeeperAction|DeactivationControls|GatekeeperDeactivateConfirm|GatekeeperStatusControls/)
    expect(src).not.toMatch(/use server|actions\//)
    // Its one link is the full page.
    expect(src.match(/<Link\b/g)).toHaveLength(2)   // the name/eye link, and Open full page
  })
})

// Agreed for step 4 (design): the Champion is not a Gatekeeper, so their own
// row is no longer listed (it was pinned first, "sheet row 19"). This is one
// commit, so it can be reverted on its own if that row is wanted back.
describe('the Champion’s own row', () => {
  it('is not listed, and nothing is pinned to page 1', () => {
    const src = read(PAGE)
    expect(src).toContain('const selfListed = false')
    expect(src).toContain('pageRows = gatekeepers.map(g => ({ ...g, isSelf: false }))')
    expect(src).toContain('pageRows = pageWindow.rangeFrom === null ? [] : gatekeepersOnly.slice(')
    expect(src).not.toMatch(/pinned:/)
  })

  it('a list filtered by certification says the dashboard figure also counts them, when they match', () => {
    expect(read(PAGE)).toContain('ownNote = !!(cert || cstatus) && filtered.some(g => g.isSelf)')
    const list = read(LIST)
    expect(list).toContain('{ownNote && (')
    expect(list).toContain('<Link href="/champion/profile"')
  })
})
