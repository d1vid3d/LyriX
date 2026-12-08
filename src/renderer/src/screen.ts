import type { Album, Track } from '../../shared/types'
import type { PlaylistDetailView } from '../../shared/playlists'
import { queryLibrary } from '../library/query'
import type { ArtistItem, LibraryIndex, LibraryView, TrackItem } from '../library/query'
import type { MenuPosition } from '../ui/contextMenu'
import type { AppElements } from './dom'
import { getDetailKind } from '../navigation/detailKinds'
import type { DetailRef } from '../navigation/navigationHistory'
import { renderAlbumDetail } from './views/albumDetail'
import { renderAlbumGrid } from './views/albumGrid'
import { renderArtistDetail } from './views/artistDetail'
import { renderArtistList } from './views/artistList'
import type { FavoritesView } from './views/favoritesView'
import type { RecentView } from './views/recentView'
import type { TracksList } from './views/tracksList'
import type { FavoritesControllerState } from '../favorites/favoritesController'
import type { FavoritesStatusModel } from '../favorites/favoritesStatusModel'
import type { HistoryControllerState } from '../history/historyController'
import type { HistoryEmptyModel, HistoryStatusModel } from '../history/historyStatusModel'
import type { PlaylistList } from '../playlists/playlistList'
import { buildPlaylistViewModel } from '../playlists/playlistViewModel'
import type { PlaylistRowItem } from '../playlists/playlistViewModel'
import type { PlaylistStatusModel } from '../playlists/playlistStatusModel'
import { playlistSummaryText } from '../playlists/playlistStatusModel'
import type { PlaylistView } from '../playlists/playlistView'
import { formatTime } from './format'

export interface NavigationReader {
  getActiveView(): LibraryView
  getDetail(): DetailRef | null
  showSection(section: HTMLElement): void
  currentSection(): HTMLElement
  popRoute(): void
}

export interface ScreenDeps {
  elements: AppElements
  navigation: NavigationReader
  tracksList: TracksList
  favoritesList: TracksList
  favoritesView: FavoritesView
  recentList: TracksList
  recentView: RecentView
  playlistList: PlaylistList
  playlistView: PlaylistView
  getFavoritesState(): FavoritesControllerState
  getFavoritesStatus(): FavoritesStatusModel
  getHistoryState(): HistoryControllerState
  getHistoryStatus(): HistoryStatusModel
  getHistoryEmpty(): HistoryEmptyModel | null
  isNowPlayingOpen(): boolean
  getLibraryIndex(): LibraryIndex
  getAlbums(): readonly Album[]
  getAppliedSearch(): string
  getSort(view: LibraryView): string
  emptyMessage(): string
  getCurrentTrackId(): string | null
  isFavorite(trackId: string): boolean
  onToggleFavorite(trackId: string): void
  onOpenAlbum(albumId: string): void
  onOpenArtist(artistName: string): void
  onPlayTrack(index: number): void
  onPlayAlbumTrack(album: Album, track: Track): void
  onPlayAlbum(album: Album): void
  onShuffleAlbum(album: Album): void
  onPlayArtist(artist: ArtistItem): void
  onShuffleArtist(artist: ArtistItem): void
  onOpenAlbumMenu(album: Album, position: MenuPosition): void
  onOpenArtistMenu(artist: ArtistItem, position: MenuPosition): void
  onOpenTrackRowMenu(item: TrackItem, index: number, play: () => void, position: MenuPosition): void
  onOpenAlbumTrackMenu(album: Album, track: Track, play: () => void, position: MenuPosition): void
  onOpenPlaylistItemMenu?(item: PlaylistRowItem, position: MenuPosition, play: () => void): void
  getPlaylistDetail?(id: string): PlaylistDetailView | null
  loadPlaylistDetail?(id: string): Promise<PlaylistDetailView | null>
  getPlaylistStatus?(): PlaylistStatusModel
  onPlayPlaylist?(id: string): void
  onShufflePlaylist?(id: string): void
  onPlayPlaylistItem?(id: string, item: PlaylistRowItem): void
  onRenamePlaylist?(id: string, name: string): void
  onDeletePlaylist?(id: string): void
  onExportPlaylist?(id: string): void
  onRemoveMissingPlaylist?(id: string): void
  onRemovePlaylistItem?(id: string, item: PlaylistRowItem): void
  onMovePlaylistItem?(id: string, itemId: string, toIndex: number): void
  onMissingDetail?(detail: DetailRef): void
  syncViewControls(): void
  syncSidebar?(): void
}

/** Chooses the visible section and renders library views and detail views. */
export class ScreenController {
  private readonly deps: ScreenDeps

  constructor(deps: ScreenDeps) {
    this.deps = deps
  }

  refresh(): void {
    this.deps.syncViewControls()
    this.deps.syncSidebar?.()

    // Keep the library DOM untouched while Now Playing is open so closing restores scroll.
    if (this.deps.isNowPlayingOpen()) {
      this.deps.navigation.showSection(this.deps.elements.nowPlayingSection)
      return
    }

    const detail = this.deps.navigation.getDetail()
    if (detail?.kind !== 'playlist') this.deps.playlistView.flushNameEdit()
    if (detail) {
      // Keep the hidden list ready so Back restores it with search and sort applied.
      this.renderLibraryView(this.deps.navigation.getActiveView())

      const definition = getDetailKind(detail.kind)
      if (!definition) {
        this.deps.navigation.popRoute()
        this.refresh()
        return
      }

      this.deps.navigation.showSection(this.deps.elements[definition.detailSection])
      const found = definition.render(detail.id, {
        album: (id) => this.renderAlbumDetail(id),
        artist: (name) => this.renderArtistDetail(name),
        playlist: (id) => this.renderPlaylistDetail(id, false)
      })
      if (!found) {
        this.deps.onMissingDetail?.(detail)
        this.deps.navigation.popRoute()
        this.refresh()
      }
      return
    }

    this.deps.navigation.showSection(this.deps.navigation.currentSection())
    this.renderLibraryView(this.deps.navigation.getActiveView())
  }

  renderLibraryView(view: LibraryView): void {
    this.renderView(view, false)
  }

  /** Re-renders only the Favorites view after a favorites/status change, keeping scroll. */
  refreshFavoritesView(): void {
    if (this.deps.navigation.getActiveView() !== 'favorites') return
    this.deps.syncSidebar?.()
    this.renderView('favorites', true)
  }

  /** Re-renders only the Recently played view after a history change, keeping scroll. */
  refreshRecentView(): void {
    if (this.deps.navigation.getActiveView() !== 'recent') return
    this.deps.syncSidebar?.()
    this.renderView('recent', true)
  }

  private renderView(view: LibraryView, preserveFavoritesScroll: boolean): void {
    const index = this.deps.getLibraryIndex()
    const search = this.deps.getAppliedSearch()

    if (view === 'albums') {
      renderAlbumGrid(
        {
          container: this.deps.elements.albumGrid,
          emptyState: this.deps.elements.emptyState,
          emptyMessage: () => this.deps.emptyMessage(),
          onOpenAlbum: (albumId) => this.deps.onOpenAlbum(albumId),
          onOpenAlbumMenu: (album, position) => this.deps.onOpenAlbumMenu(album, position)
        },
        queryLibrary(index, { view: 'albums', search, sort: this.deps.getSort('albums') })
      )
      return
    }

    if (view === 'artists') {
      renderArtistList(
        {
          list: this.deps.elements.artistList,
          empty: this.deps.elements.artistsEmpty,
          emptyMessage: () => this.deps.emptyMessage(),
          onOpenArtist: (artistName) => this.deps.onOpenArtist(artistName),
          onOpenArtistMenu: (artist, position) => this.deps.onOpenArtistMenu(artist, position)
        },
        queryLibrary(index, { view: 'artists', search, sort: this.deps.getSort('artists') })
      )
      return
    }

    if (view === 'favorites') {
      const items = queryLibrary(index, {
        view: 'favorites',
        search,
        sort: this.deps.getSort('favorites')
      })
      const favorites = this.deps.getFavoritesState()
      this.deps.favoritesView.render(
        this.deps.getFavoritesStatus(),
        favorites.missing,
        items.length > 0
      )
      this.deps.favoritesList.render(items, { preserveScroll: preserveFavoritesScroll })
      return
    }

    if (view === 'recent') {
      const items = queryLibrary(index, {
        view: 'recent',
        search,
        sort: this.deps.getSort('recent')
      })
      const history = this.deps.getHistoryState()
      this.deps.recentView.render(
        this.deps.getHistoryStatus(),
        this.deps.getHistoryEmpty(),
        history.recording,
        items.length > 0
      )
      this.deps.recentList.render(items, { preserveScroll: preserveFavoritesScroll })
      return
    }

    this.deps.tracksList.render(
      queryLibrary(index, { view: 'tracks', search, sort: this.deps.getSort('tracks') })
    )
  }

  updateTrackHighlight(): void {
    const currentId = this.deps.getCurrentTrackId()

    for (const button of this.deps.elements.trackList.querySelectorAll<HTMLButtonElement>(
      '.track'
    )) {
      const isCurrent = button.dataset.trackId === currentId
      button.classList.toggle('playing', isCurrent)
      if (isCurrent) {
        button.setAttribute('aria-current', 'true')
      } else {
        button.removeAttribute('aria-current')
      }
    }

    this.deps.tracksList.refreshHighlight()
    this.deps.favoritesList.refreshHighlight()
    this.deps.recentList.refreshHighlight()
    if (this.deps.navigation.getDetail()?.kind === 'playlist') {
      this.deps.playlistList.refresh()
    }
  }

  /** Re-renders only the playlist detail after an optimistic reorder/remove, keeping scroll. */
  refreshPlaylistView(preserveScroll = true): void {
    const detail = this.deps.navigation.getDetail()
    if (detail?.kind !== 'playlist') return
    this.renderPlaylistDetail(detail.id, preserveScroll)
  }

  private renderPlaylistDetail(id: string, preserveScroll: boolean): boolean {
    const detail = this.deps.getPlaylistDetail?.(id) ?? null
    if (!detail) {
      const load = this.deps.loadPlaylistDetail
      if (load) {
        void load(id).then((loaded) => {
          const current = this.deps.navigation.getDetail()
          if (current?.kind !== 'playlist' || current.id !== id) return
          if (loaded) this.refresh()
          else {
            this.deps.onMissingDetail?.({ kind: 'playlist', id })
            this.deps.navigation.popRoute()
            this.refresh()
          }
        })
      } else {
        this.deps.onMissingDetail?.({ kind: 'playlist', id })
        this.deps.navigation.popRoute()
        this.refresh()
      }
      return true
    }

    const viewModel = buildPlaylistViewModel(
      detail,
      (trackId) => this.findTrackSource(trackId),
      this.deps.getAppliedSearch()
    )
    const status = this.deps.getPlaylistStatus?.() ?? {
      text: '',
      tone: 'muted' as const,
      showWhy: false,
      whyReason: null
    }

    this.deps.playlistView.render({
      detail,
      status,
      summaryText: playlistSummaryText(viewModel.trackCount, formatTime(viewModel.durationSec)),
      coverUrl: viewModel.coverUrl,
      fallbackCoverUrl: viewModel.fallbackCoverUrl,
      hasPlayable: viewModel.playableRows.length > 0
    })
    this.deps.playlistList.render(viewModel.rows, preserveScroll)
    return true
  }

  private findTrackSource(trackId: string): { track: Track; album: Album } | null {
    for (const album of this.deps.getAlbums()) {
      const track = album.tracks.find((item) => item.id === trackId)
      if (track) return { track, album }
    }
    return null
  }

  private renderAlbumDetail(albumId: string): boolean {
    const album = this.deps.getAlbums().find((item) => item.id === albumId)
    if (!album) return false

    renderAlbumDetail(
      {
        coverImage: this.deps.elements.detailCoverImage,
        title: this.deps.elements.detailTitle,
        artist: this.deps.elements.detailArtist,
        year: this.deps.elements.detailYear,
        quality: this.deps.elements.detailQuality,
        info: this.deps.elements.detailInfo,
        releaseDate: this.deps.elements.detailReleaseDate,
        copyright: this.deps.elements.detailCopyright,
        infoList: this.deps.elements.detailInfoList,
        playButton: this.deps.elements.albumPlayButton,
        shuffleButton: this.deps.elements.albumShuffleButton,
        trackList: this.deps.elements.trackList,
        getCurrentTrackId: () => this.deps.getCurrentTrackId(),
        isFavorite: (trackId) => this.deps.isFavorite(trackId),
        onToggleFavorite: (trackId) => this.deps.onToggleFavorite(trackId),
        onPlayTrack: (albumItem, track) => this.deps.onPlayAlbumTrack(albumItem, track),
        onOpenTrackMenu: (albumItem, track, play, position) =>
          this.deps.onOpenAlbumTrackMenu(albumItem, track, play, position),
        onOpenArtist: (artistName) => this.deps.onOpenArtist(artistName),
        onPlayAlbum: (albumItem) => this.deps.onPlayAlbum(albumItem),
        onShuffleAlbum: (albumItem) => this.deps.onShuffleAlbum(albumItem)
      },
      album
    )
    return true
  }

  private renderArtistDetail(artistName: string): boolean {
    const artist = this.deps
      .getLibraryIndex()
      .items.artists.find((item) => item.name === artistName)
    if (!artist) return false

    renderArtistDetail(
      {
        name: this.deps.elements.artistNameLabel,
        meta: this.deps.elements.artistMetaLabel,
        playButton: this.deps.elements.artistPlayButton,
        shuffleButton: this.deps.elements.artistShuffleButton,
        albumGrid: this.deps.elements.artistAlbumGrid,
        onOpenAlbum: (albumId) => this.deps.onOpenAlbum(albumId),
        onOpenAlbumMenu: (albumItem, position) => this.deps.onOpenAlbumMenu(albumItem, position),
        onPlayArtist: (artistItem) => this.deps.onPlayArtist(artistItem),
        onShuffleArtist: (artistItem) => this.deps.onShuffleArtist(artistItem)
      },
      artist
    )
    return true
  }
}
