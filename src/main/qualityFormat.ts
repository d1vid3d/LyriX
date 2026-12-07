import type { IFormat } from 'music-metadata'
import type { TrackQuality } from '../shared/metadata'
import { cleanBoolean, cleanNumber, cleanText } from './tagValues'

/** Maps format facts to the small cached quality object. */
export function buildTrackQuality(format: Partial<IFormat>): TrackQuality {
  return {
    codec: cleanText(format.codec, 100),
    container: cleanText(format.container, 100),
    lossless: cleanBoolean(format.lossless),
    bitDepth: cleanNumber(format.bitsPerSample, { min: 1, max: 64, integer: true }),
    sampleRate: cleanNumber(format.sampleRate, {
      min: 1,
      max: 1_000_000,
      integer: true
    }),
    bitrate: cleanNumber(format.bitrate, { min: 1, max: 100_000_000 }),
    channels: cleanNumber(format.numberOfChannels, { min: 1, max: 64, integer: true }),
    codecProfile: cleanText(format.codecProfile, 50)
  }
}
