// Turning plan units into real lengths. The scale is a ratio (metres per plan unit), so it stays
// correct when corners move after the measurement is taken.

import { area, dist, type Pt } from './outline'

export type LengthUnit = 'm' | 'ft'
export type Scale = { metresPerUnit: number; unit: LengthUnit }

export const METRES_PER_FOOT = 0.3048
const toMetres = (value: number, unit: LengthUnit) => (unit === 'ft' ? value * METRES_PER_FOOT : value)

// Garden-sized limits: below 10 cm or above 2 km is almost certainly a typo.
export const MIN_METRES = 0.1
export const MAX_METRES = 2000

/** Parses a typed length ("4.5" or "4,5"); returns an error message instead of a number when it can't be used. */
export function parseLength(input: string, unit: LengthUnit): number | string {
  const text = input.trim().replace(',', '.')
  if (!text) return 'Enter the length of this edge.'
  if (!/^\d*\.?\d+$/.test(text)) return 'Enter a number, such as 4.5.'
  const metres = toMetres(Number(text), unit)
  if (metres < MIN_METRES) return unit === 'm' ? 'That is under 10 cm. Check the length.' : 'That is under 4 inches. Check the length.'
  if (metres > MAX_METRES) return 'That is longer than a garden is likely to be. Check the length.'
  return Number(text)
}

export function scaleFromEdge(a: Pt, b: Pt, length: number, unit: LengthUnit): Scale {
  return { metresPerUnit: toMetres(length, unit) / dist(a, b), unit }
}

const round = (n: number, places: number) => n.toFixed(places).replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1')

export function formatLength(planUnits: number, s: Scale) {
  const metres = planUnits * s.metresPerUnit
  const v = s.unit === 'ft' ? metres / METRES_PER_FOOT : metres
  return `${round(v, v < 10 ? 2 : 1)} ${s.unit}`
}

export function formatArea(points: Pt[], s: Scale) {
  const m2 = Math.abs(area(points)) * s.metresPerUnit ** 2
  const v = s.unit === 'ft' ? m2 / METRES_PER_FOOT ** 2 : m2
  return `${round(v, v < 100 ? 1 : 0)} ${s.unit === 'ft' ? 'sq ft' : 'm²'}`
}
