/** Minimal non-library pages reachable from the application menu. */

export type AppPageKind = 'settings' | 'about'

export interface AppPageModel {
  kind: AppPageKind
  eyebrow: string
  title: string
  description: string
}

const APP_PAGES: Readonly<Record<AppPageKind, AppPageModel>> = {
  settings: {
    kind: 'settings',
    eyebrow: 'LyriX',
    title: 'Settings',
    description: 'Settings will live here. Nothing is configurable yet.'
  },
  about: {
    kind: 'about',
    eyebrow: 'LyriX',
    title: 'About LyriX',
    description: 'A minimal, local-first desktop player for FLAC libraries.'
  }
}

export function isAppPageKind(value: string): value is AppPageKind {
  return value === 'settings' || value === 'about'
}

export function buildAppPageModel(kind: AppPageKind): AppPageModel {
  return APP_PAGES[kind]
}
