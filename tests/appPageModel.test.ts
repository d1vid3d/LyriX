import { describe, expect, it } from 'vitest'
import { buildAppPageModel, isAppPageKind } from '../src/renderer/navigation/appPageModel'

describe('application page model', () => {
  it('builds the Settings identity', () => {
    expect(buildAppPageModel('settings')).toMatchObject({
      kind: 'settings',
      eyebrow: 'LyriX',
      title: 'Settings'
    })
  })

  it('builds the About identity without a redundant eyebrow', () => {
    expect(buildAppPageModel('about')).toMatchObject({
      kind: 'about',
      eyebrow: null,
      title: 'About LyriX',
      description: 'A minimal, local-first desktop player for audio libraries.'
    })
  })

  it('guards the app page kind', () => {
    expect(isAppPageKind('settings')).toBe(true)
    expect(isAppPageKind('about')).toBe(true)
    expect(isAppPageKind('album')).toBe(false)
    expect(isAppPageKind('')).toBe(false)
  })
})
