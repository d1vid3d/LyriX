import {
  MAX_PLAYLIST_ITEMS,
  isValidPlaylistId,
  isValidPlaylistItemId
} from '../../shared/playlists'
import { isValidTrackId } from '../lyrics/choices'

export interface PlaylistCreateRequest {
  name: string
  trackIds: string[]
}

export interface PlaylistRenameRequest {
  id: string
  name: string
}

export interface PlaylistAddTracksRequest {
  id: string
  trackIds: string[]
  index?: number
}

export interface PlaylistRemoveItemsRequest {
  id: string
  itemIds: string[]
}

export interface PlaylistMoveItemRequest {
  id: string
  itemId: string
  toIndex: number
}

export interface PlaylistReorderRequest {
  id: string
  toIndex: number
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseTrackIds(value: unknown): string[] | null {
  if (value === undefined) return []
  if (!Array.isArray(value) || value.length > MAX_PLAYLIST_ITEMS) return null
  const ids: string[] = []
  for (const id of value) {
    if (!isValidTrackId(id)) return null
    ids.push(id)
  }
  return ids
}

export function parsePlaylistCreate(value: unknown): PlaylistCreateRequest | null {
  if (!isRecord(value)) return null
  if (value.name !== undefined && typeof value.name !== 'string') return null
  const trackIds = parseTrackIds(value.trackIds)
  if (!trackIds) return null
  return { name: typeof value.name === 'string' ? value.name : '', trackIds }
}

export function parsePlaylistRename(value: unknown): PlaylistRenameRequest | null {
  if (!isRecord(value)) return null
  if (!isValidPlaylistId(value.id) || typeof value.name !== 'string') return null
  return { id: value.id, name: value.name }
}

export function parsePlaylistId(value: unknown): string | null {
  return isValidPlaylistId(value) ? value : null
}

export function parsePlaylistAddTracks(value: unknown): PlaylistAddTracksRequest | null {
  if (!isRecord(value)) return null
  if (!isValidPlaylistId(value.id)) return null
  const trackIds = parseTrackIds(value.trackIds)
  if (!trackIds) return null
  if (value.index !== undefined) {
    if (typeof value.index !== 'number' || !Number.isFinite(value.index) || value.index < 0) {
      return null
    }
  }
  return {
    id: value.id,
    trackIds,
    index: typeof value.index === 'number' ? Math.trunc(value.index) : undefined
  }
}

export function parsePlaylistRemoveItems(value: unknown): PlaylistRemoveItemsRequest | null {
  if (!isRecord(value) || !isValidPlaylistId(value.id) || !Array.isArray(value.itemIds)) {
    return null
  }
  if (value.itemIds.length > MAX_PLAYLIST_ITEMS) return null

  const itemIds: string[] = []
  for (const itemId of value.itemIds) {
    if (!isValidPlaylistItemId(itemId)) return null
    itemIds.push(itemId)
  }
  return { id: value.id, itemIds }
}

export function parsePlaylistMoveItem(value: unknown): PlaylistMoveItemRequest | null {
  if (!isRecord(value)) return null
  if (!isValidPlaylistId(value.id) || !isValidPlaylistItemId(value.itemId)) return null
  if (typeof value.toIndex !== 'number' || !Number.isFinite(value.toIndex) || value.toIndex < 0) {
    return null
  }
  return { id: value.id, itemId: value.itemId, toIndex: Math.trunc(value.toIndex) }
}

export function parsePlaylistReorder(value: unknown): PlaylistReorderRequest | null {
  if (!isRecord(value) || !isValidPlaylistId(value.id)) return null
  if (typeof value.toIndex !== 'number' || !Number.isFinite(value.toIndex) || value.toIndex < 0) {
    return null
  }
  return { id: value.id, toIndex: Math.trunc(value.toIndex) }
}
