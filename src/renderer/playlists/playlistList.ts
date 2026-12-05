import type { MenuPosition } from '../ui/contextMenu'
import {
  dragRowShift,
  dropHoleSlot,
  insertionIndicatorTop,
  reorderTarget,
  rowGapAtPointer
} from '../queue/dragReorder'
import { VirtualList } from '../ui/virtualList'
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
  onRemoveItem(item: PlaylistRowItem): void
  onMoveItem(itemId: string, toIndex: number): void
  reorderEnabled(): boolean
  canRemoveItem?(item: PlaylistRowItem): boolean
}

interface DragState {
  itemId: string
  sourceIndex: number
  pointerY: number
  gap: number
  source: HTMLElement
  ghost: HTMLElement
  grabOffsetY: number
  left: number
}

/** Virtualized playlist rows. Drag/keyboard reorder uses the same pure helpers as the queue panel. */
export class PlaylistList {
  private readonly options: PlaylistListOptions
  private readonly rowHeight: number
  private readonly virtualList: VirtualList<PlaylistRowItem>
  private readonly indicator: HTMLDivElement
  private rows: PlaylistRowItem[] = []
  private drag: DragState | null = null

  constructor(options: PlaylistListOptions) {
    this.options = options
    this.rowHeight = options.rowHeight ?? PLAYLIST_ROW_HEIGHT
    this.virtualList = new VirtualList<PlaylistRowItem>({
      container: options.scroll,
      rowHeight: this.rowHeight,
      overscan: 4,
      renderRow: (item, index) => this.createRow(item, index)
    })

    this.indicator = document.createElement('div')
    this.indicator.className = 'playlist-insertion-indicator'
    this.indicator.hidden = true
    options.scroll.append(this.indicator)
  }

  render(rows: readonly PlaylistRowItem[], preserveScroll = false): void {
    this.rows = [...rows]
    if (rows.length === 0) {
      this.options.scroll.hidden = true
      this.options.empty.hidden = false
      this.options.empty.textContent = this.options.emptyMessage()
      this.virtualList.setItems([])
      return
    }

    this.options.scroll.hidden = false
    this.options.empty.hidden = true
    this.virtualList.setItems(rows, { preserveScroll })
  }

  refresh(): void {
    this.virtualList.refresh()
  }

  destroy(): void {
    this.stopDrag()
    this.virtualList.destroy()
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
        onPlay: play,
        doubleClickPlay: true,
        onOpenMenu: (position) => this.options.onOpenItemMenu(item, position, play),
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
    return row
  }

  private startDrag(event: PointerEvent, item: PlaylistRowItem, index: number): void {
    if (event.button !== 0) return
    const source = (event.currentTarget as HTMLElement | null)?.closest<HTMLElement>(
      '.track-row-wrap'
    )
    if (!source) return

    event.preventDefault()
    event.stopPropagation()

    const rect = source.getBoundingClientRect()
    const ghost = source.cloneNode(true) as HTMLElement
    ghost.classList.add('playlist-drag-ghost')
    ghost.classList.remove('playlist-row--source')
    ghost.removeAttribute('data-playlist-index')
    ghost.setAttribute('aria-hidden', 'true')
    for (const button of ghost.querySelectorAll<HTMLButtonElement>('button')) {
      button.tabIndex = -1
    }
    ghost.style.setProperty('--playlist-drag-width', `${rect.width}px`)
    document.body.append(ghost)

    this.drag = {
      itemId: item.itemId,
      sourceIndex: index,
      pointerY: event.clientY,
      gap: index,
      source,
      ghost,
      grabOffsetY: event.clientY - rect.top,
      left: rect.left
    }
    source.classList.add('playlist-row--source')
    this.options.scroll.classList.add('playlist-list--dragging')
    document.body.classList.add('is-reordering')
    window.addEventListener('pointermove', this.handleDragMove, { passive: false })
    window.addEventListener('pointerup', this.handleDragEnd)
    window.addEventListener('pointercancel', this.handleDragCancel)
    window.addEventListener('keydown', this.handleDragKeydown, true)
    this.positionGhost()
    this.updateDrag()
  }

  private readonly handleDragMove = (event: PointerEvent): void => {
    if (!this.drag) return
    event.preventDefault()
    this.drag.pointerY = event.clientY
    this.positionGhost()
    this.updateDrag()
  }

  private positionGhost(): void {
    const drag = this.drag
    if (!drag) return
    drag.ghost.style.setProperty('--playlist-drag-x', `${drag.left}px`)
    drag.ghost.style.setProperty('--playlist-drag-y', `${drag.pointerY - drag.grabOffsetY}px`)
  }

  private updateDrag(): void {
    const drag = this.drag
    if (!drag) return

    const rect = this.options.scroll.getBoundingClientRect()
    drag.gap = rowGapAtPointer({
      pointerY: drag.pointerY,
      listTop: rect.top,
      scrollTop: this.options.scroll.scrollTop,
      rowHeight: this.rowHeight,
      rowCount: this.rows.length
    })
    const top = insertionIndicatorTop(drag.gap, this.rowHeight)
    this.indicator.style.setProperty('--playlist-insert-top', `${top}px`)
    this.indicator.hidden =
      top < this.options.scroll.scrollTop ||
      top > this.options.scroll.scrollTop + this.options.scroll.clientHeight
    this.applyRowShifts()
  }

  private applyRowShifts(): void {
    const drag = this.drag
    if (!drag) return
    for (const row of this.options.scroll.querySelectorAll<HTMLElement>('[data-playlist-index]')) {
      if (row === drag.source) continue
      const index = Number.parseInt(row.dataset.playlistIndex ?? '', 10)
      if (!Number.isFinite(index)) continue
      const shift = dragRowShift(index, drag.sourceIndex, drag.gap)
      if (shift === 0) {
        row.classList.remove('playlist-row--shifted')
        row.style.removeProperty('--playlist-row-shift')
      } else {
        row.style.setProperty('--playlist-row-shift', `${shift * this.rowHeight}px`)
        row.classList.add('playlist-row--shifted')
      }
    }
  }

  private readonly handleDragEnd = (): void => {
    const drag = this.drag
    if (!drag) return
    const destination = dropHoleSlot(drag.sourceIndex, drag.gap)
    this.stopDrag()
    if (destination !== drag.sourceIndex) this.options.onMoveItem(drag.itemId, destination)
  }

  private readonly handleDragCancel = (): void => {
    this.stopDrag()
  }

  private readonly handleDragKeydown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    this.stopDrag()
  }

  private stopDrag(): void {
    const drag = this.drag
    if (drag) {
      drag.source.classList.remove('playlist-row--source')
      drag.ghost.remove()
    }
    this.options.scroll.classList.remove('playlist-list--dragging')
    document.body.classList.remove('is-reordering')
    this.indicator.hidden = true
    this.indicator.style.removeProperty('--playlist-insert-top')
    for (const row of this.options.scroll.querySelectorAll<HTMLElement>('[data-playlist-index]')) {
      row.classList.remove('playlist-row--source', 'playlist-row--shifted')
      row.style.removeProperty('--playlist-row-shift')
    }
    this.drag = null
    window.removeEventListener('pointermove', this.handleDragMove)
    window.removeEventListener('pointerup', this.handleDragEnd)
    window.removeEventListener('pointercancel', this.handleDragCancel)
    window.removeEventListener('keydown', this.handleDragKeydown, true)
  }
}
