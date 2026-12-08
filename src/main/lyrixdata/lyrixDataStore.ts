import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import type { LyrixDataStatus } from '../../shared/types'
import type { PlaylistFile } from '../../shared/playlists'
import { isValidPlaylistId, MAX_PLAYLISTS } from '../../shared/playlists'
import type { FsAdapter, FsFailureReason } from './fsAdapter'
import { classifyFsError, isNotFound } from './fsAdapter'
import {
  FAVORITES_FILE_VERSION,
  historyRecordingFromLibrary,
  LIBRARY_FILE_VERSION,
  makeWrittenBy,
  playlistOrderFromLibrary,
  validateFavoritesFile,
  validateLibraryFile
} from './formats'
import type { FavoritesFile, FavoritesFileItem, LibraryFile } from './formats'
import {
  findLyrixDataDirName,
  isAllowedLyrixDataFile,
  LYRIXDATA_DIR_NAME,
  README_CONTENT
} from './paths'
import { PLAYLIST_FILE_VERSION, validatePlaylistFile } from './playlistsFormat'
import { VersionedStore } from './versionedStore'

export interface LyrixDataStoreOptions {
  fs: FsAdapter
  machineId: string
  appVersion: string
  onStatusChange(status: LyrixDataStatus): void
}

export type FavoritesFileWriteResult =
  { ok: true } | { ok: false; reason: FsFailureReason | 'newer-version' }

export type PlaylistFileWriteResult =
  { ok: true } | { ok: false; reason: FsFailureReason | 'newer-version' | 'not-found' }

export type LineWriteResult =
  | { ok: true }
  | { ok: false; reason: FsFailureReason | 'newer-version' | 'not-created' | 'invalid' }

export interface HistoryRecordingRead {
  enabled: boolean
  newerVersion: boolean
}

export interface PlaylistFileRead {
  value: PlaylistFile | null
  newerVersion: boolean
  /** True when a playlist file exists but neither it nor its .bak could be parsed. */
  unreadable: boolean
}

const PLAYLISTS_DIR_NAME = 'playlists'

const README_NAME = 'README.txt'
const LIBRARY_NAME = 'library.json'
const FAVORITES_NAME = 'favorites.json'

/**
 * One bound LyrixData folder. Every path is captured per bind and every write carries a generation
 * guard, so a slow operation from library A can never land in library B. Reads are always allowed.
 */
export class LyrixDataStore {
  private readonly options: LyrixDataStoreOptions
  private root: string | null = null
  private dirName = LYRIXDATA_DIR_NAME
  private dirPath: string | null = null
  private generation = 0
  private libraryId: string | null = null
  private libraryStore: VersionedStore<LibraryFile> | null = null
  private favoritesStore: VersionedStore<FavoritesFile> | null = null
  private status: LyrixDataStatus = {
    state: 'unbound',
    writable: false,
    libraryId: null,
    message: null
  }
  private writeChain: Promise<unknown> = Promise.resolve()

  constructor(options: LyrixDataStoreOptions) {
    this.options = options
  }

  getStatus(): LyrixDataStatus {
    return this.status
  }

  getLibraryId(): string | null {
    return this.libraryId
  }

  getRoot(): string | null {
    return this.root
  }

  async bind(root: string | null): Promise<LyrixDataStatus> {
    const generation = ++this.generation
    this.root = root
    this.dirName = LYRIXDATA_DIR_NAME
    this.dirPath = null
    this.libraryId = null
    this.libraryStore = null
    this.favoritesStore = null

    if (!root) {
      this.setStatus({
        state: 'unbound',
        writable: false,
        libraryId: null,
        message: null
      })
      return this.status
    }

    try {
      const entries = await this.options.fs.readdir(root)
      if (generation !== this.generation) return this.status

      const found = findLyrixDataDirName(entries.map((entry) => entry.name))
      if (!found) {
        this.prepareStores(LYRIXDATA_DIR_NAME)
        this.setStatus({
          state: 'not-created',
          writable: true,
          libraryId: null,
          message: null
        })
        return this.status
      }

      this.dirName = found
      this.prepareStores(found)
      await this.detectExisting(generation)
      return this.status
    } catch (error) {
      if (generation !== this.generation) return this.status
      this.fail(classifyFsError(error), error)
      return this.status
    }
  }

  /** Creates the folder, README, and library.json on the first write only. */
  async ensureCreated(): Promise<boolean> {
    const generation = this.generation
    const root = this.root
    const dirPath = this.dirPath

    return this.enqueue(async () => {
      if (!root || !dirPath) {
        this.setStatus({ state: 'unbound', writable: false, libraryId: null, message: null })
        return false
      }
      if (generation !== this.generation) return false
      if (this.status.state === 'newer-version') return false

      try {
        await this.options.fs.mkdir(dirPath)
        const stats = await this.options.fs.lstat(dirPath)
        if (generation !== this.generation) return false
        if (stats.isSymbolicLink() || !stats.isDirectory()) {
          this.setStatus({
            state: 'read-only',
            writable: false,
            libraryId: this.libraryId,
            message: 'The LyrixData folder is a symbolic link, so LyriX will not use it.'
          })
          return false
        }

        if (!(await this.exists(join(dirPath, README_NAME)))) {
          await this.options.fs.writeFile(join(dirPath, README_NAME), README_CONTENT)
        }

        const store = this.libraryStore
        if (!store) return false

        const read = await store.read()
        if (generation !== this.generation) return false

        let library = read.value
        if (!library) {
          library = {
            version: LIBRARY_FILE_VERSION,
            libraryId: randomUUID(),
            createdAt: Date.now(),
            writtenBy: makeWrittenBy(this.options.appVersion, this.options.machineId)
          }
          const write = await store.write(library)
          if (generation !== this.generation) return false
          if (!write.ok) {
            this.failWrite(write.reason)
            return false
          }
        }

        this.libraryId = library.libraryId
        this.setStatus({
          state: 'ready',
          writable: true,
          libraryId: library.libraryId,
          message: null
        })
        return true
      } catch (error) {
        if (generation !== this.generation) return false
        this.fail(classifyFsError(error), error)
        return false
      }
    })
  }

  async readFavorites(): Promise<{
    items: FavoritesFileItem[]
    newerVersion: boolean
  }> {
    const store = this.favoritesStore
    if (!store) return { items: [], newerVersion: false }

    const read = await store.read()
    if (!read.value) return { items: [], newerVersion: read.newerVersion }
    return {
      items: read.value.items,
      newerVersion: read.newerVersion
    }
  }

  getMachineId(): string {
    return this.options.machineId
  }

  /** WrittenBy stamp for a file owned by this store. */
  makeWrittenBy(): ReturnType<typeof makeWrittenBy> {
    return makeWrittenBy(this.options.appVersion, this.options.machineId)
  }

  /** Reads the optional library.json flag; a missing flag uses DEFAULT_HISTORY_RECORDING. */
  async getHistoryRecording(): Promise<HistoryRecordingRead> {
    const store = this.libraryStore
    if (!store) return { enabled: historyRecordingFromLibrary(null), newerVersion: false }

    const read = await store.read()
    return {
      enabled: historyRecordingFromLibrary(read.value),
      newerVersion: read.newerVersion
    }
  }

  /** Sidebar playlist order persisted in library.json; malformed entries are ignored. */
  async readPlaylistOrder(): Promise<string[]> {
    const store = this.libraryStore
    if (!store) return []
    const read = await store.read()
    return playlistOrderFromLibrary(read.value)
  }

  /** Replaces the sidebar playlist order in library.json without touching playlist files. */
  async writePlaylistOrder(ids: readonly string[]): Promise<FavoritesFileWriteResult> {
    const unique = new Set(ids)
    if (
      ids.length > MAX_PLAYLISTS ||
      unique.size !== ids.length ||
      ids.some((id) => !isValidPlaylistId(id))
    ) {
      return { ok: false, reason: 'unavailable' }
    }

    const created = await this.ensureCreated()
    if (!created) return this.failureFromStatus()

    const generation = this.generation
    return this.enqueue(async () => {
      if (generation !== this.generation) return { ok: false, reason: 'unavailable' }

      const store = this.libraryStore
      if (!store) return { ok: false, reason: 'unavailable' }

      const read = await store.read()
      if (generation !== this.generation) return { ok: false, reason: 'unavailable' }
      if (read.newerVersion) return { ok: false, reason: 'newer-version' }
      if (!read.value) return { ok: false, reason: 'unavailable' }

      const payload: LibraryFile = {
        ...read.value,
        playlistOrder: [...ids],
        writtenBy: makeWrittenBy(this.options.appVersion, this.options.machineId)
      }
      const result = await store.write(payload)
      if (generation !== this.generation) return { ok: false, reason: 'unavailable' }
      if (!result.ok) {
        this.failWrite(result.reason, result.message)
        return { ok: false, reason: result.reason }
      }

      this.libraryId = payload.libraryId
      this.setStatus({
        state: 'ready',
        writable: true,
        libraryId: payload.libraryId,
        message: null
      })
      return { ok: true }
    })
  }

  /**
   * The only history operation allowed to create LyrixData. Disabling on a not-created library is a
   * no-op because there is nothing to turn off.
   */
  async setHistoryRecording(enabled: boolean): Promise<FavoritesFileWriteResult> {
    if (!enabled && this.status.state === 'not-created') return { ok: true }

    if (enabled) {
      const created = await this.ensureCreated()
      if (!created) return this.failureFromStatus()
    }

    const generation = this.generation
    return this.enqueue(async () => {
      if (generation !== this.generation) return { ok: false, reason: 'unavailable' }

      const store = this.libraryStore
      if (!store) return { ok: false, reason: 'unavailable' }

      const read = await store.read()
      if (generation !== this.generation) return { ok: false, reason: 'unavailable' }
      if (read.newerVersion) return { ok: false, reason: 'newer-version' }

      if (!read.value) {
        if (!enabled) return { ok: true }
        return { ok: false, reason: 'unavailable' }
      }

      const payload: LibraryFile = {
        ...read.value,
        historyRecording: enabled,
        writtenBy: makeWrittenBy(this.options.appVersion, this.options.machineId)
      }
      const result = await store.write(payload)
      if (generation !== this.generation) return { ok: false, reason: 'unavailable' }
      if (!result.ok) {
        this.failWrite(result.reason, result.message)
        return { ok: false, reason: result.reason }
      }

      this.libraryId = payload.libraryId
      this.setStatus({
        state: 'ready',
        writable: true,
        libraryId: payload.libraryId,
        message: null
      })
      return { ok: true }
    })
  }

  /** Appends one complete JSONL line without ever creating the folder. */
  async appendLine(fileName: string, line: string): Promise<LineWriteResult> {
    if (!isAllowedLyrixDataFile(fileName) || /[\r\n]/.test(line)) {
      return { ok: false, reason: 'invalid' }
    }
    if (this.status.state === 'not-created') return { ok: false, reason: 'not-created' }
    if (this.status.state === 'read-only') return { ok: false, reason: 'read-only' }
    if (this.status.state === 'unavailable') return { ok: false, reason: 'unavailable' }
    if (this.status.state === 'newer-version') return { ok: false, reason: 'newer-version' }

    const generation = this.generation
    const dirPath = this.dirPath
    if (!dirPath) return { ok: false, reason: 'not-created' }

    return this.enqueue(async () => {
      if (generation !== this.generation) return { ok: false, reason: 'unavailable' }
      try {
        await this.options.fs.appendFile(join(dirPath, fileName), `${line}\n`)
        return { ok: true }
      } catch (error) {
        if (generation !== this.generation) return { ok: false, reason: 'unavailable' }
        const reason = classifyFsError(error)
        this.failWrite(reason, error instanceof Error ? error.message : String(error))
        return { ok: false, reason }
      }
    })
  }

  /** Reads at most `maxBytes` from the end; missing/unreadable files read as empty. */
  async readTail(fileName: string, maxBytes: number): Promise<string> {
    const dirPath = this.dirPath
    if (!dirPath || !isAllowedLyrixDataFile(fileName)) return ''
    try {
      return await this.options.fs.readTail(join(dirPath, fileName), maxBytes)
    } catch {
      return ''
    }
  }

  /** Atomically replaces a line file with empty content (used by Clear history). */
  async clearLineFile(fileName: string): Promise<FavoritesFileWriteResult> {
    if (!isAllowedLyrixDataFile(fileName)) return { ok: false, reason: 'unavailable' }
    if (this.status.state === 'not-created') return { ok: true }
    if (this.status.state === 'newer-version') return { ok: false, reason: 'newer-version' }
    if (this.status.state === 'read-only') return { ok: false, reason: 'read-only' }
    if (this.status.state === 'unavailable') return { ok: false, reason: 'unavailable' }

    const generation = this.generation
    const dirPath = this.dirPath
    if (!dirPath) return { ok: false, reason: 'unavailable' }

    return this.enqueue(async () => {
      if (generation !== this.generation) return { ok: false, reason: 'unavailable' }

      const target = join(dirPath, fileName)
      const temp = `${target}.${process.pid}.${Date.now()}.tmp`
      try {
        await this.options.fs.writeFile(temp, '')
        await this.options.fs.rename(temp, target)
        return { ok: true }
      } catch (error) {
        await this.options.fs.rm(temp, { force: true }).catch(() => undefined)
        if (generation !== this.generation) return { ok: false, reason: 'unavailable' }
        const reason = classifyFsError(error)
        this.failWrite(reason, error instanceof Error ? error.message : String(error))
        return { ok: false, reason }
      }
    })
  }

  async writeFavorites(items: FavoritesFileItem[]): Promise<FavoritesFileWriteResult> {
    const created = await this.ensureCreated()
    if (!created) {
      const state = this.status.state
      if (state === 'read-only') return { ok: false, reason: 'read-only' }
      if (state === 'newer-version') return { ok: false, reason: 'newer-version' }
      return { ok: false, reason: 'unavailable' }
    }

    const generation = this.generation
    return this.enqueue(async () => {
      if (generation !== this.generation) return { ok: false, reason: 'unavailable' }

      const store = this.favoritesStore
      if (!store) return { ok: false, reason: 'unavailable' }

      const payload: FavoritesFile = {
        version: FAVORITES_FILE_VERSION,
        items,
        writtenBy: makeWrittenBy(this.options.appVersion, this.options.machineId)
      }
      const result = await store.write(payload)
      if (generation !== this.generation) return { ok: false, reason: 'unavailable' }
      if (!result.ok) {
        this.failWrite(result.reason, result.message)
        return { ok: false, reason: result.reason }
      }
      return { ok: true }
    })
  }

  /** Lists playlist file ids from the directory without creating anything. */
  async listPlaylistIds(): Promise<string[]> {
    const dirPath = this.dirPath
    if (!dirPath) return []

    const state = await this.playlistsDirState()
    if (state !== 'ok') return []

    try {
      const entries = await this.options.fs.readdir(join(dirPath, PLAYLISTS_DIR_NAME))
      return entries
        .filter((entry) => !entry.isDirectory() && entry.name.toLowerCase().endsWith('.json'))
        .map((entry) => entry.name.slice(0, -'.json'.length))
        .filter((id) => isValidPlaylistId(id))
    } catch (error) {
      if (isNotFound(error)) return []
      return []
    }
  }

  async readPlaylistFile(id: string): Promise<PlaylistFileRead> {
    const store = this.playlistStore(id)
    if (!store) return { value: null, newerVersion: false, unreadable: false }
    if ((await this.playlistsDirState()) === 'unsafe') {
      return { value: null, newerVersion: false, unreadable: false }
    }

    const read = await store.read()
    if (read.value) return { ...read, unreadable: false }

    // Distinguish a missing file from an unreadable one for the list's skipped counter.
    let exists: boolean
    try {
      exists = (await this.options.fs.stat(store.filePath)).isFile()
    } catch {
      exists = false
    }
    return { value: null, newerVersion: read.newerVersion, unreadable: exists }
  }

  async writePlaylistFile(id: string, file: PlaylistFile): Promise<PlaylistFileWriteResult> {
    if (!isValidPlaylistId(id)) return { ok: false, reason: 'unavailable' }

    const created = await this.ensureCreated()
    if (!created) return this.failureFromStatus()

    const generation = this.generation
    return this.enqueue(async () => {
      if (generation !== this.generation) return { ok: false, reason: 'unavailable' }

      const store = this.playlistStore(id)
      if (!store) return { ok: false, reason: 'unavailable' }
      if ((await this.playlistsDirState()) === 'unsafe') {
        return { ok: false, reason: 'read-only' }
      }

      const result = await store.write(file)
      if (generation !== this.generation) return { ok: false, reason: 'unavailable' }
      if (!result.ok) {
        this.failWrite(result.reason, result.message)
        return { ok: false, reason: result.reason }
      }
      return { ok: true }
    })
  }

  /** Deletes a playlist file and its backup. The playlists directory itself is left in place. */
  async deletePlaylistFile(id: string): Promise<PlaylistFileWriteResult> {
    if (!isValidPlaylistId(id)) return { ok: false, reason: 'unavailable' }
    if (this.status.state === 'read-only') return { ok: false, reason: 'read-only' }
    if (this.status.state === 'newer-version') return { ok: false, reason: 'newer-version' }
    if (this.status.state === 'unavailable') return { ok: false, reason: 'unavailable' }

    const store = this.playlistStore(id)
    if (!store) return { ok: false, reason: 'unavailable' }
    if ((await this.playlistsDirState()) === 'unsafe') {
      return { ok: false, reason: 'read-only' }
    }
    try {
      if (!(await this.exists(store.filePath))) return { ok: false, reason: 'not-found' }
    } catch (error) {
      const reason = classifyFsError(error)
      this.failWrite(reason, error instanceof Error ? error.message : String(error))
      return { ok: false, reason }
    }

    const generation = this.generation
    return this.enqueue(async () => {
      if (generation !== this.generation) return { ok: false, reason: 'unavailable' }
      try {
        await this.options.fs.rm(store.filePath, { force: true })
        await this.options.fs.rm(store.backupPath, { force: true })
        const coverPath = this.playlistCoverPath(id)
        if (coverPath) await this.options.fs.rm(coverPath, { force: true }).catch(() => undefined)
        return { ok: true }
      } catch (error) {
        if (generation !== this.generation) return { ok: false, reason: 'unavailable' }
        const reason = classifyFsError(error)
        this.failWrite(reason, error instanceof Error ? error.message : String(error))
        return { ok: false, reason }
      }
    })
  }

  /** Writes the playlist cover JPEG atomically; the playlists directory is created on demand. */
  async writePlaylistCoverFile(id: string, data: Uint8Array): Promise<PlaylistFileWriteResult> {
    if (!isValidPlaylistId(id)) return { ok: false, reason: 'unavailable' }

    const created = await this.ensureCreated()
    if (!created) return this.failureFromStatus()

    const generation = this.generation
    return this.enqueue(async () => {
      if (generation !== this.generation) return { ok: false, reason: 'unavailable' }

      const dirPath = this.dirPath
      const coverPath = this.playlistCoverPath(id)
      if (!dirPath || !coverPath) return { ok: false, reason: 'unavailable' }
      if ((await this.playlistsDirState()) === 'unsafe') {
        return { ok: false, reason: 'read-only' }
      }

      const tempPath = `${coverPath}.${process.pid}.${Date.now()}.tmp`
      try {
        await this.options.fs.mkdir(join(dirPath, PLAYLISTS_DIR_NAME))
        await this.options.fs.writeFileBytes(tempPath, data)
        await this.options.fs.rename(tempPath, coverPath)
        return { ok: true }
      } catch (error) {
        await this.options.fs.rm(tempPath, { force: true }).catch(() => undefined)
        if (generation !== this.generation) return { ok: false, reason: 'unavailable' }
        const reason = classifyFsError(error)
        this.failWrite(reason, error instanceof Error ? error.message : String(error))
        return { ok: false, reason }
      }
    })
  }

  /** Removes a playlist cover JPEG; missing files are treated as success. */
  async deletePlaylistCoverFile(id: string): Promise<PlaylistFileWriteResult> {
    if (!isValidPlaylistId(id)) return { ok: false, reason: 'unavailable' }
    if (this.status.state === 'read-only') return { ok: false, reason: 'read-only' }
    if (this.status.state === 'newer-version') return { ok: false, reason: 'newer-version' }
    if (this.status.state === 'unavailable') return { ok: false, reason: 'unavailable' }

    const coverPath = this.playlistCoverPath(id)
    if (!coverPath) return { ok: false, reason: 'unavailable' }
    if ((await this.playlistsDirState()) === 'unsafe') {
      return { ok: false, reason: 'read-only' }
    }

    const generation = this.generation
    return this.enqueue(async () => {
      if (generation !== this.generation) return { ok: false, reason: 'unavailable' }
      try {
        await this.options.fs.rm(coverPath, { force: true })
        return { ok: true }
      } catch (error) {
        if (generation !== this.generation) return { ok: false, reason: 'unavailable' }
        const reason = classifyFsError(error)
        this.failWrite(reason, error instanceof Error ? error.message : String(error))
        return { ok: false, reason }
      }
    })
  }

  /** Clears a cached failure/re-detects and retries the first-write creation. */
  async retry(): Promise<LyrixDataStatus> {
    const root = this.root
    const status = await this.bind(root)
    if (status.state === 'not-created' || status.state === 'ready') {
      await this.ensureCreated()
    }
    return this.status
  }

  /** Waits for queued LyrixData writes; called before quit. */
  async flush(): Promise<void> {
    await this.writeChain
  }

  private async detectExisting(generation: number): Promise<void> {
    const dirPath = this.dirPath
    if (!dirPath) return

    let stats
    try {
      stats = await this.options.fs.lstat(dirPath)
    } catch (error) {
      if (generation !== this.generation) return
      this.fail(classifyFsError(error), error)
      return
    }
    if (generation !== this.generation) return

    if (stats.isSymbolicLink()) {
      this.setStatus({
        state: 'read-only',
        writable: false,
        libraryId: null,
        message: 'The LyrixData folder is a symbolic link, so LyriX will not use it.'
      })
      return
    }
    if (!stats.isDirectory()) {
      this.setStatus({
        state: 'unavailable',
        writable: false,
        libraryId: null,
        message: 'The LyrixData path is not a folder.'
      })
      return
    }

    const libraryStore = this.libraryStore
    if (!libraryStore) return

    const libraryRead = await libraryStore.read()
    if (generation !== this.generation) return

    if (libraryRead.value) this.libraryId = libraryRead.value.libraryId
    if (libraryRead.newerVersion) {
      this.setStatus({
        state: 'newer-version',
        writable: false,
        libraryId: this.libraryId,
        message: null
      })
      return
    }

    const favoritesStore = this.favoritesStore
    if (favoritesStore) {
      const favoritesRead = await favoritesStore.read()
      if (generation !== this.generation) return
      if (favoritesRead.newerVersion) {
        this.setStatus({
          state: 'newer-version',
          writable: false,
          libraryId: this.libraryId,
          message: null
        })
        return
      }
    }

    this.setStatus({
      state: libraryRead.value ? 'ready' : 'not-created',
      writable: true,
      libraryId: this.libraryId,
      message: null
    })
  }

  private prepareStores(dirName: string): void {
    const root = this.root
    if (!root) return

    const dirPath = join(root, dirName)
    this.dirName = dirName
    this.dirPath = dirPath
    this.libraryStore = new VersionedStore<LibraryFile>({
      filePath: join(dirPath, LIBRARY_NAME),
      currentVersion: LIBRARY_FILE_VERSION,
      fs: this.options.fs,
      validate: validateLibraryFile
    })
    this.favoritesStore = new VersionedStore<FavoritesFile>({
      filePath: join(dirPath, FAVORITES_NAME),
      currentVersion: FAVORITES_FILE_VERSION,
      fs: this.options.fs,
      validate: validateFavoritesFile
    })
  }

  private playlistStore(id: string): VersionedStore<PlaylistFile> | null {
    const dirPath = this.dirPath
    if (!dirPath || !isValidPlaylistId(id)) return null
    return new VersionedStore<PlaylistFile>({
      filePath: join(dirPath, PLAYLISTS_DIR_NAME, `${id}.json`),
      currentVersion: PLAYLIST_FILE_VERSION,
      fs: this.options.fs,
      validate: validatePlaylistFile
    })
  }

  /** Public path lookup for the media protocol; validated ids only. */
  getPlaylistCoverPath(id: string): string | null {
    return this.playlistCoverPath(id)
  }

  private playlistCoverPath(id: string): string | null {
    const dirPath = this.dirPath
    if (!dirPath || !isValidPlaylistId(id)) return null
    return join(dirPath, PLAYLISTS_DIR_NAME, `${id}.jpg`)
  }

  private async playlistsDirState(): Promise<'ok' | 'missing' | 'unsafe'> {
    const dirPath = this.dirPath
    if (!dirPath) return 'missing'

    try {
      const stats = await this.options.fs.lstat(join(dirPath, PLAYLISTS_DIR_NAME))
      if (stats.isSymbolicLink() || !stats.isDirectory()) return 'unsafe'
      return 'ok'
    } catch (error) {
      return isNotFound(error) ? 'missing' : 'unsafe'
    }
  }

  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.writeChain.then(operation, operation)
    this.writeChain = result.catch(() => undefined)
    return result
  }

  private async exists(path: string): Promise<boolean> {
    try {
      await this.options.fs.stat(path)
      return true
    } catch (error) {
      if (isNotFound(error)) return false
      throw error
    }
  }

  private failureFromStatus():
    { ok: true } | { ok: false; reason: FsFailureReason | 'newer-version' } {
    if (this.status.state === 'read-only') return { ok: false, reason: 'read-only' }
    if (this.status.state === 'newer-version') return { ok: false, reason: 'newer-version' }
    return { ok: false, reason: 'unavailable' }
  }

  private failWrite(reason: FsFailureReason | 'newer-version', message?: string): void {
    if (reason === 'newer-version') {
      this.setStatus({
        state: 'newer-version',
        writable: false,
        libraryId: this.libraryId,
        message: null
      })
      return
    }
    this.setStatus({
      state: reason,
      writable: false,
      libraryId: this.libraryId,
      message: reason === 'unavailable' ? (message ?? null) : null
    })
  }

  private fail(reason: FsFailureReason, error: unknown): void {
    this.setStatus({
      state: reason,
      writable: false,
      libraryId: this.libraryId,
      message:
        reason === 'unavailable' ? (error instanceof Error ? error.message : String(error)) : null
    })
  }

  private setStatus(status: LyrixDataStatus): void {
    this.status = status
    this.options.onStatusChange(status)
  }
}
