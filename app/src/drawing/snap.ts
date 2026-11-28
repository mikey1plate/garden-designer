// Snapping for corners being drawn or dragged. Everything is pure and measured in screen pixels
// (times `unit`, plan units per pixel), so snapping feels the same at any zoom.
//
// Priority: existing corner, then point on an existing edge, then level / upright / square lines
// from the neighbouring corners, then the grid.

import { dist, type Pt } from './outline'
import { METRES_PER_FOOT, type Scale } from './scale'

export type SnapKind = 'corner' | 'edge' | 'level' | 'upright' | 'square' | 'grid'
export type Guide = { kind: SnapKind; from: Pt; to: Pt }
export type Snap = { point: Pt; kind: SnapKind; label: string; guides: Guide[] }

/** A corner already placed that the new one lines up with, and the corner before it (for right angles). */
export type Ref = { at: Pt; before?: Pt }

export type SnapContext = {
  unit: number // plan units per screen pixel
  corners: Pt[] // other shapes' corners
  edges: [Pt, Pt][] // other shapes' edges
  refs: Ref[]
  gridStep?: number // plan units; leave out to switch the grid off
}

export const CORNER_PX = 14
export const EDGE_PX = 12
export const LINE_PX = 10 // distance to a level, upright or square line
export const GRID_PX = 8
export const MIN_REF_PX = 12 // too close to the reference corner for a line to mean anything
export const MIN_GRID_PX = 28

function nearestOnSegment(p: Pt, a: Pt, b: Pt): Pt {
  const dx = b.x - a.x, dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0
  return { x: a.x + t * dx, y: a.y + t * dy }
}

export function snapPoint(p: Pt, ctx: SnapContext): Snap | null {
  const { unit, refs } = ctx
  // A snap must never land on a reference corner: that would make a zero-length edge.
  const clear = (q: Pt) => refs.every((r) => dist(q, r.at) > 2 * unit)
  const result = (point: Pt, kind: SnapKind, label: string, guides: Guide[] = []): Snap | null =>
    clear(point) ? { point, kind, label, guides } : null

  // 1. corners
  let best: Pt | null = null
  for (const c of ctx.corners) if (dist(p, c) <= CORNER_PX * unit && (!best || dist(p, c) < dist(p, best))) best = c
  const onCorner = best && result({ ...best }, 'corner', 'Corner')
  if (onCorner) return onCorner

  // 2. edges
  let onEdge: Pt | null = null
  for (const [a, b] of ctx.edges) {
    const q = nearestOnSegment(p, a, b)
    if (dist(p, q) <= EDGE_PX * unit && (!onEdge || dist(p, q) < dist(p, onEdge))) onEdge = q
  }
  const edge = onEdge && result(onEdge, 'edge', 'On edge')
  if (edge) return edge

  // 3. level / upright from any reference, each direction independent so a rectangle's last corner gets both
  const far = refs.filter((r) => dist(p, r.at) >= MIN_REF_PX * unit)
  const pick = (axis: 'x' | 'y') =>
    far.filter((r) => Math.abs(p[axis] - r.at[axis]) <= LINE_PX * unit)
      .sort((a, b) => Math.abs(p[axis] - a.at[axis]) - Math.abs(p[axis] - b.at[axis]))[0]
  const upright = pick('x'), level = pick('y')
  if (upright || level) {
    let point: Pt = { x: upright ? upright.at.x : p.x, y: level ? level.at.y : p.y }
    // One direction is pinned; the free one can still sit on a grid line, so measured lengths come out round.
    if (ctx.gridStep && !(upright && level)) {
      const g = Math.round((upright ? p.y : p.x) / ctx.gridStep) * ctx.gridStep
      if (Math.abs(g - (upright ? p.y : p.x)) <= GRID_PX * unit) point = upright ? { x: point.x, y: g } : { x: g, y: point.y }
    }
    const guides: Guide[] = []
    if (upright) guides.push({ kind: 'upright', from: upright.at, to: point })
    if (level) guides.push({ kind: 'level', from: level.at, to: point })
    const label = upright && level ? 'Level and upright' : level ? 'Level' : 'Upright'
    const aligned = result(point, level ? 'level' : 'upright', label, guides)
    if (aligned) return aligned
  }

  // 3b. right angle to the edge before a reference corner (only when nothing level or upright applied)
  let square: { point: Pt; from: Pt; off: number } | null = null
  for (const r of far) {
    if (!r.before) continue
    const ex = r.at.x - r.before.x, ey = r.at.y - r.before.y
    const len = Math.hypot(ex, ey)
    if (!len) continue
    const d = { x: -ey / len, y: ex / len } // unit vector at right angles to the edge
    const along = (p.x - r.at.x) * d.x + (p.y - r.at.y) * d.y
    const off = Math.abs((p.x - r.at.x) * d.y - (p.y - r.at.y) * d.x)
    if (Math.abs(along) >= MIN_REF_PX * unit && off <= LINE_PX * unit && (!square || off < square.off)) {
      square = { point: { x: r.at.x + d.x * along, y: r.at.y + d.y * along }, from: r.at, off }
    }
  }
  const squared = square && result(square.point, 'square', 'Square', [{ kind: 'square', from: square.from, to: square.point }])
  if (squared) return squared

  // 4. grid
  if (ctx.gridStep) {
    const g = { x: Math.round(p.x / ctx.gridStep) * ctx.gridStep, y: Math.round(p.y / ctx.gridStep) * ctx.gridStep }
    if (dist(p, g) <= GRID_PX * unit) return result(g, 'grid', 'Grid')
  }
  return null
}

/** References for a corner about to be added to a shape that is still open. */
export function refsForNewCorner(points: Pt[]): Ref[] {
  const n = points.length
  if (!n) return []
  const refs: Ref[] = [{ at: points[n - 1], before: points[n - 2] }]
  if (n >= 2) refs.push({ at: points[0] }) // lets the last corner of a rectangle line up with the first
  return refs
}

/** References for dragging corner `i` of a closed shape: its two neighbours and the edges beyond them. */
export function refsForDraggedCorner(points: Pt[], i: number): Ref[] {
  const n = points.length
  if (n < 2) return []
  const prev = (k: number) => points[(i - k + 2 * n) % n]
  const next = (k: number) => points[(i + k) % n]
  if (n === 2) return [{ at: prev(1) }]
  return [{ at: prev(1), before: prev(2) }, { at: next(1), before: next(2) }]
}

const METRIC_STEPS_M = [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 50, 100]
const IMPERIAL_STEPS_FT = [1 / 12, 0.5, 1, 2, 5, 10, 20, 50, 100, 200] // 1 in, 6 in, 1 ft ...

/**
 * Grid spacing in plan units: round real-world steps once the plan has a scale, otherwise the plan
 * grid halved or doubled from 50. Always at least MIN_GRID_PX apart on screen, and the grid dots use the
 * same value, so the dots drawn are the points that snap.
 */
export function gridStepFor(unit: number, scale?: Scale): number {
  const minPlan = MIN_GRID_PX * unit
  if (!scale) {
    let s = 50
    while (s < minPlan) s *= 2
    while (s / 2 >= minPlan) s /= 2
    return s
  }
  const steps = (scale.unit === 'ft' ? IMPERIAL_STEPS_FT.map((f) => f * METRES_PER_FOOT) : METRIC_STEPS_M).map((m) => m / scale.metresPerUnit)
  return steps.find((s) => s >= minPlan) ?? steps[steps.length - 1]
}

const RANK: Record<SnapKind, number> = { corner: 0, edge: 1, level: 2, upright: 2, square: 2, grid: 3 }

/**
 * Moves a whole shape, never bending it, by the best snap among its corners: onto another shape's corner,
 * else onto an edge, else onto a grid point. Returns the shape unmoved when nothing is in range.
 */
export function snapShape(points: Pt[], ctx: SnapContext): { points: Pt[]; snap: Snap | null } {
  let best: { delta: Pt; snap: Snap; d: number } | null = null
  for (const q of points) {
    const snap = snapPoint(q, { ...ctx, refs: [] }) // alignment lines need a reference corner, which a whole shape does not have
    if (!snap) continue
    const d = dist(q, snap.point)
    if (!best || RANK[snap.kind] < RANK[best.snap.kind] || (RANK[snap.kind] === RANK[best.snap.kind] && d < best.d)) {
      best = { delta: { x: snap.point.x - q.x, y: snap.point.y - q.y }, snap, d }
    }
  }
  if (!best) return { points, snap: null }
  return { points: points.map((q) => ({ x: q.x + best.delta.x, y: q.y + best.delta.y })), snap: best.snap }
}
