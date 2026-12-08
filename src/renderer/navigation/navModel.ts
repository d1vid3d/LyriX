import { formatChord } from '../shortcuts/shortcutRegistry'
import type { LibraryView } from '../library/query'
import { getDetailKind } from './detailKinds'
import {
  buildNavShortcuts,
  getAllNavItems,
  NAV_FOOTER_ITEMS,
  NAV_SECTIONS,
  navShortcutId
} from './navRegistry'
import type { NavBadgeSource, NavItemDefinition, NavSectionDefinition } from './navRegistry'
import type { NavIconKey } from './navIcons'
import type { DetailRef } from './navigationHistory'

export type NavBadgeCounts = Partial<Record<NavBadgeSource, number | null | undefined>>

export interface NavRouteState {
  view: LibraryView
  detail: DetailRef | null
}

export interface NavItemModel {
  id: string
  label: string
  viewId: LibraryView | null
  detail: DetailRef | null
  icon: NavIconKey
  thumbnailUrl: string | null
  active: boolean
  ariaCurrent: 'page' | null
  badge: number | null
  shortcutLabel: string | null
}

export interface NavSectionActionModel {
  id: string
  label: string
  title: string
  icon?: NavIconKey
}

export interface NavSectionModel {
  id: string
  label: string
  items: NavItemModel[]
  actions: readonly NavSectionActionModel[]
  emptyText: string | null
  reorderable: boolean
}

export interface NavModel {
  sections: NavSectionModel[]
  footerItems: NavItemModel[]
  collapsed: boolean
}

export interface BuildNavModelOptions {
  route: NavRouteState
  badges: NavBadgeCounts
  collapsed: boolean
  isMac?: boolean
  sections?: readonly NavSectionDefinition[]
  footerItems?: readonly NavItemDefinition[]
}

function badgeValue(source: NavBadgeSource | undefined, counts: NavBadgeCounts): number | null {
  if (!source) return null
  const value = counts[source]
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : null
}

function shortcutLabels(
  items: readonly NavItemDefinition[],
  isMac: boolean
): ReadonlyMap<string, string> {
  return new Map(
    buildNavShortcuts(items).map((definition) => [
      definition.id,
      definition.keys.map((chord) => formatChord(chord, isMac)).join(' / ')
    ])
  )
}

/**
 * Builds the sidebar model from the registry, the current route, and badge counts. A detail keeps
 * its parent view active (album detail -> Albums, artist detail -> Artists).
 */
export function buildNavModel(options: BuildNavModelOptions): NavModel {
  const sections = options.sections ?? NAV_SECTIONS
  const footerItems = options.footerItems ?? NAV_FOOTER_ITEMS
  const allItems = getAllNavItems(sections, footerItems)
  const labels = shortcutLabels(allItems, options.isMac ?? false)
  const detailParent = options.route.detail
    ? (getDetailKind(options.route.detail.kind)?.parentView ?? null)
    : null
  const activeView = detailParent ?? (options.route.detail ? null : options.route.view)
  const currentDetail = options.route.detail

  const buildItem = (item: NavItemDefinition): NavItemModel => {
    const active = item.detail
      ? sameDetail(item.detail, currentDetail)
      : item.viewId !== null && item.viewId === activeView
    return {
      id: item.id,
      label: item.label,
      viewId: item.viewId,
      detail: item.detail ?? null,
      icon: item.icon,
      thumbnailUrl: item.thumbnailUrl ?? null,
      active,
      ariaCurrent: active ? 'page' : null,
      badge:
        item.badgeCount !== undefined
          ? item.badgeCount > 0
            ? Math.floor(item.badgeCount)
            : null
          : badgeValue(item.badge, options.badges),
      shortcutLabel: labels.get(navShortcutId(item.id)) ?? null
    }
  }

  return {
    sections: sections.map((section) => ({
      id: section.id,
      label: section.label,
      items: section.items.map(buildItem),
      actions: section.actions ?? [],
      emptyText: section.emptyText ?? null,
      reorderable: section.reorderable === true
    })),
    footerItems: footerItems.map(buildItem),
    collapsed: options.collapsed
  }
}

function sameDetail(a: DetailRef | null, b: DetailRef | null): boolean {
  if (!a || !b) return false
  return a.kind === b.kind && a.id === b.id
}
