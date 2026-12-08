import { describe, expect, it } from 'vitest'
import { buildNavModel } from '../src/renderer/navigation/navModel'
import type { NavBadgeCounts, NavItemModel } from '../src/renderer/navigation/navModel'
import type { LibraryView } from '../src/renderer/library/query'
import { NAV_SECTIONS } from '../src/renderer/navigation/navRegistry'
import { buildPlaylistsNavSection } from '../src/renderer/playlists/playlistNav'
import type { PlaylistSummary } from '../src/shared/playlists'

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
    expect(model.sections[0].items[4].shortcutLabel).toBe('Ctrl+5')
  })

  it('keeps every library view in one Library section', () => {
    const model = buildNavModel({
      route: { view: 'albums' },
      badges,
      collapsed: false
    })

    expect(model.sections.map((section) => section.id)).toEqual(['library'])
    expect(model.sections[0].items.map((item) => item.id)).toEqual([
      'albums',
      'artists',
      'tracks',
      'favorites',
      'recent'
    ])
  })

  it('activates a dynamic playlist item from a playlist detail', () => {
    const playlist: PlaylistSummary = {
      id: 'p1',
      name: 'Road trip',
      trackCount: 12,
      missingCount: 2,
      durationSec: 100,
      updatedAt: 1,
      readOnly: false,
      coverTrackId: null,
      coverUrl: null
    }
    const model = buildNavModel({
      route: { view: 'albums', detail: { kind: 'playlist', id: 'p1' } },
      badges: {},
      collapsed: false,
      sections: [...NAV_SECTIONS, buildPlaylistsNavSection([playlist])]
    })
    const playlists = model.sections.find((section) => section.id === 'playlists')
    const item = playlists?.items[0]

    expect(playlists?.actions.map((action) => action.id)).toEqual([
      'new-playlist',
      'import-playlist'
    ])
    expect(playlists?.actions.map((action) => action.icon)).toEqual(['plus', 'upload'])
    expect(playlists?.reorderable).toBe(true)
    expect(item).toMatchObject({
      label: 'Road trip',
      viewId: null,
      detail: { kind: 'playlist', id: 'p1' },
      badge: 14,
      active: true,
      ariaCurrent: 'page'
    })
  })

  it('shows the empty playlist hint only when there are no playlists', () => {
    const empty = buildNavModel({
      route: { view: 'albums' },
      badges: {},
      collapsed: false,
      sections: [...NAV_SECTIONS, buildPlaylistsNavSection([])]
    })
    const section = empty.sections.find((value) => value.id === 'playlists')
    expect(section?.items).toEqual([])
    expect(section?.emptyText).toBe('No playlists yet')
  })

  it('prefers a custom cover thumbnail and falls back to the resolver', () => {
    const playlist: PlaylistSummary = {
      id: 'p1',
      name: 'Road trip',
      trackCount: 2,
      missingCount: 0,
      durationSec: 20,
      updatedAt: 1,
      readOnly: false,
      coverTrackId: 't1',
      coverUrl: null
    }
    const custom = { ...playlist, coverUrl: 'media://playlist-cover/p1?v=a1b2c3d4' }
    const resolved = buildPlaylistsNavSection(
      [custom],
      () => 'media://cover/album?size=small'
    ).items
    expect(resolved[0].thumbnailUrl).toBe('media://playlist-cover/p1?v=a1b2c3d4')

    const fallback = buildPlaylistsNavSection([playlist], () => 'media://cover/a?size=small').items
    expect(fallback[0].thumbnailUrl).toBe('media://cover/a?size=small')
    expect(buildPlaylistsNavSection([playlist]).items[0].thumbnailUrl).toBeNull()
  })
})
