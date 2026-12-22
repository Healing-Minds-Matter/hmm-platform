import { describe, expect, it } from 'vitest'
import { languageOptions, OFFERED_LANGUAGES } from './gatekeeper-languages'

const values = (saved?: string | null) => languageOptions(saved).map(l => l.value)

describe('Gatekeeper preferred-language options (HMM-507)', () => {
  it('offers only English for now', () => {
    expect(OFFERED_LANGUAGES.map(l => l.value)).toEqual(['en'])
    expect(values()).toEqual(['en'])
    expect(values(null)).toEqual(['en'])
    expect(values('en')).toEqual(['en'])
  })

  it('keeps a saved Sinhala or Tamil choice so editing does not change it to English', () => {
    expect(languageOptions('si')).toEqual([
      { value: 'en', label: 'English (Primary)' },
      { value: 'si', label: 'Sinhala' },
    ])
    expect(values('ta')).toEqual(['en', 'ta'])
  })

  it('ignores an unknown saved value', () => {
    expect(values('fr')).toEqual(['en'])
  })
})
