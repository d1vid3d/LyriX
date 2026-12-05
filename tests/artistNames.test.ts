import { describe, expect, it } from 'vitest'
import {
  DEFAULT_ARTIST_SPLIT_POLICY,
  parseArtistNames,
  primaryArtistName,
  withArtistSplitPolicy
} from '../src/shared/artistNames'

describe('parseArtistNames', () => {
  it('keeps a single artist intact', () => {
    expect(parseArtistNames('Alec Benjamin')).toEqual(['Alec Benjamin'])
    expect(parseArtistNames('  Alec   Benjamin  ')).toEqual(['Alec Benjamin'])
    expect(parseArtistNames('')).toEqual([])
    expect(parseArtistNames(null)).toEqual([])
  })

  it('splits comma and semicolon credits in order', () => {
    expect(parseArtistNames('Ed Sheeran, Justin Bieber')).toEqual(['Ed Sheeran', 'Justin Bieber'])
    expect(parseArtistNames('A;B, C')).toEqual(['A', 'B', 'C'])
    expect(parseArtistNames('A ,, B')).toEqual(['A', 'B'])
  })

  it('guards comma names that start with a kept prefix', () => {
    expect(parseArtistNames('Tyler, The Creator')).toEqual(['Tyler, The Creator'])
    expect(parseArtistNames('Tyler, The Creator, Kali Uchis')).toEqual([
      'Tyler, The Creator',
      'Kali Uchis'
    ])
  })

  it('guards suffix tokens', () => {
    expect(parseArtistNames('Hank Williams, Jr.')).toEqual(['Hank Williams, Jr.'])
    expect(parseArtistNames('Artist, II')).toEqual(['Artist, II'])
  })

  it('dedupes case-insensitively and keeps the first spelling', () => {
    expect(parseArtistNames('A, B, a')).toEqual(['A', 'B'])
  })

  it('is policy-driven', () => {
    const off = withArtistSplitPolicy({ enabled: false })
    expect(parseArtistNames('A, B', off)).toEqual(['A, B'])

    const slash = withArtistSplitPolicy({ separators: ['/'], keepPrefixes: [], keepSuffixes: [] })
    expect(parseArtistNames('AC/DC', slash)).toEqual(['AC', 'DC'])
    expect(parseArtistNames('A, B', slash)).toEqual(['A, B'])
    expect(DEFAULT_ARTIST_SPLIT_POLICY.separators).toEqual([',', ';'])
  })

  it('exposes the primary credit', () => {
    expect(primaryArtistName('Ed Sheeran, Justin Bieber')).toBe('Ed Sheeran')
    expect(primaryArtistName('')).toBe('')
  })
})
