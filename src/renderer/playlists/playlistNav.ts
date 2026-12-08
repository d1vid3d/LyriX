import type { PlaylistSummary } from '../../shared/playlists'
import type { NavSectionDefinition } from '../navigation/navRegistry'

export const PLAYLISTS_NAV_SECTION_ID = 'playlists'

/** `resolveThumbnail` supplies the first-track album cover when no custom artwork exists. */
export function buildPlaylistsNavSection(
  summaries: readonly PlaylistSummary[],
  resolveThumbnail: (summary: PlaylistSummary) => string | null = () => null
): NavSectionDefinition {
  return {
    id: PLAYLISTS_NAV_SECTION_ID,
    label: 'Playlists',
    emptyText: summaries.length === 0 ? 'No playlists yet' : undefined,
    reorderable: true,
    actions: [
      { id: 'new-playlist', label: 'New playlist', title: 'New playlist', icon: 'plus' },
      {
        id: 'import-playlist',
        label: 'Import playlist…',
        title: 'Import playlist…',
        icon: 'upload'
      }
    ],
    items: summaries.map((summary) => ({
      id: `playlist-${summary.id}`,
      label: summary.name,
      icon: 'playlist',
      thumbnailUrl: summary.coverUrl ?? resolveThumbnail(summary),
      viewId: null,
      section: PLAYLISTS_NAV_SECTION_ID,
      badgeCount: summary.trackCount + summary.missingCount,
      detail: { kind: 'playlist', id: summary.id }
    }))
  }
}
