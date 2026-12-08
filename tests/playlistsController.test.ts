import { describe, expect, it, vi } from 'vitest'
import type { PlaylistDetailView, PlaylistSummary } from '../src/shared/playlists'
import { PlaylistsController } from '../src/renderer/playlists/playlistsController'
import type { PlaylistsApi } from '../src/renderer/playlists/playlistsController'

const summary: PlaylistSummary = {
  id: 'p1',
  name: 'Mix',
  trackCount: 2,
  missingCount: 0,
  durationSec: 20,
  updatedAt: 1,
  readOnly: false,
  coverTrackId: null,
  coverUrl: null
}

const summary2: PlaylistSummary = {
  ...summary,
  id: 'p2',
  name: 'Other'
}

const detail: PlaylistDetailView = {
  id: 'p1',
  name: 'Mix',
  readOnly: false,
  coverUrl: null,
  items: [
    {
      itemId: 'i1',
      status: 'found',
      trackId: 't1',
      addedAt: 1,
      title: 'One',
      artist: 'Artist',
      album: 'Album',
      durationSec: 10
    },
    {
      itemId: 'i2',
      status: 'found',
      trackId: 't2',
      addedAt: 2,
      title: 'Two',
      artist: 'Artist',
      album: 'Album',
      durationSec: 10
    }
  ]
}

function setup(apiOverrides: Partial<PlaylistsApi> = {}) {
  const api: PlaylistsApi = {
    getPlaylists: vi.fn(async () => [summary]),
    getPlaylist: vi.fn(async () => detail),
    createPlaylist: vi.fn(async () => ({ ok: true as const, playlistId: 'p1' })),
    renamePlaylist: vi.fn(async () => ({ ok: true as const })),
    deletePlaylist: vi.fn(async () => ({ ok: true as const })),
    addPlaylistTracks: vi.fn(async () => ({ ok: true as const })),
    removePlaylistItems: vi.fn(async () => ({ ok: true as const })),
    movePlaylistItem: vi.fn(async () => ({ ok: true as const })),
    reorderPlaylist: vi.fn(async () => ({ ok: true as const })),
    removePlaylistMissing: vi.fn(async () => ({ ok: true as const })),
    setPlaylistCover: vi.fn(async () => ({ ok: true as const, canceled: true as const })),
    removePlaylistCover: vi.fn(async () => ({ ok: true as const })),
    exportPlaylist: vi.fn(async () => ({
      ok: true as const,
      exported: 1,
      skipped: 0,
      fileName: 'Mix.m3u8'
    })),
    importPlaylist: vi.fn(async () => ({ ok: true as const, canceled: true as const })),
    onPlaylistsChanged: vi.fn(() => () => undefined),
    ...apiOverrides
  }
  const blocked: Array<{ reason: string; retry: () => void }> = []
  const toast = vi.fn()
  const controller = new PlaylistsController({
    api,
    toast,
    onWriteBlocked: (reason, retry) => blocked.push({ reason, retry }),
    onStateChange: vi.fn()
  })
  return { api, controller, blocked, toast }
}

describe('PlaylistsController', () => {
  it('optimistically reorders and rolls back on failure with a retry closure', async () => {
    const { api, controller, blocked } = setup({
      movePlaylistItem: vi.fn(async () => ({ ok: false as const, reason: 'unavailable' as const }))
    })
    await controller.reload()
    await controller.loadDetail('p1')

    await controller.moveItem('p1', 'i2', 0)

    expect(controller.getDetail('p1')?.items.map((item) => item.itemId)).toEqual(['i1', 'i2'])
    expect(blocked[0]?.reason).toBe('unavailable')
    expect(api.movePlaylistItem).toHaveBeenCalledTimes(1)

    blocked[0].retry()
    await vi.waitFor(() => expect(api.movePlaylistItem).toHaveBeenCalledTimes(2))
  })

  it('optimistically reorders sidebar summaries and persists the move', async () => {
    let playlists = [summary, summary2]
    const api = {
      getPlaylists: vi.fn(async () => playlists),
      reorderPlaylist: vi.fn(async ({ id, toIndex }: { id: string; toIndex: number }) => {
        const next = [...playlists]
        const from = next.findIndex((item) => item.id === id)
        const [moved] = next.splice(from, 1)
        next.splice(toIndex, 0, moved)
        playlists = next
        return { ok: true as const }
      })
    }
    const { controller } = setup(api)
    await controller.reload()

    await controller.move('p2', 0)

    expect(api.reorderPlaylist).toHaveBeenCalledWith({ id: 'p2', toIndex: 0 })
    expect(controller.getState().summaries.map((item) => item.id)).toEqual(['p2', 'p1'])
  })

  it('rolls back a failed sidebar reorder', async () => {
    const { controller, blocked } = setup({
      getPlaylists: vi.fn(async () => [summary, summary2]),
      reorderPlaylist: vi.fn(async () => ({ ok: false as const, reason: 'read-only' as const }))
    })
    await controller.reload()

    await controller.move('p2', 0)

    expect(controller.getState().summaries.map((item) => item.id)).toEqual(['p1', 'p2'])
    expect(blocked[0]?.reason).toBe('read-only')
  })

  it('optimistically removes and rolls back on failure', async () => {
    const { controller, blocked } = setup({
      removePlaylistItems: vi.fn(async () => ({ ok: false as const, reason: 'read-only' as const }))
    })
    await controller.reload()
    await controller.loadDetail('p1')

    await controller.removeItems('p1', ['i1'])

    expect(controller.getDetail('p1')?.items.map((item) => item.itemId)).toEqual(['i1', 'i2'])
    expect(blocked[0]?.reason).toBe('read-only')
  })

  it('reloads and clears details on a library change', async () => {
    const { api, controller } = setup()
    await controller.reload()
    await controller.loadDetail('p1')
    expect(controller.getDetail('p1')).not.toBeNull()

    controller.noteLibraryChanged()

    await vi.waitFor(() => expect(api.getPlaylists).toHaveBeenCalledTimes(2))
    expect(controller.getDetail('p1')).toBeNull()
  })

  it('routes create failures to the disclaimer and reloads on success', async () => {
    const { api, controller } = setup()
    await controller.create('', [])
    expect(api.createPlaylist).toHaveBeenCalledWith({ name: '', trackIds: [] })
    expect(api.getPlaylists).toHaveBeenCalled()
    expect(api.getPlaylist).toHaveBeenCalledWith('p1')
  })

  it('stores a cover, reloads summaries and detail, and toasts', async () => {
    const { api, controller, toast } = setup({
      setPlaylistCover: vi.fn(async () => ({ ok: true as const, canceled: false as const }))
    })
    await controller.reload()

    expect(await controller.setCover('p1')).toBe(true)
    expect(api.setPlaylistCover).toHaveBeenCalledWith('p1')
    expect(api.getPlaylists).toHaveBeenCalledTimes(2)
    expect(api.getPlaylist).toHaveBeenCalledWith('p1')
    expect(toast).toHaveBeenCalledWith('Cover updated')
  })

  it('treats a canceled picker as a silent no-op', async () => {
    const { api, controller, toast } = setup()
    await controller.reload()

    expect(await controller.setCover('p1')).toBe(false)
    expect(api.getPlaylists).toHaveBeenCalledTimes(1)
    expect(toast).not.toHaveBeenCalled()
  })

  it('reports an unusable image without offering a retry', async () => {
    const { controller, blocked, toast } = setup({
      setPlaylistCover: vi.fn(async () => ({ ok: false as const, reason: 'invalid' as const }))
    })

    expect(await controller.setCover('p1')).toBe(false)
    expect(toast).toHaveBeenCalledWith("That image couldn't be used")
    expect(blocked).toEqual([])
  })

  it('removes a cover and toasts on success', async () => {
    const { controller, toast } = setup()
    await controller.reload()

    await controller.removeCover('p1')
    expect(toast).toHaveBeenCalledWith('Cover removed')
  })
})
