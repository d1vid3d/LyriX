import type { MenuItem } from '../ui/contextMenu'

export type AppMenuCommand = 'openFolder' | 'rescan' | 'settings' | 'shortcuts' | 'about'

export interface AppMenuItem extends MenuItem {
  command?: AppMenuCommand
}

export interface AppMenuState {
  canOpenFolder: boolean
  canRescan: boolean
  isMac: boolean
}

/** Pure model for the top-left application menu. */
export function buildAppMenuModel(state: AppMenuState): AppMenuItem[] {
  const mod = state.isMac ? 'Cmd' : 'Ctrl'

  return [
    {
      id: 'open-folder',
      label: 'Open folder',
      hint: `${mod}+O`,
      command: 'openFolder',
      disabled: !state.canOpenFolder
    },
    {
      id: 'rescan',
      label: 'Rescan library',
      hint: `${mod}+R`,
      command: 'rescan',
      disabled: !state.canRescan
    },
    { id: 'separator-library', label: '', separator: true },
    {
      id: 'settings',
      label: 'Settings',
      hint: `${mod}+,`,
      command: 'settings'
    },
    {
      id: 'shortcuts',
      label: 'Keyboard shortcuts',
      hint: '?',
      command: 'shortcuts'
    },
    {
      id: 'updates',
      label: 'Check for updates…',
      disabled: true
    },
    { id: 'separator-app', label: '', separator: true },
    {
      id: 'about',
      label: 'About LyriX',
      command: 'about'
    }
  ]
}
