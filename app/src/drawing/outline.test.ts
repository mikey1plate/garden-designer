import { describe, expect, it } from 'vitest'
import { EMPTY, type History, addCorner, canClose, close, commit, commitFrom, fromStroke, insertVertex, moveVertex, simplify, undo, type Pt } from './outline'

const square: Pt[] = [{ x: 100, y: 100 }, { x: 400, y: 100 }, { x: 400, y: 400 }, { x: 100, y: 400 }]

describe('corners', () => {
  it('only closes a shape with three corners and real area', () => {
    expect(canClose(square.slice(0, 2))).toBe(false)
    expect(canClose([{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 5 }])).toBe(false)
    expect(canClose(square)).toBe(true)
  })

  it('keeps corners inside the plan', () => {
    expect(addCorner(EMPTY, { x: -20, y: 1200 }).points[0]).toEqual({ x: 0, y: 1000 })
  })

  it('moves and inserts corners without touching the others', () => {
    const o = close({ points: square, closed: false })
    expect(moveVertex(o, 1, { x: 450, y: 90 }).points).toEqual([square[0], { x: 450, y: 90 }, square[2], square[3]])
    expect(insertVertex(o, 3, { x: 100, y: 250 }).points).toEqual([...square, { x: 100, y: 250 }])
  })
})

describe('freehand', () => {
  it('collapses a wobbly stroke around a square to its four corners', () => {
    const stroke: Pt[] = []
    for (let i = 0; i <= 300; i += 10) stroke.push({ x: 100 + i, y: 100 + (i % 20 ? 2 : -2) })
    for (let i = 0; i <= 300; i += 10) stroke.push({ x: 400, y: 100 + i })
    for (let i = 0; i <= 300; i += 10) stroke.push({ x: 400 - i, y: 400 })
    for (let i = 0; i <= 300; i += 10) stroke.push({ x: 100, y: 400 - i })
    const o = fromStroke(stroke)!
    expect(o.closed).toBe(true)
    expect(o.points).toHaveLength(4)
  })

  it('rejects a tiny scribble', () => {
    expect(fromStroke([{ x: 10, y: 10 }, { x: 14, y: 12 }, { x: 11, y: 15 }])).toBeNull()
  })

  it('leaves straight lines as their two ends', () => {
    expect(simplify([{ x: 0, y: 0 }, { x: 5, y: 1 }, { x: 10, y: 0 }], 2)).toEqual([{ x: 0, y: 0 }, { x: 10, y: 0 }])
  })
})

describe('history', () => {
  it('undoes one change at a time and stops at the start', () => {
    let h: History = { past: [], present: EMPTY }
    h = commit(h, addCorner(h.present, square[0]))
    h = commit(h, addCorner(h.present, square[1]))
    h = undo(h)
    expect(h.present.points).toEqual([square[0]])
    h = undo(undo(h))
    expect(h.present).toEqual(EMPTY)
  })

  it('records a drag as a single step back to where it started', () => {
    const start = close({ points: square, closed: false })
    const h = commitFrom({ past: [], present: moveVertex(start, 0, { x: 50, y: 50 }) }, start, moveVertex(start, 0, { x: 60, y: 60 }))
    expect(undo(h).present).toEqual(start)
  })
})
