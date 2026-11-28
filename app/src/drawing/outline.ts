// Garden outline geometry and undo history. Points live in a fixed 1000x1000 plan space so a
// plan looks the same on every screen; real-world units arrive with the scale step.

import type { Scale } from './scale'

export type Pt = { x: number; y: number }
// scale is absent until the gardener measures one edge; plans work without it.
export type Outline = { points: Pt[]; closed: boolean; scale?: Scale }
export type History<T = Outline> = { past: T[]; present: T }

export const PLAN_SIZE = 1000
export const EMPTY: Outline = { points: [], closed: false }

export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)
export const midpoint = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
export const clampToPlan = (p: Pt): Pt => ({
  x: Math.min(PLAN_SIZE, Math.max(0, p.x)),
  y: Math.min(PLAN_SIZE, Math.max(0, p.y)),
})

/** Shoelace area; sign depends on winding, so callers use the absolute value. */
export function area(points: Pt[]) {
  let a = 0
  for (let i = 0; i < points.length; i++) {
    const p = points[i], q = points[(i + 1) % points.length]
    a += p.x * q.y - q.x * p.y
  }
  return a / 2
}

// Smallest garden worth keeping: rejects accidental taps and scribbles.
export const MIN_AREA = 400

export const canClose = (points: Pt[]) => points.length >= 3 && Math.abs(area(points)) >= MIN_AREA

export const addCorner = (o: Outline, p: Pt): Outline => ({ ...o, points: [...o.points, clampToPlan(p)], closed: false })
export const close = (o: Outline): Outline => ({ ...o, closed: true })
export const moveVertex = (o: Outline, i: number, p: Pt): Outline => ({
  ...o,
  points: o.points.map((q, j) => (j === i ? clampToPlan(p) : q)),
})
/** Inserts a corner after index i (on the edge from i to i+1). */
export const insertVertex = (o: Outline, i: number, p: Pt): Outline => ({
  ...o,
  points: [...o.points.slice(0, i + 1), clampToPlan(p), ...o.points.slice(i + 1)],
})

function perpendicular(p: Pt, a: Pt, b: Pt) {
  const len = dist(a, b)
  if (len === 0) return dist(p, a)
  return Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / len
}

/** Ramer–Douglas–Peucker: turns a freehand stroke into a few clean corners. */
export function simplify(points: Pt[], epsilon: number): Pt[] {
  if (points.length < 3) return points
  let maxD = 0, index = 0
  const end = points.length - 1
  for (let i = 1; i < end; i++) {
    const d = perpendicular(points[i], points[0], points[end])
    if (d > maxD) { maxD = d; index = i }
  }
  if (maxD <= epsilon) return [points[0], points[end]]
  const left = simplify(points.slice(0, index + 1), epsilon)
  return [...left.slice(0, -1), ...simplify(points.slice(index), epsilon)]
}

/** Closed outline from a freehand stroke, or null when the stroke is too small to be a garden. */
export function fromStroke(stroke: Pt[], epsilon = 8): Outline | null {
  let pts = simplify(stroke.map(clampToPlan), epsilon)
  // The stroke usually ends near where it began; drop the duplicate closing corner.
  if (pts.length > 3 && dist(pts[0], pts[pts.length - 1]) < epsilon * 3) pts = pts.slice(0, -1)
  return canClose(pts) ? { points: pts, closed: true } : null
}

export const commit = <T,>(h: History<T>, next: T): History<T> => ({ past: [...h.past, h.present], present: next })
/** Records a change whose before-state was captured earlier (e.g. at the start of a drag). */
export const commitFrom = <T,>(h: History<T>, before: T, next: T): History<T> => ({ past: [...h.past, before], present: next })
export const undo = <T,>(h: History<T>): History<T> =>
  h.past.length ? { past: h.past.slice(0, -1), present: h.past[h.past.length - 1] } : h
