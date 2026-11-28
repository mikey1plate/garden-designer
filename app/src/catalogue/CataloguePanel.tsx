import { useMemo, useState } from 'react'
import { DRAINAGE_PHRASE, suitsBed } from '../checks/concerns'
import { DRAINAGE_LABELS, SOIL_LABELS, SUN_LABELS, type Bed } from '../drawing/plan'
import type { LengthUnit } from '../drawing/scale'
import { PLANTS, type Plant, type PlantType } from './plants'
import { sizeSourceLabel } from './size'
import { TYPE_FILTERS, TYPE_LABELS, formatMonths, formatSize, searchPlants } from './search'

const MOISTURE_LABELS = { dry: 'Dry', average: 'Average', moist: 'Moist' }

type Props = {
  unit?: LengthUnit
  /** Set while the gardener is choosing a plant for a bed, e.g. "Choose a plant for Fence Bed". */
  choosingFor?: string
  /** While choosing: narrow the list to plants that suit this bed's recorded conditions. */
  suitedTo?: Bed
  onChoose?: (plantId: string) => void
  onCancelChoose?: () => void
  /** Present when plants can be placed: enables dragging rows (desktop) and "Place on plan". */
  onPlace?: (plantId: string) => void
  onDragPlant?: (plantId: string | null) => void
}

export function CataloguePanel({ unit = 'm', choosingFor, suitedTo, onChoose, onCancelChoose, onPlace, onDragPlant }: Props) {
  const [query, setQuery] = useState('')
  const [type, setType] = useState<PlantType | 'all'>('all')
  const [openId, setOpenId] = useState<string | null>(null)
  const [showAll, setShowAll] = useState(false)
  const filterBed = choosingFor && suitedTo && !showAll ? suitedTo : undefined
  const results = useMemo(
    () => searchPlants(PLANTS, query, type).filter((p) => !filterBed || suitsBed(p, filterBed)),
    [query, type, filterBed],
  )
  const conditions = suitedTo
    ? [suitedTo.sun !== 'unknown' && SUN_LABELS[suitedTo.sun], suitedTo.soil !== 'unknown' && SOIL_LABELS[suitedTo.soil], suitedTo.drainage !== 'unknown' && DRAINAGE_PHRASE[suitedTo.drainage]]
      .filter(Boolean).join(', ').toLowerCase()
    : ''
  const open = PLANTS.find((p) => p.id === openId)

  if (open && !choosingFor) return <Specimen plant={open} unit={unit} onBack={() => setOpenId(null)} onPlace={onPlace} />

  return (
    <div className="panel catalogue">
      {choosingFor && (
        <div className="choosing" role="status">
          <p>{choosingFor}</p>
          <button type="button" onClick={onCancelChoose}>Cancel</button>
        </div>
      )}
      {choosingFor && suitedTo && (
        <div className="suited-filter">
          <span>{showAll ? 'Showing all plants' : `Suited to ${suitedTo.name}${conditions ? `: ${conditions}` : ''}`}</span>
          <button type="button" onClick={() => setShowAll(!showAll)}>{showAll ? `Only plants suited to ${suitedTo.name}` : 'Show all plants'}</button>
        </div>
      )}
      <label htmlFor="plant-search" className="visually-hidden">Search plants by common or botanical name</label>
      <input id="plant-search" type="search" placeholder="Search plants" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" />
      <div className="type-filters" role="group" aria-label="Plant type">
        {TYPE_FILTERS.map((f) => (
          <button key={f.value} type="button" aria-pressed={type === f.value} onClick={() => setType(f.value)}>{f.label}</button>
        ))}
      </div>
      <p className="result-count" role="status">
        {results.length ? `${results.length} ${results.length === 1 ? 'plant' : 'plants'}`
          : filterBed && !query ? `No plants in this catalogue suit ${filterBed.name}. Show all plants to choose anyway.`
          : `No plants match “${query}”. Try a common or botanical name.`}
      </p>
      <ul className="results">
        {results.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              className="result"
              onClick={() => (choosingFor ? onChoose?.(p.id) : setOpenId(p.id))}
              draggable={!!onDragPlant && !choosingFor}
              onDragStart={(e) => { e.dataTransfer.setData('text/plain', p.commonName); e.dataTransfer.effectAllowed = 'copy'; onDragPlant?.(p.id) }}
              onDragEnd={() => onDragPlant?.(null)}
            >
              <PlantSketch plant={p} className="thumb" />
              <span className="result-text">
                <span className="result-name">{p.commonName}{p.cultivar && <> ‘{p.cultivar}’</>}</span>
                <i className="botanical">{p.botanicalName}</i>
                <span className="result-meta">{TYPE_LABELS[p.type]} · {p.sun.map((s) => SUN_LABELS[s]).join(', ')} · <span className="nowrap">{formatSize(p.heightCm, unit)} tall</span></span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Specimen({ plant: p, unit, onBack, onPlace }: { plant: Plant; unit: LengthUnit; onBack: () => void; onPlace?: (id: string) => void }) {
  return (
    <article className="panel specimen" aria-labelledby="specimen-name">
      <div className="specimen-actions">
        <button type="button" className="back" onClick={onBack}>Back to results</button>
        {onPlace && <button type="button" className="primary" onClick={() => onPlace(p.id)}>Place on plan</button>}
      </div>
      <figure className="plate">
        <PlantSketch plant={p} />
        <figcaption>Illustration to come: placeholder sketch</figcaption>
      </figure>
      <header>
        <h3 id="specimen-name">{p.commonName}{p.cultivar && <> ‘{p.cultivar}’</>}</h3>
        <i className="botanical">{p.botanicalName}</i>
        <span className="result-meta">{TYPE_LABELS[p.type]}</span>
      </header>
      <dl className="facts">
        <dt>Sun</dt><dd>{p.sun.map((s) => SUN_LABELS[s]).join(', ')}</dd>
        <dt>Soil</dt><dd>{p.soils.map((s) => SOIL_LABELS[s]).join(', ')}</dd>
        <dt>Drainage</dt><dd>{p.drainage.map((d) => DRAINAGE_LABELS[d]).join(', ')}</dd>
        <dt>Moisture</dt><dd>{MOISTURE_LABELS[p.moisture]}</dd>
        <dt>Height</dt><dd>{formatSize(p.heightCm, unit)}</dd>
        <dt>Spread</dt><dd>{formatSize(p.spreadCm, unit)}</dd>
        <dt>Size</dt><dd className="size-source">{sizeSourceLabel(p).replace(/^Size: /, '')}</dd>
        {p.spacingCm && <><dt>Spacing</dt><dd>{formatSize([p.spacingCm, p.spacingCm], unit)} apart</dd></>}
        {p.bloom && <><dt>Bloom</dt><dd><span className="swatch" style={{ background: p.bloom.swatch }} aria-hidden="true" />{formatMonths(p.bloom.months)}, {p.bloom.colour.toLowerCase()}</dd></>}
        <dt>Foliage</dt><dd>{p.foliage}</dd>
      </dl>
      <p className={p.verified ? 'source' : 'source caution'}>{p.source}</p>
    </article>
  )
}

/** Placeholder field-guide sketch per plant type, hand-coloured with the bloom colour. */
export function PlantSketch({ plant, className }: { plant: Plant; className?: string }) {
  const bloom = plant.bloom?.swatch ?? 'transparent'
  return (
    <svg viewBox="0 0 48 48" className={`sketch ${className ?? ''}`} role="img" aria-label={`Sketch of ${plant.commonName}`}>
      {plant.type === 'perennial' && (
        <>
          <path d="M24 44V18M24 34c-6-1-9-5-10-9M24 28c5-1 8-4 9-8" />
          <path d="M14 25c3 0 6 2 7 5M33 20c-3 1-5 3-6 6" />
          <circle cx="24" cy="13" r="6" fill={bloom} className="wash" />
          {[0, 60, 120, 180, 240, 300].map((a) => <ellipse key={a} cx="24" cy="6.5" rx="2.4" ry="4" transform={`rotate(${a} 24 13)`} fill={bloom} className="wash" />)}
          <circle cx="24" cy="13" r="2.6" className="centre" />
        </>
      )}
      {plant.type === 'shrub' && (
        <>
          <path d="M6 42c-2-10 3-20 10-23 2-7 13-9 17-3 7 0 12 7 10 14 3 5 0 12-4 12z" />
          <path d="M24 42V28M24 34l-6-5M24 31l7-6M16 42l3-7M32 42l-2-6" />
          {[[15, 24], [28, 19], [36, 27], [21, 31], [34, 35]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="2.6" fill={bloom} className="wash" />)}
        </>
      )}
      {plant.type === 'grass' && (
        <>
          <path d="M24 44C22 30 16 20 8 14M24 44c0-14 0-24 1-34M24 44c2-12 8-22 16-27M24 44c-1-9-5-15-11-20M24 44c2-9 5-14 10-18" />
          {plant.bloom && <path d="M25 10c-1-3 1-6 2-7M8 14c-1-3 0-5 1-6M40 17c1-3 3-4 4-5" stroke={bloom} strokeWidth="2.4" />}
        </>
      )}
      {plant.type === 'herb' && (
        <>
          <path d="M18 44V16M30 44V20M24 44V12" />
          {[[18, 22], [18, 32], [24, 18], [24, 28], [30, 26], [30, 36]].map(([x, y]) => (
            <path key={`${x}${y}`} d={`M${x} ${y}c-5-1-6-4-6-6 3 0 5 2 6 6zM${x} ${y}c5-1 6-4 6-6-3 0-5 2-6 6z`} className="leaf" />
          ))}
          {plant.bloom && [[18, 13], [24, 9], [30, 17]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="3" fill={bloom} className="wash" />)}
        </>
      )}
      {plant.type === 'vegetable' && (
        <>
          <path d="M24 44V20M24 30c-8 0-13-5-14-11 7 0 12 4 14 11zM24 26c7-1 11-6 12-12-6 0-11 5-12 12z" className="leaf" />
          <circle cx="16" cy="36" r="5" fill={bloom} className="wash" />
          <circle cx="33" cy="36" r="4" fill={bloom} className="wash" />
        </>
      )}
    </svg>
  )
}
