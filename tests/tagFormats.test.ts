import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { isPlayableAudioFile } from '../src/main/audioFormats'
import { readTrackTags } from '../src/main/tags'

const formatsDir = fileURLToPath(new URL('./e2e/fixtures/formats/', import.meta.url))

async function readFixture(name: string) {
  const filePath = join(formatsDir, name)
  const stats = await stat(filePath)
  return { filePath, entry: await readTrackTags(filePath, stats.mtimeMs, stats.size) }
}

describe('non-FLAC tag reads', () => {
  it('reads MP3 tags, duration and quality', async () => {
    const { entry } = await readFixture('02 - MP3.mp3')
    expect(entry.title).toBe('MP3 Track')
    expect(entry.artist).toBe('Format Artist')
    expect(entry.album).toBe('Format Album')
    expect(entry.albumArtist).toBe('Format Artist')
    expect(entry.trackNumber).toBe(2)
    expect(entry.duration).toBeCloseTo(3.03, 1)
    expect(entry.quality).toMatchObject({
      codec: 'MPEG 1 Layer 3',
      container: 'MPEG',
      lossless: false,
      sampleRate: 44100,
      channels: 2
    })
    expect(entry.extras.composer).toEqual(['Format Composer'])
    expect(entry.extras.catalogNumber).toEqual(['FMT-001'])
  })

  it('reads Ogg Vorbis and Opus tags and quality', async () => {
    const vorbis = await readFixture('03 - Ogg Vorbis.ogg')
    expect(vorbis.entry.title).toBe('Vorbis Track')
    expect(vorbis.entry.quality).toMatchObject({
      codec: 'Vorbis I',
      container: 'Ogg',
      lossless: false,
      sampleRate: 44100
    })

    const opus = await readFixture('04 - Opus.opus')
    expect(opus.entry.title).toBe('Opus Track')
    expect(opus.entry.quality).toMatchObject({
      codec: 'Opus',
      container: 'Ogg',
      lossless: false,
      sampleRate: 48000
    })
  })

  it('reads AAC-in-M4A tags and quality', async () => {
    const { entry } = await readFixture('05 - AAC.m4a')
    expect(entry.title).toBe('AAC Track')
    expect(entry.quality).toMatchObject({
      codec: 'MPEG-4/AAC',
      container: 'M4A/isom/iso2',
      lossless: false,
      sampleRate: 44100,
      channels: 2
    })
    expect(entry.extras.composer).toEqual(['Format Composer'])
  })

  it('reads PCM WAV tags with the artist fallback for missing album artist', async () => {
    const { entry } = await readFixture('06 - WAV.wav')
    expect(entry.title).toBe('WAV Track')
    expect(entry.artist).toBe('Format Artist')
    expect(entry.albumArtist).toBe('Format Artist')
    expect(entry.trackNumber).toBe(6)
    expect(entry.quality).toMatchObject({
      codec: 'PCM',
      container: 'WAVE',
      lossless: true,
      bitDepth: 16,
      sampleRate: 44100,
      channels: 2
    })
  })

  it('reads 24-bit and 32-bit-float WAV quality', async () => {
    const wav24 = await readFixture('07 - WAV 24-bit.wav')
    expect(wav24.entry.title).toBe('WAV 24-bit Track')
    expect(wav24.entry.quality).toMatchObject({
      codec: 'non-PCM (65534)',
      container: 'WAVE',
      lossless: true,
      bitDepth: 24,
      sampleRate: 44100
    })

    const wavFloat = await readFixture('08 - WAV 32-bit float.wav')
    expect(wavFloat.entry.title).toBe('WAV Float Track')
    expect(wavFloat.entry.quality).toMatchObject({
      codec: 'IEEE_FLOAT',
      container: 'WAVE',
      lossless: false,
      bitDepth: 32,
      sampleRate: 44100
    })
  })

  it('keeps the supported fixtures playable and rejects the negative controls', async () => {
    const supported = [
      '01 - FLAC.flac',
      '02 - MP3.mp3',
      '03 - Ogg Vorbis.ogg',
      '04 - Opus.opus',
      '05 - AAC.m4a',
      '06 - WAV.wav',
      '07 - WAV 24-bit.wav',
      '08 - WAV 32-bit float.wav'
    ]
    for (const name of supported) {
      const { filePath, entry } = await readFixture(name)
      expect(isPlayableAudioFile(filePath, entry.quality), name).toBe(true)
    }

    const unsupported = ['09 - ALAC.m4a', '10 - Speex.ogg', '11 - ADPCM.wav', '12 - AIFF.aiff']
    for (const name of unsupported) {
      const { filePath, entry } = await readFixture(name)
      expect(isPlayableAudioFile(filePath, entry.quality), name).toBe(false)
    }
  })
})
