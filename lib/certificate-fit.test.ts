import { describe, expect, it } from 'vitest'
import { defaultDesign, pageSize, placeholderValues, type PlaceholderValues, type TextItem } from '@/lib/certificate-design'
import {
  NAME_MIN_SCALE, layoutTextItem, lineWidth, measureParagraphs, spaceBelow, textBlockHeight, wrapParagraph, type MeasureEm,
} from '@/lib/certificate-fit'

// Every character is half an em wide.
const halfEm: MeasureEm = (_s, t) => t.length * 0.5
const { w: W, h: H } = pageSize('landscape')
const design = defaultDesign()
const nameBox = design.items.find(i => i.id === 'name') as TextItem
const body = design.items.find(i => i.id === 'body') as TextItem
const withName = (full_name: string): PlaceholderValues => ({ ...placeholderValues(false), full_name, expiry_date: '12 Mar 2029' })
const layout = (name: string) => layoutTextItem(nameBox, design, withName(name), halfEm, W, H)
const base = (nameBox.size / 100) * W
const boxW = (nameBox.w / 100) * W
const bodyTop = (body.y / 100) * H
const nameTop = (nameBox.y / 100) * H
const bottomOf = (l: ReturnType<typeof layout>) => nameTop + textBlockHeight(nameBox, l.lines.length, l.size, W)

describe('layoutTextItem: names', () => {
  it('keeps a short name at its designed size on one line', () => {
    const l = layout('ZZ Nadee Perera')
    expect(l.size).toBe(base)
    expect(l.lines).toHaveLength(1)
  })

  it('shrinks a 40+ letter name to fit one line', () => {
    const name = 'ZZ Wickramasinghe Arachchige Dona Nadee P'
    expect(name.length).toBeGreaterThanOrEqual(40)
    const l = layout(name)
    expect(l.size).toBeLessThan(base)
    expect(l.size).toBeGreaterThanOrEqual(base * NAME_MIN_SCALE)
    expect(l.lines).toHaveLength(1)
    expect(lineWidth(l.lines[0], l.size)).toBeLessThanOrEqual(boxW + 0.01)
  })

  it('wraps a very long name onto two lines at no more than the minimum size', () => {
    const l = layout('ZZ Wickramasinghe Arachchige Dona Nadeesha Kumari Perera Jayawardena Senanayake')
    expect(l.lines).toHaveLength(2)
    expect(l.size).toBeLessThanOrEqual(base * NAME_MIN_SCALE)
    for (const line of l.lines) expect(lineWidth(line, l.size)).toBeLessThanOrEqual(boxW + 0.01)
  })

  it('never reaches the next item, however long the name', () => {
    for (const n of [1, 3, 6, 12]) {
      const l = layout(Array.from({ length: n * 3 }, (_, i) => `ZZName${i}`).join(' '))
      expect(l.lines.length).toBeLessThanOrEqual(2)
      expect(bottomOf(l)).toBeLessThanOrEqual(bodyTop + 0.01)
      for (const line of l.lines) expect(lineWidth(line, l.size)).toBeLessThanOrEqual(boxW + 0.01)
    }
  })

  it('stays clear of the next item even for absurdly long text', () => {
    const l = layout('ZZ '.repeat(400))
    expect(bottomOf(l)).toBeLessThanOrEqual(bodyTop + 0.01)
  })

  it('shrinks a single word wider than the box', () => {
    const l = layout('ZZ' + 'a'.repeat(120))
    expect(l.lines).toHaveLength(1)
    expect(lineWidth(l.lines[0], l.size)).toBeLessThanOrEqual(boxW + 0.01)
  })

  it('leaves boxes without {full_name} alone', () => {
    const l = layoutTextItem(body, design, withName('ZZ ' + 'Long '.repeat(40)), halfEm, W, H)
    expect(l.fitted).toBe(false)
    expect(l.size).toBe((body.size / 100) * W)
  })
})

describe('helpers', () => {
  it('adds letter spacing after every character, so word gaps keep it', () => {
    const [tokens] = measureParagraphs('AB CD', 0.1, halfEm)
    expect(tokens.map(t => t.em)).toEqual([1.2, 0.6, 1.2])
  })

  it('wraps at spaces and drops trailing spaces', () => {
    const [tokens] = measureParagraphs('aa bb cc ', 0, halfEm)
    const lines = wrapParagraph(tokens, 2.4, 1)
    expect(lines.map(l => l.map(p => p.text).join(''))).toEqual(['aa', 'bb', 'cc'])
  })

  it('finds the next item below that shares some width', () => {
    expect(spaceBelow(design, nameBox, H)).toBeCloseTo(((body.y - nameBox.y) / 100) * H)
    const lone = { ...nameBox, id: 'lone', x: 0, w: 5, y: 95 }
    expect(spaceBelow({ items: [lone] }, lone, H)).toBeCloseTo(0.05 * H)
  })
})
