import { describe, expect, it } from 'vitest'
import { buildTrackExtras } from '../src/main/tagExtras'

describe('buildTrackExtras', () => {
  it('maps album-footer tags and trims/dedupes them', () => {
    expect(
      buildTrackExtras({
        genre: [' Rock ', 'rock', 'Alternative'],
        copyright: '  Copyright 2026  ',
        composer: [' Composer B ', 'Composer A', 'composer b'],
        label: [' Label One '],
        catalognumber: [' CAT-1 ', 'cat-1'],
        releasedate: ' 2024-11-13 '
      })
    ).toEqual({
      genre: ['Rock', 'Alternative'],
      copyright: 'Copyright 2026',
      composer: ['Composer B', 'Composer A'],
      label: ['Label One'],
      catalogNumber: ['CAT-1'],
      releaseDate: '2024-11-13'
    })
  })

  it('returns empty values when tags are missing', () => {
    expect(buildTrackExtras({})).toEqual({
      genre: [],
      copyright: null,
      composer: [],
      label: [],
      catalogNumber: [],
      releaseDate: null
    })
  })

  it('keeps only full dates and prefers an explicit release date', () => {
    expect(buildTrackExtras({ releasedate: '2024', date: '2024-11-13' }).releaseDate).toBe(
      '2024-11-13'
    )
    expect(
      buildTrackExtras({ releasedate: '2024-11-13T10:00:00', date: '2024-11-12' }).releaseDate
    ).toBe('2024-11-13')
    expect(buildTrackExtras({ date: '2024' }).releaseDate).toBeNull()
    expect(buildTrackExtras({ date: '2024-02-30' }).releaseDate).toBeNull()
  })

  it('drops blank values and caps list sizes', () => {
    const extras = buildTrackExtras({
      genre: ['  ', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'],
      composer: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M'],
      label: ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7', 'L8', 'L9'],
      catalognumber: ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8', 'C9']
    })

    expect(extras.genre).toHaveLength(9)
    expect(extras.genre[0]).toBe('One')
    expect(extras.composer).toHaveLength(12)
    expect(extras.label).toHaveLength(8)
    expect(extras.catalogNumber).toHaveLength(8)
  })
})
