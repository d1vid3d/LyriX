import type { RepeatMode, Settings, UiState } from '../shared/types'
import { SIDEBAR_DEFAULT_WIDTH, SIDEBAR_MAX_WIDTH, SIDEBAR_MIN_WIDTH } from '../shared/types'
import type { LyricPreference } from '../shared/lyrics/sources'
import { SETTINGS_FIELDS } from '../shared/settingsSchema'
import { readJsonFile, writeJsonAtomic } from './json-file'

const DEFAULT_SETTINGS: Settings = {
  lastFolder: null,
  volume: 1,
  sidebarWidth: SIDEBAR_DEFAULT_WIDTH,
  sidebarCollapsed: false,
  lastView: 'albums',
  sortByView: {},
  lyricPreference: SETTINGS_FIELDS.lyricPreference.defaultValue,
  translationEnabled: false,
  translationLanguage: null,
  shuffle: false,
  repeat: 'off',
  rescanOnStartup: SETTINGS_FIELDS.rescanOnStartup.defaultValue
}

const TRANSLATION_LANGUAGE_PATTERN = /^[A-Za-z0-9_-]{1,32}$/

export function normalizeLyricPreference(value: unknown): LyricPreference {
  return (
    SETTINGS_FIELDS.lyricPreference.parse(value) ?? SETTINGS_FIELDS.lyricPreference.defaultValue
  )
}

export function normalizeRescanOnStartup(value: unknown): boolean {
  return (
    SETTINGS_FIELDS.rescanOnStartup.parse(value) ?? SETTINGS_FIELDS.rescanOnStartup.defaultValue
  )
}

/** Only short ASCII language tags such as "en", "en-US", or "zh_Hans" are accepted. */
export function normalizeTranslationLanguage(value: unknown): string | null {
  return typeof value === 'string' && TRANSLATION_LANGUAGE_PATTERN.test(value) ? value : null
}

export function normalizeShuffle(value: unknown): boolean {
  return value === true
}

export function normalizeSidebarCollapsed(value: unknown): boolean {
  return value === true
}

/** Clamps a persisted width; missing width falls back to the legacy collapsed boolean. */
export function normalizeSidebarWidth(value: unknown, legacyCollapsed?: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, Math.round(value)))
  }
  return normalizeSidebarCollapsed(legacyCollapsed) ? SIDEBAR_MIN_WIDTH : SIDEBAR_DEFAULT_WIDTH
}

export function normalizeRepeat(value: unknown): RepeatMode {
  return value === 'all' || value === 'one' ? value : 'off'
}

export function clampVolume(volume: number): number {
  if (!Number.isFinite(volume)) return DEFAULT_SETTINGS.volume
  return Math.min(1, Math.max(0, volume))
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Keeps only the expected UI fields; the renderer validates view and sort keys. */
export function normalizeUiState(value: unknown): UiState {
  const candidate = isRecord(value) ? value : {}
  const sortByView: Record<string, string> = {}

  if (isRecord(candidate.sortByView)) {
    for (const [key, sort] of Object.entries(candidate.sortByView)) {
      if (typeof sort === 'string' && sort !== '') sortByView[key] = sort
    }
  }

  return {
    lastView:
      typeof candidate.lastView === 'string' && candidate.lastView !== ''
        ? candidate.lastView
        : DEFAULT_SETTINGS.lastView,
    sortByView
  }
}

function normalize(value: Partial<Settings> | null): Settings {
  const sidebarWidth = normalizeSidebarWidth(value?.sidebarWidth, value?.sidebarCollapsed)
  return {
    lastFolder:
      typeof value?.lastFolder === 'string' && value.lastFolder.trim() !== ''
        ? value.lastFolder
        : null,
    volume: clampVolume(value?.volume ?? DEFAULT_SETTINGS.volume),
    ...normalizeUiState(value),
    sidebarWidth,
    sidebarCollapsed: sidebarWidth <= SIDEBAR_MIN_WIDTH,
    lyricPreference: normalizeLyricPreference(value?.lyricPreference),
    translationEnabled: value?.translationEnabled === true,
    translationLanguage: normalizeTranslationLanguage(value?.translationLanguage),
    shuffle: normalizeShuffle(value?.shuffle),
    repeat: normalizeRepeat(value?.repeat),
    rescanOnStartup: normalizeRescanOnStartup(value?.rescanOnStartup)
  }
}

export async function loadSettings(filePath: string): Promise<Settings> {
  const raw = await readJsonFile<Partial<Settings> | null>(filePath, null)
  return normalize(raw)
}

export async function saveSettings(filePath: string, settings: Settings): Promise<void> {
  await writeJsonAtomic(filePath, normalize(settings))
}
