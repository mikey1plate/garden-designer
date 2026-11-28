// Looks up each catalogue plant in Trefle (https://trefle.io) and writes the heights and spreads it finds to
// src/catalogue/sizes.generated.ts, which the app reads. Run it yourself with a free Trefle token:
//
//   TREFLE_TOKEN=your-token npm run fetch-sizes        (macOS / Linux)
//   $env:TREFLE_TOKEN="your-token"; npm run fetch-sizes   (Windows PowerShell)
//
// The token stays on your computer; the app never calls Trefle. Trefle's database is licensed CC-BY-4.0, so
// keep the attribution in the README. Written from Trefle's documentation and not yet run against the live
// service: read the summary it prints, and check a few results by hand before relying on them.

import { readFileSync, writeFileSync } from 'node:fs'
import { PLANTS } from '../src/catalogue/plants.ts'
import { matchSpecies, parseTrefleSpecies } from '../src/catalogue/trefle.ts'
import type { SizeRecord } from '../src/catalogue/size.ts'

const BASE = process.env.TREFLE_BASE ?? 'https://trefle.io/api/v1' // overridden only to test this script against a pretend server
const OUT = process.env.SIZES_OUT ? new URL(`file://${process.env.SIZES_OUT}`) : new URL('../src/catalogue/sizes.generated.ts', import.meta.url)
const token = process.env.TREFLE_TOKEN
if (!token) {
  console.error('Set TREFLE_TOKEN first. Get a free token at https://trefle.io (see the README).')
  process.exit(1)
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function get(path: string, params: Record<string, string> = {}): Promise<unknown> {
  const url = new URL(`${BASE}${path}`)
  for (const [k, v] of Object.entries({ ...params, token })) url.searchParams.set(k, v)
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) })
  if (res.status === 401 || res.status === 403) throw new Error(`Trefle refused the token (HTTP ${res.status}). Check TREFLE_TOKEN.`)
  if (res.status === 429) throw new Error('Trefle says too many requests (HTTP 429). Wait a while and run it again.')
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${path}`)
  return res.json()
}

// Keep earlier results for plants that are not found this time.
const existing = JSON.parse(readFileSync(OUT, 'utf8').match(/= (\{[\s\S]*\})\s*$/)?.[1] ?? '{}') as Record<string, SizeRecord>
const found: Record<string, SizeRecord> = { ...existing }
const report: string[] = []

for (const plant of PLANTS) {
  try {
    const search = await get('/species/search', { q: plant.botanicalName.replace(/ × /g, ' x ').split(' var. ')[0] })
    const id = matchSpecies(search, plant.botanicalName)
    if (id === null) { report.push(`no match      ${plant.botanicalName}`); await wait(400); continue }
    const size = parseTrefleSpecies(await get(`/species/${id}`))
    if (!size) { report.push(`no size data  ${plant.botanicalName} (Trefle species ${id})`); await wait(400); continue }
    found[plant.id] = {
      ...size,
      source: 'database',
      sourceName: 'Trefle',
      url: `https://trefle.io/api/v1/species/${id}`,
      note: plant.cultivar ? 'species size; this cultivar may differ' : 'species level',
      fetchedAt: new Date().toISOString().slice(0, 10),
    }
    report.push(`found         ${plant.botanicalName}: ${size.heightCm ? `height ${size.heightCm.join('-')} cm` : 'no height'}, ${size.spreadCm ? `spread ${size.spreadCm.join('-')} cm` : 'no spread (the draft or estimated spread is kept)'}`)
  } catch (e) {
    console.error(`\nStopped at ${plant.botanicalName}: ${e instanceof Error ? e.message : e}`)
    break
  }
  await wait(400)
}

writeFileSync(
  OUT,
  `// Written by scripts/fetch-sizes.ts from Trefle (https://trefle.io, database licensed CC-BY-4.0).
// Run \`npm run fetch-sizes\` with your TREFLE_TOKEN to refresh. Do not edit by hand.
import type { SizeRecord } from './size'

export const GENERATED_SIZES: Record<string, SizeRecord> = ${JSON.stringify(found, null, 2)}
`,
)
console.log(report.join('\n'))
console.log(`\n${Object.keys(found).length} of ${PLANTS.length} plants have a size from Trefle. Written to src/catalogue/sizes.generated.ts.`)
