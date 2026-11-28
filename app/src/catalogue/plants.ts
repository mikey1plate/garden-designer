// Southern Ontario starter catalogue: a small set with contrasting needs and habits so every
// placement check can be exercised. Sizes are in centimetres; months are 1–12.
// shortcut: bundled with the app; move to Supabase with an IndexedDB cache once the catalogue grows.

import type { Drainage, Soil, Sun } from '../drawing/plan'
import { GENERATED_SIZES } from './sizes.generated'
import { resolveSize, type Range, type SizeSource } from './size'

export type PlantType = 'perennial' | 'shrub' | 'grass' | 'herb' | 'vegetable'
export type Light = Exclude<Sun, 'unknown'>
export type SoilType = Exclude<Soil, 'unknown'>
export type DrainageType = Exclude<Drainage, 'unknown'>
export type Moisture = 'dry' | 'average' | 'moist'

export type Plant = {
  id: string
  commonName: string
  botanicalName: string
  cultivar?: string
  type: PlantType
  sun: Light[]
  soils: SoilType[]
  drainage: DrainageType[]
  moisture: Moisture
  heightCm: Range
  spreadCm: Range
  /** Where the sizes came from; see size.ts. */
  sizeSource: SizeSource
  sizeNote?: string
  spacingCm?: number
  bloom?: { months: [number, number]; colour: string; swatch: string }
  foliage: string
  /** Where the growing information came from. */
  source: string
  verified: boolean
}

// Draft values typical of the species or cultivar, entered before a reference check.
const DRAFT = 'Draft: typical values from general horticultural knowledge. Not yet checked against a reference.'

// What is written for each plant. Sizes may be left out (they are then found or estimated) or marked as
// checked by hand against a reference with `sizeSource: 'reference'`.
type RawPlant = Omit<Plant, 'source' | 'verified' | 'heightCm' | 'spreadCm' | 'sizeSource' | 'sizeNote'> & {
  heightCm?: Range
  spreadCm?: Range
  sizeSource?: 'reference'
  sizeNote?: string
}

const p = (plant: RawPlant): Plant => ({ ...plant, ...resolveSize(plant, GENERATED_SIZES[plant.id]), source: DRAFT, verified: false })

export const PLANTS: Plant[] = [
  p({ id: 'echinacea-magnus', commonName: 'Purple coneflower', botanicalName: 'Echinacea purpurea', cultivar: 'Magnus', type: 'perennial',
    sun: ['full', 'part'], soils: ['clay', 'loam', 'sandy'], drainage: ['well', 'moderate'], moisture: 'average',
    heightCm: [60, 90], spreadCm: [45, 60], spacingCm: 45, bloom: { months: [7, 9], colour: 'Rosy purple', swatch: '#b5527d' },
    foliage: 'Coarse, dark green, lance-shaped leaves' }),
  p({ id: 'rudbeckia-goldsturm', commonName: 'Black-eyed Susan', botanicalName: 'Rudbeckia fulgida var. sullivantii', cultivar: 'Goldsturm', type: 'perennial',
    sun: ['full', 'part'], soils: ['clay', 'loam'], drainage: ['well', 'moderate'], moisture: 'average',
    heightCm: [60, 75], spreadCm: [45, 60], spacingCm: 45, bloom: { months: [7, 10], colour: 'Golden yellow with a dark centre', swatch: '#e0a526' },
    foliage: 'Rough, dark green, oval leaves' }),
  p({ id: 'hosta-francee', commonName: 'Hosta', botanicalName: 'Hosta', cultivar: 'Francee', type: 'perennial',
    sun: ['part', 'shade'], soils: ['clay', 'loam'], drainage: ['well', 'moderate'], moisture: 'moist',
    heightCm: [45, 55], spreadCm: [75, 90], spacingCm: 75, bloom: { months: [7, 8], colour: 'Lavender', swatch: '#a99bd0' },
    foliage: 'Heart-shaped green leaves with crisp white margins' }),
  p({ id: 'monarda-jacob-cline', commonName: 'Bee balm', botanicalName: 'Monarda didyma', cultivar: 'Jacob Cline', type: 'perennial',
    sun: ['full', 'part'], soils: ['clay', 'loam'], drainage: ['moderate', 'well'], moisture: 'moist',
    heightCm: [90, 120], spreadCm: [60, 90], spacingCm: 60, bloom: { months: [7, 8], colour: 'Scarlet', swatch: '#c8302c' },
    foliage: 'Aromatic, toothed, mid-green leaves' }),
  p({ id: 'lavandula-hidcote', commonName: 'English lavender', botanicalName: 'Lavandula angustifolia', cultivar: 'Hidcote', type: 'perennial',
    sun: ['full'], soils: ['sandy', 'loam'], drainage: ['well'], moisture: 'dry',
    heightCm: [40, 50], spreadCm: [40, 60], spacingCm: 45, bloom: { months: [6, 8], colour: 'Deep violet', swatch: '#5d4d9a' },
    foliage: 'Narrow, silver-grey, aromatic leaves' }),
  p({ id: 'aquilegia-canadensis', commonName: 'Wild columbine', botanicalName: 'Aquilegia canadensis', type: 'perennial',
    sun: ['full', 'part', 'shade'], soils: ['sandy', 'loam'], drainage: ['well'], moisture: 'average',
    heightCm: [30, 60], spreadCm: [30, 45], spacingCm: 30, bloom: { months: [5, 6], colour: 'Red and yellow, nodding', swatch: '#d0443a' },
    foliage: 'Lobed, blue-green leaflets' }),
  p({ id: 'astilbe-fanal', commonName: 'Astilbe', botanicalName: 'Astilbe × arendsii', cultivar: 'Fanal', type: 'perennial',
    sun: ['part', 'shade'], soils: ['clay', 'loam'], drainage: ['moderate', 'well'], moisture: 'moist',
    heightCm: [45, 60], spreadCm: [40, 50], spacingCm: 40, bloom: { months: [6, 7], colour: 'Deep red plumes', swatch: '#9e2335' },
    foliage: 'Fern-like, bronze-tinted leaves' }),
  p({ id: 'symphyotrichum-novae-angliae', commonName: 'New England aster', botanicalName: 'Symphyotrichum novae-angliae', type: 'perennial',
    sun: ['full', 'part'], soils: ['clay', 'loam'], drainage: ['moderate', 'poor', 'well'], moisture: 'moist',
    heightCm: [90, 150], spreadCm: [60, 90], spacingCm: 60, bloom: { months: [8, 10], colour: 'Purple with yellow centres', swatch: '#7a4fa8' },
    foliage: 'Hairy, clasping, lance-shaped leaves' }),
  p({ id: 'lamprocapnos-spectabilis', commonName: 'Bleeding heart', botanicalName: 'Lamprocapnos spectabilis', type: 'perennial',
    sun: ['part', 'shade'], soils: ['loam'], drainage: ['well', 'moderate'], moisture: 'moist',
    heightCm: [60, 90], spreadCm: [45, 75], spacingCm: 60, bloom: { months: [5, 6], colour: 'Pink and white hearts', swatch: '#e07a9b' },
    foliage: 'Soft, divided leaves that die back in summer heat' }),
  p({ id: 'asarum-canadense', commonName: 'Wild ginger', botanicalName: 'Asarum canadense', type: 'perennial',
    sun: ['shade', 'part'], soils: ['loam', 'clay'], drainage: ['moderate', 'well'], moisture: 'moist',
    heightCm: [15, 20], spreadCm: [30, 45], spacingCm: 30, bloom: { months: [4, 5], colour: 'Maroon, hidden under leaves', swatch: '#6b2b2b' },
    foliage: 'Velvety, heart-shaped leaves forming a groundcover' }),
  p({ id: 'asclepias-incarnata', commonName: 'Swamp milkweed', botanicalName: 'Asclepias incarnata', type: 'perennial',
    sun: ['full'], soils: ['clay', 'loam'], drainage: ['poor', 'moderate'], moisture: 'moist',
    heightCm: [90, 150], spreadCm: [60, 90], spacingCm: 60, bloom: { months: [7, 8], colour: 'Dusky pink', swatch: '#c46a86' },
    foliage: 'Narrow, lance-shaped leaves on upright stems' }),
  p({ id: 'hemerocallis-stella-de-oro', commonName: 'Daylily', botanicalName: 'Hemerocallis', cultivar: 'Stella de Oro', type: 'perennial',
    sun: ['full', 'part'], soils: ['clay', 'loam', 'sandy'], drainage: ['well', 'moderate'], moisture: 'average',
    heightCm: [30, 40], spreadCm: [45, 60], spacingCm: 45, bloom: { months: [6, 9], colour: 'Golden yellow', swatch: '#e9b52a' },
    foliage: 'Arching, strap-like green leaves' }),

  p({ id: 'hydrangea-annabelle', commonName: 'Smooth hydrangea', botanicalName: 'Hydrangea arborescens', cultivar: 'Annabelle', type: 'shrub',
    sun: ['part', 'full'], soils: ['clay', 'loam'], drainage: ['moderate', 'well'], moisture: 'moist',
    heightCm: [90, 150], spreadCm: [120, 180], spacingCm: 150, bloom: { months: [6, 9], colour: 'White, ageing to green', swatch: '#eef0e4' },
    foliage: 'Broad, oval, toothed leaves' }),
  p({ id: 'physocarpus-diabolo', commonName: 'Ninebark', botanicalName: 'Physocarpus opulifolius', cultivar: 'Diabolo', type: 'shrub',
    sun: ['full', 'part'], soils: ['clay', 'loam', 'sandy'], drainage: ['well', 'moderate'], moisture: 'average',
    heightCm: [180, 240], spreadCm: [180, 240], spacingCm: 180, bloom: { months: [6, 6], colour: 'Pinkish-white clusters', swatch: '#efd3d6' },
    foliage: 'Deep purple, lobed leaves; peeling bark' }),
  p({ id: 'cornus-sericea', commonName: 'Red osier dogwood', botanicalName: 'Cornus sericea', type: 'shrub',
    sun: ['full', 'part', 'shade'], soils: ['clay', 'loam'], drainage: ['poor', 'moderate', 'well'], moisture: 'moist',
    heightCm: [180, 270], spreadCm: [240, 300], spacingCm: 240, bloom: { months: [5, 6], colour: 'Creamy white', swatch: '#f1ecd8' },
    foliage: 'Oval leaves turning red in fall; bright red winter stems' }),
  p({ id: 'rhus-gro-low', commonName: 'Fragrant sumac', botanicalName: 'Rhus aromatica', cultivar: 'Gro-Low', type: 'shrub',
    sun: ['full', 'part'], soils: ['sandy', 'loam', 'clay'], drainage: ['well'], moisture: 'dry',
    heightCm: [60, 90], spreadCm: [180, 240], spacingCm: 180, bloom: { months: [4, 4], colour: 'Small yellow catkins', swatch: '#d8c450' },
    foliage: 'Glossy, three-part leaves turning orange-red in fall' }),
  p({ id: 'buxus-green-velvet', commonName: 'Boxwood', botanicalName: 'Buxus', cultivar: 'Green Velvet', type: 'shrub',
    sun: ['part', 'full'], soils: ['loam', 'clay'], drainage: ['well'], moisture: 'average',
    heightCm: [90, 120], spreadCm: [90, 120], spacingCm: 90,
    foliage: 'Small, glossy, evergreen leaves' }),

  p({ id: 'schizachyrium-the-blues', commonName: 'Little bluestem', botanicalName: 'Schizachyrium scoparium', cultivar: 'The Blues', type: 'grass',
    sun: ['full'], soils: ['sandy', 'loam'], drainage: ['well'], moisture: 'dry',
    heightCm: [60, 90], spreadCm: [30, 45], spacingCm: 40,
    foliage: 'Upright blue-green blades turning copper in fall' }),
  p({ id: 'calamagrostis-karl-foerster', commonName: 'Feather reed grass', botanicalName: 'Calamagrostis × acutiflora', cultivar: 'Karl Foerster', type: 'grass',
    sun: ['full', 'part'], soils: ['clay', 'loam'], drainage: ['moderate', 'well'], moisture: 'average',
    heightCm: [120, 150], spreadCm: [45, 60], spacingCm: 50, bloom: { months: [6, 7], colour: 'Pinkish plumes ageing to wheat', swatch: '#cdb68a' },
    foliage: 'Stiff, upright green blades' }),
  p({ id: 'hakonechloa-aureola', commonName: 'Japanese forest grass', botanicalName: 'Hakonechloa macra', cultivar: 'Aureola', type: 'grass',
    sun: ['part', 'shade'], soils: ['loam'], drainage: ['well', 'moderate'], moisture: 'moist',
    heightCm: [30, 45], spreadCm: [45, 60], spacingCm: 45,
    foliage: 'Cascading gold blades with green stripes' }),

  p({ id: 'allium-schoenoprasum', commonName: 'Chives', botanicalName: 'Allium schoenoprasum', type: 'herb',
    sun: ['full', 'part'], soils: ['loam', 'sandy'], drainage: ['well'], moisture: 'average',
    heightCm: [25, 45], spreadCm: [25, 30], spacingCm: 25, bloom: { months: [5, 6], colour: 'Lavender pompoms', swatch: '#b48ac9' },
    foliage: 'Hollow, grass-like, onion-scented leaves' }),
  p({ id: 'salvia-officinalis', commonName: 'Garden sage', botanicalName: 'Salvia officinalis', type: 'herb',
    sun: ['full'], soils: ['sandy', 'loam'], drainage: ['well'], moisture: 'dry',
    heightCm: [45, 60], spreadCm: [45, 75], spacingCm: 45, bloom: { months: [6, 7], colour: 'Blue-violet', swatch: '#6f73b8' },
    foliage: 'Soft, grey-green, textured leaves' }),
  p({ id: 'mentha-spicata', commonName: 'Spearmint', botanicalName: 'Mentha spicata', type: 'herb',
    sun: ['full', 'part'], soils: ['loam', 'clay'], drainage: ['moderate', 'poor'], moisture: 'moist',
    heightCm: [30, 60], spreadCm: [45, 90], spacingCm: 45, bloom: { months: [7, 8], colour: 'Pale lilac spikes', swatch: '#c3b2d6' },
    foliage: 'Bright green, toothed leaves; spreads quickly by runners' }),

  p({ id: 'tomato-sungold', commonName: 'Cherry tomato', botanicalName: 'Solanum lycopersicum', cultivar: 'Sungold', type: 'vegetable',
    sun: ['full'], soils: ['loam', 'sandy'], drainage: ['well'], moisture: 'average',
    heightCm: [150, 240], spreadCm: [60, 90], spacingCm: 60, bloom: { months: [6, 9], colour: 'Small yellow flowers', swatch: '#e8c63a' },
    foliage: 'Divided, strongly scented leaves; needs staking' }),
  p({ id: 'lettuce-black-seeded-simpson', commonName: 'Leaf lettuce', botanicalName: 'Lactuca sativa', cultivar: 'Black Seeded Simpson', type: 'vegetable',
    sun: ['full', 'part'], soils: ['loam'], drainage: ['well', 'moderate'], moisture: 'moist',
    heightCm: [15, 25], spreadCm: [20, 30], spacingCm: 25,
    foliage: 'Frilly, light green leaves' }),
  p({ id: 'zucchini-black-beauty', commonName: 'Zucchini', botanicalName: 'Cucurbita pepo', cultivar: 'Black Beauty', type: 'vegetable',
    sun: ['full'], soils: ['loam'], drainage: ['well'], moisture: 'average',
    heightCm: [60, 90], spreadCm: [90, 150], spacingCm: 90, bloom: { months: [7, 9], colour: 'Large yellow flowers', swatch: '#e7a923' },
    foliage: 'Very large, lobed, prickly leaves' }),
  p({ id: 'bean-provider', commonName: 'Bush bean', botanicalName: 'Phaseolus vulgaris', cultivar: 'Provider', type: 'vegetable',
    sun: ['full'], soils: ['loam', 'sandy'], drainage: ['well'], moisture: 'average',
    heightCm: [40, 50], spreadCm: [15, 25], spacingCm: 15, bloom: { months: [7, 8], colour: 'Small purple flowers', swatch: '#8a62a8' },
    foliage: 'Heart-shaped leaflets in threes' }),
]
