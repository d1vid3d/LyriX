import { describe, expect, it } from 'vitest'
import { shouldRefreshOnStartup } from '../src/main/startupPolicy'
import type { CachedTrack, LibraryCache } from '../src/shared/types'

const FOLDER = 'C:/Music'

function cache(folder: string | null, tracks: LibraryCache['tracks'] = {}): LibraryCache {
  return { version: 1, folder, tracks }
}

function oneTrack(): LibraryCache['tracks'] {
  return { 'C:/Music/Song.flac': {} as CachedTrack }
}

describe('startup refresh policy', () => {
  it('always refreshes when the setting is on', () => {
    expect(shouldRefreshOnStartup(true, cache(FOLDER, oneTrack()), FOLDER)).toBe(true)
    expect(shouldRefreshOnStartup(true, cache(null), FOLDER)).toBe(true)
  })

  it('skips the refresh only when the cache matches and has entries', () => {
    expect(shouldRefreshOnStartup(false, cache(FOLDER, oneTrack()), FOLDER)).toBe(false)
  })

  it('refreshes when the cache is missing, empty, or for another folder', () => {
    expect(shouldRefreshOnStartup(false, cache(null), FOLDER)).toBe(true)
    expect(shouldRefreshOnStartup(false, cache(FOLDER), FOLDER)).toBe(true)
    expect(shouldRefreshOnStartup(false, cache('D:/Other', oneTrack()), FOLDER)).toBe(true)
  })

  it('never starts a refresh without a folder', () => {
    expect(shouldRefreshOnStartup(false, cache(FOLDER, oneTrack()), null)).toBe(false)
    expect(shouldRefreshOnStartup(true, cache(FOLDER, oneTrack()), null)).toBe(false)
  })
})
