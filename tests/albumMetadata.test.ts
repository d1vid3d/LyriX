import { describe, expect, it } from 'vitest'
import { emptyTrackExtras, emptyTrackQuality } from '../src/shared/metadata'
import type { TrackExtras } from '../src/shared/metadata'
import type { Album, Track } from '../src/shared/types'
import {
  aggregateAlbumMetadata,
  buildAlbumCopyrightLines,
  buildAlbumInfoRows,
  buildAlbumReleaseDate
} from '../src/renderer/metadata/albumMetadata'

function track(id: string, extras: Partial<TrackExtras> = {}): Track {
  return {
    id,
    title: `Track ${id}`,
    artist: 'Artist',
    album: 'Album',
    albumArtist: 'Artist',
    trackNumber: null,
    discNumber: null,
    year: null,
    duration: 10,
    extras: { ...emptyTrackExtras(), ...extras },
    quality: emptyTrackQuality(),
    url: `media://track/${id}`
  }
}

function album(tracks: Track[]): Album {
  return {
    id: 'album-1',
    title: 'Album',
    artist: 'Artist',
    year: null,
    coverUrl: 'media://cover/album-1',
    tracks
  }
}

describe('aggregateAlbumMetadata', () => {
  it('unions per-track values and keeps copyright lines separate', () => {
    const metadata = aggregateAlbumMetadata([
      track('a', {
        genre: ['Rock', 'Alternative'],
        label: ['Label One'],
        composer: ['Composer A'],
        catalogNumber: ['CAT-1'],
        copyright: '(P) 2025',
        releaseDate: '2024-11-13'
      }),
      track('b', {
        genre: ['rock', 'Blues'],
        label: ['Label Two'],
        composer: ['Composer B'],
        catalogNumber: ['CAT-2'],
        copyright: '(C) 2026',
        releaseDate: '2021-05-01'
      })
    ])

    expect(metadata.genre).toEqual(['Rock', 'Alternative', 'Blues'])
    expect(metadata.label).toEqual(['Label One', 'Label Two'])
    expect(metadata.composer).toEqual(['Composer A', 'Composer B'])
    expect(metadata.catalogNumber).toEqual(['CAT-1', 'CAT-2'])
    expect(metadata.copyrightLines).toEqual(['℗ 2025', '© 2026'])
    expect(metadata.releaseDate).toBe('2024-11-13')
  })

  it('dedupes copyright values after normalization and ignores blanks', () => {
    const metadata = aggregateAlbumMetadata([
      track('a', { copyright: '(P) 2026' }),
      track('b', { copyright: ' ℗ 2026 ' }),
      track('c', { copyright: '   ' }),
      track('d', { copyright: '(C) 2025' })
    ])

    expect(metadata.copyrightLines).toEqual(['℗ 2026', '© 2025'])
  })
})

describe('buildAlbumInfoRows', () => {
  it('builds the release rows and keeps copyright as a standalone block', () => {
    const value = album([
      track('a', {
        genre: ['Rock'],
        label: ['Label One'],
        composer: ['Composer A'],
        catalogNumber: ['CAT-1'],
        copyright: '(P) 2025',
        releaseDate: '2024-11-13'
      }),
      track('b', { copyright: '(C) 2026' })
    ])
    const rows = buildAlbumInfoRows(value)

    expect(rows).toEqual([
      { label: 'Genre', values: ['Rock'] },
      { label: 'Label', values: ['Label One'] },
      { label: 'Composer', values: ['Composer A'] },
      { label: 'Catalog #', values: ['CAT-1'] }
    ])
    expect(buildAlbumCopyrightLines(value)).toEqual(['℗ 2025', '© 2026'])
    expect(buildAlbumReleaseDate(value)).toBe('2024-11-13')
  })

  it('caps long credit unions with a remainder', () => {
    const rows = buildAlbumInfoRows(album([track('a', { composer: ['A', 'B', 'C', 'D', 'E'] })]))
    expect(rows).toContainEqual({ label: 'Composer', values: ['A · B · C · D · +1 more'] })
  })

  it('returns no rows when the album has no extras', () => {
    expect(buildAlbumInfoRows(album([track('a')]))).toEqual([])
  })
})
