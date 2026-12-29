import { describe, expect, it } from 'vitest'
import { PERSON_NAME_ERROR, editedNameError } from '@/lib/validation/person-name'
import { createChampionSchema } from '@/lib/validation/champion'
import { newGatekeeperSchema } from '@/lib/validation/gatekeeper'

// HMM-565: Champions and Gatekeepers follow the same name rule.
const champ = (full_name: string) => createChampionSchema.shape.full_name.safeParse(full_name)
const gk = (full_name: string) => newGatekeeperSchema.shape.full_name.safeParse(full_name)

describe('name rule (HMM-565)', () => {
  it.each(['Asha Perera', "D'Silva", 'Jean-Luc O. Mendis', 'අශා පෙරේරා', 'ஆஷா'])('accepts %s for both roles', name => {
    expect(champ(name).success).toBe(true)
    expect(gk(name).success).toBe(true)
  })

  it.each(['ZZ Champion A2', 'Asha 2', '-Asha', 'Asha@home'])('refuses %s for both roles, with the same message', name => {
    for (const r of [champ(name), gk(name)]) {
      expect(r.success).toBe(false)
      expect(r.error?.issues[0].message).toBe(PERSON_NAME_ERROR)
    }
  })

  it('an edit may keep an older name that breaks the rule, but a changed name must follow it', () => {
    expect(editedNameError('ZZ Champion A2', 'ZZ Champion A2')).toBeNull()
    expect(editedNameError('ZZ Champion  A2', 'ZZ Champion A2 ')).toBeNull()
    expect(editedNameError('ZZ Champion A3', 'ZZ Champion A2')).toBe(PERSON_NAME_ERROR)
    expect(editedNameError('Asha Perera', 'ZZ Champion A2')).toBeNull()
  })
})
