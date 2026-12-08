/** Minimal non-library pages reachable from the application menu. */

export type AppPageKind = 'settings' | 'about'

export interface AppPageModel {
  kind: AppPageKind
  eyebrow: string | null
  title: string
  description: string
}

const APP_PAGES: Readonly<Record<AppPageKind, AppPageModel>> = {
  settings: {
    kind: 'settings',
    eyebrow: 'LyriX',
    title: 'Settings',
    description: 'Preferences for this machine.'
  },
  about: {
    kind: 'about',
    eyebrow: null,
    title: 'About LyriX',
    description: 'A minimal, local-first desktop player for audio libraries.'
  }
}

export function isAppPageKind(value: string): value is AppPageKind {
  return value === 'settings' || value === 'about'
}

export function buildAppPageModel(kind: AppPageKind): AppPageModel {
  return APP_PAGES[kind]
}
