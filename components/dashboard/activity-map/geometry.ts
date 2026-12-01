// Dashboard map shapes (portal redesign, Dec 2026): the 25 district outlines,
// number-circle positions and Colombo close-up from the redesign prototype,
// used as they are (sri-lanka-districts.json; shapes: svg-maps, CC BY 4.0).
// Pure helpers, so the close-up's dot layout is the same on the server, in the
// browser and in tests.

import mapJson from './sri-lanka-districts.json'
import { normaliseDistrict } from '@/lib/districts'

export type Point = [number, number]
export type Box = [number, number, number, number] // x, y, width, height

export type MapDistrict = {
  /** The map file's id, e.g. "nuwara-eliya". */
  id: string
  /** The stored clubs.district spelling (lib/districts.ts), e.g. "Nuwara Eliya". */
  name: string
  province: string
  pin: Point
  path: string
}

export const MAP_VIEWBOX: string = mapJson.viewBox
export const MAP_WIDTH = Number(MAP_VIEWBOX.split(' ')[2])
export const MAP_HEIGHT = Number(MAP_VIEWBOX.split(' ')[3])

/** The map file's district names, matched to the names clubs.district stores. */
export function storedDistrictName(mapName: string): string | null {
  return normaliseDistrict(mapName)
}

export const MAP_DISTRICTS: readonly MapDistrict[] = mapJson.districts.map(d => ({
  id: d.id,
  name: storedDistrictName(d.name) ?? d.name,
  province: d.province,
  pin: [d.pin[0], d.pin[1]] as Point,
  path: d.path,
}))

const COLOMBO_BOX = mapJson.colombo.bbox as Box
const COLOMBO_SLOTS = mapJson.colombo.clubDotPositions.map(p => [p[0], p[1]] as Point)

/**
 * The outline's rings as absolute points. The map's paths only use relative
 * moveto/lineto ("m") and close ("z"), like the prototype's.
 */
export function pathRings(d: string): Point[][] {
  const rings: Point[][] = []
  let ring: Point[] | null = null
  let x = 0
  let y = 0
  let startX = 0
  let startY = 0
  for (const seg of d.match(/[mMzZ][^mMzZ]*/g) ?? []) {
    const cmd = seg[0]
    if (cmd === 'z' || cmd === 'Z') {
      if (ring?.length) rings.push(ring)
      ring = null
      x = startX
      y = startY
      continue
    }
    const nums = (seg.slice(1).match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi) ?? []).map(Number)
    const rel = cmd === 'm'
    if (ring?.length) rings.push(ring)
    ring = []
    for (let i = 0; i + 1 < nums.length; i += 2) {
      x = rel ? x + nums[i] : nums[i]
      y = rel ? y + nums[i + 1] : nums[i + 1]
      if (i === 0) { startX = x; startY = y }
      ring.push([x, y])
    }
  }
  if (ring?.length) rings.push(ring)
  return rings
}

export function ringsBox(rings: Point[][]): Box {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const r of rings) for (const [px, py] of r) {
    if (px < minX) minX = px
    if (py < minY) minY = py
    if (px > maxX) maxX = px
    if (py > maxY) maxY = py
  }
  return rings.length ? [minX, minY, maxX - minX, maxY - minY] : [0, 0, 0, 0]
}

/** Inside the shape (even-odd across all rings, as SVG fills it by default for these outlines). */
export function insideRings(rings: Point[][], px: number, py: number): boolean {
  let inside = false
  for (const r of rings) {
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [xi, yi] = r[i]
      const [xj, yj] = r[j]
      if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside
    }
  }
  return inside
}

const ringCache = new Map<string, Point[][]>()
function ringsOf(district: MapDistrict): Point[][] {
  let r = ringCache.get(district.id)
  if (!r) { r = pathRings(district.path); ringCache.set(district.id, r) }
  return r
}

/** The district's bounding box (Colombo's comes from the map file). */
export function districtBox(district: MapDistrict): Box {
  return district.id === 'colombo' ? COLOMBO_BOX : ringsBox(ringsOf(district))
}

/**
 * Where to draw `n` club dots in a district's close-up: Colombo uses the map
 * file's slots; other districts get spread-out points inside the outline, the
 * same for the same district every time (seeded, like the prototype).
 */
export function dotSlots(district: MapDistrict, n: number): Point[] {
  if (n <= 0) return []
  if (district.id === 'colombo' && n <= COLOMBO_SLOTS.length) return COLOMBO_SLOTS.slice(0, n)
  const rings = ringsOf(district)
  const [bx, by, bw, bh] = ringsBox(rings)
  let seed = [...district.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7)
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const minDist = Math.min(bw, bh) / (Math.sqrt(n) * 2.4)
  const out: Point[] = []
  for (let tries = 0; out.length < n && tries < 4000; tries++) {
    const px = bx + bw * (0.06 + 0.88 * rnd())
    const py = by + bh * (0.06 + 0.88 * rnd())
    if (insideRings(rings, px, py) && out.every(([ax, ay]) => Math.hypot(ax - px, ay - py) > minDist)) {
      out.push([Math.round(px * 10) / 10, Math.round(py * 10) / 10])
    }
  }
  while (out.length < n) out.push([Math.round((bx + bw / 2) * 10) / 10, Math.round((by + bh / 2) * 10) / 10])
  return out
}
