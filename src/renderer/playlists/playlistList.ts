import type { MenuPosition } from '../ui/contextMenu'
import { dropHoleSlot, reorderTarget } from '../queue/dragReorder'
import { LIST_DRAG_ROW_CLASS, ListDragController } from '../ui/listDrag'
import { VirtualList } from '../ui/virtualList'
import { createPlaylistTrackListHeader } from '../src/views/trackListHeader'
import { createTrackRow } from '../src/views/trackRow'
import type { PlaylistRowItem } from './playlistViewModel'

export const PLAYLIST_ROW_HEIGHT = 56

export interface PlaylistListOptions {
  scroll: HTMLElement
  empty: HTMLElement
  rowHeight?: number
  emptyMessage(): string
  getCurrentTrackId(): string | null
  isFavorite(trackId: string): boolean
  onToggleFavorite(trackId: string): void
  onPlayItem(item: PlaylistRowItem): void
  onOpenItemMenu(item: PlaylistRowItem, position: MenuPosition, play: () => void): void
  onOpenArtist?(item: PlaylistRowItem, artistName: string): void
  onOpenAlbum?(item: PlaylistRowItem): void
  onRemoveItem(item: PlaylistRowItem): void
  onMoveItem(itemId: string, toIndex: number): void
  reorderEnabled(): boolean
  canRemoveItem?(item: PlaylistRowItem): boolean
}

/** Virtualized playlist rows. Drag/keyboard reorder uses the same pure helpers as the queue panel. */
export class PlaylistList {
  private readonly options: PlaylistListOptions
  private readonly rowHeight: number
  private readonly header: HTMLElement
  private readonly virtualList: VirtualList<PlaylistRowItem>
  private rows: PlaylistRowItem[] = []
  private drag: ListDragController | null = null

  constructor(options: PlaylistListOptions) {
    this.options = options
    this.rowHeight = options.rowHeight ?? PLAYLIST_ROW_HEIGHT
    this.header = createPlaylistTrackListHeader()
    options.scroll.parentElement?.insertBefore(this.header, options.scroll)
    this.virtualList = new VirtualList<PlaylistRowItem>({
      container: options.scroll,
      rowHeight: this.rowHeight,
      overscan: 4,
      renderRow: (item, index) => this.createRow(item, index),
      onRender: () => this.drag?.refresh()
    })
  }

  render(rows: readonly PlaylistRowItem[], preserveScroll = false): void {
    this.rows = [...rows]
    if (rows.length === 0) {
      this.header.hidden = true
      this.options.scroll.hidden = true
      this.options.empty.hidden = false
      this.options.empty.textContent = this.options.emptyMessage()
      this.virtualList.setItems([])
      return
    }

    this.header.hidden = false
    this.options.scroll.hidden = false
    this.options.empty.hidden = true
    this.virtualList.setItems(rows, { preserveScroll })
  }

  refresh(): void {
    this.virtualList.refresh()
  }

  destroy(): void {
    this.drag?.destroy()
    this.virtualList.destroy()
    this.header.remove()
  }

  private createRow(item: PlaylistRowItem, index: number): HTMLElement {
    const play = (): void => {
      if (!item.missing) this.options.onPlayItem(item)
    }
    const reorder = this.options.reorderEnabled()
    const canRemove = this.options.canRemoveItem?.(item) ?? true

    const row = createTrackRow(
      {
        title: item.title,
        artist: item.artist,
        artistNames: item.track?.artistNames,
        album: item.albumTitle,
        durationSec: item.durationSec,
        coverUrl: item.album?.coverUrl ?? null,
        coverAlt: item.albumTitle ? `${item.albumTitle} cover` : '',
        playing: item.trackId !== null && this.options.getCurrentTrackId() === item.trackId,
        missing: item.missing,
        rowNumber: item.rowNumber,
        meta: item.status === 'relinked' ? 'Relinked' : null
      },
      {
        onActivate: play,
        onOpenMenu: (position) => this.options.onOpenItemMenu(item, position, play),
        onOpenArtist:
          !item.missing && item.track && this.options.onOpenArtist
            ? (artistName) => this.options.onOpenArtist?.(item, artistName)
            : undefined,
        onOpenAlbum:
          !item.missing && item.album && this.options.onOpenAlbum
            ? () => this.options.onOpenAlbum?.(item)
            : undefined,
        onRemove: canRemove ? () => this.options.onRemoveItem(item) : undefined,
        onMove: (direction) => {
          if (!reorder) return
          const target = reorderTarget(index, this.rows.length, direction)
          if (target !== null) this.options.onMoveItem(item.itemId, target)
        },
        onDragStart: (event) => {
          if (reorder && !item.missing) this.startDrag(event, item, index)
        },
        canDrag: reorder && !item.missing,
        favorite: item.trackId
          ? {
              trackId: item.trackId,
              isFavorite: this.options.isFavorite(item.trackId),
              onToggle: this.options.onToggleFavorite
            }
          : undefined
      }
    )

    row.dataset.playlistIndex = String(index)
    row.dataset.playlistItemId = item.itemId
    row.classList.add(LIST_DRAG_ROW_CLASS)
    return row
  }

  private startDrag(event: PointerEvent, item: PlaylistRowItem, index: number): void {
    if (event.button !== 0 || this.drag) return
    const source = (event.currentTarget as HTMLElement | null)?.closest<HTMLElement>(
      '.track-row-wrap'
    )
    if (!source) return

    event.preventDefault()
    event.stopPropagation()

    this.drag = new ListDragController({
      scroller: this.options.scroll,
      source,
      sourceSlot: index,
      rowCount: this.rows.length,
      rowHeight: this.rowHeight,
      rowSelector: '[data-playlist-index]',
      pointerY: event.clientY,
      autoScroll: true,
      gapToSlot: (gap) => gap,
      rowSlot: (row) => {
        const value = Number.parseInt(row.dataset.playlistIndex ?? '', 10)
        return Number.isFinite(value) ? value : null
      },
      dropRowIndex: (slot) => dropHoleSlot(index, slot),
      findSourceRow: () => this.findRow(item.itemId),
      commit: (slot) => this.options.onMoveItem(item.itemId, dropHoleSlot(index, slot)),
      onDestroy: () => {
        this.drag = null
      }
    })
  }

  private findRow(itemId: string): HTMLElement | null {
    for (const row of this.options.scroll.querySelectorAll<HTMLElement>(
      '[data-playlist-item-id]'
    )) {
      if (row.dataset.playlistItemId === itemId) return row
    }
    return null
  }
}
