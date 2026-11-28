// Saved gardens: always kept on this device, and synced to the gardener's account when signed in.
// Anything read back (browser storage or the server) is validated before it reaches the app.

import { supabase } from '../lib/supabase'
import type { Outline, Pt } from '../drawing/outline'
import type { Bed, Plan, Planting } from '../drawing/plan'

export type SavedPlan = { id: string; name: string; updatedAt: string; plan: Plan }

const KEY = 'garden-designer:plans:v1'

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const oneOf = <T extends string>(v: unknown, options: readonly T[]): v is T => options.includes(v as T)

function parsePoints(v: unknown): Pt[] | null {
  if (!Array.isArray(v)) return null
  const pts = v.filter((p) => isObj(p) && isNum(p.x) && isNum(p.y)).map((p) => ({ x: p.x as number, y: p.y as number }))
  return pts.length === v.length ? pts : null
}

/** Rebuilds a plan from untrusted JSON, or returns null when it is not a usable plan. */
export function parsePlan(v: unknown): Plan | null {
  if (!isObj(v) || !isObj(v.outline)) return null
  const points = parsePoints(v.outline.points)
  if (!points || typeof v.outline.closed !== 'boolean') return null
  const outline: Outline = { points, closed: v.outline.closed }
  const sc = v.outline.scale
  if (isObj(sc) && isNum(sc.metresPerUnit) && sc.metresPerUnit > 0 && oneOf(sc.unit, ['m', 'ft'] as const)) {
    outline.scale = { metresPerUnit: sc.metresPerUnit, unit: sc.unit }
  }
  const beds: Bed[] = []
  for (const b of Array.isArray(v.beds) ? v.beds : []) {
    const pts = isObj(b) ? parsePoints(b.points) : null
    if (!isObj(b) || !pts || typeof b.id !== 'string' || typeof b.name !== 'string') continue
    beds.push({
      id: b.id, name: b.name.slice(0, 40), points: pts, closed: b.closed === true,
      sun: oneOf(b.sun, ['full', 'part', 'shade', 'unknown'] as const) ? b.sun : 'unknown',
      soil: oneOf(b.soil, ['clay', 'loam', 'sandy', 'unknown'] as const) ? b.soil : 'unknown',
      drainage: oneOf(b.drainage, ['well', 'moderate', 'poor', 'unknown'] as const) ? b.drainage : 'unknown',
    })
  }
  const plantings: Planting[] = (Array.isArray(v.plantings) ? v.plantings : [])
    .filter((p): p is Record<string, unknown> => isObj(p) && typeof p.id === 'string' && typeof p.plantId === 'string' && isNum(p.x) && isNum(p.y))
    .map((p) => ({ id: p.id as string, plantId: p.plantId as string, x: p.x as number, y: p.y as number }))
  return { outline, beds, plantings }
}

function parseSaved(v: unknown): SavedPlan | null {
  if (!isObj(v) || typeof v.id !== 'string' || typeof v.name !== 'string' || typeof v.updatedAt !== 'string') return null
  const plan = parsePlan(v.plan)
  return plan && !Number.isNaN(Date.parse(v.updatedAt)) ? { id: v.id, name: v.name, updatedAt: v.updatedAt, plan } : null
}

export function loadLocal(): SavedPlan[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return (Array.isArray(raw) ? raw : []).map(parseSaved).filter((p): p is SavedPlan => !!p).sort(newestFirst)
  } catch {
    return [] // unreadable storage: start empty rather than crash
  }
}

/** Writes the full list; returns false when the browser refuses (private mode, storage full). */
export function writeLocal(plans: SavedPlan[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(plans))
    return true
  } catch {
    return false
  }
}

export const newestFirst = (a: SavedPlan, b: SavedPlan) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)

export function upsert(plans: SavedPlan[], p: SavedPlan): SavedPlan[] {
  return [p, ...plans.filter((x) => x.id !== p.id)].sort(newestFirst)
}

/** Combines device and account copies; for the same garden, the most recently edited copy wins. */
export function merge(local: SavedPlan[], remote: SavedPlan[]): SavedPlan[] {
  const byId = new Map(local.map((p) => [p.id, p]))
  for (const r of remote) {
    const l = byId.get(r.id)
    if (!l || Date.parse(r.updatedAt) > Date.parse(l.updatedAt)) byId.set(r.id, r)
  }
  return [...byId.values()].sort(newestFirst)
}

export function nextGardenName(plans: SavedPlan[]) {
  let n = 1
  while (plans.some((p) => p.name === `Garden ${n}`)) n++
  return `Garden ${n}`
}

// Account sync (table and access rules: supabase/migrations/0001_plans.sql).
// shortcut: whole-plan last-write-wins; move to per-change sync if people edit one garden on two devices at once.
export async function listRemote(): Promise<SavedPlan[]> {
  if (!supabase) return []
  const { data, error } = await supabase.from('plans').select('id, name, data, updated_at')
  if (error) throw error
  return (data ?? []).map((r) => parseSaved({ id: r.id, name: r.name, updatedAt: r.updated_at, plan: r.data })).filter((p): p is SavedPlan => !!p)
}

export async function saveRemote(p: SavedPlan) {
  if (!supabase) return
  const { error } = await supabase.from('plans').upsert({ id: p.id, name: p.name, data: p.plan, updated_at: p.updatedAt })
  if (error) throw error
}

export async function deleteRemote(id: string) {
  if (!supabase) return
  const { error } = await supabase.from('plans').delete().eq('id', id)
  if (error) throw error
}
