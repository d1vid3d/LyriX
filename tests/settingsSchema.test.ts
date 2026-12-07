import { describe, expect, it } from 'vitest'
import { parseSettingsPatch, SETTINGS_FIELDS } from '../src/shared/settingsSchema'

describe('settings schema', () => {
  it('exposes the first page fields with their defaults and apply modes', () => {
    expect(SETTINGS_FIELDS.lyricPreference).toMatchObject({
      defaultValue: 'sidecar',
      apply: 'immediate'
    })
    expect(SETTINGS_FIELDS.rescanOnStartup).toMatchObject({
      defaultValue: true,
      apply: 'next-launch'
    })
  })

  it('strictly parses each field', () => {
    expect(SETTINGS_FIELDS.lyricPreference.parse('embedded')).toBe('embedded')
    expect(SETTINGS_FIELDS.lyricPreference.parse('sidecar')).toBe('sidecar')
    expect(SETTINGS_FIELDS.lyricPreference.parse('auto')).toBeNull()
    expect(SETTINGS_FIELDS.lyricPreference.parse(null)).toBeNull()

    expect(SETTINGS_FIELDS.rescanOnStartup.parse(false)).toBe(false)
    expect(SETTINGS_FIELDS.rescanOnStartup.parse(true)).toBe(true)
    expect(SETTINGS_FIELDS.rescanOnStartup.parse('false')).toBeNull()
    expect(SETTINGS_FIELDS.rescanOnStartup.parse(0)).toBeNull()
  })

  it('accepts a known patch', () => {
    expect(parseSettingsPatch({ lyricPreference: 'embedded', rescanOnStartup: false })).toEqual({
      lyricPreference: 'embedded',
      rescanOnStartup: false
    })
  })

  it('allows an empty patch', () => {
    expect(parseSettingsPatch({})).toEqual({})
  })

  it('rejects unknown keys and invalid containers', () => {
    expect(parseSettingsPatch({ volume: 0.5 })).toBeNull()
    expect(parseSettingsPatch({ lyricPreference: 'embedded', volume: 0.5 })).toBeNull()
    expect(parseSettingsPatch(null)).toBeNull()
    expect(parseSettingsPatch([])).toBeNull()
    expect(parseSettingsPatch('sidecar')).toBeNull()
  })

  it('rejects an invalid value instead of falling back', () => {
    expect(parseSettingsPatch({ lyricPreference: 'auto' })).toBeNull()
    expect(parseSettingsPatch({ rescanOnStartup: 'false' })).toBeNull()
  })
})
