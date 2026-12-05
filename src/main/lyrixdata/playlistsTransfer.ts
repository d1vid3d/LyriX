import { BrowserWindow, dialog } from 'electron'
import { promises as fs } from 'node:fs'
import { basename, dirname, extname, join } from 'node:path'
import { normalizePlaylistName } from '../../shared/playlists'
import type { PlaylistExportResult, PlaylistImportResult } from '../../shared/playlists'
import { writeFileAtomic } from '../json-file'
import { MAX_M3U8_BYTES, parseM3u8, writeM3u8 } from './m3u8'
import { resolveM3u8Import } from './m3u8Resolve'
import type { PlaylistsStore } from './playlistsStore'

function parentWindow(): BrowserWindow | undefined {
  return BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
}

/** Filesystem-safe Windows/macOS/Linux default name. */
export function sanitizeM3u8FileName(name: string): string {
  let sanitized = ''
  for (const character of name) {
    const code = character.charCodeAt(0)
    sanitized += code < 32 || code === 127 || /[<>:"/\\|?*]/.test(character) ? '_' : character
  }
  const trimmed = sanitized.replace(/[. ]+$/g, '').trim()
  return trimmed || 'playlist'
}

export async function exportPlaylistToM3u8(
  playlists: PlaylistsStore,
  id: string
): Promise<PlaylistExportResult> {
  const detail = await playlists.get(id)
  const root = playlists.getRoot()
  if (!detail || !root) return { ok: false, reason: 'not-found' }

  const defaultPath = join(root, `${sanitizeM3u8FileName(detail.name)}.m3u8`)
  const window = parentWindow()
  const options: Electron.SaveDialogOptions = {
    title: 'Export playlist',
    defaultPath,
    filters: [{ name: 'M3U8 playlist', extensions: ['m3u8'] }]
  }
  const choice = window
    ? await dialog.showSaveDialog(window, options)
    : await dialog.showSaveDialog(options)
  if (choice.canceled || !choice.filePath) return { ok: true, canceled: true }

  let targetPath = choice.filePath
  if (!targetPath.toLowerCase().endsWith('.m3u8')) targetPath += '.m3u8'

  const tracks = detail.items.map((item) => ({
    filePath: item.trackId ? playlists.getTrackFilePath(item.trackId) : null,
    durationSec: item.durationSec,
    artist: item.artist,
    title: item.title
  }))
  const written = writeM3u8({ name: detail.name, targetPath, tracks })

  try {
    await writeFileAtomic(targetPath, written.text)
  } catch (error) {
    console.error('[playlists] Could not export the playlist', error)
    return { ok: false, reason: 'unavailable' }
  }

  return {
    ok: true,
    exported: written.exported,
    skipped: written.skipped,
    fileName: basename(targetPath)
  }
}

export async function importPlaylistFromM3u8(
  playlists: PlaylistsStore
): Promise<PlaylistImportResult> {
  const root = playlists.getRoot()
  const index = playlists.getRefIndex()
  if (!root || !index) return { ok: false, reason: 'unavailable' }

  const window = parentWindow()
  const options: Electron.OpenDialogOptions = {
    title: 'Import playlist',
    properties: ['openFile'],
    filters: [{ name: 'M3U playlists', extensions: ['m3u', 'm3u8'] }]
  }
  const choice = window
    ? await dialog.showOpenDialog(window, options)
    : await dialog.showOpenDialog(options)
  if (choice.canceled || choice.filePaths.length === 0) return { ok: true, canceled: true }

  const filePath = choice.filePaths[0]
  let text: string
  try {
    const buffer = await fs.readFile(filePath)
    if (buffer.byteLength > MAX_M3U8_BYTES) return { ok: false, reason: 'invalid' }
    text = buffer.toString('utf8')
  } catch (error) {
    console.error('[playlists] Could not read the playlist file', error)
    return { ok: false, reason: 'unavailable' }
  }

  const parsed = parseM3u8(text)
  if (parsed.entries.length === 0) return { ok: false, reason: 'invalid' }

  const resolution = resolveM3u8Import({
    entries: parsed.entries,
    m3uDirectory: dirname(filePath),
    libraryRoot: root,
    index
  })
  const fallbackName = basename(filePath, extname(filePath))
  const name =
    normalizePlaylistName(parsed.playlistName ?? '') ??
    normalizePlaylistName(fallbackName) ??
    'Imported playlist'
  const created = await playlists.create(
    name,
    resolution.matched.map((match) => match.trackId)
  )
  if (!created.ok) return created

  return {
    ok: true,
    playlistId: created.playlistId,
    imported: resolution.matched.length,
    total: parsed.entries.length,
    unmatched: resolution.unmatched
  }
}
