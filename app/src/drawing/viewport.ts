// The visible part of the plan. The SVG shows a square window of the plan, `PLAN_SIZE / zoom`
// units wide, with its top-left corner at (x, y). Everything here is pure so it can be tested.
//
// The window is drawn with preserveAspectRatio="xMidYMax meet", so on screen it is a square of side
// min(width, height), centred horizontally and sitting on the bottom edge of the canvas.

import { PLAN_SIZE } from './outline'

export type View = { x: number; y: number; zoom: number }
/** A position inside the window as a fraction of its width and height (0..1 across it). */
export type Frac = { x: number; y: number }
export type Rect = { left: number; top: number; width: number; height: number }

export const FIT: View = { x: 0, y: 0, zoom: 1 }
export const MIN_ZOOM = 1
export const MAX_ZOOM = 10
export const BUTTON_STEP = 1.25

export const viewSize = (v: View) => PLAN_SIZE / v.zoom
export const isFit = (v: View) => v.zoom === 1 && v.x === 0 && v.y === 0
export const viewBox = (v: View) => `${v.x} ${v.y} ${viewSize(v)} ${viewSize(v)}`

/** Where a screen position falls inside the plan window. */
export function screenFraction(rect: Rect, clientX: number, clientY: number): Frac {
  const size = Math.min(rect.width, rect.height)
  return {
    x: (clientX - (rect.left + (rect.width - size) / 2)) / size,
    y: (clientY - (rect.top + (rect.height - size))) / size,
  }
}

/** The plan point at a position inside the window. */
export const pointAt = (v: View, f: Frac) => ({ x: v.x + f.x * viewSize(v), y: v.y + f.y * viewSize(v) })

/**
 * Keeps the plan in reach: the window can overshoot the plan's edge by a quarter of its width,
 * and cannot move at all when the whole plan is showing.
 */
export function clampView(v: View): View {
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.zoom))
  const w = PLAN_SIZE / zoom
  const margin = Math.min(w * 0.25, (PLAN_SIZE - w) / 2)
  const limit = (n: number) => Math.min(PLAN_SIZE - w + margin, Math.max(-margin, n))
  return { x: limit(v.x) + 0, y: limit(v.y) + 0, zoom } // + 0 turns -0 into 0
}

/**
 * One gesture step for wheel, pinch and drag alike: the plan point that was under `from` when the
 * gesture began (in `start`) ends up under `to`, with the zoom multiplied by `ratio`.
 * A wheel step has from === to; a pan has ratio === 1; a pinch changes all three.
 */
export function gesture(start: View, from: Frac, ratio: number, to: Frac): View {
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, start.zoom * ratio))
  const grabbed = pointAt(start, from)
  const w = PLAN_SIZE / zoom
  return clampView({ x: grabbed.x - to.x * w, y: grabbed.y - to.y * w, zoom })
}

/** Zoom ratio for a wheel event. Trackpad pinch arrives as small ctrl+wheel steps. */
export function wheelRatio(deltaY: number, deltaMode: number, ctrlKey: boolean) {
  const pixels = deltaMode === 1 ? deltaY * 33 : deltaMode === 2 ? deltaY * 400 : deltaY
  return Math.exp(-Math.max(-300, Math.min(300, pixels)) * (ctrlKey ? 0.01 : 0.0015))
}

/** Zoom label for people: 100% shows the whole plan. */
export const zoomPercent = (v: View) => `${Math.round(v.zoom * 100)}%`
