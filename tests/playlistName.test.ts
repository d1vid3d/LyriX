import { describe, expect, it } from 'vitest'
import {
  isValidPlaylistId,
  isValidPlaylistItemId,
  nextUntitledPlaylistName,
  normalizePlaylistName
} from '../src/shared/playlists'

describe('playlist name rules', () => {
  it('trims, bounds, and rejects control characters', () => {
    expect(normalizePlaylistName('  Mix  ')).toBe('Mix')
    expect(normalizePlaylistName('')).toBeNull()
    expect(normalizePlaylistName('a'.repeat(101))).toBeNull()
    expect(normalizePlaylistName('bad\nname')).toBeNull()
    expect(normalizePlaylistName(42)).toBeNull()
  })

  it('generates the first free Untitled playlist name', () => {
    expect(nextUntitledPlaylistName([])).toBe('Untitled playlist')
    expect(nextUntitledPlaylistName(['Untitled playlist'])).toBe('Untitled playlist 2')
    expect(nextUntitledPlaylistName(['untitled playlist', 'Untitled playlist 2'])).toBe(
      'Untitled playlist 3'
    )
  })

  it('accepts only lowercase 32-hex playlist and 16-hex item ids', () => {
    expect(isValidPlaylistId('a'.repeat(32))).toBe(true)
    expect(isValidPlaylistId('A'.repeat(32))).toBe(false)
    expect(isValidPlaylistId('../' + 'a'.repeat(29))).toBe(false)
    expect(isValidPlaylistItemId('b'.repeat(16))).toBe(true)
    expect(isValidPlaylistItemId('b'.repeat(15))).toBe(false)
  })
})
