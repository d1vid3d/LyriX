import type { TrackQuality } from '../../shared/metadata'
import type { Track } from '../../shared/types'

const MP3_LAYER_3 = /^MPEG[- ]?\d Layer (III|3)$/i
const MP3_LAYER_2 = /^MPEG[- ]?\d Layer (II|2)$/i
const MP3_LAYER_1 = /^MPEG[- ]?\d Layer (I|1)$/i
const MP3_VBR_PROFILE = /^V[0-9]$/i

/** User-facing format name; keeps raw codec values out of the UI. */
export function formatQualityName(codec: string | null, container: string | null): string | null {
  if (codec) {
    if (MP3_LAYER_3.test(codec)) return 'MP3'
    if (MP3_LAYER_2.test(codec)) return 'MP2'
    if (MP3_LAYER_1.test(codec)) return 'MP1'
    if (/^Vorbis(?: I)?$/i.test(codec)) return 'Vorbis'
    if (/^Opus$/i.test(codec)) return 'Opus'
    if (/AAC/i.test(codec)) return 'AAC'
    if (/^FLAC$/i.test(codec)) return 'FLAC'
    if (/^ALAC$/i.test(codec)) return 'ALAC'
    if (/^PCM/i.test(codec) || /^IEEE_FLOAT$/i.test(codec) || /^non-PCM \(65534\)$/i.test(codec)) {
      return formatContainerName(container)
    }
    if (/^Speex/i.test(codec)) return 'Speex'
    return codec
  }
  return container ? formatContainerName(container) : null
}

export function formatTrackQuality(quality: TrackQuality): string | null {
  const name = formatQualityName(quality.codec, quality.container)
  const parts: string[] = []
  if (name) parts.push(name)

  const isMp3 = name === 'MP3'
  if (isMp3 && quality.codecProfile) {
    if (MP3_VBR_PROFILE.test(quality.codecProfile)) {
      parts.push(`VBR ${quality.codecProfile.toUpperCase()}`)
    } else if (quality.codecProfile.toUpperCase() === 'VBR') {
      parts.push('VBR')
    }
  }

  if (quality.lossless === true) {
    const tech: string[] = []
    if (quality.bitDepth !== null) tech.push(`${quality.bitDepth}-bit`)
    if (quality.sampleRate !== null) tech.push(formatSampleRate(quality.sampleRate))
    if (tech.length > 0) parts.push(tech.join(' / '))
    else if (quality.bitrate !== null) {
      parts.push(formatBitrate(quality.bitrate, true))
    }
  } else {
    if (quality.bitrate !== null) {
      parts.push(formatBitrate(quality.bitrate, isApproximateBitrate(quality, name)))
    }
    if (quality.sampleRate !== null) {
      parts.push(formatSampleRate(quality.sampleRate))
    }
  }

  if (quality.channels !== null) parts.push(formatChannels(quality.channels))
  return parts.length > 0 ? parts.join(' · ') : null
}

/** Album header summary; matches only when the tracks genuinely agree. */
export function formatAlbumQuality(tracks: readonly Track[]): string | null {
  if (tracks.length === 0) return null

  const qualities = tracks.map((track) => track.quality)
  if (qualities.some((quality) => !hasQuality(quality))) return null

  const names = unique(
    qualities.map((quality) => formatQualityName(quality.codec, quality.container))
  )
  if (names.length === 0 || names.some((entry) => entry === null)) return null
  if (names.length > 1) return 'Mixed formats'
  const name = names[0]
  if (!name) return null

  const lossless = unique(qualities.map((quality) => quality.lossless))
  if (lossless.length !== 1) return `${name} · Mixed formats`
  const losslessState = lossless[0]

  if (losslessState === true) {
    const bitDepths = unique(qualities.map((quality) => quality.bitDepth))
    const sampleRates = unique(qualities.map((quality) => quality.sampleRate))
    if (bitDepths.length > 1 || sampleRates.length > 1) {
      return `${name} · Mixed bit depth / sample rates`
    }
    const bitDepth = bitDepths[0]
    const sampleRate = sampleRates[0]
    if (bitDepth !== null && sampleRate !== null) {
      return `${name} · ${bitDepth}-bit / ${formatSampleRate(sampleRate)}`
    }
    if (bitDepth !== null) return `${name} · ${bitDepth}-bit`
    if (sampleRate !== null) return `${name} · ${formatSampleRate(sampleRate)}`
    return name
  }

  if (losslessState === false) {
    const sampleRates = unique(qualities.map((quality) => quality.sampleRate))
    if (sampleRates.length > 1) return `${name} · Mixed sample rates`
    const sampleRate = sampleRates[0]
    return sampleRate !== null ? `${name} · ${formatSampleRate(sampleRate)}` : name
  }

  return name
}

export function formatSampleRate(sampleRate: number): string {
  const kilohertz = Math.round(sampleRate / 100) / 10
  return `${Number.isInteger(kilohertz) ? kilohertz : kilohertz.toFixed(1)} kHz`
}

export function formatBitrate(bitrate: number, approximate: boolean): string {
  const kbps = Math.max(1, Math.round(bitrate / 1000))
  return `${approximate ? '~' : ''}${kbps} kbps`
}

export function formatChannels(channels: number): string {
  if (channels === 1) return 'Mono'
  if (channels === 2) return 'Stereo'
  return `${channels} channels`
}

export function isApproximateBitrate(quality: TrackQuality, name: string | null): boolean {
  if (quality.lossless === true) return true
  if (name === 'MP3' && quality.codecProfile?.toUpperCase() === 'CBR') return false
  return true
}

function formatContainerName(container: string | null): string | null {
  if (!container) return null
  if (/^WAVE?$/i.test(container)) return 'WAV'
  if (/^AIFF$/i.test(container)) return 'AIFF'
  if (/^CAF$/i.test(container)) return 'CAF'
  if (/^FLAC$/i.test(container)) return 'FLAC'
  if (/^Ogg$/i.test(container)) return 'Ogg'
  if (/MPEG-4/i.test(container)) return 'MP4'
  if (/^MPEG$/i.test(container)) return 'MPEG'
  return container
}

function hasQuality(quality: TrackQuality): boolean {
  return (
    formatQualityName(quality.codec, quality.container) !== null ||
    quality.lossless !== null ||
    quality.bitDepth !== null ||
    quality.sampleRate !== null ||
    quality.bitrate !== null
  )
}

function unique<T>(values: readonly T[]): T[] {
  return [...new Set(values)]
}
