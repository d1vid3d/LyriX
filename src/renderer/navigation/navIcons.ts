/** Small inline SVG icon table for the sidebar. No icon library and no dynamic markup. */
export interface NavIconDefinition {
  viewBox: string
  paths: readonly string[]
}

export const NAV_ICONS = {
  albums: {
    viewBox: '0 0 24 24',
    paths: ['M3 3h8v8H3V3zm10 0h8v8h-8V3zM3 13h8v8H3v-8zm10 0h8v8h-8v-8z']
  },
  artists: {
    viewBox: '0 0 24 24',
    paths: [
      'M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zm0 2c-4.42 0-8 2.24-8 5v1h16v-1c0-2.76-3.58-5-8-5z'
    ]
  },
  tracks: {
    viewBox: '0 0 24 24',
    paths: ['M12 3v10.55A4 4 0 1 0 14 17V7h6V3h-8z']
  },
  favorites: {
    viewBox: '0 0 24 24',
    paths: [
      'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z'
    ]
  },
  recent: {
    viewBox: '0 0 24 24',
    paths: [
      'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67V7z'
    ]
  },
  playlist: {
    viewBox: '0 0 24 24',
    paths: [
      'M4 5h12v2H4V5zm0 5h12v2H4v-2zm0 5h8v2H4v-2zm12-1v6.5a2.5 2.5 0 1 1-2-2.45V10l6-1.5V6l-4 1v7z'
    ]
  },
  plus: {
    viewBox: '0 0 24 24',
    paths: ['M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z']
  },
  upload: {
    viewBox: '0 0 24 24',
    paths: ['M12 3 7 8h3v6h4V8h3l-5-5zM5 16h2v4h10v-4h2v6H5v-6z']
  }
} as const satisfies Readonly<Record<string, NavIconDefinition>>

export type NavIconKey = keyof typeof NAV_ICONS
