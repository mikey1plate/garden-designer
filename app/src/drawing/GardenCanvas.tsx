import { useEffect, useRef, useState, type Dispatch, type KeyboardEvent, type PointerEvent, type ReactNode, type SetStateAction } from 'react'
import {
  EMPTY, PLAN_SIZE, addCorner, canClose, close, commit, commitFrom, dist, fromStroke, insertVertex, midpoint, moveVertex,
  type History, type Outline, type Pt,
} from './outline'

export type Method = 'corners' | 'freehand' | null

type Props = {
  history: History
  setHistory: Dispatch<SetStateAction<History>>
  method: Method
  setMethod: (m: Method) => void
  tools?: ReactNode
}

type Drag = { index: number; before: Outline; moved: boolean }

const HIT_PX = 22 // touch-sized hit radius around corners and the closing point
const NUDGE = 5
const SMOOTH_PX = 12 // freehand wobble smaller than this on screen is ignored
const MIN_EDGE_PX = 56 // no add-corner dot on edges shorter than this

export function GardenCanvas({ history, setHistory, method, setMethod, tools }: Props) {
  const svgRef = useRef<SVGSVGElement>(null)
  const [unit, setUnit] = useState(1) // plan units per screen pixel
  const [stroke, setStroke] = useState<Pt[] | null>(null)
  const [hover, setHover] = useState<Pt | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const o = history.present
  const view = o.closed ? 'edit' : o.points.length ? 'corners' : method ?? 'intro'
  const hasPlan = view !== 'intro'

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      if (width && height) setUnit(PLAN_SIZE / Math.min(width, height))
    })
    ro.observe(svg)
    return () => ro.disconnect()
  }, [hasPlan])

  function toPlan(e: PointerEvent): Pt {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svgRef.current!.getScreenCTM()!.inverse())
    return { x: p.x, y: p.y }
  }

  function cancel() {
    if (o.points.length && !o.closed) setHistory((h) => commit(h, EMPTY))
    setMethod(null)
    setStroke(null)
    setNotice(null)
  }

  function onPointerDown(e: PointerEvent<SVGSVGElement>) {
    if (e.button !== 0) return
    const p = toPlan(e)
    setNotice(null)
    if (view === 'corners') {
      const first = o.points[0]
      if (first && o.points.length >= 3 && dist(p, first) < HIT_PX * unit) {
        if (canClose(o.points)) setHistory((h) => commit(h, close(h.present)))
        else setNotice('Those corners are too close together to make a garden. Spread them out.')
      } else setHistory((h) => commit(h, addCorner(h.present, p)))
    } else if (view === 'freehand') {
      e.currentTarget.setPointerCapture(e.pointerId)
      setStroke([p])
    }
  }

  function onPointerMove(e: PointerEvent<SVGSVGElement>) {
    const p = toPlan(e)
    if (stroke) setStroke([...stroke, p])
    else if (drag) {
      setHistory((h) => ({ ...h, present: moveVertex(h.present, drag.index, p) }))
      if (!drag.moved) setDrag({ ...drag, moved: true })
    } else if (view === 'corners' && e.pointerType !== 'touch') setHover(p)
  }

  function onPointerUp() {
    if (stroke) {
      const next = fromStroke(stroke, SMOOTH_PX * unit)
      setStroke(null)
      if (next) setHistory((h) => commit(h, next))
      else setNotice('That shape is too small to be a garden. Try a bigger loop around the edge.')
    }
    if (drag) {
      if (drag.moved) setHistory((h) => commitFrom(h, drag.before, h.present))
      setDrag(null)
    }
  }

  function startDrag(e: PointerEvent, index: number, before: Outline, inserted?: Outline) {
    e.stopPropagation()
    svgRef.current!.setPointerCapture(e.pointerId)
    if (inserted) setHistory((h) => ({ ...h, present: inserted }))
    setDrag({ index, before, moved: !!inserted })
  }

  function onCornerKey(e: KeyboardEvent, i: number) {
    const step = e.shiftKey ? NUDGE * 4 : NUDGE
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]
    if (!d) return
    e.preventDefault()
    const p = o.points[i]
    setHistory((h) => commit(h, moveVertex(h.present, i, { x: p.x + d[0], y: p.y + d[1] })))
  }

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && (view === 'corners' || view === 'freehand') && cancel()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const pts = o.points.map((p) => `${p.x},${p.y}`).join(' ')
  const last = o.points[o.points.length - 1]
  const closable = view === 'corners' && o.points.length >= 3

  const instruction = {
    corners: o.points.length === 0 ? 'Tap each corner of your garden in turn.'
      : closable ? 'Tap the first corner to finish the shape.' : 'Tap the next corner.',
    freehand: 'Drag around the edge of your garden, then let go.',
    edit: 'Drag a corner to adjust it. Drag a small dot on an edge to add a corner.',
    intro: '',
  }[view]

  return (
    <main className="canvas">
      <div className="canvas-bar">
        {tools}
        {view !== 'intro' && (
          <div className="canvas-status">
            <p role="status">{notice ?? instruction}</p>
            {closable && (
              <button type="button" onClick={() => setHistory((h) => commit(h, close(h.present)))} disabled={!canClose(o.points)}>
                Finish shape
              </button>
            )}
            {(view === 'corners' || view === 'freehand') && <button type="button" onClick={cancel}>Cancel</button>}
          </div>
        )}
      </div>

      {view === 'intro' ? (
        <div className="first-run">
          <h2>Draw your garden</h2>
          <p>Start with the outline of the whole space, or a single bed. You can adjust the edges afterwards.</p>
          <div className="first-run-actions">
            <button type="button" className="primary" onClick={() => setMethod('corners')}>Tap corners</button>
            <button type="button" className="primary" onClick={() => setMethod('freehand')}>Sketch freehand</button>
          </div>
          <div className="first-run-actions secondary">
            <button type="button" disabled>Open the sample garden</button>
            <button type="button" disabled>My projects</button>
          </div>
        </div>
      ) : (
        <svg
          ref={svgRef}
          className={`plan plan-${view}`}
          viewBox={`0 0 ${PLAN_SIZE} ${PLAN_SIZE}`}
          role="application"
          aria-label="Garden plan"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onPointerLeave={() => setHover(null)}
        >
          <defs>
            <pattern id="plan-grid" width="50" height="50" patternUnits="userSpaceOnUse">
              <circle cx="25" cy="25" r={1.4 * unit} className="grid-dot" />
            </pattern>
          </defs>
          <rect width={PLAN_SIZE} height={PLAN_SIZE} className="plan-paper" />
          <rect width={PLAN_SIZE} height={PLAN_SIZE} fill="url(#plan-grid)" />

          {o.closed && <polygon points={pts} className="outline outline-closed" />}
          {!o.closed && o.points.length > 0 && <polyline points={pts} className="outline" />}
          {view === 'corners' && last && hover && <line x1={last.x} y1={last.y} x2={hover.x} y2={hover.y} className="outline-preview" />}
          {stroke && <polyline points={stroke.map((p) => `${p.x},${p.y}`).join(' ')} className="outline outline-stroke" />}

          {view === 'edit' && o.points.map((p, i) => {
            const q = o.points[(i + 1) % o.points.length]
            if (dist(p, q) < MIN_EDGE_PX * unit) return null
            const m = midpoint(p, q)
            return (
              <g key={`m${i}`} className="mid-handle" onPointerDown={(e) => startDrag(e, i + 1, o, insertVertex(o, i, m))}>
                <circle cx={m.x} cy={m.y} r={HIT_PX * unit} className="hit" />
                <circle cx={m.x} cy={m.y} r={4 * unit} className="dot" />
              </g>
            )
          })}

          {o.points.map((p, i) => (
            <g
              key={i}
              className={`corner${closable && i === 0 ? ' corner-close' : ''}`}
              tabIndex={view === 'edit' ? 0 : -1}
              role={view === 'edit' ? 'button' : undefined}
              aria-label={view === 'edit' ? `Corner ${i + 1} of ${o.points.length}. Use the arrow keys to move it.` : undefined}
              onKeyDown={(e) => view === 'edit' && onCornerKey(e, i)}
              onPointerDown={view === 'edit' ? (e) => startDrag(e, i, o) : undefined}
            >
              {view === 'edit' && <circle cx={p.x} cy={p.y} r={HIT_PX * unit} className="hit" />}
              {closable && i === 0 && <circle cx={p.x} cy={p.y} r={14 * unit} className="close-ring" />}
              <circle cx={p.x} cy={p.y} r={7 * unit} className="dot" />
            </g>
          ))}
        </svg>
      )}
    </main>
  )
}
