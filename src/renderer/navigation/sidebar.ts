import { NAV_ICONS } from './navIcons'
import type { NavIconKey } from './navIcons'
import type { NavItemModel, NavModel, NavSectionModel } from './navModel'
import type { MenuPosition } from '../ui/contextMenu'

export interface SidebarCallbacks {
  onActivate(item: NavItemModel): void
  onToggleCollapsed(collapsed: boolean): void
  onSectionAction?(sectionId: string, actionId: string): void
  onItemMenu?(item: NavItemModel, position: MenuPosition): void
}

export interface SidebarDeps {
  root: HTMLElement
  nav: HTMLElement
  toggleButton: HTMLButtonElement
  callbacks: SidebarCallbacks
}

function createIcon(icon: NavIconKey): SVGSVGElement {
  const definition = NAV_ICONS[icon]
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.classList.add('sidebar__icon')
  svg.setAttribute('viewBox', definition.viewBox)
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('focusable', 'false')

  for (const data of definition.paths) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    path.setAttribute('d', data)
    svg.append(path)
  }

  return svg
}

/** Registry-driven sidebar DOM. It renders models and reports activation; it owns no controllers. */
export class Sidebar {
  private readonly deps: SidebarDeps
  private itemButtons = new Map<string, HTMLButtonElement>()

  constructor(deps: SidebarDeps) {
    this.deps = deps
    deps.toggleButton.addEventListener('click', () => {
      const collapsed = !deps.root.classList.contains('sidebar--collapsed')
      deps.callbacks.onToggleCollapsed(collapsed)
    })
    deps.nav.addEventListener('keydown', this.handleNavKeydown)
  }

  update(model: NavModel): void {
    const focusedId = this.focusedItemId()
    const { root, toggleButton } = this.deps

    root.classList.toggle('sidebar--collapsed', model.collapsed)
    toggleButton.setAttribute('aria-expanded', String(!model.collapsed))
    toggleButton.setAttribute('aria-label', model.collapsed ? 'Expand sidebar' : 'Collapse sidebar')
    toggleButton.title = model.collapsed ? 'Expand sidebar' : 'Collapse sidebar'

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
  }

  destroy(): void {
    this.deps.nav.removeEventListener('keydown', this.handleNavKeydown)
    this.deps.nav.replaceChildren()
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
        button.className = 'sidebar__action'
        button.textContent = action.label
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
    for (const item of section.items) list.append(this.renderListItem(item))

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

  private renderListItem(item: NavItemModel): HTMLLIElement {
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

    const label = document.createElement('span')
    label.className = 'sidebar__label'
    label.textContent = item.label

    if (item.thumbnailUrl) {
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

    button.addEventListener('click', () => this.deps.callbacks.onActivate(item))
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
    image.loading = 'lazy'
    image.decoding = 'async'
    image.setAttribute('aria-hidden', 'true')
    image.addEventListener('error', () => image.replaceWith(createIcon(item.icon)), { once: true })
    return image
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
