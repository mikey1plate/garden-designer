import { describe, expect, it } from 'vitest'
import { FIT, MAX_ZOOM, clampView, gesture, isFit, pointAt, screenFraction, viewBox, viewSize, wheelRatio, zoomPercent, type Frac } from './viewport'

const centre: Frac = { x: 0.5, y: 0.5 }
const close = (a: number, b: number) => expect(a).toBeCloseTo(b, 6)

describe('screenFraction', () => {
  it('centres the square window horizontally and sits it on the bottom edge', () => {
    const wide = { left: 100, top: 50, width: 800, height: 600 } // square of 600 at x 200..800, y 50..650
    expect(screenFraction(wide, 200, 650)).toEqual({ x: 0, y: 1 })
    expect(screenFraction(wide, 800, 50)).toEqual({ x: 1, y: 0 })
    const tall = { left: 0, top: 0, width: 400, height: 900 } // square of 400 at y 500..900
    expect(screenFraction(tall, 200, 700)).toEqual({ x: 0.5, y: 0.5 })
  })
})

describe('gesture', () => {
  it('keeps the plan point under the pointer fixed while zooming', () => {
    for (const f of [centre, { x: 0.2, y: 0.8 }, { x: 0.9, y: 0.1 }]) {
      const before = pointAt(FIT, f)
      const v = gesture(FIT, f, 3, f)
      close(v.zoom, 3)
      close(pointAt(v, f).x, before.x)
      close(pointAt(v, f).y, before.y)
    }
  })

  it('keeps it fixed again when zooming in further from an already zoomed view', () => {
    const v1 = gesture(FIT, { x: 0.3, y: 0.3 }, 4, { x: 0.3, y: 0.3 })
    const f = { x: 0.7, y: 0.4 }
    const grabbed = pointAt(v1, f)
    const v2 = gesture(v1, f, 1.5, f)
    close(pointAt(v2, f).x, grabbed.x)
    close(pointAt(v2, f).y, grabbed.y)
  })

  it('pans so the grabbed point follows the finger', () => {
    const start = gesture(FIT, centre, 4, centre)
    const grabbed = pointAt(start, { x: 0.5, y: 0.5 })
    const v = gesture(start, { x: 0.5, y: 0.5 }, 1, { x: 0.4, y: 0.45 })
    close(pointAt(v, { x: 0.4, y: 0.45 }).x, grabbed.x)
    close(pointAt(v, { x: 0.4, y: 0.45 }).y, grabbed.y)
    expect(v.zoom).toBe(4)
  })

  it('follows a pinch that also moves: the pinched point ends under the new midpoint', () => {
    const grabbed = pointAt(FIT, { x: 0.4, y: 0.6 })
    const v = gesture(FIT, { x: 0.4, y: 0.6 }, 2.5, { x: 0.55, y: 0.5 })
    close(pointAt(v, { x: 0.55, y: 0.5 }).x, grabbed.x)
    close(pointAt(v, { x: 0.55, y: 0.5 }).y, grabbed.y)
  })

  it('cannot zoom out past the whole plan or in past the limit', () => {
    expect(gesture(FIT, centre, 0.2, centre)).toEqual(FIT)
    expect(gesture(FIT, centre, 100, centre).zoom).toBe(MAX_ZOOM)
  })

  it('returns to exactly the whole plan when zooming back out', () => {
    const zoomed = gesture(FIT, { x: 0.8, y: 0.2 }, 5, { x: 0.8, y: 0.2 })
    expect(isFit(gesture(zoomed, { x: 0.8, y: 0.2 }, 0.01, { x: 0.8, y: 0.2 }))).toBe(true)
  })
})

describe('clampView', () => {
  it('does not move at all while the whole plan shows', () => {
    expect(clampView({ x: 300, y: -200, zoom: 1 })).toEqual(FIT)
  })

  it('lets a zoomed view overshoot an edge by a quarter of its width, but no further', () => {
    const w = viewSize({ x: 0, y: 0, zoom: 2 }) // 500
    expect(clampView({ x: -9999, y: 0, zoom: 2 }).x).toBe(-w * 0.25)
    expect(clampView({ x: 9999, y: 0, zoom: 2 }).x).toBe(1000 - w + w * 0.25)
  })

  it('keeps part of the plan in view at maximum zoom', () => {
    const v = clampView({ x: 99999, y: 99999, zoom: MAX_ZOOM })
    expect(v.x).toBeLessThan(1000)
    expect(v.y).toBeLessThan(1000)
  })
})

describe('helpers', () => {
  it('describes the window for the SVG', () => {
    expect(viewBox(FIT)).toBe('0 0 1000 1000')
    expect(viewBox({ x: 250, y: 100, zoom: 4 })).toBe('250 100 250 250')
  })

  it('turns wheel movement into smooth zoom steps in the right direction', () => {
    expect(wheelRatio(-100, 0, false)).toBeGreaterThan(1) // scroll up zooms in
    expect(wheelRatio(100, 0, false)).toBeLessThan(1)
    expect(wheelRatio(-100, 0, false)).toBeLessThan(1.25) // a notch is a modest step
    expect(wheelRatio(-5, 0, true)).toBeGreaterThan(wheelRatio(-5, 0, false)) // pinch steps are small but more sensitive
    expect(wheelRatio(-1e6, 0, false)).toBe(wheelRatio(-300, 0, false)) // runaway deltas are limited
  })

  it('formats the zoom for people', () => {
    expect(zoomPercent(FIT)).toBe('100%')
    expect(zoomPercent({ x: 0, y: 0, zoom: 2.5 })).toBe('250%')
  })
})
