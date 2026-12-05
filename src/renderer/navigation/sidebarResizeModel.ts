import { SIDEBAR_DEFAULT_WIDTH, SIDEBAR_MAX_WIDTH, SIDEBAR_MIN_WIDTH } from '../../shared/types'

/** Width below which the sidebar renders as an icon rail. */
export const SIDEBAR_COMPACT_WIDTH = 184
export const SIDEBAR_KEYBOARD_STEP = 16

export function clampSidebarWidth(width: number): number {
  if (!Number.isFinite(width)) return SIDEBAR_DEFAULT_WIDTH
  return Math.round(Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, width)))
}

export function isCompactSidebar(width: number): boolean {
  return clampSidebarWidth(width) < SIDEBAR_COMPACT_WIDTH
}

/** Release inside the compact zone collapses all the way to the rail. */
export function snapSidebarWidth(width: number): number {
  const clamped = clampSidebarWidth(width)
  return clamped < SIDEBAR_COMPACT_WIDTH ? SIDEBAR_MIN_WIDTH : clamped
}

/** Live drag width: crossing the compact threshold collapses immediately, not on release. */
export function dragSidebarWidth(width: number): number {
  const clamped = clampSidebarWidth(width)
  return clamped < SIDEBAR_COMPACT_WIDTH ? SIDEBAR_MIN_WIDTH : clamped
}

/** Keyboard width step for the separator; null means the key is not handled. */
export function sidebarWidthFromKey(current: number, key: string): number | null {
  const width = clampSidebarWidth(current)
  switch (key) {
    case 'Home':
      return SIDEBAR_MIN_WIDTH
    case 'End':
      return SIDEBAR_MAX_WIDTH
    case 'ArrowLeft':
      return width <= SIDEBAR_COMPACT_WIDTH
        ? SIDEBAR_MIN_WIDTH
        : Math.max(SIDEBAR_COMPACT_WIDTH, width - SIDEBAR_KEYBOARD_STEP)
    case 'ArrowRight':
      return width < SIDEBAR_COMPACT_WIDTH
        ? SIDEBAR_COMPACT_WIDTH
        : Math.min(SIDEBAR_MAX_WIDTH, width + SIDEBAR_KEYBOARD_STEP)
    default:
      return null
  }
}
