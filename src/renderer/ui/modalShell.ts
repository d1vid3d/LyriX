import { createIcon } from './icons'

/** Shared modal shell for the playlist dialogs. Escape is owned by the layer stack, not the shell. */
export class ModalShell {
  readonly root: HTMLDivElement
  readonly dialog: HTMLElement
  readonly body: HTMLDivElement
  private readonly title: HTMLHeadingElement
  private readonly onClose: (() => void) | undefined
  private openState = false
  private opener: HTMLElement | null = null

  constructor(options: {
    id: string
    className: string
    title: string
    sizeClass?: string
    closeLabel?: string
    scrollable?: boolean
    onClose?(): void
  }) {
    this.onClose = options.onClose
    this.root = document.createElement('div')
    this.root.id = options.id
    this.root.className = `modal ${options.className}`
    this.root.hidden = true

    const backdrop = document.createElement('div')
    backdrop.className = `modal__backdrop ${options.className}__backdrop`

    this.dialog = document.createElement('section')
    this.dialog.className = [
      'modal__dialog',
      options.sizeClass ?? '',
      `${options.className}__dialog`
    ]
      .filter(Boolean)
      .join(' ')
    this.dialog.setAttribute('role', 'dialog')
    this.dialog.setAttribute('aria-modal', 'true')
    this.dialog.setAttribute('aria-labelledby', `${options.id}-title`)
    this.dialog.tabIndex = -1

    const header = document.createElement('header')
    header.className = `modal__header ${options.className}__header`

    this.title = document.createElement('h2')
    this.title.id = `${options.id}-title`
    this.title.className = `modal__title ${options.className}__title`
    this.title.textContent = options.title

    const closeLabel = options.closeLabel ?? 'Close'
    const close = document.createElement('button')
    close.type = 'button'
    close.className = `modal__close ${options.className}__close`
    close.append(createIcon('close'))
    close.setAttribute('aria-label', closeLabel)
    close.title = 'Close'
    close.addEventListener('click', () => this.close())

    this.body = document.createElement('div')
    this.body.className = [
      'modal__body',
      options.scrollable ? 'modal__body--scroll' : '',
      `${options.className}__body`
    ]
      .filter(Boolean)
      .join(' ')

    header.append(this.title, close)
    this.dialog.append(header, this.body)
    this.root.append(backdrop, this.dialog)
    this.root.addEventListener('pointerdown', (event) => {
      if (event.target === this.root || event.target === backdrop) this.close()
    })
    this.dialog.addEventListener('keydown', this.handleKeydown)
    document.body.append(this.root)
  }

  open(): void {
    if (this.openState) return
    this.opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    this.openState = true
    this.root.hidden = false
    this.dialog.focus({ preventScroll: true })
  }

  close(): void {
    if (!this.openState) return
    this.openState = false
    this.root.hidden = true
    this.onClose?.()
    const opener = this.opener
    this.opener = null
    if (opener?.isConnected) opener.focus({ preventScroll: true })
  }

  isOpen(): boolean {
    return this.openState
  }

  focusFirst(): void {
    const first = this.focusable()[0]
    if (first) first.focus({ preventScroll: true })
    else this.dialog.focus({ preventScroll: true })
  }

  destroy(): void {
    this.close()
    this.dialog.removeEventListener('keydown', this.handleKeydown)
    this.root.remove()
  }

  private focusable(): HTMLElement[] {
    return [
      ...this.dialog.querySelectorAll<HTMLElement>(
        'button:not(:disabled), input:not(:disabled), [tabindex="0"]'
      )
    ].filter((element) => element.getClientRects().length > 0)
  }

  private readonly handleKeydown = (event: KeyboardEvent): void => {
    if (event.key !== 'Tab') return
    const focusable = this.focusable()
    if (focusable.length === 0) {
      event.preventDefault()
      this.dialog.focus({ preventScroll: true })
      return
    }

    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus({ preventScroll: true })
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus({ preventScroll: true })
    }
  }
}
