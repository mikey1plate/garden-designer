// A plan is the garden outline plus the beds drawn inside it. Beds reuse the outline's geometry,
// so drawing, corner editing and undo work the same on both.

import { EMPTY, area, type Outline, type Pt } from './outline'

export type Sun = 'full' | 'part' | 'shade' | 'unknown'
export type Soil = 'clay' | 'loam' | 'sandy' | 'unknown'
export type Drainage = 'well' | 'moderate' | 'poor' | 'unknown'

export type Bed = { id: string; name: string; points: Pt[]; closed: boolean; sun: Sun; soil: Soil; drainage: Drainage }
export type Plan = { outline: Outline; beds: Bed[] }
/** What is selected or being drawn: the garden outline or a bed id. */
export type Target = 'outline' | string

export const EMPTY_PLAN: Plan = { outline: EMPTY, beds: [] }

export const SUN_LABELS: Record<Sun, string> = { full: 'Full sun', part: 'Part shade', shade: 'Shade', unknown: 'Unknown' }
export const SUN_HINTS: Record<Sun, string> = { full: '6+ hours of direct sun', part: '3 to 6 hours', shade: 'Under 3 hours', unknown: '' }
export const SOIL_LABELS: Record<Soil, string> = { clay: 'Clay', loam: 'Loam', sandy: 'Sandy', unknown: 'Unknown' }
export const DRAINAGE_LABELS: Record<Drainage, string> = { well: 'Well drained', moderate: 'Moderate', poor: 'Poorly drained', unknown: 'Unknown' }

export const findBed = (plan: Plan, id: string) => plan.beds.find((b) => b.id === id)

export function getShape(plan: Plan, t: Target | null): Outline | undefined {
  if (t === 'outline') return plan.outline
  return t ? findBed(plan, t) : undefined
}

export function setShape(plan: Plan, t: Target, o: Outline): Plan {
  if (t === 'outline') return { ...plan, outline: o }
  return { ...plan, beds: plan.beds.map((b) => (b.id === t ? { ...b, points: o.points, closed: o.closed } : b)) }
}

export function nextBedName(beds: Bed[]) {
  let n = 1
  while (beds.some((b) => b.name === `Bed ${n}`)) n++
  return `Bed ${n}`
}

export const newBedId = () => `bed-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`

export function addBed(plan: Plan, id: string, points: Pt[] = [], closed = false): Plan {
  const bed: Bed = { id, name: nextBedName(plan.beds), points, closed, sun: 'unknown', soil: 'unknown', drainage: 'unknown' }
  return { ...plan, beds: [...plan.beds, bed] }
}

export const updateBed = (plan: Plan, id: string, patch: Partial<Omit<Bed, 'id'>>): Plan => ({
  ...plan,
  beds: plan.beds.map((b) => (b.id === id ? { ...b, ...patch } : b)),
})

export const removeBed = (plan: Plan, id: string): Plan => ({ ...plan, beds: plan.beds.filter((b) => b.id !== id) })

/** Area-weighted centre of a polygon, for placing its label. */
export function centroid(points: Pt[]): Pt {
  const a = area(points)
  if (Math.abs(a) < 1e-6) {
    const n = points.length || 1
    return { x: points.reduce((s, p) => s + p.x, 0) / n, y: points.reduce((s, p) => s + p.y, 0) / n }
  }
  let cx = 0, cy = 0
  for (let i = 0; i < points.length; i++) {
    const p = points[i], q = points[(i + 1) % points.length], f = p.x * q.y - q.x * p.y
    cx += (p.x + q.x) * f
    cy += (p.y + q.y) * f
  }
  return { x: cx / (6 * a), y: cy / (6 * a) }
}

export function pointInPolygon(p: Pt, poly: Pt[]) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

/** True when any corner of the bed lies outside the garden outline. */
export const bedOutsideGarden = (bed: Bed, outline: Outline) =>
  outline.closed && bed.closed && bed.points.some((p) => !pointInPolygon(p, outline.points))
