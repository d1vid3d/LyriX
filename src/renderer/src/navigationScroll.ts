import { getDetailKind } from '../navigation/detailKinds'
import type { LibraryView } from '../library/query'
import type { DetailRef } from '../navigation/navigationHistory'
import { clampScrollTop } from '../navigation/scrollRestore'
import type { AppElements } from './dom'

export interface NavigationRoute {
  view: LibraryView
  detail: DetailRef | null
}

export interface NavigationScroll {
  capture(route: NavigationRoute): number
  restore(route: NavigationRoute, scrollTop: number): void
  scrollToTop(route: NavigationRoute): void
}

/**
 * Scroll container mapping. List views use their own scroller; detail kinds use the section named
 * by their detail registry entry (`album` -> #detail-view, `artist` -> #artist-detail-view).
 */
export function createNavigationScroll(elements: AppElements): NavigationScroll {
  const viewContainers: Record<LibraryView, HTMLElement> = {
    albums: elements.albumGrid,
    artists: elements.artistList,
    tracks: elements.trackScroll,
    favorites: elements.favoritesScroll,
    recent: elements.recentScroll
  }
  const virtualScrollers = new Set<HTMLElement>([
    elements.trackScroll,
    elements.favoritesScroll,
    elements.recentScroll
  ])

  const containerFor = (route: NavigationRoute): HTMLElement => {
    if (route.detail) {
      const kind = getDetailKind(route.detail.kind)
      if (kind) return elements[kind.detailSection]
    }
    return viewContainers[route.view]
  }

  const isReady = (container: HTMLElement, target: number): boolean => {
    if (target <= 0) return true
    if (virtualScrollers.has(container)) {
      const spacer = container.querySelector<HTMLElement>('.virtual-list-spacer')
      return (
        spacer !== null && spacer.style.height !== '' && Number.parseFloat(spacer.style.height) > 0
      )
    }
    if (container === elements.albumGrid || container === elements.artistAlbumGrid) {
      return container.querySelector('.album-card') !== null
    }
    if (container === elements.artistList) {
      return container.querySelector('.artist-row') !== null
    }
    return container.scrollHeight > 0
  }

  const apply = (container: HTMLElement, target: number): void => {
    container.scrollTop = clampScrollTop(target, container.scrollHeight, container.clientHeight)
  }

  return {
    capture(route) {
      return containerFor(route).scrollTop
    },
    restore(route, scrollTop) {
      const container = containerFor(route)
      let attempts = 0
      const tryApply = (): void => {
        if (!isReady(container, scrollTop) && attempts < 6) {
          attempts += 1
          requestAnimationFrame(tryApply)
          return
        }
        apply(container, scrollTop)
      }
      requestAnimationFrame(tryApply)
    },
    scrollToTop(route) {
      containerFor(route).scrollTop = 0
    }
  }
}
