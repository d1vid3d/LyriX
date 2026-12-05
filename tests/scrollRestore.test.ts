import { describe, expect, it } from 'vitest'
import { clampScrollTop } from '../src/renderer/navigation/scrollRestore'

describe('clampScrollTop', () => {
  it('clamps to the real scroll range', () => {
    expect(clampScrollTop(120, 1000, 400)).toBe(120)
    expect(clampScrollTop(-40, 1000, 400)).toBe(0)
    expect(clampScrollTop(2000, 1000, 400)).toBe(600)
  })

  it('returns zero when content does not scroll', () => {
    expect(clampScrollTop(300, 400, 400)).toBe(0)
    expect(clampScrollTop(300, 400, 1000)).toBe(0)
  })

  it('handles unknown or invalid metrics', () => {
    expect(clampScrollTop(Number.NaN, 1000, 400)).toBe(0)
    expect(clampScrollTop(100, Number.NaN, 400)).toBe(0)
    expect(clampScrollTop(100, 1000, Number.NaN)).toBe(0)
    expect(clampScrollTop(100, -5, 400)).toBe(0)
  })
})
