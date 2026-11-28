// A plan is the garden outline, the beds drawn inside it and the plants placed in those beds. Beds reuse the outline's geometry,
// so drawing, corner editing and undo work the same on both.

import { EMPTY, area, type Outline, type Pt } from './outline'

export type Sun = 'full' | 'part' | 'shade' | 'unknown'
export type Soil = 'clay' | 'loam' | 'sandy' | 'unknown'
export type Drainage = 'well' | 'moderate' | 'poor' | 'unknown'

export type Bed = { id: string; name: string; points: Pt[]; closed: boolean; sun: Sun; soil: Soil; drainage: Drainage }
/** A plant placed on the plan; its bed is worked out from where it stands. */
export type Planting = { id: string; plantId: string; x: number; y: number }
export type Plan = { outline: Outline; beds: Bed[]; plantings: Planting[] }
/** What is selected or being drawn: the garden outline, a bed id or a planting id. */
export type Target = 'outline' | string

export const EMPTY_PLAN: Plan = { outline: EMPTY, beds: [], plantings: [] }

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

const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
export const newBedId = () => `bed-${uid()}`
export const newPlantingId = () => `pl-${uid()}`
export const newGardenId = () => `garden-${uid()}`

export function addBed(plan: Plan, id: string, points: Pt[] = [], closed = false): Plan {
  const bed: Bed = { id, name: nextBedName(plan.beds), points, closed, sun: 'unknown', soil: 'unknown', drainage: 'unknown' }
  return { ...plan, beds: [...plan.beds, bed] }
}

export const updateBed = (plan: Plan, id: string, patch: Partial<Omit<Bed, 'id'>>): Plan => ({
  ...plan,
  beds: plan.beds.map((b) => (b.id === id ? { ...b, ...patch } : b)),
})

/** Removes the bed and the plants standing in it. */
export const removeBed = (plan: Plan, id: string): Plan => ({
  ...plan,
  beds: plan.beds.filter((b) => b.id !== id),
  plantings: plan.plantings.filter((pl) => bedAt(plan, pl)?.id !== id),
})

/** The bed at a point; later beds sit on top of earlier ones. */
export function bedAt(plan: Plan, p: Pt): Bed | undefined {
  for (let i = plan.beds.length - 1; i >= 0; i--) {
    const b = plan.beds[i]
    if (b.closed && pointInPolygon(p, b.points)) return b
  }
}

export const plantingsIn = (plan: Plan, bedId: string) => plan.plantings.filter((pl) => bedAt(plan, pl)?.id === bedId)
export const findPlanting = (plan: Plan, id: string) => plan.plantings.find((pl) => pl.id === id)
export const addPlanting = (plan: Plan, pl: Planting): Plan => ({ ...plan, plantings: [...plan.plantings, pl] })
export const updatePlanting = (plan: Plan, id: string, patch: Partial<Omit<Planting, 'id'>>): Plan => ({
  ...plan,
  plantings: plan.plantings.map((pl) => (pl.id === id ? { ...pl, ...patch } : pl)),
})
export const removePlanting = (plan: Plan, id: string): Plan => ({ ...plan, plantings: plan.plantings.filter((pl) => pl.id !== id) })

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

function onBoundary(p: Pt, poly: Pt[]) {
  return poly.some((a, i) => {
    const b = poly[(i + 1) % poly.length]
    const dx = b.x - a.x, dy = b.y - a.y, len2 = dx * dx + dy * dy
    const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy)) < 0.5 // half a plan unit: a corner snapped onto the outline
  })
}

/** True when any corner of the bed lies outside the garden outline; a corner on the outline is inside. */
export const bedOutsideGarden = (bed: Bed, outline: Outline) =>
  outline.closed && bed.closed && bed.points.some((p) => !pointInPolygon(p, outline.points) && !onBoundary(p, outline.points))
