import type { PlaylistSummary } from '../../shared/playlists'
import { normalizePlaylistName } from '../../shared/playlists'
import { ModalShell } from './modalShell'
import { buildPlaylistPickerModel } from '../playlists/playlistPickerModel'
import type { PlaylistPickerRow } from '../playlists/playlistPickerModel'

export interface PlaylistPickerDeps {
  getSummaries(): readonly PlaylistSummary[]
  onPick(playlistId: string, trackIds: readonly string[]): void
  onCreate(name: string, trackIds: readonly string[]): void
}

/** Searchable add-to-playlist picker with an inline New playlist row. */
export class PlaylistPicker {
  private readonly deps: PlaylistPickerDeps
  private readonly shell: ModalShell
  private readonly filter: HTMLInputElement
  private readonly list: HTMLDivElement
  private readonly createRow: HTMLDivElement
  private readonly createInput: HTMLInputElement
  private readonly createButton: HTMLButtonElement
  private trackIds: readonly string[] = []

  constructor(deps: PlaylistPickerDeps) {
    this.deps = deps
    this.shell = new ModalShell({
      id: 'playlist-picker',
      className: 'playlist-picker',
      title: 'Add to playlist',
      sizeClass: 'modal__dialog--playlist'
    })

    this.filter = document.createElement('input')
    this.filter.type = 'search'
    this.filter.className = 'playlist-picker__filter'
    this.filter.placeholder = 'Filter playlists'
    this.filter.setAttribute('aria-label', 'Filter playlists')
    this.filter.autocomplete = 'off'
    this.filter.spellcheck = false
    this.filter.addEventListener('input', () => this.render())
    this.filter.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown') {
        event.preventDefault()
        this.firstRow()?.focus()
      }
    })

    this.list = document.createElement('div')
    this.list.className = 'playlist-picker__list'
    this.list.setAttribute('role', 'listbox')
    this.list.setAttribute('aria-label', 'Playlists')
    this.list.addEventListener('keydown', (event) => this.handleListKeydown(event))

    this.createRow = document.createElement('div')
    this.createRow.className = 'playlist-picker__create'
    this.createRow.hidden = true
    this.createInput = document.createElement('input')
    this.createInput.type = 'text'
    this.createInput.maxLength = 100
    this.createInput.className = 'playlist-picker__create-input'
    this.createInput.placeholder = 'Playlist name'
    this.createInput.setAttribute('aria-label', 'New playlist name')
    this.createButton = document.createElement('button')
    this.createButton.type = 'button'
    this.createButton.className = 'playlist-picker__create-button action-primary'
    this.createButton.textContent = 'Create'
    this.createButton.addEventListener('click', () => this.commitCreate())
    this.createInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault()
        this.commitCreate()
      } else if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        this.cancelCreate()
      }
    })
    this.createRow.append(this.createInput, this.createButton)

    this.shell.body.append(this.filter, this.list, this.createRow)
  }

  open(trackIds: readonly string[]): void {
    this.trackIds = [...trackIds]
    this.createRow.hidden = true
    this.filter.value = ''
    this.render()
    this.shell.open()
    this.filter.focus({ preventScroll: true })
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

  private render(): void {
    const rows = buildPlaylistPickerModel(this.deps.getSummaries(), this.filter.value)
    const fragment = document.createDocumentFragment()
    for (const row of rows) fragment.append(this.createRowElement(row))
    this.list.replaceChildren(fragment)
  }

  private createRowElement(row: PlaylistPickerRow): HTMLElement {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'playlist-picker__row'
    button.dataset.pickerRow = row.id
    button.setAttribute('role', 'option')
    if (row.kind === 'new') button.classList.add('playlist-picker__row--new')

    const label = document.createElement('span')
    label.className = 'playlist-picker__label'
    label.textContent = row.label
    const meta = document.createElement('span')
    meta.className = 'playlist-picker__meta'
    meta.textContent = row.meta
    button.append(label, meta)

    button.addEventListener('click', () => {
      if (row.kind === 'new') this.beginCreate()
      else this.pick(row.id)
    })
    return button
  }

  private pick(playlistId: string): void {
    const trackIds = this.trackIds
    this.close()
    this.deps.onPick(playlistId, trackIds)
  }

  private beginCreate(): void {
    this.createRow.hidden = false
    this.createInput.value = ''
    this.createInput.focus({ preventScroll: true })
  }

  private commitCreate(): void {
    const name = normalizePlaylistName(this.createInput.value)
    if (name === null) {
      this.createInput.setAttribute('aria-invalid', 'true')
      return
    }
    const trackIds = this.trackIds
    this.close()
    this.deps.onCreate(name, trackIds)
  }

  private cancelCreate(): void {
    this.createRow.hidden = true
    this.filter.focus({ preventScroll: true })
  }

  private firstRow(): HTMLElement | null {
    return this.list.querySelector<HTMLElement>('[data-picker-row]')
  }

  private rows(): HTMLElement[] {
    return [...this.list.querySelectorAll<HTMLElement>('[data-picker-row]')]
  }

  private handleListKeydown(event: KeyboardEvent): void {
    const target = event.target
    if (!(target instanceof HTMLElement)) return
    const row = target.closest<HTMLElement>('[data-picker-row]')
    if (!row) return
    const rows = this.rows()
    const index = rows.indexOf(row)
    if (index < 0) return

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      rows[Math.min(rows.length - 1, index + 1)]?.focus()
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (index === 0) this.filter.focus({ preventScroll: true })
      else rows[index - 1]?.focus()
    } else if (event.key === 'Home') {
      event.preventDefault()
      rows[0]?.focus()
    } else if (event.key === 'End') {
      event.preventDefault()
      rows[rows.length - 1]?.focus()
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      row.click()
    }
  }
}
