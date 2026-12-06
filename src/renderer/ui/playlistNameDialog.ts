import { normalizePlaylistName } from '../../shared/playlists'
import { ModalShell } from './modalShell'

/** Small name prompt used by “Save queue as playlist…”. */
export class PlaylistNameDialog {
  private readonly shell: ModalShell
  private readonly input: HTMLInputElement
  private readonly submit: HTMLButtonElement
  private onSubmit: ((name: string) => void) | null = null

  constructor() {
    this.shell = new ModalShell({
      id: 'playlist-name-dialog',
      className: 'playlist-name-dialog',
      title: 'Save queue as playlist',
      sizeClass: 'modal__dialog--playlist'
    })

    const label = document.createElement('label')
    label.className = 'playlist-name-dialog__label'
    label.textContent = 'Playlist name'

    this.input = document.createElement('input')
    this.input.type = 'text'
    this.input.maxLength = 100
    this.input.className = 'playlist-name-dialog__input'
    this.input.autocomplete = 'off'
    this.input.spellcheck = false
    this.input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault()
        this.commit()
      }
    })

    this.submit = document.createElement('button')
    this.submit.type = 'button'
    this.submit.className = 'playlist-name-dialog__submit action-primary'
    this.submit.textContent = 'Save'
    this.submit.addEventListener('click', () => this.commit())

    const cancel = document.createElement('button')
    cancel.type = 'button'
    cancel.className = 'playlist-name-dialog__cancel'
    cancel.textContent = 'Cancel'
    cancel.addEventListener('click', () => this.shell.close())

    const actions = document.createElement('div')
    actions.className = 'playlist-name-dialog__actions'
    actions.append(cancel, this.submit)

    label.append(this.input)
    this.shell.body.append(label, actions)
  }

  open(defaultName: string, onSubmit: (name: string) => void): void {
    this.onSubmit = onSubmit
    this.input.value = defaultName
    this.input.removeAttribute('aria-invalid')
    this.shell.open()
    this.input.focus({ preventScroll: true })
    this.input.select()
  }

  isOpen(): boolean {
    return this.shell.isOpen()
  }

  close(): void {
    this.shell.close()
  }

  destroy(): void {
    this.shell.destroy()
  }

  private commit(): void {
    const name = normalizePlaylistName(this.input.value)
    if (name === null) {
      this.input.setAttribute('aria-invalid', 'true')
      return
    }

    const action = this.onSubmit
    this.onSubmit = null
    this.shell.close()
    action?.(name)
  }
}
