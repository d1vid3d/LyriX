import { buildAppPageModel } from '../navigation/appPageModel'
import type { AppPageKind } from '../navigation/appPageModel'
import { ModalShell } from './modalShell'

/**
 * Floating Settings/About windows. They reuse the shared modal shell, so focus trapping,
 * backdrop close, and focus restore match the playlist dialogs; Escape is handled by the shell's
 * layer registration.
 */
export class AppPageDialog {
  private readonly pages: Record<AppPageKind, ModalShell>
  private current: AppPageKind | null = null

  constructor() {
    this.pages = {
      settings: createPage('settings'),
      about: createPage('about')
    }
  }

  open(kind: AppPageKind): void {
    if (this.current) this.pages[this.current].close()
    this.current = kind
    this.pages[kind].open()
  }

  close(): void {
    if (!this.current) return
    this.pages[this.current].close()
    this.current = null
  }

  isOpen(): boolean {
    return this.current !== null && this.pages[this.current].isOpen()
  }

  destroy(): void {
    this.close()
    for (const page of Object.values(this.pages)) page.destroy()
  }
}

function createPage(kind: AppPageKind): ModalShell {
  const model = buildAppPageModel(kind)
  const shell = new ModalShell({
    id: `app-page-${kind}`,
    className: 'app-page-dialog',
    title: model.title,
    sizeClass: 'modal__dialog--page'
  })

  const eyebrow = document.createElement('span')
  eyebrow.className = 'app-page-dialog__eyebrow'
  eyebrow.textContent = model.eyebrow

  const description = document.createElement('p')
  description.className = 'app-page-dialog__description'
  description.textContent = model.description

  shell.body.append(eyebrow, description)
  return shell
}
