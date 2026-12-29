// Champion Gatekeeper forms, portal redesign step 4b: Add (one person or a CSV
// file), Edit, Reactivate, Deactivate, "Add certification to several" and the
// Gatekeeper page. The rules agreed for this step: the look changes, not what
// the forms send, their checks, their server actions or who can open them,
// and no new ways to add, import, edit, deactivate or reactivate.
import { readFileSync } from 'node:fs'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), back: vi.fn(), refresh: vi.fn() }) }))
vi.mock('@/actions/gatekeepers', () => ({
  createGatekeeperAction: vi.fn(), createGatekeepersBulkAction: vi.fn(),
  updateGatekeeperAction: vi.fn(), deactivateGatekeeperAction: vi.fn(), reactivateGatekeeperAction: vi.fn(),
}))
vi.mock('@/actions/certificates', () => ({ addCertificateToManyAction: vi.fn() }))

const { CreateGatekeeperForm } = await import('@/app/(dashboard)/champion/gatekeepers/create-gatekeeper-form')
const { GatekeeperEditForm } = await import('@/app/(dashboard)/champion/gatekeepers/[id]/edit/gatekeeper-edit-form')
const { ReactivateGatekeeperForm } = await import('@/app/(dashboard)/champion/gatekeepers/[id]/reactivate/reactivate-gatekeeper-form')
const { GatekeeperCsvUpload } = await import('./gatekeeper-csv-upload')

const read = (p: string) => readFileSync(p, 'utf8')
const G = 'app/(dashboard)/champion/gatekeepers'
const ADD = `${G}/create-gatekeeper-form.tsx`
const EDIT = `${G}/[id]/edit/gatekeeper-edit-form.tsx`
const REACTIVATE = `${G}/[id]/reactivate/reactivate-gatekeeper-form.tsx`
const DETAIL_PAGE = `${G}/[id]/page.tsx`
const CSV = 'components/champion-gatekeepers/gatekeeper-csv-upload.tsx'
const SEVERAL = 'components/champion-gatekeepers/add-to-several.tsx'
const DETAIL = 'components/champion-gatekeepers/gatekeeper-detail.tsx'
const PANEL = 'components/champion-gatekeepers/panel-ui.tsx'

const TYPES = [{ id: 't1', name: 'Mental Health First Aid', code: 'MHFA', offered_from: '2020-01-01', offered_until: null, validity_value: 3, validity_unit: 'years' }]
// The opening tag of the field with this name and value (React may order the attributes any way).
const field = (html: string, name: string, value?: string) =>
  [...html.matchAll(/<(?:input|select|textarea|button)\b[^>]*>/g)].map(m => m[0])
    .find(t => t.includes(`name="${name}"`) && (value === undefined || t.includes(`value="${value}"`))) ?? ''
const names = (html: string) => [...html.matchAll(/<(?:input|select|textarea)\b[^>]*\bname="([^"]+)"/g)].map(m => m[1])

describe('the forms send the same fields as before', () => {
  it('Add one Gatekeeper: name, email, phone, language and the welcome email (no club: the server uses the Champion’s own)', () => {
    const html = renderToStaticMarkup(h(CreateGatekeeperForm, { clubName: 'ZZ Club', redirectPath: '/champion/gatekeepers', certTypes: TYPES as never, canAdd: true, canImport: true }))
    expect([...new Set(names(html))]).toEqual(['full_name', 'email', 'phone', 'preferred_language', 'send_welcome_email'])
    expect(field(html, 'preferred_language', 'en')).toContain('checked=""')
    // Phase 1 offers only English (HMM-507).
    expect(html).not.toMatch(/Sinhala|Tamil/)
    for (const n of ['full_name', 'email', 'phone']) expect(field(html, n), n).toContain('required=""')
    expect(field(html, 'send_welcome_email')).toContain('checked=""')
    // Certification rows (added with "+ Add certification") still send cert_type_id and cert_achieved_on.
    const src = read(ADD)
    expect(src).toContain('name="cert_type_id"')
    expect(src).toContain('name="cert_achieved_on"')
    expect(src).not.toMatch(/<(input|select)\b[^>]*name="club_id"/)   // only its error message: <FieldError name="club_id" />
  })

  it('the design’s sample hints (agreed); the checks are the server’s, unchanged', () => {
    const html = renderToStaticMarkup(h(CreateGatekeeperForm, { clubName: 'ZZ Club', redirectPath: '/x', certTypes: null, canAdd: true, canImport: true }))
    expect(html).toContain('placeholder="e.g. Nimal Example"')
    expect(html).toContain('placeholder="name@example.com"')
    expect(html).toContain('placeholder="077 123 4567"')
    expect(html).toContain('You don&#x27;t have permission to add certifications.')
  })

  it('Edit: the same hidden fields, the email shown but not changeable, and Account status outside the form', () => {
    const html = renderToStaticMarkup(h(GatekeeperEditForm, {
      gatekeeper: { id: 'g1', full_name: 'Ishara Demo', email: 'i@example.com', phone: '0771234567', preferred_language: 'ta', club_id: 'c1', version: 4, gatekeeper_code: 'GK-9001', is_active: true },
      status: 'certified',
      clubName: 'ZZ Club',
      canDeactivate: true,
    }))
    expect([...new Set(names(html))]).toEqual(['gatekeeper_id', 'version', 'club_id', 'full_name', 'email', 'phone', 'preferred_language'])
    expect(field(html, 'email')).toContain('readOnly=""')
    expect(field(html, 'email')).toContain('value="i@example.com"')
    // A saved language that isn't offered any more stays shown and chosen (HMM-507).
    expect(field(html, 'preferred_language', 'ta')).toContain('checked=""')
    expect(html).not.toContain('Sinhala')
    expect(html).toContain('Only a Super Admin can change a Gatekeeper’s email.')
    // Header as in the design: the person, their ID and status.
    expect(html).toMatch(/<h[12][^>]*>Ishara Demo</)
    expect(html).toContain('Edit Gatekeeper · GK-9001')
    // Deactivate is its own form, never part of saving.
    expect(html.indexOf('</form>')).toBeLessThan(html.indexOf('Account status'))
    expect(html).toContain('>Deactivate</button>')
  })

  it('Reactivate: the Gatekeeper and a club, as before', () => {
    const html = renderToStaticMarkup(h(ReactivateGatekeeperForm, {
      gatekeeper: { id: 'g1', full_name: 'Ishara Demo', email: 'i@example.com', gatekeeper_code: 'GK-9001', club_id: 'c1' },
      currentClub: { id: 'c1', name: 'ZZ Club', is_active: true }, activeClubs: [{ id: 'c1', name: 'ZZ Club' }],
    }))
    expect(names(html)).toEqual(['gatekeeper_id', 'club_id'])
    // Closing it never leaves the Champion portal.
    expect(read(REACTIVATE)).toContain('router.push(`/champion/gatekeepers/${gatekeeper.id}`)')
    expect(read(REACTIVATE)).not.toContain('push(`/super-admin')
    expect(html).toContain('Ishara Demo · GK-9001')
    expect(html).toContain('Confirm or change the club before restoring access.')
  })

  it('Add certification to several: the button, empty search and results read as in the design', () => {
    const src = read(SEVERAL)
    expect(src).toContain(': T.addToNobody')
    expect(src).toContain('{people.length ? T.nobodyFound : T.nobody}')
    expect(src).toContain('labelA={T.added} labelB={T.notAdded}')
    // The two links are at least 24px high to press.
    expect(src.match(/`\$\{LINK_BTN\} min-h-6`/g)).toHaveLength(2)
  })

  it('Add certification to several: type, date, format and the people ticked', () => {
    const src = read(SEVERAL)
    for (const name of ['type_id', 'achieved_on', 'format', 'holder_ids']) expect(src).toContain(`name="${name}"`)
    expect(src).toContain("import { useBulkAward, type BulkPerson } from '@/components/certifications/bulk-award-button'")
  })
})

describe('the same server actions', () => {
  it('each form calls the action it called before', () => {
    expect(read(ADD)).toContain("import { createGatekeeperAction } from '@/actions/gatekeepers'")
    expect(read(CSV)).toContain("import { createGatekeepersBulkAction } from '@/actions/gatekeepers'")
    expect(read(CSV)).toContain("import { plural, rows, useBulkCsvUpload } from '@/components/bulk-csv-upload'")
    expect(read(EDIT)).toContain("import { updateGatekeeperAction } from '@/actions/gatekeepers'")
    expect(read(REACTIVATE)).toContain("import { reactivateGatekeeperAction, type GatekeeperActionState } from '@/actions/gatekeepers'")
    expect(read(`${G}/[id]/gatekeeper-status-controls.tsx`)).toContain('deactivateAction={deactivateGatekeeperAction}')
  })
})

describe('CSV upload: restyled only', () => {
  it('the same 50-row limit, columns, template and first step', () => {
    const html = renderToStaticMarkup(h(GatekeeperCsvUpload, { clubName: 'ZZ Club', onClose: () => {} }))
    expect(html).toContain('Up to 50 rows per upload')
    expect(html).toContain('The first row must name these columns, in any order:')
    expect(html).toContain('All rows are added to ')
    expect(html).toContain('Download template')
    expect(field(html, 'intent', 'check')).toContain('disabled=""')
    const src = read(CSV)
    expect(src).toContain('GATEKEEPER_CSV_COLUMNS.champion')
    expect(src).toContain("gatekeeperCsvHeaderError(header, 'champion')")
    expect(src).toContain("{ fileName: 'gatekeepers-template.csv', rows: [COLUMNS, COLUMNS.map(c => EXAMPLE[c])] }")
    expect(src).toContain('batchSize: BULK_BATCH_SIZE.gatekeepers')
    expect(src).toContain('onClick={downloadFailed}')
  })

  it('Add Gatekeeper still has its Bulk CSV Upload tab', () => {
    const html = renderToStaticMarkup(h(CreateGatekeeperForm, { clubName: 'ZZ Club', redirectPath: '/x', certTypes: [], canAdd: true, canImport: true }))
    expect(html).toMatch(/role="tab"[^>]*>.*Bulk CSV Upload/)
    expect(html).toContain('Fill in a form')
    expect(html).toContain('Up to 50 at once')
    expect(read(ADD)).toContain('<GatekeeperCsvUpload clubName={clubName} onClose={close} />')
  })
})

describe('the "registered" message', () => {
  it('shows only when the welcome email was sent; "send later" and warnings stay open as before', () => {
    const src = read(ADD)
    expect(src).toMatch(/if \(singleState\?\.success && !singleState\.inviteDeferred && !singleState\.warning\) \{\s*showSaved\(T\.registered\)\s*close\(\)/)
    expect(src.match(/showSaved\(/g)).toHaveLength(1)
    expect(read(`${G}/layout.tsx`)).toContain('<SavedMessageProvider>')
  })
})

describe('the "saved" messages', () => {
  it('Edit, Reactivate and Deactivate say so once the server has confirmed', () => {
    expect(read(EDIT)).toMatch(/if \(state\?\.success\) \{\s*showSaved\(T\.saved\)\s*close\(\)/)
    expect(read(REACTIVATE)).toMatch(/if \(result\?\.success\) \{\s*showSaved\(T\.reactivated\)\s*close\(\)/)
    expect(read('components/deactivation-controls.tsx')).toContain('if (savedMessage && result?.success) showSaved(savedMessage)')
  })
})

describe('a refused deactivation', () => {
  it('keeps the box open and says why', () => {
    const src = read('components/deactivation-controls.tsx')
    expect(src).toMatch(/if \(result\?\.error\) \{ setError\(result\.error\); return \}[\s\S]*setConfirm\(false\)/)
    expect(src).toContain('{error && <Note tone="err" role="alert">{error}</Note>}')
  })
})

describe('no new ways to add, import, edit, deactivate or reactivate', () => {
  it('the forms link nowhere new', () => {
    for (const file of [ADD, CSV, EDIT, REACTIVATE, SEVERAL, PANEL]) {
      expect(read(file), file).not.toMatch(/<Link\b|href=/)
    }
  })

  it('the Certifications section uses the redesigned look', () => {
    expect(read(DETAIL_PAGE)).toMatch(/<CertificatesSection [^>]*theme="hmm"/)
  })

  it('the Gatekeeper page shows the same actions under the same conditions, each with its permission (HMM-551)', () => {
    const src = read(DETAIL_PAGE)
    expect(src).toContain('{may.edit && gatekeeper.is_active && <EditGatekeeperLink id={id} />}')
    expect(src).toContain('{canResendInvite && <ResendInviteButton gatekeeperId={id} />}')
    expect(src).toContain('{may.deactivate && <GatekeeperStatusControls gatekeeperId={id} isActive={gatekeeper.is_active} />}')
    expect(src).toContain("const canResendInvite = (may.add || may.bulkImport) && gatekeeper.is_active && !(await hasSignedIn(id).catch(() => true))")
    // Read with the Champion's own access, from their own club.
    expect(src).not.toMatch(/createAdminClient|service_role|SERVICE_ROLE/)
    expect(src).toContain(".eq('club_id', callerProfile.club_id)")
  })
})

describe('browser tab titles', () => {
  it('each sheet has the same title as its full page (as HMM-508)', () => {
    for (const [sheet, page] of [['(.)new', 'new'], ['(.)[id]/edit', '[id]/edit'], ['(.)[id]/reactivate', '[id]/reactivate']]) {
      const title = (p: string) => read(`${G}/${p}/page.tsx`).match(/export const metadata = \{ title: '([^']+)' \}/)?.[1]
      expect(title(`@modal/${sheet}`), sheet).toBeTruthy()
      expect(title(`@modal/${sheet}`), sheet).toBe(title(page))
    }
  })
})

describe('wording', () => {
  it('every word comes from lib/champion/text.ts (ready for translation)', () => {
    for (const file of [ADD, CSV, EDIT, REACTIVATE, SEVERAL, DETAIL, PANEL]) {
      const loose = [...read(file).matchAll(/>\s*([A-Za-z][A-Za-z ,.'’]{2,})\s*</g)].map(m => m[1])
      expect(loose, file).toEqual([])
    }
  })
})
