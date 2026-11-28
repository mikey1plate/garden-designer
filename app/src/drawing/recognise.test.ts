import { describe, expect, it } from 'vitest'
import { PLAN_SIZE, area, dist, fromStroke, type Pt } from './outline'
import { ELLIPSE_CORNERS, kindPhrase, resampleLoop, shapeFromStroke } from './recognise'

// ---- hand-drawn strokes: smooth wobble plus a little jitter, seeded so every run is the same ----------
function rng(seed: number) {
  let a = seed
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

/** Walks a closed outline at `step` spacing, stopping `gap` (a share of the length) short of the start, or past it if negative. */
function trace(corners: Pt[], step = 4, gap = 0.015): Pt[] {
  const edges = corners.map((c, i) => [c, corners[(i + 1) % corners.length]] as const)
  const total = edges.reduce((s, [a, b]) => s + dist(a, b), 0)
  const out: Pt[] = []
  let walked = 0
  for (let d = 0; d <= total * (1 - gap) + (gap < 0 ? 0 : 0); d += step) {
    let left = d
    for (const [a, b] of edges) {
      const len = dist(a, b)
      if (left <= len) { out.push({ x: a.x + ((b.x - a.x) * left) / len, y: a.y + ((b.y - a.y) * left) / len }); break }
      left -= len
    }
    walked = d
  }
  return walked >= 0 ? out : out
}

function wobble(pts: Pt[], amp: number, seed: number): Pt[] {
  const r = rng(seed)
  const p1 = r() * 6.28, p2 = r() * 6.28
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]
    const len = dist(a, b) || 1
    const nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len
    const t = i / pts.length
    const off = amp * (0.6 * Math.sin(6.28 * 3 * t + p1) + 0.4 * Math.sin(6.28 * 7 * t + p2)) + amp * 0.3 * (r() - 0.5)
    return { x: p.x + nx * off, y: p.y + ny * off }
  })
}

/** Rounds corners a little, as a hand does. */
function soften(pts: Pt[], passes = 2): Pt[] {
  let q = pts
  for (let k = 0; k < passes; k++) q = q.map((p, i) => ({ x: (q[Math.max(0, i - 1)].x + p.x + q[Math.min(q.length - 1, i + 1)].x) / 3, y: (q[Math.max(0, i - 1)].y + p.y + q[Math.min(q.length - 1, i + 1)].y) / 3 }))
  return q
}

const hand = (corners: Pt[], seed = 1, amp = 5) => soften(wobble(trace(corners), amp, seed))
const rect = (x: number, y: number, w: number, h: number): Pt[] => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }]
const rotate = (pts: Pt[], deg: number, about: Pt): Pt[] => {
  const c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180)
  return pts.map((p) => ({ x: about.x + (p.x - about.x) * c - (p.y - about.y) * s, y: about.y + (p.x - about.x) * s + (p.y - about.y) * c }))
}
function ellipseStroke(cx: number, cy: number, a: number, b: number, deg = 0, seed = 2, amp = 4, steps = 160): Pt[] {
  const pts: Pt[] = []
  for (let k = 0; k < steps * 0.985; k++) { const t = (2 * Math.PI * k) / steps; pts.push({ x: cx + a * Math.cos(t), y: cy + b * Math.sin(t) }) }
  return soften(wobble(rotate(pts, deg, { x: cx, y: cy }), amp, seed))
}

const EPS = 12
const edgeAngle = (a: Pt, b: Pt) => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
const cornerAngles = (pts: Pt[]) => pts.map((p, i) => {
  const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length]
  const v1 = { x: a.x - p.x, y: a.y - p.y }, v2 = { x: b.x - p.x, y: b.y - p.y }
  return (Math.acos((v1.x * v2.x + v1.y * v2.y) / (Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y))) * 180) / Math.PI
})

describe('rectangles and squares', () => {
  it('cleans a wobbly rectangle into a level one with exact corners', () => {
    const r = shapeFromStroke(hand(rect(200, 300, 300, 180)), EPS)!
    expect(r.kind).toBe('rectangle')
    const pts = r.outline.points
    expect(pts).toHaveLength(4)
    pts.forEach((p, i) => { const q = pts[(i + 1) % 4]; expect(p.x === q.x || p.y === q.y).toBe(true) }) // every edge level or upright
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y)
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(275)
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(325)
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(160)
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(200)
  })

  it('makes a square when the sides are within a tenth of each other', () => {
    const r = shapeFromStroke(hand(rect(300, 300, 230, 220), 3), EPS)!
    expect(r.kind).toBe('square')
    const [a, b, , d] = r.outline.points
    expect(dist(a, b)).toBeCloseTo(dist(a, d), 6)
  })

  it('keeps a rectangle tilted 30 degrees tilted, with true right angles', () => {
    const r = shapeFromStroke(hand(rotate(rect(300, 350, 300, 160), 30, { x: 450, y: 430 }), 4), EPS)!
    expect(r.kind).toBe('rectangle')
    cornerAngles(r.outline.points).forEach((a) => expect(a).toBeCloseTo(90, 4))
    const tilt = Math.abs(edgeAngle(r.outline.points[0], r.outline.points[1]))
    expect(tilt > 25 && tilt < 35 || (tilt > 55 && tilt < 65)).toBe(true)
  })

  it('makes a rectangle tilted only 5 degrees exactly level', () => {
    const r = shapeFromStroke(hand(rotate(rect(250, 300, 320, 170), 5, { x: 410, y: 385 }), 5), EPS)!
    expect(r.kind).toBe('rectangle')
    r.outline.points.forEach((p, i, all) => { const q = all[(i + 1) % 4]; expect(p.x === q.x || p.y === q.y).toBe(true) })
  })

  it('works for a loop drawn past its start as well as short of it', () => {
    const over = [...hand(rect(200, 300, 300, 180), 6), ...hand(rect(200, 300, 300, 180), 6).slice(0, 6)]
    expect(shapeFromStroke(over, EPS)!.kind).toBe('rectangle')
  })
})

describe('circles and ovals', () => {
  it('cleans a circle into a smooth 32-corner shape of the right size', () => {
    const r = shapeFromStroke(ellipseStroke(500, 450, 130, 130), EPS)!
    expect(r.kind).toBe('circle')
    expect(r.outline.points).toHaveLength(ELLIPSE_CORNERS)
    expect(Math.abs(area(r.outline.points))).toBeGreaterThan(Math.PI * 130 * 130 * 0.95)
    expect(Math.abs(area(r.outline.points))).toBeLessThan(Math.PI * 130 * 130 * 1.05)
    const cx = r.outline.points.reduce((s, p) => s + p.x, 0) / ELLIPSE_CORNERS
    expect(Math.abs(cx - 500)).toBeLessThan(8)
  })

  it('keeps an oval tilted 40 degrees, with the right area', () => {
    const r = shapeFromStroke(ellipseStroke(500, 450, 190, 100, 40, 7), EPS)!
    expect(r.kind).toBe('oval')
    expect(r.outline.points).toHaveLength(ELLIPSE_CORNERS)
    const expected = Math.PI * 190 * 100
    expect(Math.abs(area(r.outline.points))).toBeGreaterThan(expected * 0.94)
    expect(Math.abs(area(r.outline.points))).toBeLessThan(expected * 1.06)
  })

  it('puts a corner on each axis of a level oval', () => {
    const r = shapeFromStroke(ellipseStroke(500, 450, 200, 110, 3, 8), EPS)!
    const xs = r.outline.points.map((p) => p.x)
    expect(Math.min(...xs)).toBeCloseTo(r.outline.points[16].x, 6) // the leftmost corner is a real corner, not between two
    expect(r.outline.points[0].y).toBeCloseTo(r.outline.points[16].y, 6)
  })
})

describe('polygons', () => {
  it('cleans a triangle', () => {
    const r = shapeFromStroke(hand([{ x: 300, y: 600 }, { x: 600, y: 600 }, { x: 450, y: 340 }], 9), EPS)!
    expect(r.kind).toBe('triangle')
    expect(r.outline.points).toHaveLength(3)
  })

  it('makes a level L-shape exactly square', () => {
    const L = [{ x: 200, y: 200 }, { x: 350, y: 200 }, { x: 350, y: 380 }, { x: 560, y: 380 }, { x: 560, y: 520 }, { x: 200, y: 520 }]
    const r = shapeFromStroke(hand(L, 10, 4), EPS)!
    expect(r.kind).toBe('polygon')
    expect(r.outline.points).toHaveLength(6)
    r.outline.points.forEach((p, i, all) => { const q = all[(i + 1) % 6]; expect(p.x === q.x || p.y === q.y).toBe(true) })
    cornerAngles(r.outline.points).forEach((a) => expect(a).toBeCloseTo(90, 6))
  })

  it('does not turn a trapezoid into a rectangle', () => {
    const r = shapeFromStroke(hand([{ x: 250, y: 500 }, { x: 650, y: 500 }, { x: 560, y: 340 }, { x: 340, y: 340 }], 11), EPS)!
    expect(r.kind).toBe('polygon')
    expect(r.outline.points).toHaveLength(4)
  })
})

describe('what must stay as drawn', () => {
  const same = (r: ReturnType<typeof shapeFromStroke>) => { expect(r).not.toBeNull(); expect(r!.kind).toBeNull(); expect(r!.outline).toEqual(r!.sketch) }

  it('leaves a kidney-shaped bed alone', () => {
    const pts: Pt[] = []
    for (let k = 0; k < 200; k++) {
      const t = (2 * Math.PI * k) / 200
      const dent = 105 * Math.exp(-((t - Math.PI / 2) ** 2) / 0.12) + 40 * Math.exp(-((t - 0.3) ** 2) / 0.3)
      pts.push({ x: 500 + 220 * Math.cos(t), y: 450 + 150 * Math.sin(t) - dent * Math.sin(t) })
    }
    same(shapeFromStroke(soften(wobble(pts, 3, 12)), EPS))
  })

  it('leaves a scalloped border alone: edges that wiggle every few centimetres', () => {
    const base = trace(rect(250, 300, 320, 200))
    let along = 0
    const scalloped = base.map((p, i) => {
      if (i) along += dist(base[i - 1], p)
      const a = base[Math.max(0, i - 1)], b = base[Math.min(base.length - 1, i + 1)], len = dist(a, b) || 1
      const off = 14 * Math.sin((2 * Math.PI * along) / 90)
      return { x: p.x - ((b.y - a.y) / len) * off, y: p.y + ((b.x - a.x) / len) * off }
    })
    same(shapeFromStroke(scalloped, EPS))
  })

  it('still tidies a very sloppy rectangle: it is a shape, just a rough one', () => {
    const r = shapeFromStroke(wobble(trace(rect(250, 300, 320, 200)), 16, 13), EPS)!
    expect(r.kind === 'rectangle' || r.kind === 'polygon').toBe(true)
  })

  it('leaves a scribble alone', () => {
    const r = rng(14)
    let p = { x: 500, y: 450 }
    const scribble: Pt[] = []
    for (let k = 0; k < 120; k++) { p = { x: p.x + (r() - 0.5) * 70, y: p.y + (r() - 0.5) * 70 }; scribble.push(p) }
    const result = shapeFromStroke(scribble, EPS)
    if (result) expect(result.kind).toBeNull()
  })

  it('leaves an open arc alone, even though it is closed into a shape as before', () => {
    const arc: Pt[] = []
    for (let k = 0; k <= 60; k++) { const t = 0.4 + (k / 60) * 4.4; arc.push({ x: 500 + 200 * Math.cos(t), y: 450 + 200 * Math.sin(t) }) }
    same(shapeFromStroke(arc, EPS))
  })

  it('gives nothing for a loop too small to be a garden', () => {
    expect(shapeFromStroke([{ x: 10, y: 10 }, { x: 14, y: 12 }, { x: 11, y: 15 }], EPS)).toBeNull()
  })
})

describe('results', () => {
  it('keeps the hand-drawn outline, the same one fromStroke makes, for Keep my sketch', () => {
    const stroke = hand(rect(200, 300, 300, 180))
    const r = shapeFromStroke(stroke, EPS)!
    expect(r.sketch).toEqual(fromStroke(stroke, EPS))
    expect(r.outline).not.toEqual(r.sketch)
  })

  it('stays inside the plan even when drawn at its edge', () => {
    const r = shapeFromStroke(hand(rect(PLAN_SIZE - 200, PLAN_SIZE - 150, 260, 190), 15), EPS)!
    r.outline.points.forEach((p) => { expect(p.x).toBeLessThanOrEqual(PLAN_SIZE); expect(p.y).toBeLessThanOrEqual(PLAN_SIZE) })
  })

  it('resamples a loop into evenly spaced points', () => {
    const loop = resampleLoop(trace(rect(0, 0, 200, 100), 2, 0), 60)
    expect(loop).toHaveLength(60)
    const gaps = loop.map((p, i) => dist(p, loop[(i + 1) % 60]))
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(6) // corners cut a little off the arc length, nothing more
  })

  it('names what it recognised in plain words', () => {
    expect(kindPhrase('rectangle')).toBe('a rectangle')
    expect(kindPhrase('oval')).toBe('an oval')
    expect(kindPhrase('polygon')).toBe('a shape with straight sides')
  })
})
