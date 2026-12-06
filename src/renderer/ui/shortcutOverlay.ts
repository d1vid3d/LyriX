import { buildShortcutOverlayModel } from '../shortcuts/overlayModel'
import type { ShortcutDefinition } from '../shortcuts/shortcutRegistry'
import { ModalShell } from './modalShell'

/** Modal keyboard-shortcut reference generated from the registry. */
export class ShortcutOverlay {
  private readonly shell: ModalShell
  private readonly definitions: readonly ShortcutDefinition[]
  private readonly isMac: boolean

  constructor(definitions: readonly ShortcutDefinition[], isMac: boolean) {
    this.definitions = definitions
    this.isMac = isMac
    this.shell = new ModalShell({
      id: 'shortcut-overlay',
      className: 'shortcut-overlay',
      title: 'Keyboard shortcuts',
      sizeClass: 'modal__dialog--shortcuts',
      closeLabel: 'Close keyboard shortcuts',
      scrollable: true
    })
    this.render()
  }

  open(): void {
    this.shell.open()
  }

  close(): void {
    this.shell.close()
  }

  toggle(): void {
    if (this.shell.isOpen()) this.close()
    else this.open()
  }

  isOpen(): boolean {
    return this.shell.isOpen()
  }

  destroy(): void {
    this.shell.destroy()
  }

  private render(): void {
    const groups = buildShortcutOverlayModel(this.definitions, { isMac: this.isMac })
    const fragment = document.createDocumentFragment()

    for (const group of groups) {
      const section = document.createElement('section')
      section.className = 'shortcut-overlay__group'

      const heading = document.createElement('h3')
      heading.className = 'shortcut-overlay__group-title'
      heading.textContent = group.category

      const list = document.createElement('dl')
      list.className = 'shortcut-overlay__list'

      for (const row of group.rows) {
        const term = document.createElement('dt')
        term.className = 'shortcut-overlay__label'
        term.textContent = row.label

        const description = document.createElement('dd')
        description.className = 'shortcut-overlay__chords'
        row.chords.forEach((chord, index) => {
          if (index > 0) description.append(' / ')
          const key = document.createElement('kbd')
          key.textContent = chord
          description.append(key)
        })

        list.append(term, description)
      }

      section.append(heading, list)
      fragment.append(section)
    }

    this.shell.body.replaceChildren(fragment)
  }
}
