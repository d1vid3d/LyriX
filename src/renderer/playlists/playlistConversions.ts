import type { Album, Track } from '../../shared/types'
import type { QueueSnapshot } from '../player/queue'
import { getArtistTracks } from '../library/artistTracks'
import type { ArtistItem } from '../library/query'

export function albumTrackIds(album: Album): string[] {
  return album.tracks.map((track) => track.id)
}

export function artistTrackIds(artist: ArtistItem): string[] {
  return getArtistTracks(artist).map((track) => track.id)
}

export function queueTrackIds(snapshot: QueueSnapshot): string[] {
  return snapshot.entries.map((entry) => entry.track.id)
}

export function trackIds(tracks: readonly Track[]): string[] {
  return tracks.map((track) => track.id)
}
