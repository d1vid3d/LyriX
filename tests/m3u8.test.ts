import { describe, expect, it } from 'vitest'
import { isAbsolute, join, relative } from 'node:path'
import { MAX_M3U8_ENTRIES, parseM3u8, writeM3u8 } from '../src/main/lyrixdata/m3u8'

const track = (filePath: string | null, title = 'Song', artist = 'Artist') => ({
  filePath,
  durationSec: 65.4,
  artist,
  title
})

describe('writeM3u8', () => {
  it('writes no BOM, EXT tags, relative forward-slash paths, and skips missing tracks', () => {
    const root = join('C:', 'library')
    const target = join(root, 'playlists', 'Mix.m3u8')
    const result = writeM3u8({
      name: 'Mix',
      targetPath: target,
      tracks: [track(join(root, 'Album', 'One.flac'), 'One'), track(null)]
    })

    expect(result.exported).toBe(1)
    expect(result.skipped).toBe(1)
    expect(result.text.charCodeAt(0)).not.toBe(0xfeff)
    expect(result.text).toContain('#EXTM3U\n#PLAYLIST:Mix\n')
    expect(result.text).toContain('#EXTINF:65,Artist - One\n')
    expect(result.text).toContain('../Album/One.flac')
    expect(result.text).not.toContain('\\')
  })

  it('uses the absolute path only when no relative path exists', () => {
    if (process.platform !== 'win32') return
    const result = writeM3u8({
      name: 'Mix',
      targetPath: 'D:\\out\\Mix.m3u8',
      tracks: [track('C:\\Music\\One.flac')]
    })
    expect(result.text).toContain('C:/Music/One.flac')
  })

  it('covers target beside and above the library', () => {
    const base = join('C:', 'base')
    const library = join(base, 'library')
    const beside = writeM3u8({
      name: 'Mix',
      targetPath: join(base, 'out', 'Mix.m3u8'),
      tracks: [track(join(library, 'Album', 'One.flac'))]
    })
    const above = writeM3u8({
      name: 'Mix',
      targetPath: join(library, 'Mix.m3u8'),
      tracks: [track(join(library, 'Album', 'One.flac'))]
    })

    expect(beside.text).toContain('../library/Album/One.flac')
    expect(above.text).toContain('Album/One.flac')
    expect(isAbsolute(relative(join(base, 'out'), join(library, 'Album', 'One.flac')))).toBe(false)
  })
})

describe('parseM3u8', () => {
  it('tolerates BOM, CRLF, comments, backslashes, and file URLs', () => {
    const parsed = parseM3u8(
      '\ufeff#EXTM3U\r\n' +
        '# comment\r\n' +
        '#PLAYLIST:My List\r\n' +
        '#EXTINF:10,Artist - Title, with comma\r\n' +
        'folder\\song.flac\r\n' +
        'file:///C:/Music/Other%20Song.flac\r\n' +
        '\r\n'
    )

    expect(parsed.playlistName).toBe('My List')
    expect(parsed.entries).toHaveLength(2)
    expect(parsed.entries[0]).toMatchObject({
      path: 'folder/song.flac',
      artist: 'Artist',
      title: 'Title, with comma',
      durationSec: 10,
      line: 5
    })
    expect(parsed.entries[1].path.replace(/\\/g, '/')).toContain('Other Song.flac')
  })

  it('ignores garbage comments and caps entries', () => {
    const lines = ['#EXTM3U', '#nonsense', 'not-a-comment']
    for (let index = 0; index < MAX_M3U8_ENTRIES + 5; index += 1) {
      lines.push(`file-${index}.flac`)
    }
    const parsed = parseM3u8(lines.join('\n'))
    expect(parsed.entries).toHaveLength(MAX_M3U8_ENTRIES)
  })
})
