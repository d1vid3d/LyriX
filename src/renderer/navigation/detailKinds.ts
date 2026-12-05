import type { Album } from '../../shared/types'
import type { ArtistItem, LibraryView } from '../library/query'
import type { DetailRef } from './navigationHistory'

/** AppElements keys that can host a detail section. Add a key here for a new detail kind. */
export type DetailSectionKey = 'detailView' | 'artistDetailView' | 'playlistDetailView'

/** Read-only data a detail kind uses to decide whether its id still exists. */
export interface DetailLookupContext {
  albums: readonly Album[]
  artists: readonly ArtistItem[]
  playlistIds: ReadonlySet<string>
}

/** Rendering is delegated so this registry stays free of DOM and controller imports. */
export interface DetailRenderHandlers {
  album(id: string): boolean
  artist(id: string): boolean
  playlist(id: string): boolean
}

export interface DetailKindDefinition {
  kind: string
  /** Null when the item is active by detail id instead of a library view (playlists). */
  parentView: LibraryView | null
  label: string
  detailSection: DetailSectionKey
  findId(context: DetailLookupContext, id: string): boolean
  render(id: string, handlers: DetailRenderHandlers): boolean
}

/**
 * The open detail-kind registry. A new kind registers its parent sidebar view, its detail section,
 * how an id is validated, and which render handler draws it; navigation and the shell do not need
 * a hardcoded kind check.
 */
export const DETAIL_KINDS: Readonly<Record<string, DetailKindDefinition>> = {
  album: {
    kind: 'album',
    parentView: 'albums',
    label: 'Album',
    detailSection: 'detailView',
    findId: (context, id) => context.albums.some((album) => album.id === id),
    render: (id, handlers) => handlers.album(id)
  },
  artist: {
    kind: 'artist',
    parentView: 'artists',
    label: 'Artist',
    detailSection: 'artistDetailView',
    findId: (context, id) => context.artists.some((artist) => artist.name === id),
    render: (id, handlers) => handlers.artist(id)
  },
  playlist: {
    kind: 'playlist',
    parentView: null,
    label: 'Playlist',
    detailSection: 'playlistDetailView',
    findId: (context, id) => context.playlistIds.has(id),
    render: (id, handlers) => handlers.playlist(id)
  }
}

export function getDetailKind(kind: string): DetailKindDefinition | null {
  return Object.prototype.hasOwnProperty.call(DETAIL_KINDS, kind) ? DETAIL_KINDS[kind] : null
}

export function parentViewForDetail(detail: DetailRef | null): LibraryView | null {
  return detail ? (getDetailKind(detail.kind)?.parentView ?? null) : null
}

export function detailKindExists(kind: string, id: string, context: DetailLookupContext): boolean {
  return getDetailKind(kind)?.findId(context, id) ?? false
}
