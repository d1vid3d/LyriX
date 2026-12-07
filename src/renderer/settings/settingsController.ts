import type { Settings, SettingsPatch, SettingsUpdateResult } from '../../shared/types'

export interface SettingsControllerDeps {
  getSettings(): Promise<Settings>
  updateSettings(patch: SettingsPatch): Promise<SettingsUpdateResult>
  /** Applies renderer-side side effects after a successful save (lyrics, layout, …). */
  apply(settings: Settings): void
}

/**
 * Owns the Settings page's loaded snapshot and the save/apply sequence. The page view stays DOM-only;
 * main remains the persistence authority.
 */
export class SettingsController {
  private readonly deps: SettingsControllerDeps
  private settings: Settings | null = null
  private revision = 0

  constructor(deps: SettingsControllerDeps) {
    this.deps = deps
  }

  getCurrent(): Settings | null {
    return this.settings
  }

  async load(): Promise<Settings | null> {
    const revision = this.revision
    try {
      const settings = await this.deps.getSettings()
      if (revision === this.revision) this.settings = settings
      return this.settings
    } catch (error) {
      console.error('[settings] Could not load settings', error)
      return null
    }
  }

  async update(patch: SettingsPatch): Promise<SettingsUpdateResult> {
    this.revision += 1
    try {
      const result = await this.deps.updateSettings(patch)
      if (!result.ok) return result

      this.settings = result.settings
      try {
        this.deps.apply(result.settings)
      } catch (error) {
        console.error('[settings] Could not apply updated settings', error)
      }
      return result
    } catch (error) {
      console.error('[settings] Could not update settings', error)
      return { ok: false, reason: 'unavailable' }
    }
  }
}
