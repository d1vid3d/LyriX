import type { LyricDocument } from '../../shared/lyrics'
import type { LyricPreference } from '../../shared/lyrics/sources'
import type { Album, Track } from '../../shared/types'
import type { LyricsState } from '../lyrics/lyricsController'
import { buildSourceMenuModel } from '../lyrics/sourceMenuModel'
import type { SourceMenuModel } from '../lyrics/sourceMenuModel'
import type { TranslationToggleModel } from '../lyrics/translationMenuModel'
import { LyricSourceMenu } from '../ui/lyricSourceMenu'
import { createFavoriteButton, updateFavoriteButton } from '../ui/favoriteButton'
import { TranslationToggle } from '../ui/translationToggle'
import type { AppElements } from './dom'
import { artistNamesForTrack, renderArtistLinks } from './artistLinks'
import { setCoverImage } from './format'

export interface LyricViewLike {
  setDocument(
    doc: LyricDocument,
    translationKey?: string | null,
    translationVariant?: string | null
  ): void
  start(): void
  stop(): void
  showMessage(message: string): void
}

export interface NowPlayingDeps {
  elements: AppElements
  getCurrentTrack(): Track | null
  getAlbumForTrack(track: Track): Album | null
  lyricsState(): LyricsState
  subscribeLyrics(listener: (state: LyricsState) => void): () => void
  selectLyricSource(sourceId: string | null): void
  setLyricPreference(preference: LyricPreference): void
  setTranslationEnabled(enabled: boolean): void
  selectTranslation(id: string | null): void
  reloadLyrics(): void
  lyricView: LyricViewLike
  showSection(section: HTMLElement): void
  currentSection(): HTMLElement
  refreshScreen(): void
  renderNowPlaying(): void
  closeContextMenu(): void
  isFavorite(trackId: string): boolean
  onToggleFavorite(trackId: string): void
  onOpenArtist(artistName: string): void
  onOpenAlbum(albumId: string): void
}

/** Owns the Now Playing section lifecycle, its lyric subscription, and the source menu. */
export class NowPlayingController {
  private readonly deps: NowPlayingDeps
  private readonly menu: LyricSourceMenu
  private readonly translationToggle: TranslationToggle
  private open = false
  private dirty = false
  private translationToggleModel: TranslationToggleModel | null = null

  constructor(deps: NowPlayingDeps) {
    this.deps = deps
    this.menu = new LyricSourceMenu(deps.elements.lyricSourceMenu, {
      onSelect: (sourceId) => deps.selectLyricSource(sourceId),
      onPreference: (preference) => deps.setLyricPreference(preference),
      onTranslationToggle: (enabled) => deps.setTranslationEnabled(enabled),
      onTranslationSelect: (id) => deps.selectTranslation(id),
      onReload: () => deps.reloadLyrics(),
      onOpen: () => deps.closeContextMenu()
    })
    this.translationToggle = new TranslationToggle(deps.elements.translationToggle, {
      onToggle: (enabled) => deps.setTranslationEnabled(enabled)
    })

    deps.elements.nowPlayingTarget.addEventListener('click', () => this.toggle())
    deps.elements.nowPlayingCloseButton.addEventListener('click', () => this.closeNowPlaying())
    deps.elements.nowPlayingAlbum.addEventListener('click', () => this.openCurrentAlbum())
    deps.elements.nowExpandButton.addEventListener('click', (event) => {
      event.stopPropagation()
      this.toggle()
    })
  }

  isOpen(): boolean {
    return this.open
  }

  isSourceMenuOpen(): boolean {
    return this.menu.isOpen()
  }

  closeSourceMenu(): void {
    this.menu.close()
  }

  /** Escape path: close the source menu and return focus to its chip. */
  closeSourceMenuAndFocus(): void {
    this.menu.closeAndFocusTrigger()
  }

  toggle(): void {
    if (this.open) this.closeNowPlaying()
    else this.openNowPlaying()
  }

  /** True when Now Playing is open and the translation toggle is enabled for the lyrics. */
  isTranslationAvailable(): boolean {
    return (
      this.open && this.translationToggleModel !== null && !this.translationToggleModel.disabled
    )
  }

  toggleTranslation(): void {
    const model = this.translationToggleModel
    if (!this.open || !model || model.disabled) return
    this.deps.setTranslationEnabled(!model.pressed)
  }

  markDirty(): void {
    if (this.open) this.dirty = true
  }

  private openCurrentAlbum(): void {
    const track = this.deps.getCurrentTrack()
    if (!track) return
    const album = this.deps.getAlbumForTrack(track)
    this.closeNowPlaying()
    this.deps.onOpenAlbum(album?.id ?? '')
  }

  private syncToggleState(): void {
    const { elements } = this.deps
    const label = this.open ? 'Close Now Playing' : 'Open Now Playing'
    elements.nowPlayingTarget.classList.toggle('now-playing--open', this.open)
    elements.nowPlayingTarget.title = label
    elements.nowExpandButton.setAttribute('aria-expanded', String(this.open))
    elements.nowExpandButton.setAttribute('aria-label', label)
    elements.nowExpandButton.title = label
  }

  updateContent(): void {
    const { elements } = this.deps
    const track = this.deps.getCurrentTrack()

    if (!track) {
      elements.nowPlayingTitle.textContent = 'Nothing playing'
      renderArtistLinks(elements.nowPlayingArtist, [], () => undefined)
      elements.nowPlayingAlbum.textContent = ''
      elements.nowPlayingAlbum.disabled = true
      elements.favoriteNowPlayingHost.replaceChildren()
      setCoverImage(elements.nowPlayingCoverImage, null, '')
      return
    }

    const album = this.deps.getAlbumForTrack(track)
    elements.nowPlayingTitle.textContent = track.title
    renderArtistLinks(elements.nowPlayingArtist, artistNamesForTrack(track), (artistName) => {
      this.closeNowPlaying()
      this.deps.onOpenArtist(artistName)
    })
    elements.nowPlayingAlbum.textContent = track.album
    elements.nowPlayingAlbum.disabled = false
    this.renderFavorite(track)
    setCoverImage(
      elements.nowPlayingCoverImage,
      album ? album.coverUrl : null,
      album ? `${album.title} cover` : ''
    )
  }

  private renderFavorite(track: Track): void {
    const host = this.deps.elements.favoriteNowPlayingHost
    const existing = host.querySelector<HTMLButtonElement>('[data-favorite-track-id]')
    if (existing?.dataset.favoriteTrackId === track.id) {
      updateFavoriteButton(existing, this.deps.isFavorite(track.id))
      return
    }

    host.replaceChildren(
      createFavoriteButton(track.id, this.deps.isFavorite(track.id), (trackId) =>
        this.deps.onToggleFavorite(trackId)
      )
    )
  }

  openNowPlaying(): void {
    if (this.open || !this.deps.getCurrentTrack()) return

    this.open = true
    this.syncToggleState()
    this.deps.renderNowPlaying()
    this.deps.showSection(this.deps.elements.nowPlayingSection)
    this.applyLyricsState(this.deps.lyricsState())
  }

  closeNowPlaying(): void {
    if (!this.open) return

    this.open = false
    this.syncToggleState()
    this.menu.close()
    this.deps.lyricView.stop()

    if (this.dirty) {
      this.dirty = false
      this.deps.refreshScreen()
      return
    }

    this.deps.showSection(this.deps.currentSection())
  }

  /** Close Now Playing for an action that will render another view itself. */
  leaveForNavigation(): void {
    if (!this.open) return

    this.open = false
    this.dirty = false
    this.menu.close()
    this.deps.lyricView.stop()
    this.syncToggleState()
  }

  handleLyricsState(state: LyricsState): void {
    this.applyLyricsState(state)
  }

  /** Subscribes to lyric state; returns the unsubscribe function. */
  start(): () => void {
    return this.deps.subscribeLyrics((state) => this.handleLyricsState(state))
  }

  destroy(): void {
    this.menu.close()
    this.menu.destroy()
    this.translationToggle.destroy()
  }

  private applyLyricsState(state: LyricsState): void {
    const model = buildSourceMenuModel(state)
    this.translationToggleModel = model.translationToggle
    this.menu.update(model)
    this.translationToggle.update(model.translationToggle)

    if (this.open) this.renderLyricsState(state, model)
  }

  private renderLyricsState(state: LyricsState, model: SourceMenuModel): void {
    if (state.status === 'ready' && state.doc) {
      const selected = state.translation.key
        ? state.translation.options.find((option) => option.option.id === state.translation.key)
        : undefined

      this.deps.lyricView.setDocument(
        state.doc,
        state.translation.key,
        selected?.option.variant ?? null
      )
      this.deps.lyricView.start()
      return
    }

    this.deps.lyricView.stop()
    this.deps.lyricView.showMessage(
      state.status === 'loading' ? model.loadingMessage : model.emptyState.text
    )
  }
}
