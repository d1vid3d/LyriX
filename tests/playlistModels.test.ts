import { describe, expect, it } from 'vitest'
import type { Album, Track } from '../src/shared/types'
import type { PlaylistDetailView, PlaylistSummary } from '../src/shared/playlists'
import { buildPlaylistViewModel } from '../src/renderer/playlists/playlistViewModel'
import {
  buildPlaylistMoreMenu,
  buildPlaylistSidebarMenu
} from '../src/renderer/playlists/playlistMenus'
import {
  buildPlaylistStatusModel,
  playlistEmptyMessage
} from '../src/renderer/playlists/playlistStatusModel'
import {
  albumTrackIds,
  artistTrackIds,
  queueTrackIds
} from '../src/renderer/playlists/playlistConversions'
import type { ArtistItem } from '../src/renderer/library/query'
import type { QueueSnapshot } from '../src/renderer/player/queue'

function track(id: string, title: string, duration = 10): Track {
  return {
    id,
    title,
    artist: 'Artist',
    album: 'Album',
    albumArtist: 'Artist',
    trackNumber: 1,
    discNumber: null,
    year: null,
    duration,
    url: `media://track/${id}`
  }
}

const a = track('a', 'Alpha')
const b = track('b', 'Beta')
const album: Album = {
  id: 'album',
  title: 'Album',
  artist: 'Artist',
  year: null,
  coverUrl: 'media://cover/album',
  tracks: [a, b]
}
const detail: PlaylistDetailView = {
  id: 'p1',
  name: 'Mix',
  readOnly: false,
  coverUrl: null,
  items: [
    {
      itemId: 'i1',
      status: 'found',
      trackId: a.id,
      addedAt: 1,
      title: 'Alpha',
      artist: 'Artist',
      album: 'Album',
      durationSec: 10
    },
    {
      itemId: 'i2',
      status: 'missing',
      trackId: null,
      addedAt: 2,
      title: 'Gone',
      artist: 'Lost Artist',
      album: 'Lost Album',
      durationSec: 30
    },
    {
      itemId: 'i3',
      status: 'found',
      trackId: b.id,
      addedAt: 3,
      title: 'Beta',
      artist: 'Artist',
      album: 'Album',
      durationSec: 10
    }
  ]
}

const find = (id: string) => {
  const found = album.tracks.find((value) => value.id === id)
  return found ? { track: found, album } : null
}

describe('buildPlaylistViewModel', () => {
  it('keeps stored order, marks missing rows, and exposes playable rows', () => {
    const model = buildPlaylistViewModel(detail, find, '')
    expect(model.rows.map((row) => row.title)).toEqual(['Alpha', 'Gone', 'Beta'])
    expect(model.rows.map((row) => row.rowNumber)).toEqual([1, 2, 3])
    expect(model.rows[1]).toMatchObject({
      missing: true,
      artist: 'Lost Artist',
      albumTitle: 'Lost Album'
    })
    expect(model.playableRows.map((row) => row.itemId)).toEqual(['i1', 'i3'])
    expect(model.trackCount).toBe(2)
    expect(model.durationSec).toBe(20)
    expect(model.coverUrl).toBe('media://cover/album')
  })

  it('filters across title, artist, and album without reordering', () => {
    const model = buildPlaylistViewModel(detail, find, 'lost')
    expect(model.rows.map((row) => row.itemId)).toEqual(['i2'])
    expect(model.filtered).toBe(true)
    expect(model.playableRows).toEqual([])
  })

  it('prefers a custom cover and keeps the first-track cover as the fallback', () => {
    const model = buildPlaylistViewModel(
      { ...detail, coverUrl: 'media://playlist-cover/p1?v=a1b2c3d4' },
      find,
      ''
    )
    expect(model.coverUrl).toBe('media://playlist-cover/p1?v=a1b2c3d4')
    expect(model.fallbackCoverUrl).toBe('media://cover/album')
  })

  it('uses the first track cover when no custom cover exists', () => {
    const model = buildPlaylistViewModel(detail, find, '')
    expect(model.coverUrl).toBe('media://cover/album')
    expect(model.fallbackCoverUrl).toBe('media://cover/album')
  })
})

describe('playlist cover menu items', () => {
  const base: PlaylistSummary = {
    id: 'p1',
    name: 'Mix',
    trackCount: 2,
    missingCount: 0,
    durationSec: 20,
    updatedAt: 1,
    readOnly: false,
    coverTrackId: 'a',
    coverUrl: null
  }

  it('offers change cover and disables remove when no custom cover exists', () => {
    const items = buildPlaylistMoreMenu(base)
    const change = items.find((item) => item.id.endsWith('-cover'))
    const remove = items.find((item) => item.id.endsWith('-remove-cover'))
    expect(change).toMatchObject({ label: 'Change cover…', disabled: false })
    expect(remove).toMatchObject({ label: 'Remove cover', disabled: true })
  })

  it('enables remove and disables both on read-only playlists', () => {
    const custom = { ...base, coverUrl: 'media://playlist-cover/p1?v=a1b2c3d4' }
    const enabled = buildPlaylistMoreMenu(custom).find((item) => item.id.endsWith('-remove-cover'))
    expect(enabled?.disabled).toBe(false)

    const readOnly = buildPlaylistSidebarMenu({ ...custom, readOnly: true })
    expect(readOnly.find((item) => item.id.endsWith('-cover'))?.disabled).toBe(true)
    expect(readOnly.find((item) => item.id.endsWith('-remove-cover'))?.disabled).toBe(true)
  })
})

describe('playlist status and empty text', () => {
  it('marks a newer playlist file read-only', () => {
    const status = buildPlaylistStatusModel(
      {
        state: 'ready',
        writable: true,
        libraryId: 'x',
        message: null
      },
      true
    )
    expect(status).toMatchObject({ tone: 'warning', showWhy: true, whyReason: 'newer-version' })
  })

  it('uses distinct empty messages for search and a new playlist', () => {
    expect(playlistEmptyMessage('abc')).toBe('No results.')
    expect(playlistEmptyMessage('')).toContain('This playlist is empty')
  })
})

describe('playlist conversions', () => {
  it('converts album, artist, and queue order to track ids', () => {
    const artist: ArtistItem = {
      kind: 'artist',
      name: 'Artist',
      albums: [album],
      albumCount: 1,
      trackCount: 2,
      searchText: 'artist album'
    }
    const snapshot = {
      entries: [
        { entryId: 'e1', track: a, origin: 'context' },
        { entryId: 'e2', track: b, origin: 'context' }
      ]
    } as unknown as QueueSnapshot

    expect(albumTrackIds(album)).toEqual(['a', 'b'])
    expect(artistTrackIds(artist)).toEqual(['a', 'b'])
    expect(queueTrackIds(snapshot)).toEqual(['a', 'b'])
  })
})
