import type { PlaylistDetailView } from '../../shared/playlists'
import { normalizePlaylistName } from '../../shared/playlists'
import type { MenuPosition } from '../ui/contextMenu'
import type { PlaylistStatusModel } from './playlistStatusModel'
import type { AppElements } from '../src/dom'

export interface PlaylistViewRenderModel {
  detail: PlaylistDetailView
  status: PlaylistStatusModel
  summaryText: string
  coverUrl: string | null
  fallbackCoverUrl: string | null
  hasPlayable: boolean
}

export interface PlaylistViewDeps {
  elements: AppElements
  onWhy(): void
  onPlay(): void
  onShuffle(): void
  onMore(position: MenuPosition): void
  onRename(id: string, name: string): void
  onChangeCover(): void
}

/** Header and inline name editor for the playlist detail. The list is a separate component. */
export class PlaylistView {
  private readonly deps: PlaylistViewDeps
  private editing = false
  private currentId: string | null = null
  private currentName = ''

  constructor(deps: PlaylistViewDeps) {
    this.deps = deps
    deps.elements.playlistWhyButton.addEventListener('click', () => deps.onWhy())
    deps.elements.playlistPlayButton.addEventListener('click', () => deps.onPlay())
    deps.elements.playlistShuffleButton.addEventListener('click', () => deps.onShuffle())
    deps.elements.playlistMoreButton.addEventListener('click', () =>
      deps.onMore({ anchor: deps.elements.playlistMoreButton })
    )
    deps.elements.playlistCoverButton.addEventListener('click', () => deps.onChangeCover())
    deps.elements.playlistNameButton.addEventListener('click', () => this.beginNameEdit())
    deps.elements.playlistNameInput.addEventListener('blur', () => this.flushNameEdit())
    deps.elements.playlistNameInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault()
        this.commitName()
      } else if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        this.cancelNameEdit()
      }
    })
  }

  render(model: PlaylistViewRenderModel): void {
    const { elements } = this.deps
    const { detail, status } = model

    // A route change must not carry the previous playlist's draft into this one.
    if (this.editing && this.currentId !== null && this.currentId !== detail.id) {
      this.flushNameEdit()
    }
    this.currentId = detail.id
    this.currentName = detail.name

    if (!this.editing) {
      elements.playlistNameButton.textContent = detail.name
      elements.playlistNameButton.disabled = detail.readOnly
      elements.playlistNameButton.hidden = false
      elements.playlistNameInput.hidden = true
    }

    elements.playlistSummary.textContent = model.summaryText
    elements.playlistStatus.textContent = status.text
    elements.playlistStatus.className = `playlist-status playlist-status--${status.tone}`
    elements.playlistWhyButton.hidden = !status.showWhy
    elements.playlistPlayButton.disabled = !model.hasPlayable
    elements.playlistShuffleButton.disabled = !model.hasPlayable
    elements.playlistReadOnly.hidden = !detail.readOnly
    elements.playlistReadOnly.textContent = detail.readOnly
      ? 'Created by a newer version of LyriX. This playlist is read-only.'
      : ''

    elements.playlistCoverButton.hidden = detail.readOnly
    setPlaylistCover(
      elements.playlistCoverImage,
      model.coverUrl,
      model.fallbackCoverUrl,
      `${detail.name} cover`
    )
  }

  beginNameEdit(): void {
    if (this.editing || this.deps.elements.playlistNameButton.disabled) return
    const { elements } = this.deps
    this.editing = true
    elements.playlistNameInput.value = this.currentName
    elements.playlistNameInput.hidden = false
    elements.playlistNameButton.hidden = true
    elements.playlistNameInput.focus({ preventScroll: true })
    elements.playlistNameInput.select()
  }

  cancelNameEdit(): void {
    if (!this.editing) return
    this.editing = false
    const { elements } = this.deps
    elements.playlistNameInput.hidden = true
    elements.playlistNameButton.hidden = false
    elements.playlistNameInput.removeAttribute('aria-invalid')
  }

  /** Commits a pending inline edit before the current playlist is left. */
  flushNameEdit(): void {
    if (!this.editing) return
    if (!this.commitName()) this.cancelNameEdit()
  }

  destroy(): void {
    this.cancelNameEdit()
  }

  private commitName(): boolean {
    const { elements } = this.deps
    const name = normalizePlaylistName(elements.playlistNameInput.value)
    if (name === null) {
      elements.playlistNameInput.setAttribute('aria-invalid', 'true')
      return false
    }

    const id = this.currentId
    const previousName = this.currentName
    this.editing = false
    elements.playlistNameInput.hidden = true
    elements.playlistNameButton.hidden = false
    elements.playlistNameInput.removeAttribute('aria-invalid')
    elements.playlistNameButton.textContent = name
    this.currentName = name
    if (name !== previousName && id) this.deps.onRename(id, name)
    return true
  }
}

function setPlaylistCover(
  image: HTMLImageElement,
  url: string | null,
  fallbackUrl: string | null,
  alt: string
): void {
  if (!url) {
    image.hidden = true
    image.removeAttribute('src')
    image.alt = ''
    image.onerror = null
    return
  }

  image.hidden = false
  image.alt = alt
  delete image.dataset.fallback
  image.onerror = () => {
    // A custom cover file can disappear after an external edit; fall back to the track art.
    if (fallbackUrl && image.dataset.fallback !== 'true') {
      image.dataset.fallback = 'true'
      image.src = fallbackUrl
      return
    }
    image.hidden = true
    image.removeAttribute('src')
    image.alt = ''
  }
  image.src = url
}
