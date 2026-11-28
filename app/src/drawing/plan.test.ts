import { describe, expect, it } from 'vitest'
import { EMPTY_PLAN, addBed, bedOutsideGarden, centroid, findBed, getShape, pointInPolygon, removeBed, setShape, updateBed, type Plan } from './plan'

const square = [{ x: 100, y: 100 }, { x: 500, y: 100 }, { x: 500, y: 500 }, { x: 100, y: 500 }]
const garden: Plan = { ...EMPTY_PLAN, outline: { points: square, closed: true } }

describe('beds', () => {
  it('starts with unknown conditions and the next free name', () => {
    let p = addBed(garden, 'a')
    p = addBed(p, 'b')
    expect(p.beds.map((b) => b.name)).toEqual(['Bed 1', 'Bed 2'])
    expect(findBed(p, 'a')).toMatchObject({ sun: 'unknown', soil: 'unknown', drainage: 'unknown', closed: false })
    p = addBed(removeBed(p, 'a'), 'c')
    expect(findBed(p, 'c')!.name).toBe('Bed 1')
  })

  it('edits a bed shape through the same outline interface without losing its conditions', () => {
    let p = updateBed(addBed(garden, 'a'), 'a', { sun: 'shade', name: 'Fence Bed' })
    p = setShape(p, 'a', { points: square.slice(0, 3), closed: true })
    expect(findBed(p, 'a')).toMatchObject({ name: 'Fence Bed', sun: 'shade', closed: true })
    expect(getShape(p, 'a')!.points).toHaveLength(3)
    expect(getShape(p, 'outline')).toBe(p.outline)
    expect(getShape(p, 'missing')).toBeUndefined()
  })
})

describe('geometry', () => {
  it('finds the centre of a polygon', () => {
    expect(centroid(square)).toEqual({ x: 300, y: 300 })
  })

  it('tells inside from outside', () => {
    expect(pointInPolygon({ x: 300, y: 300 }, square)).toBe(true)
    expect(pointInPolygon({ x: 600, y: 300 }, square)).toBe(false)
  })

  it('flags a bed that pokes outside the garden', () => {
    const inside = addBed(garden, 'a', [{ x: 150, y: 150 }, { x: 300, y: 150 }, { x: 300, y: 300 }], true)
    const outside = addBed(garden, 'b', [{ x: 150, y: 150 }, { x: 700, y: 150 }, { x: 300, y: 300 }], true)
    expect(bedOutsideGarden(inside.beds[0], garden.outline)).toBe(false)
    expect(bedOutsideGarden(outside.beds[0], garden.outline)).toBe(true)
  })
})
