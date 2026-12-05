import type { Album, Track } from '../../shared/types'
import type { PlaylistDetailView } from '../../shared/playlists'
import { normalizeText } from '../library/query'

export interface PlaylistTrackSource {
  track: Track
  album: Album
}

export interface PlaylistRowItem {
  itemId: string
  status: PlaylistDetailView['items'][number]['status']
  trackId: string | null
  track: Track | null
  album: Album | null
  title: string
  artist: string
  albumTitle: string
  durationSec: number
  rowNumber: number
  missing: boolean
}

export interface PlaylistViewModel {
  rows: PlaylistRowItem[]
  playableRows: PlaylistRowItem[]
  trackCount: number
  durationSec: number
  coverUrl: string | null
  fallbackCoverUrl: string | null
  filtered: boolean
}

export function buildPlaylistViewModel(
  detail: PlaylistDetailView,
  findTrack: (trackId: string) => PlaylistTrackSource | null,
  search: string
): PlaylistViewModel {
  const all = detail.items.map((item, index) => {
    const source = item.trackId ? findTrack(item.trackId) : null
    const track = source?.track ?? null
    return {
      itemId: item.itemId,
      status: item.status,
      trackId: item.trackId,
      track,
      album: source?.album ?? null,
      title: track?.title ?? item.title,
      artist: track?.artist ?? item.artist,
      albumTitle: track?.album ?? item.album,
      durationSec: track?.duration ?? item.durationSec,
      rowNumber: index + 1,
      missing: item.status === 'missing' || track === null
    } satisfies PlaylistRowItem
  })

  const words = normalizeText(search) === '' ? [] : normalizeText(search).split(' ')
  const rows =
    words.length === 0
      ? all
      : all.filter((row) => {
          const text = normalizeText(`${row.title} ${row.artist} ${row.albumTitle}`)
          return words.every((word) => text.includes(word))
        })
  const playableRows = rows.filter((row) => !row.missing)
  const durationSec = playableRows.reduce((sum, row) => sum + row.durationSec, 0)
  const fallbackCoverUrl = all.find((row) => !row.missing && row.album)?.album?.coverUrl ?? null
  const coverUrl = detail.coverUrl ?? fallbackCoverUrl

  return {
    rows,
    playableRows,
    trackCount: all.filter((row) => !row.missing).length,
    durationSec,
    coverUrl,
    fallbackCoverUrl,
    filtered: words.length > 0
  }
}
