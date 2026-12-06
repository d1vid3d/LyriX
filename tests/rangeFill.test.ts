import { describe, expect, it } from 'vitest'
import { rangeFillPercent } from '../src/renderer/src/rangeFill'

describe('rangeFillPercent', () => {
  it('maps values onto the 0-100 track', () => {
    expect(rangeFillPercent(0, 240)).toBe(0)
    expect(rangeFillPercent(60, 240)).toBe(25)
    expect(rangeFillPercent(240, 240)).toBe(100)
  })

  it('clamps out-of-range and invalid values', () => {
    expect(rangeFillPercent(-10, 240)).toBe(0)
    expect(rangeFillPercent(300, 240)).toBe(100)
    expect(rangeFillPercent(Number.NaN, 240)).toBe(0)
    expect(rangeFillPercent(1, 0)).toBe(0)
  })
})
