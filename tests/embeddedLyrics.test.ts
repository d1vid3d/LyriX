import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { readEmbeddedLyrics } from '../src/main/lyrics/embedded'

const formatsDir = fileURLToPath(new URL('./e2e/fixtures/formats/', import.meta.url))

describe('embedded lyrics across formats', () => {
  it.each([
    '01 - FLAC.flac',
    '02 - MP3.mp3',
    '03 - Ogg Vorbis.ogg',
    '04 - Opus.opus',
    '05 - AAC.m4a'
  ])('reads line-timed lyrics from %s', async (name) => {
    const result = await readEmbeddedLyrics(join(formatsDir, name))
    expect(result?.tag).toBe('common.lyrics')
    expect(result?.text).toBe(
      [
        '[00:00.20]First format line',
        '[00:01.20]Second format line',
        '[00:02.40]Third format line'
      ].join('\n')
    )
  })

  it('returns null for a format without embedded lyrics', async () => {
    expect(await readEmbeddedLyrics(join(formatsDir, '06 - WAV.wav'))).toBeNull()
  })
})
