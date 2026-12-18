import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/actions/champions', () => ({ createChampionAction: vi.fn() }))

import { CreateChampionForm } from './create-champion-form'

// HMM-493: a new Champion is emailed a link to choose their own password.
// Temporary passwords were removed by the security review (HMM-410).
describe('Add New Champion: the note about the email', () => {
  const html = renderToStaticMarkup(
    createElement(CreateChampionForm, { clubs: [{ id: 'club-1', name: 'ZZ Test Club' }] }),
  ).replaceAll('&#x27;', "'")

  it('says the Champion gets a link to set their own password', () => {
    expect(html).toContain(
      "We'll email the Champion a link to set their own password. Each Champion can belong to only one club.",
    )
  })

  it('never mentions temporary credentials or a temporary password', () => {
    expect(html).not.toMatch(/temporary/i)
    expect(html).not.toMatch(/credentials/i)
  })
})
