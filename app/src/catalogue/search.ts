import type { LengthUnit } from '../drawing/scale'
import type { Plant, PlantType } from './plants'

export const TYPE_LABELS: Record<PlantType, string> = {
  perennial: 'Perennial', shrub: 'Shrub', grass: 'Grass', herb: 'Herb', vegetable: 'Vegetable',
}
export const TYPE_FILTERS: { value: PlantType | 'all'; label: string }[] = [
  { value: 'all', label: 'All' }, { value: 'perennial', label: 'Perennials' }, { value: 'shrub', label: 'Shrubs' },
  { value: 'grass', label: 'Grasses' }, { value: 'herb', label: 'Herbs' }, { value: 'vegetable', label: 'Vegetables' },
]

// Lowercase and strip accents and punctuation so "Echinacéa" or "black eyed" still match.
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/** Every word typed must appear in the common, botanical or cultivar name. Best matches first. */
export function searchPlants(plants: Plant[], query: string, type: PlantType | 'all' = 'all'): Plant[] {
  const words = fold(query).split(' ').filter(Boolean)
  const pool = type === 'all' ? plants : plants.filter((p) => p.type === type)
  const scored = pool.flatMap((p) => {
    const common = fold(p.commonName), botanical = fold(p.botanicalName), cultivar = fold(p.cultivar ?? '')
    const all = `${common} ${botanical} ${cultivar}`
    if (!words.every((w) => all.includes(w))) return []
    const q = words.join(' ')
    const score = !q ? 0 : common.startsWith(q) ? 0 : cultivar.startsWith(q) || botanical.startsWith(q) ? 1 : 2
    return [{ p, score }]
  })
  return scored.sort((a, b) => a.score - b.score || a.p.commonName.localeCompare(b.p.commonName)).map((s) => s.p)
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const formatMonths = ([a, b]: [number, number]) => (a === b ? MONTHS[a - 1] : `${MONTHS[a - 1]}–${MONTHS[b - 1]}`)

/** "60–90 cm", "1.2–1.5 m", "2–3 ft" or "6–8 in", following the plan's chosen unit. */
export function formatSize([lo, hi]: [number, number], unit: LengthUnit = 'm'): string {
  const range = (a: string, b: string, u: string) => (a === b ? `${a} ${u}` : `${a}–${b} ${u}`)
  if (unit === 'ft') {
    const inches = (cm: number) => cm / 2.54
    if (inches(hi) < 12) return range(String(Math.round(inches(lo))), String(Math.round(inches(hi))), 'in')
    const ft = (cm: number) => String(Math.round((inches(cm) / 12) * 2) / 2) // nearest half foot
    return range(ft(lo), ft(hi), 'ft')
  }
  if (hi < 100) return range(String(lo), String(hi), 'cm')
  const m = (cm: number) => String(+(cm / 100).toFixed(1))
  return range(m(lo), m(hi), 'm')
}
