import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { collectAudioFiles } from '../src/main/library'

let roots: string[] = []

afterEach(async () => {
  for (const root of roots) await rm(root, { recursive: true, force: true })
  roots = []
})

describe('scanner audio formats', () => {
  it('collects every supported extension case-insensitively and ignores unsupported files', async () => {
    const root = await mkdtemp(join(tmpdir(), 'lyrix-scan-formats-'))
    roots.push(root)
    await mkdir(join(root, 'Nested'), { recursive: true })

    const files = [
      'Song.flac',
      'Song.MP3',
      'Song.ogg',
      'Song.opus',
      'Song.m4a',
      'Song.WAV',
      'Song.aiff',
      'Song.aac',
      'Song.oga',
      'Song.wma',
      'notes.txt',
      join('Nested', 'Nested.FLAC')
    ]
    for (const file of files) {
      await writeFile(join(root, file), 'fixture', 'utf8')
    }

    const collected = await collectAudioFiles(root)
    expect(collected.map((file) => basename(file.path)).sort()).toEqual([
      'Nested.FLAC',
      'Song.MP3',
      'Song.WAV',
      'Song.flac',
      'Song.m4a',
      'Song.ogg',
      'Song.opus'
    ])
    for (const file of collected) {
      expect(file.mtimeMs).toBeGreaterThan(0)
      expect(file.size).toBeGreaterThan(0)
    }
  })
})
