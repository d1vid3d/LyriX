export interface PlaylistStoredFingerprint {
  title: string
  artist: string
  album: string
  durationSec: number
}

export interface PlaylistStoredRef {
  path: string
  fp: PlaylistStoredFingerprint
}

export const PLAYLIST_NAME_MAX = 100
export const MAX_PLAYLISTS = 1_000
export const MAX_PLAYLIST_ITEMS = 20_000
export const PLAYLIST_ID_PATTERN = /^[0-9a-f]{32}$/
export const PLAYLIST_ITEM_ID_PATTERN = /^[0-9a-f]{16}$/

export const PLAYLIST_ITEM_STATUSES = ['found', 'relinked', 'missing'] as const
export type PlaylistItemStatus = (typeof PLAYLIST_ITEM_STATUSES)[number]

export interface PlaylistSummary {
  id: string
  name: string
  trackCount: number
  missingCount: number
  durationSec: number
  updatedAt: number
  readOnly: boolean
  /** First resolved track; the renderer falls back to its album cover. */
  coverTrackId: string | null
  /** Custom cover URL only; null means the renderer should use `coverTrackId`. */
  coverUrl: string | null
}

export interface PlaylistItemView {
  itemId: string
  status: PlaylistItemStatus
  trackId: string | null
  addedAt: number
  title: string
  artist: string
  album: string
  durationSec: number
}

export interface PlaylistDetailView {
  id: string
  name: string
  readOnly: boolean
  items: PlaylistItemView[]
  /** Custom cover URL only; null means the renderer should derive one from the rows. */
  coverUrl: string | null
}

export interface PlaylistCreateInput {
  name: string
  trackIds?: readonly string[]
}

export interface PlaylistAddTracksInput {
  id: string
  trackIds: readonly string[]
  index?: number
}

export interface PlaylistRemoveItemsInput {
  id: string
  itemIds: readonly string[]
}

export interface PlaylistMoveItemInput {
  id: string
  itemId: string
  toIndex: number
}

/** Moves a whole playlist within the sidebar order persisted in `library.json`. */
export interface PlaylistReorderInput {
  id: string
  toIndex: number
}

export type PlaylistsFailureReason =
  'read-only' | 'unavailable' | 'newer-version' | 'not-found' | 'invalid'

export type PlaylistsMutationResult = { ok: true } | { ok: false; reason: PlaylistsFailureReason }

export type PlaylistCreateResult =
  { ok: true; playlistId: string } | { ok: false; reason: PlaylistsFailureReason }

export interface PlaylistImportUnmatched {
  line: number
  label: string
}

export type PlaylistImportResult =
  | {
      ok: true
      canceled?: false
      playlistId: string
      imported: number
      total: number
      unmatched: PlaylistImportUnmatched[]
    }
  | { ok: true; canceled: true }
  | { ok: false; reason: PlaylistsFailureReason }

export type PlaylistExportResult =
  | {
      ok: true
      canceled?: false
      exported: number
      skipped: number
      fileName: string
    }
  | { ok: true; canceled: true }
  | { ok: false; reason: PlaylistsFailureReason }

export type PlaylistCoverResult =
  { ok: true; canceled?: boolean } | { ok: false; reason: PlaylistsFailureReason }

/** Optional custom-cover stamp stored in the playlist file; the JPEG sits next to the JSON. */
export interface PlaylistCoverRef {
  version: string
}

export const PLAYLIST_COVER_VERSION_PATTERN = /^[0-9a-f]{8}$/

export function parsePlaylistCover(value: unknown): PlaylistCoverRef | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const version = (value as Record<string, unknown>).version
  if (typeof version !== 'string' || !PLAYLIST_COVER_VERSION_PATTERN.test(version)) return null
  return { version }
}

/** Renderer-safe URL for a custom cover; `version` busts media caches after a replace. */
export function playlistCoverUrl(playlistId: string, version: string): string {
  return `media://playlist-cover/${playlistId}?v=${version}`
}

/** Stored playlist item; unknown fields are preserved by the versioned file layer. */
export interface PlaylistFileItem {
  itemId: string
  ref: PlaylistStoredRef
  addedAt: number
  [key: string]: unknown
}

export interface PlaylistFile {
  version: number
  id: string
  name: string
  createdAt: number
  updatedAt: number
  items: PlaylistFileItem[]
  cover?: PlaylistCoverRef
  writtenBy: {
    app: string
    appVersion: string
    machineId: string
    at: number
  }
}

export function isValidPlaylistId(value: unknown): value is string {
  return typeof value === 'string' && PLAYLIST_ID_PATTERN.test(value)
}

export function isValidPlaylistItemId(value: unknown): value is string {
  return typeof value === 'string' && PLAYLIST_ITEM_ID_PATTERN.test(value)
}

/** Name rules shared by main validation and inline edit. */
export function normalizePlaylistName(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const name = value.trim()
  if (name.length < 1 || name.length > PLAYLIST_NAME_MAX) return null
  if (hasControlChars(name)) return null
  return name
}

export function hasControlChars(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index)
    if (code < 32 || code === 127) return true
  }
  return false
}

export function nextUntitledPlaylistName(existingNames: readonly string[]): string {
  const used = new Set(existingNames.map((name) => name.trim().toLowerCase()))
  if (!used.has('untitled playlist')) return 'Untitled playlist'

  let suffix = 2
  while (used.has(`untitled playlist ${suffix}`)) suffix += 1
  return `Untitled playlist ${suffix}`
}

/** Case-insensitive natural ordering for the sidebar and import naming. */
export function comparePlaylistNames(a: string, b: string): number {
  return a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true })
}
