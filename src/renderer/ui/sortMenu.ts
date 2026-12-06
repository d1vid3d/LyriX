import { getSortOptions } from '../library/query'
import type { LibraryView } from '../library/query'
import { ContextMenu } from './contextMenu'
import type { MenuItem } from './contextMenu'

export interface SortMenuItem extends MenuItem {
  sortKey: string
}

export interface SortMenuDeps {
  /** Called before the menu opens so other floating menus can close themselves. */
  onOpen?(): void
  /** Called after the menu closes so the trigger's aria state can be refreshed. */
  onClose?(): void
}

/** Radio-style sort menu anchored to the Library header's sort button. */
export class SortMenu {
  private readonly deps: SortMenuDeps
  private readonly menu: ContextMenu<SortMenuItem>
  private onSelect: ((sortKey: string) => void) | null = null

  constructor(deps: SortMenuDeps = {}) {
    this.deps = deps
    this.menu = new ContextMenu<SortMenuItem>({
      label: 'Sort options',
      className: 'context-menu--sort',
      onSelect: (item) => this.onSelect?.(item.sortKey),
      onOpen: () => deps.onOpen?.()
    })
  }

  open(
    anchor: HTMLElement,
    view: LibraryView,
    current: string,
    onSelect: (sortKey: string) => void
  ): void {
    this.onSelect = onSelect
    const items = getSortOptions(view).map((option) => ({
      id: option.key,
      label: option.label,
      sortKey: option.key,
      checked: option.key === current
    }))

    this.menu.show(
      items,
      { anchor },
      {
        align: 'end',
        keepOpenOnOriginPointerDown: true,
        onClose: () => this.deps.onClose?.()
      }
    )
  }

  close(restoreFocus = false): void {
    this.menu.close(restoreFocus)
  }

  isOpen(): boolean {
    return this.menu.isOpen()
  }

  destroy(): void {
    this.menu.destroy()
  }
}
