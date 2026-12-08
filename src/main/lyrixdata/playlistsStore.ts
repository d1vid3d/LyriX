import { randomBytes } from 'node:crypto'
import type { Album, Track } from '../../shared/types'
import {
  comparePlaylistNames,
  MAX_PLAYLISTS,
  MAX_PLAYLIST_ITEMS,
  nextUntitledPlaylistName,
  normalizePlaylistName,
  parsePlaylistCover,
  playlistCoverUrl,
  PLAYLIST_COVER_VERSION_PATTERN
} from '../../shared/playlists'
import type {
  PlaylistDetailView,
  PlaylistFile,
  PlaylistFileItem,
  PlaylistItemView,
  PlaylistSummary,
  PlaylistsFailureReason
} from '../../shared/playlists'
import type { LyrixDataStore } from './lyrixDataStore'
import { isValidPlaylistFileItem, PLAYLIST_FILE_VERSION } from './playlistsFormat'
import { buildRefIndex, createTrackRef, resolveTrackRef } from './trackRef'
import type { TrackRefIndex, TrackRefSource } from './trackRef'

export interface PlaylistsStoreOptions {
  store: LyrixDataStore
  resolveTrackFile(trackId: string): string | null
  onStateChange(summaries: PlaylistSummary[]): void
}

export type PlaylistResult = { ok: true } | { ok: false; reason: PlaylistsFailureReason }

export type PlaylistCreateWriteResult =
  { ok: true; playlistId: string } | { ok: false; reason: PlaylistsFailureReason }

type ReadResult =
  | { ok: true; file: PlaylistFile; readOnly: boolean }
  | { ok: false; reason: PlaylistsFailureReason }

function newPlaylistId(): string {
  return randomBytes(16).toString('hex')
}

function newItemId(): string {
  return randomBytes(8).toString('hex')
}

function toFailure(reason: string): PlaylistsFailureReason {
  if (
    reason === 'read-only' ||
    reason === 'unavailable' ||
    reason === 'newer-version' ||
    reason === 'not-found'
  ) {
    return reason
  }
  return 'unavailable'
}

/** Playlist storage: one versioned file per playlist, read-modify-write on every mutation. */
export class PlaylistsStore {
  private readonly options: PlaylistsStoreOptions
  private root: string | null = null
  private index: TrackRefIndex | null = null
  private trackById = new Map<string, TrackRefSource>()
  private summaries: PlaylistSummary[] = []
  private mutationChain: Promise<unknown> = Promise.resolve()
  private lastSkippedCount = 0

  constructor(options: PlaylistsStoreOptions) {
    this.options = options
  }

  getSummaries(): readonly PlaylistSummary[] {
    return this.summaries
  }

  getLastSkippedCount(): number {
    return this.lastSkippedCount
  }

  getRefIndex(): TrackRefIndex | null {
    return this.index
  }

  getRoot(): string | null {
    return this.root
  }

  getTrackFilePath(trackId: string): string | null {
    return this.trackById.get(trackId)?.filePath ?? null
  }

  async setLibrary(
    root: string | null,
    albums: readonly Album[]
  ): Promise<readonly PlaylistSummary[]> {
    this.root = root
    this.buildIndex(albums)
    await this.reload()
    return this.summaries
  }

  async reload(): Promise<readonly PlaylistSummary[]> {
    this.summaries = await this.readSummaries()
    this.options.onStateChange([...this.summaries])
    return this.summaries
  }

  /** Directory listing; always reflects the current files on disk. */
  async list(): Promise<PlaylistSummary[]> {
    this.summaries = await this.readSummaries()
    return [...this.summaries]
  }

  async get(id: string): Promise<PlaylistDetailView | null> {
    const read = await this.read(id)
    if (!read.ok || !this.index || read.file.id !== id) return null

    return {
      id: read.file.id,
      name: read.file.name,
      readOnly: read.readOnly,
      items: this.storedItems(read.file).map((item) => this.toView(item)),
      coverUrl: this.coverUrlFor(read.file)
    }
  }

  async create(
    name: string | undefined,
    trackIds: readonly string[] = []
  ): Promise<PlaylistCreateWriteResult> {
    const existing = await this.readSummaries()
    let chosen = normalizePlaylistName(name ?? '')
    if (chosen === null) {
      if (typeof name === 'string' && name.trim() !== '') return { ok: false, reason: 'invalid' }
      chosen = nextUntitledPlaylistName(existing.map((summary) => summary.name))
    }
    if (existing.length >= MAX_PLAYLISTS) return { ok: false, reason: 'invalid' }

    const now = Date.now()
    const file: PlaylistFile = {
      version: PLAYLIST_FILE_VERSION,
      id: newPlaylistId(),
      name: chosen,
      createdAt: now,
      updatedAt: now,
      items: this.itemsFromTrackIds(trackIds, now),
      writtenBy: this.options.store.makeWrittenBy()
    }

    const write = await this.options.store.writePlaylistFile(file.id, file)
    if (!write.ok) return { ok: false, reason: toFailure(write.reason) }

    // New playlists always open at the top; the order is persisted beside the library metadata.
    await this.options.store.writePlaylistOrder([file.id, ...existing.map((summary) => summary.id)])
    await this.reload()
    return { ok: true, playlistId: file.id }
  }

  async rename(id: string, name: string): Promise<PlaylistResult> {
    const normalized = normalizePlaylistName(name)
    if (normalized === null) return { ok: false, reason: 'invalid' }

    return this.mutate(id, (file, now) => {
      if (file.name === normalized) return null
      return { ...file, name: normalized, updatedAt: now }
    })
  }

  async delete(id: string): Promise<PlaylistResult> {
    return this.enqueueMutation(async () => {
      const result = await this.options.store.deletePlaylistFile(id)
      if (!result.ok) return { ok: false, reason: toFailure(result.reason) }
      await this.reload()
      return { ok: true }
    })
  }

  async addTracks(
    id: string,
    trackIds: readonly string[],
    index?: number
  ): Promise<PlaylistResult> {
    return this.mutate(id, (file, now) => {
      const additions = this.itemsFromTrackIds(trackIds, now).slice(
        0,
        Math.max(0, MAX_PLAYLIST_ITEMS - file.items.length)
      )
      if (additions.length === 0) return null

      const items = [...file.items]
      const at = index === undefined ? items.length : clamp(Math.trunc(index), 0, items.length)
      items.splice(at, 0, ...additions)
      return { ...file, items, updatedAt: now }
    })
  }

  async removeItems(id: string, itemIds: readonly string[]): Promise<PlaylistResult> {
    const remove = new Set(itemIds)
    return this.mutate(id, (file, now) => {
      const items = file.items.filter((item) => !remove.has(item.itemId))
      return items.length === file.items.length ? null : { ...file, items, updatedAt: now }
    })
  }

  async moveItem(id: string, itemId: string, toIndex: number): Promise<PlaylistResult> {
    return this.mutate(id, (file, now) => {
      const from = file.items.findIndex((item) => item.itemId === itemId)
      if (from < 0) return null
      const to = clamp(Math.trunc(toIndex), 0, file.items.length - 1)
      if (to === from) return null

      const items = [...file.items]
      const [item] = items.splice(from, 1)
      items.splice(to, 0, item)
      return { ...file, items, updatedAt: now }
    })
  }

  async removeMissing(id: string): Promise<PlaylistResult> {
    if (!this.index) return { ok: false, reason: 'unavailable' }
    return this.mutate(id, (file, now) => {
      const items = file.items.filter((item) => this.resolveItem(item).status !== 'missing')
      return items.length === file.items.length ? null : { ...file, items, updatedAt: now }
    })
  }

  /** Moves a whole playlist in the sidebar order persisted in library.json. */
  async move(id: string, toIndex: number): Promise<PlaylistResult> {
    return this.enqueueMutation(async () => {
      const summaries = await this.readSummaries()
      const from = summaries.findIndex((summary) => summary.id === id)
      if (from < 0) return { ok: false, reason: 'not-found' }

      const to = clamp(Math.trunc(toIndex), 0, summaries.length - 1)
      if (to === from) return { ok: true }

      const order = summaries.map((summary) => summary.id)
      const [moved] = order.splice(from, 1)
      order.splice(to, 0, moved)

      const write = await this.options.store.writePlaylistOrder(order)
      if (!write.ok) return { ok: false, reason: toFailure(write.reason) }

      await this.reload()
      return { ok: true }
    })
  }

  /** Replaces the portable cover JPEG and stamps its version into the playlist file. */
  async setCover(id: string, jpeg: Uint8Array, version: string): Promise<PlaylistResult> {
    if (!PLAYLIST_COVER_VERSION_PATTERN.test(version) || jpeg.length === 0) {
      return { ok: false, reason: 'invalid' }
    }

    return this.enqueueMutation(async () => {
      const read = await this.read(id)
      if (!read.ok) return { ok: false, reason: read.reason }
      if (read.readOnly) return { ok: false, reason: 'newer-version' }

      const write = await this.options.store.writePlaylistCoverFile(id, jpeg)
      if (!write.ok) return { ok: false, reason: toFailure(write.reason) }

      const payload: PlaylistFile = {
        ...read.file,
        items: this.storedItems(read.file),
        cover: { version },
        version: PLAYLIST_FILE_VERSION,
        updatedAt: Date.now(),
        writtenBy: this.options.store.makeWrittenBy()
      }
      const json = await this.options.store.writePlaylistFile(id, payload)
      if (!json.ok) return { ok: false, reason: toFailure(json.reason) }

      await this.reload()
      return { ok: true }
    })
  }

  /** Clears the custom cover and falls back to the first track's album cover. */
  async removeCover(id: string): Promise<PlaylistResult> {
    return this.enqueueMutation(async () => {
      const read = await this.read(id)
      if (!read.ok) return { ok: false, reason: read.reason }
      if (read.readOnly) return { ok: false, reason: 'newer-version' }
      if (!parsePlaylistCover(read.file.cover)) return { ok: true }

      const payload: PlaylistFile = {
        ...read.file,
        items: this.storedItems(read.file),
        version: PLAYLIST_FILE_VERSION,
        updatedAt: Date.now(),
        writtenBy: this.options.store.makeWrittenBy()
      }
      delete payload.cover
      const json = await this.options.store.writePlaylistFile(id, payload)
      if (!json.ok) return { ok: false, reason: toFailure(json.reason) }

      await this.options.store.deletePlaylistCoverFile(id)
      await this.reload()
      return { ok: true }
    })
  }

  /** Mirrors the LyrixData status so the picker skips the dialog when writes are blocked. */
  getWriteBlock(): PlaylistsFailureReason | null {
    const state = this.options.store.getStatus().state
    if (state === 'read-only') return 'read-only'
    if (state === 'newer-version') return 'newer-version'
    if (state === 'unavailable') return 'unavailable'
    return null
  }

  private async read(id: string): Promise<ReadResult> {
    const read = await this.options.store.readPlaylistFile(id)
    if (!read.value) {
      return { ok: false, reason: read.newerVersion ? 'newer-version' : 'not-found' }
    }
    return { ok: true, file: read.value, readOnly: read.newerVersion }
  }

  private storedItems(file: PlaylistFile): PlaylistFileItem[] {
    const items: PlaylistFileItem[] = []
    for (const raw of file.items) {
      if (!isValidPlaylistFileItem(raw)) continue
      if (items.length >= MAX_PLAYLIST_ITEMS) break
      items.push(raw)
    }
    return items
  }

  private toView(item: PlaylistFileItem): PlaylistItemView {
    const resolved = this.resolveItem(item)
    const track = resolved.status === 'missing' ? null : resolved.track
    return {
      itemId: item.itemId,
      status: resolved.status,
      trackId: track?.id ?? null,
      addedAt: item.addedAt,
      title: track?.title ?? item.ref.fp.title,
      artist: track?.artist ?? item.ref.fp.artist,
      album: track?.album ?? item.ref.fp.album,
      durationSec: track?.duration ?? item.ref.fp.durationSec
    }
  }

  private resolveItem(item: PlaylistFileItem): ReturnType<typeof resolveTrackRef> {
    if (!this.index) return { status: 'missing' }
    return resolveTrackRef(item.ref, this.index)
  }

  private itemsFromTrackIds(trackIds: readonly string[], now: number): PlaylistFileItem[] {
    const root = this.root
    if (!root) return []
    const items: PlaylistFileItem[] = []
    for (const trackId of trackIds) {
      if (items.length >= MAX_PLAYLIST_ITEMS) break
      const source = this.trackById.get(trackId)
      if (!source) continue
      const ref = createTrackRef(source.track, root, source.filePath)
      if (!ref) continue
      items.push({ itemId: newItemId(), ref, addedAt: now })
    }
    return items
  }

  private async mutate(
    id: string,
    apply: (file: PlaylistFile, now: number) => PlaylistFile | null
  ): Promise<PlaylistResult> {
    return this.enqueueMutation(async () => {
      const read = await this.read(id)
      if (!read.ok) return { ok: false, reason: read.reason }
      if (read.readOnly) return { ok: false, reason: 'newer-version' }

      const now = Date.now()
      const next = apply({ ...read.file, items: this.storedItems(read.file) }, now)
      if (!next) return { ok: true }

      const healedItems = next.items.map((item) => this.heal(item))
      const payload: PlaylistFile = {
        ...next,
        items: healedItems,
        version: PLAYLIST_FILE_VERSION,
        updatedAt: now,
        writtenBy: this.options.store.makeWrittenBy()
      }
      const write = await this.options.store.writePlaylistFile(id, payload)
      if (!write.ok) return { ok: false, reason: toFailure(write.reason) }

      await this.reload()
      return { ok: true }
    })
  }

  private heal(item: PlaylistFileItem): PlaylistFileItem {
    const resolution = this.resolveItem(item)
    if (resolution.status !== 'relinked') return item
    return { ...item, ref: resolution.healedRef }
  }

  private enqueueMutation<T>(operation: () => Promise<T>): Promise<T> {
    const run = () => operation()
    const result = this.mutationChain.then(run, run)
    this.mutationChain = result.then(
      () => undefined,
      () => undefined
    )
    return result
  }

  private async readSummaries(): Promise<PlaylistSummary[]> {
    const ids = await this.options.store.listPlaylistIds()
    const summaries: PlaylistSummary[] = []
    let skipped = 0

    for (const id of ids) {
      const read = await this.options.store.readPlaylistFile(id)
      if (!read.value || read.value.id !== id) {
        if (read.unreadable) skipped += 1
        continue
      }
      summaries.push(this.summaryFor(read.value, read.newerVersion))
    }

    this.lastSkippedCount = skipped
    const order = await this.options.store.readPlaylistOrder()
    const orderIndex = new Map(order.map((id, index) => [id, index]))
    const ordered = summaries
      .filter((summary) => orderIndex.has(summary.id))
      .sort((a, b) => (orderIndex.get(a.id) ?? 0) - (orderIndex.get(b.id) ?? 0))
    const unordered = summaries
      .filter((summary) => !orderIndex.has(summary.id))
      .sort((a, b) => comparePlaylistNames(a.name, b.name))

    return [...unordered, ...ordered].slice(0, MAX_PLAYLISTS)
  }

  private summaryFor(file: PlaylistFile, readOnly: boolean): PlaylistSummary {
    const items = this.storedItems(file)
    let trackCount = 0
    let missingCount = 0
    let durationSec = 0
    let coverTrackId: string | null = null

    for (const item of items) {
      const resolved = this.resolveItem(item)
      if (resolved.status === 'missing') {
        missingCount += 1
        continue
      }

      trackCount += 1
      durationSec += resolved.track.duration
      if (!coverTrackId) coverTrackId = resolved.track.id
    }

    return {
      id: file.id,
      name: file.name,
      trackCount,
      missingCount,
      durationSec,
      updatedAt: file.updatedAt,
      readOnly,
      coverTrackId,
      coverUrl: this.coverUrlFor(file)
    }
  }

  private coverUrlFor(file: PlaylistFile): string | null {
    const cover = parsePlaylistCover(file.cover)
    return cover ? playlistCoverUrl(file.id, cover.version) : null
  }

  private buildIndex(albums: readonly Album[]): void {
    const sources: Array<{ track: Track; filePath: string }> = []
    this.trackById = new Map()

    const root = this.root
    if (!root) {
      this.index = null
      return
    }

    for (const album of albums) {
      for (const track of album.tracks) {
        const filePath = this.options.resolveTrackFile(track.id)
        if (filePath) sources.push({ track, filePath })
      }
    }

    this.index = buildRefIndex(sources, root)
    for (const source of this.index.byPath.values()) {
      this.trackById.set(source.track.id, source)
    }
  }
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.min(Math.max(value, min), max)
}
