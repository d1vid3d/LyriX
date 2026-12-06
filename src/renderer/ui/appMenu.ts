import { buildAppMenuModel } from '../menus/appMenuModel'
import type { AppMenuCommand, AppMenuItem } from '../menus/appMenuModel'
import { ContextMenu } from './contextMenu'

export interface AppMenuDeps {
  trigger: HTMLButtonElement
  getState(): { canOpenFolder: boolean; canRescan: boolean }
  isMac: boolean
  onSelect(command: AppMenuCommand): void
  /** Called before the menu opens so other floating menus can close themselves. */
  onOpen?(): void
}

/** The top-left application menu: library actions, settings, help, and about. */
export class AppMenu {
  private readonly deps: AppMenuDeps
  private readonly menu: ContextMenu<AppMenuItem>

  constructor(deps: AppMenuDeps) {
    this.deps = deps
    this.menu = new ContextMenu<AppMenuItem>({
      label: 'Application menu',
      onSelect: (item) => {
        if (item.command) deps.onSelect(item.command)
      },
      onOpen: () => deps.onOpen?.()
    })

    deps.trigger.addEventListener('click', this.handleTriggerClick)
  }

  isOpen(): boolean {
    return this.menu.isOpen()
  }

  close(restoreFocus = false): void {
    this.menu.close(restoreFocus)
  }

  destroy(): void {
    this.deps.trigger.removeEventListener('click', this.handleTriggerClick)
    this.menu.destroy()
  }

  private open(): void {
    const state = this.deps.getState()
    const items = buildAppMenuModel({ ...state, isMac: this.deps.isMac })
    this.deps.trigger.setAttribute('aria-expanded', 'true')
    this.menu.show(
      items,
      { anchor: this.deps.trigger },
      {
        keepOpenOnOriginPointerDown: true,
        onClose: () => this.deps.trigger.setAttribute('aria-expanded', 'false')
      }
    )
  }

  private readonly handleTriggerClick = (): void => {
    if (this.menu.isOpen()) this.menu.close(true)
    else this.open()
  }
}
