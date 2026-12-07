import type { LibrarySnapshot, ScanProgress, Settings, Track } from '../../shared/types'
import type { LibraryApi } from '../../shared/types'
import { buildLibraryIndex } from '../library/query'
import type { FavoritesQueryInput, HistoryQueryInput, LibraryIndex } from '../library/query'
import type { AppElements } from './dom'
import { detailKindExists } from '../navigation/detailKinds'
import type { DetailRef } from '../navigation/navigationHistory'

export interface LibraryNavigation {
  resetStack(): void
  pruneInvalidRoutes(isValid: (detail: DetailRef) => boolean): void
}

export interface LibraryTransport {
  reconcileQueue(): void
  resetPlayback(): void
}

export interface LibraryNowPlaying {
  isOpen(): boolean
  markDirty(): void
}

export interface LibraryDeps {
  elements: AppElements
  api: LibraryApi
  navigation: LibraryNavigation
  transport: LibraryTransport
  nowPlaying: LibraryNowPlaying
  refreshScreen(): void
  updateNowPlaying(): void
  updateTrackHighlight(): void
  updateControls(): void
  leaveNowPlaying(): void
  applySettings(settings: Settings): void
  refreshLyrics(): void
  getFavorites(): FavoritesQueryInput
  getHistory(): HistoryQueryInput
  getPlaylistIds?(): ReadonlySet<string>
  refreshFavorites?(): void
  refreshHistory?(): void
  onSnapshotApplied?(): void
}

/** Owns the library snapshot, status text, scanning state, and startup ordering. */
export class LibraryController {
  private readonly deps: LibraryDeps
  private albums: LibrarySnapshot['albums'] = []
  private libraryIndex: LibraryIndex = buildLibraryIndex([])
  private folderName: string | null = null
  private libraryEventReceived = false
  private scanning = false

  constructor(deps: LibraryDeps) {
    this.deps = deps
  }

  isScanning(): boolean {
    return this.scanning
  }

  canOpenFolder(): boolean {
    return !this.scanning
  }

  canRescan(): boolean {
    return !this.scanning && this.folderName !== null
  }

  getAlbums(): LibrarySnapshot['albums'] {
    return this.albums
  }

  getLibraryIndex(): LibraryIndex {
    return this.libraryIndex
  }

  getFolderName(): string | null {
    return this.folderName
  }

  emptyMessage(): string {
    if (this.albums.length === 0) {
      return this.folderName
        ? 'No supported audio files found in that folder.'
        : 'Open a folder to list its audio files.'
    }
    return 'No results.'
  }

  findAlbumForTrack(track: Track): LibrarySnapshot['albums'][number] | null {
    return this.albums.find((album) => album.tracks.some((item) => item.id === track.id)) ?? null
  }

  applySnapshot(snapshot: LibrarySnapshot): void {
    this.albums = snapshot.albums
    this.rebuildIndex()
    this.folderName = snapshot.folderName

    this.deps.transport.reconcileQueue()
    this.updateStatus()

    this.deps.navigation.pruneInvalidRoutes((route) => this.detailExists(route))

    if (this.deps.nowPlaying.isOpen()) this.deps.nowPlaying.markDirty()

    this.deps.refreshLyrics()
    this.deps.refreshScreen()
    this.deps.updateNowPlaying()
    this.deps.updateTrackHighlight()
    this.deps.updateControls()
    this.setScanning(false)
    this.deps.onSnapshotApplied?.()
  }

  handleLibraryUpdated(snapshot: LibrarySnapshot): void {
    this.libraryEventReceived = true
    this.applySnapshot(snapshot)
  }

  handleProgress(progress: ScanProgress): void {
    const { elements } = this.deps
    elements.progressLabel.hidden = false
    elements.progressLabel.textContent =
      progress.total > 0 ? `Scanning ${progress.scanned} / ${progress.total}` : 'Scanning…'
  }

  async initialize(): Promise<void> {
    try {
      const settings = await this.deps.api.getSettings()
      this.deps.applySettings(settings)
    } catch (error) {
      console.error('[renderer] Could not load settings', error)
    }

    try {
      const snapshot = await this.deps.api.getState()
      // A background refresh event may beat the getState response; don't overwrite fresher data.
      if (!this.libraryEventReceived) this.applySnapshot(snapshot)
    } catch (error) {
      console.error('[renderer] Could not load library', error)
      this.deps.elements.statusFolderLabel.textContent = 'Could not load the library.'
      this.deps.elements.statusStatsLabel.textContent = ''
    }
  }

  /** Subscribes to scan progress and library updates; returns one disposer for both. */
  start(): () => void {
    const unsubscribeProgress = this.deps.api.onScanProgress((progress) =>
      this.handleProgress(progress)
    )
    const unsubscribeUpdated = this.deps.api.onLibraryUpdated((snapshot) =>
      this.handleLibraryUpdated(snapshot)
    )
    return () => {
      unsubscribeProgress()
      unsubscribeUpdated()
    }
  }

  async openFolder(): Promise<void> {
    if (this.scanning) return
    this.setScanning(true)

    try {
      const snapshot = await this.deps.api.openFolder()
      if (!snapshot) {
        this.setScanning(false)
        return
      }

      this.deps.leaveNowPlaying()
      this.deps.transport.resetPlayback()
      this.deps.navigation.resetStack()
      this.applySnapshot(snapshot)
    } catch (error) {
      console.error('[renderer] Open folder failed', error)
      this.deps.elements.statusFolderLabel.textContent = 'Could not open that folder.'
      this.deps.elements.statusStatsLabel.textContent = ''
      this.setScanning(false)
    }
  }

  async rescanLibrary(): Promise<void> {
    if (this.scanning || this.folderName === null) return
    this.setScanning(true)

    try {
      const snapshot = await this.deps.api.rescan()
      if (snapshot) this.applySnapshot(snapshot)
      else this.setScanning(false)
    } catch (error) {
      console.error('[renderer] Rescan failed', error)
      this.deps.elements.statusFolderLabel.textContent = 'Could not rescan that folder.'
      this.deps.elements.statusStatsLabel.textContent = ''
      this.setScanning(false)
    }
  }

  /** Rebuilds the index with the latest favorites without touching the library snapshot. */
  refreshFavorites(): void {
    this.rebuildIndex()
    this.deps.refreshFavorites?.()
  }

  /** Rebuilds the index with the latest play history without touching the library snapshot. */
  refreshHistory(): void {
    this.rebuildIndex()
    this.deps.refreshHistory?.()
  }

  private rebuildIndex(): void {
    this.libraryIndex = buildLibraryIndex(
      this.albums,
      this.deps.getFavorites(),
      this.deps.getHistory()
    )
  }

  private setScanning(scanning: boolean): void {
    this.scanning = scanning
    const { elements } = this.deps

    if (!scanning) {
      elements.progressLabel.hidden = true
      elements.progressLabel.textContent = ''
    }
  }

  private updateStatus(): void {
    const { elements } = this.deps

    if (!this.folderName) {
      elements.statusFolderLabel.textContent = 'No folder selected'
      elements.statusStatsLabel.textContent = ''
      return
    }

    const trackCount = this.albums.reduce((count, album) => count + album.tracks.length, 0)
    const albumLabel = this.albums.length === 1 ? '1 album' : `${this.albums.length} albums`
    const trackLabel = trackCount === 1 ? '1 track' : `${trackCount} tracks`
    elements.statusFolderLabel.textContent = this.folderName
    elements.statusStatsLabel.textContent = ` · ${albumLabel} · ${trackLabel}`
  }

  private detailExists(detail: DetailRef): boolean {
    return detailKindExists(detail.kind, detail.id, {
      albums: this.albums,
      artists: this.libraryIndex.items.artists,
      playlistIds: this.deps.getPlaylistIds?.() ?? new Set()
    })
  }
}
