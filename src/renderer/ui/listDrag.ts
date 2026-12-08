import {
  autoScrollDirection,
  dragRowShift,
  rowGapAtPointer,
  rowTopOffset
} from '../queue/dragReorder'

export const LIST_DRAG_ACTIVE_CLASS = 'list-drag--active'
export const LIST_DRAG_SOURCE_CLASS = 'list-drag--source'
export const LIST_DRAG_SHIFTED_CLASS = 'list-drag--shifted'
export const LIST_DRAG_ROW_CLASS = 'list-drag-row'
export const LIST_DRAG_GHOST_CLASS = 'list-drag-ghost'
const LIST_DRAG_SETTLING_CLASS = 'list-drag-ghost--settling'
const LIST_DRAG_SHIFT_PROPERTY = '--list-drag-shift'

const AUTO_SCROLL_EDGE = 28
const AUTO_SCROLL_STEP = 14
const SETTLE_MS = 180

export interface ListDragOptions {
  scroller: HTMLElement
  source: HTMLElement
  sourceSlot: number
  rowCount: number
  rowHeight: number
  rowSelector: string
  pointerY: number
  autoScroll?: boolean
  /** Viewport top of the first draggable row at the current scroll; defaults to the scroller top. */
  originTop?(): number
  /** Maps a whole-scroller pointer gap to the draggable-slot space. */
  gapToSlot(gap: number): number
  /** Draggable slot for a rendered row, or null when the row never shifts. */
  rowSlot(row: HTMLElement): number | null
  /** Final row index in the whole scroller for the drop target. */
  dropRowIndex(slot: number): number
  /** Finds the source row again after a virtual re-render. */
  findSourceRow(): HTMLElement | null
  /** Commits the move for a slot. Runs before the settle animation. */
  commit(slot: number): void
  /** Called after the ghost and drag classes are removed. */
  onDestroy?(): void
}

/**
 * Shared pointer drag-reorder behaviour for the queue panel and playlist rows.
 *
 * The source row stays in flow but is hidden; a fixed clone follows the pointer while the other
 * rows shift to open the drop gap. On release the clone settles into the gap before being removed,
 * so the dragged row never snaps into place. Escape/pointercancel settles it back to the source.
 */
export class ListDragController {
  private readonly options: ListDragOptions
  private readonly ghost: HTMLElement
  private readonly sourceRect: DOMRect
  private readonly left: number
  private readonly grabOffsetY: number
  private source: HTMLElement
  private pointerY: number
  private slot: number
  private autoScrollFrame: number | null = null
  private settleTimer: number | null = null
  private finished = false
  private cleaned = false

  constructor(options: ListDragOptions) {
    this.options = options
    this.source = options.source
    this.sourceRect = options.source.getBoundingClientRect()
    this.left = this.sourceRect.left
    this.grabOffsetY = Math.min(
      Math.max(0, options.pointerY - this.sourceRect.top),
      this.sourceRect.height
    )
    this.pointerY = options.pointerY
    this.slot = options.sourceSlot

    const ghost = options.source.cloneNode(true) as HTMLElement
    ghost.classList.add(LIST_DRAG_GHOST_CLASS)
    for (const attribute of [
      'data-playlist-index',
      'data-playlist-item-id',
      'data-entry-id',
      'tabindex',
      'aria-current'
    ]) {
      ghost.removeAttribute(attribute)
    }
    ghost.setAttribute('aria-hidden', 'true')
    for (const button of ghost.querySelectorAll<HTMLButtonElement>('button')) {
      button.tabIndex = -1
    }
    ghost.style.setProperty('--list-drag-width', `${this.sourceRect.width}px`)
    ghost.style.setProperty('--list-drag-height', `${this.sourceRect.height}px`)
    this.ghost = ghost
    document.body.append(ghost)

    this.source.classList.add(LIST_DRAG_SOURCE_CLASS)
    options.scroller.classList.add(LIST_DRAG_ACTIVE_CLASS)
    document.body.classList.add('is-reordering')
    this.positionGhost()
    this.update()

    window.addEventListener('pointermove', this.handlePointerMove, { passive: false })
    window.addEventListener('pointerup', this.handlePointerUp)
    window.addEventListener('pointercancel', this.handlePointerCancel)
    window.addEventListener('keydown', this.handleKeyDown, true)
    if (options.autoScroll) this.autoScrollFrame = requestAnimationFrame(this.tickAutoScroll)
  }

  /** Reapplies the source/shift classes after a virtual list re-render. */
  refresh(): void {
    if (this.finished) return
    const source = this.options.findSourceRow()
    if (source) {
      this.source = source
      source.classList.add(LIST_DRAG_SOURCE_CLASS)
    }
    this.update()
  }

  /** Tears the interaction down immediately, without a settle animation. */
  destroy(): void {
    this.finished = true
    this.cleanup()
  }

  private readonly handlePointerMove = (event: PointerEvent): void => {
    if (this.finished) return
    event.preventDefault()
    this.pointerY = event.clientY
    this.positionGhost()
    this.update()
  }

  private readonly handlePointerUp = (event: PointerEvent): void => {
    if (this.finished) return
    this.pointerY = event.clientY
    this.positionGhost()
    this.update()
    this.finish(true)
  }

  private readonly handlePointerCancel = (): void => {
    this.finish(false)
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (this.finished || event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    this.finish(false)
  }

  private readonly tickAutoScroll = (): void => {
    if (this.finished) {
      this.autoScrollFrame = null
      return
    }

    const scroller = this.options.scroller
    const rect = scroller.getBoundingClientRect()
    const direction = autoScrollDirection(this.pointerY, rect.top, rect.bottom, AUTO_SCROLL_EDGE)

    if (direction !== 0) {
      const before = scroller.scrollTop
      scroller.scrollTop = before + direction * AUTO_SCROLL_STEP
      if (scroller.scrollTop !== before) this.update()
    }

    this.autoScrollFrame = requestAnimationFrame(this.tickAutoScroll)
  }

  private positionGhost(): void {
    this.ghost.style.setProperty('--list-drag-x', `${this.left}px`)
    this.ghost.style.setProperty('--list-drag-y', `${this.pointerY - this.grabOffsetY}px`)
  }

  private update(): void {
    const scroller = this.options.scroller
    const rect = scroller.getBoundingClientRect()
    const gap = rowGapAtPointer({
      pointerY: this.pointerY,
      listTop: this.originTop(rect),
      scrollTop: 0,
      rowHeight: this.options.rowHeight,
      rowCount: this.options.rowCount
    })

    this.slot = this.options.gapToSlot(gap)
    for (const row of scroller.querySelectorAll<HTMLElement>(this.options.rowSelector)) {
      const slot = this.options.rowSlot(row)
      if (slot === null) {
        this.setShift(row, 0)
        continue
      }
      this.setShift(row, dragRowShift(slot, this.options.sourceSlot, this.slot))
    }
  }

  private setShift(row: HTMLElement, shift: number): void {
    if (shift === 0) {
      row.classList.remove(LIST_DRAG_SHIFTED_CLASS)
      row.style.removeProperty(LIST_DRAG_SHIFT_PROPERTY)
      return
    }

    row.style.setProperty(LIST_DRAG_SHIFT_PROPERTY, `${shift * this.options.rowHeight}px`)
    row.classList.add(LIST_DRAG_SHIFTED_CLASS)
  }

  private finish(commit: boolean): void {
    if (this.finished) return
    this.finished = true
    this.stopAutoScroll()
    this.removeListeners()

    let targetTop = this.sourceRect.top
    if (commit) {
      const rect = this.options.scroller.getBoundingClientRect()
      const rowIndex = Math.max(0, this.options.dropRowIndex(this.slot))
      targetTop = this.originTop(rect) + rowTopOffset(rowIndex, this.options.rowHeight)
      this.options.commit(this.slot)
    } else {
      const source = this.source.isConnected ? this.source : this.options.findSourceRow()
      if (source) targetTop = source.getBoundingClientRect().top
    }

    this.settleTo(targetTop)
  }

  private originTop(rect: DOMRect): number {
    return this.options.originTop?.() ?? rect.top - this.options.scroller.scrollTop
  }

  private settleTo(top: number): void {
    this.ghost.classList.add(LIST_DRAG_SETTLING_CLASS)
    // Flush the transition class before changing the transform inputs so the settle animates.
    void this.ghost.offsetWidth
    this.ghost.style.setProperty('--list-drag-x', `${this.left}px`)
    this.ghost.style.setProperty('--list-drag-y', `${top}px`)
    this.settleTimer = window.setTimeout(() => this.cleanup(), SETTLE_MS)
  }

  private stopAutoScroll(): void {
    if (this.autoScrollFrame === null) return
    cancelAnimationFrame(this.autoScrollFrame)
    this.autoScrollFrame = null
  }

  private removeListeners(): void {
    window.removeEventListener('pointermove', this.handlePointerMove)
    window.removeEventListener('pointerup', this.handlePointerUp)
    window.removeEventListener('pointercancel', this.handlePointerCancel)
    window.removeEventListener('keydown', this.handleKeyDown, true)
  }

  private cleanup(): void {
    if (this.cleaned) return
    this.cleaned = true
    this.finished = true
    if (this.settleTimer !== null) {
      clearTimeout(this.settleTimer)
      this.settleTimer = null
    }
    this.stopAutoScroll()
    this.removeListeners()

    this.ghost.remove()
    this.source.classList.remove(LIST_DRAG_SOURCE_CLASS)
    this.options.scroller.classList.remove(LIST_DRAG_ACTIVE_CLASS)
    document.body.classList.remove('is-reordering')
    for (const row of this.options.scroller.querySelectorAll<HTMLElement>(
      this.options.rowSelector
    )) {
      row.classList.remove(LIST_DRAG_SHIFTED_CLASS, LIST_DRAG_SOURCE_CLASS)
      row.style.removeProperty(LIST_DRAG_SHIFT_PROPERTY)
    }

    this.options.onDestroy?.()
  }
}
