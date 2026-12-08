import type { KeyChord, ShortcutDefinition } from '../shortcuts/shortcutRegistry'
import type { LibraryView } from '../library/query'
import type { DetailRef } from './navigationHistory'
import type { NavIconKey } from './navIcons'

export type NavBadgeSource = 'albums' | 'artists' | 'tracks' | 'favorites'

export interface NavItemDefinition {
  id: string
  label: string
  icon: NavIconKey
  /** Null for detail-only items such as a playlist. */
  viewId: LibraryView | null
  section: string
  badge?: NavBadgeSource
  /** Arbitrary badge for dynamic items (playlist track count). Overrides `badge`. */
  badgeCount?: number
  /** Detail target used by dynamic sections; base library items leave this unset. */
  detail?: DetailRef
  /** Optional square thumbnail (playlists); the sidebar falls back to `icon` on error. */
  thumbnailUrl?: string | null
  /** Optional override; otherwise Ctrl/Cmd+1...N is generated from registry order. */
  shortcut?: KeyChord | null
}

export interface NavSectionActionDefinition {
  id: string
  label: string
  title: string
  icon?: NavIconKey
}

export interface NavSectionDefinition {
  id: string
  label: string
  items: readonly NavItemDefinition[]
  actions?: readonly NavSectionActionDefinition[]
  emptyText?: string
  /** Section items can be pointer-dragged to reorder; the owning controller persists it. */
  reorderable?: boolean
}

/**
 * The declarative sidebar registry. New sections and items are added here (or built dynamically and
 * passed to the model); the shell renders whatever it is given. No placeholder items.
 */
export const NAV_SECTIONS: readonly NavSectionDefinition[] = [
  {
    id: 'library',
    label: 'Library',
    items: [
      {
        id: 'albums',
        label: 'Albums',
        icon: 'albums',
        viewId: 'albums',
        section: 'library',
        badge: 'albums'
      },
      {
        id: 'artists',
        label: 'Artists',
        icon: 'artists',
        viewId: 'artists',
        section: 'library',
        badge: 'artists'
      },
      {
        id: 'tracks',
        label: 'Tracks',
        icon: 'tracks',
        viewId: 'tracks',
        section: 'library',
        badge: 'tracks'
      },
      {
        id: 'favorites',
        label: 'Favorites',
        icon: 'favorites',
        viewId: 'favorites',
        section: 'library',
        badge: 'favorites'
      },
      {
        id: 'recent',
        label: 'Recently played',
        icon: 'recent',
        viewId: 'recent',
        section: 'library'
      }
    ]
  }
]

/** Footer items render below the sections; empty until a footer destination exists. */
export const NAV_FOOTER_ITEMS: readonly NavItemDefinition[] = []

export function getAllNavItems(
  sections: readonly NavSectionDefinition[] = NAV_SECTIONS,
  footerItems: readonly NavItemDefinition[] = NAV_FOOTER_ITEMS
): NavItemDefinition[] {
  return [...sections.flatMap((section) => section.items), ...footerItems]
}

export function navShortcutId(itemId: string): string {
  return `nav.${itemId}`
}

const NAV_SHORTCUT_LIMIT = 9

/** Generates Ctrl/Cmd+1...N shortcuts from registry order (max nine items). */
export function buildNavShortcuts(
  items: readonly NavItemDefinition[] = getAllNavItems()
): ShortcutDefinition[] {
  return items
    .filter((item) => item.viewId !== null)
    .slice(0, NAV_SHORTCUT_LIMIT)
    .map((item, index) => ({
      id: navShortcutId(item.id),
      label: `Go to ${item.label}`,
      category: 'Navigation',
      keys: [item.shortcut ?? { key: String(index + 1), mod: true }]
    }))
}

/** Maps generated shortcut ids to their activation callbacks. */
export function buildNavShortcutCommands(
  items: readonly NavItemDefinition[],
  activate: (item: NavItemDefinition) => void
): Record<string, () => void> {
  return Object.fromEntries(
    items
      .filter((item) => item.viewId !== null)
      .slice(0, NAV_SHORTCUT_LIMIT)
      .map((item) => [navShortcutId(item.id), () => activate(item)])
  )
}
