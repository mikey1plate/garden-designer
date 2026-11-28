// Reads Trefle (https://trefle.io) responses. Trefle's documentation shows lengths in more than one shape
// ({ cm: 90 }, or a number with a separate unit) and leaves missing data as null, so this reads all of
// them and ignores anything it does not recognise. Written from the documentation, not a live response:
// run scripts/fetch-sizes.ts once and check what it reports before trusting it.

import type { Range } from './size'

const TO_CM: Record<string, number> = { mm: 0.1, cm: 1, m: 100, in: 2.54, inch: 2.54, inches: 2.54, ft: 30.48, feet: 30.48, foot: 30.48 }

const obj = (v: unknown): Record<string, unknown> | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null)
const positive = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0

/** A length in centimetres from `holder[key]`, in any of the shapes Trefle documents, or null. */
export function readLengthCm(holder: unknown, key: string): number | null {
  const h = obj(holder)
  if (!h) return null
  const v = h[key]
  if (positive(v)) return v // a bare number is taken to be centimetres
  const withUnit = obj(v)
  if (withUnit) {
    for (const [unit, factor] of Object.entries(TO_CM)) if (positive(withUnit[unit])) return withUnit[unit] * factor
    return null
  }
  const value = h[`${key}_value`]
  const unit = h[`${key}_unit`] ?? h[`${key}_units`]
  if (positive(value)) return value * (typeof unit === 'string' ? TO_CM[unit.toLowerCase()] ?? NaN : 1) || null
  return null
}

const pick = (containers: Record<string, unknown>[], keys: string[]) => {
  for (const c of containers) for (const k of keys) { const v = readLengthCm(c, k); if (v !== null) return v }
  return null
}

/** Height and spread ranges in centimetres from one species record, whichever are present. */
export function parseTrefleSpecies(json: unknown): { heightCm?: Range; spreadCm?: Range } | null {
  const data = obj(obj(json)?.data)
  if (!data) return null
  const containers = [obj(data.specifications), obj(data.growth), data].filter((c): c is Record<string, unknown> => c !== null)
  const avg = pick(containers, ['average_height']), max = pick(containers, ['maximum_height'])
  const spread = pick(containers, ['planting_spread', 'average_spread', 'spread'])
  const out: { heightCm?: Range; spreadCm?: Range } = {}
  const lo = avg ?? max, hi = max ?? avg
  if (lo !== null && hi !== null) out.heightCm = [Math.round(Math.min(lo, hi)), Math.round(Math.max(lo, hi))]
  if (spread !== null) out.spreadCm = [Math.round(spread), Math.round(spread)]
  return out.heightCm || out.spreadCm ? out : null
}

/** Lowercased, with × as x, no variety or cultivar part, so "Rudbeckia fulgida var. sullivantii" finds the species. */
export function normaliseName(name: string) {
  return name.toLowerCase().replace(/×/g, ' x ').replace(/\b(var|subsp|ssp|f)\.\s*\S+/g, '').replace(/['‘’"].*?['‘’"]/g, '').replace(/\s+/g, ' ').trim()
}

/** The species id from a Trefle search result whose scientific name matches, or null. */
export function matchSpecies(searchJson: unknown, botanicalName: string): number | string | null {
  const list = obj(searchJson)?.data
  if (!Array.isArray(list)) return null
  const wanted = normaliseName(botanicalName)
  if (wanted.split(' ').length < 2) return null // a genus on its own has no species record to read
  for (const item of list) {
    const s = obj(item)
    if (s && typeof s.scientific_name === 'string' && normaliseName(s.scientific_name) === wanted && (typeof s.id === 'number' || typeof s.id === 'string')) return s.id
  }
  return null
}
