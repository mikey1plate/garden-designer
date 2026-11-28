import { describe, expect, it } from 'vitest'
import { EMPTY_PLAN, addBed, addPlanting, bedAt, plantingsIn, removePlanting, updatePlanting, bedOutsideGarden, centroid, findBed, getShape, pointInPolygon, removeBed, setShape, updateBed, type Plan } from './plan'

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

  it('counts corners lying on the outline as inside, as with a bed that is the whole garden', () => {
    const whole = addBed(garden, 'w', square, true).beds[0]
    expect(bedOutsideGarden(whole, garden.outline)).toBe(false)
    const touching = addBed(garden, 't', [{ x: 100, y: 300 }, { x: 250, y: 100 }, { x: 250, y: 300 }], true).beds[0] // a corner on the left edge, one on the top edge
    expect(bedOutsideGarden(touching, garden.outline)).toBe(false)
    const justOut = addBed(garden, 'o', [{ x: 98, y: 300 }, { x: 250, y: 300 }, { x: 250, y: 400 }], true).beds[0]
    expect(bedOutsideGarden(justOut, garden.outline)).toBe(true)
  })
})

describe('plantings', () => {
  const twoBeds = addBed(addBed(garden, 'a', [{ x: 100, y: 100 }, { x: 300, y: 100 }, { x: 300, y: 300 }, { x: 100, y: 300 }], true),
    'b', [{ x: 200, y: 200 }, { x: 450, y: 200 }, { x: 450, y: 450 }, { x: 200, y: 450 }], true)

  it('works out the bed a plant stands in, with later beds on top', () => {
    expect(bedAt(twoBeds, { x: 150, y: 150 })?.id).toBe('a')
    expect(bedAt(twoBeds, { x: 250, y: 250 })?.id).toBe('b')
    expect(bedAt(twoBeds, { x: 480, y: 480 })).toBeUndefined()
  })

  it('adds, moves, swaps and removes plants', () => {
    let p = addPlanting(twoBeds, { id: 'p1', plantId: 'hosta-francee', x: 150, y: 150 })
    expect(plantingsIn(p, 'a').map((x) => x.id)).toEqual(['p1'])
    p = updatePlanting(p, 'p1', { x: 400, y: 400, plantId: 'astilbe-fanal' })
    expect(plantingsIn(p, 'a')).toEqual([])
    expect(plantingsIn(p, 'b')[0]).toMatchObject({ plantId: 'astilbe-fanal' })
    expect(removePlanting(p, 'p1').plantings).toEqual([])
  })

  it('removing a bed removes only the plants in it', () => {
    let p = addPlanting(twoBeds, { id: 'in-a', plantId: 'x', x: 150, y: 150 })
    p = addPlanting(p, { id: 'in-b', plantId: 'x', x: 400, y: 400 })
    expect(removeBed(p, 'a').plantings.map((x) => x.id)).toEqual(['in-b'])
  })
})
