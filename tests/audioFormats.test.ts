import { describe, expect, it } from 'vitest'
import {
  AUDIO_FORMATS,
  SUPPORTED_AUDIO_EXTENSIONS,
  audioFormatForPath,
  isPlayableAudioFile,
  isSupportedAudioFile,
  mimeTypeForAudioFile
} from '../src/main/audioFormats'
import type { TrackQuality } from '../src/shared/metadata'

function quality(overrides: Partial<TrackQuality> = {}): TrackQuality {
  return {
    codec: null,
    container: null,
    lossless: null,
    bitDepth: null,
    sampleRate: null,
    bitrate: null,
    channels: null,
    codecProfile: null,
    ...overrides
  }
}

describe('audio format registry', () => {
  it('exposes the verified extension/MIME matrix', () => {
    expect(AUDIO_FORMATS).toEqual([
      { extension: '.flac', mimeType: 'audio/flac' },
      { extension: '.mp3', mimeType: 'audio/mpeg' },
      { extension: '.ogg', mimeType: 'audio/ogg' },
      { extension: '.opus', mimeType: 'audio/ogg' },
      { extension: '.m4a', mimeType: 'audio/mp4' },
      { extension: '.wav', mimeType: 'audio/wav' }
    ])
    expect(SUPPORTED_AUDIO_EXTENSIONS).toEqual(
      new Set(['.flac', '.mp3', '.ogg', '.opus', '.m4a', '.wav'])
    )
  })

  it.each([
    ['Song.flac', 'audio/flac'],
    ['Song.FLAC', 'audio/flac'],
    ['Song.mp3', 'audio/mpeg'],
    ['Song.ogg', 'audio/ogg'],
    ['Song.opus', 'audio/ogg'],
    ['Song.m4a', 'audio/mp4'],
    ['Song.M4A', 'audio/mp4'],
    ['Song.wav', 'audio/wav'],
    ['Song.flac.mp3', 'audio/mpeg']
  ])('maps %s to %s', (fileName, mimeType) => {
    expect(audioFormatForPath(fileName)).toEqual({
      extension: `.${fileName.split('.').pop()?.toLowerCase()}`,
      mimeType
    })
    expect(mimeTypeForAudioFile(fileName)).toBe(mimeType)
    expect(isSupportedAudioFile(fileName)).toBe(true)
  })

  it.each(['Song.aiff', 'Song.aac', 'Song.oga', 'Song.wma', 'Song.ape', 'Song.dsf', 'Song'])(
    'rejects unsupported path %s',
    (fileName) => {
      expect(audioFormatForPath(fileName)).toBeNull()
      expect(mimeTypeForAudioFile(fileName)).toBeNull()
      expect(isSupportedAudioFile(fileName)).toBe(false)
    }
  )
})

describe('isPlayableAudioFile', () => {
  it('keeps unparseable files under the existing fallback behavior', () => {
    for (const format of AUDIO_FORMATS) {
      expect(isPlayableAudioFile(`Song${format.extension}`, quality())).toBe(true)
    }
  })

  it('accepts only FLAC for .flac', () => {
    expect(isPlayableAudioFile('Song.flac', quality({ codec: 'FLAC' }))).toBe(true)
    expect(isPlayableAudioFile('Song.flac', quality({ codec: 'MPEG 1 Layer 3' }))).toBe(false)
  })

  it('accepts MPEG Layer III for .mp3', () => {
    expect(isPlayableAudioFile('Song.mp3', quality({ codec: 'MPEG 1 Layer 3' }))).toBe(true)
    expect(isPlayableAudioFile('Song.mp3', quality({ codec: 'MPEG 2 Layer 3' }))).toBe(true)
    expect(isPlayableAudioFile('Song.mp3', quality({ codec: 'MP3' }))).toBe(true)
    expect(isPlayableAudioFile('Song.mp3', quality({ codec: 'MPEG 1 Layer 2' }))).toBe(false)
  })

  it('accepts Vorbis and Opus for .ogg but rejects Speex', () => {
    expect(isPlayableAudioFile('Song.ogg', quality({ codec: 'Vorbis I' }))).toBe(true)
    expect(isPlayableAudioFile('Song.ogg', quality({ codec: 'Opus' }))).toBe(true)
    expect(isPlayableAudioFile('Song.ogg', quality({ codec: 'Speex 1.2.1' }))).toBe(false)
  })

  it('accepts only Opus for .opus', () => {
    expect(isPlayableAudioFile('Song.opus', quality({ codec: 'Opus' }))).toBe(true)
    expect(isPlayableAudioFile('Song.opus', quality({ codec: 'Vorbis I' }))).toBe(false)
  })

  it('accepts AAC for .m4a but rejects ALAC', () => {
    expect(isPlayableAudioFile('Song.m4a', quality({ codec: 'MPEG-4/AAC' }))).toBe(true)
    expect(isPlayableAudioFile('Song.m4a', quality({ codec: 'AAC' }))).toBe(true)
    expect(isPlayableAudioFile('Song.m4a', quality({ codec: 'ALAC' }))).toBe(false)
  })

  it('accepts the measured WAV codecs and rejects ADPCM', () => {
    expect(isPlayableAudioFile('Song.wav', quality({ codec: 'PCM' }))).toBe(true)
    expect(isPlayableAudioFile('Song.wav', quality({ codec: 'PCM (s24le)' }))).toBe(true)
    expect(isPlayableAudioFile('Song.wav', quality({ codec: 'IEEE_FLOAT' }))).toBe(true)
    expect(isPlayableAudioFile('Song.wav', quality({ codec: 'non-PCM (65534)' }))).toBe(true)
    expect(isPlayableAudioFile('Song.wav', quality({ codec: 'DVI_ADPCM' }))).toBe(false)
  })

  it('rejects unsupported extensions even with a known codec', () => {
    expect(isPlayableAudioFile('Song.aiff', quality({ codec: 'PCM' }))).toBe(false)
  })
})
