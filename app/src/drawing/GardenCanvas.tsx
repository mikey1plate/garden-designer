import { useEffect, useMemo, useRef, useState, type DragEvent, type Dispatch, type FormEvent, type KeyboardEvent, type PointerEvent, type ReactNode, type SetStateAction } from 'react'
import { PLANTS, type Plant } from '../catalogue/plants'
import { ASSUMED_METRES_PER_UNIT, footprintRadius } from '../catalogue/size'
import { checkPlanting, worstLevel, type Concern } from '../checks/concerns'
import { ConcernIcon } from '../checks/ConcernList'
import {
  EMPTY, PLAN_SIZE, addCorner, area, canClose, clampToPlan, close, commit, commitFrom, dist, insertVertex, midpoint, moveVertex,
  type History, type Outline, type Pt,
} from './outline'
import {
  SUN_LABELS, addPlanting, bedAt, bedOutsideGarden, centroid, findBed, findPlanting, getShape, newPlantingId, removeBed,
  removePlanting, setShape, updatePlanting,
  type Plan, type Planting, type Target,
} from './plan'
import { METRES_PER_FOOT, formatArea, formatLength, parseLength, scaleFromEdge, type LengthUnit } from './scale'
import { gridStepFor, refsForDraggedCorner, refsForNewCorner, snapPoint, snapShape, type Ref, type Snap, type SnapContext } from './snap'
import { kindPhrase, shapeFromStroke, type ShapeKind } from './recognise'
import {
  BUTTON_STEP, FIT, MAX_ZOOM, MIN_ZOOM, gesture, isFit, screenFraction, viewBox, viewSize, wheelRatio, zoomPercent,
  type Frac, type View,
} from './viewport'

export type Method = 'corners' | 'freehand' | null
/** Placing a plant: choosing one (no plantId yet), tapping its spot, or swapping an existing planting. */
export type Placing = { bedId?: string; plantId?: string; replaceId?: string; suitedTo?: string }

type Props = {
  history: History<Plan>
  setHistory: Dispatch<SetStateAction<History<Plan>>>
  method: Method
  setMethod: (m: Method) => void
  measuring: boolean
  setMeasuring: (m: boolean) => void
  target: Target | null
  setTarget: (t: Target | null) => void
  onBedFinished: (id: string) => void
  placing: Placing | null
  setPlacing: (p: Placing | null) => void
  onAddPlant: (bedId: string) => void
  onChooseAnother: (plantingId: string) => void
  onConcernAction: (plantingId: string, c: Concern) => void
  dragPlantId: string | null
  onSample: () => void
  onProjects?: () => void
  tools?: ReactNode
}

type Drag = { index: number; before: Plan; moved: boolean }
type PlantDrag = { id: string; before: Plan; moved: boolean }

const HIT_PX = 22 // touch-sized hit radius around corners and the closing point
const NUDGE = 5
const SMOOTH_PX = 12 // freehand wobble smaller than this on screen is ignored
const MIN_EDGE_PX = 56 // no add-corner dot on edges shorter than this
const MIN_LABEL_PX = 36 // no length label on edges shorter than this
const LABEL_OFFSET_PX = 16
const MIN_HIT_PX = 12 // a tiny plant is still easy to tap and drag; its drawn size stays true
const TAP_SLOP_PX = 8 // a touch that moves further than this is a drag, not a tap
const MID: Frac = { x: 0.5, y: 0.5 }
const HOLD_MS = 400 // pressing and holding a finger this long places a point without snapping
const SNAP_KEY = 'garden-designer:snap'
const plantById = (id: string) => PLANTS.find((p) => p.id === id)

const toPoints = (pts: Pt[]) => pts.map((p) => `${p.x},${p.y}`).join(' ')

export function GardenCanvas(props: Props) {
  const { history, setHistory, method, setMethod, measuring, setMeasuring, target, setTarget, onBedFinished, tools } = props
  const { placing, setPlacing, onAddPlant, onChooseAnother, onConcernAction, dragPlantId } = props
  const { onSample, onProjects } = props
  const svgRef = useRef<SVGSVGElement>(null)
  const [vp, setVp] = useState<View>(FIT) // which part of the plan is showing; not saved and not undoable
  const [size, setSize] = useState(0) // side of the square plan window on screen, in pixels
  const [panning, setPanning] = useState(false)
  const [spaceDown, setSpaceDown] = useState(false)
  const [zoomNote, setZoomNote] = useState('')
  const [snapOn, setSnapOn] = useState(() => {
    try { return localStorage.getItem(SNAP_KEY) !== 'off' } catch { return true }
  })
  const [snapHit, setSnapHit] = useState<Snap | null>(null) // the snap being shown while hovering or dragging
  const hold = useRef<{ timer: number | null; x: number; y: number; active: boolean }>({ timer: null, x: 0, y: 0, active: false })
  // After a sketch is cleaned up, the offer to go back to the hand-drawn outline lasts until anything else changes.
  type Offer = { shape: Target; sketch: Outline; kind: ShapeKind }
  const pendingOffer = useRef<Offer | null>(null)
  const [offer, setOffer] = useState<(Offer & { plan: Plan }) | null>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ view0: View; mid0: Frac; dist0: number } | null>(null)
  const pan = useRef<{ id: number; view0: View; frac0: Frac; x: number; y: number; moved: boolean; isTap: boolean; shape: string | null } | null>(null)
  const tap = useRef<{ id: number; p: Pt; x: number; y: number; moved: boolean } | null>(null)
  const settled = useRef(false) // a pinch just ended: ignore the finger still down until it lifts
  const [stroke, setStroke] = useState<Pt[] | null>(null)
  const [hover, setHover] = useState<Pt | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [plantDrag, setPlantDrag] = useState<PlantDrag | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [edge, setEdge] = useState<number | null>(null)
  const [lengthText, setLengthText] = useState('')
  const [lengthUnit, setLengthUnit] = useState<LengthUnit>('m')
  const [lengthError, setLengthError] = useState<string | null>(null)

  const plan = history.present
  const garden = plan.outline
  // The shape being drawn or edited: the outline until it is closed, then whatever is selected.
  const t: Target | null = garden.closed ? (getShape(plan, target) ? target : null) : 'outline'
  const o = getShape(plan, t)
  const drawingBed = t !== null && t !== 'outline' && !o!.closed
  const view = !garden.closed
    ? garden.points.length ? 'corners' : method ?? 'intro'
    : measuring ? 'measure'
    : drawingBed ? (o!.points.length ? 'corners' : method ?? 'choose')
    : placing?.plantId && !placing.replaceId ? 'place'
    : 'select'
  const drawing = view === 'corners' || view === 'freehand' || view === 'choose'
  const hasPlan = view !== 'intro'
  const unit = size ? viewSize(vp) / size : 1 // plan units per screen pixel, so handles and tolerances keep their on-screen size
  const gridStep = gridStepFor(unit, garden.scale) // the dots drawn are the points that snap
  const scale = garden.scale
  const selectedPlanting = target ? findPlanting(plan, target) : undefined
  const placingPlant = placing?.plantId ? plantById(placing.plantId) : undefined
  const placingBed = placing?.bedId ? findBed(plan, placing.bedId) : undefined
  // Rechecked on every change, so moving a plant or editing a bed updates the feedback immediately.
  const concerns = useMemo(() => new Map(plan.plantings.map((pl) => [pl.id, checkPlanting(plan, pl, plantById)])), [plan])
  const selConcerns = selectedPlanting ? concerns.get(selectedPlanting.id) ?? [] : []
  const topConcern = selConcerns[0]

  /** Mature spread as a radius in plan units. Before the plan has a measurement an assumed scale keeps plants in proportion. */
  function radius(plant: Plant, which: 0 | 1 = 1) {
    return footprintRadius(plant, scale?.metresPerUnit ?? ASSUMED_METRES_PER_UNIT, which)
  }

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      if (width && height) setSize(Math.min(width, height))
    })
    ro.observe(svg)
    return () => ro.disconnect()
  }, [hasPlan])

  useEffect(() => {
    if (!measuring) { setEdge(null); setLengthError(null) }
  }, [measuring])

  // Wheel and trackpad pinch zoom toward the pointer. Registered by hand because React's wheel listener cannot cancel page scroll.
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const f = screenFraction(svg.getBoundingClientRect(), e.clientX, e.clientY)
      setVp((v) => gesture(v, f, wheelRatio(e.deltaY, e.deltaMode, e.ctrlKey), f))
    }
    svg.addEventListener('wheel', onWheel, { passive: false })
    return () => svg.removeEventListener('wheel', onWheel)
  }, [hasPlan])

  useEffect(() => {
    const editing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))
    const down = (e: globalThis.KeyboardEvent) => {
      if (!hasPlan || editing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) {
        setSpaceDown(true)
        if (e.target === document.body) e.preventDefault() // keep the page from scrolling
      } else if (e.key === '+' || e.key === '=') setVp((v) => gesture(v, MID, BUTTON_STEP, MID))
      else if (e.key === '-' || e.key === '_') setVp((v) => gesture(v, MID, 1 / BUTTON_STEP, MID))
      else if (e.key === '0') setVp(FIT)
      else if (e.key === 's' || e.key === 'S') setSnapOn((on) => !on)
    }
    const up = (e: globalThis.KeyboardEvent) => { if (e.code === 'Space') setSpaceDown(false) }
    const blur = () => { setSpaceDown(false); pointers.current.clear() }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    }
  }, [hasPlan])

  // Tell screen readers the zoom level once it settles, not on every wheel tick.
  useEffect(() => {
    if (!hasPlan) return
    const t = setTimeout(() => setZoomNote(isFit(vp) ? '' : `Zoom ${zoomPercent(vp)}`), 400)
    return () => clearTimeout(t)
  }, [vp, hasPlan])

  useEffect(() => {
    try { localStorage.setItem(SNAP_KEY, snapOn ? 'on' : 'off') } catch { /* storage blocked: the choice lasts for this visit */ }
  }, [snapOn])

  // The plan that results from a clean-up is the first one after it: the offer belongs to that exact plan,
  // so any later edit, undo or redo takes it away.
  useEffect(() => {
    if (pendingOffer.current) {
      const next = pendingOffer.current
      pendingOffer.current = null
      setOffer({ ...next, plan })
    } else setOffer((o) => (o && o.plan !== plan ? null : o))
  }, [plan])

  function toPlan(e: { clientX: number; clientY: number }): Pt {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svgRef.current!.getScreenCTM()!.inverse())
    return { x: p.x, y: p.y }
  }

  /** Applies a change to the active shape as one undo step. */
  function change(fn: (shape: Outline) => Outline) {
    if (!t) return
    setHistory((h) => commit(h, setShape(h.present, t, fn(getShape(h.present, t)!))))
  }

  function finish(next: Outline) {
    change(() => next)
    if (t === 'outline') setTarget('outline')
    else if (t) onBedFinished(t)
  }

  function cancel() {
    if (t === 'outline') {
      if (garden.points.length) setHistory((h) => commit(h, { ...h.present, outline: EMPTY }))
    } else if (t) {
      setHistory((h) => commit(h, removeBed(h.present, t)))
      setTarget(null)
    }
    setMethod(null)
    setStroke(null)
    setNotice(null)
  }

  function pickEdge(i: number) {
    const unitNow = scale?.unit ?? lengthUnit
    setEdge(i)
    setLengthUnit(unitNow)
    setLengthError(null)
    if (scale) {
      const metres = dist(garden.points[i], garden.points[(i + 1) % garden.points.length]) * scale.metresPerUnit
      setLengthText(String(+(unitNow === 'ft' ? metres / METRES_PER_FOOT : metres).toFixed(2)))
    } else setLengthText('')
  }

  function setScale(e: FormEvent) {
    e.preventDefault()
    if (edge === null) return
    const length = parseLength(lengthText, lengthUnit)
    if (typeof length === 'string') return setLengthError(length)
    const a = garden.points[edge], b = garden.points[(edge + 1) % garden.points.length]
    setHistory((h) => commit(h, { ...h.present, outline: { ...h.present.outline, scale: scaleFromEdge(a, b, length, lengthUnit) } }))
    setMeasuring(false)
  }

  const fractionOf = (e: { clientX: number; clientY: number }) => screenFraction(svgRef.current!.getBoundingClientRect(), e.clientX, e.clientY)

  function armHold(e: PointerEvent<SVGSVGElement>) {
    const h = hold.current
    if (h.timer) window.clearTimeout(h.timer)
    h.active = false
    h.timer = null
    if (e.pointerType !== 'touch') return
    h.x = e.clientX
    h.y = e.clientY
    h.timer = window.setTimeout(() => { h.active = true; h.timer = null; setSnapHit(null) }, HOLD_MS)
  }

  function disarmHold() {
    const h = hold.current
    if (h.timer) window.clearTimeout(h.timer)
    h.timer = null
    h.active = false
  }

  /** What a new point can snap to: the outline and every finished bed except the shape being edited. */
  function snapContext(refs: Ref[]): SnapContext {
    const shapes: Pt[][] = []
    if (garden.closed && t !== 'outline') shapes.push(garden.points)
    for (const b of plan.beds) if (b.closed && b.id !== t) shapes.push(b.points)
    return {
      unit,
      corners: shapes.flat(),
      edges: shapes.flatMap((pts) => pts.map((q, i) => [q, pts[(i + 1) % pts.length]] as [Pt, Pt])),
      refs,
      gridStep,
    }
  }

  /** Snaps a point being drawn or dragged, unless snapping is off or bypassed (Alt or Shift held, or a held touch). */
  function snapTo(p: Pt, refs: Ref[], mods?: { altKey: boolean; shiftKey: boolean }): Snap | null {
    if (!snapOn || hold.current.active || mods?.altKey || mods?.shiftKey) return null
    return snapPoint(p, snapContext(refs))
  }

  /** Abandons whatever a single finger had started (a stroke, a corner drag, a pending tap) when a second finger lands. */
  function cancelInteractions() {
    setStroke(null)
    setSnapHit(null)
    disarmHold()
    tap.current = null
    if (drag) {
      if (drag.moved) setHistory((h) => ({ ...h, present: drag.before }))
      setDrag(null)
    }
    if (plantDrag) {
      if (plantDrag.moved) setHistory((h) => ({ ...h, present: plantDrag.before }))
      setPlantDrag(null)
    }
  }

  function startPinch() {
    const svg = svgRef.current!
    const [a, b] = [...pointers.current.values()]
    for (const id of pointers.current.keys()) { try { svg.setPointerCapture(id) } catch { /* pointer already gone */ } }
    pan.current = null
    setPanning(false)
    pinch.current = {
      view0: vp,
      mid0: fractionOf({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 }),
      dist0: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
    }
  }

  function updatePinch() {
    const g = pinch.current
    const [a, b] = [...pointers.current.values()]
    if (!g || !b) return
    setVp(gesture(g.view0, g.mid0, Math.hypot(a.x - b.x, a.y - b.y) / g.dist0, fractionOf({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 })))
  }

  function beginPan(e: PointerEvent<SVGSVGElement>, isTap: boolean, shape: string | null = null) {
    e.currentTarget.setPointerCapture(e.pointerId)
    pan.current = { id: e.pointerId, view0: vp, frac0: fractionOf(e), x: e.clientX, y: e.clientY, moved: !isTap, isTap, shape }
    if (!isTap) setPanning(true)
  }

  // Runs first for every pointer, before any shape's own handler, so pinch and pan can take over a touch.
  function onPointerDownCapture(e: PointerEvent<SVGSVGElement>) {
    if (e.button > 1) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size >= 2) {
      e.stopPropagation()
      cancelInteractions()
      startPinch()
      return
    }
    settled.current = false
    armHold(e)
    if (e.button === 1) e.preventDefault() // no browser autoscroll on middle click
    if (e.button === 1 || spaceDown) {
      e.stopPropagation()
      beginPan(e, false)
    } else if (view === 'select' && !(e.target as Element).closest('[data-handle]')) {
      // On empty canvas or a bed or the outline: a tap selects it, a drag pans the view.
      e.stopPropagation()
      beginPan(e, true, (e.target as Element).closest('[data-shape]')?.getAttribute('data-shape') ?? null)
    }
  }

  function onPointerDown(e: PointerEvent<SVGSVGElement>) {
    if (e.button !== 0) return
    const p = toPlan(e)
    setNotice(null)
    if (view === 'freehand') {
      e.currentTarget.setPointerCapture(e.pointerId)
      setStroke([p])
    } else if (view === 'corners' || view === 'place') {
      // Acted on when the pointer lifts, so a second finger can turn the touch into a pinch instead.
      tap.current = { id: e.pointerId, p, x: e.clientX, y: e.clientY, moved: false }
    }
  }

  function runTap(p: Pt, mods: { altKey: boolean; shiftKey: boolean }) {
    if (view === 'corners' && o) {
      const first = o.points[0]
      if (first && o.points.length >= 3 && dist(p, first) < HIT_PX * unit) {
        if (canClose(o.points)) finish(close(o))
        else setNotice('Those corners are too close together to make a shape. Spread them out.')
      } else {
        const sn = snapTo(p, refsForNewCorner(o.points), mods)
        change((s) => addCorner(s, sn?.point ?? p))
      }
    } else if (view === 'place' && placing?.plantId) {
      const bed = bedAt(plan, p)
      if (!bed) setNotice(placingBed ? `Tap inside ${placingBed.name}.` : 'Tap inside a bed.')
      else if (placingBed && bed.id !== placingBed.id) setNotice(`That spot is in ${bed.name}. Tap inside ${placingBed.name}.`)
      else plant(placing.plantId, p)
    }
  }

  function plant(plantId: string, p: Pt) {
    const pl: Planting = { id: newPlantingId(), plantId, x: p.x, y: p.y }
    setHistory((h) => commit(h, addPlanting(h.present, pl)))
    setPlacing(null)
    setHover(null)
    setTarget(pl.id)
  }

  // Desktop: drag a plant from the catalogue onto a bed.
  function onDragOver(e: DragEvent<SVGSVGElement>) {
    if (!dragPlantId || view !== 'select') return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
    setHover(toPlan(e))
  }

  function onDrop(e: DragEvent<SVGSVGElement>) {
    if (!dragPlantId || view !== 'select') return
    e.preventDefault()
    const p = toPlan(e)
    setHover(null)
    if (bedAt(plan, p)) plant(dragPlantId, p)
    else setNotice('Drop the plant inside a bed.')
  }

  function startPlantDrag(e: PointerEvent, id: string) {
    if (view !== 'select') return
    e.stopPropagation()
    svgRef.current!.setPointerCapture(e.pointerId)
    setTarget(id)
    setNotice(null)
    setPlantDrag({ id, before: plan, moved: false })
  }

  function onPlantingKey(e: KeyboardEvent, pl: Planting) {
    const step = e.shiftKey ? NUDGE * 4 : NUDGE
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setTarget(pl.id); return }
    if (!d) return
    e.preventDefault()
    const next = { x: pl.x + d[0], y: pl.y + d[1] }
    if (!bedAt(plan, next)) return setNotice('Plants need to stay inside a bed.')
    setHistory((h) => commit(h, updatePlanting(h.present, pl.id, next)))
  }

  function onPointerMove(e: PointerEvent<SVGSVGElement>) {
    const known = pointers.current.get(e.pointerId)
    if (known) { known.x = e.clientX; known.y = e.clientY }
    if (pinch.current && pointers.current.size >= 2) return updatePinch()
    const pn = pan.current
    if (pn && pn.id === e.pointerId) {
      if (!pn.moved && Math.hypot(e.clientX - pn.x, e.clientY - pn.y) < TAP_SLOP_PX) return
      if (!pn.moved) { pn.moved = true; setPanning(true) }
      return setVp(gesture(pn.view0, pn.frac0, 1, fractionOf(e)))
    }
    if (settled.current) return
    const h = hold.current
    if (h.timer && Math.hypot(e.clientX - h.x, e.clientY - h.y) > TAP_SLOP_PX) { window.clearTimeout(h.timer); h.timer = null } // moved: not a hold
    const tp = tap.current
    if (tp && tp.id === e.pointerId && !tp.moved && Math.hypot(e.clientX - tp.x, e.clientY - tp.y) > TAP_SLOP_PX) tp.moved = true
    const p = toPlan(e)
    if (stroke) setStroke([...stroke, p])
    else if (plantDrag) {
      setHistory((h) => ({ ...h, present: updatePlanting(h.present, plantDrag.id, p) }))
      if (!plantDrag.moved) setPlantDrag({ ...plantDrag, moved: true })
    } else if (drag && t) {
      const sn = snapTo(p, refsForDraggedCorner(o!.points, drag.index), e)
      setSnapHit(sn)
      setHistory((h) => ({ ...h, present: setShape(h.present, t, moveVertex(getShape(h.present, t)!, drag.index, sn?.point ?? p)) }))
      if (!drag.moved) setDrag({ ...drag, moved: true })
    } else if (view === 'corners' && e.pointerType !== 'touch') {
      const sn = snapTo(p, refsForNewCorner(o?.points ?? []), e)
      setSnapHit(sn)
      setHover(sn?.point ?? p) // the preview line goes to where the corner would land
    } else if (view === 'place' && e.pointerType !== 'touch') setHover(p)
  }

  function onPointerUp(e: PointerEvent<SVGSVGElement>) {
    pointers.current.delete(e.pointerId)
    const held = hold.current.active // read before it is cleared: a held touch places its point unsnapped
    if (pointers.current.size === 0) disarmHold()
    setSnapHit(null)
    if (pinch.current) {
      if (pointers.current.size < 2) { pinch.current = null; settled.current = true }
      if (pointers.current.size === 0) settled.current = false
      return
    }
    const pn = pan.current
    if (pn && pn.id === e.pointerId) {
      pan.current = null
      setPanning(false)
      if (!pn.moved && pn.isTap && e.type === 'pointerup') { setNotice(null); setTarget(pn.shape) }
      return
    }
    if (settled.current) {
      if (pointers.current.size === 0) settled.current = false
      return
    }
    const tp = tap.current
    if (tp && tp.id === e.pointerId) {
      tap.current = null
      if (!tp.moved && e.type === 'pointerup') {
        hold.current.active = held
        runTap(tp.p, e)
        hold.current.active = false
      }
    }
    if (stroke) {
      const r = shapeFromStroke(stroke, SMOOTH_PX * unit)
      setStroke(null)
      if (!r) setNotice('That shape is too small. Try a bigger loop around the edge.')
      else {
        let outline = r.outline
        // A cleaned-up shape also snaps, as a whole, onto nearby corners, edges or grid points; a plain sketch does not.
        if (r.kind && snapOn && !held && !e.altKey && !e.shiftKey) {
          outline = { ...outline, points: snapShape(outline.points, snapContext([])).points.map(clampToPlan) }
        }
        if (r.kind && t) pendingOffer.current = { shape: t, sketch: r.sketch, kind: r.kind }
        finish(outline)
      }
    }
    if (drag) {
      if (drag.moved) setHistory((h) => commitFrom(h, drag.before, h.present))
      setDrag(null)
    }
    if (plantDrag) {
      const pl = findPlanting(plan, plantDrag.id)
      if (plantDrag.moved && pl && !bedAt(plan, pl)) {
        setHistory((h) => ({ ...h, present: plantDrag.before })) // dropped outside every bed: put it back
        setNotice('Plants need to stay inside a bed.')
      } else if (plantDrag.moved) setHistory((h) => commitFrom(h, plantDrag.before, h.present))
      setPlantDrag(null)
    }
  }

  function startDrag(e: PointerEvent, index: number, inserted?: Outline) {
    e.stopPropagation()
    svgRef.current!.setPointerCapture(e.pointerId)
    if (inserted && t) setHistory((h) => ({ ...h, present: setShape(h.present, t, inserted) }))
    setDrag({ index, before: plan, moved: !!inserted })
  }

  /** Replaces the cleaned-up shape with the hand-drawn one, as a single undoable step. */
  function keepSketch() {
    if (!offer) return
    const { shape, sketch } = offer
    setHistory((h) => {
      const current = getShape(h.present, shape)
      return current ? commit(h, setShape(h.present, shape, { ...current, points: sketch.points, closed: true })) : h
    })
    setOffer(null)
  }

  function onCornerKey(e: KeyboardEvent, i: number) {
    const step = e.shiftKey ? NUDGE * 4 : NUDGE
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]
    if (!d || !o) return
    e.preventDefault()
    const p = o.points[i]
    change((s) => moveVertex(s, i, { x: p.x + d[0], y: p.y + d[1] }))
  }

  function useWholeGarden() {
    finish({ points: garden.points, closed: true })
  }

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (view === 'measure') setMeasuring(false)
      else if (view === 'place') setPlacing(null)
      else if (drawing) cancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const editing = view === 'select' && o ? o : null
  // A shape with many corners (a cleaned-up circle) shows only some handles until they are far enough apart to use.
  const handleStride = (() => {
    if (!editing || editing.points.length <= 12) return 1
    const perimeter = editing.points.reduce((sum, q, i) => sum + dist(q, editing.points[(i + 1) % editing.points.length]), 0)
    const gap = perimeter / editing.points.length / unit
    return gap >= 30 ? 1 : Math.min(8, 2 ** Math.ceil(Math.log2(30 / gap)))
  })()
  const closable = view === 'corners' && !!o && o.points.length >= 3
  const last = o?.points[o.points.length - 1]
  const selectedBed = t && t !== 'outline' ? findBed(plan, t) : undefined
  const thing = t === 'outline' || !garden.closed ? 'garden' : 'bed'

  const instruction = {
    intro: '',
    corners: !o?.points.length ? `Tap each corner of the ${thing} in turn.`
      : closable ? `Tap the first corner to finish the ${thing}.` : 'Tap the next corner.',
    freehand: `Drag around the edge of the ${thing}, then let go.`,
    choose: 'How do you want to draw this bed?',
    measure: edge === null ? 'Tap an edge of the garden whose real length you know.' : '',
    place: placingPlant ? `Tap a spot in ${placingBed?.name ?? 'a bed'} for the ${placingPlant.commonName.toLowerCase()}.` : '',
    select: selectedPlanting
      ? topConcern ? '' : `${plantById(selectedPlanting.plantId)?.commonName ?? 'This plant'} suits this spot in ${bedAt(plan, selectedPlanting)?.name ?? 'the bed'}.`
      : editing
      ? selectedBed && bedOutsideGarden(selectedBed, garden)
        ? 'Part of this bed is outside the garden outline. Drag its corners inside.'
        : 'Drag a corner to adjust it. Drag a small dot on an edge to add a corner.'
      : plan.beds.some((b) => b.closed) ? 'Tap a bed to edit it, or its + to add a plant.' : 'Use Add bed to draw a bed inside your garden.',
  }[view]

  return (
    <main className="canvas">
      <div className="canvas-bar">
        {tools}
        {view !== 'intro' && (
          <div className="canvas-status">
            {scale && editing && <span className="plan-area">Area {formatArea(editing.points, scale)}</span>}
            {instruction && <p role="status">{notice ?? instruction}</p>}
            {view === 'select' && offer && offer.plan === plan && target === offer.shape && (
              <div className="cleanup-note" role="status">
                <p>Cleaned up as {kindPhrase(offer.kind)}.</p>
                <button type="button" onClick={keepSketch}>Keep my sketch</button>
              </div>
            )}
            {view === 'choose' && (
              <>
                <button type="button" onClick={() => setMethod('corners')}>Tap corners</button>
                <button type="button" onClick={() => setMethod('freehand')}>Sketch freehand</button>
                {plan.beds.every((b) => b.id === t || !b.closed) && (
                  <button type="button" onClick={useWholeGarden}>Use the whole garden</button>
                )}
              </>
            )}
            {view === 'measure' && edge !== null && (
              <form className="measure-form" onSubmit={setScale} noValidate>
                <label htmlFor="edge-length">Length of this edge</label>
                <input
                  id="edge-length"
                  inputMode="decimal"
                  autoComplete="off"
                  autoFocus
                  value={lengthText}
                  onChange={(e) => { setLengthText(e.target.value); setLengthError(null) }}
                  aria-invalid={!!lengthError}
                  aria-describedby={lengthError ? 'edge-length-error' : undefined}
                />
                <div className="unit-toggle" role="group" aria-label="Unit">
                  {(['m', 'ft'] as const).map((u) => (
                    <button key={u} type="button" aria-pressed={lengthUnit === u} onClick={() => { setLengthUnit(u); setLengthError(null) }}>
                      {u === 'm' ? 'metres' : 'feet'}
                    </button>
                  ))}
                </div>
                <button type="submit" className="primary">Set scale</button>
                {lengthError && <p id="edge-length-error" className="field-error" role="alert">{lengthError}</p>}
              </form>
            )}
            {closable && (
              <button type="button" onClick={() => finish(close(o!))} disabled={!canClose(o!.points)}>Finish shape</button>
            )}
            {view === 'measure' && <button type="button" onClick={() => setMeasuring(false)}>Cancel</button>}
            {view === 'place' && <button type="button" onClick={() => setPlacing(null)}>Cancel</button>}
            {view === 'select' && selectedPlanting && topConcern && (
              <div className={`status-concern concern-${topConcern.level}`} role="status">
                <ConcernIcon level={topConcern.level} />
                <p>
                  <strong>{topConcern.title}.</strong> {notice ?? topConcern.message}
                  {selConcerns.length > 1 && <span className="more"> {selConcerns.length - 1} more in Details.</span>}
                </p>
                {topConcern.action && <button type="button" onClick={() => onConcernAction(selectedPlanting.id, topConcern)}>{topConcern.action.label}</button>}
              </div>
            )}
            {view === 'select' && selectedPlanting && (
              <>
                <button type="button" onClick={() => onChooseAnother(selectedPlanting.id)}>Choose another plant</button>
                <button type="button" onClick={() => { setHistory((h) => commit(h, removePlanting(h.present, selectedPlanting.id))); setTarget(null) }}>Remove</button>
                <button type="button" className="primary" onClick={() => setTarget(null)}>Keep</button>
              </>
            )}
            {drawing && <button type="button" onClick={cancel}>Cancel</button>}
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
            <button type="button" onClick={onSample}>Open the sample garden</button>
            {onProjects && <button type="button" onClick={onProjects}>My gardens</button>}
          </div>
        </div>
      ) : (
        <svg
          ref={svgRef}
          className={`plan plan-${view}${panning ? ' is-panning' : ''}${spaceDown ? ' can-pan' : ''}`}
          viewBox={viewBox(vp)}
          // Anchored to the bottom so the plan stays put while the instructions above it change length.
          preserveAspectRatio="xMidYMax meet"
          role="application"
          aria-label="Garden plan"
          onPointerDownCapture={onPointerDownCapture}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onPointerLeave={() => { setHover(null); setSnapHit(null) }}
          onDragOver={onDragOver}
          onDrop={onDrop}
          onDragLeave={() => setHover(null)}
        >
          <defs>
            <pattern id="plan-grid" x={-gridStep / 2} y={-gridStep / 2} width={gridStep} height={gridStep} patternUnits="userSpaceOnUse">
              <circle cx={gridStep / 2} cy={gridStep / 2} r={1.4 * unit} className="grid-dot" />
            </pattern>
          </defs>
          <rect width={PLAN_SIZE} height={PLAN_SIZE} className="plan-paper" />
          <rect width={PLAN_SIZE} height={PLAN_SIZE} fill="url(#plan-grid)" />

          {garden.closed && (
            <polygon
              points={toPoints(garden.points)}
              className={`outline outline-closed${t === 'outline' ? ' is-selected' : ''}`}
              data-shape="outline"
            />
          )}

          {plan.beds.filter((b) => b.closed).map((b) => (
            <g key={b.id} className={`bed sun-${b.sun}${b.id === t ? ' is-selected' : ''}`} data-shape={b.id}>
              <polygon points={toPoints(b.points)} />
            </g>
          ))}
          {[...plan.plantings]
            .map((pl) => ({ pl, plant: plantById(pl.plantId) }))
            .filter((x): x is { pl: Planting; plant: Plant } => !!x.plant)
            .sort((a, b) => b.plant.spreadCm[1] - a.plant.spreadCm[1]) // small plants on top of big ones
            .map(({ pl, plant }) => (
              <g
                key={pl.id}
                data-handle
                className={`footprint${pl.id === target ? ' is-selected' : ''}${scale ? '' : ' unscaled'} level-${worstLevel(concerns.get(pl.id) ?? []) ?? 'ok'}${selConcerns.some((c) => c.neighbourId === pl.id) ? ' is-neighbour' : ''}`}
                style={{ ['--bloom' as string]: plant.bloom?.swatch ?? 'var(--sun-part)' }}
                tabIndex={view === 'select' ? 0 : -1}
                role="button"
                aria-label={`${plant.commonName}${plant.cultivar ? ` ${plant.cultivar}` : ''}. Use the arrow keys to move it.`}
                onPointerDown={(e) => startPlantDrag(e, pl.id)}
                onKeyDown={(e) => onPlantingKey(e, pl)}
              >
                <circle cx={pl.x} cy={pl.y} r={Math.max(radius(plant), MIN_HIT_PX * unit)} className="hit" />
                <circle cx={pl.x} cy={pl.y} r={radius(plant)} className="spread" />
                {plant.spreadCm[0] < plant.spreadCm[1] && <circle cx={pl.x} cy={pl.y} r={radius(plant, 0)} className="spread-min" />}
                <circle cx={pl.x} cy={pl.y} r={2.5 * unit} className="stem" />
              </g>
            ))}

          {plan.plantings.map((pl) => {
            const level = worstLevel(concerns.get(pl.id) ?? [])
            const plant = plantById(pl.plantId)
            if (!level || !plant) return null
            const off = Math.max(radius(plant) * 0.71, 9 * unit) // top-right of the footprint
            const x = pl.x + off, y = pl.y - off, k = unit
            return (
              <g key={`badge${pl.id}`} className={`badge badge-${level}`} aria-hidden="true">
                {level === 'warning'
                  ? <path d={`M${x} ${y - 9 * k}L${x + 9 * k} ${y + 7 * k}H${x - 9 * k}z`} className="shape" />
                  : <circle cx={x} cy={y} r={8 * k} className="shape" />}
                <path d={`M${x} ${y - 3.5 * k}v${5 * k}`} className="mark" />
                <circle cx={x} cy={y + 4 * k} r={1.1 * k} className="dot" />
              </g>
            )
          })}

          {plan.beds.filter((b) => b.closed).map((b) => {
            const c = centroid(b.points)
            return (
              <text key={`n${b.id}`} x={c.x} y={c.y} className="bed-label" fontSize={13 * unit}>
                <tspan x={c.x} dy={-0.35 * 13 * unit}>{b.name}</tspan>
                <tspan x={c.x} dy={1.25 * 13 * unit} className="bed-label-sun">{SUN_LABELS[b.sun] === 'Unknown' ? 'Sun unknown' : SUN_LABELS[b.sun]}</tspan>
              </text>
            )
          })}

          {o && !o.closed && o.points.length > 0 && <polyline points={toPoints(o.points)} className="outline" />}
          {view === 'corners' && last && hover && <line x1={last.x} y1={last.y} x2={hover.x} y2={hover.y} className="outline-preview" />}
          {stroke && <polyline points={toPoints(stroke)} className="outline outline-stroke" />}

          {scale && (editing ?? (view === 'measure' ? garden : null))?.points.map((p, i, pts) => {
            const q = pts[(i + 1) % pts.length]
            const len = dist(p, q)
            if (len < MIN_LABEL_PX * unit) return null
            const m = midpoint(p, q), side = Math.sign(area(pts)) || 1
            const nx = ((q.y - p.y) * side) / len, ny = (-(q.x - p.x) * side) / len // outward unit normal
            // Mostly-vertical edges: anchor the text beside the line instead of centring it across it.
            const anchor = Math.abs(nx) > 0.6 ? (nx > 0 ? 'start' : 'end') : 'middle'
            const off = (anchor === 'middle' ? LABEL_OFFSET_PX : LABEL_OFFSET_PX / 2) * unit
            return (
              <text key={`l${i}`} x={m.x + nx * off} y={m.y + ny * off} textAnchor={anchor} className="edge-label" fontSize={12.5 * unit}>
                {formatLength(len, scale)}
              </text>
            )
          })}

          {view === 'measure' && garden.points.map((p, i) => {
            const q = garden.points[(i + 1) % garden.points.length]
            return (
              <line
                key={`e${i}`}
                data-handle
                x1={p.x} y1={p.y} x2={q.x} y2={q.y}
                className={`edge-pick${edge === i ? ' edge-picked' : ''}`}
                tabIndex={0}
                role="button"
                aria-label={`Edge ${i + 1} of ${garden.points.length}`}
                aria-pressed={edge === i}
                onPointerDown={(e) => { e.stopPropagation(); pickEdge(i) }}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), pickEdge(i))}
              />
            )
          })}

          {/* Hidden while a plant is selected so the + never sits on top of the plant being reviewed. */}
          {view === 'select' && !plantDrag && !selectedPlanting && plan.beds.filter((b) => b.closed).map((b) => {
            const c = centroid(b.points)
            const y = c.y + 44 * unit // below the two-line bed label
            return (
              <g
                key={`add${b.id}`}
                data-handle
                className="bed-add"
                role="button"
                tabIndex={0}
                aria-label={`Add a plant to ${b.name}`}
                onPointerDown={(e) => { e.stopPropagation(); onAddPlant(b.id) }}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onAddPlant(b.id))}
              >
                <circle cx={c.x} cy={y} r={HIT_PX * unit} className="hit" />
                <circle cx={c.x} cy={y} r={13 * unit} className="disc" />
                <path d={`M${c.x - 6 * unit} ${y}h${12 * unit}M${c.x} ${y - 6 * unit}v${12 * unit}`} className="plus" />
              </g>
            )
          })}

          {selectedPlanting && (() => {
            const room = selConcerns.find((c) => c.edges)
            const bed = bedAt(plan, selectedPlanting)
            if (!room || !bed) return null
            return room.edges!.map((i) => {
              const a = bed.points[i], b = bed.points[(i + 1) % bed.points.length]
              return <line key={`ov${i}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={`edge-conflict edge-${room.level}`} />
            })
          })()}

          {selectedPlanting && (() => {
            const plant = plantById(selectedPlanting.plantId)
            if (!plant) return null
            const y = selectedPlanting.y - radius(plant) - 8 * unit
            const flag = selConcerns.find((c) => c.level !== 'pending')
            return (
              <text x={selectedPlanting.x} y={flag ? y - 15 * unit : y} className="planting-label" fontSize={13 * unit}>
                <tspan x={selectedPlanting.x}>{plant.commonName}</tspan>
                {flag && <tspan x={selectedPlanting.x} dy={15 * unit} className={`label-${flag.level}`}>{flag.title}</tspan>}
              </text>
            )
          })()}

          {hover && (view === 'place' || dragPlantId) && (() => {
            const plant = placingPlant ?? (dragPlantId ? plantById(dragPlantId) : undefined)
            if (!plant) return null
            const ok = !!bedAt(plan, hover) && (!placingBed || bedAt(plan, hover)?.id === placingBed.id)
            return (
              <g className={`footprint ghost${ok ? '' : ' not-allowed'}`} style={{ ['--bloom' as string]: plant.bloom?.swatch ?? 'var(--sun-part)' }}>
                <circle cx={hover.x} cy={hover.y} r={radius(plant)} className="spread" />
                <circle cx={hover.x} cy={hover.y} r={2.5 * unit} className="stem" />
              </g>
            )
          })()}

          {editing && editing.points.map((p, i) => {
            const q = editing.points[(i + 1) % editing.points.length]
            if (dist(p, q) < MIN_EDGE_PX * unit) return null
            const m = midpoint(p, q)
            return (
              <g key={`m${i}`} data-handle className="mid-handle" onPointerDown={(e) => startDrag(e, i + 1, insertVertex(editing, i, m))}>
                <circle cx={m.x} cy={m.y} r={HIT_PX * unit} className="hit" />
                <circle cx={m.x} cy={m.y} r={4 * unit} className="dot" />
              </g>
            )
          })}

          {snapHit && snapOn && (
            <g className="snap" aria-hidden="true">
              {snapHit.guides.map((g, i) => <line key={i} x1={g.from.x} y1={g.from.y} x2={g.to.x} y2={g.to.y} className="snap-line" />)}
              <circle cx={snapHit.point.x} cy={snapHit.point.y} r={(snapHit.kind === 'corner' || snapHit.kind === 'edge' ? 11 : 5) * unit} className="snap-ring" />
              <text x={snapHit.point.x} y={snapHit.point.y - 18 * unit} className="snap-label" fontSize={12 * unit}>{snapHit.label}</text>
            </g>
          )}

          {(editing || view === 'corners') && o?.points.map((p, i) => (editing && i % handleStride ? null : (
            <g
              key={i}
              data-handle
              className={`corner${closable && i === 0 ? ' corner-close' : ''}`}
              tabIndex={editing ? 0 : -1}
              role={editing ? 'button' : undefined}
              aria-label={editing ? `Corner ${i + 1} of ${o.points.length}. Use the arrow keys to move it.` : undefined}
              onKeyDown={(e) => editing && onCornerKey(e, i)}
              onPointerDown={editing ? (e) => startDrag(e, i) : undefined}
            >
              {editing && <circle cx={p.x} cy={p.y} r={HIT_PX * unit} className="hit" />}
              {closable && i === 0 && <circle cx={p.x} cy={p.y} r={14 * unit} className="close-ring" />}
              <circle cx={p.x} cy={p.y} r={7 * unit} className="dot" />
            </g>
          )))}
        </svg>
      )}

      {hasPlan && (
        <div className="zoom-controls" role="group" aria-label="Zoom">
          <button type="button" aria-label="Zoom in" disabled={vp.zoom >= MAX_ZOOM} onClick={() => setVp((v) => gesture(v, MID, BUTTON_STEP, MID))}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          </button>
          <button type="button" aria-label="Zoom out" disabled={vp.zoom <= MIN_ZOOM} onClick={() => setVp((v) => gesture(v, MID, 1 / BUTTON_STEP, MID))}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M5 12h14" /></svg>
          </button>
          <button type="button" aria-label="Fit the whole garden" disabled={isFit(vp)} onClick={() => setVp(FIT)}>Fit</button>
          <button
            type="button"
            className="snap-toggle"
            aria-pressed={snapOn}
            aria-keyshortcuts="S"
            title="Snap corners to other corners and edges, to level and upright lines, to right angles and to the grid. Hold Alt or Shift (or press and hold a finger) to place a point without snapping."
            onClick={() => setSnapOn(!snapOn)}
          >Snap</button>
          <span className="zoom-level" aria-hidden="true">{zoomPercent(vp)}</span>
        </div>
      )}
      <span className="visually-hidden" role="status">{zoomNote}</span>
    </main>
  )
}
