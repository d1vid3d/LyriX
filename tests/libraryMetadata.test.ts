import { describe, expect, it } from 'vitest'
import { restoreLibrary } from '../src/main/library'
import { emptyTrackQuality } from '../src/shared/metadata'
import type { CachedTrack, LibraryCache } from '../src/shared/types'

const FOLDER = 'C:/Music'
const FILE = 'C:/Music/Album/Song.flac'

function cachedTrack(): CachedTrack {
  return {
    mtimeMs: 1,
    size: 10,
    title: 'Song',
    artist: 'Artist',
    album: 'Album',
    albumArtist: 'Artist',
    trackNumber: 1,
    discNumber: 1,
    year: 2020,
    duration: 10,
    extras: {
      genre: ['Rock'],
      copyright: 'Copyright 2026',
      composer: ['Composer'],
      label: ['Label'],
      catalogNumber: ['CAT-1'],
      releaseDate: '2024-11-13'
    },
    quality: {
      ...emptyTrackQuality(),
      codec: 'FLAC',
      container: 'FLAC',
      lossless: true,
      bitDepth: 16,
      sampleRate: 44100,
      channels: 2
    }
  }
}

describe('restoreLibrary metadata propagation', () => {
  it('copies cached extras and quality into the snapshot track', () => {
    const cache: LibraryCache = {
      version: 2,
      folder: FOLDER,
      tracks: { [FILE]: cachedTrack() }
    }

    const snapshot = restoreLibrary(FOLDER, cache)
    const track = snapshot.albums[0]?.tracks[0]

    expect(track?.extras.genre).toEqual(['Rock'])
    expect(track?.extras.copyright).toBe('Copyright 2026')
    expect(track?.extras.catalogNumber).toEqual(['CAT-1'])
    expect(track?.extras.releaseDate).toBe('2024-11-13')
    expect(track?.quality.codec).toBe('FLAC')
    expect(track?.quality.bitDepth).toBe(16)
  })
})
