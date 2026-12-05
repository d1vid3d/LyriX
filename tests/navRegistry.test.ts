import { describe, expect, it } from 'vitest'
import { getViewIds } from '../src/renderer/library/query'
import { buildNavShortcuts, getAllNavItems } from '../src/renderer/navigation/navRegistry'
import { DEFAULT_SHORTCUTS } from '../src/renderer/shortcuts/defaultShortcuts'
import { findShortcutConflicts } from '../src/renderer/shortcuts/shortcutRegistry'

describe('navigation registry', () => {
  it('has unique item ids and only registered library views', () => {
    const items = getAllNavItems()
    const ids = items.map((item) => item.id)
    const views = new Set<string>(getViewIds())

    expect(new Set(ids).size).toBe(ids.length)
    expect(items.every((item) => views.has(item.viewId))).toBe(true)
  })

  it('generates one consecutive Ctrl/Cmd shortcut per item', () => {
    const items = getAllNavItems()
    const shortcuts = buildNavShortcuts(items)

    expect(shortcuts).toHaveLength(items.length)
    expect(shortcuts.map((shortcut) => shortcut.id)).toEqual(items.map((item) => `nav.${item.id}`))
    expect(shortcuts.map((shortcut) => shortcut.keys[0])).toEqual(
      items.map((_, index) => ({ key: String(index + 1), mod: true }))
    )
    expect(shortcuts[0].label).toBe('Go to Albums')
  })

  it('has no conflicts with the default shortcut table on either platform', () => {
    const combined = [...DEFAULT_SHORTCUTS, ...buildNavShortcuts()]

    expect(findShortcutConflicts(combined, false)).toEqual([])
    expect(findShortcutConflicts(combined, true)).toEqual([])
  })
})
