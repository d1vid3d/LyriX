import { describe, expect, it } from 'vitest'
import { buildNavModel } from '../src/renderer/navigation/navModel'
import type { NavBadgeCounts, NavItemModel } from '../src/renderer/navigation/navModel'
import type { LibraryView } from '../src/renderer/library/query'

const badges: NavBadgeCounts = {
  albums: 4,
  artists: 3,
  tracks: 12,
  favorites: 2
}

function items(view: LibraryView, id?: string): NavItemModel[] {
  return buildNavModel({
    route: { view, detail: id ? { kind: view === 'artists' ? 'artist' : 'album', id } : null },
    badges,
    collapsed: false,
    isMac: false
  }).sections.flatMap((section) => section.items)
}

function activeId(view: LibraryView, id?: string): string | null {
  return items(view, id).find((item) => item.active)?.id ?? null
}

describe('buildNavModel', () => {
  it.each(['albums', 'artists', 'tracks', 'favorites', 'recent'] as const)(
    'maps the %s view to its sidebar item',
    (view) => {
      expect(activeId(view)).toBe(view)
    }
  )

  it('keeps Albums active for an album detail and Artists for an artist detail', () => {
    expect(activeId('albums', 'album-1')).toBe('albums')
    expect(activeId('artists', 'Artist')).toBe('artists')
  })

  it('sets aria-current only on the active item', () => {
    const model = buildNavModel({
      route: { view: 'tracks' },
      badges,
      collapsed: false
    })
    const all = model.sections.flatMap((section) => section.items)

    expect(all.filter((item) => item.ariaCurrent === 'page').map((item) => item.id)).toEqual([
      'tracks'
    ])
    expect(all.filter((item) => item.active)).toHaveLength(1)
  })

  it('passes badge counts through and omits zero or unknown counts', () => {
    const model = buildNavModel({
      route: { view: 'albums' },
      badges: { albums: 4, artists: 0, tracks: undefined, favorites: null },
      collapsed: false
    })
    const all = model.sections.flatMap((section) => section.items)

    expect(all.find((item) => item.id === 'albums')?.badge).toBe(4)
    expect(all.find((item) => item.id === 'artists')?.badge).toBeNull()
    expect(all.find((item) => item.id === 'tracks')?.badge).toBeNull()
    expect(all.find((item) => item.id === 'favorites')?.badge).toBeNull()
  })

  it('passes collapsed state through and generates shortcut labels', () => {
    const model = buildNavModel({
      route: { view: 'albums' },
      badges,
      collapsed: true,
      isMac: false
    })

    expect(model.collapsed).toBe(true)
    expect(model.sections[0].items[0].shortcutLabel).toBe('Ctrl+1')
    expect(model.sections[1].items[1].shortcutLabel).toBe('Ctrl+5')
  })
})
