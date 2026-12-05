import type { PlaylistFile, PlaylistFileItem } from '../../shared/playlists'
import { isValidPlaylistId, isValidPlaylistItemId } from '../../shared/playlists'
import { isWrittenBy } from './formats'
import { isSafeRefPath } from './paths'

export const PLAYLIST_FILE_VERSION = 1

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Validates the stored ref shape without depending on the live library. */
export function isValidPlaylistFileItem(value: unknown): value is PlaylistFileItem {
  if (!isRecord(value)) return false
  if (!isValidPlaylistItemId(value.itemId)) return false
  if (typeof value.addedAt !== 'number' || !Number.isFinite(value.addedAt)) return false

  const ref = value.ref
  if (!isRecord(ref) || typeof ref.path !== 'string' || !isSafeRefPath(ref.path)) return false
  const fp = ref.fp
  if (!isRecord(fp)) return false
  return (
    typeof fp.title === 'string' &&
    typeof fp.artist === 'string' &&
    typeof fp.album === 'string' &&
    typeof fp.durationSec === 'number' &&
    Number.isFinite(fp.durationSec)
  )
}

/**
 * Broad file validator. Individual items are validated by the store so one malformed item does not
 * discard the whole playlist. A newer version remains readable but the versioned store marks it
 * read-only.
 */
export function validatePlaylistFile(value: unknown): value is PlaylistFile {
  if (!isRecord(value)) return false
  return (
    typeof value.version === 'number' &&
    isValidPlaylistId(value.id) &&
    typeof value.name === 'string' &&
    typeof value.createdAt === 'number' &&
    Number.isFinite(value.createdAt) &&
    typeof value.updatedAt === 'number' &&
    Number.isFinite(value.updatedAt) &&
    Array.isArray(value.items) &&
    isWrittenBy(value.writtenBy)
  )
}
