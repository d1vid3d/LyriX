import type { IconName } from '../ui/icons'

/** Sidebar icon keys mapped to the shared Untitled UI symbol sprite. */
export const NAV_ICONS = {
  albums: 'disc',
  artists: 'users',
  tracks: 'note',
  favorites: 'heart',
  recent: 'clock',
  playlist: 'list',
  plus: 'plus',
  upload: 'upload'
} as const satisfies Readonly<Record<string, IconName>>

export type NavIconKey = keyof typeof NAV_ICONS
