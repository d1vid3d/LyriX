import type { LibraryCache } from '../shared/types'

/**
 * A startup refresh is optional only when the user turned it off and the restored cache is usable.
 * Missing/empty/mismatched caches always refresh so disabling the setting cannot strand an empty
 * library after the cache is deleted or the folder changes.
 */
export function shouldRefreshOnStartup(
  rescanOnStartup: boolean,
  cache: LibraryCache,
  folder: string | null
): boolean {
  if (!folder) return false
  if (rescanOnStartup) return true
  return cache.folder !== folder || Object.keys(cache.tracks).length === 0
}
