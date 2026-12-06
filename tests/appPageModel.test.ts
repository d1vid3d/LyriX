import { describe, expect, it } from 'vitest'
import { buildAppPageModel, isAppPageKind } from '../src/renderer/navigation/appPageModel'

describe('application page model', () => {
  it('builds the Settings placeholder', () => {
    expect(buildAppPageModel('settings')).toMatchObject({
      kind: 'settings',
      eyebrow: 'LyriX',
      title: 'Settings'
    })
  })

  it('builds the About placeholder', () => {
    expect(buildAppPageModel('about')).toMatchObject({
      kind: 'about',
      eyebrow: 'LyriX',
      title: 'About LyriX'
    })
  })

  it('guards the app page kind', () => {
    expect(isAppPageKind('settings')).toBe(true)
    expect(isAppPageKind('about')).toBe(true)
    expect(isAppPageKind('album')).toBe(false)
    expect(isAppPageKind('')).toBe(false)
  })
})
