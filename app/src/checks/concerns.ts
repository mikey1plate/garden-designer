// Placement checks. A warning is a clear conflict with a known requirement; a caution is a
// possible issue the gardener may choose to keep (dense planting, intentional overhang); pending
// means a check could not run because information is missing.

import type { Plant } from '../catalogue/plants'
import { TYPE_LABELS } from '../catalogue/search'
import { dist, type Pt } from '../drawing/outline'
import { DRAINAGE_LABELS, SOIL_LABELS, SUN_LABELS, bedAt, type Bed, type Plan, type Planting } from '../drawing/plan'
import { METRES_PER_FOOT, type LengthUnit } from '../drawing/scale'

export type Level = 'warning' | 'caution' | 'pending'
export type Check = 'light' | 'soil' | 'drainage' | 'room' | 'spacing'
export type Action = 'suited-plants' | 'add-measurement' | 'describe-bed'

export type Concern = {
  level: Level
  check: Check
  title: string
  message: string
  action?: { kind: Action; label: string }
  /** Bed edges (index of the edge's first corner) that the plant spills over. */
  edges?: number[]
  /** The neighbouring planting this one may crowd. */
  neighbourId?: string
}

const ORDER: Record<Level, number> = { warning: 0, caution: 1, pending: 2 }
const SUN_RANK = { full: 2, part: 1, shade: 0 } as const

/** Drainage as it reads in a sentence: "marked as moderately drained". */
export const DRAINAGE_PHRASE = { well: 'well drained', moderate: 'moderately drained', poor: 'poorly drained' } as const

const listOf = (items: string[]) =>
  items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} or ${items[items.length - 1]}`

/** A real distance in the plan's unit, rounded to what a gardener would measure. */
export function formatDistance(metres: number, unit: LengthUnit = 'm') {
  if (unit === 'ft') {
    const inches = Math.round(metres / 0.0254)
    return inches < 12 ? `${Math.max(1, inches)} in` : `${+(metres / METRES_PER_FOOT).toFixed(1)} ft`
  }
  // epsilon: 0.575 m is 57.4999… in floating point and should still round up to 60 cm
  return metres < 1 ? `${Math.max(5, Math.round((metres * 100) / 5 + 1e-9) * 5)} cm` : `${+metres.toFixed(1)} m`
}

function distanceToSegment(p: Pt, a: Pt, b: Pt) {
  const dx = b.x - a.x, dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0
  return dist(p, { x: a.x + t * dx, y: a.y + t * dy })
}

/** True when the plant's needs allow the bed's recorded conditions; unknown conditions don't rule a plant out. */
export function suitsBed(plant: Plant, bed: Bed) {
  return (bed.sun === 'unknown' || plant.sun.includes(bed.sun))
    && (bed.soil === 'unknown' || plant.soils.includes(bed.soil))
    && (bed.drainage === 'unknown' || plant.drainage.includes(bed.drainage))
}

export function checkPlanting(plan: Plan, pl: Planting, plantById: (id: string) => Plant | undefined): Concern[] {
  const plant = plantById(pl.plantId)
  const bed = bedAt(plan, pl)
  if (!plant || !bed) return []
  const out: Concern[] = []
  const suited = { kind: 'suited-plants' as const, label: `Show plants suited to ${bed.name}` }
  const describe = { kind: 'describe-bed' as const, label: `Describe ${bed.name}` }
  const scale = plan.outline.scale
  const unit = scale?.unit

  // Light
  if (bed.sun === 'unknown') {
    out.push({ level: 'pending', check: 'light', title: 'Light not checked', message: `Sunlight for ${bed.name} is unknown. Record it to check this plant.`, action: describe })
  } else if (!plant.sun.includes(bed.sun)) {
    const tooDark = plant.sun.every((s) => SUN_RANK[s] > SUN_RANK[bed.sun as keyof typeof SUN_RANK])
    out.push({
      level: 'warning', check: 'light', title: tooDark ? 'Too little light' : 'Too much sun',
      message: `This plant prefers ${listOf(plant.sun.map((s) => SUN_LABELS[s].toLowerCase()))}. ${bed.name} is marked as ${SUN_LABELS[bed.sun].toLowerCase()}.`,
      action: suited,
    })
  }

  // Soil type, checked separately from drainage
  if (bed.soil === 'unknown') {
    out.push({ level: 'pending', check: 'soil', title: 'Soil not checked', message: `Soil type for ${bed.name} is unknown. Record it to check this plant.`, action: describe })
  } else if (!plant.soils.includes(bed.soil)) {
    out.push({
      level: 'warning', check: 'soil', title: 'Unsuitable soil',
      message: `This plant grows in ${listOf(plant.soils.map((s) => SOIL_LABELS[s].toLowerCase()))} soil. You marked ${bed.name} as ${SOIL_LABELS[bed.soil].toLowerCase()}.`,
      action: suited,
    })
  }

  // Drainage
  if (bed.drainage === 'unknown') {
    out.push({ level: 'pending', check: 'drainage', title: 'Drainage not checked', message: `Drainage for ${bed.name} is unknown. Record it to check this plant.`, action: describe })
  } else if (!plant.drainage.includes(bed.drainage)) {
    const needs = plant.drainage.length === 1 && plant.drainage[0] === 'well' ? 'well-drained soil' : `${listOf(plant.drainage.map((d) => DRAINAGE_LABELS[d].toLowerCase()))} soil`
    out.push({
      level: 'warning', check: 'drainage', title: 'Unsuitable drainage',
      message: `This plant needs ${needs}. You marked ${bed.name} as ${DRAINAGE_PHRASE[bed.drainage]}.`,
      action: suited,
    })
  }

  if (!scale) {
    out.push({ level: 'pending', check: 'room', title: 'Spacing not checked', message: 'Add one measurement to check spacing.', action: { kind: 'add-measurement', label: 'Add a measurement' } })
    return out.sort((a, b) => ORDER[a.level] - ORDER[b.level])
  }

  // Room inside the bed: how far the mature spread reaches past the nearest edges.
  const mpu = scale.metresPerUnit
  const rMax = plant.spreadCm[1] / 200 / mpu, rMin = plant.spreadCm[0] / 200 / mpu
  const edgeDist = bed.points.map((p, i) => distanceToSegment(pl, p, bed.points[(i + 1) % bed.points.length]))
  const nearest = Math.min(...edgeDist)
  if (nearest < rMax) {
    const over = formatDistance((rMax - nearest) * mpu, unit)
    out.push({
      level: nearest < rMin ? 'warning' : 'caution', check: 'room', title: 'Too little room',
      message: nearest < rMin
        ? `At its expected mature width, this ${TYPE_LABELS[plant.type].toLowerCase()} extends about ${over} beyond the bed.`
        : `At the top of its spread range, this ${TYPE_LABELS[plant.type].toLowerCase()} could extend about ${over} beyond the bed.`,
      edges: edgeDist.flatMap((d, i) => (d < rMax ? [i] : [])),
    })
  }

  // Neighbours: recommended spacing when both plants have one, otherwise mature spreads.
  for (const other of plan.plantings) {
    if (other.id === pl.id) continue
    const op = plantById(other.plantId)
    if (!op) continue
    const apart = dist(pl, other)
    const needCm = plant.spacingCm && op.spacingCm ? (plant.spacingCm + op.spacingCm) / 2 : (plant.spreadCm[1] + op.spreadCm[1]) / 2
    if (apart * mpu * 100 < needCm) {
      out.push({
        level: 'caution', check: 'spacing', title: 'May be crowded',
        message: `This plant and the ${op.commonName.toLowerCase()} are ${formatDistance(apart * mpu, unit)} apart; about ${formatDistance(needCm / 100, unit)} is recommended. Their mature spreads may overlap.`,
        neighbourId: other.id,
      })
    }
  }

  return out.sort((a, b) => ORDER[a.level] - ORDER[b.level])
}

/** The most serious level among a plant's concerns, ignoring checks that could not run. */
export const worstLevel = (concerns: Concern[]): Level | undefined => concerns.find((c) => c.level !== 'pending')?.level
