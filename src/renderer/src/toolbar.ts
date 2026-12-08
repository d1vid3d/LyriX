import type { Settings, UiState } from '../../shared/types'
import {
  getDefaultSort,
  getSearchLabel,
  getSearchPlaceholder,
  getSortOptions,
  getViewHeading,
  getViewIds,
  isLibraryView,
  isSortKey
} from '../library/query'
import type { LibraryView } from '../library/query'
import type { DetailRef } from '../navigation/navigationHistory'
import { SortMenu } from '../ui/sortMenu'
import type { AppElements } from './dom'

export interface ToolbarDeps {
  elements: AppElements
  getActiveView(): LibraryView
  getActiveDetail?(): DetailRef | null
  setActiveView(view: LibraryView): void
  isNowPlayingOpen(): boolean
  leaveNowPlaying(): void
  showCurrentSection(): void
  renderLibraryView(view: LibraryView): void
  refreshDetail?(): void
  saveUiState(): void
  /** Called before a toolbar floating menu opens so other menus can close. */
  onMenuOpen?(): void
}

/** App-bar search plus the Library header's sort menu. */
export class ToolbarController {
  private readonly deps: ToolbarDeps
  private readonly sortByView: Record<LibraryView, string> = {
    albums: getDefaultSort('albums'),
    artists: getDefaultSort('artists'),
    tracks: getDefaultSort('tracks'),
    favorites: getDefaultSort('favorites'),
    recent: getDefaultSort('recent')
  }
  private readonly sortMenu: SortMenu
  private appliedSearch = ''
  private searchTimer: ReturnType<typeof setTimeout> | null = null
  private menuView: LibraryView | null = null

  constructor(deps: ToolbarDeps) {
    this.deps = deps
    this.sortMenu = new SortMenu({
      onOpen: () => deps.onMenuOpen?.(),
      onClose: () => {
        this.menuView = null
        this.syncSortButton()
      }
    })

    deps.elements.sortButton.addEventListener('click', this.handleSortClick)

    deps.elements.searchInput.addEventListener('input', () => {
      if (this.searchTimer !== null) clearTimeout(this.searchTimer)
      this.searchTimer = setTimeout(() => {
        this.searchTimer = null
        this.applySearch(deps.elements.searchInput.value)
      }, 150)
    })
  }

  getAppliedSearch(): string {
    return this.appliedSearch
  }

  getSort(view: LibraryView): string {
    return this.sortByView[view]
  }

  setAppliedSearch(value: string): void {
    this.appliedSearch = value
  }

  clearPendingSearch(): void {
    if (this.searchTimer !== null) {
      clearTimeout(this.searchTimer)
      this.searchTimer = null
    }
  }

  currentUiState(): UiState {
    return {
      lastView: this.deps.getActiveView(),
      sortByView: { ...this.sortByView }
    }
  }

  applyUiSettings(settings: Settings): void {
    this.deps.setActiveView(isLibraryView(settings.lastView) ? settings.lastView : 'albums')

    for (const view of getViewIds()) {
      const savedSort = settings.sortByView[view]
      this.sortByView[view] = isSortKey(view, savedSort) ? savedSort : getDefaultSort(view)
    }

    this.syncViewControls()
  }

  syncViewControls(): void {
    const { elements } = this.deps
    const activeView = this.deps.getActiveView()

    if (this.sortMenu.isOpen() && this.menuView !== activeView) {
      this.sortMenu.close(false)
    }

    const detail = this.deps.getActiveDetail?.() ?? null
    const playlistDetail = detail?.kind === 'playlist'
    elements.searchInput.placeholder = playlistDetail
      ? 'Search this playlist...'
      : getSearchPlaceholder(activeView)
    elements.searchInput.setAttribute(
      'aria-label',
      playlistDetail ? 'Search this playlist' : getSearchLabel(activeView)
    )
    this.syncSortButton()
  }

  applySearch(search: string): void {
    const wasNowPlaying = this.deps.isNowPlayingOpen()
    if (wasNowPlaying) this.deps.leaveNowPlaying()

    this.appliedSearch = search
    this.deps.renderLibraryView(this.deps.getActiveView())
    this.deps.refreshDetail?.()

    if (wasNowPlaying) this.deps.showCurrentSection()
  }

  /** Shortcut handler entry point; behavior matches the old Ctrl+F / `/` handler. */
  focusSearch(): void {
    const input = this.deps.elements.searchInput
    input.focus()
    input.select()
  }

  clearSearch(): void {
    this.clearPendingSearch()
    this.deps.elements.searchInput.value = ''
    this.deps.elements.searchInput.blur()
    this.applySearch('')
  }

  isSortMenuOpen(): boolean {
    return this.sortMenu.isOpen()
  }

  closeSortMenu(restoreFocus = false): void {
    this.sortMenu.close(restoreFocus)
  }

  dispose(): void {
    this.clearPendingSearch()
    this.deps.elements.sortButton.removeEventListener('click', this.handleSortClick)
    this.sortMenu.destroy()
  }

  private readonly handleSortClick = (): void => {
    if (this.sortMenu.isOpen()) {
      this.sortMenu.close(true)
      return
    }

    const view = this.deps.getActiveView()
    this.menuView = view
    this.sortMenu.open(this.deps.elements.sortButton, view, this.sortByView[view], (sortKey) =>
      this.setSort(sortKey)
    )
    this.syncSortButton()
  }

  private setSort(sort: string): void {
    const view = this.deps.getActiveView()
    if (!isSortKey(view, sort)) return

    this.sortByView[view] = sort
    this.deps.renderLibraryView(view)
    this.deps.saveUiState()
    this.syncViewControls()
  }

  private syncSortButton(): void {
    const view = this.deps.getActiveView()
    const sort = this.sortByView[view]
    const option = getSortOptions(view).find((candidate) => candidate.key === sort)
    const label = option?.label ?? sort
    const button = this.deps.elements.sortButton

    button.dataset.sortKey = sort
    button.setAttribute('aria-label', `Sort ${getViewHeading(view).title} by ${label}`)
    button.title = `Sort by ${label}`
    button.setAttribute('aria-expanded', String(this.sortMenu.isOpen() && this.menuView === view))
  }
}
