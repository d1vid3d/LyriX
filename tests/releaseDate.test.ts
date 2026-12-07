import { describe, expect, it } from 'vitest'
import { formatReleaseDate } from '../src/renderer/metadata/releaseDate'

describe('formatReleaseDate', () => {
  it('formats a full calendar date in English', () => {
    expect(formatReleaseDate('2024-11-13')).toBe('November 13, 2024')
    expect(formatReleaseDate('2024-01-05')).toBe('January 5, 2024')
  })

  it('returns null for missing, partial, or invalid dates', () => {
    expect(formatReleaseDate(null)).toBeNull()
    expect(formatReleaseDate('2024')).toBeNull()
    expect(formatReleaseDate('2024-11')).toBeNull()
    expect(formatReleaseDate('2024-02-30')).toBeNull()
    expect(formatReleaseDate('not-a-date')).toBeNull()
  })
})
