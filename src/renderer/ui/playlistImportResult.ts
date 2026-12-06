import type { PlaylistImportResult } from '../../shared/playlists'
import { ModalShell } from './modalShell'

type CompletedImport = Extract<PlaylistImportResult, { ok: true; canceled?: false }>

/** Result modal shown after an M3U8 import. */
export class PlaylistImportResultDialog {
  private readonly shell: ModalShell
  private readonly summary: HTMLParagraphElement
  private readonly unmatched: HTMLUListElement
  private readonly unmatchedWrap: HTMLDivElement
  private readonly openButton: HTMLButtonElement
  private result: CompletedImport | null = null

  constructor() {
    this.shell = new ModalShell({
      id: 'playlist-import-result',
      className: 'playlist-import-result',
      title: 'Import playlist',
      sizeClass: 'modal__dialog--playlist'
    })

    this.summary = document.createElement('p')
    this.summary.className = 'playlist-import-result__summary'

    this.unmatchedWrap = document.createElement('div')
    this.unmatchedWrap.className = 'playlist-import-result__unmatched'
    const heading = document.createElement('p')
    heading.className = 'playlist-import-result__unmatched-title'
    heading.textContent = 'Unmatched entries'
    this.unmatched = document.createElement('ul')
    this.unmatched.className = 'playlist-import-result__list'
    this.unmatchedWrap.append(heading, this.unmatched)

    const actions = document.createElement('div')
    actions.className = 'playlist-import-result__actions'
    const close = document.createElement('button')
    close.type = 'button'
    close.className = 'playlist-import-result__dismiss'
    close.textContent = 'Close'
    close.addEventListener('click', () => this.shell.close())
    this.openButton = document.createElement('button')
    this.openButton.type = 'button'
    this.openButton.className = 'playlist-import-result__open action-primary'
    this.openButton.textContent = 'Open playlist'
    actions.append(close, this.openButton)

    this.shell.body.append(this.summary, this.unmatchedWrap, actions)
  }

  open(result: CompletedImport, playlistName: string, onOpen: (id: string) => void): void {
    this.result = result
    this.summary.textContent = `Imported ${result.imported} of ${result.total} tracks into ${playlistName}.`
    this.unmatchedWrap.hidden = result.unmatched.length === 0
    const fragment = document.createDocumentFragment()
    for (const entry of result.unmatched) {
      const row = document.createElement('li')
      row.textContent = `Line ${entry.line}: ${entry.label}`
      fragment.append(row)
    }
    this.unmatched.replaceChildren(fragment)
    this.shell.open()
    this.openButton.focus({ preventScroll: true })
    this.openButton.onclick = () => {
      const current = this.result
      this.shell.close()
      if (current) onOpen(current.playlistId)
    }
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
}
