import { comparePlaylistNames, normalizePlaylistName } from '../../shared/playlists'
import type { PlaylistSummary } from '../../shared/playlists'

export type PlaylistPickerRow =
  | { kind: 'new'; id: 'new-playlist'; label: string; meta: string }
  | { kind: 'playlist'; id: string; label: string; meta: string }

export function buildPlaylistPickerModel(
  summaries: readonly PlaylistSummary[],
  filter: string
): PlaylistPickerRow[] {
  const rows: PlaylistPickerRow[] = [
    { kind: 'new', id: 'new-playlist', label: 'New playlist…', meta: '' }
  ]

  const normalized = normalizePlaylistName(filter)?.toLowerCase() ?? filter.trim().toLowerCase()
  const filtered = [...summaries]
    .filter((summary) => normalized === '' || summary.name.toLowerCase().includes(normalized))
    .sort((a, b) => comparePlaylistNames(a.name, b.name))

  for (const summary of filtered) {
    const count = `${summary.trackCount} ${summary.trackCount === 1 ? 'track' : 'tracks'}`
    rows.push({
      kind: 'playlist',
      id: summary.id,
      label: summary.name,
      meta: summary.missingCount > 0 ? `${count} · ${summary.missingCount} missing` : count
    })
  }

  return rows
}
