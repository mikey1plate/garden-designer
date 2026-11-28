import { describe, expect, it } from 'vitest'
import { formatArea, formatLength, parseLength, scaleFromEdge } from './scale'

const square = [{ x: 100, y: 100 }, { x: 300, y: 100 }, { x: 300, y: 300 }, { x: 100, y: 300 }]

describe('parseLength', () => {
  it('accepts decimals with a point or a comma', () => {
    expect(parseLength('4.5', 'm')).toBe(4.5)
    expect(parseLength(' 4,5 ', 'm')).toBe(4.5)
    expect(parseLength('.5', 'm')).toBe(0.5)
  })

  it('explains what is wrong with unusable input', () => {
    expect(parseLength('', 'm')).toMatch(/Enter the length/)
    expect(parseLength('four', 'm')).toMatch(/Enter a number/)
    expect(parseLength('-3', 'm')).toMatch(/Enter a number/)
    expect(parseLength('0.05', 'm')).toMatch(/under 10 cm/)
    expect(parseLength('0.2', 'ft')).toMatch(/under 4 inches/)
    expect(parseLength('5000', 'm')).toMatch(/longer than a garden/)
  })
})

describe('scale', () => {
  it('measures every edge from one known edge', () => {
    const s = scaleFromEdge(square[0], square[1], 10, 'm') // 200 plan units = 10 m
    expect(formatLength(200, s)).toBe('10 m')
    expect(formatLength(100, s)).toBe('5 m')
    expect(formatArea(square, s)).toBe('100 m²')
  })

  it('works in feet', () => {
    const s = scaleFromEdge(square[0], square[1], 20, 'ft')
    expect(formatLength(200, s)).toBe('20 ft')
    expect(formatLength(50, s)).toBe('5 ft')
    expect(formatArea(square, s)).toBe('400 sq ft')
  })

  it('keeps sensible precision', () => {
    const s = scaleFromEdge(square[0], square[1], 3, 'm')
    expect(formatLength(150, s)).toBe('2.25 m')
    expect(formatLength(1000, s)).toBe('15 m')
  })
})
