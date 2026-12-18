import { describe, expect, it } from 'vitest'
import { SRI_LANKA_DISTRICTS } from '@/lib/districts'
import { MAP_DISTRICTS, MAP_HEIGHT, MAP_WIDTH, districtBox, dotSlots, insideRings, pathRings, ringsBox } from './geometry'
import mapJson from './sri-lanka-districts.json'

describe('map districts', () => {
  it('has the 25 districts, each matched to the name clubs.district stores', () => {
    expect(MAP_DISTRICTS).toHaveLength(25)
    expect(MAP_DISTRICTS.map(d => d.name).sort()).toEqual([...SRI_LANKA_DISTRICTS].sort())
  })

  it('maps the ids whose spelling differs', () => {
    expect(MAP_DISTRICTS.find(d => d.id === 'moneragala')?.name).toBe('Monaragala')
    expect(MAP_DISTRICTS.find(d => d.id === 'nuwara-eliya')?.name).toBe('Nuwara Eliya')
  })

  it('ships no sample clubs or zones', () => {
    const text = JSON.stringify(mapJson)
    expect(text).not.toMatch(/sample/i)
    expect(text).not.toMatch(/Rotary/i)
  })

  it('places every number circle inside its own district', () => {
    for (const d of MAP_DISTRICTS) {
      expect(d.pin[0]).toBeGreaterThan(0)
      expect(d.pin[0]).toBeLessThan(MAP_WIDTH)
      expect(d.pin[1]).toBeLessThan(MAP_HEIGHT)
      const [x, y, w, h] = districtBox(d)
      expect(d.pin[0]).toBeGreaterThanOrEqual(x)
      expect(d.pin[0]).toBeLessThanOrEqual(x + w)
      expect(d.pin[1]).toBeGreaterThanOrEqual(y)
      expect(d.pin[1]).toBeLessThanOrEqual(y + h)
    }
  })
})

describe('pathRings', () => {
  it('reads relative moves and lines, and closes back to the start', () => {
    const rings = pathRings('m 10,10 5,0 0,5 z m 20,0 1,0 0,1 z')
    expect(rings).toEqual([
      [[10, 10], [15, 10], [15, 15]],
      [[30, 10], [31, 10], [31, 11]],
    ])
    expect(ringsBox(rings)).toEqual([10, 10, 21, 5])
  })

  it('tests points inside a shape', () => {
    const square = pathRings('m 0,0 10,0 0,10 -10,0 z')
    expect(insideRings(square, 5, 5)).toBe(true)
    expect(insideRings(square, 15, 5)).toBe(false)
  })

  it("gives Colombo's box from the map file", () => {
    const colombo = MAP_DISTRICTS.find(d => d.id === 'colombo')!
    expect(districtBox(colombo)).toEqual(mapJson.colombo.bbox)
  })
})

describe('dotSlots', () => {
  it("uses the map file's slots in Colombo", () => {
    const colombo = MAP_DISTRICTS.find(d => d.id === 'colombo')!
    expect(dotSlots(colombo, 3)).toEqual(mapJson.colombo.clubDotPositions.slice(0, 3))
  })

  it('puts dots inside other districts, spread out, the same every time', () => {
    const kandy = MAP_DISTRICTS.find(d => d.id === 'kandy')!
    const a = dotSlots(kandy, 4)
    expect(a).toHaveLength(4)
    expect(dotSlots(kandy, 4)).toEqual(a)
    const rings = pathRings(kandy.path)
    for (const [x, y] of a) expect(insideRings(rings, x, y)).toBe(true)
    expect(new Set(a.map(p => p.join())).size).toBe(4)
  })

  it('handles none and more clubs than Colombo has slots', () => {
    const colombo = MAP_DISTRICTS.find(d => d.id === 'colombo')!
    expect(dotSlots(colombo, 0)).toEqual([])
    expect(dotSlots(colombo, 30)).toHaveLength(30)
  })
})
