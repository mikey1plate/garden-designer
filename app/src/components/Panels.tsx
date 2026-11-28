// Shared panel contents: shown in sidebars on desktop and in the bottom sheet on phones.
import { useState } from 'react'
import { dist } from '../drawing/outline'
import {
  DRAINAGE_LABELS, SOIL_LABELS, SUN_HINTS, SUN_LABELS, bedAt, bedOutsideGarden, findBed, findPlanting, plantingsIn,
  type Bed, type Plan, type Target,
} from '../drawing/plan'
import { formatArea, formatLength } from '../drawing/scale'
import { PlantSketch } from '../catalogue/CataloguePanel'
import { PLANTS } from '../catalogue/plants'
import { TYPE_LABELS, formatSize } from '../catalogue/search'
import { sizeSourceLabel } from '../catalogue/size'
import { checkPlanting, type Concern } from '../checks/concerns'
import { ConcernList } from '../checks/ConcernList'

type DetailsProps = {
  plan: Plan
  target: Target | null
  onUpdateBed: (id: string, patch: Partial<Omit<Bed, 'id'>>) => void
  onDeleteBed: (id: string) => void
  onStartOver: () => void
  onChooseAnother: (plantingId: string) => void
  onRemovePlanting: (plantingId: string) => void
  onConcernAction: (plantingId: string, c: Concern) => void
}

export function DetailsPanel({ plan, target, onUpdateBed, onDeleteBed, onStartOver, onChooseAnother, onRemovePlanting, onConcernAction }: DetailsProps) {
  const garden = plan.outline
  const bed = target && target !== 'outline' ? findBed(plan, target) : undefined
  const planting = target ? findPlanting(plan, target) : undefined
  const plant = planting && PLANTS.find((p) => p.id === planting.plantId)

  if (planting && plant) {
    const unit = garden.scale?.unit
    return (
      <div className="panel planting-details">
        <figure className="plate">
          <PlantSketch plant={plant} />
          <figcaption>Illustration to come: placeholder sketch</figcaption>
        </figure>
        <header>
          <h3>{plant.commonName}{plant.cultivar && <> ‘{plant.cultivar}’</>}</h3>
          <i className="botanical">{plant.botanicalName}</i>
        </header>
        <ConcernList
          concerns={checkPlanting(plan, planting, (id) => PLANTS.find((p) => p.id === id))}
          onAction={(c) => onConcernAction(planting.id, c)}
          okMessage={`No concerns: this plant suits ${bedAt(plan, planting)?.name ?? 'its bed'}.`}
        />
        <dl className="facts">
          <dt>Bed</dt><dd>{bedAt(plan, planting)?.name ?? 'Not in a bed'}</dd>
          <dt>Type</dt><dd>{TYPE_LABELS[plant.type]}</dd>
          <dt>Mature spread</dt><dd>{formatSize(plant.spreadCm, unit)}</dd>
          <dt>Shown</dt><dd>{formatSize([plant.spreadCm[1], plant.spreadCm[1]], unit)} across{garden.scale ? '' : ' (estimate)'}</dd>
          <dt>Mature height</dt><dd>{formatSize(plant.heightCm, unit)}</dd>
        </dl>
        <p className="source">{sizeSourceLabel(plant)}</p>
        {!garden.scale && <p className="empty">Sizes are estimates until you add a measurement with Scale.</p>}
        <div className="row-actions">
          <button type="button" onClick={() => onChooseAnother(planting.id)}>Choose another plant</button>
          <button type="button" className="quiet-danger" onClick={() => onRemovePlanting(planting.id)}>Remove</button>
        </div>
      </div>
    )
  }

  if (bed?.closed) {
    // Keyed on the name so an undo that renames the bed refreshes the field.
    return <BedDetails key={`${bed.id}:${bed.name}`} bed={bed} plantCount={plantingsIn(plan, bed.id).length} outside={bedOutsideGarden(bed, garden)} onUpdate={(p) => onUpdateBed(bed.id, p)} onDelete={() => onDeleteBed(bed.id)} />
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

function BedDetails({ bed, plantCount, outside, onUpdate, onDelete }: { bed: Bed; plantCount: number; outside: boolean; onUpdate: (p: Partial<Omit<Bed, 'id'>>) => void; onDelete: () => void }) {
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

      <button type="button" className="quiet-danger" onClick={onDelete}>
        {plantCount ? `Delete bed and its ${plantCount === 1 ? 'plant' : `${plantCount} plants`}` : 'Delete bed'}
      </button>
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
