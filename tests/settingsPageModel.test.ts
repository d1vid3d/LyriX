import { describe, expect, it } from 'vitest'
import { SETTINGS_SECTIONS } from '../src/renderer/settings/settingsPageModel'

describe('settings page model', () => {
  it('groups the first settings into Library and Lyrics sections', () => {
    expect(SETTINGS_SECTIONS.map((section) => section.title)).toEqual(['Library', 'Lyrics'])
    expect(SETTINGS_SECTIONS.flatMap((section) => section.rows.map((row) => row.field))).toEqual([
      'rescanOnStartup',
      'lyricPreference'
    ])
  })

  it('uses a toggle for startup refresh and radio options for the lyric source', () => {
    const [library, lyrics] = SETTINGS_SECTIONS

    expect(library.rows[0].control).toEqual({ type: 'toggle' })
    expect(library.rows[0].description).toContain('Applies next launch.')
    expect(lyrics.rows[0].control).toEqual({
      type: 'radio',
      options: [
        { value: 'sidecar', label: 'Sidecar' },
        { value: 'embedded', label: 'Embedded' }
      ]
    })
    expect(lyrics.rows[0].description).toContain('Auto mode')
  })
})
