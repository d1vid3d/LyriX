import './tokens.css'
import './style.css'
import '../styles/modal.css'
import '../styles/lyrics.css'
import '../styles/lyricSourceMenu.css'
import '../styles/contextMenu.css'
import '../styles/queuePanel.css'
import '../styles/toast.css'
import '../styles/shortcutOverlay.css'
import '../styles/favorites.css'
import '../styles/dataDisclaimer.css'
import '../styles/history.css'
import '../styles/playlists.css'
import '../styles/drag.css'
import '../styles/confirmDialog.css'
import '../styles/appPageDialog.css'
import '../styles/settings.css'
import '../styles/trackInfo.css'
import { buildDataDisclaimerModel } from '../favorites/dataDisclaimerModel'
import { FavoritesController } from '../favorites/favoritesController'
import { buildFavoritesStatusModel } from '../favorites/favoritesStatusModel'
import { LyrixDataStatusController } from '../favorites/lyrixDataStatusController'
import { HistoryController } from '../history/historyController'
import { buildHistoryEmptyModel, buildHistoryStatusModel } from '../history/historyStatusModel'
import { PlayTracker } from '../history/playTracker'
import { formatHistoryMeta } from '../history/relativeTime'
import { LyricsController } from '../lyrics/lyricsController'
import type { Album, Track } from '../../shared/types'
import type { Settings } from '../../shared/types'
import { SIDEBAR_DEFAULT_WIDTH } from '../../shared/types'
import type { PlaylistDetailView, PlaylistSummary } from '../../shared/playlists'
import type { RecentItem } from '../library/query'
import { ContextActions } from '../menus/contextActions'
import type { ContextMenuItem } from '../menus/contextMenuModels'
import { buildPlaylistItemMenu } from '../menus/contextMenuModels'
import { TOAST_MESSAGES } from '../menus/toastMessages'
import { buildNavModel } from '../navigation/navModel'
import { buildNavShortcuts, getAllNavItems, NAV_SECTIONS } from '../navigation/navRegistry'
import { mouseButtonToCommand } from '../navigation/mouseNavigation'
import { Sidebar } from '../navigation/sidebar'
import { isCompactSidebar } from '../navigation/sidebarResizeModel'
import { SidebarResizer } from '../navigation/sidebarResizer'
import { HtmlAudioEngine } from '../player/engine'
import { PlaybackQueue } from '../player/queue'
import { SettingsController } from '../settings/settingsController'
import { DEFAULT_SHORTCUTS } from '../shortcuts/defaultShortcuts'
import { AppMenu } from '../ui/appMenu'
import { AppPageDialog } from '../ui/appPageDialog'
import { ContextMenu } from '../ui/contextMenu'
import type { MenuPosition } from '../ui/contextMenu'
import { ConfirmDialog } from '../ui/confirmDialog'
import { DataDisclaimer } from '../ui/dataDisclaimer'
import { syncFavoriteButtons } from '../ui/favoriteButton'
import { LyricView } from '../ui/lyricView'
import { attachMenuTrigger } from '../ui/menuTrigger'
import { PlaylistImportResultDialog } from '../ui/playlistImportResult'
import { PlaylistNameDialog } from '../ui/playlistNameDialog'
import { PlaylistPicker } from '../ui/playlistPicker'
import { QueuePanel } from '../ui/queuePanel'
import { ShortcutOverlay } from '../ui/shortcutOverlay'
import { Toast } from '../ui/toast'
import { TrackInfoDialog } from '../ui/trackInfoDialog'
import { createContextMenuOpeners } from './contextMenus'
import type { ContextMenuOpeners } from './contextMenus'
import { getAppElements } from './dom'
import { attachCoverFallbacks, smallCoverUrl } from './format'
import { LibraryController } from './libraryController'
import { NavigationController } from './navigation'
import { createNavigationScroll } from './navigationScroll'
import { NowPlayingController } from './nowPlaying'
import { PlayerBar } from './playerBar'
import { PlaylistList } from '../playlists/playlistList'
import { buildPlaylistsNavSection, PLAYLISTS_NAV_SECTION_ID } from '../playlists/playlistNav'
import { PlaylistsController } from '../playlists/playlistsController'
import { buildPlaylistStatusModel, playlistEmptyMessage } from '../playlists/playlistStatusModel'
import { PlaylistView } from '../playlists/playlistView'
import { buildPlaylistViewModel } from '../playlists/playlistViewModel'
import type { PlaylistRowItem } from '../playlists/playlistViewModel'
import { buildPlaylistMoreMenu, buildPlaylistSidebarMenu } from '../playlists/playlistMenus'
import { queueTrackIds } from '../playlists/playlistConversions'
import { QueuePanelController } from './queuePanelController'
import { ScreenController } from './screen'
import { createShellFeatures } from './shellFeatures'
import type { ShellFeatures } from './shellFeatures'
import { ToolbarController } from './toolbar'
import { TransportController } from './transport'
import { FavoritesView } from './views/favoritesView'
import { RecentView } from './views/recentView'
import { TracksList } from './views/tracksList'

const TRACK_ROW_HEIGHT = 52

const elements = getAppElements()
const engine = new HtmlAudioEngine(elements.audio)
const queue = new PlaybackQueue()

let transport: TransportController
let navigation: NavigationController
let toolbar: ToolbarController
let screen: ScreenController
let nowPlaying: NowPlayingController
let library: LibraryController
let contextActions: ContextActions
let queuePanelController: QueuePanelController
let shellFeatures: ShellFeatures | null = null
let openers: ContextMenuOpeners
let sidebar: Sidebar
let sidebarResizer: SidebarResizer
let sidebarWidth = SIDEBAR_DEFAULT_WIDTH
let appMenu: AppMenu

const isMac = /mac/i.test(navigator.platform)
document.body.dataset.platform = isMac ? 'darwin' : 'default'
const navItems = getAllNavItems()
const shortcutDefinitions = [...DEFAULT_SHORTCUTS, ...buildNavShortcuts(navItems)]

const toast = new Toast({ container: elements.toastRegion })
const shortcutOverlay = new ShortcutOverlay(shortcutDefinitions, isMac)
const contextMenu = new ContextMenu<ContextMenuItem>({
  onSelect: (item) => contextActions.run(item),
  onOpen: () => closeFloatingMenus()
})

/** Closes every floating menu except the one that is about to open. */
function closeFloatingMenus(): void {
  contextMenu.close(false)
  if (appMenu) appMenu.close(false)
  if (toolbar) toolbar.closeSortMenu()
  if (nowPlaying) nowPlaying.closeSourceMenu()
}

const statusController = new LyrixDataStatusController({
  api: window.library,
  onStatusChange: () => {
    screen.refreshFavoritesView()
    screen.refreshRecentView()
    screen.refreshPlaylistView()
    syncSidebar()
  }
})

const disclaimer = new DataDisclaimer({
  onRetry: async () => {
    const status = await statusController.retry()
    await favoritesController.reload()
    await historyController.reload()
    return status.writable
  }
})

const confirmDialog = new ConfirmDialog()

const trackInfoDialog = new TrackInfoDialog({
  loadTrackInfo: (trackId) => window.library.getTrackInfo(trackId),
  onOpenChange: (open) => {
    elements.nowPlayingInfoButton.setAttribute('aria-expanded', String(open))
  }
})

function toggleTrackInfo(track: Track): void {
  if (trackInfoDialog.isOpen()) trackInfoDialog.close()
  else trackInfoDialog.open(track)
}

const favoritesController: FavoritesController = new FavoritesController({
  api: window.library,
  toast: (message) => toast.show(message),
  onWriteBlocked: (reason, retryAction) => {
    disclaimer.show(buildDataDisclaimerModel(reason), retryAction)
  },
  onStateChange: () => {
    syncFavoriteButtons(document, (trackId) => favoritesController.isFavorite(trackId))
    library.refreshFavorites()
    playerBar.updateNowPlaying()
    nowPlaying.updateContent()
    queuePanel.refresh()
    syncSidebar()
  }
})

const historyController: HistoryController = new HistoryController({
  api: window.library,
  toast: (message) => toast.show(message),
  onWriteBlocked: (reason, retryAction) => {
    disclaimer.show(buildDataDisclaimerModel(reason), retryAction)
  },
  onStateChange: () => {
    library.refreshHistory()
    screen.refreshRecentView()
  }
})

const playTracker = new PlayTracker({
  onCounted: (trackId) => historyController.record(trackId)
})

const playlistsController = new PlaylistsController({
  api: window.library,
  toast: (message) => toast.show(message),
  onWriteBlocked: (reason, retryAction) => {
    disclaimer.show(buildDataDisclaimerModel(reason), retryAction)
  },
  onStateChange: () => handlePlaylistsChanged()
})

const playlistPicker = new PlaylistPicker({
  getSummaries: () => playlistsController.getState().summaries,
  onPick: (playlistId, trackIds) => {
    void addTracksToPlaylist(playlistId, trackIds)
  },
  onCreate: (name, trackIds) => {
    void createPlaylistWithTracks(name, trackIds)
  }
})
const playlistNameDialog = new PlaylistNameDialog()
const playlistImportResult = new PlaylistImportResultDialog()

attachCoverFallbacks([
  elements.detailCoverImage,
  elements.nowCoverImage,
  elements.nowPlayingCoverImage
])

const lyricsController = new LyricsController({
  fetchSources: (trackId) => window.library.getLyricSources(trackId),
  saveChoice: (trackId, sourceId) => window.library.saveLyricChoice(trackId, sourceId),
  savePreference: (preference) => window.library.saveLyricPreference(preference),
  saveTranslationChoice: (trackId, sourceId) =>
    window.library.saveTranslationChoice(trackId, sourceId),
  saveTranslationSettings: (input) => window.library.saveTranslationSettings(input),
  preference: 'sidecar',
  translationEnabled: false,
  translationLanguage: null
})
const lyricView = new LyricView({
  scroller: elements.lyricScroll,
  lines: elements.lyricLines,
  status: elements.lyricsStatus,
  engine
})

const queuePanel = new QueuePanel(
  {
    panel: elements.queuePanel,
    scroll: elements.queueScroll,
    context: elements.queueContextLabel,
    summary: elements.queueSummaryLabel,
    clearButton: elements.queueClearButton,
    saveButton: elements.queueSaveButton,
    closeButton: elements.queueCloseButton
  },
  {
    onClose: () => queuePanelController.close(),
    onClear: () => queuePanelController.handleClear(),
    onSaveQueue: () => queuePanelController.handleSaveQueue(),
    onToggleHistory: () => queuePanelController.handleToggleHistory(),
    onPlayEntry: (entryId) => queuePanelController.handlePlayEntry(entryId),
    onRemoveEntry: (entryId) => queuePanelController.handleRemoveEntry(entryId),
    onReorderEntry: (entryId, slot) => queuePanelController.handleReorderEntry(entryId, slot),
    onMoveEntry: (entryId, direction) => queuePanelController.handleMoveEntry(entryId, direction),
    onOpenMenu: (row, position) => openers.openQueueRowMenu(row, position),
    isFavorite: (trackId) => favoritesController.isFavorite(trackId),
    onToggleFavorite: (trackId) => void favoritesController.toggle(trackId)
  }
)

const tracksList = new TracksList({
  scroll: elements.trackScroll,
  empty: elements.tracksEmpty,
  rowHeight: TRACK_ROW_HEIGHT,
  emptyMessage: () => library.emptyMessage(),
  getCurrentTrackId: () => transport.getCurrentTrack()?.id ?? null,
  onPlayTrack: (index) => transport.playVisibleTrack(index),
  isFavorite: (trackId) => favoritesController.isFavorite(trackId),
  onToggleFavorite: (trackId) => void favoritesController.toggle(trackId),
  onOpenTrackMenu: (item, _index, play, position) => openers.openTrackMenu(item, play, position),
  onOpenArtist: (_item, artistName) => contextActions.goToArtistName(artistName),
  onOpenAlbum: (item) => contextActions.goToAlbumId(item.album.id)
})

const favoritesList = new TracksList({
  scroll: elements.favoritesScroll,
  empty: elements.favoritesEmpty,
  rowHeight: TRACK_ROW_HEIGHT,
  emptyMessage: () =>
    toolbar.getAppliedSearch().trim() === ''
      ? 'No favorites yet. Press the heart on any track.'
      : 'No results.',
  getCurrentTrackId: () => transport.getCurrentTrack()?.id ?? null,
  onPlayTrack: (index) =>
    transport.playQueue(favoritesList.getVisibleTracks(), index, {
      kind: 'favorites',
      label: 'Favorites'
    }),
  isFavorite: (trackId) => favoritesController.isFavorite(trackId),
  onToggleFavorite: (trackId) => void favoritesController.toggle(trackId),
  onOpenTrackMenu: (item, _index, play, position) => openers.openTrackMenu(item, play, position),
  onOpenArtist: (_item, artistName) => contextActions.goToArtistName(artistName),
  onOpenAlbum: (item) => contextActions.goToAlbumId(item.album.id)
})

const favoritesView = new FavoritesView({
  elements,
  onWhy: () => {
    const status = buildFavoritesStatusModel(statusController.getStatus())
    if (status.whyReason) {
      disclaimer.show(buildDataDisclaimerModel(status.whyReason), () => undefined)
    }
  },
  onPlay: () => {
    void transport.playQueue(favoritesList.getVisibleTracks(), 0, {
      kind: 'favorites',
      label: 'Favorites'
    })
  },
  onShuffle: () =>
    transport.shuffleTracks(favoritesList.getVisibleTracks(), {
      kind: 'favorites',
      label: 'Favorites'
    }),
  onRemoveMissing: () => void favoritesController.removeMissing()
})

const recentList = new TracksList({
  scroll: elements.recentScroll,
  empty: elements.recentEmpty,
  emptyBody: elements.recentEmptyBody,
  rowHeight: TRACK_ROW_HEIGHT,
  emptyMessage: () =>
    buildHistoryEmptyModel(historyController.getState().recording, false)?.text ??
    'Nothing played yet.',
  getCurrentTrackId: () => transport.getCurrentTrack()?.id ?? null,
  onPlayTrack: (index) =>
    transport.playQueue(recentList.getVisibleTracks(), index, {
      kind: 'recent',
      label: 'Recently played'
    }),
  isFavorite: (trackId) => favoritesController.isFavorite(trackId),
  onToggleFavorite: (trackId) => void favoritesController.toggle(trackId),
  metaFor: (item) => formatHistoryMeta(item as RecentItem, Date.now()),
  onOpenTrackMenu: (item, _index, play, position) => openers.openTrackMenu(item, play, position),
  onOpenArtist: (_item, artistName) => contextActions.goToArtistName(artistName),
  onOpenAlbum: (item) => contextActions.goToAlbumId(item.album.id)
})

const recentView = new RecentView({
  elements,
  getFolderName: () => library?.getFolderName() ?? null,
  onWhy: () => {
    const status = buildHistoryStatusModel(historyController.getState().recording)
    if (status.whyReason) {
      disclaimer.show(buildDataDisclaimerModel(status.whyReason), () => undefined)
    }
  },
  onPlay: () => {
    void transport.playQueue(recentList.getVisibleTracks(), 0, {
      kind: 'recent',
      label: 'Recently played'
    })
  },
  onShuffle: () =>
    transport.shuffleTracks(recentList.getVisibleTracks(), {
      kind: 'recent',
      label: 'Recently played'
    }),
  onToggleRecording: () =>
    void historyController.setRecording(!historyController.getState().recording.enabled),
  onStartRecording: () => void historyController.setRecording(true),
  onClear: () =>
    confirmDialog.show(
      {
        title: 'Clear play history?',
        message:
          'This removes every recorded play from this library. Favorites and other LyrixData are kept.',
        confirmLabel: 'Clear history'
      },
      () => void historyController.clear()
    )
})

const playlistList = new PlaylistList({
  scroll: elements.playlistScroll,
  empty: elements.playlistEmpty,
  emptyMessage: () => playlistEmptyMessage(toolbar.getAppliedSearch()),
  getCurrentTrackId: () => transport.getCurrentTrack()?.id ?? null,
  isFavorite: (trackId) => favoritesController.isFavorite(trackId),
  onToggleFavorite: (trackId) => void favoritesController.toggle(trackId),
  onPlayItem: (item) => {
    const id = currentPlaylistId()
    if (id) void playPlaylistItem(id, item)
  },
  onOpenItemMenu: (item, position, play) => openPlaylistItemMenu(item, position, play),
  onOpenArtist: (_item, artistName) => contextActions.goToArtistName(artistName),
  onOpenAlbum: (item) => {
    if (item.album?.id) contextActions.goToAlbumId(item.album.id)
  },
  onRemoveItem: (item) => {
    const id = currentPlaylistId()
    if (id) void removePlaylistItem(id, item)
  },
  onMoveItem: (itemId, toIndex) => {
    const id = currentPlaylistId()
    if (id) void movePlaylistItem(id, itemId, toIndex)
  },
  reorderEnabled: () => {
    const id = currentPlaylistId()
    const detail = id ? playlistsController.getDetail(id) : null
    return detail !== null && !detail.readOnly && toolbar.getAppliedSearch().trim() === ''
  },
  canRemoveItem: () => currentPlaylistDetail()?.readOnly !== true
})

const playlistView = new PlaylistView({
  elements,
  onWhy: () => {
    const detail = currentPlaylistDetail()
    const status = buildPlaylistStatusModel(statusController.getStatus(), detail?.readOnly ?? false)
    if (status.whyReason) {
      disclaimer.show(buildDataDisclaimerModel(status.whyReason), () => undefined)
    }
  },
  onPlay: () => {
    const id = currentPlaylistId()
    if (id) void playPlaylist(id)
  },
  onShuffle: () => {
    const id = currentPlaylistId()
    if (id) void shufflePlaylist(id)
  },
  onMore: (position) => {
    const id = currentPlaylistId()
    const summary = id ? findPlaylistSummary(id) : null
    if (summary) contextMenu.show(buildPlaylistMoreMenu(summary), position)
  },
  onRename: (id, name) => {
    void renamePlaylist(id, name)
  },
  onChangeCover: () => {
    const id = currentPlaylistId()
    if (id) void playlistsController.setCover(id)
  }
})

const playerBar = new PlayerBar({
  elements,
  getCurrentTrack: () => transport.getCurrentTrack(),
  getAlbumForTrack: (track) => library.findAlbumForTrack(track),
  getQueueSnapshot: () => queue.getSnapshot(),
  canGoNext: () => queue.canGoNext(),
  canGoPrevious: () => queue.canGoPrevious(),
  isPlaying: () => engine.isPlaying(),
  toggleShuffle: () => transport.toggleShuffle(),
  cycleRepeat: () => transport.cycleRepeat(),
  isQueuePanelOpen: () => queuePanelController.isOpen(),
  toggleQueuePanel: () => queuePanelController.toggle(),
  isFavorite: (trackId) => favoritesController.isFavorite(trackId),
  onToggleFavorite: (trackId) => void favoritesController.toggle(trackId),
  onOpenAlbum: (albumId) => contextActions.goToAlbumId(albumId),
  onOpenArtist: (artistName) => contextActions.goToArtistName(artistName)
})

attachMenuTrigger(elements.nowPlayingTarget, (position) => openers.openCurrentTrackMenu(position))

function renderNowPlaying(): void {
  playerBar.updateNowPlaying()
  nowPlaying.updateContent()
}

transport = new TransportController({
  elements,
  engine,
  queue,
  getAlbums: () => library.getAlbums(),
  getVisibleTracks: () => tracksList.getVisibleTracks(),
  getSearchText: () => toolbar.getAppliedSearch(),
  setLyricsTrack: (trackId) => lyricsController.setTrack(trackId),
  setStatus: (text) => {
    elements.statusFolderLabel.textContent = text
    elements.statusStatsLabel.textContent = ''
  },
  saveVolume: (volume) => void window.library.saveVolume(volume),
  savePlaybackSettings: (settings) => {
    void window.library
      .savePlaybackSettings(settings)
      .catch((error) => console.error('[renderer] Could not save playback settings', error))
  },
  updateControls: () => playerBar.updateControls(),
  updateNowPlaying: renderNowPlaying,
  updateTrackHighlight: () => screen.updateTrackHighlight(),
  syncTime: (time) => playerBar.syncTime(time),
  resetTime: () => playerBar.resetTime(),
  resetTimeForTrackChange: () => playerBar.resetTimeForTrackChange(),
  updateDuration: (duration) => playerBar.updateDuration(duration),
  onSeekEnd: () => {
    shellFeatures?.sessionController.noteSeek()
    shellFeatures?.mediaSession.syncPosition()
  },
  playTracker
})

navigation = new NavigationController({
  elements,
  scroll: createNavigationScroll(elements),
  refresh: () => screen.refresh(),
  leaveNowPlaying: () => nowPlaying.leaveForNavigation(),
  closeNowPlaying: () => nowPlaying.closeNowPlaying(),
  clearPendingSearch: () => toolbar.clearPendingSearch(),
  getSearchValue: () => elements.searchInput.value,
  setAppliedSearch: (value) => toolbar.setAppliedSearch(value),
  saveUiState: () => saveUiState(),
  closeFloatingMenus: () => closeFloatingMenus()
})

nowPlaying = new NowPlayingController({
  elements,
  getCurrentTrack: () => transport.getCurrentTrack(),
  getAlbumForTrack: (track) => library.findAlbumForTrack(track),
  lyricsState: () => lyricsController.getState(),
  subscribeLyrics: (listener) => lyricsController.subscribe(listener),
  selectLyricSource: (sourceId) => lyricsController.selectSource(sourceId),
  setLyricPreference: (preference) => lyricsController.setPreference(preference),
  setTranslationEnabled: (enabled) => lyricsController.setTranslationEnabled(enabled),
  selectTranslation: (id) => lyricsController.selectTranslation(id),
  reloadLyrics: () => lyricsController.reload(),
  lyricView,
  showSection: (section) => navigation.showSection(section),
  currentSection: () => navigation.currentSection(),
  refreshScreen: () => screen.refresh(),
  renderNowPlaying,
  closeFloatingMenus: () => closeFloatingMenus(),
  onOpenArtist: (artistName) => contextActions.goToArtistName(artistName),
  onOpenAlbum: (albumId) => contextActions.goToAlbumId(albumId),
  toggleTrackInfo
})

toolbar = new ToolbarController({
  elements,
  getActiveView: () => navigation.getActiveView(),
  getActiveDetail: () => navigation.getDetail(),
  setActiveView: (view) => navigation.setActiveView(view),
  isNowPlayingOpen: () => nowPlaying.isOpen(),
  leaveNowPlaying: () => nowPlaying.leaveForNavigation(),
  showCurrentSection: () => navigation.showSection(navigation.currentSection()),
  renderLibraryView: (view) => screen.renderLibraryView(view),
  refreshDetail: () => screen.refreshPlaylistView(false),
  saveUiState: () => saveUiState(),
  onMenuOpen: () => closeFloatingMenus()
})

screen = new ScreenController({
  elements,
  navigation,
  tracksList,
  favoritesList,
  favoritesView,
  recentList,
  recentView,
  playlistList,
  playlistView,
  getFavoritesState: () => favoritesController.getState(),
  getFavoritesStatus: () => buildFavoritesStatusModel(statusController.getStatus()),
  getHistoryState: () => historyController.getState(),
  getHistoryStatus: () => buildHistoryStatusModel(historyController.getState().recording),
  getHistoryEmpty: () =>
    buildHistoryEmptyModel(
      historyController.getState().recording,
      historyController.getState().items.length > 0
    ),
  isNowPlayingOpen: () => nowPlaying.isOpen(),
  getLibraryIndex: () => library.getLibraryIndex(),
  getAlbums: () => library.getAlbums(),
  getAppliedSearch: () => toolbar.getAppliedSearch(),
  getSort: (view) => toolbar.getSort(view),
  emptyMessage: () => library.emptyMessage(),
  getCurrentTrackId: () => transport.getCurrentTrack()?.id ?? null,
  isFavorite: (trackId) => favoritesController.isFavorite(trackId),
  onToggleFavorite: (trackId) => void favoritesController.toggle(trackId),
  onOpenAlbum: (albumId) => navigation.openAlbum(albumId),
  onOpenArtist: (artistName) => navigation.openArtist(artistName),
  onPlayTrack: (index) => transport.playVisibleTrack(index),
  onPlayAlbumTrack: (album, track) => transport.playAlbumTrack(album, track),
  onPlayAlbum: (album) => transport.playAlbum(album),
  onShuffleAlbum: (album) => transport.shuffleAlbum(album),
  onPlayArtist: (artist) => transport.playArtist(artist),
  onShuffleArtist: (artist) => transport.shuffleArtist(artist),
  onOpenAlbumMenu: (album, position) => openers.openAlbumMenu(album, position),
  onOpenArtistMenu: (artist, position) => openers.openArtistMenu(artist, position),
  onOpenTrackRowMenu: (item, _index, play, position) => openers.openTrackMenu(item, play, position),
  onOpenAlbumTrackMenu: (album, track, play, position) =>
    openers.openAlbumTrackMenu(album, track, play, position),
  onOpenPlaylistItemMenu: (item, position, play) => openPlaylistItemMenu(item, position, play),
  getPlaylistDetail: (id) => playlistsController.getDetail(id),
  loadPlaylistDetail: (id) => playlistsController.loadDetail(id),
  getPlaylistStatus: () => {
    const detail = currentPlaylistDetail()
    return buildPlaylistStatusModel(statusController.getStatus(), detail?.readOnly ?? false)
  },
  onPlayPlaylist: (id) => void playPlaylist(id),
  onShufflePlaylist: (id) => void shufflePlaylist(id),
  onPlayPlaylistItem: (id, item) => void playPlaylistItem(id, item),
  onRenamePlaylist: (id, name) => void renamePlaylist(id, name),
  onDeletePlaylist: (id) => confirmDeletePlaylist(id),
  onExportPlaylist: (id) => void playlistsController.exportPlaylist(id),
  onRemoveMissingPlaylist: (id) => void removeMissingPlaylist(id),
  onRemovePlaylistItem: (id, item) => void removePlaylistItem(id, item),
  onMovePlaylistItem: (id, itemId, toIndex) => void movePlaylistItem(id, itemId, toIndex),
  onMissingDetail: (detail) => {
    toast.show(
      detail.kind === 'playlist' ? TOAST_MESSAGES.playlistMissing : "Couldn't open that item"
    )
  },
  syncViewControls: () => toolbar.syncViewControls(),
  syncSidebar: () => syncSidebar()
})

sidebar = new Sidebar({
  root: elements.sidebarRoot,
  nav: elements.sidebarNav,
  callbacks: {
    onActivate: (item) => {
      if (item.detail?.kind === 'playlist') {
        void openPlaylist(item.detail.id)
        return
      }
      if (item.viewId) navigation.switchView(item.viewId)
    },
    onSectionAction: (sectionId, actionId) => {
      if (sectionId !== PLAYLISTS_NAV_SECTION_ID) return
      if (actionId === 'new-playlist') void createPlaylistWithTracks('', [])
      else if (actionId === 'import-playlist') void importPlaylist()
    },
    onItemMenu: (item, position) => openPlaylistSidebarMenu(item, position),
    onReorderItem: (sectionId, itemId, toIndex) => {
      if (sectionId !== PLAYLISTS_NAV_SECTION_ID) return
      void playlistsController.move(itemId, toIndex)
    }
  }
})

sidebarResizer = new SidebarResizer({
  shell: elements.appShell,
  sidebar: elements.sidebarRoot,
  handle: elements.sidebarResizer,
  initialWidth: sidebarWidth,
  onWidthChange: (width) => {
    sidebarWidth = width
  },
  onWidthCommit: (width) => {
    sidebarWidth = width
    syncSidebar()
    void window.library
      .saveSidebarWidth(width)
      .catch((error) => console.error('[renderer] Could not save sidebar width', error))
  }
})

function applySettings(settings: Settings): void {
  engine.setVolume(settings.volume)
  elements.volumeSlider.value = String(settings.volume)
  playerBar.syncVolumeFill()
  queue.setShuffle(settings.shuffle)
  queue.setRepeat(settings.repeat)
  sidebarWidth = settings.sidebarWidth
  sidebarResizer.setWidth(sidebarWidth)
  toolbar.applyUiSettings(settings)
  syncSidebar()
  lyricsController.setPreference(settings.lyricPreference, { persist: false })
  lyricsController.applyTranslationSettings(
    {
      enabled: settings.translationEnabled,
      language: settings.translationLanguage
    },
    { persist: false }
  )
}

const settingsController = new SettingsController({
  getSettings: () => window.library.getSettings(),
  updateSettings: (patch) => window.library.updateSettings(patch),
  apply: (settings) => applySettings(settings)
})

const appPageDialog = new AppPageDialog({
  loadAppInfo: () => window.library.getAppInfo(),
  settingsController,
  getLyricPreference: () => lyricsController.getState().preference,
  subscribeLyricPreference: (listener) =>
    lyricsController.subscribe((state) => listener(state.preference))
})

library = new LibraryController({
  elements,
  api: window.library,
  navigation,
  transport,
  nowPlaying,
  refreshScreen: () => screen.refresh(),
  updateNowPlaying: renderNowPlaying,
  updateTrackHighlight: () => screen.updateTrackHighlight(),
  updateControls: () => playerBar.updateControls(),
  leaveNowPlaying: () => nowPlaying.leaveForNavigation(),
  applySettings,
  refreshLyrics: () => lyricsController.clearCacheAndReload(),
  getFavorites: () => ({
    ids: favoritesController.getState().ids,
    addedAt: favoritesController.getState().addedAt
  }),
  refreshFavorites: () => screen.refreshFavoritesView(),
  getHistory: () => ({ items: historyController.getState().items }),
  getPlaylistIds: () =>
    new Set(playlistsController.getState().summaries.map((summary) => summary.id)),
  refreshHistory: () => screen.refreshRecentView(),
  onSnapshotApplied: () => {
    historyController.noteLibraryChanged()
    playlistsController.noteLibraryChanged()
  }
})

appMenu = new AppMenu({
  trigger: elements.appMenuButton,
  isMac,
  getState: () => ({
    canOpenFolder: library.canOpenFolder(),
    canRescan: library.canRescan()
  }),
  onOpen: () => closeFloatingMenus(),
  onSelect: (command) => {
    switch (command) {
      case 'openFolder':
        closeFloatingMenus()
        void library.openFolder()
        break
      case 'rescan':
        closeFloatingMenus()
        void library.rescanLibrary()
        break
      case 'settings':
        appPageDialog.open('settings')
        break
      case 'shortcuts':
        shortcutOverlay.open()
        break
      case 'about':
        appPageDialog.open('about')
        break
    }
  }
})

contextActions = new ContextActions({
  queue,
  transport,
  findAlbum: (albumId) => library.getAlbums().find((album) => album.id === albumId) ?? null,
  findArtist: (artistName) =>
    library.getLibraryIndex().items.artists.find((artist) => artist.name === artistName) ?? null,
  openAlbum: (albumId) => navigation.openAlbum(albumId),
  openArtist: (artistName) => navigation.openArtist(artistName),
  toast: (message) => toast.show(message),
  revealTrack: (trackId) => window.library.revealTrack(trackId),
  openTrackInfo: (track) => trackInfoDialog.open(track),
  toggleFavorite: (trackId) => void favoritesController.toggle(trackId),
  openAddToPlaylist: (tracks) => playlistPicker.open(tracks.map((track) => track.id)),
  removePlaylistItem: (playlistId, itemId) => void removePlaylistItem(playlistId, { itemId }),
  movePlaylistItem: (playlistId, itemId, toIndex) =>
    void movePlaylistItem(playlistId, itemId, toIndex),
  playPlaylist: (playlistId) => void playPlaylist(playlistId),
  shufflePlaylist: (playlistId) => void shufflePlaylist(playlistId),
  renamePlaylist: (playlistId) => void beginRenamePlaylist(playlistId),
  changePlaylistCover: (playlistId) => void playlistsController.setCover(playlistId),
  removePlaylistCover: (playlistId) => void playlistsController.removeCover(playlistId),
  exportPlaylist: (playlistId) => void playlistsController.exportPlaylist(playlistId),
  deletePlaylist: (playlistId) => confirmDeletePlaylist(playlistId),
  removeMissingPlaylist: (playlistId) => void removeMissingPlaylist(playlistId)
})

queuePanelController = new QueuePanelController({
  panel: queuePanel,
  queue,
  findAlbum: (track) => library.findAlbumForTrack(track),
  startCurrentTrack: () => transport.startCurrentTrack(true),
  toast: (message) => toast.show(message),
  onSaveQueue: () => saveQueueAsPlaylist(),
  openRowMenu: (row, position) => openers.openQueueRowMenu(row, position),
  onStateChange: () => playerBar.updateControls()
})

function currentPlaylistId(): string | null {
  const detail = navigation.getDetail()
  return detail?.kind === 'playlist' ? detail.id : null
}

function currentPlaylistDetail(): PlaylistDetailView | null {
  const id = currentPlaylistId()
  return id ? playlistsController.getDetail(id) : null
}

function findPlaylistSummary(id: string): PlaylistSummary | null {
  return playlistsController.getState().summaries.find((summary) => summary.id === id) ?? null
}

function findTrackSource(trackId: string): { track: Track; album: Album } | null {
  for (const album of library.getAlbums()) {
    const track = album.tracks.find((item) => item.id === trackId)
    if (track) return { track, album }
  }
  return null
}

async function ensurePlaylistDetail(id: string): Promise<PlaylistDetailView | null> {
  return playlistsController.getDetail(id) ?? (await playlistsController.loadDetail(id))
}

async function playPlaylist(id: string): Promise<void> {
  const detail = await ensurePlaylistDetail(id)
  if (!detail) return
  const model = buildPlaylistViewModel(detail, findTrackSource, toolbar.getAppliedSearch())
  const tracks = model.playableRows
    .map((row) => row.track)
    .filter((track): track is Track => track !== null)
  if (tracks.length === 0) return
  transport.playQueue(tracks, 0, { kind: 'playlist', label: detail.name })
}

async function playPlaylistItem(id: string, item: PlaylistRowItem): Promise<void> {
  const detail = await ensurePlaylistDetail(id)
  if (!detail || item.missing) return
  const model = buildPlaylistViewModel(detail, findTrackSource, toolbar.getAppliedSearch())
  const index = model.playableRows.findIndex((row) => row.itemId === item.itemId)
  if (index < 0) return
  const tracks = model.playableRows
    .map((row) => row.track)
    .filter((track): track is Track => track !== null)
  transport.playQueue(tracks, index, { kind: 'playlist', label: detail.name })
}

async function shufflePlaylist(id: string): Promise<void> {
  const detail = await ensurePlaylistDetail(id)
  if (!detail) return
  const model = buildPlaylistViewModel(detail, findTrackSource, toolbar.getAppliedSearch())
  const tracks = model.playableRows
    .map((row) => row.track)
    .filter((track): track is Track => track !== null)
  if (tracks.length === 0) return
  transport.shuffleTracks(tracks, { kind: 'playlist', label: detail.name })
}

async function addTracksToPlaylist(id: string, trackIds: readonly string[]): Promise<void> {
  if (trackIds.length === 0) return
  const summary = findPlaylistSummary(id)
  const ok = await playlistsController.addTracks(id, trackIds)
  if (!ok || !summary) return
  const noun = trackIds.length === 1 ? 'track' : 'tracks'
  toast.show(`Added ${trackIds.length} ${noun} to ${summary.name}`)
}

async function createPlaylistWithTracks(
  name: string,
  trackIds: readonly string[],
  openAfter = true,
  verb = 'Added'
): Promise<void> {
  const result = await playlistsController.create(name, trackIds)
  if (!result.ok) return
  const detail = await playlistsController.loadDetail(result.playlistId)
  const playlistName = detail?.name ?? name
  if (trackIds.length > 0) {
    const noun = trackIds.length === 1 ? 'track' : 'tracks'
    toast.show(`${verb} ${trackIds.length} ${noun} to ${playlistName}`)
  }
  syncSidebar()
  if (!openAfter) return

  navigation.openPlaylist(result.playlistId)
  screen.refresh()
  playlistView.beginNameEdit()
}

async function openPlaylist(id: string): Promise<void> {
  const detail = await playlistsController.loadDetail(id)
  if (!detail) {
    toast.show(TOAST_MESSAGES.playlistMissing)
    return
  }
  navigation.openPlaylist(id)
  screen.refresh()
  syncSidebar()
}

async function beginRenamePlaylist(id: string): Promise<void> {
  if (currentPlaylistId() !== id) await openPlaylist(id)
  if (currentPlaylistId() === id) playlistView.beginNameEdit()
}

async function renamePlaylist(id: string, name: string): Promise<void> {
  await playlistsController.rename(id, name)
  screen.refreshPlaylistView()
  syncSidebar()
}

async function removePlaylistItem(playlistId: string, item: { itemId: string }): Promise<void> {
  await playlistsController.removeItems(playlistId, [item.itemId])
}

async function movePlaylistItem(
  playlistId: string,
  itemId: string,
  toIndex: number
): Promise<void> {
  await playlistsController.moveItem(playlistId, itemId, toIndex)
}

async function removeMissingPlaylist(id: string): Promise<void> {
  await playlistsController.removeMissing(id)
}

function confirmDeletePlaylist(id: string): void {
  const summary = findPlaylistSummary(id)
  if (!summary) return
  confirmDialog.show(
    {
      title: 'Delete playlist?',
      message: `Delete “${summary.name}”? This removes the playlist, not the audio files.`,
      confirmLabel: 'Delete playlist'
    },
    () => void playlistsController.delete(id)
  )
}

function openPlaylistSidebarMenu(
  item: { detail: { kind: string; id: string } | null },
  position: MenuPosition
): void {
  if (item.detail?.kind !== 'playlist') return
  const summary = findPlaylistSummary(item.detail.id)
  if (summary) contextMenu.show(buildPlaylistSidebarMenu(summary), position)
}

function openPlaylistItemMenu(
  item: PlaylistRowItem,
  position: MenuPosition,
  play: () => void
): void {
  const id = currentPlaylistId()
  const detail = id ? playlistsController.getDetail(id) : null
  if (!id || !detail) return
  const summary = findPlaylistSummary(id)
  const reorder = !detail.readOnly && toolbar.getAppliedSearch().trim() === ''
  contextMenu.show(
    buildPlaylistItemMenu({
      playlistId: id,
      itemId: item.itemId,
      itemIndex: item.rowNumber - 1,
      itemCount: detail.items.length,
      track: item.track,
      albumId: item.album?.id ?? null,
      artistName: item.track?.artist ?? item.artist,
      play: item.missing ? null : play,
      isFavorite: item.trackId ? favoritesController.isFavorite(item.trackId) : false,
      canReorder: reorder,
      canRemove: !detail.readOnly && summary?.readOnly !== true
    }),
    position
  )
}

function handlePlaylistsChanged(): void {
  syncSidebar()

  const detail = navigation.getDetail()
  if (detail?.kind === 'playlist' && playlistsController.getState().loaded) {
    const exists = playlistsController
      .getState()
      .summaries.some((summary) => summary.id === detail.id)
    if (!exists) {
      toast.show(TOAST_MESSAGES.playlistMissing)
      navigation.popRoute()
      screen.refresh()
      return
    }
  }

  screen.refreshPlaylistView()
}

async function importPlaylist(): Promise<void> {
  const result = await playlistsController.importPlaylist()
  if (!result || !result.ok || result.canceled) return
  const summary = findPlaylistSummary(result.playlistId)
  playlistImportResult.open(result, summary?.name ?? 'playlist', (id) => void openPlaylist(id))
}

function saveQueueAsPlaylist(): void {
  const snapshot = queue.getSnapshot()
  const ids = queueTrackIds(snapshot)
  if (ids.length === 0) return
  const label = snapshot.context?.label ?? 'Queue'
  playlistNameDialog.open(label, (name) => {
    void createPlaylistWithTracks(name, ids, false, 'Saved')
  })
}

function saveUiState(): void {
  void window.library
    .saveUiState(toolbar.currentUiState())
    .catch((error) => console.error('[renderer] Could not save view settings', error))
}

function syncSidebar(): void {
  if (!sidebar || !library) return

  const index = library.getLibraryIndex()
  const coverByTrack = new Map<string, string>()
  let trackCount = 0
  for (const album of library.getAlbums()) {
    for (const track of album.tracks) {
      trackCount += 1
      coverByTrack.set(track.id, smallCoverUrl(album.coverUrl))
    }
  }

  sidebar.update(
    buildNavModel({
      route: { view: navigation.getActiveView(), detail: navigation.getDetail() },
      badges: {
        albums: index.items.albums.length,
        artists: index.items.artists.length,
        tracks: trackCount,
        favorites: favoritesController.getState().ids.size
      },
      collapsed: isCompactSidebar(sidebarWidth),
      isMac,
      sections: [
        ...NAV_SECTIONS,
        buildPlaylistsNavSection(playlistsController.getState().summaries, (summary) =>
          summary.coverTrackId ? (coverByTrack.get(summary.coverTrackId) ?? null) : null
        )
      ]
    })
  )
}

openers = createContextMenuOpeners({
  menu: contextMenu,
  getCurrentTrack: () => transport.getCurrentTrack(),
  findAlbumForTrack: (track) => library.findAlbumForTrack(track),
  isFavorite: (trackId) => favoritesController.isFavorite(trackId)
})

shellFeatures = createShellFeatures({
  elements,
  queue,
  engine,
  transport,
  nowPlaying,
  contextMenu,
  appMenu,
  toolbar,
  navigation: {
    back: () => navigation.goBack(),
    forward: () => navigation.goForward(),
    switchView: (view) => navigation.switchView(view)
  },
  navigationItems: navItems,
  queuePanel: queuePanelController,
  overlay: shortcutOverlay,
  shortcutDefinitions,
  playlistPicker,
  playlistNameDialog,
  playlistImportResult,
  disclaimer,
  confirmDialog,
  trackInfoDialog: {
    isOpen: () => trackInfoDialog.isOpen(),
    close: () => trackInfoDialog.close()
  },
  appPageDialog: {
    isOpen: () => appPageDialog.isOpen(),
    close: () => appPageDialog.close()
  },
  openFolder: () => {
    closeFloatingMenus()
    void library.openFolder()
  },
  rescan: () => {
    closeFloatingMenus()
    void library.rescanLibrary()
  },
  openSettings: () => {
    closeFloatingMenus()
    appPageDialog.open('settings')
  },
  toggleCurrentFavorite: () => {
    const track = transport.getCurrentTrack()
    if (track) void favoritesController.toggle(track.id)
  },
  addToPlaylist: () => {
    const track = transport.getCurrentTrack()
    if (track) playlistPicker.open([track.id])
  },
  getAlbumForTrack: (track) => library.findAlbumForTrack(track),
  subscribeMediaKey: (listener) => window.library.onMediaKey(listener),
  isMac
})

engine.setVolume(Number(elements.volumeSlider.value))

const disposers = [
  transport.start(),
  library.start(),
  nowPlaying.start(),
  queuePanelController.start(),
  queue.subscribe(() => playerBar.updateControls()),
  shellFeatures.shortcutController.start(),
  statusController.start(),
  favoritesController.start(),
  historyController.start(),
  playlistsController.start()
]

toolbar.syncViewControls()
syncSidebar()

window.addEventListener('mouseup', (event) => {
  const command = mouseButtonToCommand(event.button)
  if (!command) return
  event.preventDefault()
  if (command === 'back') navigation.goBack()
  else navigation.goForward()
})

async function initializeApp(): Promise<void> {
  await library.initialize()
  await statusController.reload()
  await favoritesController.reload()
  await historyController.reload()
  await playlistsController.reload()
  try {
    const restored = await window.library.getSession()
    if (restored) transport.restoreSession(restored.queue, restored.position)
  } catch (error) {
    console.error('[renderer] Could not restore the last session', error)
  }

  // Writes start only after restore, so applying the session never overwrites it.
  shellFeatures?.sessionController.start()
  shellFeatures?.mediaSession.start()
}

void initializeApp()

window.addEventListener('beforeunload', () => {
  shellFeatures?.sessionController.flush()
  shellFeatures?.sessionController.dispose()
  shellFeatures?.mediaSession.dispose()
  for (const dispose of disposers) dispose()
  toolbar.dispose()
  sidebar.destroy()
  sidebarResizer.destroy()
  nowPlaying.destroy()
  lyricView.destroy()
  tracksList.destroy()
  favoritesList.destroy()
  favoritesView.destroy()
  recentList.destroy()
  recentView.destroy()
  playlistList.destroy()
  playlistView.destroy()
  playlistPicker.destroy()
  playlistNameDialog.destroy()
  playlistImportResult.destroy()
  queuePanel.destroy()
  contextMenu.destroy()
  appMenu.destroy()
  appPageDialog.destroy()
  shortcutOverlay.destroy()
  disclaimer.destroy()
  confirmDialog.destroy()
  toast.destroy()
})
