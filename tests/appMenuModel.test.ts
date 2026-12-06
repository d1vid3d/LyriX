import { describe, expect, it } from 'vitest'
import { buildAppMenuModel } from '../src/renderer/menus/appMenuModel'

describe('application menu model', () => {
  it('lists library actions, placeholders, and about in order', () => {
    const items = buildAppMenuModel({ canOpenFolder: true, canRescan: true, isMac: false })

    expect(items.map((item) => item.id)).toEqual([
      'open-folder',
      'rescan',
      'separator-library',
      'settings',
      'shortcuts',
      'updates',
      'separator-app',
      'about'
    ])
    expect(items.filter((item) => item.separator).map((item) => item.id)).toEqual([
      'separator-library',
      'separator-app'
    ])
  })

  it('uses platform shortcut hints', () => {
    const win = buildAppMenuModel({ canOpenFolder: true, canRescan: true, isMac: false })
    const mac = buildAppMenuModel({ canOpenFolder: true, canRescan: true, isMac: true })

    expect(win.find((item) => item.id === 'open-folder')?.hint).toBe('Ctrl+O')
    expect(win.find((item) => item.id === 'rescan')?.hint).toBe('Ctrl+R')
    expect(win.find((item) => item.id === 'settings')?.hint).toBe('Ctrl+,')
    expect(mac.find((item) => item.id === 'open-folder')?.hint).toBe('Cmd+O')
    expect(mac.find((item) => item.id === 'rescan')?.hint).toBe('Cmd+R')
    expect(mac.find((item) => item.id === 'settings')?.hint).toBe('Cmd+,')
  })

  it('disables library actions while scanning or without a folder', () => {
    const blocked = buildAppMenuModel({ canOpenFolder: false, canRescan: false, isMac: false })

    expect(blocked.find((item) => item.id === 'open-folder')?.disabled).toBe(true)
    expect(blocked.find((item) => item.id === 'rescan')?.disabled).toBe(true)
    expect(blocked.find((item) => item.id === 'updates')?.disabled).toBe(true)
    expect(blocked.find((item) => item.id === 'settings')?.disabled).toBeUndefined()
    expect(blocked.find((item) => item.id === 'about')?.disabled).toBeUndefined()
  })

  it('keeps Check for updates as a disabled placeholder', () => {
    const items = buildAppMenuModel({ canOpenFolder: true, canRescan: true, isMac: false })

    expect(items.find((item) => item.id === 'updates')).toMatchObject({
      label: 'Check for updates…',
      disabled: true
    })
  })
})
