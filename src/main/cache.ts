import type { TrackExtras, TrackQuality } from '../shared/metadata'
import type { CachedTrack, LibraryCache } from '../shared/types'
import { readJsonFile, writeJsonAtomic } from './json-file'

export const LIBRARY_CACHE_VERSION = 3

export function emptyLibraryCache(): LibraryCache {
  return { version: LIBRARY_CACHE_VERSION, folder: null, tracks: {} }
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string'
}

function isNullableNumber(value: unknown): value is number | null {
  return value === null || (typeof value === 'number' && Number.isFinite(value))
}

function isNullableBoolean(value: unknown): value is boolean | null {
  return value === null || typeof value === 'boolean'
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === 'string')
}

function isTrackExtras(value: unknown): value is TrackExtras {
  if (!value || typeof value !== 'object') return false
  const extras = value as Record<string, unknown>
  return (
    isStringArray(extras.genre) &&
    isNullableString(extras.copyright) &&
    isStringArray(extras.composer) &&
    isStringArray(extras.label) &&
    isStringArray(extras.catalogNumber) &&
    isNullableString(extras.releaseDate)
  )
}

function isTrackQuality(value: unknown): value is TrackQuality {
  if (!value || typeof value !== 'object') return false
  const quality = value as Record<string, unknown>
  return (
    isNullableString(quality.codec) &&
    isNullableString(quality.container) &&
    isNullableBoolean(quality.lossless) &&
    isNullableNumber(quality.bitDepth) &&
    isNullableNumber(quality.sampleRate) &&
    isNullableNumber(quality.bitrate) &&
    isNullableNumber(quality.channels) &&
    isNullableString(quality.codecProfile)
  )
}

function isCachedTrack(value: unknown): value is CachedTrack {
  if (!value || typeof value !== 'object') return false
  const entry = value as Record<string, unknown>
  return (
    typeof entry.mtimeMs === 'number' &&
    Number.isFinite(entry.mtimeMs) &&
    typeof entry.size === 'number' &&
    Number.isFinite(entry.size) &&
    typeof entry.title === 'string' &&
    typeof entry.artist === 'string' &&
    typeof entry.album === 'string' &&
    typeof entry.albumArtist === 'string' &&
    isNullableNumber(entry.trackNumber) &&
    isNullableNumber(entry.discNumber) &&
    isNullableNumber(entry.year) &&
    typeof entry.duration === 'number' &&
    Number.isFinite(entry.duration) &&
    isTrackExtras(entry.extras) &&
    isTrackQuality(entry.quality)
  )
}

export async function loadLibraryCache(filePath: string): Promise<LibraryCache> {
  const raw = await readJsonFile<unknown>(filePath, null)
  if (!raw || typeof raw !== 'object') return emptyLibraryCache()

  const cache = raw as Record<string, unknown>
  if (cache.version !== LIBRARY_CACHE_VERSION) return emptyLibraryCache()
  if (cache.folder !== null && typeof cache.folder !== 'string') return emptyLibraryCache()
  if (!cache.tracks || typeof cache.tracks !== 'object' || Array.isArray(cache.tracks)) {
    return emptyLibraryCache()
  }

  // Drop malformed entries rather than failing the whole cache.
  const tracks: Record<string, CachedTrack> = {}
  for (const [filePath, entry] of Object.entries(cache.tracks as Record<string, unknown>)) {
    if (isCachedTrack(entry)) tracks[filePath] = entry
  }

  return { version: LIBRARY_CACHE_VERSION, folder: cache.folder, tracks }
}

export async function saveLibraryCache(filePath: string, cache: LibraryCache): Promise<void> {
  await writeJsonAtomic(filePath, cache)
}
