import { describe, expect, it } from 'vitest'
import {
  detailKindExists,
  getDetailKind,
  parentViewForDetail
} from '../src/renderer/navigation/detailKinds'

describe('playlist detail kind', () => {
  it('registers an open playlist kind with its own detail section', () => {
    expect(getDetailKind('playlist')).toMatchObject({
      kind: 'playlist',
      label: 'Playlist',
      detailSection: 'playlistDetailView',
      parentView: null
    })
  })

  it('validates playlist ids against the current playlist set', () => {
    const context = {
      albums: [],
      artists: [],
      playlistIds: new Set(['p1'])
    }
    expect(detailKindExists('playlist', 'p1', context)).toBe(true)
    expect(detailKindExists('playlist', 'p2', context)).toBe(false)
    expect(parentViewForDetail({ kind: 'playlist', id: 'p1' })).toBeNull()
  })
})
