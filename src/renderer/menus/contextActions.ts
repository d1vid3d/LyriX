import type { Album, Track } from '../../shared/types'
import { primaryArtistName } from '../../shared/artistNames'
import type { ArtistItem } from '../library/query'
import type { QueueContext, QueueSnapshot } from '../player/queue'
import type { ContextActionId, ContextActionPayload, ContextMenuItem } from './contextMenuModels'
import { addedToQueueMessage, playingNextMessage, TOAST_MESSAGES } from './toastMessages'

/** The queue surface the action dispatcher needs; the real `PlaybackQueue` satisfies it. */
export interface ContextActionQueue {
  getSnapshot(): QueueSnapshot
  setQueue(
    tracks: readonly Track[],
    startIndex?: number,
    options?: { context?: QueueContext | null }
  ): unknown
  playNext(tracks: readonly Track[]): unknown
  addToQueue(tracks: readonly Track[]): unknown
  jumpTo(entryId: string): unknown
  remove(entryId: string): boolean
  move(entryId: string, toIndex: number): boolean
}

/** Transport calls used by menu actions. */
export interface ContextActionTransport {
  playQueue(tracks: readonly Track[], index: number, context?: QueueContext | null): void
  shuffleAlbum(album: Album): void
  shuffleArtist(artist: ArtistItem): void
  startCurrentTrack(autoplay: boolean): void
}

export interface ContextActionDeps {
  queue: ContextActionQueue
  transport: ContextActionTransport
  findAlbum(albumId: string): Album | null
  findArtist(artistName: string): ArtistItem | null
  openAlbum(albumId: string): void
  openArtist(artistName: string): void
  toast(message: string): void
  /** Resolves true when the file manager was asked to reveal the track. */
  revealTrack(trackId: string): Promise<boolean>
  openTrackInfo(track: Track): void
  toggleFavorite(trackId: string): void
  openAddToPlaylist(tracks: readonly Track[]): void
  removePlaylistItem(playlistId: string, itemId: string): void
  movePlaylistItem(playlistId: string, itemId: string, toIndex: number): void
  playPlaylist(playlistId: string): void
  shufflePlaylist(playlistId: string): void
  renamePlaylist(playlistId: string): void
  changePlaylistCover(playlistId: string): void
  removePlaylistCover(playlistId: string): void
  exportPlaylist(playlistId: string): void
  deletePlaylist(playlistId: string): void
  removeMissingPlaylist(playlistId: string): void
}

/**
 * Executes a context-menu action. Builders own labels and disabled states; this class owns the
 * queue/transport/navigation side effects and the empty-queue fallback.
 */
export class ContextActions {
  private readonly deps: ContextActionDeps

  constructor(deps: ContextActionDeps) {
    this.deps = deps
  }

  run(item: ContextMenuItem): void {
    const action = item.action
    const payload = item.payload
    if (!action || !payload || item.disabled) return

    switch (action) {
      case 'track.play':
        this.playTrack(payload)
        return
      case 'track.playNext':
      case 'album.playNext':
      case 'artist.playNext':
        this.queueNext(payload)
        return
      case 'track.addToQueue':
      case 'album.addToQueue':
      case 'artist.addToQueue':
        this.queueAdd(payload)
        return
      case 'playlist.add':
        this.addToPlaylist(payload)
        return
      case 'playlist.removeItem':
        this.removePlaylistItem(payload)
        return
      case 'playlist.moveTop':
        this.movePlaylistItemToEdge(payload, 'top')
        return
      case 'playlist.moveBottom':
        this.movePlaylistItemToEdge(payload, 'bottom')
        return
      case 'playlistMenu.play':
        if (payload.playlistId) this.deps.playPlaylist(payload.playlistId)
        return
      case 'playlistMenu.shuffle':
        if (payload.playlistId) this.deps.shufflePlaylist(payload.playlistId)
        return
      case 'playlistMenu.rename':
        if (payload.playlistId) this.deps.renamePlaylist(payload.playlistId)
        return
      case 'playlistMenu.changeCover':
        if (payload.playlistId) this.deps.changePlaylistCover(payload.playlistId)
        return
      case 'playlistMenu.removeCover':
        if (payload.playlistId) this.deps.removePlaylistCover(payload.playlistId)
        return
      case 'playlistMenu.export':
        if (payload.playlistId) this.deps.exportPlaylist(payload.playlistId)
        return
      case 'playlistMenu.delete':
        if (payload.playlistId) this.deps.deletePlaylist(payload.playlistId)
        return
      case 'playlistMenu.removeMissing':
        if (payload.playlistId) this.deps.removeMissingPlaylist(payload.playlistId)
        return
      case 'track.goToAlbum':
      case 'queueRow.goToAlbum':
      case 'currentTrack.goToAlbum':
        this.goToAlbum(payload)
        return
      case 'track.goToArtist':
      case 'album.goToArtist':
      case 'queueRow.goToArtist':
      case 'currentTrack.goToArtist':
        this.goToArtist(payload)
        return
      case 'track.reveal':
      case 'album.reveal':
      case 'queueRow.reveal':
      case 'currentTrack.reveal':
        this.reveal(payload)
        return
      case 'track.info':
        if (payload.track) this.deps.openTrackInfo(payload.track)
        return
      case 'track.toggleFavorite':
      case 'queueRow.toggleFavorite':
      case 'currentTrack.toggleFavorite':
        this.toggleFavorite(payload)
        return
      case 'album.play':
        this.playAlbum(payload)
        return
      case 'album.shuffle':
        this.shuffleAlbum(payload)
        return
      case 'artist.play':
        this.playArtist(payload)
        return
      case 'artist.shuffle':
        this.shuffleArtist(payload)
        return
      case 'queueRow.playNow':
        this.playEntry(payload)
        return
      case 'queueRow.playNext':
        this.moveEntryAfterCurrent(payload)
        return
      case 'queueRow.moveTop':
        this.moveEntryToTop(payload)
        return
      case 'queueRow.moveBottom':
        this.moveEntryToBottom(payload)
        return
      case 'queueRow.remove':
        this.removeEntry(payload)
        return
      default:
        return
    }
  }

  private playTrack(payload: ContextActionPayload): void {
    if (payload.play) {
      payload.play()
      return
    }
    if (payload.track) this.deps.transport.playQueue([payload.track], 0, payload.context)
  }

  private playAlbum(payload: ContextActionPayload): void {
    if (payload.tracks.length === 0) return
    this.deps.transport.playQueue(payload.tracks, 0, payload.context)
  }

  private shuffleAlbum(payload: ContextActionPayload): void {
    if (payload.album) this.deps.transport.shuffleAlbum(payload.album)
  }

  private playArtist(payload: ContextActionPayload): void {
    if (payload.tracks.length === 0) return
    this.deps.transport.playQueue(payload.tracks, 0, payload.context)
  }

  private shuffleArtist(payload: ContextActionPayload): void {
    if (payload.artist) this.deps.transport.shuffleArtist(payload.artist)
  }

  /** Play next with no current entry starts the first added track instead of only filling the queue. */
  private queueNext(payload: ContextActionPayload): void {
    const tracks = payload.tracks
    if (tracks.length === 0) return

    if (!this.deps.queue.getSnapshot().current) {
      this.deps.queue.setQueue(tracks, 0, { context: payload.context })
      this.deps.transport.startCurrentTrack(true)
    } else {
      this.deps.queue.playNext(tracks)
    }

    this.deps.toast(playingNextMessage(tracks))
  }

  private queueAdd(payload: ContextActionPayload): void {
    const tracks = payload.tracks
    if (tracks.length === 0) return

    if (!this.deps.queue.getSnapshot().current) {
      this.deps.queue.setQueue(tracks, 0, { context: payload.context })
      this.deps.transport.startCurrentTrack(true)
    } else {
      this.deps.queue.addToQueue(tracks)
    }

    this.deps.toast(addedToQueueMessage(tracks))
  }

  private addToPlaylist(payload: ContextActionPayload): void {
    if (payload.tracks.length === 0) return
    this.deps.openAddToPlaylist(payload.tracks)
  }

  private removePlaylistItem(payload: ContextActionPayload): void {
    if (!payload.playlistId || !payload.playlistItemId) return
    this.deps.removePlaylistItem(payload.playlistId, payload.playlistItemId)
  }

  private movePlaylistItemToEdge(payload: ContextActionPayload, edge: 'top' | 'bottom'): void {
    if (!payload.playlistId || !payload.playlistItemId) return
    const count = payload.playlistItemCount ?? 0
    if (count <= 0) return
    this.deps.movePlaylistItem(
      payload.playlistId,
      payload.playlistItemId,
      edge === 'top' ? 0 : count - 1
    )
  }

  private playEntry(payload: ContextActionPayload): void {
    if (!payload.entryId) return
    this.deps.queue.jumpTo(payload.entryId)
    this.deps.transport.startCurrentTrack(true)
  }

  private moveEntryAfterCurrent(payload: ContextActionPayload): void {
    const entryId = payload.entryId
    if (!entryId) return

    const snapshot = this.deps.queue.getSnapshot()
    const target = snapshot.currentIndex >= 0 ? snapshot.currentIndex + 1 : 0
    this.deps.queue.move(entryId, target)
  }

  private moveEntryToTop(payload: ContextActionPayload): void {
    const entryId = payload.entryId
    if (!entryId) return

    const snapshot = this.deps.queue.getSnapshot()
    const target = snapshot.currentIndex >= 0 ? snapshot.currentIndex + 1 : 0
    this.deps.queue.move(entryId, target)
  }

  private moveEntryToBottom(payload: ContextActionPayload): void {
    const entryId = payload.entryId
    if (!entryId) return

    const snapshot = this.deps.queue.getSnapshot()
    this.deps.queue.move(entryId, Math.max(0, snapshot.entries.length - 1))
  }

  private removeEntry(payload: ContextActionPayload): void {
    if (!payload.entryId) return
    if (!this.deps.queue.remove(payload.entryId)) return
    this.deps.toast(TOAST_MESSAGES.removedFromQueue)
  }

  goToAlbum(payload: ContextActionPayload): void {
    this.goToAlbumId(payload.albumId ?? '')
  }

  goToArtist(payload: ContextActionPayload): void {
    this.goToArtistName(
      payload.track?.artistNames?.[0] ??
        payload.album?.albumArtistNames?.[0] ??
        payload.artistName ??
        ''
    )
  }

  /** Public entry point for link-style surfaces outside the context menu. */
  goToAlbumId(albumId: string): void {
    if (!albumId || !this.deps.findAlbum(albumId)) {
      this.deps.toast(TOAST_MESSAGES.albumMissing)
      return
    }
    this.deps.openAlbum(albumId)
  }

  /** Public entry point for link-style surfaces outside the context menu. */
  goToArtistName(artistName: string): void {
    if (!artistName) {
      this.deps.toast(TOAST_MESSAGES.artistMissing)
      return
    }

    // Prefer an exact artist row so a legitimate comma name is never re-split.
    const target = this.deps.findArtist(artistName) ? artistName : primaryArtistName(artistName)
    if (!target || !this.deps.findArtist(target)) {
      this.deps.toast(TOAST_MESSAGES.artistMissing)
      return
    }
    this.deps.openArtist(target)
  }

  private reveal(payload: ContextActionPayload): void {
    const track = payload.track
    if (!track) return

    void this.deps.revealTrack(track.id).then((revealed) => {
      if (!revealed) this.deps.toast(TOAST_MESSAGES.revealFailed)
    })
  }

  private toggleFavorite(payload: ContextActionPayload): void {
    const track = payload.track
    if (!track) return
    this.deps.toggleFavorite(track.id)
  }
}

export type { ContextActionId }
