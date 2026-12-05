import { BrowserWindow, dialog } from 'electron'
import type { PlaylistCoverResult } from '../../shared/playlists'
import { newCoverVersion, preparePlaylistCover } from './playlistCover'
import type { PlaylistsStore } from './playlistsStore'

function parentWindow(): BrowserWindow | undefined {
  return BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
}

/**
 * Opens the native picker in main, compresses the chosen JPEG/PNG, and hands the bytes to the
 * store. The renderer supplies only the playlist id; no path ever crosses IPC.
 */
export async function choosePlaylistCover(
  playlists: PlaylistsStore,
  id: string
): Promise<PlaylistCoverResult> {
  const detail = await playlists.get(id)
  if (!detail) return { ok: false, reason: 'not-found' }
  if (detail.readOnly) return { ok: false, reason: 'newer-version' }

  const blocked = playlists.getWriteBlock()
  if (blocked) return { ok: false, reason: blocked }

  const window = parentWindow()
  const options: Electron.OpenDialogOptions = {
    title: 'Choose playlist cover',
    properties: ['openFile'],
    filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png'] }]
  }
  const choice = window
    ? await dialog.showOpenDialog(window, options)
    : await dialog.showOpenDialog(options)
  if (choice.canceled || choice.filePaths.length === 0) return { ok: true, canceled: true }

  const jpeg = await preparePlaylistCover(choice.filePaths[0])
  if (!jpeg) return { ok: false, reason: 'invalid' }

  return playlists.setCover(id, jpeg, newCoverVersion())
}
