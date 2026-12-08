import { promises as fs } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { Album, Track } from '../src/shared/types'
import type { PlaylistFile } from '../src/shared/playlists'
import { nodeFsAdapter } from '../src/main/lyrixdata/fsAdapter'
import { LyrixDataStore } from '../src/main/lyrixdata/lyrixDataStore'
import { PlaylistsStore } from '../src/main/lyrixdata/playlistsStore'

function track(id: string, title: string, duration = 10): Track {
  return {
    id,
    title,
    artist: 'Artist',
    album: 'Album',
    albumArtist: 'Artist',
    trackNumber: 1,
    discNumber: null,
    year: null,
    duration,
    url: `media://track/${id}`
  }
}

const trackA = track('a'.repeat(40), 'Alpha')
const trackB = track('b'.repeat(40), 'Beta')

let roots: string[] = []

async function setup(options: { includeB?: boolean } = {}) {
  const root = await mkdtemp(join(tmpdir(), 'lyrix-playlists-'))
  roots.push(root)
  const album: Album = {
    id: 'album-1',
    title: 'Album',
    artist: 'Artist',
    year: null,
    coverUrl: 'media://cover/album-1',
    tracks: options.includeB === false ? [trackA] : [trackA, trackB]
  }
  const paths = new Map([
    [trackA.id, join(root, 'Album', 'Alpha.flac')],
    [trackB.id, join(root, 'Album', 'Beta.flac')]
  ])
  const lyrixData = new LyrixDataStore({
    fs: nodeFsAdapter,
    machineId: '11111111-1111-4111-8111-111111111111',
    appVersion: '0.1.0',
    onStatusChange: () => undefined
  })
  await lyrixData.bind(root)

  const states: string[][] = []
  const playlists = new PlaylistsStore({
    store: lyrixData,
    resolveTrackFile: (id) => paths.get(id) ?? null,
    onStateChange: (summaries) => states.push(summaries.map((summary) => summary.name))
  })
  await playlists.setLibrary(root, [album])

  return { root, album, paths, lyrixData, playlists, states }
}

function playlistPath(root: string, id: string): string {
  return join(root, 'LyrixData', 'playlists', `${id}.json`)
}

afterEach(async () => {
  for (const root of roots) await rm(root, { recursive: true, force: true })
  roots = []
})

describe('LyrixData playlist files', () => {
  it('rejects invalid playlist ids and only creates files inside playlists/<id>.json', async () => {
    const { root, lyrixData } = await setup()
    const valid = 'f'.repeat(32)

    expect(await lyrixData.readPlaylistFile('../escape')).toEqual({
      value: null,
      newerVersion: false,
      unreadable: false
    })
    expect(await lyrixData.readPlaylistFile(valid)).toEqual({
      value: null,
      newerVersion: false,
      unreadable: false
    })

    const file: PlaylistFile = {
      version: 1,
      id: 'F'.repeat(32),
      name: 'Bad',
      createdAt: 1,
      updatedAt: 1,
      items: [],
      writtenBy: lyrixData.makeWrittenBy()
    }
    const write = await lyrixData.writePlaylistFile('F'.repeat(32), file)
    expect(write.ok).toBe(false)
    expect(await fs.stat(join(root, 'LyrixData')).catch(() => null)).toBeNull()
  })

  it('creates the directory lazily and deletes the main file and .bak', async () => {
    const { root, lyrixData, playlists } = await setup()
    const created = await playlists.create('', [trackA.id])
    expect(created.ok).toBe(true)
    if (!created.ok) return

    const path = playlistPath(root, created.playlistId)
    expect(await fs.stat(path).then((stat) => stat.isFile())).toBe(true)
    await fs.writeFile(`${path}.bak`, 'backup', 'utf8')

    expect(await lyrixData.deletePlaylistFile(created.playlistId)).toEqual({ ok: true })
    expect(await fs.stat(path).catch(() => null)).toBeNull()
    expect(await fs.stat(`${path}.bak`).catch(() => null)).toBeNull()
  })
})

describe('PlaylistsStore', () => {
  it('creates default names, renames, and allows duplicate names', async () => {
    const { playlists } = await setup()
    const first = await playlists.create('', [])
    const second = await playlists.create('', [])
    const third = await playlists.create('Same', [])
    const fourth = await playlists.create('Same', [])

    expect(first.ok && second.ok && third.ok && fourth.ok).toBe(true)
    expect((await playlists.list()).map((summary) => summary.name)).toEqual([
      'Same',
      'Same',
      'Untitled playlist 2',
      'Untitled playlist'
    ])

    if (!first.ok) return
    expect(await playlists.rename(first.playlistId, 'Renamed')).toEqual({ ok: true })
    expect((await playlists.list()).some((summary) => summary.name === 'Renamed')).toBe(true)
  })

  it('moves sidebar playlists, keeps new ones at the top, and survives a reload', async () => {
    const { root, album, playlists } = await setup()
    const first = await playlists.create('First', [])
    const second = await playlists.create('Second', [])
    const third = await playlists.create('Third', [])
    if (!first.ok || !second.ok || !third.ok) throw new Error('create failed')

    expect((await playlists.list()).map((summary) => summary.name)).toEqual([
      'Third',
      'Second',
      'First'
    ])

    expect(await playlists.move(third.playlistId, 2)).toEqual({ ok: true })
    expect((await playlists.list()).map((summary) => summary.name)).toEqual([
      'Second',
      'First',
      'Third'
    ])

    const fourth = await playlists.create('Fourth', [])
    if (!fourth.ok) throw new Error('create failed')
    expect((await playlists.list()).map((summary) => summary.name)).toEqual([
      'Fourth',
      'Second',
      'First',
      'Third'
    ])

    await playlists.setLibrary(root, [album])
    expect((await playlists.list()).map((summary) => summary.name)).toEqual([
      'Fourth',
      'Second',
      'First',
      'Third'
    ])
  })

  it('adds duplicates and inserts at an index with stable distinct item ids', async () => {
    const { playlists } = await setup()
    const created = await playlists.create('Mix', [trackA.id])
    if (!created.ok) throw new Error('create failed')

    await playlists.addTracks(created.playlistId, [trackB.id, trackA.id], 1)
    const detail = await playlists.get(created.playlistId)

    expect(detail?.items.map((item) => item.title)).toEqual(['Alpha', 'Beta', 'Alpha'])
    expect(new Set(detail?.items.map((item) => item.itemId)).size).toBe(3)
    expect(detail?.items.every((item) => item.status === 'found')).toBe(true)
  })

  it('removes by itemId and moves to edges', async () => {
    const { playlists } = await setup()
    const created = await playlists.create('Mix', [trackA.id, trackB.id])
    if (!created.ok) throw new Error('create failed')
    const before = await playlists.get(created.playlistId)
    if (!before) throw new Error('missing detail')

    await playlists.moveItem(created.playlistId, before.items[1].itemId, 0)
    expect((await playlists.get(created.playlistId))?.items.map((item) => item.title)).toEqual([
      'Beta',
      'Alpha'
    ])

    await playlists.removeItems(created.playlistId, [before.items[0].itemId])
    expect((await playlists.get(created.playlistId))?.items.map((item) => item.title)).toEqual([
      'Beta'
    ])
  })

  it('reports missing items with stored fingerprint text and re-resolves on snapshot change', async () => {
    const { root, playlists } = await setup()
    const created = await playlists.create('Mix', [trackA.id, trackB.id])
    if (!created.ok) throw new Error('create failed')

    await playlists.setLibrary(root, [])
    const missing = await playlists.get(created.playlistId)
    expect(missing?.items.map((item) => item.status)).toEqual(['missing', 'missing'])
    expect(missing?.items[0]).toMatchObject({
      trackId: null,
      title: 'Alpha',
      artist: 'Artist',
      album: 'Album'
    })

    const summary = (await playlists.list()).find((item) => item.id === created.playlistId)
    expect(summary).toMatchObject({ trackCount: 0, missingCount: 2 })
  })

  it('removes missing items only when the index is available', async () => {
    const { playlists } = await setup()
    const created = await playlists.create('Mix', [trackA.id, trackB.id])
    if (!created.ok) throw new Error('create failed')

    await playlists.setLibrary(null, [])
    expect(await playlists.removeMissing(created.playlistId)).toEqual({
      ok: false,
      reason: 'unavailable'
    })
  })

  it('re-reads the file so external changes and unknown fields survive a mutation', async () => {
    const { root, lyrixData, playlists } = await setup()
    const created = await playlists.create('Mix', [trackA.id])
    if (!created.ok) throw new Error('create failed')

    const path = playlistPath(root, created.playlistId)
    const raw = JSON.parse(await fs.readFile(path, 'utf8'))
    raw.extraTopLevel = { keep: true }
    raw.items[0].note = 'keep item field'
    raw.items.push({
      itemId: '1'.repeat(16),
      ref: {
        path: 'Album/Beta.flac',
        fp: { title: 'Beta', artist: 'Artist', album: 'Album', durationSec: 10 }
      },
      addedAt: 5,
      note: 'external item'
    })
    await fs.writeFile(path, JSON.stringify(raw), 'utf8')

    await playlists.addTracks(created.playlistId, [trackB.id])
    const saved = JSON.parse(await fs.readFile(path, 'utf8'))
    expect(saved.extraTopLevel).toEqual({ keep: true })
    expect(saved.items.some((item: { note?: string }) => item.note === 'keep item field')).toBe(
      true
    )
    expect(saved.items.some((item: { note?: string }) => item.note === 'external item')).toBe(true)
    expect(await lyrixData.getStatus()).toMatchObject({ state: 'ready' })
  })

  it('heals relinked refs only on the next successful write', async () => {
    const { root, lyrixData, playlists } = await setup()
    const created = await playlists.create('Mix', [trackA.id])
    if (!created.ok) throw new Error('create failed')
    const path = playlistPath(root, created.playlistId)

    const movedPaths = new Map([[trackA.id, join(root, 'Moved', 'Album', 'Alpha.flac')]])
    const moved = new PlaylistsStore({
      store: lyrixData,
      resolveTrackFile: (id) => movedPaths.get(id) ?? null,
      onStateChange: () => undefined
    })
    await moved.setLibrary(root, [
      {
        id: 'album-1',
        title: 'Album',
        artist: 'Artist',
        year: null,
        coverUrl: '',
        tracks: [trackA]
      }
    ])
    expect((await moved.get(created.playlistId))?.items[0].status).toBe('relinked')
    expect(JSON.parse(await fs.readFile(path, 'utf8')).items[0].ref.path).toBe('Album/Alpha.flac')

    await moved.rename(created.playlistId, 'Healed')
    expect(JSON.parse(await fs.readFile(path, 'utf8')).items[0].ref.path).toBe(
      'Moved/Album/Alpha.flac'
    )
  })

  it('lists newer-version playlists as read-only and refuses mutations', async () => {
    const { root, playlists } = await setup()
    const id = 'c'.repeat(32)
    const dir = join(root, 'LyrixData', 'playlists')
    await fs.mkdir(dir, { recursive: true })
    await fs.writeFile(
      playlistPath(root, id),
      JSON.stringify({
        version: 99,
        id,
        name: 'Future',
        createdAt: 1,
        updatedAt: 2,
        items: [],
        writtenBy: {
          app: 'LyriX',
          appVersion: '9',
          machineId: '11111111-1111-4111-8111-111111111111',
          at: 1
        }
      }),
      'utf8'
    )

    expect((await playlists.list()).find((item) => item.id === id)?.readOnly).toBe(true)
    expect((await playlists.get(id))?.readOnly).toBe(true)
    expect(await playlists.rename(id, 'Nope')).toEqual({
      ok: false,
      reason: 'newer-version'
    })
  })

  it('skips unreadable files and counts them', async () => {
    const { root, playlists } = await setup()
    const created = await playlists.create('Good', [])
    const dir = join(root, 'LyrixData', 'playlists')
    await fs.mkdir(dir, { recursive: true })
    await fs.writeFile(join(dir, `${'d'.repeat(32)}.json`), '{broken', 'utf8')
    await fs.writeFile(join(dir, `${'e'.repeat(32)}.json.bak`), '{broken', 'utf8')

    const summaries = await playlists.list()
    expect(summaries.map((summary) => summary.name)).toEqual(['Good'])
    expect(playlists.getLastSkippedCount()).toBe(1)
    expect(created.ok).toBe(true)
  })

  it('switches libraries without leaking the previous summaries', async () => {
    const { lyrixData, playlists } = await setup()
    const otherRoot = await mkdtemp(join(tmpdir(), 'lyrix-playlists-other-'))
    roots.push(otherRoot)

    await playlists.create('Old', [])
    await lyrixData.bind(otherRoot)
    await playlists.setLibrary(otherRoot, [])
    expect(await playlists.list()).toEqual([])
  })
})

describe('playlist covers', () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9])

  function coverPath(root: string, id: string): string {
    return join(root, 'LyrixData', 'playlists', `${id}.jpg`)
  }

  async function coverOf(root: string, id: string): Promise<unknown> {
    return fs.readFile(playlistPath(root, id), 'utf8').then((raw) => JSON.parse(raw).cover ?? null)
  }

  it('stores a portable JPEG, stamps a version, and exposes a media URL', async () => {
    const { root, playlists } = await setup()
    const created = await playlists.create('Mix', [trackA.id])
    if (!created.ok) throw new Error('create failed')

    expect(await playlists.setCover(created.playlistId, jpeg, 'a1b2c3d4')).toEqual({ ok: true })
    expect(await fs.readFile(coverPath(root, created.playlistId))).toEqual(jpeg)
    expect(await coverOf(root, created.playlistId)).toEqual({ version: 'a1b2c3d4' })

    const url = `media://playlist-cover/${created.playlistId}?v=a1b2c3d4`
    expect((await playlists.list()).find((item) => item.id === created.playlistId)?.coverUrl).toBe(
      url
    )
    expect((await playlists.get(created.playlistId))?.coverUrl).toBe(url)
  })

  it('replaces the image and version, then removes both on clear', async () => {
    const { root, playlists } = await setup()
    const created = await playlists.create('Mix', [trackA.id])
    if (!created.ok) throw new Error('create failed')

    await playlists.setCover(created.playlistId, jpeg, 'a1b2c3d4')
    const next = Buffer.from([0xff, 0xd8, 0x11, 0x22, 0xff, 0xd9])
    await playlists.setCover(created.playlistId, next, 'b2c3d4e5')
    expect(await fs.readFile(coverPath(root, created.playlistId))).toEqual(next)
    expect(await coverOf(root, created.playlistId)).toEqual({ version: 'b2c3d4e5' })

    expect(await playlists.removeCover(created.playlistId)).toEqual({ ok: true })
    expect(await fs.stat(coverPath(root, created.playlistId)).catch(() => null)).toBeNull()
    expect(await coverOf(root, created.playlistId)).toBeNull()
    expect((await playlists.get(created.playlistId))?.coverUrl).toBeNull()
  })

  it('keeps the cover stamp across other mutations and deletes it with the playlist', async () => {
    const { root, playlists } = await setup()
    const created = await playlists.create('Mix', [trackA.id])
    if (!created.ok) throw new Error('create failed')

    await playlists.setCover(created.playlistId, jpeg, 'a1b2c3d4')
    await playlists.rename(created.playlistId, 'Renamed')
    expect(await coverOf(root, created.playlistId)).toEqual({ version: 'a1b2c3d4' })

    await playlists.delete(created.playlistId)
    expect(await fs.stat(coverPath(root, created.playlistId)).catch(() => null)).toBeNull()
  })

  it('ignores malformed stamps and refuses invalid versions or empty bytes', async () => {
    const { root, playlists } = await setup()
    const created = await playlists.create('Mix', [])
    if (!created.ok) throw new Error('create failed')

    const path = playlistPath(root, created.playlistId)
    const raw = JSON.parse(await fs.readFile(path, 'utf8'))
    raw.cover = { version: 'not-hex!' }
    await fs.writeFile(path, JSON.stringify(raw), 'utf8')
    expect((await playlists.list()).find((item) => item.id === created.playlistId)?.coverUrl).toBe(
      null
    )

    expect(await playlists.setCover(created.playlistId, jpeg, 'nope')).toEqual({
      ok: false,
      reason: 'invalid'
    })
    expect(await playlists.setCover(created.playlistId, Buffer.alloc(0), 'a1b2c3d4')).toEqual({
      ok: false,
      reason: 'invalid'
    })
  })

  it('treats clearing a playlist without a cover as a no-op', async () => {
    const { root, playlists } = await setup()
    const created = await playlists.create('Mix', [])
    if (!created.ok) throw new Error('create failed')
    const before = await fs.readFile(playlistPath(root, created.playlistId), 'utf8')

    expect(await playlists.removeCover(created.playlistId)).toEqual({ ok: true })
    expect(await fs.readFile(playlistPath(root, created.playlistId), 'utf8')).toBe(before)
  })
})
