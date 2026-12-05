import type { LyrixDataStatus } from '../../shared/types'
import type { DisclaimerReason } from '../favorites/dataDisclaimerModel'

export type PlaylistStatusTone = 'ok' | 'muted' | 'warning' | 'error'

export interface PlaylistStatusModel {
  text: string
  tone: PlaylistStatusTone
  showWhy: boolean
  whyReason: DisclaimerReason | null
}

/** Status line for a playlist header. A newer playlist file is read-only even in a writable library. */
export function buildPlaylistStatusModel(
  status: LyrixDataStatus,
  readOnly: boolean
): PlaylistStatusModel {
  if (readOnly) {
    return {
      text: 'Created by a newer version of LyriX. This playlist is read-only.',
      tone: 'warning',
      showWhy: true,
      whyReason: 'newer-version'
    }
  }

  switch (status.state) {
    case 'ready':
      return {
        text: "Saved in this library's LyrixData folder",
        tone: 'ok',
        showWhy: false,
        whyReason: null
      }
    case 'not-created':
      return {
        text: 'Not created yet. It will be created when you save your first playlist.',
        tone: 'muted',
        showWhy: false,
        whyReason: null
      }
    case 'read-only':
      return {
        text: "This library is read-only. Playlists can't be changed.",
        tone: 'warning',
        showWhy: true,
        whyReason: 'read-only'
      }
    case 'unavailable':
      return {
        text: "This library's location isn't available right now.",
        tone: 'error',
        showWhy: true,
        whyReason: 'unavailable'
      }
    case 'newer-version':
      return {
        text: "This library's LyriX data was created by a newer version of LyriX.",
        tone: 'warning',
        showWhy: true,
        whyReason: 'newer-version'
      }
    case 'unbound':
    default:
      return {
        text: 'Open a folder to use playlists.',
        tone: 'muted',
        showWhy: false,
        whyReason: null
      }
  }
}

export function playlistEmptyMessage(search: string): string {
  if (search.trim() !== '') return 'No results.'
  return 'This playlist is empty. Use Add to playlist to add tracks.'
}

export function playlistSummaryText(trackCount: number, duration: string): string {
  return `${trackCount === 1 ? '1 track' : `${trackCount} tracks`} · ${duration}`
}
