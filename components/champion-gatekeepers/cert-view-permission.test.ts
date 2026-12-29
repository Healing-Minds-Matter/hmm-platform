// @vitest-environment jsdom
// HMM-634: with "View certification journeys" off, a Champion's screens say
// they may not view certifications instead of showing every Gatekeeper as
// uncertified, and a Champion who may add certificates still gets the Add
// button. Made-up ids and ZZ names only.
import { createElement as h } from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/champion/gatekeepers',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('server-only', () => ({}))
vi.mock('@/actions/certificates', () => ({
  addCertificateAction: vi.fn(), addCertificateToManyAction: vi.fn(), attachmentLinkAction: vi.fn(), startCertificateAttachmentUploadAction: vi.fn(),
  certificatePdfLinkAction: vi.fn(), editCertificateAction: vi.fn(), removeCertificateAction: vi.fn(), restoreCertificateAction: vi.fn(),
}))
vi.mock('@/actions/self-reported', () => ({}))

import { NO_CERT_VIEW_MESSAGE } from '@/lib/cert-view'
import { GatekeepersList, type ChampionListRow } from './gatekeepers-list'
import { GatekeeperDetail } from './gatekeeper-detail'
import { CertificatesPanel } from '@/components/certifications/certificates-panel'
import type { CertPermissions } from '@/lib/certificates.server'

afterEach(cleanup)

const TODAY = '2026-12-29'
const row = (over: Partial<ChampionListRow> = {}): ChampionListRow => ({
  id: '11111111-1111-4111-8111-111111111111', full_name: 'ZZ Gatekeeper', email: 'zz@example.com', phone: null, gatekeeper_code: 'GK-1',
  preferred_language: 'en', is_active: true, deactivation_reason: null, status: 'none', certs: [], isSelf: false, ...over,
})
const may = { add: true, bulkImport: true, edit: true, deactivate: true }

function list(mayViewCerts: boolean) {
  render(h(GatekeepersList, {
    rows: [row()], shared: null, params: { q: '', status: '', cert: '', cstatus: '', page: 1 },
    page: { page: 1, total: 1, totalPages: 1, showingFrom: 1, showingTo: 1 }, selfListed: false, clubName: 'ZZ Club',
    summaryTypes: [], mayRenew: true, mayViewCerts, may, bulk: null, today: TODAY,
  }))
}

describe('Champion Gatekeepers list', () => {
  it('with permission: the Certifications and Status columns, no message', () => {
    list(true)
    expect(screen.getByRole('columnheader', { name: 'Certifications' })).toBeTruthy()
    expect(screen.getAllByText('No certifications').length).toBeGreaterThan(0)
    expect(screen.queryByText(NO_CERT_VIEW_MESSAGE)).toBeNull()
  })

  it('without permission: the message instead of empty certifications, and no certificate filters', () => {
    list(false)
    expect(screen.getByText(NO_CERT_VIEW_MESSAGE)).toBeTruthy()
    expect(screen.queryByRole('columnheader', { name: 'Certifications' })).toBeNull()
    expect(screen.queryAllByText('No certifications')).toHaveLength(0)
    expect(screen.queryByRole('group', { name: /status/i })).toBeNull()
    // The Gatekeeper is still listed.
    expect(screen.getAllByText('ZZ Gatekeeper').length).toBeGreaterThan(0)
  })
})

describe('Champion Gatekeeper page figures', () => {
  const detail = (mayViewCerts: boolean) => render(h(GatekeeperDetail, {
    gatekeeper: { id: 'g1', full_name: 'ZZ Gatekeeper', email: 'zz@example.com', phone: null, gatekeeper_code: 'GK-1', is_active: true, deactivation_reason: null, preferred_language: 'en' },
    status: 'none', mayViewCerts, certs: [], types: new Map(), today: TODAY, clubName: 'ZZ Club',
    champion: { full_name: 'ZZ Champion', email: 'zzc@example.com' }, actions: null, certificates: null,
  }))

  it('without permission: the message, not “No certifications” and 0', () => {
    detail(false)
    expect(screen.getByText(NO_CERT_VIEW_MESSAGE)).toBeTruthy()
    expect(screen.queryAllByText('No certifications')).toHaveLength(0)
  })

  it('with permission: the status as before', () => {
    detail(true)
    expect(screen.queryByText(NO_CERT_VIEW_MESSAGE)).toBeNull()
    expect(screen.getAllByText('No certifications').length).toBeGreaterThan(0)
  })
})

describe('Certifications section on a profile', () => {
  const perms = (over: Partial<CertPermissions>): CertPermissions => ({
    view: true, award: false, edit: false, remove: false, restore: false, verify: false, reviewRemove: false, self: false, ...over,
  })
  const panel = (p: CertPermissions) => render(h(CertificatesPanel, {
    holderId: 'g1', holderName: 'ZZ Gatekeeper', certs: [], selfReported: [], types: [], journey: [], names: {},
    perms: p, designVersions: {}, today: TODAY, theme: 'hmm',
  }))

  it('may add but not view: the message, the Add button, no journey', () => {
    panel(perms({ view: false, award: true }))
    expect(screen.getByText(NO_CERT_VIEW_MESSAGE)).toBeTruthy()
    expect(screen.getByRole('button', { name: '+ Add certification' })).toBeTruthy()
    expect(screen.queryByText('No certifications')).toBeNull()
    expect(screen.queryByText('Certification journey')).toBeNull()
  })

  it('may view: no message, the list and journey as before', () => {
    panel(perms({ view: true }))
    expect(screen.queryByText(NO_CERT_VIEW_MESSAGE)).toBeNull()
    expect(screen.getByText('No certifications')).toBeTruthy()
    expect(screen.getByText('Certification journey')).toBeTruthy()
  })
})
