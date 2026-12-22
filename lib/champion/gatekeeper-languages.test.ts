import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { languageOptions, OFFERED_LANGUAGES } from './gatekeeper-languages'

describe('Champion Gatekeeper preferred-language options (HMM-507)', () => {
  it('offers only English for now', () => {
    expect(OFFERED_LANGUAGES).toEqual(['en'])
    for (const saved of [undefined, null, '', 'en']) expect(languageOptions(saved)).toEqual(['en'])
  })

  it('keeps a saved Sinhala or Tamil choice so editing does not change it to English', () => {
    expect(languageOptions('si')).toEqual(['en', 'si'])
    expect(languageOptions('ta')).toEqual(['en', 'ta'])
  })

  it('ignores an unknown saved value', () => {
    expect(languageOptions('fr')).toEqual(['en'])
  })

  it('Sinhala and Tamil are commented out, not deleted, and the comment names the ticket', () => {
    const src = readFileSync('lib/champion/gatekeeper-languages.ts', 'utf8')
    expect(src).toContain('remove the comment marks below to offer them again (HMM-507).')
    expect(src).toContain("// 'si',")
    expect(src).toContain("// 'ta',")
  })
})
