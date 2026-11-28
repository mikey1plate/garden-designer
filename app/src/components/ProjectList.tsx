import { useState } from 'react'
import { supabase } from '../lib/supabase'
import type { SavedPlan } from '../storage/plans'

const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })

function edited(iso: string, now = Date.now()) {
  const mins = Math.round((Date.parse(iso) - now) / 60000)
  if (mins > -1) return 'Edited just now'
  if (mins > -60) return `Edited ${rtf.format(mins, 'minute')}`
  if (mins > -60 * 24) return `Edited ${rtf.format(Math.round(mins / 60), 'hour')}`
  return `Edited ${new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`
}

type Props = {
  plans: SavedPlan[]
  currentId: string | null
  signedIn: boolean
  onOpen: (id: string) => void
  onNew: () => void
  onSample: () => void
  onRename: (id: string, name: string) => void
  onDelete: (id: string) => void
  onBack?: () => void
}

export function ProjectList({ plans, currentId, signedIn, onOpen, onNew, onSample, onRename, onDelete, onBack }: Props) {
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)

  function saveName(id: string) {
    const name = renaming?.name.trim()
    if (name) onRename(id, name.slice(0, 80))
    setRenaming(null)
  }

  return (
    <main className="projects">
      <div className="projects-head">
        <h2>My gardens</h2>
        <div className="row-actions">
          {onBack && <button type="button" onClick={onBack}>Back to the plan</button>}
          <button type="button" onClick={onSample}>Open the sample garden</button>
          <button type="button" className="primary" onClick={onNew}>New garden</button>
        </div>
      </div>
      <p className="projects-note">
        {signedIn ? 'Gardens are saved on this device and to your account.'
          : supabase ? 'Gardens are saved on this device. Sign in to keep them on every device.'
          : 'Gardens are saved on this device.'}
      </p>

      {plans.length === 0 ? (
        <p className="empty">No saved gardens yet. Start a new garden or open the sample to try things out.</p>
      ) : (
        <ul className="project-list">
          {plans.map((p) => {
            const beds = p.plan.beds.filter((b) => b.closed).length
            const plants = p.plan.plantings.length
            return (
              <li key={p.id} className={p.id === currentId ? 'is-current' : undefined}>
                {renaming?.id === p.id ? (
                  <form className="rename" onSubmit={(e) => { e.preventDefault(); saveName(p.id) }}>
                    <label htmlFor={`rename-${p.id}`} className="visually-hidden">Garden name</label>
                    <input id={`rename-${p.id}`} value={renaming.name} maxLength={80} autoFocus onChange={(e) => setRenaming({ id: p.id, name: e.target.value })} onBlur={() => saveName(p.id)} />
                  </form>
                ) : (
                  <button type="button" className="project-open" onClick={() => onOpen(p.id)}>
                    <span className="project-name">{p.name}{p.id === currentId && <span className="current-tag"> (open now)</span>}</span>
                    <span className="project-meta">
                      {edited(p.updatedAt)} · {beds} {beds === 1 ? 'bed' : 'beds'} · {plants} {plants === 1 ? 'plant' : 'plants'}
                    </span>
                  </button>
                )}
                {confirming === p.id ? (
                  <div className="confirm" role="alert">
                    <span>Delete “{p.name}”? This can’t be undone.</span>
                    <button type="button" className="danger" onClick={() => { onDelete(p.id); setConfirming(null) }}>Delete</button>
                    <button type="button" onClick={() => setConfirming(null)}>Keep it</button>
                  </div>
                ) : (
                  <div className="row-actions">
                    <button type="button" onClick={() => setRenaming({ id: p.id, name: p.name })}>Rename</button>
                    <button type="button" className="quiet-danger" onClick={() => setConfirming(p.id)}>Delete</button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </main>
  )
}
