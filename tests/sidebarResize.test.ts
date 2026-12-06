import { describe, expect, it } from 'vitest'
import {
  SIDEBAR_COMPACT_WIDTH,
  SIDEBAR_KEYBOARD_STEP,
  clampSidebarWidth,
  dragSidebarWidth,
  isCompactSidebar,
  sidebarWidthFromKey,
  snapSidebarWidth
} from '../src/renderer/navigation/sidebarResizeModel'
import { SIDEBAR_DEFAULT_WIDTH, SIDEBAR_MAX_WIDTH, SIDEBAR_MIN_WIDTH } from '../src/shared/types'

describe('sidebar width model', () => {
  it('clamps to the rail and maximum bounds', () => {
    expect(clampSidebarWidth(SIDEBAR_MIN_WIDTH)).toBe(64)
    expect(clampSidebarWidth(10)).toBe(64)
    expect(clampSidebarWidth(SIDEBAR_MAX_WIDTH)).toBe(360)
    expect(clampSidebarWidth(999)).toBe(360)
    expect(clampSidebarWidth(200.6)).toBe(201)
    expect(clampSidebarWidth(Number.NaN)).toBe(SIDEBAR_DEFAULT_WIDTH)
  })

  it('marks only the narrow zone as compact', () => {
    expect(isCompactSidebar(64)).toBe(true)
    expect(isCompactSidebar(SIDEBAR_COMPACT_WIDTH - 1)).toBe(true)
    expect(isCompactSidebar(SIDEBAR_COMPACT_WIDTH)).toBe(false)
    expect(isCompactSidebar(246)).toBe(false)
  })

  it('snaps released widths below the compact threshold to the rail', () => {
    expect(snapSidebarWidth(80)).toBe(64)
    expect(snapSidebarWidth(SIDEBAR_COMPACT_WIDTH - 1)).toBe(64)
    expect(snapSidebarWidth(SIDEBAR_COMPACT_WIDTH)).toBe(SIDEBAR_COMPACT_WIDTH)
    expect(snapSidebarWidth(300)).toBe(300)
    expect(snapSidebarWidth(999)).toBe(360)
  })

  it('collapses live as soon as a drag crosses the compact threshold', () => {
    expect(dragSidebarWidth(300)).toBe(300)
    expect(dragSidebarWidth(SIDEBAR_COMPACT_WIDTH)).toBe(SIDEBAR_COMPACT_WIDTH)
    expect(dragSidebarWidth(SIDEBAR_COMPACT_WIDTH - 1)).toBe(64)
    expect(dragSidebarWidth(80)).toBe(64)
    expect(dragSidebarWidth(20)).toBe(64)
  })

  it('steps out of the compact zone and back in with the keyboard', () => {
    expect(sidebarWidthFromKey(64, 'ArrowRight')).toBe(SIDEBAR_COMPACT_WIDTH)
    expect(sidebarWidthFromKey(SIDEBAR_COMPACT_WIDTH, 'ArrowRight')).toBe(
      SIDEBAR_COMPACT_WIDTH + SIDEBAR_KEYBOARD_STEP
    )
    expect(sidebarWidthFromKey(SIDEBAR_MAX_WIDTH, 'ArrowRight')).toBe(SIDEBAR_MAX_WIDTH)
    expect(sidebarWidthFromKey(SIDEBAR_COMPACT_WIDTH + SIDEBAR_KEYBOARD_STEP, 'ArrowLeft')).toBe(
      SIDEBAR_COMPACT_WIDTH
    )
    expect(sidebarWidthFromKey(SIDEBAR_COMPACT_WIDTH, 'ArrowLeft')).toBe(64)
    expect(sidebarWidthFromKey(64, 'ArrowLeft')).toBe(64)
    expect(sidebarWidthFromKey(240, 'Home')).toBe(64)
    expect(sidebarWidthFromKey(240, 'End')).toBe(SIDEBAR_MAX_WIDTH)
    expect(sidebarWidthFromKey(240, 'Tab')).toBeNull()
  })
})
