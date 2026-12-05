import { isAbsolute, relative, resolve } from 'node:path'
import type { ParsedM3u8Entry } from './m3u8'
import { refPathKey } from './paths'
import type { TrackRefIndex, TrackRefSource } from './trackRef'
import { DURATION_TOLERANCE_SEC, normalizeFingerprintText } from './trackRef'

export const MAX_UNMATCHED_REPORT = 200

export interface ImportMatch {
  trackId: string
  line: number
  label: string
}

export interface ImportUnmatched {
  line: number
  label: string
}

export interface ImportResolution {
  matched: ImportMatch[]
  unmatched: ImportUnmatched[]
}

function isInsideRoot(root: string, path: string): boolean {
  const rel = relative(root, path)
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel)
}

function portableRelative(root: string, path: string): string | null {
  if (!isInsideRoot(root, path)) return null
  return relative(root, path).replace(/\\/g, '/')
}

function entrySegments(path: string): string[] {
  return path
    .replace(/\\/g, '/')
    .split('/')
    .map((part) => part.trim().toLowerCase())
    .filter((part) => part !== '' && part !== '.')
}

function suffixMatch(
  entryPath: string,
  pathKeys: ReadonlyMap<string, TrackRefSource>
): TrackRefSource | 'ambiguous' | null {
  const segments = entrySegments(entryPath)
  for (let length = segments.length; length >= 2; length -= 1) {
    const suffix = segments.slice(-length)
    const candidates: TrackRefSource[] = []

    for (const source of pathKeys.values()) {
      const candidate = entrySegments(source.ref.path)
      if (candidate.length < length) continue
      const tail = candidate.slice(-length)
      if (tail.every((part, index) => part === suffix[index])) candidates.push(source)
    }

    if (candidates.length === 1) return candidates[0]
    if (candidates.length > 1) return 'ambiguous'
  }
  return null
}

function fingerprintMatch(
  entry: ParsedM3u8Entry,
  byTitleArtist: ReadonlyMap<string, TrackRefSource[]>
): TrackRefSource | null {
  if (!entry.title || !entry.artist) return null
  const key = `${normalizeFingerprintText(entry.artist)}\u0000${normalizeFingerprintText(entry.title)}`
  const candidates = byTitleArtist.get(key) ?? []
  const duration = entry.durationSec
  const matches = candidates.filter((source) => {
    if (duration === null || !Number.isFinite(duration)) return true
    return Math.abs(source.track.duration - duration) <= DURATION_TOLERANCE_SEC
  })
  return matches.length === 1 ? matches[0] : null
}

/**
 * Pure import resolution. It never reads or stats the paths in the M3U8; every candidate comes from
 * the current library ref index.
 */
export function resolveM3u8Import(options: {
  entries: readonly ParsedM3u8Entry[]
  m3uDirectory: string
  libraryRoot: string
  index: TrackRefIndex
}): ImportResolution {
  const matched: ImportMatch[] = []
  const unmatched: ImportUnmatched[] = []
  const pathKeys = new Map(options.index.byPath)
  const byTitleArtist = new Map<string, TrackRefSource[]>()

  for (const source of pathKeys.values()) {
    const key = `${normalizeFingerprintText(source.track.artist)}\u0000${normalizeFingerprintText(source.track.title)}`
    const bucket = byTitleArtist.get(key)
    if (bucket) bucket.push(source)
    else byTitleArtist.set(key, [source])
  }

  for (const entry of options.entries) {
    const label = entry.artist && entry.title ? `${entry.artist} - ${entry.title}` : entry.path
    let source: TrackRefSource | null = null

    // 1. Resolve against the M3U8's own directory, then match inside the library root.
    const againstDirectory = isAbsolute(entry.path)
      ? entry.path
      : resolve(options.m3uDirectory, entry.path)
    const portable = portableRelative(options.libraryRoot, againstDirectory)
    if (portable) source = pathKeys.get(refPathKey(portable)) ?? null

    // 2. The path as written, interpreted against the library root.
    if (!source) {
      const againstRoot = isAbsolute(entry.path)
        ? entry.path
        : resolve(options.libraryRoot, entry.path)
      const rootPortable = portableRelative(options.libraryRoot, againstRoot)
      if (rootPortable) source = pathKeys.get(refPathKey(rootPortable)) ?? null
    }

    // 3. Longest unique trailing path suffix (folder + file at minimum).
    let ambiguous = false
    if (!source) {
      const suffix = suffixMatch(entry.path, pathKeys)
      if (suffix === 'ambiguous') ambiguous = true
      else source = suffix
    }

    // 4. Unique #EXTINF fingerprint with a 1 s duration tolerance.
    if (!source && !ambiguous) source = fingerprintMatch(entry, byTitleArtist)

    if (source) {
      matched.push({ trackId: source.track.id, line: entry.line, label })
    } else if (unmatched.length < MAX_UNMATCHED_REPORT) {
      unmatched.push({ line: entry.line, label })
    }
  }

  return { matched, unmatched }
}
