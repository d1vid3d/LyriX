import type { LibraryView } from '../library/query'
import { getDetailKind } from '../navigation/detailKinds'
import { NavigationHistory } from '../navigation/navigationHistory'
import type { DetailRef } from '../navigation/navigationHistory'
import type { NavigationScroll } from './navigationScroll'
import { syncCollectionHeader } from './collectionHeader'
import type { AppElements } from './dom'

export interface NavigationDeps {
  elements: AppElements
  scroll: NavigationScroll
  refresh(): void
  leaveNowPlaying(): void
  closeNowPlaying(): void
  clearPendingSearch(): void
  getSearchValue(): string
  setAppliedSearch(value: string): void
  saveUiState(): void
  closeFloatingMenus?(): void
  onChange?(): void
}

const VIEW_SECTION_KEYS: Record<
  LibraryView,
  'gridView' | 'artistsView' | 'tracksView' | 'favoritesView' | 'recentView'
> = {
  albums: 'gridView',
  artists: 'artistsView',
  tracks: 'tracksView',
  favorites: 'favoritesView',
  recent: 'recentView'
}

/** Owns the library view and browser-like history navigation. */
export class NavigationController {
  private readonly deps: NavigationDeps
  private readonly history: NavigationHistory
  private visibleSection: HTMLElement | null = null

  constructor(deps: NavigationDeps) {
    this.deps = deps
    this.history = new NavigationHistory({ view: 'albums', detail: null, scrollTop: 0 })

    deps.elements.backButton.addEventListener('click', () => this.goBack())
    deps.elements.forwardButton.addEventListener('click', () => this.goForward())
    this.syncHeaderButtons()
  }

  getActiveView(): LibraryView {
    return this.history.current().view
  }

  /** Startup settings restore: the history begins with a single entry for the restored view. */
  setActiveView(view: LibraryView): void {
    this.history.reset({ view, detail: null, scrollTop: 0 })
    this.afterHistoryMutation()
  }

  getDetail(): DetailRef | null {
    return this.history.current().detail
  }

  showSection(section: HTMLElement): void {
    if (this.visibleSection !== section) this.deps.closeFloatingMenus?.()
    this.visibleSection = section

    for (const view of [
      this.deps.elements.gridView,
      this.deps.elements.artistsView,
      this.deps.elements.tracksView,
      this.deps.elements.favoritesView,
      this.deps.elements.recentView,
      this.deps.elements.detailView,
      this.deps.elements.artistDetailView,
      this.deps.elements.playlistDetailView,
      this.deps.elements.nowPlayingSection
    ]) {
      view.hidden = view !== section
    }

    syncCollectionHeader(this.deps.elements, section, this.getActiveView())
  }

  currentSection(): HTMLElement {
    const detail = this.getDetail()
    const kind = detail ? getDetailKind(detail.kind) : null
    if (kind) return this.deps.elements[kind.detailSection]
    return this.deps.elements[VIEW_SECTION_KEYS[this.getActiveView()]]
  }

  openAlbum(albumId: string): void {
    this.openDetail({ kind: 'album', id: albumId })
  }

  openArtist(artistName: string): void {
    this.openDetail({ kind: 'artist', id: artistName })
  }

  openPlaylist(playlistId: string): void {
    this.openDetail({ kind: 'playlist', id: playlistId })
  }

  openDetail(detail: DetailRef): void {
    this.deps.closeFloatingMenus?.()
    this.deps.leaveNowPlaying()
    this.storeCurrentScroll()
    this.history.push({ view: this.getActiveView(), detail, scrollTop: 0 })
    this.afterHistoryMutation()
    this.deps.refresh()
    this.restoreCurrentScroll()
  }

  goBack(): void {
    this.deps.leaveNowPlaying()
    if (!this.history.canGoBack()) {
      this.showSection(this.currentSection())
      return
    }

    this.storeCurrentScroll()
    this.history.back()
    this.afterHistoryMutation()
    this.deps.refresh()
    this.restoreCurrentScroll()
  }

  goForward(): void {
    this.deps.leaveNowPlaying()
    if (!this.history.canGoForward()) {
      this.showSection(this.currentSection())
      return
    }

    this.storeCurrentScroll()
    this.history.forward()
    this.afterHistoryMutation()
    this.deps.refresh()
    this.restoreCurrentScroll()
  }

  canGoBack(): boolean {
    return this.history.canGoBack()
  }

  canGoForward(): boolean {
    return this.history.canGoForward()
  }

  switchView(view: LibraryView): void {
    this.deps.closeFloatingMenus?.()
    const current = this.history.current()

    if (current.view === view && current.detail === null) {
      this.deps.closeNowPlaying()
      this.history.replaceCurrent({ scrollTop: 0 })
      this.deps.scroll.scrollToTop(current)
      this.afterHistoryMutation()
      return
    }

    this.deps.leaveNowPlaying()
    this.deps.clearPendingSearch()
    this.storeCurrentScroll()
    this.deps.setAppliedSearch(this.deps.getSearchValue())
    this.history.push({ view, detail: null, scrollTop: 0 })
    this.afterHistoryMutation()
    this.deps.refresh()
    this.restoreCurrentScroll()
    this.deps.saveUiState()
  }

  /** Invalid-detail fallback used by the screen when content vanished without a snapshot prune. */
  popRoute(): void {
    const current = this.history.current()
    if (!current.detail) return

    if (this.history.canGoBack()) {
      this.history.back()
    } else {
      this.history.replaceCurrent({ detail: null, scrollTop: 0 })
    }
    this.afterHistoryMutation()
  }

  resetStack(): void {
    const current = this.history.current()
    const next = { view: current.view, detail: null, scrollTop: 0 }
    this.history.reset(next)
    this.deps.scroll.scrollToTop(next)
    this.afterHistoryMutation()
  }

  pruneInvalidRoutes(isValid: (detail: DetailRef) => boolean): void {
    this.history.pruneDetails(isValid)
    this.afterHistoryMutation()
  }

  private storeCurrentScroll(): void {
    const current = this.history.current()
    this.history.replaceCurrent({ scrollTop: this.deps.scroll.capture(current) })
  }

  private restoreCurrentScroll(): void {
    const current = this.history.current()
    this.deps.scroll.restore({ view: current.view, detail: current.detail }, current.scrollTop)
  }

  private afterHistoryMutation(): void {
    this.syncHeaderButtons()
    this.deps.onChange?.()
  }

  private syncHeaderButtons(): void {
    this.deps.elements.backButton.disabled = !this.history.canGoBack()
    this.deps.elements.forwardButton.disabled = !this.history.canGoForward()
  }
}
