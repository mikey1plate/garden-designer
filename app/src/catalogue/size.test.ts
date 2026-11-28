import { describe, expect, it } from 'vitest'
import { PLANTS } from './plants'
import { ASSUMED_METRES_PER_UNIT, estimateSpread, footprintRadius, resolveSize, sizeSourceLabel, type SizeRecord } from './size'

const db: SizeRecord = { source: 'database', sourceName: 'Trefle', note: 'species level', heightCm: [90, 120], spreadCm: [70, 70] }

describe('resolveSize', () => {
  it('prefers a hand-checked reference over a database value', () => {
    const r = resolveSize({ type: 'shrub', heightCm: [100, 150], spreadCm: [110, 160], sizeSource: 'reference', sizeNote: 'Missouri Botanical Garden' }, db)
    expect(r).toEqual({ heightCm: [100, 150], spreadCm: [110, 160], sizeSource: 'reference', sizeNote: 'Missouri Botanical Garden' })
  })

  it('prefers a database value over draft values and says where it came from', () => {
    const r = resolveSize({ type: 'perennial', heightCm: [60, 90], spreadCm: [45, 60] }, db)
    expect(r.spreadCm).toEqual([70, 70])
    expect(r.heightCm).toEqual([90, 120])
    expect(r.sizeSource).toBe('database')
    expect(r.sizeNote).toBe('Trefle, species level')
  })

  it('keeps the draft spread when the database only knows the height', () => {
    const r = resolveSize({ type: 'perennial', heightCm: [60, 90], spreadCm: [45, 60] }, { ...db, spreadCm: undefined })
    expect(r).toMatchObject({ heightCm: [90, 120], spreadCm: [45, 60], sizeSource: 'draft' })
  })

  it('uses draft values when there is nothing better', () => {
    expect(resolveSize({ type: 'grass', heightCm: [60, 90], spreadCm: [30, 45] })).toMatchObject({ spreadCm: [30, 45], sizeSource: 'draft' })
  })

  it('estimates the spread from the height and habit only when no spread exists', () => {
    expect(resolveSize({ type: 'shrub', heightCm: [100, 200] })).toEqual({ heightCm: [100, 200], spreadCm: [100, 200], sizeSource: 'estimate' })
    expect(resolveSize({ type: 'vegetable', heightCm: [40, 60] })).toMatchObject({ spreadCm: [20, 30], sizeSource: 'estimate' })
  })

  it('falls back to a typical height for the type when both are missing', () => {
    const r = resolveSize({ type: 'herb' })
    expect(r.heightCm).toEqual([25, 60])
    expect(r.sizeSource).toBe('estimate')
  })

  it('never estimates a plant smaller than 5 cm', () => {
    expect(estimateSpread('vegetable', [2, 3])).toEqual([5, 5])
  })
})

describe('footprints match the plant details', () => {
  const rose = PLANTS.find((p) => p.id === 'hydrangea-annabelle')! // a large shrub
  const small = PLANTS.find((p) => p.id === 'lettuce-black-seeded-simpson')! // a small annual-sized plant

  it('draws a large shrub far bigger than a small plant, in proportion to their spreads', () => {
    const ratio = footprintRadius(rose, ASSUMED_METRES_PER_UNIT) / footprintRadius(small, ASSUMED_METRES_PER_UNIT)
    expect(ratio).toBeCloseTo(rose.spreadCm[1] / small.spreadCm[1], 9)
    expect(ratio).toBeGreaterThan(5)
  })

  it('keeps every pair of catalogue plants in the ratio of their mature spreads, scaled or not', () => {
    for (const mpu of [ASSUMED_METRES_PER_UNIT, 0.02, 0.005]) {
      const r0 = footprintRadius(PLANTS[0], mpu)
      for (const p of PLANTS) expect(footprintRadius(p, mpu) / r0).toBeCloseTo(p.spreadCm[1] / PLANTS[0].spreadCm[1], 9)
    }
  })

  it('is half the spread in real units: 1.8 m across at 0.02 m per plan unit is 45 units', () => {
    expect(footprintRadius({ spreadCm: [120, 180] }, 0.02)).toBe(45)
    expect(footprintRadius({ spreadCm: [120, 180] }, 0.02, 0)).toBe(30)
  })

  it('every catalogue plant has a size and says where it came from', () => {
    for (const p of PLANTS) {
      expect(p.spreadCm[1]).toBeGreaterThan(0)
      expect(['reference', 'database', 'draft', 'estimate']).toContain(p.sizeSource)
      expect(sizeSourceLabel(p)).toMatch(/^Size: /)
    }
  })
})

describe('sizeSourceLabel', () => {
  it('describes each source in plain words', () => {
    expect(sizeSourceLabel({ sizeSource: 'draft' })).toBe('Size: draft, not yet checked against a source')
    expect(sizeSourceLabel({ sizeSource: 'estimate' })).toBe('Size: estimated from height and growth habit')
    expect(sizeSourceLabel({ sizeSource: 'database', sizeNote: 'Trefle, species level' })).toBe('Size: Trefle, species level')
    expect(sizeSourceLabel({ sizeSource: 'database' })).toBe('Size: from a plant database')
    expect(sizeSourceLabel({ sizeSource: 'reference', sizeNote: 'Missouri Botanical Garden' })).toBe('Size: Missouri Botanical Garden')
  })
})
