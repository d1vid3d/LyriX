import { APP_VERSION } from '../src/appVersion'
import { buildAppMenuModel } from '../menus/appMenuModel'
import type { AppMenuCommand, AppMenuItem } from '../menus/appMenuModel'
import { ContextMenu } from './contextMenu'

export interface AppMenuDeps {
  trigger: HTMLButtonElement
  getState(): { canOpenFolder: boolean; canRescan: boolean }
  getFolderName(): string | null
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
      className: 'context-menu--app',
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
    const folderName = this.deps.getFolderName()
    const items = buildAppMenuModel({ ...state, isMac: this.deps.isMac })
    this.deps.trigger.setAttribute('aria-expanded', 'true')
    this.menu.show(
      items,
      { x: 10, y: 38 },
      {
        keepOpenOnOriginPointerDown: true,
        footer: [APP_VERSION, 'local-first', ...(folderName ? [folderName] : [])],
        onClose: () => this.deps.trigger.setAttribute('aria-expanded', 'false')
      }
    )
  }

  private readonly handleTriggerClick = (): void => {
    if (this.menu.isOpen()) this.menu.close(true)
    else this.open()
  }
}
