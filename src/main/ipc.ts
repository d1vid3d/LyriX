import { ipcMain } from 'electron'
import { createAppInfo } from './appInfo'
import { getSnapshot, resolveTrackFile } from './library'
import { parseFavoriteSetInput } from './lyrixdata/favoritesIpc'
import type { FavoritesStore } from './lyrixdata/favoritesStore'
import type { HistoryStore } from './lyrixdata/historyStore'
import {
  parseHistoryGetInput,
  parseHistoryRecordInput,
  parseHistoryRecordingInput
} from './lyrixdata/historyIpc'
import type { LyrixDataStore } from './lyrixdata/lyrixDataStore'
import {
  parsePlaylistAddTracks,
  parsePlaylistCreate,
  parsePlaylistId,
  parsePlaylistMoveItem,
  parsePlaylistRemoveItems,
  parsePlaylistRename,
  parsePlaylistReorder
} from './lyrixdata/playlistsIpc'
import type { PlaylistsStore } from './lyrixdata/playlistsStore'
import { choosePlaylistCover } from './lyrixdata/playlistsCoverFlow'
import { exportPlaylistToM3u8, importPlaylistFromM3u8 } from './lyrixdata/playlistsTransfer'
import { isValidLyricSourceId, isValidTrackId } from './lyrics/choices'
import type { LyricChoiceStore } from './lyrics/choices'
import { getLyricSources } from './lyrics/sources'
import { revealTrackFile } from './reveal'
import { readTrackInfo } from './trackInfo'
import type { ScanCoordinator } from './scanCoordinator'
import type { SessionStore } from './sessionStore'
import { shouldRefreshOnStartup } from './startupPolicy'
import type { TranslationSettingsInput } from '../shared/types'
import type { Settings } from '../shared/types'
import { SIDEBAR_MIN_WIDTH } from '../shared/types'
import { parseSettingsPatch, SETTINGS_FIELDS } from '../shared/settingsSchema'
import {
  clampVolume,
  normalizeRepeat,
  normalizeShuffle,
  normalizeSidebarCollapsed,
  normalizeSidebarWidth,
  normalizeTranslationLanguage,
  normalizeUiState,
  saveSettings
} from './settings'
import type { AppStore } from './store'

/** Registers every IPC channel; input validation stays on this side of the bridge. */
export function registerIpc(
  store: AppStore,
  scan: ScanCoordinator,
  choices: LyricChoiceStore,
  session: SessionStore,
  lyrixData: LyrixDataStore,
  favorites: FavoritesStore,
  history: HistoryStore,
  playlists: PlaylistsStore
): void {
  let startupRefreshStarted = false

  // Settings writes merge a fresh snapshot, so serialize them: two quick toggles must not overwrite
  // each other with stale copies of the whole settings object.
  let settingsWriteQueue: Promise<unknown> = Promise.resolve()

  function enqueueSettingsWrite<T>(task: () => Promise<T>): Promise<T> {
    const run = settingsWriteQueue.then(task, task)
    settingsWriteQueue = run.then(
      () => undefined,
      () => undefined
    )
    return run
  }

  async function writeSettings(next: Settings): Promise<void> {
    await saveSettings(store.settingsFile, next)
    store.settings = next
  }

  ipcMain.handle('library:get-state', () => {
    // The renderer subscribes to events before calling this, so starting the refresh
    // here guarantees the progress/update messages have a listener.
    if (!startupRefreshStarted && store.settings.lastFolder) {
      startupRefreshStarted = true
      if (
        shouldRefreshOnStartup(
          store.settings.rescanOnStartup,
          store.cache,
          store.settings.lastFolder
        )
      ) {
        setTimeout(() => {
          void scan.refreshInBackground()
        }, 0)
      }
    }
    return getSnapshot()
  })

  ipcMain.handle('library:open-folder', () => scan.chooseFolder())
  ipcMain.handle('library:rescan', () => scan.rescan())

  ipcMain.handle('library:reveal-track', async (_event, trackId: unknown) => {
    // The renderer sends an id only; reveal.ts resolves and validates the path.
    return revealTrackFile(trackId)
  })

  ipcMain.handle('library:get-track-info', async (_event, trackId: unknown) => {
    if (!isValidTrackId(trackId)) return null

    try {
      // The renderer only ever sends an id; the path comes from the scanned library.
      const filePath = resolveTrackFile(trackId)
      if (!filePath) return null
      return await readTrackInfo(trackId, filePath)
    } catch (error) {
      console.warn(`[metadata] Could not load track info for ${trackId}`, error)
      return null
    }
  })

  ipcMain.handle('session:get', () => session.getSession())

  ipcMain.handle('session:save-queue', (_event, value: unknown) => {
    // sessionStore validates ids, caps, origins, and the context; no paths are accepted.
    session.updateQueue(value)
  })

  ipcMain.handle('session:save-position', (_event, value: unknown) => {
    session.updatePosition(value)
  })

  ipcMain.handle('lyrixdata:get-status', () => lyrixData.getStatus())

  ipcMain.handle('app:get-info', () => createAppInfo(lyrixData))

  ipcMain.handle('lyrixdata:retry', async () => {
    try {
      return await lyrixData.retry()
    } catch (error) {
      console.error('[lyrixdata] Retry failed', error)
      return lyrixData.getStatus()
    }
  })

  ipcMain.handle('favorites:get', () => favorites.getState())

  ipcMain.handle('favorites:set', async (_event, value: unknown) => {
    const input = parseFavoriteSetInput(value)
    if (!input) return { ok: false, reason: 'invalid' }

    try {
      return input.favorite
        ? await favorites.add(input.trackIds)
        : await favorites.remove(input.trackIds)
    } catch (error) {
      console.error('[favorites] Could not update favorites', error)
      return { ok: false, reason: 'unavailable' }
    }
  })

  ipcMain.handle('favorites:remove-missing', async () => {
    try {
      return await favorites.removeAllMissing()
    } catch (error) {
      console.error('[favorites] Could not remove missing favorites', error)
      return { ok: false, reason: 'unavailable' }
    }
  })

  ipcMain.handle('playlists:list', async () => {
    try {
      return await playlists.list()
    } catch (error) {
      console.error('[playlists] Could not list playlists', error)
      return []
    }
  })

  ipcMain.handle('playlists:get', async (_event, value: unknown) => {
    const id = parsePlaylistId(value)
    if (!id) return null
    try {
      return await playlists.get(id)
    } catch (error) {
      console.error('[playlists] Could not read a playlist', error)
      return null
    }
  })

  ipcMain.handle('playlists:create', async (_event, value: unknown) => {
    const input = parsePlaylistCreate(value)
    if (!input) return { ok: false, reason: 'invalid' }
    try {
      return await playlists.create(input.name, input.trackIds)
    } catch (error) {
      console.error('[playlists] Could not create a playlist', error)
      return { ok: false, reason: 'unavailable' }
    }
  })

  ipcMain.handle('playlists:rename', async (_event, value: unknown) => {
    const input = parsePlaylistRename(value)
    if (!input) return { ok: false, reason: 'invalid' }
    try {
      return await playlists.rename(input.id, input.name)
    } catch (error) {
      console.error('[playlists] Could not rename a playlist', error)
      return { ok: false, reason: 'unavailable' }
    }
  })

  ipcMain.handle('playlists:delete', async (_event, value: unknown) => {
    const id = parsePlaylistId(value)
    if (!id) return { ok: false, reason: 'invalid' }
    try {
      return await playlists.delete(id)
    } catch (error) {
      console.error('[playlists] Could not delete a playlist', error)
      return { ok: false, reason: 'unavailable' }
    }
  })

  ipcMain.handle('playlists:add-tracks', async (_event, value: unknown) => {
    const input = parsePlaylistAddTracks(value)
    if (!input) return { ok: false, reason: 'invalid' }
    try {
      return await playlists.addTracks(input.id, input.trackIds, input.index)
    } catch (error) {
      console.error('[playlists] Could not add tracks to a playlist', error)
      return { ok: false, reason: 'unavailable' }
    }
  })

  ipcMain.handle('playlists:remove-items', async (_event, value: unknown) => {
    const input = parsePlaylistRemoveItems(value)
    if (!input) return { ok: false, reason: 'invalid' }
    try {
      return await playlists.removeItems(input.id, input.itemIds)
    } catch (error) {
      console.error('[playlists] Could not remove playlist items', error)
      return { ok: false, reason: 'unavailable' }
    }
  })

  ipcMain.handle('playlists:move-item', async (_event, value: unknown) => {
    const input = parsePlaylistMoveItem(value)
    if (!input) return { ok: false, reason: 'invalid' }
    try {
      return await playlists.moveItem(input.id, input.itemId, input.toIndex)
    } catch (error) {
      console.error('[playlists] Could not reorder a playlist item', error)
      return { ok: false, reason: 'unavailable' }
    }
  })

  ipcMain.handle('playlists:reorder', async (_event, value: unknown) => {
    const input = parsePlaylistReorder(value)
    if (!input) return { ok: false, reason: 'invalid' }
    try {
      return await playlists.move(input.id, input.toIndex)
    } catch (error) {
      console.error('[playlists] Could not reorder the sidebar playlists', error)
      return { ok: false, reason: 'unavailable' }
    }
  })

  ipcMain.handle('playlists:remove-missing', async (_event, value: unknown) => {
    const id = parsePlaylistId(value)
    if (!id) return { ok: false, reason: 'invalid' }
    try {
      return await playlists.removeMissing(id)
    } catch (error) {
      console.error('[playlists] Could not remove missing playlist items', error)
      return { ok: false, reason: 'unavailable' }
    }
  })

  ipcMain.handle('playlists:set-cover', async (_event, value: unknown) => {
    const id = parsePlaylistId(value)
    if (!id) return { ok: false, reason: 'invalid' }
    try {
      return await choosePlaylistCover(playlists, id)
    } catch (error) {
      console.error('[playlists] Could not change the playlist cover', error)
      return { ok: false, reason: 'unavailable' }
    }
  })

  ipcMain.handle('playlists:remove-cover', async (_event, value: unknown) => {
    const id = parsePlaylistId(value)
    if (!id) return { ok: false, reason: 'invalid' }
    try {
      return await playlists.removeCover(id)
    } catch (error) {
      console.error('[playlists] Could not remove the playlist cover', error)
      return { ok: false, reason: 'unavailable' }
    }
  })

  ipcMain.handle('playlists:export', async (_event, value: unknown) => {
    const id = parsePlaylistId(value)
    if (!id) return { ok: false, reason: 'invalid' }
    try {
      return await exportPlaylistToM3u8(playlists, id)
    } catch (error) {
      console.error('[playlists] Could not export a playlist', error)
      return { ok: false, reason: 'unavailable' }
    }
  })

  ipcMain.handle('playlists:import', async () => {
    try {
      return await importPlaylistFromM3u8(playlists)
    } catch (error) {
      console.error('[playlists] Could not import a playlist', error)
      return { ok: false, reason: 'unavailable' }
    }
  })

  ipcMain.handle('history:get', async (_event, value: unknown) => {
    try {
      return await history.read(parseHistoryGetInput(value).limit)
    } catch (error) {
      console.error('[history] Could not read play history', error)
      return history.getState()
    }
  })

  ipcMain.handle('history:record', async (_event, value: unknown) => {
    const trackId = parseHistoryRecordInput(value)
    if (!trackId) return { ok: false }

    try {
      return await history.record(trackId)
    } catch (error) {
      console.error('[history] Could not record a play', error)
      return { ok: false }
    }
  })

  ipcMain.handle('history:set-recording', async (_event, value: unknown) => {
    const enabled = parseHistoryRecordingInput(value)
    if (enabled === null) return { ok: false, reason: 'invalid' }

    try {
      return await history.setRecording(enabled)
    } catch (error) {
      console.error('[history] Could not change history recording', error)
      return { ok: false, reason: 'unavailable' }
    }
  })

  ipcMain.handle('history:clear', async () => {
    try {
      return await history.clear()
    } catch (error) {
      console.error('[history] Could not clear play history', error)
      return { ok: false, reason: 'unavailable' }
    }
  })

  ipcMain.handle('lyrics:get-sources', async (_event, trackId: unknown) => {
    if (!isValidTrackId(trackId)) return null

    try {
      // The renderer only ever sends an id; the path comes from the scanned library.
      const filePath = resolveTrackFile(trackId)
      if (!filePath) return null
      return await getLyricSources(
        { id: trackId, filePath },
        {
          savedChoice: choices.get(trackId),
          savedTranslationChoice: choices.getTranslation(trackId),
          preference: store.settings.lyricPreference
        }
      )
    } catch (error) {
      console.warn(`[lyrics] Could not load lyric sources for ${trackId}`, error)
      return null
    }
  })

  ipcMain.handle('lyrics:set-choice', async (_event, trackId: unknown, sourceId: unknown) => {
    if (!isValidTrackId(trackId)) return

    try {
      if (sourceId === null) {
        await choices.clear(trackId)
        return
      }
      if (!isValidLyricSourceId(sourceId)) return
      await choices.set(trackId, sourceId)
    } catch (error) {
      console.error(`[lyrics] Could not save the lyric choice for ${trackId}`, error)
    }
  })

  ipcMain.handle(
    'lyrics:set-translation-choice',
    async (_event, trackId: unknown, sourceId: unknown) => {
      if (!isValidTrackId(trackId)) return

      try {
        if (sourceId === null) {
          await choices.clearTranslation(trackId)
          return
        }
        if (!isValidLyricSourceId(sourceId)) return
        await choices.setTranslation(trackId, sourceId)
      } catch (error) {
        console.error(`[lyrics] Could not save the translation choice for ${trackId}`, error)
      }
    }
  )

  ipcMain.handle('settings:get', () => store.settings)

  ipcMain.handle('settings:update', async (_event, value: unknown) => {
    const patch = parseSettingsPatch(value)
    if (!patch) return { ok: false as const, reason: 'invalid' as const }

    return enqueueSettingsWrite(async () => {
      const next = { ...store.settings, ...patch }
      try {
        await writeSettings(next)
        return { ok: true as const, settings: next }
      } catch (error) {
        console.error('[settings] Could not save settings', error)
        return { ok: false as const, reason: 'unavailable' as const }
      }
    })
  })

  ipcMain.handle('settings:set-volume', async (_event, volume: unknown) => {
    await enqueueSettingsWrite(async () => {
      try {
        await writeSettings({
          ...store.settings,
          volume: clampVolume(typeof volume === 'number' ? volume : store.settings.volume)
        })
      } catch (error) {
        console.error('[settings] Could not save volume', error)
      }
    })
  })

  ipcMain.handle('settings:set-sidebar-collapsed', async (_event, collapsed: unknown) => {
    await enqueueSettingsWrite(async () => {
      try {
        await writeSettings({
          ...store.settings,
          sidebarCollapsed: normalizeSidebarCollapsed(collapsed)
        })
      } catch (error) {
        console.error('[settings] Could not save sidebar state', error)
      }
    })
  })

  ipcMain.handle('settings:set-sidebar-width', async (_event, value: unknown) => {
    await enqueueSettingsWrite(async () => {
      const sidebarWidth = normalizeSidebarWidth(value)
      try {
        await writeSettings({
          ...store.settings,
          sidebarWidth,
          sidebarCollapsed: sidebarWidth <= SIDEBAR_MIN_WIDTH
        })
      } catch (error) {
        console.error('[settings] Could not save sidebar width', error)
      }
    })
  })

  ipcMain.handle('settings:set-ui', async (_event, value: unknown) => {
    await enqueueSettingsWrite(async () => {
      try {
        await writeSettings({ ...store.settings, ...normalizeUiState(value) })
      } catch (error) {
        console.error('[settings] Could not save UI state', error)
      }
    })
  })

  ipcMain.handle('settings:set-playback', async (_event, value: unknown) => {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return

    const candidate = value as Record<string, unknown>
    await enqueueSettingsWrite(async () => {
      try {
        await writeSettings({
          ...store.settings,
          shuffle: normalizeShuffle(candidate.shuffle),
          repeat: normalizeRepeat(candidate.repeat)
        })
      } catch (error) {
        console.error('[settings] Could not save playback settings', error)
      }
    })
  })

  ipcMain.handle('settings:set-lyric-preference', async (_event, preference: unknown) => {
    const parsed = SETTINGS_FIELDS.lyricPreference.parse(preference)
    if (parsed === null) return

    await enqueueSettingsWrite(async () => {
      try {
        await writeSettings({ ...store.settings, lyricPreference: parsed })
      } catch (error) {
        console.error('[settings] Could not save lyric preference', error)
      }
    })
  })

  ipcMain.handle('settings:set-translation', async (_event, value: unknown) => {
    const input = parseTranslationSettings(value)
    if (!input) return

    await enqueueSettingsWrite(async () => {
      try {
        await writeSettings({
          ...store.settings,
          translationEnabled: input.enabled,
          translationLanguage: input.language
        })
      } catch (error) {
        console.error('[settings] Could not save translation settings', error)
      }
    })
  })
}

function parseTranslationSettings(value: unknown): TranslationSettingsInput | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null

  const candidate = value as Record<string, unknown>
  if (typeof candidate.enabled !== 'boolean') return null
  if (candidate.language !== null && typeof candidate.language !== 'string') return null

  const language =
    candidate.language === null ? null : normalizeTranslationLanguage(candidate.language)
  if (candidate.language !== null && language === null) return null

  return { enabled: candidate.enabled, language }
}
