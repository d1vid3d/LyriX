import type {
  PlaylistAddTracksInput,
  PlaylistCoverResult,
  PlaylistCreateInput,
  PlaylistCreateResult,
  PlaylistDetailView,
  PlaylistExportResult,
  PlaylistImportResult,
  PlaylistMoveItemInput,
  PlaylistReorderInput,
  PlaylistRemoveItemsInput,
  PlaylistSummary,
  PlaylistsFailureReason,
  PlaylistsMutationResult
} from '../../shared/playlists'
import type { DisclaimerReason } from '../favorites/dataDisclaimerModel'

export interface PlaylistsApi {
  getPlaylists(): Promise<PlaylistSummary[]>
  getPlaylist(id: string): Promise<PlaylistDetailView | null>
  createPlaylist(input: PlaylistCreateInput): Promise<PlaylistCreateResult>
  renamePlaylist(id: string, name: string): Promise<PlaylistsMutationResult>
  deletePlaylist(id: string): Promise<PlaylistsMutationResult>
  addPlaylistTracks(input: PlaylistAddTracksInput): Promise<PlaylistsMutationResult>
  removePlaylistItems(input: PlaylistRemoveItemsInput): Promise<PlaylistsMutationResult>
  movePlaylistItem(input: PlaylistMoveItemInput): Promise<PlaylistsMutationResult>
  reorderPlaylist(input: PlaylistReorderInput): Promise<PlaylistsMutationResult>
  removePlaylistMissing(id: string): Promise<PlaylistsMutationResult>
  setPlaylistCover(id: string): Promise<PlaylistCoverResult>
  removePlaylistCover(id: string): Promise<PlaylistsMutationResult>
  exportPlaylist(id: string): Promise<PlaylistExportResult>
  importPlaylist(): Promise<PlaylistImportResult>
  onPlaylistsChanged(listener: (summaries: PlaylistSummary[]) => void): () => void
}

export interface PlaylistsControllerState {
  summaries: readonly PlaylistSummary[]
  loaded: boolean
}

export interface PlaylistsControllerDeps {
  api: PlaylistsApi
  toast(message: string): void
  onWriteBlocked(reason: DisclaimerReason, retryAction: () => void): void
  onStateChange?(): void
}

const EMPTY: PlaylistsControllerState = { summaries: [], loaded: false }

export class PlaylistsController {
  private readonly deps: PlaylistsControllerDeps
  private state: PlaylistsControllerState = EMPTY
  private readonly details = new Map<string, PlaylistDetailView>()
  private coverBusy = false

  constructor(deps: PlaylistsControllerDeps) {
    this.deps = deps
  }

  getState(): PlaylistsControllerState {
    return this.state
  }

  getDetail(id: string): PlaylistDetailView | null {
    return this.details.get(id) ?? null
  }

  async reload(): Promise<void> {
    try {
      this.applySummaries(await this.deps.api.getPlaylists())
    } catch (error) {
      console.error('[renderer] Could not load playlists', error)
    }
  }

  async loadDetail(id: string): Promise<PlaylistDetailView | null> {
    try {
      const detail = await this.deps.api.getPlaylist(id)
      if (detail) this.details.set(id, detail)
      else this.details.delete(id)
      this.deps.onStateChange?.()
      return detail
    } catch (error) {
      console.error('[renderer] Could not load the playlist', error)
      return null
    }
  }

  async create(name: string, trackIds: readonly string[] = []): Promise<PlaylistCreateResult> {
    const result = await this.request(() => this.deps.api.createPlaylist({ name, trackIds }))
    if (!result.ok) {
      this.handleFailure(result.reason, () => void this.create(name, trackIds))
      return result
    }
    await this.reload()
    await this.loadDetail(result.playlistId)
    return result
  }

  async rename(id: string, name: string): Promise<void> {
    await this.explicit(
      () => this.deps.api.renamePlaylist(id, name),
      async (result) => {
        if (!result.ok) return
        await this.reload()
        await this.loadDetail(id)
      }
    )
  }

  async delete(id: string): Promise<void> {
    await this.explicit(
      () => this.deps.api.deletePlaylist(id),
      async (result) => {
        if (!result.ok) return
        this.details.delete(id)
        await this.reload()
      }
    )
  }

  async addTracks(id: string, trackIds: readonly string[], index?: number): Promise<boolean> {
    const result = await this.explicit(
      () => this.deps.api.addPlaylistTracks({ id, trackIds, index }),
      async (result) => {
        if (!result.ok) return
        await this.reload()
        await this.loadDetail(id)
      }
    )
    return result.ok
  }

  async removeItems(id: string, itemIds: readonly string[]): Promise<void> {
    const detail = this.details.get(id)
    if (!detail) {
      await this.explicit(
        () => this.deps.api.removePlaylistItems({ id, itemIds }),
        async () => {
          await this.reload()
        }
      )
      return
    }

    const previous = detail.items
    const remove = new Set(itemIds)
    this.details.set(id, { ...detail, items: previous.filter((item) => !remove.has(item.itemId)) })
    this.deps.onStateChange?.()

    const result = await this.request(() => this.deps.api.removePlaylistItems({ id, itemIds }))
    if (!result.ok) {
      this.details.set(id, { ...detail, items: previous })
      this.deps.onStateChange?.()
      this.handleFailure(result.reason, () => {
        void this.removeItems(id, itemIds)
      })
      return
    }

    await this.reload()
    await this.loadDetail(id)
  }

  async moveItem(id: string, itemId: string, toIndex: number): Promise<void> {
    const detail = this.details.get(id)
    if (!detail) return

    const from = detail.items.findIndex((item) => item.itemId === itemId)
    if (from < 0) return
    const to = Math.min(Math.max(0, Math.trunc(toIndex)), detail.items.length - 1)
    if (to === from) return

    const previous = detail.items
    const items = [...previous]
    const [item] = items.splice(from, 1)
    items.splice(to, 0, item)
    this.details.set(id, { ...detail, items })
    this.deps.onStateChange?.()

    const result = await this.request(() =>
      this.deps.api.movePlaylistItem({ id, itemId, toIndex: to })
    )
    if (!result.ok) {
      this.details.set(id, { ...detail, items: previous })
      this.deps.onStateChange?.()
      this.handleFailure(result.reason, () => {
        void this.moveItem(id, itemId, toIndex)
      })
      return
    }

    await this.reload()
    await this.loadDetail(id)
  }

  /** Reorders the sidebar playlists, updating the shared summaries optimistically. */
  async move(id: string, toIndex: number): Promise<void> {
    const previous = this.state.summaries
    const from = previous.findIndex((summary) => summary.id === id)
    if (from < 0) return

    const to = Math.min(Math.max(0, Math.trunc(toIndex)), previous.length - 1)
    if (to === from) return

    const next = [...previous]
    const [moved] = next.splice(from, 1)
    next.splice(to, 0, moved)
    this.applySummaries(next)

    const result = await this.request(() => this.deps.api.reorderPlaylist({ id, toIndex: to }))
    if (!result.ok) {
      this.applySummaries([...previous])
      this.handleFailure(result.reason, () => void this.move(id, toIndex))
      return
    }

    await this.reload()
  }

  async removeMissing(id: string): Promise<void> {
    await this.explicit(
      () => this.deps.api.removePlaylistMissing(id),
      async (result) => {
        if (!result.ok) return
        await this.reload()
        await this.loadDetail(id)
      }
    )
  }

  /** Opens the native picker; returns true only when a new cover was stored. */
  async setCover(id: string): Promise<boolean> {
    if (this.coverBusy) return false
    this.coverBusy = true
    try {
      const result = await this.request(() => this.deps.api.setPlaylistCover(id))
      if (!result.ok) {
        if (result.reason === 'invalid') {
          this.deps.toast("That image couldn't be used")
        } else {
          this.handleFailure(result.reason, () => void this.setCover(id))
        }
        return false
      }
      if (result.canceled) return false

      await this.reload()
      await this.loadDetail(id)
      this.deps.toast('Cover updated')
      return true
    } finally {
      this.coverBusy = false
    }
  }

  async removeCover(id: string): Promise<void> {
    const result = await this.explicit(
      () => this.deps.api.removePlaylistCover(id),
      async (result) => {
        if (!result.ok) return
        await this.reload()
        await this.loadDetail(id)
      }
    )
    if (result.ok) this.deps.toast('Cover removed')
  }

  async exportPlaylist(id: string): Promise<PlaylistExportResult | null> {
    const result = await this.request(() => this.deps.api.exportPlaylist(id))
    if (!result.ok) {
      this.handleFailure(result.reason, () => void this.exportPlaylist(id))
      return null
    }
    if (result.canceled) return result

    const skipped = result.skipped > 0 ? ` (${result.skipped} missing were skipped)` : ''
    this.deps.toast(`Exported ${result.exported} tracks to ${result.fileName}${skipped}`)
    return result
  }

  async importPlaylist(): Promise<PlaylistImportResult | null> {
    const result = await this.request(() => this.deps.api.importPlaylist())
    if (!result.ok) {
      this.handleFailure(result.reason, () => void this.importPlaylist())
      return null
    }
    if (result.canceled) return result

    await this.reload()
    await this.loadDetail(result.playlistId)
    return result
  }

  start(): () => void {
    return this.deps.api.onPlaylistsChanged((summaries) => this.applySummaries(summaries))
  }

  noteLibraryChanged(): void {
    this.details.clear()
    void this.reload()
  }

  private applySummaries(summaries: PlaylistSummary[]): void {
    this.state = { summaries: [...summaries], loaded: true }
    this.deps.onStateChange?.()
  }

  private async explicit(
    request: () => Promise<PlaylistsMutationResult>,
    after: (result: PlaylistsMutationResult) => Promise<void>
  ): Promise<PlaylistsMutationResult> {
    const result = await this.request(request)
    if (!this.isOk(result)) {
      this.handleFailure(result.reason, () => void this.explicit(request, after))
      return result
    }
    await after(result)
    return result
  }

  private async request<T>(request: () => Promise<T>): Promise<T> {
    try {
      return await request()
    } catch (error) {
      console.error('[renderer] Playlist request failed', error)
      return { ok: false, reason: 'unavailable' } as T
    }
  }

  private isOk(result: unknown): result is { ok: true } {
    return typeof result === 'object' && result !== null && (result as { ok?: unknown }).ok === true
  }

  private handleFailure(reason: PlaylistsFailureReason, retry: () => void): void {
    if (reason === 'read-only' || reason === 'unavailable' || reason === 'newer-version') {
      this.deps.onWriteBlocked(reason, retry)
      return
    }
    if (reason === 'not-found') {
      this.deps.toast('That playlist no longer exists')
      void this.reload()
      return
    }
    this.deps.toast("Couldn't update that playlist")
  }
}
