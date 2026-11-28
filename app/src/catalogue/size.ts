// How big a plant is, and where that number came from. Each plant's size is found in this order:
// a value checked by hand against a reference, then a value fetched from a plant database
// (sizes.generated.ts, written by scripts/fetch-sizes.ts), then the draft values entered with the
// plant, and only if none exist an estimate from the plant's type and height.

import type { PlantType } from './plants'

export type Range = [number, number]
export type SizeSource = 'reference' | 'database' | 'draft' | 'estimate'

export type SizeRecord = {
  heightCm?: Range
  spreadCm?: Range
  source: 'reference' | 'database'
  sourceName: string
  url?: string
  note?: string
  fetchedAt?: string
}

export type RawSize = { type: PlantType; heightCm?: Range; spreadCm?: Range; sizeSource?: 'reference'; sizeNote?: string }
export type ResolvedSize = { heightCm: Range; spreadCm: Range; sizeSource: SizeSource; sizeNote?: string }

// Used to draw plants before the garden has a measurement: the plan window is taken to be 15 m across.
export const ASSUMED_METRES_PER_UNIT = 0.015

// Typical spread as a share of height, by growth habit. shortcut: five rough ratios, replace with
// per-plant values from a database or reference as they are found.
export const SPREAD_PER_HEIGHT: Record<PlantType, number> = { shrub: 1, perennial: 0.6, grass: 0.6, herb: 0.7, vegetable: 0.5 }
export const TYPICAL_HEIGHT_CM: Record<PlantType, Range> = {
  shrub: [120, 200], perennial: [40, 90], grass: [60, 120], herb: [25, 60], vegetable: [30, 120],
}

export function estimateSpread(type: PlantType, heightCm: Range): Range {
  const f = SPREAD_PER_HEIGHT[type]
  const round = (n: number) => Math.max(5, Math.round(n * f))
  return [round(heightCm[0]), round(heightCm[1])]
}

export function resolveSize(raw: RawSize, record?: SizeRecord): ResolvedSize {
  const checked = raw.sizeSource === 'reference'
  const heightCm = (checked && raw.heightCm) || record?.heightCm || raw.heightCm || TYPICAL_HEIGHT_CM[raw.type]
  if (checked && raw.spreadCm) return { heightCm, spreadCm: raw.spreadCm, sizeSource: 'reference', sizeNote: raw.sizeNote }
  if (record?.spreadCm) {
    return {
      heightCm, spreadCm: record.spreadCm, sizeSource: record.source,
      sizeNote: [record.sourceName, record.note].filter(Boolean).join(', '),
    }
  }
  if (raw.spreadCm) return { heightCm, spreadCm: raw.spreadCm, sizeSource: 'draft' }
  return { heightCm, spreadCm: estimateSpread(raw.type, heightCm), sizeSource: 'estimate' }
}

/** A plant's footprint radius in plan units; `which` 1 is the top of its mature spread, 0 the bottom. */
export const footprintRadius = (plant: { spreadCm: Range }, metresPerUnit: number, which: 0 | 1 = 1) =>
  plant.spreadCm[which] / 200 / metresPerUnit

export function sizeSourceLabel(plant: { sizeSource: SizeSource; sizeNote?: string }): string {
  switch (plant.sizeSource) {
    case 'reference': return `Size: ${plant.sizeNote || 'checked against a reference'}`
    case 'database': return `Size: ${plant.sizeNote || 'from a plant database'}`
    case 'draft': return 'Size: draft, not yet checked against a source'
    case 'estimate': return 'Size: estimated from height and growth habit'
  }
}
