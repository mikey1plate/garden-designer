import { describe, expect, it } from 'vitest'
import { dist } from './outline'
import { scaleFromEdge } from './scale'
import { MIN_GRID_PX, gridStepFor, refsForDraggedCorner, refsForNewCorner, snapPoint, snapShape, type SnapContext } from './snap'

const base: SnapContext = { unit: 1, corners: [], edges: [], refs: [] }
const ctx = (over: Partial<SnapContext>): SnapContext => ({ ...base, ...over })

describe('priority', () => {
  const corner = { x: 500, y: 500 }
  const edge: [typeof corner, typeof corner] = [{ x: 0, y: 505 }, { x: 1000, y: 505 }]

  it('prefers a corner over an edge, a line and the grid when all are in range', () => {
    const s = snapPoint({ x: 503, y: 503 }, ctx({
      corners: [corner], edges: [edge], gridStep: 50, refs: [{ at: { x: 400, y: 503 } }],
    }))!
    expect(s.kind).toBe('corner')
    expect(s.point).toEqual(corner)
  })

  it('then an edge over a line and the grid', () => {
    const s = snapPoint({ x: 600, y: 502 }, ctx({ edges: [edge], gridStep: 50, refs: [{ at: { x: 100, y: 502 } }] }))!
    expect(s.kind).toBe('edge')
    expect(s.point).toEqual({ x: 600, y: 505 })
  })

  it('then a level line over the grid', () => {
    const s = snapPoint({ x: 603, y: 304 }, ctx({ gridStep: 50, refs: [{ at: { x: 100, y: 300 } }] }))!
    expect(s.kind).toBe('level')
  })

  it('and the grid last', () => {
    const s = snapPoint({ x: 303, y: 198 }, ctx({ gridStep: 50 }))!
    expect(s).toMatchObject({ kind: 'grid', point: { x: 300, y: 200 } })
  })

  it('does nothing when nothing is in range', () => {
    expect(snapPoint({ x: 333, y: 217 }, ctx({ corners: [corner], edges: [edge], gridStep: 50 }))).toBeNull()
  })
})

describe('tolerance is in screen pixels', () => {
  const corners = [{ x: 500, y: 500 }]
  it('snaps the same plan distance when zoomed out but not when zoomed in', () => {
    const p = { x: 508, y: 500 } // 8 plan units away
    expect(snapPoint(p, ctx({ corners, unit: 1 }))?.kind).toBe('corner') // 8 px
    expect(snapPoint(p, ctx({ corners, unit: 0.1 }))).toBeNull() // 80 px
  })

  it('keeps snapping at a few pixels when zoomed far in', () => {
    expect(snapPoint({ x: 500.9, y: 500 }, ctx({ corners, unit: 0.1 }))?.kind).toBe('corner') // 9 px
  })
})

describe('level, upright and square', () => {
  const ref = { at: { x: 100, y: 100 } }

  it('lines up level with a corner, with a guide back to it', () => {
    const s = snapPoint({ x: 400, y: 104 }, ctx({ refs: [ref] }))!
    expect(s).toMatchObject({ kind: 'level', label: 'Level', point: { x: 400, y: 100 } })
    expect(s.guides).toEqual([{ kind: 'level', from: ref.at, to: { x: 400, y: 100 } }])
  })

  it('lines up upright with a corner', () => {
    expect(snapPoint({ x: 104, y: 400 }, ctx({ refs: [ref] }))).toMatchObject({ kind: 'upright', label: 'Upright', point: { x: 100, y: 400 } })
  })

  it('gets both from two references, as when closing a rectangle', () => {
    const s = snapPoint({ x: 104, y: 497 }, ctx({ refs: [{ at: { x: 500, y: 500 } }, ref] }))!
    expect(s.point).toEqual({ x: 100, y: 500 })
    expect(s.label).toBe('Level and upright')
    expect(s.guides).toHaveLength(2)
  })

  it('lets the free direction sit on the grid once one direction is pinned', () => {
    const s = snapPoint({ x: 398, y: 104 }, ctx({ refs: [ref], gridStep: 50 }))!
    expect(s.point).toEqual({ x: 400, y: 100 })
  })

  it('ignores lines too close to the reference corner', () => {
    expect(snapPoint({ x: 105, y: 104 }, ctx({ refs: [ref] }))).toBeNull()
  })

  it('snaps to a right angle with the previous edge, in any direction', () => {
    // previous edge runs along the diagonal (0,0)->(100,100); the right angle at (100,100) heads toward (-1, 1)
    const r = { at: { x: 100, y: 100 }, before: { x: 0, y: 0 } }
    const s = snapPoint({ x: 30, y: 172 }, ctx({ refs: [r] }))!
    expect(s.kind).toBe('square')
    expect(s.label).toBe('Square')
    expect(s.point.x + s.point.y).toBeCloseTo(200, 6) // on the perpendicular x + y = 200
  })

  it('prefers level or upright to a right angle', () => {
    const r = { at: { x: 100, y: 100 }, before: { x: 0, y: 100 } } // right angle here is straight down (upright)
    expect(snapPoint({ x: 104, y: 300 }, ctx({ refs: [r] }))?.kind).toBe('upright')
  })

  it('never lands on a reference corner', () => {
    expect(snapPoint({ x: 101, y: 99 }, ctx({ corners: [{ x: 100, y: 100 }], refs: [ref] }))).toBeNull()
  })
})

describe('references', () => {
  const pts = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }]

  it('uses the last corner, its previous edge and the first corner for a new corner', () => {
    expect(refsForNewCorner([])).toEqual([])
    expect(refsForNewCorner([pts[0]])).toEqual([{ at: pts[0], before: undefined }])
    expect(refsForNewCorner(pts.slice(0, 3))).toEqual([{ at: pts[2], before: pts[1] }, { at: pts[0] }])
  })

  it('uses both neighbours, wrapping around, for a dragged corner', () => {
    expect(refsForDraggedCorner(pts, 0)).toEqual([{ at: pts[3], before: pts[2] }, { at: pts[1], before: pts[2] }])
    expect(refsForDraggedCorner(pts, 3)).toEqual([{ at: pts[2], before: pts[1] }, { at: pts[0], before: pts[1] }])
    expect(dist(refsForDraggedCorner(pts, 2)[0].at, pts[1])).toBe(0)
  })
})

describe('gridStepFor', () => {
  it('halves the plan grid as you zoom in, never below the minimum on screen', () => {
    expect(gridStepFor(1.3)).toBe(50)
    expect(gridStepFor(0.14)).toBeCloseTo(6.25, 6) // 10x zoom
    for (const u of [2, 1, 0.5, 0.2, 0.1]) expect(gridStepFor(u) / u).toBeGreaterThanOrEqual(MIN_GRID_PX)
  })

  it('uses round metric steps once scaled', () => {
    const metric = scaleFromEdge({ x: 0, y: 0 }, { x: 600, y: 0 }, 12, 'm') // 0.02 m per unit
    expect(gridStepFor(1.2, metric) * 0.02).toBeCloseTo(1, 9) // ~34 px minimum: 1 m is the first step that clears it
    expect(gridStepFor(0.14, metric) * 0.02).toBeCloseTo(0.1, 9)
  })

  it('uses round feet and inches in feet', () => {
    const feet = scaleFromEdge({ x: 0, y: 0 }, { x: 600, y: 0 }, 40, 'ft')
    const mpu = feet.metresPerUnit
    expect((gridStepFor(1.2, feet) * mpu) / 0.3048).toBeCloseTo(5, 9)
    expect((gridStepFor(0.14, feet) * mpu) / 0.3048).toBeCloseTo(0.5, 9) // 6 inches
  })

  it('never goes below the minimum spacing on screen, in any unit', () => {
    const metric = scaleFromEdge({ x: 0, y: 0 }, { x: 600, y: 0 }, 12, 'm')
    for (const u of [3, 1.2, 0.6, 0.3, 0.14, 0.05]) expect(gridStepFor(u, metric) / u).toBeGreaterThanOrEqual(MIN_GRID_PX)
  })
})

describe('snapShape', () => {
  const square = [{ x: 100, y: 100 }, { x: 300, y: 100 }, { x: 300, y: 300 }, { x: 100, y: 300 }]
  const moved = (pts: typeof square, dx: number, dy: number) => pts.map((p) => ({ x: p.x + dx, y: p.y + dy }))

  it('moves the whole shape onto another shape corner without bending it', () => {
    const near = moved(square, 305, 103) // its top-left corner lands 5 and 3 units from (400, 200)
    const r = snapShape(near, ctx({ corners: [{ x: 400, y: 200 }] }))
    expect(r.snap?.kind).toBe('corner')
    expect(r.points[0]).toEqual({ x: 400, y: 200 })
    r.points.forEach((p, i) => { expect(dist(p, r.points[(i + 1) % 4])).toBeCloseTo(200, 9) }) // sides unchanged
    expect(r.points[2]).toEqual({ x: 600, y: 400 })
  })

  it('prefers a corner to an edge to the grid, even when the grid point is closer', () => {
    const near = moved(square, 301, 101) // its top-left corner (401, 201) is 1.4 from the grid point (400, 200) but 6.7 from the other shape corner
    const r = snapShape(near, ctx({ corners: [{ x: 407, y: 204 }], gridStep: 50 }))
    expect(r.snap?.kind).toBe('corner')
    expect(r.points[0]).toEqual({ x: 407, y: 204 })
  })

  it('falls back to the grid and lands the nearest corner on a grid point', () => {
    const r = snapShape(moved(square, 203, 198), ctx({ gridStep: 50 }))
    expect(r.snap?.kind).toBe('grid')
    expect(r.points[0]).toEqual({ x: 300, y: 300 })
    expect(r.points[2]).toEqual({ x: 500, y: 500 })
  })

  it('does nothing when no snap is in range', () => {
    const far = moved(square, 237, 219)
    const r = snapShape(far, ctx({ corners: [{ x: 900, y: 900 }], gridStep: 50 }))
    expect(r.snap).toBeNull()
    expect(r.points).toBe(far)
  })
})
