import { describe, expect, it } from 'vitest'
import { NavigationHistory } from '../src/renderer/navigation/navigationHistory'
import type { HistoryEntry } from '../src/renderer/navigation/navigationHistory'

function entry(view: HistoryEntry['view'], id?: string, scrollTop = 0): HistoryEntry {
  return {
    view,
    detail: id ? { kind: view === 'artists' ? 'artist' : 'album', id } : null,
    scrollTop
  }
}

describe('NavigationHistory', () => {
  it('starts with a single current entry', () => {
    const history = new NavigationHistory(entry('albums'))

    expect(history.current()).toEqual(entry('albums'))
    expect(history.size()).toBe(1)
    expect(history.canGoBack()).toBe(false)
    expect(history.canGoForward()).toBe(false)
    expect(history.back()).toBeNull()
    expect(history.forward()).toBeNull()
  })

  it('pushes, goes back, and goes forward without losing entries', () => {
    const history = new NavigationHistory(entry('albums'))

    history.push(entry('albums', 'a1'))
    history.push(entry('artists'))

    expect(history.current()).toEqual(entry('artists'))
    expect(history.canGoBack()).toBe(true)

    expect(history.back()).toEqual(entry('albums', 'a1'))
    expect(history.canGoBack()).toBe(true)
    expect(history.back()).toEqual(entry('albums'))
    expect(history.canGoBack()).toBe(false)

    expect(history.forward()).toEqual(entry('albums', 'a1'))
    expect(history.forward()).toEqual(entry('artists'))
    expect(history.canGoForward()).toBe(false)
  })

  it('drops forward entries when a new route is pushed', () => {
    const history = new NavigationHistory(entry('albums'))
    history.push(entry('artists'))
    history.back()

    history.push(entry('tracks'))

    expect(history.current()).toEqual(entry('tracks'))
    expect(history.canGoForward()).toBe(false)
    expect(history.back()).toEqual(entry('albums'))
  })

  it('ignores a push identical to the current route', () => {
    const history = new NavigationHistory(entry('albums', 'a1'))
    history.push(entry('albums', 'a1', 500))

    expect(history.size()).toBe(1)
    expect(history.current().scrollTop).toBe(0)
  })

  it('replaces the current entry without moving the cursor', () => {
    const history = new NavigationHistory(entry('albums'))
    history.push(entry('artists'))

    history.replaceCurrent({ scrollTop: 240 })
    expect(history.current()).toEqual(entry('artists', undefined, 240))

    history.replaceCurrent({ detail: { kind: 'artist', id: 'Artist' }, scrollTop: 30 })
    expect(history.current()).toEqual({
      view: 'artists',
      detail: { kind: 'artist', id: 'Artist' },
      scrollTop: 30
    })
    expect(history.canGoBack()).toBe(true)
  })

  it('caps the history at 100 entries by dropping the oldest', () => {
    const history = new NavigationHistory(entry('albums'))

    for (let index = 0; index < 120; index += 1) {
      history.push(entry(index % 2 === 0 ? 'albums' : 'artists', `id-${index}`))
    }

    expect(history.size()).toBe(100)
    expect(history.current().detail?.id).toBe('id-119')
    while (history.canGoBack()) history.back()
    expect(history.current().detail?.id).toBe('id-20')
  })

  it('resets to one entry and prunes invalid detail entries', () => {
    const history = new NavigationHistory(entry('albums', 'a1'))
    history.push(entry('artists', 'Artist'))
    history.push(entry('albums', 'missing'))

    history.pruneDetails((detail) => detail.id !== 'missing')
    expect(history.current()).toEqual(entry('albums'))

    history.reset(entry('tracks'))
    expect(history.size()).toBe(1)
    expect(history.current()).toEqual(entry('tracks'))
    expect(history.canGoBack()).toBe(false)
  })
})
