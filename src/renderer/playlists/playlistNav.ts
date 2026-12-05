import type { PlaylistSummary } from '../../shared/playlists'
import type { NavSectionDefinition } from '../navigation/navRegistry'

export const PLAYLISTS_NAV_SECTION_ID = 'playlists'

export function buildPlaylistsNavSection(
  summaries: readonly PlaylistSummary[]
): NavSectionDefinition {
  return {
    id: PLAYLISTS_NAV_SECTION_ID,
    label: 'Playlists',
    emptyText: summaries.length === 0 ? 'No playlists yet' : undefined,
    actions: [
      { id: 'new-playlist', label: '+ New', title: 'New playlist' },
      { id: 'import-playlist', label: 'Import', title: 'Import playlist…' }
    ],
    items: summaries.map((summary) => ({
      id: `playlist-${summary.id}`,
      label: summary.name,
      icon: 'playlist',
      viewId: null,
      section: PLAYLISTS_NAV_SECTION_ID,
      badgeCount: summary.trackCount + summary.missingCount,
      detail: { kind: 'playlist', id: summary.id }
    }))
  }
}
