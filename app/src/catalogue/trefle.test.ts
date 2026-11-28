import { describe, expect, it } from 'vitest'
import { matchSpecies, normaliseName, parseTrefleSpecies, readLengthCm } from './trefle'

// Shapes taken from Trefle's documentation; not a live response.
describe('readLengthCm', () => {
  it('reads a length object in any unit', () => {
    expect(readLengthCm({ h: { cm: 90 } }, 'h')).toBe(90)
    expect(readLengthCm({ h: { m: 1.2 } }, 'h')).toBeCloseTo(120)
    expect(readLengthCm({ h: { ft: 3 } }, 'h')).toBeCloseTo(91.44)
    expect(readLengthCm({ h: { inches: 10 } }, 'h')).toBeCloseTo(25.4)
  })

  it('reads a value with a separate unit, and a bare number as centimetres', () => {
    expect(readLengthCm({ h_value: 4, h_unit: 'ft' }, 'h')).toBeCloseTo(121.92)
    expect(readLengthCm({ h_value: 80, h_unit: 'cm' }, 'h')).toBe(80)
    expect(readLengthCm({ h: 75 }, 'h')).toBe(75)
  })

  it('treats null, zero, junk and unknown units as missing', () => {
    expect(readLengthCm({ h: null }, 'h')).toBeNull()
    expect(readLengthCm({ h: 0 }, 'h')).toBeNull()
    expect(readLengthCm({ h: 'tall' }, 'h')).toBeNull()
    expect(readLengthCm({ h_value: 5, h_unit: 'furlongs' }, 'h')).toBeNull()
    expect(readLengthCm(null, 'h')).toBeNull()
  })
})

describe('parseTrefleSpecies', () => {
  it('reads average and maximum height as a range', () => {
    const r = parseTrefleSpecies({ data: { specifications: { average_height: { cm: 90 }, maximum_height: { cm: 120 } } } })
    expect(r).toEqual({ heightCm: [90, 120] })
  })

  it('uses the maximum alone when the source only gave a range (average is left empty)', () => {
    expect(parseTrefleSpecies({ data: { specifications: { average_height: { cm: null }, maximum_height: { cm: 150 } } } })).toEqual({ heightCm: [150, 150] })
  })

  it('puts the smaller number first', () => {
    expect(parseTrefleSpecies({ data: { specifications: { average_height: { cm: 200 }, maximum_height: { cm: 100 } } } })).toEqual({ heightCm: [100, 200] })
  })

  it('finds spread under growth and reads the value-and-unit shape at the top level', () => {
    const r = parseTrefleSpecies({ data: { growth: { planting_spread: { cm: 60 } }, average_height_value: 3, average_height_unit: 'ft' } })
    expect(r).toEqual({ heightCm: [91, 91], spreadCm: [60, 60] })
  })

  it('returns null when the record has no usable size, or is not a record', () => {
    expect(parseTrefleSpecies({ data: { specifications: { average_height: { cm: null } } } })).toBeNull()
    expect(parseTrefleSpecies({ data: {} })).toBeNull()
    expect(parseTrefleSpecies({ error: 'nope' })).toBeNull()
    expect(parseTrefleSpecies(null)).toBeNull()
  })
})

describe('matching a plant to a Trefle species', () => {
  const results = { data: [
    { id: 1, scientific_name: 'Echinacea purpurea' },
    { id: 2, scientific_name: 'Echinacea pallida' },
    { id: 3, scientific_name: 'Calamagrostis × acutiflora' },
  ] }

  it('ignores case, the multiplication sign, varieties and cultivar names', () => {
    expect(normaliseName('Rudbeckia fulgida var. sullivantii')).toBe('rudbeckia fulgida')
    expect(normaliseName('Calamagrostis × acutiflora')).toBe('calamagrostis x acutiflora')
    expect(normaliseName('Hosta ‘Francee’')).toBe('hosta')
  })

  it('finds the exact species', () => {
    expect(matchSpecies(results, 'Echinacea purpurea')).toBe(1)
    expect(matchSpecies(results, 'calamagrostis x acutiflora')).toBe(3)
    expect(matchSpecies(results, 'Calamagrostis × acutiflora')).toBe(3)
  })

  it('does not guess: a near match, a genus on its own, or no results gives null', () => {
    expect(matchSpecies(results, 'Echinacea angustifolia')).toBeNull()
    expect(matchSpecies({ data: [{ id: 9, scientific_name: 'Buxus' }] }, 'Buxus')).toBeNull()
    expect(matchSpecies({ data: [] }, 'Echinacea purpurea')).toBeNull()
    expect(matchSpecies(null, 'Echinacea purpurea')).toBeNull()
  })
})
