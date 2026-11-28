import { describe, expect, it } from 'vitest'
import { merge, nextGardenName, parsePlan, upsert, type SavedPlan } from './plans'
import { SAMPLE_PLAN } from './sample'

const saved = (id: string, updatedAt: string, name = id): SavedPlan => ({ id, name, updatedAt, plan: SAMPLE_PLAN })

describe('parsePlan', () => {
  it('round-trips a real plan through JSON unchanged', () => {
    expect(parsePlan(JSON.parse(JSON.stringify(SAMPLE_PLAN)))).toEqual(SAMPLE_PLAN)
  })

  it('rejects things that are not plans', () => {
    expect(parsePlan(null)).toBeNull()
    expect(parsePlan({ outline: { points: 'x', closed: true } })).toBeNull()
    expect(parsePlan({ outline: { points: [{ x: 1, y: 'a' }], closed: true } })).toBeNull()
  })

  it('repairs what it can: bad conditions become unknown, broken plants are dropped, missing lists are empty', () => {
    const p = parsePlan({
      outline: { points: [{ x: 0, y: 0 }], closed: false, scale: { metresPerUnit: -1, unit: 'm' } },
      beds: [{ id: 'b', name: 'B', points: [], closed: true, sun: 'blazing', soil: 'clay', drainage: 'well' }, { id: 3 }],
      plantings: [{ id: 'p', plantId: 'x', x: 1, y: 2 }, { id: 'q', plantId: 'x', x: 'no', y: 2 }],
    })!
    expect(p.outline.scale).toBeUndefined()
    expect(p.beds).toEqual([{ id: 'b', name: 'B', points: [], closed: true, sun: 'unknown', soil: 'clay', drainage: 'well' }])
    expect(p.plantings.map((x) => x.id)).toEqual(['p'])
    expect(parsePlan({ outline: { points: [], closed: false } })).toEqual({ outline: { points: [], closed: false }, beds: [], plantings: [] })
  })
})

describe('saved list', () => {
  it('keeps the newest copy of each garden when merging device and account', () => {
    const local = [saved('a', '2026-01-02T00:00:00Z', 'local A'), saved('b', '2026-01-01T00:00:00Z')]
    const remote = [saved('a', '2026-01-01T00:00:00Z', 'old A'), saved('c', '2026-01-03T00:00:00Z')]
    const m = merge(local, remote)
    expect(m.map((p) => p.id)).toEqual(['c', 'a', 'b'])
    expect(m.find((p) => p.id === 'a')!.name).toBe('local A')
    expect(merge(remote, local).find((p) => p.id === 'a')!.name).toBe('local A')
  })

  it('replaces a saved garden in place and keeps newest first', () => {
    const list = upsert([saved('a', '2026-01-01T00:00:00Z'), saved('b', '2026-01-02T00:00:00Z')], saved('a', '2026-01-03T00:00:00Z'))
    expect(list.map((p) => p.id)).toEqual(['a', 'b'])
  })

  it('names new gardens without clashing', () => {
    expect(nextGardenName([saved('a', '2026-01-01T00:00:00Z', 'Garden 1')])).toBe('Garden 2')
  })
})
