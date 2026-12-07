import { describe, expect, it } from 'vitest'
import { emptyTrackExtras, emptyTrackQuality } from '../src/shared/metadata'
import type { TrackQuality } from '../src/shared/metadata'
import type { Track } from '../src/shared/types'
import { formatAlbumQuality, formatTrackQuality } from '../src/renderer/metadata/qualityLabel'

function quality(overrides: Partial<TrackQuality> = {}): TrackQuality {
  return { ...emptyTrackQuality(), ...overrides }
}

function track(id: string, overrides: Partial<TrackQuality> = {}): Track {
  return {
    id,
    title: id,
    artist: 'Artist',
    album: 'Album',
    albumArtist: 'Artist',
    trackNumber: null,
    discNumber: null,
    year: null,
    duration: 10,
    extras: emptyTrackExtras(),
    quality: quality(overrides),
    url: `media://track/${id}`
  }
}

describe('formatTrackQuality', () => {
  it('formats 16-bit and 24-bit FLAC without a bitrate', () => {
    expect(
      formatTrackQuality(
        quality({
          codec: 'FLAC',
          container: 'FLAC',
          lossless: true,
          bitDepth: 16,
          sampleRate: 44100,
          channels: 2
        })
      )
    ).toBe('FLAC · 16-bit / 44.1 kHz · Stereo')

    expect(
      formatTrackQuality(
        quality({
          codec: 'FLAC',
          container: 'FLAC',
          lossless: true,
          bitDepth: 24,
          sampleRate: 96000,
          channels: 2
        })
      )
    ).toBe('FLAC · 24-bit / 96 kHz · Stereo')
  })

  it('keeps CBR bitrate exact and marks VBR bitrate as approximate', () => {
    expect(
      formatTrackQuality(
        quality({
          codec: 'MPEG 1 Layer 3',
          container: 'MPEG',
          lossless: false,
          sampleRate: 44100,
          bitrate: 320000,
          channels: 2,
          codecProfile: 'CBR'
        })
      )
    ).toBe('MP3 · 320 kbps · 44.1 kHz · Stereo')

    expect(
      formatTrackQuality(
        quality({
          codec: 'MPEG 1 Layer 3',
          container: 'MPEG',
          lossless: false,
          sampleRate: 44100,
          bitrate: 190000,
          channels: 2,
          codecProfile: 'V2'
        })
      )
    ).toBe('MP3 · VBR V2 · ~190 kbps · 44.1 kHz · Stereo')
  })

  it('normalizes Vorbis, Opus, AAC, and PCM/WAV names', () => {
    expect(
      formatTrackQuality(
        quality({ codec: 'Vorbis I', container: 'Ogg', lossless: false, bitrate: 192000 })
      )
    ).toBe('Vorbis · ~192 kbps')
    expect(formatTrackQuality(quality({ codec: 'Opus', container: 'Ogg', lossless: false }))).toBe(
      'Opus'
    )
    expect(
      formatTrackQuality(
        quality({
          codec: 'AAC',
          container: 'MPEG-4',
          lossless: false,
          bitDepth: 16,
          sampleRate: 44100,
          bitrate: 256000,
          channels: 2
        })
      )
    ).toBe('AAC · ~256 kbps · 44.1 kHz · Stereo')
    expect(
      formatTrackQuality(
        quality({
          codec: 'PCM',
          container: 'WAVE',
          lossless: true,
          bitDepth: 16,
          sampleRate: 44100,
          channels: 2
        })
      )
    ).toBe('WAV · 16-bit / 44.1 kHz · Stereo')
    expect(
      formatTrackQuality(
        quality({
          codec: 'non-PCM (65534)',
          container: 'WAVE',
          lossless: true,
          bitDepth: 24,
          sampleRate: 48000,
          channels: 2
        })
      )
    ).toBe('WAV · 24-bit / 48 kHz · Stereo')
    expect(
      formatTrackQuality(
        quality({
          codec: 'IEEE_FLOAT',
          container: 'WAVE',
          lossless: false,
          bitrate: 1_411_200,
          sampleRate: 44100,
          channels: 2
        })
      )
    ).toBe('WAV · ~1411 kbps · 44.1 kHz · Stereo')
  })

  it('returns null when no quality facts exist', () => {
    expect(formatTrackQuality(quality())).toBeNull()
  })
})

describe('formatAlbumQuality', () => {
  it('shows a compact summary when every track agrees', () => {
    expect(
      formatAlbumQuality([
        track('a', {
          codec: 'FLAC',
          container: 'FLAC',
          lossless: true,
          bitDepth: 16,
          sampleRate: 44100
        }),
        track('b', {
          codec: 'FLAC',
          container: 'FLAC',
          lossless: true,
          bitDepth: 16,
          sampleRate: 44100
        })
      ])
    ).toBe('FLAC · 16-bit / 44.1 kHz')
  })

  it('reports mixed formats and mixed lossless technical values', () => {
    expect(
      formatAlbumQuality([
        track('a', {
          codec: 'FLAC',
          container: 'FLAC',
          lossless: true,
          bitDepth: 16,
          sampleRate: 44100
        }),
        track('b', {
          codec: 'MPEG 1 Layer 3',
          container: 'MPEG',
          lossless: false,
          sampleRate: 44100
        })
      ])
    ).toBe('Mixed formats')

    expect(
      formatAlbumQuality([
        track('a', {
          codec: 'FLAC',
          container: 'FLAC',
          lossless: true,
          bitDepth: 16,
          sampleRate: 44100
        }),
        track('b', {
          codec: 'FLAC',
          container: 'FLAC',
          lossless: true,
          bitDepth: 24,
          sampleRate: 96000
        })
      ])
    ).toBe('FLAC · Mixed bit depth / sample rates')
  })

  it('omits bitrate from lossy album summaries and reports sample-rate mixing', () => {
    expect(
      formatAlbumQuality([
        track('a', {
          codec: 'MPEG 1 Layer 3',
          container: 'MPEG',
          lossless: false,
          sampleRate: 44100
        }),
        track('b', {
          codec: 'MPEG 1 Layer 3',
          container: 'MPEG',
          lossless: false,
          sampleRate: 44100
        })
      ])
    ).toBe('MP3 · 44.1 kHz')

    expect(
      formatAlbumQuality([
        track('a', {
          codec: 'MPEG 1 Layer 3',
          container: 'MPEG',
          lossless: false,
          sampleRate: 44100
        }),
        track('b', {
          codec: 'MPEG 1 Layer 3',
          container: 'MPEG',
          lossless: false,
          sampleRate: 48000
        })
      ])
    ).toBe('MP3 · Mixed sample rates')
  })

  it('hides the album summary when a track has no quality data', () => {
    expect(
      formatAlbumQuality([
        track('a', {
          codec: 'FLAC',
          container: 'FLAC',
          lossless: true,
          bitDepth: 16,
          sampleRate: 44100
        }),
        track('b')
      ])
    ).toBeNull()
  })
})
