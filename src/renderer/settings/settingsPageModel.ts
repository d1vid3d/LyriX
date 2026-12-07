import type { SettingsPageFieldId } from '../../shared/types'
import type { LyricPreference } from '../../shared/lyrics/sources'

export interface SettingsOptionModel {
  value: LyricPreference
  label: string
}

export type SettingsControlModel =
  { type: 'toggle' } | { type: 'radio'; options: readonly SettingsOptionModel[] }

export interface SettingsRowModel {
  field: SettingsPageFieldId
  label: string
  description: string
  control: SettingsControlModel
}

export interface SettingsSectionModel {
  id: string
  title: string
  rows: readonly SettingsRowModel[]
}

/** Pure page model: section order and the reusable control type per field. */
export const SETTINGS_SECTIONS: readonly SettingsSectionModel[] = [
  {
    id: 'library',
    title: 'Library',
    rows: [
      {
        field: 'rescanOnStartup',
        label: 'Refresh on startup',
        description:
          'Rescan the selected folder when LyriX starts. When off, the last saved scan is used. Applies next launch.',
        control: { type: 'toggle' }
      }
    ]
  },
  {
    id: 'lyrics',
    title: 'Lyrics',
    rows: [
      {
        field: 'lyricPreference',
        label: 'Preferred source',
        description: 'Used in Auto mode when both sidecar and embedded lyrics exist.',
        control: {
          type: 'radio',
          options: [
            { value: 'sidecar', label: 'Sidecar' },
            { value: 'embedded', label: 'Embedded' }
          ]
        }
      }
    ]
  }
]
