// Champion dashboard, portal redesign step 3: the figures worked out on the
// page, what each card shows and links to, and the rules agreed for it.
import { readFileSync } from 'node:fs'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { certificationHealth, dayTile, percentOf } from '@/lib/champion/dashboard'
import type { CertificationFigures } from '@/components/certifications/certification-figures-card'
import type { EventSummary } from '@/actions/champion-dashboard'
import { KpiCards } from './kpi-cards'
import { CertificationsCard, gatekeepersFilterHref } from './certifications-card'
import { GatekeepersOverview } from './gatekeepers-overview'
import { MonthlyTrendWidget } from './monthly-trend-widget'
import { OnboardingStatusWidget } from './onboarding-status-widget'
import { ClubEventsSummary } from './club-events-summary'
import { Count } from './dashboard-ui'

const read = (p: string) => readFileSync(p, 'utf8')
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, '’').replace(/\s+/g, ' ').trim()
const months = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((month, i) => ({ month, count: [1, 0, 2, 3, 1, 4][i] }))

describe('figures', () => {
  it('percentages are whole numbers, and 0 when there is nothing to count', () => {
    expect(percentOf(11, 12)).toBe(92)
    expect(percentOf(0, 0)).toBe(0)
  })

  it('Certification health puts everyone in exactly one group', () => {
    // 12 people: 8 certified (2 of them only expiring soon), 2 with none, so 2 expired.
    const health = certificationHealth({ total: 12, certified: 8, expiringSoon: 2, withoutCertifications: 2 })
    expect(health).toEqual({ certifiedPct: 67, valid: 6, expiringSoon: 2, expired: 2, none: 2, total: 12 })
    expect(health.valid + health.expiringSoon + health.expired + health.none).toBe(health.total)
  })

  it('Certification health shows no percentage when nobody is counted', () => {
    expect(certificationHealth({ total: 0, certified: 0, expiringSoon: 0, withoutCertifications: 0 }).certifiedPct).toBeNull()
  })

  it('date tiles show two-digit days', () => {
    expect(dayTile(5)).toBe('05')
    expect(dayTile(23)).toBe('23')
  })
})

describe('figure cards', () => {
  const health = certificationHealth({ total: 12, certified: 8, expiringSoon: 2, withoutCertifications: 2 })
  const html = renderToStaticMarkup(h(KpiCards, { active: 11, inactive: 1, newThisMonth: 4, months, health }))

  it('shows the real counts, "of" the club total, and the gauge in words', () => {
    expect(text(html)).toContain('Active Gatekeepers 11 of 12')
    expect(html).toContain('aria-label="92% of Gatekeepers active"')
    expect(text(html)).toContain('Inactive Gatekeepers 1 Deactivated in your club')
    expect(text(html)).toContain('New This Month 4')
  })

  it('Certification health says it includes Champions', () => {
    expect(text(html)).toContain('Certification health 67% certified 2 expiring soon 2 expired 2 with none Includes Champions')
  })

  it('the mini bar chart has one bar per month, this month highlighted', () => {
    const bars = [...html.matchAll(/<i class="hmm-grow[^"]*(bg-hmm-amber|bg-hmm-chart-bar)"/g)].map(m => m[1])
    expect(bars).toEqual(['bg-hmm-chart-bar', 'bg-hmm-chart-bar', 'bg-hmm-chart-bar', 'bg-hmm-chart-bar', 'bg-hmm-chart-bar', 'bg-hmm-amber'])
  })
})

describe('Certifications table', () => {
  const figures: CertificationFigures = {
    people: Array.from({ length: 12 }, (_, i) => `p${i}`),
    perType: [{ typeId: 't1', valid: 3, expiringSoon: 0, expired: 1, holders: 4 }],
    withoutCertifications: 2,
    certified: 8,
    expiringSoon: 2,
    newThisMonth: 1,
    typeName: new Map([['t1', { id: 't1', name: 'ZZ First Aid', code: 'ZZFA', status: 'active' }]]),
    byHolder: new Map(),
  }
  const html = renderToStaticMarkup(h(CertificationsCard, { figures, validity: new Map([['t1', '3 years']]) }))

  it('shows the people line, with "No certifications" opening the filtered list', () => {
    expect(text(html)).toContain('People with a current certification: 8 of 12 (+1 this month) · No certifications: 2 of 12')
    expect(html).toContain(`href="${gatekeepersFilterHref(null).replace(/&/g, '&amp;')}"`)
  })

  it('shows each type’s code and how long it lasts', () => {
    expect(text(html)).toContain('ZZ First Aid ZZFA · 3 years')
  })

  it('counts open the Gatekeepers list with the same filter, and say what they count', () => {
    expect(gatekeepersFilterHref('t1', 'valid')).toBe('/champion/gatekeepers?cert=t1&cstatus=valid')
    expect(gatekeepersFilterHref('t1')).toBe('/champion/gatekeepers?cert=t1')
    expect(html).toContain('aria-label="3 ZZ First Aid, Valid"')
    expect(html).toContain('aria-label="1 ZZ First Aid, Expired"')
    expect(html).toContain('aria-label="4 ZZ First Aid, Holders"')
  })

  it('a 0 shows as "—" but is read out as 0', () => {
    expect(html).toContain('<span aria-hidden="true">—</span><span class="sr-only">0</span>')
    expect(renderToStaticMarkup(h(Count, { n: 0 }))).toBe('<span><span aria-hidden="true">—</span><span class="sr-only">0</span></span>')
    expect(renderToStaticMarkup(h(Count, { n: 3 }))).toBe('<span>3</span>')
  })

  it('says so when nobody holds a certification', () => {
    const none = renderToStaticMarkup(h(CertificationsCard, { figures: { ...figures, perType: [] }, validity: new Map() }))
    expect(text(none)).toContain('No one in your club holds a certification yet.')
    expect(none).not.toContain('<table')
  })
})

describe('validity read (agreed condition)', () => {
  const src = read('lib/champion/dashboard.server.ts')
  it('uses the signed-in Champion’s own client, never the service key', () => {
    expect(src).toContain("import { createClient } from '@/lib/supabase/server'")
    expect(src).not.toMatch(/supabase\/admin|createAdminClient|SERVICE_ROLE/)
  })
})

describe('the other cards', () => {
  it('overview: donut and key with the real counts', () => {
    const html = renderToStaticMarkup(h(GatekeepersOverview, { active: 11, inactive: 1 }))
    expect(html).toContain('aria-label="Active 11, Inactive 1"')
    expect(text(html)).toContain('Active 11 92% Inactive 1 8%')
  })

  it('trend: the months and counts in words', () => {
    const html = renderToStaticMarkup(h(MonthlyTrendWidget, { data: months }))
    expect(html).toContain('aria-label="Jul 1, Aug 0, Sep 2, Oct 3, Nov 1, Dec 4"')
  })

  it('onboarding: each row opens the Gatekeeper; at most 5, then "+N more"', () => {
    const people = Array.from({ length: 7 }, (_, i) => ({ id: `g${i}`, full_name: `ZZ Person ${i}`, email: `zz${i}@example.com`, created_at: '2026-12-01' }))
    const html = renderToStaticMarkup(h(OnboardingStatusWidget, { data: people }))
    expect(html).toContain('href="/champion/gatekeepers/g0"')
    expect(html).not.toContain('href="/champion/gatekeepers/g5"')
    expect(text(html)).toContain('+2 more')
    expect(text(renderToStaticMarkup(h(OnboardingStatusWidget, { data: [] })))).toContain('Every active Gatekeeper in your club has logged in at least once.')
  })

  it('events: each row opens the event, with time range, venue, capacity and type', () => {
    const event: EventSummary = {
      id: 'e1', title: 'ZZ Workshop', type: 'workshop', type_description: null,
      starts_at: '2026-12-21T03:30:00Z', ends_at: '2026-12-21T05:30:00Z', venue: 'ZZ Hall', description: 'ZZ notes', max_participants: 20,
    }
    const html = renderToStaticMarkup(h(ClubEventsSummary, { upcoming: [event], completed: [] }))
    expect(html).toContain('href="/champion/events?event=e1"')
    expect(text(html)).toContain('Upcoming in Next 14 Days (1)')
    // 03:30 UTC is 9:00 AM in Sri Lanka.
    expect(text(html)).toContain('9:00 AM – 11:00 AM · ZZ Hall · Capacity: 20')
    expect(text(html)).toContain('Dec 21') // shown in capitals by CSS
    expect(text(html)).toContain('Clinical &amp; Skills Workshop')
    expect(text(html)).toContain('No sessions completed in the last 30 days.')
    expect(html).toContain('href="/champion/events"')
  })
})

describe('the page', () => {
  const page = read('app/(dashboard)/champion/page.tsx')
  it('is a redesigned page and keeps its data from the same places', () => {
    expect(page).toContain('data-hmm-page')
    expect(page).toContain('getChampionDashboardData()')
    expect(page).toContain("loadCertificationFigures({ kind: 'club', clubId: data.clubId })")
  })
  it('keeps the old wide edges off phones', () => {
    expect(page).toContain('max-[641px]:px-4')
  })
})
