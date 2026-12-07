import { describe, expect, it } from 'vitest'
import { normalizeCopyrightText } from '../src/renderer/metadata/copyrightText'

describe('normalizeCopyrightText', () => {
  it('maps leading (P) and (C) tokens case-insensitively', () => {
    expect(normalizeCopyrightText('(P) 2022 Arista Records')).toBe('℗ 2022 Arista Records')
    expect(normalizeCopyrightText('(p) 2022 Arista Records')).toBe('℗ 2022 Arista Records')
    expect(normalizeCopyrightText('(C) 2024 Dirty Hit')).toBe('© 2024 Dirty Hit')
    expect(normalizeCopyrightText('(c) 2024 Dirty Hit')).toBe('© 2024 Dirty Hit')
  })

  it('leaves already-correct symbols untouched', () => {
    expect(normalizeCopyrightText('℗ 2022 Arista Records')).toBe('℗ 2022 Arista Records')
    expect(normalizeCopyrightText('© 2024 Dirty Hit')).toBe('© 2024 Dirty Hit')
  })

  it('only normalizes the leading token', () => {
    expect(normalizeCopyrightText('Copyright (P) 2022 Arista Records')).toBe(
      'Copyright (P) 2022 Arista Records'
    )
    expect(normalizeCopyrightText('(R) 2024 Example')).toBe('(R) 2024 Example')
  })

  it('trims text and returns null for blank input', () => {
    expect(normalizeCopyrightText('  (P) 2022 Example  ')).toBe('℗ 2022 Example')
    expect(normalizeCopyrightText('   ')).toBeNull()
    expect(normalizeCopyrightText(null)).toBeNull()
  })
})
