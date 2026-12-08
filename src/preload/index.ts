import { contextBridge, ipcRenderer } from 'electron'
import type { IpcRendererEvent } from 'electron'
import type { AppInfo } from '../shared/appInfo'
import type { LyricPreference, LyricSources } from '../shared/lyrics/sources'
import type { TrackInfo } from '../shared/metadata'
import type {
  PlaylistAddTracksInput,
  PlaylistCoverResult,
  PlaylistCreateInput,
  PlaylistDetailView,
  PlaylistExportResult,
  PlaylistImportResult,
  PlaylistMoveItemInput,
  PlaylistReorderInput,
  PlaylistRemoveItemsInput,
  PlaylistSummary,
  PlaylistsMutationResult,
  PlaylistCreateResult
} from '../shared/playlists'
import type {
  FavoritesSetResult,
  FavoritesState,
  HistorySetResult,
  HistoryState,
  LibraryApi,
  LibrarySnapshot,
  LyrixDataStatus,
  MediaKeyAction,
  PlaybackSettingsInput,
  ScanProgress,
  SessionPositionState,
  SessionQueueState,
  Settings,
  SettingsPatch,
  SettingsUpdateResult,
  TranslationSettingsInput,
  UiState
} from '../shared/types'

function subscribe<T>(channel: string, listener: (payload: T) => void): () => void {
  const wrapped = (_event: IpcRendererEvent, payload: T): void => listener(payload)
  ipcRenderer.on(channel, wrapped)
  return () => {
    ipcRenderer.removeListener(channel, wrapped)
  }
}

const library: LibraryApi = {
  getState: (): Promise<LibrarySnapshot> => ipcRenderer.invoke('library:get-state'),
  openFolder: (): Promise<LibrarySnapshot | null> => ipcRenderer.invoke('library:open-folder'),
  rescan: (): Promise<LibrarySnapshot | null> => ipcRenderer.invoke('library:rescan'),
  revealTrack: (trackId: string): Promise<boolean> =>
    ipcRenderer.invoke('library:reveal-track', trackId),
  getAppInfo: (): Promise<AppInfo> => ipcRenderer.invoke('app:get-info'),
  getTrackInfo: (trackId: string): Promise<TrackInfo | null> =>
    ipcRenderer.invoke('library:get-track-info', trackId),
  getSettings: (): Promise<Settings> => ipcRenderer.invoke('settings:get'),
  updateSettings: (patch: SettingsPatch): Promise<SettingsUpdateResult> =>
    ipcRenderer.invoke('settings:update', patch),
  getSession: () => ipcRenderer.invoke('session:get'),
  saveSessionQueue: (state: SessionQueueState): Promise<void> =>
    ipcRenderer.invoke('session:save-queue', state),
  saveSessionPosition: (state: SessionPositionState): Promise<void> =>
    ipcRenderer.invoke('session:save-position', state),
  getLyrixDataStatus: (): Promise<LyrixDataStatus> => ipcRenderer.invoke('lyrixdata:get-status'),
  retryLyrixData: (): Promise<LyrixDataStatus> => ipcRenderer.invoke('lyrixdata:retry'),
  getFavorites: (): Promise<FavoritesState> => ipcRenderer.invoke('favorites:get'),
  setFavorite: (trackIds: string[], favorite: boolean): Promise<FavoritesSetResult> =>
    ipcRenderer.invoke('favorites:set', { trackIds, favorite }),
  removeMissingFavorites: (): Promise<FavoritesSetResult> =>
    ipcRenderer.invoke('favorites:remove-missing'),
  getPlaylists: (): Promise<PlaylistSummary[]> => ipcRenderer.invoke('playlists:list'),
  getPlaylist: (id: string): Promise<PlaylistDetailView | null> =>
    ipcRenderer.invoke('playlists:get', id),
  createPlaylist: (input: PlaylistCreateInput): Promise<PlaylistCreateResult> =>
    ipcRenderer.invoke('playlists:create', input),
  renamePlaylist: (id: string, name: string): Promise<PlaylistsMutationResult> =>
    ipcRenderer.invoke('playlists:rename', { id, name }),
  deletePlaylist: (id: string): Promise<PlaylistsMutationResult> =>
    ipcRenderer.invoke('playlists:delete', id),
  addPlaylistTracks: (input: PlaylistAddTracksInput): Promise<PlaylistsMutationResult> =>
    ipcRenderer.invoke('playlists:add-tracks', input),
  removePlaylistItems: (input: PlaylistRemoveItemsInput): Promise<PlaylistsMutationResult> =>
    ipcRenderer.invoke('playlists:remove-items', input),
  movePlaylistItem: (input: PlaylistMoveItemInput): Promise<PlaylistsMutationResult> =>
    ipcRenderer.invoke('playlists:move-item', input),
  reorderPlaylist: (input: PlaylistReorderInput): Promise<PlaylistsMutationResult> =>
    ipcRenderer.invoke('playlists:reorder', input),
  removePlaylistMissing: (id: string): Promise<PlaylistsMutationResult> =>
    ipcRenderer.invoke('playlists:remove-missing', id),
  setPlaylistCover: (id: string): Promise<PlaylistCoverResult> =>
    ipcRenderer.invoke('playlists:set-cover', id),
  removePlaylistCover: (id: string): Promise<PlaylistsMutationResult> =>
    ipcRenderer.invoke('playlists:remove-cover', id),
  exportPlaylist: (id: string): Promise<PlaylistExportResult> =>
    ipcRenderer.invoke('playlists:export', id),
  importPlaylist: (): Promise<PlaylistImportResult> => ipcRenderer.invoke('playlists:import'),
  getHistory: (options?: { limit?: number }): Promise<HistoryState> =>
    ipcRenderer.invoke('history:get', options),
  recordPlay: (trackId: string): Promise<{ ok: boolean }> =>
    ipcRenderer.invoke('history:record', trackId),
  setHistoryRecording: (enabled: boolean): Promise<HistorySetResult> =>
    ipcRenderer.invoke('history:set-recording', enabled),
  clearHistory: (): Promise<HistorySetResult> => ipcRenderer.invoke('history:clear'),
  saveVolume: (volume: number): Promise<void> => ipcRenderer.invoke('settings:set-volume', volume),
  saveSidebarCollapsed: (collapsed: boolean): Promise<void> =>
    ipcRenderer.invoke('settings:set-sidebar-collapsed', collapsed),
  saveSidebarWidth: (width: number): Promise<void> =>
    ipcRenderer.invoke('settings:set-sidebar-width', width),
  saveUiState: (state: UiState): Promise<void> => ipcRenderer.invoke('settings:set-ui', state),
  savePlaybackSettings: (settings: PlaybackSettingsInput): Promise<void> =>
    ipcRenderer.invoke('settings:set-playback', settings),
  getLyricSources: (trackId: string): Promise<LyricSources | null> =>
    ipcRenderer.invoke('lyrics:get-sources', trackId),
  saveLyricChoice: (trackId: string, sourceId: string | null): Promise<void> =>
    ipcRenderer.invoke('lyrics:set-choice', trackId, sourceId),
  saveLyricPreference: (preference: LyricPreference): Promise<void> =>
    ipcRenderer.invoke('settings:set-lyric-preference', preference),
  saveTranslationChoice: (trackId: string, sourceId: string | null): Promise<void> =>
    ipcRenderer.invoke('lyrics:set-translation-choice', trackId, sourceId),
  saveTranslationSettings: (input: TranslationSettingsInput): Promise<void> =>
    ipcRenderer.invoke('settings:set-translation', input),
  onScanProgress: (listener) => subscribe<ScanProgress>('library:scan-progress', listener),
  onLibraryUpdated: (listener) => subscribe<LibrarySnapshot>('library:updated', listener),
  onMediaKey: (listener) => subscribe<MediaKeyAction>('media:key', listener),
  onLyrixDataStatus: (listener) => subscribe<LyrixDataStatus>('lyrixdata:status-changed', listener),
  onFavoritesChanged: (listener) => subscribe<FavoritesState>('favorites:changed', listener),
  onPlaylistsChanged: (listener) => subscribe<PlaylistSummary[]>('playlists:changed', listener),
  onHistoryChanged: (listener) => subscribe<HistoryState>('history:changed', listener)
}

contextBridge.exposeInMainWorld('library', library)
