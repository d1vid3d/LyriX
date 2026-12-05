import type { ContextMenuItem } from '../menus/contextMenuModels'
import type { PlaylistSummary } from '../../shared/playlists'

function menuPayload(playlistId: string) {
  return {
    track: null,
    tracks: [],
    album: null,
    artist: null,
    albumId: null,
    artistName: null,
    entryId: null,
    playlistId,
    playlistItemId: null,
    playlistItemIndex: null,
    playlistItemCount: null,
    context: null,
    play: null
  }
}

function item(
  id: string,
  label: string,
  action: ContextMenuItem['action'],
  playlistId: string,
  disabled = false
): ContextMenuItem {
  return { id, label, action, payload: menuPayload(playlistId), disabled }
}

function separator(id: string): ContextMenuItem {
  return { id: `separator-${id}`, label: '', separator: true }
}

export function buildPlaylistSidebarMenu(summary: PlaylistSummary): ContextMenuItem[] {
  const id = `playlist-menu-${summary.id}`
  return [
    item(`${id}-play`, 'Play', 'playlistMenu.play', summary.id, summary.trackCount === 0),
    item(`${id}-shuffle`, 'Shuffle', 'playlistMenu.shuffle', summary.id, summary.trackCount === 0),
    separator(`${id}-main`),
    item(`${id}-rename`, 'Rename', 'playlistMenu.rename', summary.id, summary.readOnly),
    item(`${id}-cover`, 'Change cover…', 'playlistMenu.changeCover', summary.id, summary.readOnly),
    item(
      `${id}-remove-cover`,
      'Remove cover',
      'playlistMenu.removeCover',
      summary.id,
      summary.readOnly || summary.coverUrl === null
    ),
    item(`${id}-export`, 'Export as M3U8…', 'playlistMenu.export', summary.id),
    separator(`${id}-danger`),
    item(`${id}-delete`, 'Delete playlist', 'playlistMenu.delete', summary.id, summary.readOnly)
  ]
}

export function buildPlaylistMoreMenu(summary: PlaylistSummary): ContextMenuItem[] {
  const id = `playlist-more-${summary.id}`
  return [
    item(`${id}-rename`, 'Rename', 'playlistMenu.rename', summary.id, summary.readOnly),
    item(`${id}-cover`, 'Change cover…', 'playlistMenu.changeCover', summary.id, summary.readOnly),
    item(
      `${id}-remove-cover`,
      'Remove cover',
      'playlistMenu.removeCover',
      summary.id,
      summary.readOnly || summary.coverUrl === null
    ),
    item(`${id}-export`, 'Export as M3U8…', 'playlistMenu.export', summary.id),
    item(
      `${id}-missing`,
      'Remove missing',
      'playlistMenu.removeMissing',
      summary.id,
      summary.readOnly || summary.missingCount === 0
    ),
    separator(`${id}-danger`),
    item(`${id}-delete`, 'Delete playlist', 'playlistMenu.delete', summary.id, summary.readOnly)
  ]
}
