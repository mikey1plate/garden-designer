// Shared panel contents: shown in sidebars on desktop and in the bottom sheet on phones.
import { useState } from 'react'
import { dist } from '../drawing/outline'
import {
  DRAINAGE_LABELS, SOIL_LABELS, SUN_HINTS, SUN_LABELS, bedOutsideGarden, findBed,
  type Bed, type Plan, type Target,
} from '../drawing/plan'
import { formatArea, formatLength } from '../drawing/scale'

export function CataloguePanel() {
  return (
    <div className="panel">
      <label htmlFor="plant-search" className="visually-hidden">Search plants</label>
      <input id="plant-search" type="search" placeholder="Search plants" disabled />
      <p className="empty">The plant catalogue will appear here.</p>
    </div>
  )
}

type DetailsProps = {
  plan: Plan
  target: Target | null
  onUpdateBed: (id: string, patch: Partial<Omit<Bed, 'id'>>) => void
  onDeleteBed: (id: string) => void
  onStartOver: () => void
}

export function DetailsPanel({ plan, target, onUpdateBed, onDeleteBed, onStartOver }: DetailsProps) {
  const garden = plan.outline
  const bed = target && target !== 'outline' ? findBed(plan, target) : undefined

  if (bed?.closed) {
    // Keyed on the name so an undo that renames the bed refreshes the field.
    return <BedDetails key={`${bed.id}:${bed.name}`} bed={bed} outside={bedOutsideGarden(bed, garden)} onUpdate={(p) => onUpdateBed(bed.id, p)} onDelete={() => onDeleteBed(bed.id)} />
  }

  if (target === 'outline' && garden.closed) {
    const s = garden.scale
    const perimeter = garden.points.reduce((sum, p, i) => sum + dist(p, garden.points[(i + 1) % garden.points.length]), 0)
    return (
      <div className="panel">
        <h3>Garden outline</h3>
        {s ? (
          <dl className="facts">
            <dt>Area</dt><dd>{formatArea(garden.points, s)}</dd>
            <dt>Perimeter</dt><dd>{formatLength(perimeter, s)}</dd>
            <dt>Beds</dt><dd>{plan.beds.filter((b) => b.closed).length}</dd>
          </dl>
        ) : (
          <p className="empty">Use Scale to enter one real length, and the garden's size will appear here.</p>
        )}
        <button type="button" className="quiet-danger" onClick={onStartOver}>Start over</button>
      </div>
    )
  }

  return (
    <div className="panel">
      <p className="empty">
        {garden.closed ? 'Select a bed or the garden outline to see its details.' : 'Draw your garden to get started.'}
      </p>
    </div>
  )
}

function BedDetails({ bed, outside, onUpdate, onDelete }: { bed: Bed; outside: boolean; onUpdate: (p: Partial<Omit<Bed, 'id'>>) => void; onDelete: () => void }) {
  const [name, setName] = useState(bed.name)

  function saveName() {
    const next = name.trim()
    if (!next) setName(bed.name)
    else if (next !== bed.name) onUpdate({ name: next })
  }

  return (
    <div className="panel">
      <div className="field">
        <label htmlFor="bed-name">Bed name</label>
        <input
          id="bed-name"
          value={name}
          maxLength={40}
          onChange={(e) => setName(e.target.value)}
          onBlur={saveName}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      </div>
      {outside && <p className="caution">Part of this bed is outside the garden outline.</p>}

      <Choice legend="Sunlight" name="sun" value={bed.sun} labels={SUN_LABELS} hints={SUN_HINTS} onChange={(sun) => onUpdate({ sun })} />
      <Choice legend="Soil" name="soil" value={bed.soil} labels={SOIL_LABELS} onChange={(soil) => onUpdate({ soil })} />
      <Choice legend="Drainage" name="drainage" value={bed.drainage} labels={DRAINAGE_LABELS} onChange={(drainage) => onUpdate({ drainage })} />

      <button type="button" className="quiet-danger" onClick={onDelete}>Delete bed</button>
    </div>
  )
}

function Choice<K extends string>({ legend, name, value, labels, hints, onChange }: {
  legend: string; name: string; value: K; labels: Record<K, string>; hints?: Record<K, string>; onChange: (v: K) => void
}) {
  return (
    <fieldset className="choice">
      <legend>{legend}</legend>
      {(Object.keys(labels) as K[]).map((k) => (
        <label key={k} className={k === 'unknown' ? 'is-unknown' : undefined}>
          <input type="radio" name={name} checked={value === k} onChange={() => onChange(k)} />
          <span>{labels[k]}{hints?.[k] && <small>{hints[k]}</small>}</span>
        </label>
      ))}
    </fieldset>
  )
}
