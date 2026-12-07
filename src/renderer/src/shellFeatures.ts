import type { Album, MediaKeyAction, Track } from '../../shared/types'
import type { LibraryView } from '../library/query'
import type { PlaybackEngine } from '../player/engine'
import type { PlaybackQueue } from '../player/queue'
import { MediaSessionController } from '../media/mediaSession'
import { buildNavShortcutCommands } from '../navigation/navRegistry'
import type { NavItemDefinition } from '../navigation/navRegistry'
import { SessionController } from '../session/sessionController'
import { createShortcutCommands } from '../shortcuts/shortcutCommands'
import type { ShortcutDefinition } from '../shortcuts/shortcutRegistry'
import { EscapeLayerStack, ESCAPE_LAYER_PRIORITIES } from '../shortcuts/layerStack'
import { ShortcutController } from '../shortcuts/shortcutController'
import type { ShortcutContext } from '../shortcuts/shortcutRegistry'
import type { ShortcutOverlay } from '../ui/shortcutOverlay'
import type { AppElements } from './dom'

export interface ShellTransport {
  playPause(): void
  play(): void
  pause(): void
  nextTrack(): void
  previousTrack(): void
  seekBy(delta: number): void
  seekTo(seconds: number): void
  adjustVolume(delta: number): void
  toggleShuffle(): void
  cycleRepeat(): void
}

export interface ShellNowPlaying {
  isOpen(): boolean
  isSourceMenuOpen(): boolean
  isTranslationAvailable(): boolean
  closeSourceMenuAndFocus(): void
  closeNowPlaying(): void
  toggle(): void
  toggleTranslation(): void
}

export interface ShellQueuePanel {
  isOpen(): boolean
  close(): void
  toggle(): void
}

export interface ShellContextMenu {
  isOpen(): boolean
  close(restoreFocus?: boolean): void
}

export interface ShellToolbar {
  focusSearch(): void
  clearSearch(): void
  isSortMenuOpen(): boolean
  closeSortMenu(restoreFocus?: boolean): void
}

export interface ShellNavigation {
  back(): void
  forward(): void
  switchView(view: LibraryView): void
}

export interface ShellFeatureDeps {
  elements: AppElements
  queue: PlaybackQueue
  engine: PlaybackEngine
  transport: ShellTransport
  nowPlaying: ShellNowPlaying
  contextMenu: ShellContextMenu
  appMenu: ShellContextMenu
  toolbar: ShellToolbar
  navigation: ShellNavigation
  navigationItems: readonly NavItemDefinition[]
  queuePanel: ShellQueuePanel
  overlay: ShortcutOverlay
  shortcutDefinitions: readonly ShortcutDefinition[]
  playlistPicker: { isOpen(): boolean; close(): void }
  playlistNameDialog: { isOpen(): boolean; close(): void }
  playlistImportResult: { isOpen(): boolean; close(): void }
  disclaimer: { isOpen(): boolean; close(): void }
  confirmDialog: { isOpen(): boolean; close(): void }
  trackInfoDialog: { isOpen(): boolean; close(): void }
  appPageDialog: { isOpen(): boolean; close(): void }
  openFolder(): void
  rescan(): void
  openSettings(): void
  toggleCurrentFavorite(): void
  addToPlaylist(): void
  getAlbumForTrack(track: Track): Album | null
  subscribeMediaKey(listener: (action: MediaKeyAction) => void): () => void
  isMac: boolean
}

export interface ShellFeatures {
  layers: EscapeLayerStack
  shortcutController: ShortcutController
  sessionController: SessionController
  mediaSession: MediaSessionController
}

/**
 * Wires the shell-level features that depend on the controllers: shortcut commands, the Escape
 * layer stack, the resume-session tracker, and the Media Session integration.
 */
export function createShellFeatures(deps: ShellFeatureDeps): ShellFeatures {
  const layers = new EscapeLayerStack()

  const context = (): ShortcutContext => ({
    isNowPlayingOpen: deps.nowPlaying.isOpen(),
    translationAvailable: deps.nowPlaying.isTranslationAvailable(),
    contextMenuOpen: deps.contextMenu.isOpen(),
    sourceMenuOpen: deps.nowPlaying.isSourceMenuOpen(),
    appMenuOpen: deps.appMenu.isOpen(),
    sortMenuOpen: deps.toolbar.isSortMenuOpen(),
    shortcutsOverlayOpen: deps.overlay.isOpen()
  })

  const commands = {
    ...createShortcutCommands({
      playPause: () => deps.transport.playPause(),
      nextTrack: () => deps.transport.nextTrack(),
      previousTrack: () => deps.transport.previousTrack(),
      navigateBack: () => deps.navigation.back(),
      navigateForward: () => deps.navigation.forward(),
      seekBy: (delta) => deps.transport.seekBy(delta),
      adjustVolume: (delta) => deps.transport.adjustVolume(delta),
      toggleShuffle: () => deps.transport.toggleShuffle(),
      cycleRepeat: () => deps.transport.cycleRepeat(),
      openFolder: () => deps.openFolder(),
      rescan: () => deps.rescan(),
      openSettings: () => deps.openSettings(),
      toggleQueuePanel: () => deps.queuePanel.toggle(),
      focusSearch: () => deps.toolbar.focusSearch(),
      toggleNowPlaying: () => deps.nowPlaying.toggle(),
      translationAvailable: () => deps.nowPlaying.isTranslationAvailable(),
      toggleTranslation: () => deps.nowPlaying.toggleTranslation(),
      toggleCurrentFavorite: () => deps.toggleCurrentFavorite(),
      addToPlaylist: () => deps.addToPlaylist(),
      openShortcuts: () => deps.overlay.open()
    }),
    ...buildNavShortcutCommands(deps.navigationItems, (item) => {
      if (item.viewId) deps.navigation.switchView(item.viewId)
    })
  }

  const shortcutController = new ShortcutController({
    definitions: deps.shortcutDefinitions,
    commands,
    layers,
    context,
    isMac: deps.isMac
  })

  layers.register({
    id: 'contextMenu',
    priority: ESCAPE_LAYER_PRIORITIES.contextMenu,
    isOpen: () => deps.contextMenu.isOpen(),
    close: () => deps.contextMenu.close(true)
  })
  layers.register({
    id: 'appMenu',
    priority: ESCAPE_LAYER_PRIORITIES.appMenu,
    isOpen: () => deps.appMenu.isOpen(),
    close: () => deps.appMenu.close(true)
  })
  layers.register({
    id: 'sortMenu',
    priority: ESCAPE_LAYER_PRIORITIES.sortMenu,
    isOpen: () => deps.toolbar.isSortMenuOpen(),
    close: () => deps.toolbar.closeSortMenu(true)
  })
  layers.register({
    id: 'dataDisclaimer',
    priority: ESCAPE_LAYER_PRIORITIES.dataDisclaimer,
    isOpen: () => deps.disclaimer.isOpen(),
    close: () => deps.disclaimer.close()
  })
  layers.register({
    id: 'trackInfoDialog',
    priority: ESCAPE_LAYER_PRIORITIES.trackInfoDialog,
    isOpen: () => deps.trackInfoDialog.isOpen(),
    close: () => deps.trackInfoDialog.close()
  })
  layers.register({
    id: 'confirmDialog',
    priority: ESCAPE_LAYER_PRIORITIES.confirmDialog,
    isOpen: () => deps.confirmDialog.isOpen(),
    close: () => deps.confirmDialog.close()
  })
  layers.register({
    id: 'playlistNameDialog',
    priority: ESCAPE_LAYER_PRIORITIES.playlistNameDialog,
    isOpen: () => deps.playlistNameDialog.isOpen(),
    close: () => deps.playlistNameDialog.close()
  })
  layers.register({
    id: 'playlistImportResult',
    priority: ESCAPE_LAYER_PRIORITIES.playlistImportResult,
    isOpen: () => deps.playlistImportResult.isOpen(),
    close: () => deps.playlistImportResult.close()
  })
  layers.register({
    id: 'playlistPicker',
    priority: ESCAPE_LAYER_PRIORITIES.playlistPicker,
    isOpen: () => deps.playlistPicker.isOpen(),
    close: () => deps.playlistPicker.close()
  })
  layers.register({
    id: 'shortcutsOverlay',
    priority: ESCAPE_LAYER_PRIORITIES.shortcutsOverlay,
    isOpen: () => deps.overlay.isOpen(),
    close: () => deps.overlay.close()
  })
  layers.register({
    id: 'lyricSourceMenu',
    priority: ESCAPE_LAYER_PRIORITIES.lyricSourceMenu,
    isOpen: () => deps.nowPlaying.isSourceMenuOpen(),
    close: () => deps.nowPlaying.closeSourceMenuAndFocus()
  })
  layers.register({
    id: 'queuePanel',
    priority: ESCAPE_LAYER_PRIORITIES.queuePanel,
    isOpen: () => deps.queuePanel.isOpen(),
    close: () => deps.queuePanel.close()
  })
  layers.register({
    id: 'nowPlaying',
    priority: ESCAPE_LAYER_PRIORITIES.nowPlaying,
    isOpen: () => deps.nowPlaying.isOpen(),
    close: () => deps.nowPlaying.closeNowPlaying()
  })
  layers.register({
    id: 'appPageDialog',
    priority: ESCAPE_LAYER_PRIORITIES.appPageDialog,
    isOpen: () => deps.appPageDialog.isOpen(),
    close: () => deps.appPageDialog.close()
  })
  layers.register({
    id: 'searchClear',
    priority: ESCAPE_LAYER_PRIORITIES.searchClear,
    isOpen: () =>
      document.activeElement === deps.elements.searchInput ||
      deps.elements.searchInput.value !== '',
    close: () => deps.toolbar.clearSearch()
  })

  const sessionController = new SessionController({
    queue: deps.queue,
    engine: deps.engine,
    saveQueue: (state) => {
      void window.library
        .saveSessionQueue(state)
        .catch((error) => console.error('[renderer] Could not save the queue session', error))
    },
    savePosition: (state) => {
      void window.library
        .saveSessionPosition(state)
        .catch((error) => console.error('[renderer] Could not save the playback position', error))
    }
  })

  const mediaSession = new MediaSessionController({
    engine: deps.engine,
    queue: deps.queue,
    getAlbumForTrack: (track) => deps.getAlbumForTrack(track),
    play: () => deps.transport.play(),
    pause: () => deps.transport.pause(),
    playPause: () => deps.transport.playPause(),
    previous: () => deps.transport.previousTrack(),
    next: () => deps.transport.nextTrack(),
    seekBy: (delta) => deps.transport.seekBy(delta),
    seekTo: (seconds) => deps.transport.seekTo(seconds),
    subscribeMediaKey: (listener) => deps.subscribeMediaKey(listener)
  })

  return { layers, shortcutController, sessionController, mediaSession }
}
