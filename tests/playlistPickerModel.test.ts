import { describe, expect, it } from 'vitest'
import { buildPlaylistPickerModel } from '../src/renderer/playlists/playlistPickerModel'
import type { PlaylistSummary } from '../src/shared/playlists'

function summary(id: string, name: string, trackCount = 2, missingCount = 0): PlaylistSummary {
  return {
    id,
    name,
    trackCount,
    missingCount,
    durationSec: 20,
    updatedAt: 1,
    readOnly: false,
    coverTrackId: null,
    coverUrl: null
  }
}

describe('buildPlaylistPickerModel', () => {
  it('puts New playlist first and sorts playlists naturally', () => {
    const rows = buildPlaylistPickerModel(
      [summary('p2', 'Road Trip 10'), summary('p1', 'road trip 2'), summary('p3', 'Alpha')],
      ''
    )

    expect(rows[0]).toMatchObject({ kind: 'new', label: 'New playlist…' })
    expect(rows.slice(1).map((row) => row.label)).toEqual(['Alpha', 'road trip 2', 'Road Trip 10'])
  })

  it('filters case-insensitively and keeps the New row', () => {
    const rows = buildPlaylistPickerModel(
      [summary('p1', 'Road Trip'), summary('p2', 'Chill')],
      'road'
    )
    expect(rows.map((row) => row.label)).toEqual(['New playlist…', 'Road Trip'])
  })

  it('shows missing counts in the meta line', () => {
    const rows = buildPlaylistPickerModel([summary('p1', 'Mix', 3, 2)], '')
    expect(rows[1].meta).toBe('3 tracks · 2 missing')
  })
})
