import { describe, expect, it } from 'vitest'
import { join } from 'node:path'
import type { Track } from '../src/shared/types'
import { buildRefIndex } from '../src/main/lyrixdata/trackRef'
import { resolveM3u8Import } from '../src/main/lyrixdata/m3u8Resolve'

function track(id: string, title: string, duration = 10, artist = 'Artist'): Track {
  return {
    id,
    title,
    artist,
    album: 'Album',
    albumArtist: artist,
    trackNumber: 1,
    discNumber: null,
    year: null,
    duration,
    url: `media://track/${id}`
  }
}

const alpha = track('a'.repeat(40), 'Alpha')
const beta = track('b'.repeat(40), 'Beta')
const root = join('C:', 'library')

function indexFor(paths: Array<{ track: Track; filePath: string }>) {
  return buildRefIndex(paths, root)
}

describe('resolveM3u8Import', () => {
  const index = indexFor([
    { track: alpha, filePath: join(root, 'Music', 'Album', 'Alpha.flac') },
    { track: beta, filePath: join(root, 'Other', 'Beta.flac') }
  ])

  it('resolves against the M3U8 directory and against the library root', () => {
    const againstDirectory = resolveM3u8Import({
      entries: [
        {
          path: '../Music/Album/Alpha.flac',
          title: null,
          artist: null,
          durationSec: null,
          line: 1
        }
      ],
      m3uDirectory: join(root, 'playlists'),
      libraryRoot: root,
      index
    })
    expect(againstDirectory.matched.map((match) => match.trackId)).toEqual([alpha.id])

    const againstRoot = resolveM3u8Import({
      entries: [
        {
          path: 'Music/Album/Alpha.flac',
          title: null,
          artist: null,
          durationSec: null,
          line: 1
        }
      ],
      m3uDirectory: join('C:', 'elsewhere'),
      libraryRoot: root,
      index
    })
    expect(againstRoot.matched.map((match) => match.trackId)).toEqual([alpha.id])
  })

  it('uses a unique trailing suffix for a playlist made on another machine', () => {
    const result = resolveM3u8Import({
      entries: [
        {
          path: '/old/device/Music/Album/Alpha.flac',
          title: null,
          artist: null,
          durationSec: null,
          line: 7
        }
      ],
      m3uDirectory: join('D:', 'old'),
      libraryRoot: root,
      index
    })
    expect(result.matched[0]).toMatchObject({ trackId: alpha.id, line: 7 })
  })

  it('treats ambiguous suffix matches as unmatched', () => {
    const ambiguous = indexFor([
      { track: alpha, filePath: join(root, 'One', 'Album', 'Alpha.flac') },
      { track: beta, filePath: join(root, 'Two', 'Album', 'Alpha.flac') }
    ])
    const result = resolveM3u8Import({
      entries: [
        {
          path: 'Album/Alpha.flac',
          title: 'Alpha',
          artist: 'Artist',
          durationSec: 10,
          line: 3
        }
      ],
      m3uDirectory: root,
      libraryRoot: root,
      index: ambiguous
    })
    expect(result.matched).toEqual([])
    expect(result.unmatched).toEqual([{ line: 3, label: 'Artist - Alpha' }])
  })

  it('falls back to a unique fingerprint with a 1 s duration tolerance', () => {
    const result = resolveM3u8Import({
      entries: [
        {
          path: 'completely/unknown.flac',
          title: 'Beta',
          artist: 'Artist',
          durationSec: 10.8,
          line: 4
        }
      ],
      m3uDirectory: join('C:', 'elsewhere'),
      libraryRoot: root,
      index
    })
    expect(result.matched[0]).toMatchObject({ trackId: beta.id, line: 4 })
  })

  it('reports unmatched entries and caps labels at the entry line', () => {
    const result = resolveM3u8Import({
      entries: [
        {
          path: 'unknown/song.flac',
          title: 'Missing',
          artist: 'Nobody',
          durationSec: 2,
          line: 12
        }
      ],
      m3uDirectory: join('C:', 'elsewhere'),
      libraryRoot: root,
      index
    })
    expect(result.unmatched).toEqual([{ line: 12, label: 'Nobody - Missing' }])
  })
})
