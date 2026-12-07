import { describe, expect, it, vi } from 'vitest'
import { SettingsController } from '../src/renderer/settings/settingsController'
import type { Settings } from '../src/shared/types'

const DEFAULT_SETTINGS: Settings = {
  lastFolder: null,
  volume: 1,
  lastView: 'albums',
  sortByView: {},
  sidebarWidth: 246,
  sidebarCollapsed: false,
  lyricPreference: 'sidecar',
  translationEnabled: false,
  translationLanguage: null,
  shuffle: false,
  repeat: 'off',
  rescanOnStartup: true
}

function setup() {
  const getSettings = vi.fn(async () => DEFAULT_SETTINGS)
  const updateSettings = vi.fn(async () => ({
    ok: true as const,
    settings: { ...DEFAULT_SETTINGS, rescanOnStartup: false }
  }))
  const apply = vi.fn()
  const controller = new SettingsController({ getSettings, updateSettings, apply })
  return { controller, getSettings, updateSettings, apply }
}

describe('settings controller', () => {
  it('loads and caches the main-process settings', async () => {
    const { controller, getSettings } = setup()

    expect(await controller.load()).toEqual(DEFAULT_SETTINGS)
    expect(controller.getCurrent()).toEqual(DEFAULT_SETTINGS)
    expect(getSettings).toHaveBeenCalledTimes(1)
  })

  it('returns null when loading fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { controller, getSettings } = setup()
    getSettings.mockRejectedValueOnce(new Error('ipc failed'))

    expect(await controller.load()).toBeNull()
    expect(controller.getCurrent()).toBeNull()
    expect(error).toHaveBeenCalled()
    error.mockRestore()
  })

  it('stores and applies a successful update', async () => {
    const { controller, updateSettings, apply } = setup()
    await controller.load()

    const result = await controller.update({ rescanOnStartup: false })

    expect(updateSettings).toHaveBeenCalledWith({ rescanOnStartup: false })
    expect(result).toMatchObject({ ok: true, settings: { rescanOnStartup: false } })
    expect(controller.getCurrent()).toMatchObject({ rescanOnStartup: false })
    expect(apply).toHaveBeenCalledWith(expect.objectContaining({ rescanOnStartup: false }))
  })

  it('does not let a slow load overwrite a newer update', async () => {
    const { controller, getSettings, updateSettings, apply } = setup()
    let resolveLoad: (settings: Settings) => void = () => undefined
    getSettings.mockReturnValueOnce(
      new Promise<Settings>((resolve) => {
        resolveLoad = resolve
      })
    )

    const loading = controller.load()
    await controller.update({ rescanOnStartup: false })
    resolveLoad(DEFAULT_SETTINGS)
    await loading

    expect(controller.getCurrent()).toMatchObject({ rescanOnStartup: false })
    expect(updateSettings).toHaveBeenCalledWith({ rescanOnStartup: false })
    expect(apply).toHaveBeenCalled()
  })

  it('keeps the previous settings and skips apply on a rejected update', async () => {
    const { controller, updateSettings, apply } = setup()
    await controller.load()
    updateSettings.mockResolvedValueOnce({ ok: false, reason: 'invalid' })

    const result = await controller.update({ rescanOnStartup: false })

    expect(result).toEqual({ ok: false, reason: 'invalid' })
    expect(controller.getCurrent()).toEqual(DEFAULT_SETTINGS)
    expect(apply).not.toHaveBeenCalled()
  })

  it('reports unavailable when the IPC call throws', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { controller, updateSettings, apply } = setup()
    await controller.load()
    updateSettings.mockRejectedValueOnce(new Error('ipc failed'))

    expect(await controller.update({ rescanOnStartup: false })).toEqual({
      ok: false,
      reason: 'unavailable'
    })
    expect(controller.getCurrent()).toEqual(DEFAULT_SETTINGS)
    expect(apply).not.toHaveBeenCalled()
    error.mockRestore()
  })
})
