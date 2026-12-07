import { describe, expect, it } from 'vitest'
import { buildTrackQuality } from '../src/main/qualityFormat'

describe('buildTrackQuality', () => {
  it('maps a lossless FLAC format', () => {
    expect(
      buildTrackQuality({
        codec: 'FLAC',
        container: 'FLAC',
        lossless: true,
        bitsPerSample: 24,
        sampleRate: 96000,
        bitrate: 2300000,
        numberOfChannels: 2
      })
    ).toEqual({
      codec: 'FLAC',
      container: 'FLAC',
      lossless: true,
      bitDepth: 24,
      sampleRate: 96000,
      bitrate: 2300000,
      channels: 2,
      codecProfile: null
    })
  })

  it('maps an MP3 codec profile and rejects invalid numerics', () => {
    expect(
      buildTrackQuality({
        codec: 'MPEG 1 Layer 3',
        container: 'MPEG',
        lossless: false,
        bitsPerSample: 0,
        sampleRate: Number.NaN,
        bitrate: -1,
        numberOfChannels: 2.8,
        codecProfile: 'V2'
      })
    ).toEqual({
      codec: 'MPEG 1 Layer 3',
      container: 'MPEG',
      lossless: false,
      bitDepth: null,
      sampleRate: null,
      bitrate: null,
      channels: 2,
      codecProfile: 'V2'
    })
  })

  it('returns empty values for an empty format', () => {
    expect(buildTrackQuality({})).toEqual({
      codec: null,
      container: null,
      lossless: null,
      bitDepth: null,
      sampleRate: null,
      bitrate: null,
      channels: null,
      codecProfile: null
    })
  })
})
