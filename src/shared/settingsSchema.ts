import type { LyricPreference } from './lyrics/sources'
import type { SettingsPageFieldId, SettingsPatch } from './types'

export type SettingsApplyMode = 'immediate' | 'next-launch'

interface SettingsFieldDefinition<T> {
  defaultValue: T
  apply: SettingsApplyMode
  /** Strict write parser: null means the renderer sent an invalid value. */
  parse(value: unknown): T | null
}

/**
 * The page-exposed settings contract shared by main validation and the renderer page model.
 * Loading remains tolerant (invalid values fall back to the default); writes are strict.
 */
export const SETTINGS_FIELDS = {
  lyricPreference: {
    defaultValue: 'sidecar' as LyricPreference,
    apply: 'immediate' as SettingsApplyMode,
    parse: (value: unknown): LyricPreference | null =>
      value === 'sidecar' || value === 'embedded' ? value : null
  },
  rescanOnStartup: {
    defaultValue: true,
    apply: 'next-launch' as SettingsApplyMode,
    parse: (value: unknown): boolean | null => (typeof value === 'boolean' ? value : null)
  }
} as const satisfies Record<
  SettingsPageFieldId,
  SettingsFieldDefinition<LyricPreference> | SettingsFieldDefinition<boolean>
>

export function parseSettingsPatch(value: unknown): SettingsPatch | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null

  const patch: SettingsPatch = {}
  for (const [key, raw] of Object.entries(value)) {
    switch (key) {
      case 'lyricPreference': {
        const parsed = SETTINGS_FIELDS.lyricPreference.parse(raw)
        if (parsed === null) return null
        patch.lyricPreference = parsed
        break
      }
      case 'rescanOnStartup': {
        const parsed = SETTINGS_FIELDS.rescanOnStartup.parse(raw)
        if (parsed === null) return null
        patch.rescanOnStartup = parsed
        break
      }
      default:
        return null
    }
  }

  return patch
}
