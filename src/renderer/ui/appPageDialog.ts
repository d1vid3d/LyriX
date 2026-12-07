import type { AppInfo } from '../../shared/appInfo'
import type { LyricPreference } from '../../shared/lyrics/sources'
import type { SettingsController } from '../settings/settingsController'
import { buildAboutContent } from '../navigation/aboutModel'
import type { AboutContent } from '../navigation/aboutModel'
import { buildAppPageModel } from '../navigation/appPageModel'
import type { AppPageKind } from '../navigation/appPageModel'
import { APP_VERSION } from '../src/appVersion'
import { createIcon } from './icons'
import { ModalShell } from './modalShell'
import { SettingsView } from './settingsView'

export interface AppPageDialogDeps {
  loadAppInfo(): Promise<AppInfo>
  settingsController: SettingsController
  getLyricPreference(): LyricPreference
  subscribeLyricPreference(listener: (preference: LyricPreference) => void): () => void
}

interface PageHandle {
  shell: ModalShell
  refresh?(): void
  destroy?(): void
}

/**
 * Floating Settings/About windows. They reuse the shared modal shell, so focus trapping,
 * backdrop close, and focus restore match the playlist dialogs; Escape is handled by the shell's
 * layer registration. The About page is permanent: its rows are rebuilt from a pure model each
 * time it opens.
 */
export class AppPageDialog {
  private readonly pages: Record<AppPageKind, PageHandle>
  private current: AppPageKind | null = null

  constructor(deps: AppPageDialogDeps) {
    this.pages = {
      settings: createSettingsPage(deps),
      about: createAboutPage(deps.loadAppInfo)
    }
  }

  open(kind: AppPageKind): void {
    if (this.current) this.pages[this.current].shell.close()
    this.current = kind
    this.pages[kind].shell.open()
    this.pages[kind].refresh?.()
  }

  close(): void {
    if (!this.current) return
    this.pages[this.current].shell.close()
    this.current = null
  }

  isOpen(): boolean {
    return this.current !== null && this.pages[this.current].shell.isOpen()
  }

  destroy(): void {
    this.close()
    for (const page of Object.values(this.pages)) {
      page.destroy?.()
      page.shell.destroy()
    }
  }
}

function createSettingsPage(deps: AppPageDialogDeps): PageHandle {
  const model = buildAppPageModel('settings')
  const shell = createShell('settings', model.title, true)

  const eyebrow = document.createElement('span')
  eyebrow.className = 'app-page-dialog__eyebrow'
  eyebrow.textContent = model.eyebrow

  const description = document.createElement('p')
  description.className = 'app-page-dialog__description'
  description.textContent = model.description

  const view = new SettingsView({
    controller: deps.settingsController,
    getLyricPreference: deps.getLyricPreference,
    subscribeLyricPreference: deps.subscribeLyricPreference
  })

  shell.body.append(eyebrow, description, view.element)
  return {
    shell,
    refresh: () => view.refresh(),
    destroy: () => view.destroy()
  }
}

function createAboutPage(loadAppInfo: () => Promise<AppInfo>): PageHandle {
  const model = buildAppPageModel('about')
  const shell = createShell('about', model.title)

  const eyebrow = document.createElement('span')
  eyebrow.className = 'app-page-dialog__eyebrow'
  eyebrow.textContent = model.eyebrow

  const description = document.createElement('p')
  description.className = 'app-page-dialog__description'
  description.textContent = model.description

  const details = document.createElement('div')
  details.className = 'app-page-dialog__details'
  appendLoading(details)

  shell.body.append(eyebrow, description, details)

  let requestId = 0

  const refresh = (): void => {
    const id = ++requestId
    void loadAppInfo()
      .then((info) => {
        if (id !== requestId) return
        details.replaceChildren(renderSections(buildAboutContent(APP_VERSION, info)))
      })
      .catch((error: unknown) => {
        if (id !== requestId) return
        console.error('[renderer] Could not load About details', error)
        details.replaceChildren(renderUnavailable())
      })
  }

  return { shell, refresh }
}

function createShell(kind: AppPageKind, title: string, scrollable = false): ModalShell {
  return new ModalShell({
    id: `app-page-${kind}`,
    className: 'app-page-dialog',
    title,
    sizeClass: 'modal__dialog--page',
    scrollable
  })
}

function appendLoading(container: HTMLElement): void {
  const loading = document.createElement('p')
  loading.className = 'app-page-dialog__description'
  loading.textContent = 'Loading details…'
  container.append(loading)
}

function renderUnavailable(): HTMLElement {
  const message = document.createElement('p')
  message.className = 'app-page-dialog__description'
  message.textContent = 'Details are unavailable right now.'
  return message
}

function renderSections(content: AboutContent): DocumentFragment {
  const fragment = document.createDocumentFragment()

  for (const section of content.sections) {
    const sectionElement = document.createElement('section')
    sectionElement.className = 'app-page-dialog__section'

    const title = document.createElement('h3')
    title.className = 'app-page-dialog__section-title'
    title.textContent = section.title

    const rows = document.createElement('dl')
    rows.className = 'app-page-dialog__rows'

    for (const row of section.rows) {
      const rowElement = document.createElement('div')
      rowElement.className = 'app-page-dialog__row'

      const label = document.createElement('dt')
      label.className = 'app-page-dialog__label'
      label.textContent = row.label

      const value = document.createElement('dd')
      value.className = 'app-page-dialog__value'

      if (row.statusTone) {
        const dot = document.createElement('span')
        dot.className = `app-page-dialog__status-dot app-page-dialog__status-dot--${row.statusTone}`
        dot.setAttribute('aria-hidden', 'true')
        value.append(dot)
      }

      const text = document.createElement('span')
      text.className = row.copyValue
        ? 'app-page-dialog__value-text app-page-dialog__mono'
        : 'app-page-dialog__value-text'
      text.textContent = row.value
      value.append(text)

      if (row.copyValue) value.append(createCopyControl(row.label, row.copyValue))

      rowElement.append(label, value)
      rows.append(rowElement)
    }

    sectionElement.append(title, rows)
    fragment.append(sectionElement)
  }

  return fragment
}

const COPY_ICON_CLASS = 'icon app-page-dialog__copy-icon'

function createCopyControl(label: string, value: string): HTMLElement {
  const wrap = document.createElement('span')
  wrap.className = 'app-page-dialog__copy-wrap'

  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'app-page-dialog__copy'
  button.append(createIcon('copy', COPY_ICON_CLASS))
  button.setAttribute('aria-label', `Copy ${label}`)
  button.title = `Copy ${label}`

  const status = document.createElement('span')
  status.className = 'app-page-dialog__copy-status'
  status.setAttribute('aria-live', 'polite')

  button.addEventListener('click', () => {
    void copyValue(value, label, button, status)
  })

  wrap.append(button, status)
  return wrap
}

async function copyValue(
  value: string,
  label: string,
  button: HTMLButtonElement,
  status: HTMLElement
): Promise<void> {
  try {
    await navigator.clipboard.writeText(value)
    button.replaceChildren(createIcon('check', COPY_ICON_CLASS))
    button.classList.add('app-page-dialog__copy--copied')
    button.setAttribute('aria-label', `Copied ${label}`)
    status.textContent = 'Copied to clipboard'
  } catch (error) {
    console.error('[renderer] Could not copy the value', error)
    button.classList.add('app-page-dialog__copy--error')
    status.textContent = 'Could not copy'
  }

  setTimeout(() => {
    if (!button.isConnected) return
    button.replaceChildren(createIcon('copy', COPY_ICON_CLASS))
    button.classList.remove('app-page-dialog__copy--copied', 'app-page-dialog__copy--error')
    button.setAttribute('aria-label', `Copy ${label}`)
    status.textContent = ''
  }, 1500)
}
