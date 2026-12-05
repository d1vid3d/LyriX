import { SIDEBAR_DEFAULT_WIDTH, SIDEBAR_MIN_WIDTH } from '../../shared/types'
import {
  SIDEBAR_COMPACT_WIDTH,
  clampSidebarWidth,
  dragSidebarWidth,
  isCompactSidebar,
  sidebarWidthFromKey,
  snapSidebarWidth
} from './sidebarResizeModel'

export interface SidebarResizerDeps {
  /** Shell that owns the live `--sidebar-width` variable. */
  shell: HTMLElement
  sidebar: HTMLElement
  handle: HTMLElement
  initialWidth: number
  onWidthChange?(width: number): void
  onWidthCommit(width: number): void
}

/**
 * Pointer/keyboard controller for the sidebar splitter. It owns only the CSS width and compact
 * class; the shell decides what each state renders.
 */
export class SidebarResizer {
  private readonly deps: SidebarResizerDeps
  private width: number
  private lastOpenWidth: number
  private pointerId: number | null = null
  private dragStartX = 0
  private dragStartWidth = 0

  constructor(deps: SidebarResizerDeps) {
    this.deps = deps
    this.width = clampSidebarWidth(deps.initialWidth)
    this.lastOpenWidth = isCompactSidebar(this.width) ? SIDEBAR_DEFAULT_WIDTH : this.width
    this.apply()

    deps.handle.addEventListener('pointerdown', this.onPointerDown)
    deps.handle.addEventListener('keydown', this.onKeyDown)
    deps.handle.addEventListener('dblclick', this.onDoubleClick)
    window.addEventListener('pointermove', this.onPointerMove)
    window.addEventListener('pointerup', this.onPointerUp)
    window.addEventListener('pointercancel', this.onPointerUp)
  }

  getWidth(): number {
    return this.width
  }

  setWidth(width: number): void {
    this.update(clampSidebarWidth(width))
  }

  destroy(): void {
    this.deps.handle.removeEventListener('pointerdown', this.onPointerDown)
    this.deps.handle.removeEventListener('keydown', this.onKeyDown)
    this.deps.handle.removeEventListener('dblclick', this.onDoubleClick)
    window.removeEventListener('pointermove', this.onPointerMove)
    window.removeEventListener('pointerup', this.onPointerUp)
    window.removeEventListener('pointercancel', this.onPointerUp)
    document.body.classList.remove('is-resizing-sidebar')
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0) return
    event.preventDefault()
    this.pointerId = event.pointerId
    this.dragStartX = event.clientX
    // Starting from the rail anchors the drag at the open edge, so a right drag expands immediately
    // instead of waiting for the pointer to travel the full compact width.
    this.dragStartWidth = this.width < SIDEBAR_COMPACT_WIDTH ? SIDEBAR_COMPACT_WIDTH : this.width
    this.deps.handle.setPointerCapture?.(event.pointerId)
    document.body.classList.add('is-resizing-sidebar')
  }

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (this.pointerId !== event.pointerId) return
    this.update(dragSidebarWidth(this.dragStartWidth + (event.clientX - this.dragStartX)))
  }

  private readonly onPointerUp = (event: PointerEvent): void => {
    if (this.pointerId !== event.pointerId) return
    this.pointerId = null
    document.body.classList.remove('is-resizing-sidebar')
    this.update(snapSidebarWidth(this.width), true)
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      this.toggle()
      return
    }

    const next = sidebarWidthFromKey(this.width, event.key)
    if (next === null) return
    event.preventDefault()
    this.update(next, true)
  }

  private readonly onDoubleClick = (): void => {
    this.toggle()
  }

  private toggle(): void {
    this.update(this.width <= SIDEBAR_MIN_WIDTH ? this.lastOpenWidth : SIDEBAR_MIN_WIDTH, true)
  }

  private update(width: number, commit = false): void {
    const next = clampSidebarWidth(width)
    if (next >= SIDEBAR_COMPACT_WIDTH) this.lastOpenWidth = next
    this.width = next
    this.apply()
    this.deps.onWidthChange?.(next)
    if (commit) this.deps.onWidthCommit(next)
  }

  private apply(): void {
    this.deps.shell.style.setProperty('--sidebar-width', `${this.width}px`)
    this.deps.sidebar.classList.toggle('sidebar--collapsed', isCompactSidebar(this.width))
    this.deps.handle.setAttribute('aria-valuenow', String(this.width))
  }
}
