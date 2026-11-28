import { describe, expect, it } from 'vitest'
import { PLANTS } from '../catalogue/plants'
import { EMPTY_PLAN, addBed, addPlanting, updateBed, type Plan } from '../drawing/plan'
import { scaleFromEdge } from '../drawing/scale'
import { checkPlanting, formatDistance, suitsBed, worstLevel } from './concerns'

const byId = (id: string) => PLANTS.find((p) => p.id === id)
const garden = [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 1000, y: 1000 }, { x: 0, y: 1000 }]
// 1000 plan units = 10 m, so 1 unit = 1 cm
const scaled: Plan = { ...EMPTY_PLAN, outline: { points: garden, closed: true, scale: scaleFromEdge(garden[0], garden[1], 10, 'm') } }
const bedPts = [{ x: 100, y: 100 }, { x: 500, y: 100 }, { x: 500, y: 500 }, { x: 100, y: 500 }]

function setup(plantId: string, at = { x: 300, y: 300 }, conditions = {}, plan = scaled) {
  const p = updateBed(addBed(plan, 'bed', bedPts, true), 'bed', { name: 'Fence Bed', ...conditions })
  const withPlant = addPlanting(p, { id: 'a', plantId, x: at.x, y: at.y })
  return checkPlanting(withPlant, withPlant.plantings[0], byId)
}
const known = { sun: 'full', soil: 'loam', drainage: 'well' } as const

describe('light', () => {
  it('warns with the brief’s wording when a sun lover is in shade', () => {
    const c = setup('lavandula-hidcote', undefined, { ...known, sun: 'shade' }).find((x) => x.check === 'light')!
    expect(c).toMatchObject({ level: 'warning', title: 'Too little light', action: { kind: 'suited-plants' } })
    expect(c.message).toBe('This plant prefers full sun. Fence Bed is marked as shade.')
  })

  it('calls out too much sun for shade plants', () => {
    expect(setup('asarum-canadense', undefined, known).find((x) => x.check === 'light')!.title).toBe('Too much sun')
  })
})

describe('soil and drainage', () => {
  it('warns about poor drainage separately from soil type', () => {
    const cs = setup('lavandula-hidcote', undefined, { ...known, drainage: 'poor' })
    expect(cs.find((x) => x.check === 'drainage')!.message).toBe('This plant needs well-drained soil. You marked Fence Bed as poorly drained.')
    expect(cs.find((x) => x.check === 'soil')).toBeUndefined()
  })

  it('leaves unknown conditions as pending, not as warnings', () => {
    const cs = setup('echinacea-magnus', undefined, { ...known, soil: 'unknown' })
    expect(cs.find((x) => x.check === 'soil')).toMatchObject({ level: 'pending', title: 'Soil not checked' })
    expect(worstLevel(cs)).toBeUndefined()
  })
})

describe('room and spacing', () => {
  it('measures how far a shrub spills past the bed and which edges', () => {
    // Hydrangea spreads 120–180 cm (radius 60–90). 40 cm from the left edge: 50 cm over, even at minimum spread.
    const c = setup('hydrangea-annabelle', { x: 140, y: 300 }, known).find((x) => x.check === 'room')!
    expect(c.level).toBe('warning')
    expect(c.message).toBe('At its expected mature width, this shrub extends about 50 cm beyond the bed.')
    expect(c.edges).toEqual([3])
  })

  it('only cautions when the spill is within the spread range', () => {
    expect(setup('hydrangea-annabelle', { x: 170, y: 300 }, known).find((x) => x.check === 'room')!.level).toBe('caution')
  })

  it('cautions, never warns, when neighbours may overlap', () => {
    let p = updateBed(addBed(scaled, 'bed', bedPts, true), 'bed', known)
    p = addPlanting(p, { id: 'a', plantId: 'hosta-francee', x: 250, y: 300 })
    p = addPlanting(p, { id: 'b', plantId: 'astilbe-fanal', x: 300, y: 300 })
    const c = checkPlanting(p, p.plantings[0], byId).find((x) => x.check === 'spacing')!
    expect(c).toMatchObject({ level: 'caution', neighbourId: 'b' })
    expect(c.message).toMatch(/50 cm apart; about 60 cm is recommended/)
  })

  it('asks for a measurement before checking spacing', () => {
    const c = setup('echinacea-magnus', undefined, known, { ...scaled, outline: { points: garden, closed: true } })
    expect(c).toEqual([expect.objectContaining({ level: 'pending', message: 'Add one measurement to check spacing.' })])
  })

  it('is quiet for a plant that suits its spot', () => {
    expect(setup('echinacea-magnus', undefined, known)).toEqual([])
  })
})

describe('helpers', () => {
  it('filters plants suited to a bed, ignoring unknowns', () => {
    const bed = updateBed(addBed(scaled, 'b', bedPts, true), 'b', { sun: 'shade', soil: 'unknown', drainage: 'unknown' }).beds[0]
    const suited = PLANTS.filter((p) => suitsBed(p, bed)).map((p) => p.id)
    expect(suited).toContain('hosta-francee')
    expect(suited).not.toContain('lavandula-hidcote')
  })

  it('formats distances like a gardener measures', () => {
    expect(formatDistance(0.3)).toBe('30 cm')
    expect(formatDistance(1.24)).toBe('1.2 m')
    expect(formatDistance(0.3, 'ft')).toBe('1 ft')
    expect(formatDistance(0.15, 'ft')).toBe('6 in')
  })
})
