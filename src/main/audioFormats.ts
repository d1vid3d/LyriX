import { extname } from 'node:path'
import type { TrackQuality } from '../shared/metadata'

/** One audio extension the web audio engine can load, with the MIME type we serve it as. */
export interface AudioFormat {
  extension: string
  mimeType: string
}

/**
 * Formats verified against the bundled Electron/Chromium build. Keep this list as the single
 * source of truth for scanning, `media://` responses, and the reveal guard.
 */
export const AUDIO_FORMATS: readonly AudioFormat[] = [
  { extension: '.flac', mimeType: 'audio/flac' },
  { extension: '.mp3', mimeType: 'audio/mpeg' },
  { extension: '.ogg', mimeType: 'audio/ogg' },
  { extension: '.opus', mimeType: 'audio/ogg' },
  { extension: '.m4a', mimeType: 'audio/mp4' },
  { extension: '.wav', mimeType: 'audio/wav' }
]

const FORMAT_BY_EXTENSION = new Map(
  AUDIO_FORMATS.map((format) => [format.extension, format] as const)
)

export const SUPPORTED_AUDIO_EXTENSIONS: ReadonlySet<string> = new Set(
  AUDIO_FORMATS.map((format) => format.extension)
)

export function audioFormatForPath(filePath: string): AudioFormat | null {
  return FORMAT_BY_EXTENSION.get(extname(filePath).toLowerCase()) ?? null
}

export function isSupportedAudioFile(filePath: string): boolean {
  return SUPPORTED_AUDIO_EXTENSIONS.has(extname(filePath).toLowerCase())
}

export function mimeTypeForAudioFile(filePath: string): string | null {
  return audioFormatForPath(filePath)?.mimeType ?? null
}

/**
 * Rejects files whose metadata identifies a codec Chromium cannot decode. A null codec means the
 * tag read failed; those files keep the existing filename/unknown fallback and playback-failure
 * handling instead of being hidden.
 */
export function isPlayableAudioFile(filePath: string, quality: TrackQuality): boolean {
  const format = audioFormatForPath(filePath)
  if (!format) return false

  const codec = quality.codec?.trim()
  if (!codec) return true

  switch (format.extension) {
    case '.flac':
      return /^FLAC$/i.test(codec)
    case '.mp3':
      return /^MP3$/i.test(codec) || /MPEG.*Layer\s*(III|3)/i.test(codec)
    case '.ogg':
      return /^(Vorbis|Opus)/i.test(codec)
    case '.opus':
      return /^Opus/i.test(codec)
    case '.m4a':
      return /AAC/i.test(codec)
    case '.wav':
      return isPlayableWavCodec(codec)
    default:
      return false
  }
}

/** Chromium handles integer PCM, 32-bit float, and 24-bit WAVE_FORMAT_EXTENSIBLE. */
function isPlayableWavCodec(codec: string): boolean {
  return /^PCM/i.test(codec) || /^IEEE_FLOAT$/i.test(codec) || /^non-PCM \(65534\)$/i.test(codec)
}
