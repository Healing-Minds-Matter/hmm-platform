import { describe, expect, it } from 'vitest'
import { editClubOptions } from './club-options'
import { clubMoveError } from './club-move.server'

// HMM-W27: editing a person whose club is paused never moves them quietly.
const CLUBS = [
  { id: 'paused', name: 'ZZ Paused Club', is_active: false },
  { id: 'open', name: 'ZZ Open Club', is_active: true },
  { id: 'closed', name: 'ZZ Other Paused Club', is_active: false },
]
const fake = { from: () => ({ select: () => ({ in: async (_c: string, ids: string[]) => ({ data: CLUBS.filter(c => ids.includes(c.id)) }) }) }) } as never

describe('edit club options', () => {
  it('lists active clubs plus the person’s own paused club, marked paused', () => {
    expect(editClubOptions(CLUBS, 'paused')).toEqual([{ id: 'paused', name: 'ZZ Paused Club', paused: true }, { id: 'open', name: 'ZZ Open Club' }])
  })
  it('leaves other paused clubs out', () => {
    expect(editClubOptions(CLUBS, 'open')).toEqual([{ id: 'open', name: 'ZZ Open Club' }])
  })
})

describe('club move check', () => {
  it('no move: fine, even in a paused club', async () => {
    expect(await clubMoveError(fake, 'paused', 'paused', null)).toBeNull()
  })
  it('refuses a move out of a paused club the form didn’t start from', async () => {
    expect(await clubMoveError(fake, 'paused', 'open', null)).toMatch(/ZZ Paused Club, is paused/)
    expect(await clubMoveError(fake, 'paused', 'open', 'open')).toMatch(/is paused/)
  })
  it('allows a deliberate move out of a paused club', async () => {
    expect(await clubMoveError(fake, 'paused', 'open', 'paused')).toBeNull()
  })
  it('never moves anyone into an inactive club', async () => {
    expect(await clubMoveError(fake, 'open', 'closed', 'open')).toMatch(/currently inactive/)
  })
  it('moves between active clubs as before', async () => {
    expect(await clubMoveError(fake, 'open', 'open', null)).toBeNull()
  })
})
