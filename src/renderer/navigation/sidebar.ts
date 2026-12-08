import { createIcon as createSharedIcon } from '../ui/icons'
import { NAV_ICONS } from './navIcons'
import type { NavIconKey } from './navIcons'
import type { NavItemModel, NavModel, NavSectionModel } from './navModel'
import type { MenuPosition } from '../ui/contextMenu'
import { dropHoleSlot } from '../queue/dragReorder'
import { ListDragController } from '../ui/listDrag'

export interface SidebarCallbacks {
  onActivate(item: NavItemModel): void
  onSectionAction?(sectionId: string, actionId: string): void
  onItemMenu?(item: NavItemModel, position: MenuPosition): void
  onReorderItem?(sectionId: string, itemId: string, toIndex: number): void
}

export interface SidebarDeps {
  root: HTMLElement
  nav: HTMLElement
  callbacks: SidebarCallbacks
}

function createIcon(icon: NavIconKey, className = 'sidebar__icon'): SVGSVGElement {
  return createSharedIcon(NAV_ICONS[icon], className)
}

/** Registry-driven sidebar DOM. It renders models and reports activation; it owns no controllers. */
export class Sidebar {
  private readonly deps: SidebarDeps
  private itemButtons = new Map<string, HTMLButtonElement>()
  private drag: ListDragController | null = null
  private pendingDrag: {
    pointerId: number
    startX: number
    startY: number
    sectionId: string
    item: NavItemModel
    row: HTMLLIElement
  } | null = null
  private suppressClick = false

  constructor(deps: SidebarDeps) {
    this.deps = deps
    deps.nav.addEventListener('keydown', this.handleNavKeydown)
    deps.nav.addEventListener('pointerdown', this.handleNavPointerDown, true)
  }

  update(model: NavModel): void {
    const focusedId = this.focusedItemId()
    const { root } = this.deps

    root.classList.toggle('sidebar--collapsed', model.collapsed)

    const fragment = document.createDocumentFragment()
    for (const section of model.sections) fragment.append(this.renderSection(section))
    if (model.footerItems.length > 0) fragment.append(this.renderFooter(model.footerItems))
    this.deps.nav.replaceChildren(fragment)

    this.itemButtons = new Map(
      [...this.deps.nav.querySelectorAll<HTMLButtonElement>('button[data-nav-item]')].map(
        (button) => [button.dataset.navItem ?? '', button]
      )
    )

    if (focusedId) this.itemButtons.get(focusedId)?.focus({ preventScroll: true })
    this.drag?.refresh()
  }

  destroy(): void {
    this.cancelPendingDrag()
    this.drag?.destroy()
    this.drag = null
    this.deps.nav.removeEventListener('keydown', this.handleNavKeydown)
    this.deps.nav.removeEventListener('pointerdown', this.handleNavPointerDown, true)
    this.deps.nav.replaceChildren()
  }

  private readonly handleNavPointerDown = (): void => {
    this.suppressClick = false
  }

  private renderSection(section: NavSectionModel): HTMLElement {
    const container = document.createElement('section')
    container.className = 'sidebar__section'

    const header = document.createElement('div')
    header.className = 'sidebar__section-header'

    const heading = document.createElement('h2')
    heading.className = 'sidebar__heading'
    heading.id = `sidebar-section-${section.id}`
    heading.textContent = section.label
    header.append(heading)

    if (section.actions.length > 0) {
      const actions = document.createElement('div')
      actions.className = 'sidebar__actions'
      for (const action of section.actions) {
        const button = document.createElement('button')
        button.type = 'button'
        button.className = action.icon ? 'sidebar__action sidebar__action--icon' : 'sidebar__action'
        if (action.icon) {
          button.append(createIcon(action.icon, 'sidebar__action-icon'))
        } else {
          button.textContent = action.label
        }
        button.title = action.title
        button.dataset.sectionAction = action.id
        button.setAttribute('aria-label', action.title)
        button.addEventListener('click', () =>
          this.deps.callbacks.onSectionAction?.(section.id, action.id)
        )
        actions.append(button)
      }
      header.append(actions)
    }

    const list = document.createElement('ul')
    list.className = 'sidebar__list'
    list.setAttribute('aria-labelledby', heading.id)
    if (section.reorderable) {
      list.classList.add('sidebar__list--reorderable')
      list.dataset.sidebarSection = section.id
    }
    for (const [index, item] of section.items.entries()) {
      list.append(this.renderListItem(item, section, index))
    }

    container.append(header, list)
    if (section.items.length === 0 && section.emptyText) {
      const empty = document.createElement('p')
      empty.className = 'sidebar__empty'
      empty.textContent = section.emptyText
      container.append(empty)
    }
    return container
  }

  private renderFooter(items: readonly NavItemModel[]): HTMLElement {
    const container = document.createElement('div')
    container.className = 'sidebar__footer'
    const list = document.createElement('ul')
    list.className = 'sidebar__list'
    for (const item of items) list.append(this.renderListItem(item))
    container.append(list)
    return container
  }

  private renderListItem(item: NavItemModel, section?: NavSectionModel, index = 0): HTMLLIElement {
    const listItem = document.createElement('li')
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'sidebar__item'
    button.dataset.navItem = item.id
    if (item.viewId) button.dataset.view = item.viewId
    if (item.detail) {
      button.dataset.detailKind = item.detail.kind
      button.dataset.detailId = item.detail.id
    }
    button.setAttribute('aria-label', item.label)
    button.title = item.shortcutLabel ? `${item.label} (${item.shortcutLabel})` : item.label
    if (item.shortcutLabel) {
      button.setAttribute(
        'aria-keyshortcuts',
        item.shortcutLabel.replace(/^Ctrl/, 'Control').replace(/^Cmd/, 'Meta')
      )
    }

    if (item.active) {
      button.classList.add('sidebar__item--active')
      button.setAttribute('aria-current', 'page')
    }

    if (section?.reorderable && item.detail) {
      listItem.classList.add('sidebar__playlist-item', 'list-drag-row')
      listItem.dataset.sidebarSlot = String(index)
      listItem.dataset.sidebarItemId = item.id
      button.classList.add('sidebar__item--reorderable')
      button.addEventListener('pointerdown', (event) =>
        this.beginPendingDrag(event, section.id, item, listItem)
      )
      button.addEventListener('dragstart', (event) => event.preventDefault())
    }

    const label = document.createElement('span')
    label.className = 'sidebar__label'
    label.textContent = item.label

    if (item.thumbnailUrl) {
      button.classList.add('sidebar__item--thumb')
      button.append(this.renderThumbnail(item), label)
    } else {
      button.append(createIcon(item.icon), label)
    }
    if (item.badge !== null) {
      const badge = document.createElement('span')
      badge.className = 'sidebar__badge'
      badge.textContent = String(item.badge)
      badge.setAttribute('aria-hidden', 'true')
      button.append(badge)
    }

    button.addEventListener('click', () => {
      if (this.suppressClick) return
      this.deps.callbacks.onActivate(item)
    })
    button.addEventListener('contextmenu', (event) => {
      if (!item.detail || !this.deps.callbacks.onItemMenu) return
      event.preventDefault()
      button.focus({ preventScroll: true })
      this.deps.callbacks.onItemMenu(item, { x: event.clientX, y: event.clientY })
    })
    button.addEventListener('keydown', (event) => {
      if (!item.detail || !this.deps.callbacks.onItemMenu) return
      if (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey)) {
        event.preventDefault()
        this.deps.callbacks.onItemMenu(item, { anchor: button })
      }
    })
    listItem.append(button)
    return listItem
  }

  private renderThumbnail(item: NavItemModel): HTMLImageElement {
    const image = document.createElement('img')
    image.className = 'sidebar__thumb'
    image.src = item.thumbnailUrl ?? ''
    image.alt = ''
    image.draggable = false
    image.loading = 'lazy'
    image.decoding = 'async'
    image.setAttribute('aria-hidden', 'true')
    image.addEventListener('error', () => image.replaceWith(createIcon(item.icon)), { once: true })
    return image
  }

  private beginPendingDrag(
    event: PointerEvent,
    sectionId: string,
    item: NavItemModel,
    row: HTMLLIElement
  ): void {
    if (event.button !== 0 || this.drag) return
    this.suppressClick = false
    this.cancelPendingDrag()
    this.pendingDrag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      sectionId,
      item,
      row
    }
    window.addEventListener('pointermove', this.handlePendingMove, { passive: false })
    window.addEventListener('pointerup', this.handlePendingUp)
    window.addEventListener('pointercancel', this.cancelPendingDrag)
  }

  private readonly handlePendingMove = (event: PointerEvent): void => {
    const pending = this.pendingDrag
    if (!pending || event.pointerId !== pending.pointerId) return
    if (Math.hypot(event.clientX - pending.startX, event.clientY - pending.startY) < 5) return

    this.cancelPendingDrag()
    if (!pending.row.isConnected) return
    event.preventDefault()
    this.startDrag(pending, event.clientY)
  }

  private readonly handlePendingUp = (event: PointerEvent): void => {
    if (this.pendingDrag?.pointerId === event.pointerId) this.cancelPendingDrag()
  }

  private readonly cancelPendingDrag = (): void => {
    if (!this.pendingDrag) return
    this.pendingDrag = null
    window.removeEventListener('pointermove', this.handlePendingMove)
    window.removeEventListener('pointerup', this.handlePendingUp)
    window.removeEventListener('pointercancel', this.cancelPendingDrag)
  }

  private startDrag(pending: NonNullable<Sidebar['pendingDrag']>, pointerY: number): void {
    const list = this.playlistList(pending.sectionId)
    const playlistId = pending.item.detail?.kind === 'playlist' ? pending.item.detail.id : null
    if (!list || !playlistId) return

    const rows = [...list.querySelectorAll<HTMLElement>('.sidebar__playlist-item')]
    const sourceSlot = rows.indexOf(pending.row)
    if (sourceSlot < 0) return

    const rect = pending.row.getBoundingClientRect()
    const gap = Number.parseFloat(getComputedStyle(list).rowGap || '0')
    const rowHeight = rect.height + (Number.isFinite(gap) ? gap : 0)
    if (rowHeight <= 0) return

    this.suppressClick = true
    this.drag = new ListDragController({
      scroller: this.deps.nav,
      source: pending.row,
      sourceSlot,
      rowCount: rows.length,
      rowHeight,
      rowSelector: '.sidebar__playlist-item',
      pointerY,
      autoScroll: true,
      originTop: () => this.playlistList(pending.sectionId)?.getBoundingClientRect().top ?? 0,
      gapToSlot: (slotGap) => Math.min(Math.max(0, Math.round(slotGap)), rows.length),
      rowSlot: (row) => {
        const value = Number.parseInt(row.dataset.sidebarSlot ?? '', 10)
        return Number.isFinite(value) ? value : null
      },
      dropRowIndex: (slot) => dropHoleSlot(sourceSlot, slot),
      findSourceRow: () =>
        this.deps.nav.querySelector<HTMLElement>(
          `.sidebar__playlist-item[data-sidebar-item-id="${CSS.escape(pending.item.id)}"]`
        ),
      commit: (slot) => {
        this.deps.callbacks.onReorderItem?.(
          pending.sectionId,
          playlistId,
          dropHoleSlot(sourceSlot, slot)
        )
      },
      onDestroy: () => {
        this.drag = null
        this.suppressClick = false
      }
    })
  }

  private playlistList(sectionId: string): HTMLElement | null {
    return this.deps.nav.querySelector<HTMLElement>(
      `.sidebar__list[data-sidebar-section="${CSS.escape(sectionId)}"]`
    )
  }

  private focusedItemId(): string | null {
    const active = document.activeElement
    if (!(active instanceof HTMLElement) || !this.deps.nav.contains(active)) return null
    return active.dataset.navItem ?? null
  }

  private readonly handleNavKeydown = (event: KeyboardEvent): void => {
    const target = event.target
    if (!(target instanceof HTMLElement)) return

    const button = target.closest<HTMLButtonElement>('button[data-nav-item]')
    if (!button || !this.deps.nav.contains(button)) return

    const buttons = [...this.deps.nav.querySelectorAll<HTMLButtonElement>('button[data-nav-item]')]
    const index = buttons.indexOf(button)
    if (index < 0 || buttons.length === 0) return

    let nextIndex: number | null = null
    if (event.key === 'ArrowDown') nextIndex = (index + 1) % buttons.length
    else if (event.key === 'ArrowUp') nextIndex = (index - 1 + buttons.length) % buttons.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = buttons.length - 1
    if (nextIndex === null) return

    event.preventDefault()
    buttons[nextIndex].focus()
  }
}
