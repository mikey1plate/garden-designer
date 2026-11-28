// Turns a freehand sketch into a clean shape when it clearly is one: a rectangle or square, a circle or
// oval, or a polygon with straight sides. Anything else keeps the plain simplified outline from
// outline.ts, exactly as before. Everything is pure; thresholds are constants calibrated by the tests.

import { canClose, clampToPlan, dist, fromStroke, type Outline, type Pt } from './outline'

export type ShapeKind = 'rectangle' | 'square' | 'circle' | 'oval' | 'triangle' | 'polygon'
export type Recognised = {
  outline: Outline // the cleaned shape, or the same as `sketch` when nothing was recognised
  sketch: Outline // the hand-drawn outline, simplified: what "Keep my sketch" goes back to
  kind: ShapeKind | null
}

const LOOP_POINTS = 64
const CLOSED_GAP = 0.15 // the stroke's end must be this close to its start, as a share of its length
const RECT_MAX_ERR = 0.03 // mean distance to the box outline relative to its size
const RECT_CORNER_REACH = 0.15 // every box corner needs sketch points this close, relative to the shorter side
const ELLIPSE_MAX_ERR = 0.05 // mean distance of the sketch from the fitted ellipse
const CIRCLE_RATIO = 1.12 // axes within this of each other make a circle
const SQUARE_RATIO = 0.1 // sides within this share of each other make a square
const LEVEL_DEG = 10 // a box or ellipse tilted less than this is made level
const EDGE_LEVEL_DEG = 8 // a polygon edge within this of level or upright is made exactly so
const MERGE_TURN_DEG = 8 // corners that turn less than this are not corners
const MIN_TURN_DEG = 25 // a bend gentler than this is wobble on a straight edge, or a curve; it is dropped, then the fit decides
const POLY_MAX_ERR = 0.03 // mean distance of the sketch from the straight-sided polygon, relative to its size
const MAX_CORNERS = 8 // a hand-drawn polygon rarely has more; a curve cut into pieces needs many more
export const ELLIPSE_CORNERS = 32 // an ellipse is stored as this many corners, one on each axis

const rad = (deg: number) => (deg * Math.PI) / 180
const deg = (r: number) => (r * 180) / Math.PI

function pathLength(pts: Pt[]) {
  let n = 0
  for (let i = 1; i < pts.length; i++) n += dist(pts[i - 1], pts[i])
  return n
}

/** Evenly spaced points around the closed loop made by the stroke and the gap back to its start. */
export function resampleLoop(stroke: Pt[], n: number): Pt[] {
  const loop = [...stroke, stroke[0]]
  const lens = loop.slice(1).map((p, i) => dist(loop[i], p))
  const total = lens.reduce((a, b) => a + b, 0)
  const out: Pt[] = []
  let i = 0, acc = 0
  for (let k = 0; k < n; k++) {
    const target = (k * total) / n
    while (i < lens.length - 1 && acc + lens[i] < target) acc += lens[i++]
    const t = lens[i] ? (target - acc) / lens[i] : 0
    out.push({ x: loop[i].x + (loop[i + 1].x - loop[i].x) * t, y: loop[i].y + (loop[i + 1].y - loop[i].y) * t })
  }
  return out
}

// ---- rectangle --------------------------------------------------------------------------------

type Box = { theta: number; minU: number; maxU: number; minV: number; maxV: number }

function boxAt(pts: Pt[], theta: number): Box {
  const c = Math.cos(theta), s = Math.sin(theta)
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity
  for (const p of pts) {
    const u = p.x * c + p.y * s, v = -p.x * s + p.y * c
    minU = Math.min(minU, u); maxU = Math.max(maxU, u); minV = Math.min(minV, v); maxV = Math.max(maxV, v)
  }
  return { theta, minU, maxU, minV, maxV }
}
const boxArea = (b: Box) => (b.maxU - b.minU) * (b.maxV - b.minV)
const fromUV = (b: Box, u: number, v: number): Pt => ({ x: u * Math.cos(b.theta) - v * Math.sin(b.theta), y: u * Math.sin(b.theta) + v * Math.cos(b.theta) })

function fitRectangle(loop: Pt[]): { points: Pt[]; kind: 'rectangle' | 'square'; err: number } | null {
  // Smallest box around the loop: sweep the angle, then refine.
  let best = boxAt(loop, 0)
  for (let d = 2; d < 90; d += 2) { const b = boxAt(loop, rad(d)); if (boxArea(b) < boxArea(best)) best = b }
  const centre = deg(best.theta)
  for (let d = centre - 1.5; d <= centre + 1.5; d += 0.5) { const b = boxAt(loop, rad(d)); if (boxArea(b) < boxArea(best)) best = b }
  const box = best
  const w = box.maxU - box.minU, h = box.maxV - box.minV
  if (w < 1 || h < 1) return null
  // Fit is judged against the box that really fits the sketch, before any levelling of the result.
  const c = Math.cos(box.theta), s = Math.sin(box.theta)
  let sum = 0
  for (const p of loop) {
    const u = p.x * c + p.y * s, v = -p.x * s + p.y * c
    sum += Math.max(0, Math.min(u - box.minU, box.maxU - u, v - box.minV, box.maxV - v))
  }
  const err = sum / loop.length / Math.sqrt(w * h)
  const corners = [fromUV(box, box.minU, box.minV), fromUV(box, box.maxU, box.minV), fromUV(box, box.maxU, box.maxV), fromUV(box, box.minU, box.maxV)]
  // A circle fits a box closely along its sides but never reaches its corners; require the sketch to get there.
  if (corners.some((k) => Math.min(...loop.map((p) => dist(p, k))) > RECT_CORNER_REACH * Math.min(w, h))) return null

  // The result: the same centre and size, tilted as drawn unless it is within a few degrees of level.
  const tilt = ((deg(box.theta) % 90) + 90) % 90
  const mid = fromUV(box, (box.minU + box.maxU) / 2, (box.minV + box.maxV) / 2)
  const square = Math.abs(w - h) / Math.max(w, h) <= SQUARE_RATIO
  let width = square ? (w + h) / 2 : w, height = square ? (w + h) / 2 : h
  let theta = box.theta
  if (tilt < LEVEL_DEG || tilt > 90 - LEVEL_DEG) {
    if (tilt > 90 - LEVEL_DEG) [width, height] = [height, width] // the long side was nearly upright
    theta = 0
  }
  const out: Box = { theta, minU: 0, maxU: width, minV: 0, maxV: height }
  const origin = { x: mid.x - (width / 2) * Math.cos(theta) + (height / 2) * Math.sin(theta), y: mid.y - (width / 2) * Math.sin(theta) - (height / 2) * Math.cos(theta) }
  const at = (u: number, v: number): Pt => { const q = fromUV(out, u, v); return { x: origin.x + q.x, y: origin.y + q.y } }
  return { points: [at(0, 0), at(width, 0), at(width, height), at(0, height)], kind: square ? 'square' : 'rectangle', err }
}

// ---- ellipse ----------------------------------------------------------------------------------

function fitEllipse(loop: Pt[]): { points: Pt[]; kind: 'circle' | 'oval'; err: number } | null {
  const n = loop.length
  const cx = loop.reduce((a, p) => a + p.x, 0) / n, cy = loop.reduce((a, p) => a + p.y, 0) / n
  let sxx = 0, syy = 0, sxy = 0
  for (const p of loop) { sxx += (p.x - cx) ** 2; syy += (p.y - cy) ** 2; sxy += (p.x - cx) * (p.y - cy) }
  let theta = 0.5 * Math.atan2(2 * sxy, sxx - syy)
  const c = Math.cos(theta), s = Math.sin(theta)
  const uv = loop.map((p) => ({ u: (p.x - cx) * c + (p.y - cy) * s, v: -(p.x - cx) * s + (p.y - cy) * c }))
  let a = Math.max(...uv.map((q) => Math.abs(q.u))), b = Math.max(...uv.map((q) => Math.abs(q.v)))
  if (a < 1 || b < 1) return null
  // Extents overshoot a wobbly curve; scale the axes so the average point sits exactly on the ellipse.
  const radii = uv.map((q) => Math.hypot(q.u / a, q.v / b))
  const mean = radii.reduce((x, y) => x + y, 0) / n
  a *= mean; b *= mean
  const err = radii.reduce((x, r) => x + Math.abs(r / mean - 1), 0) / n

  const circle = Math.max(a, b) / Math.min(a, b) <= CIRCLE_RATIO
  if (circle) { a = b = (a + b) / 2; theta = 0 } else {
    let t = deg(theta) // keep in (-90, 90]
    if (Math.abs(t) >= 90 - LEVEL_DEG) { [a, b] = [b, a]; t = 0 } else if (Math.abs(t) <= LEVEL_DEG) t = 0
    theta = rad(t)
  }
  const points: Pt[] = []
  for (let k = 0; k < ELLIPSE_CORNERS; k++) {
    const t = (2 * Math.PI * k) / ELLIPSE_CORNERS
    points.push({
      x: cx + a * Math.cos(t) * Math.cos(theta) - b * Math.sin(t) * Math.sin(theta),
      y: cy + a * Math.cos(t) * Math.sin(theta) + b * Math.sin(t) * Math.cos(theta),
    })
  }
  return { points, kind: circle ? 'circle' : 'oval', err }
}

// ---- polygon ----------------------------------------------------------------------------------

const turnDeg = (a: Pt, b: Pt, c: Pt) => {
  const x1 = b.x - a.x, y1 = b.y - a.y, x2 = c.x - b.x, y2 = c.y - b.y
  return deg(Math.abs(Math.atan2(x1 * y2 - y1 * x2, x1 * x2 + y1 * y2)))
}

/** Drops the gentlest corner again and again until every remaining bend is at least `minTurn` degrees. */
function dropGentleCorners(pts: Pt[], minTurn: number): Pt[] {
  const out = [...pts]
  for (;;) {
    if (out.length <= 3) return out
    let gentlest = -1, least = minTurn
    out.forEach((p, i) => {
      const t = turnDeg(out[(i + out.length - 1) % out.length], p, out[(i + 1) % out.length])
      if (t < least) { least = t; gentlest = i }
    })
    if (gentlest < 0) return out
    out.splice(gentlest, 1)
  }
}

/** Makes edges within a few degrees of level or upright exactly so, which also squares up an L-shape's corners. */
function straighten(pts: Pt[]): Pt[] | null {
  const n = pts.length
  const ux = pts.map((_, i) => i), uy = pts.map((_, i) => i)
  const find = (u: number[], i: number): number => (u[i] === i ? i : (u[i] = find(u, u[i])))
  const tan = Math.tan(rad(EDGE_LEVEL_DEG))
  pts.forEach((a, i) => {
    const j = (i + 1) % n, b = pts[j]
    const dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y)
    if (dy <= tan * dx) uy[find(uy, i)] = find(uy, j) // level: the two corners share a y
    else if (dx <= tan * dy) ux[find(ux, i)] = find(ux, j) // upright: they share an x
  })
  const mean = (u: number[], axis: 'x' | 'y') => {
    const sums = new Map<number, [number, number]>()
    pts.forEach((p, i) => { const r = find(u, i), e = sums.get(r) ?? [0, 0]; sums.set(r, [e[0] + p[axis], e[1] + 1]) })
    return (i: number) => { const [s, c] = sums.get(find(u, i))!; return s / c }
  }
  const mx = mean(ux, 'x'), my = mean(uy, 'y')
  const out = pts.map((_, i) => ({ x: mx(i), y: my(i) }))
  const signed = (q: Pt[]) => q.reduce((a, p, i) => a + (p.x * q[(i + 1) % q.length].y - q[(i + 1) % q.length].x * p.y), 0) / 2
  const before = signed(pts), after = signed(out)
  // Straightening must not collapse an edge, flip the shape or change its size much; otherwise leave it alone.
  if (out.some((p, i) => dist(p, out[(i + 1) % n]) < 1) || Math.sign(before) !== Math.sign(after) || after / before < 0.6 || after / before > 1.6) return null
  return out
}

function distToSegment(p: Pt, a: Pt, b: Pt) {
  const dx = b.x - a.x, dy = b.y - a.y, len2 = dx * dx + dy * dy
  const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

function fitPolygon(corners: Pt[], loop: Pt[]): { points: Pt[]; kind: 'triangle' | 'polygon' } | null {
  // Strip wobble: bends under 8 degrees are not corners, then bends under 25 are dropped one by one.
  const pts = dropGentleCorners(dropGentleCorners(corners, MERGE_TURN_DEG), MIN_TURN_DEG)
  if (pts.length < 3 || pts.length > MAX_CORNERS) return null
  // A curve cut into short pieces gets through the steps above but then follows the sketch badly.
  const size = Math.sqrt(Math.abs(pts.reduce((a, p, i) => a + (p.x * pts[(i + 1) % pts.length].y - pts[(i + 1) % pts.length].x * p.y), 0) / 2))
  const err = loop.reduce((sum, p) => sum + Math.min(...pts.map((q, i) => distToSegment(p, q, pts[(i + 1) % pts.length]))), 0) / loop.length / size
  if (!(err <= POLY_MAX_ERR)) return null
  const points = straighten(pts) ?? pts
  return { points, kind: points.length === 3 ? 'triangle' : 'polygon' }
}

// ---- entry point ------------------------------------------------------------------------------

/**
 * The cleaned shape for a freehand stroke, with the plain sketch kept for "Keep my sketch", or null when the
 * stroke is too small to be a shape. `epsilon` is how much wobble to ignore, in plan units.
 */
export function shapeFromStroke(stroke: Pt[], epsilon: number): Recognised | null {
  const sketch = fromStroke(stroke, epsilon)
  if (!sketch) return null
  const none: Recognised = { outline: sketch, sketch, kind: null }
  const length = pathLength(stroke)
  if (!length || dist(stroke[0], stroke[stroke.length - 1]) > CLOSED_GAP * length) return none // an open stroke is not a closed shape

  const loop = resampleLoop(stroke.map(clampToPlan), LOOP_POINTS)
  const rect = fitRectangle(loop), ellipse = fitEllipse(loop)
  const rectOk = rect && rect.err <= RECT_MAX_ERR ? rect : null
  const ellipseOk = ellipse && ellipse.err <= ELLIPSE_MAX_ERR ? ellipse : null
  let found: { points: Pt[]; kind: ShapeKind } | null
  if (rectOk && (!ellipseOk || rectOk.err / RECT_MAX_ERR <= ellipseOk.err / ELLIPSE_MAX_ERR)) found = rectOk
  else if (ellipseOk) found = ellipseOk
  else found = fitPolygon(sketch.points, loop)
  if (!found) return none

  const points = found.points.map(clampToPlan)
  if (!canClose(points)) return none
  return { outline: { points, closed: true }, sketch, kind: found.kind }
}

const ARTICLE: Record<ShapeKind, string> = {
  rectangle: 'a rectangle', square: 'a square', circle: 'a circle', oval: 'an oval', triangle: 'a triangle', polygon: 'a shape with straight sides',
}
export const kindPhrase = (k: ShapeKind) => ARTICLE[k]
