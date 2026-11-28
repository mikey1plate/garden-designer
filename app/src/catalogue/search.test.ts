import { describe, expect, it } from 'vitest'
import { PLANTS } from './plants'
import { formatMonths, formatSize, searchPlants } from './search'

const names = (q: string, t?: Parameters<typeof searchPlants>[2]) => searchPlants(PLANTS, q, t).map((p) => p.commonName)

describe('searchPlants', () => {
  it('finds plants by common, botanical or cultivar name', () => {
    expect(names('coneflower')).toEqual(['Purple coneflower'])
    expect(names('echinacea')).toEqual(['Purple coneflower'])
    expect(names('annabelle')).toEqual(['Smooth hydrangea'])
  })

  it('ignores case, accents, punctuation and word order', () => {
    expect(names('BLACK eyed')).toEqual(['Black-eyed Susan'])
    expect(names('susan black')).toEqual(['Black-eyed Susan'])
    expect(names('Échinacea')).toEqual(['Purple coneflower'])
  })

  it('puts names that start with the query first', () => {
    expect(names('as')[0]).toBe('Astilbe')
  })

  it('filters by type and returns everything for an empty query', () => {
    expect(names('', 'shrub')).toHaveLength(PLANTS.filter((p) => p.type === 'shrub').length)
    expect(names('')).toHaveLength(PLANTS.length)
    expect(names('hosta', 'shrub')).toEqual([])
  })
})

describe('catalogue data', () => {
  it('has unique ids and sane ranges', () => {
    expect(new Set(PLANTS.map((p) => p.id)).size).toBe(PLANTS.length)
    for (const p of PLANTS) {
      expect(p.heightCm[0]).toBeLessThanOrEqual(p.heightCm[1])
      expect(p.spreadCm[0]).toBeLessThanOrEqual(p.spreadCm[1])
      expect(p.sun.length && p.soils.length && p.drainage.length).toBeTruthy()
      if (p.bloom) expect(p.bloom.months.every((m) => m >= 1 && m <= 12)).toBe(true)
    }
  })

  it('covers every type and every light level for the prototype', () => {
    for (const t of ['perennial', 'shrub', 'grass', 'herb', 'vegetable']) expect(PLANTS.some((p) => p.type === t)).toBe(true)
    expect(PLANTS.some((p) => p.sun.length === 1 && p.sun[0] === 'full')).toBe(true)
    expect(PLANTS.some((p) => !p.sun.includes('full'))).toBe(true)
  })
})

describe('formatting', () => {
  it('formats sizes in metric and imperial', () => {
    expect(formatSize([60, 90])).toBe('60–90 cm')
    expect(formatSize([120, 180])).toBe('1.2–1.8 m')
    expect(formatSize([60, 90], 'ft')).toBe('2–3 ft')
    expect(formatSize([15, 20], 'ft')).toBe('6–8 in')
  })

  it('formats bloom months', () => {
    expect(formatMonths([7, 9])).toBe('Jul–Sep')
    expect(formatMonths([6, 6])).toBe('Jun')
  })
})
