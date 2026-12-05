import { dirname, isAbsolute, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

export const MAX_M3U8_BYTES = 5 * 1024 * 1024
export const MAX_M3U8_ENTRIES = 100_000

export interface M3u8WriteTrack {
  filePath: string | null
  durationSec: number
  artist: string
  title: string
}

export interface M3u8WriteResult {
  text: string
  exported: number
  skipped: number
}

export interface ParsedM3u8Entry {
  path: string
  title: string | null
  artist: string | null
  durationSec: number | null
  line: number
}

export interface ParsedM3u8 {
  playlistName: string | null
  entries: ParsedM3u8Entry[]
}

function portablePath(path: string): string {
  return path.replace(/\\/g, '/')
}

function relativeOrAbsolute(targetDirectory: string, filePath: string): string {
  const rel = relative(targetDirectory, filePath)
  if (rel === '' || isAbsolute(rel)) return portablePath(filePath)
  return portablePath(rel)
}

function extinfText(track: M3u8WriteTrack): string {
  const seconds = Number.isFinite(track.durationSec)
    ? Math.max(0, Math.round(track.durationSec))
    : 0
  const artist = track.artist.trim()
  const title = track.title.trim()
  const label = artist ? `${artist} - ${title}` : title
  return `#EXTINF:${seconds},${label}`
}

/** Writes a UTF-8 M3U8 with paths relative to the target file's directory when possible. */
export function writeM3u8(options: {
  name: string
  targetPath: string
  tracks: readonly M3u8WriteTrack[]
}): M3u8WriteResult {
  const targetDirectory = dirname(options.targetPath)
  const lines = ['#EXTM3U', `#PLAYLIST:${options.name.replace(/[\r\n]/g, ' ').trim()}`]
  let exported = 0
  let skipped = 0

  for (const track of options.tracks) {
    if (!track.filePath) {
      skipped += 1
      continue
    }
    lines.push(extinfText(track), relativeOrAbsolute(targetDirectory, track.filePath))
    exported += 1
  }

  return { text: `${lines.join('\n')}\n`, exported, skipped }
}

function decodePath(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return ''

  if (/^file:\/\//i.test(trimmed)) {
    try {
      return fileURLToPath(trimmed)
    } catch {
      return ''
    }
  }

  return portablePath(trimmed)
}

function parseExtinf(value: string): {
  durationSec: number | null
  artist: string | null
  title: string | null
} {
  const comma = value.indexOf(',')
  const durationText = comma >= 0 ? value.slice(0, comma) : value
  const rest = comma >= 0 ? value.slice(comma + 1).trim() : ''
  const duration = Number.parseFloat(durationText)
  const durationSec = Number.isFinite(duration) ? Math.max(0, duration) : null

  if (!rest) return { durationSec, artist: null, title: null }
  const separator = rest.indexOf(' - ')
  if (separator < 0) return { durationSec, artist: null, title: rest }

  return {
    durationSec,
    artist: rest.slice(0, separator).trim() || null,
    title: rest.slice(separator + 3).trim() || null
  }
}

/** Tolerant M3U/M3U8 parser. Never touches the filesystem. */
export function parseM3u8(input: string): ParsedM3u8 {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input
  const limited =
    Buffer.byteLength(text, 'utf8') > MAX_M3U8_BYTES ? text.slice(0, MAX_M3U8_BYTES) : text

  let playlistName: string | null = null
  let pending: ReturnType<typeof parseExtinf> | null = null
  const entries: ParsedM3u8Entry[] = []
  const lines = limited.split(/\r?\n/)

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index].trim()
    if (!line) continue

    if (/^#EXTINF:/i.test(line)) {
      pending = parseExtinf(line.slice(line.indexOf(':') + 1))
      continue
    }
    if (/^#PLAYLIST:/i.test(line)) {
      if (!playlistName) playlistName = line.slice(line.indexOf(':') + 1).trim() || null
      continue
    }
    if (line.startsWith('#')) continue
    if (entries.length >= MAX_M3U8_ENTRIES) break

    const path = decodePath(line)
    if (!path) continue
    entries.push({
      path,
      title: pending?.title ?? null,
      artist: pending?.artist ?? null,
      durationSec: pending?.durationSec ?? null,
      line: index + 1
    })
    pending = null
  }

  return { playlistName, entries }
}
