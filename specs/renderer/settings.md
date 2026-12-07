# Settings Schema, Page, and Application

**Purpose:** the shared settings-field contract, the validated page write path, the Settings modal
content, and the first user-facing preferences.

**Owning source paths:** `src/shared/settingsSchema.ts`, `src/main/settings.ts`,
`src/main/startupPolicy.ts`, `src/main/ipc.ts`, `src/preload/index.ts`,
`src/renderer/settings/settingsPageModel.ts`, `src/renderer/settings/settingsController.ts`,
`src/renderer/ui/settingsView.ts`, `src/renderer/styles/settings.css`,
`src/renderer/ui/appPageDialog.ts`, `src/renderer/src/main.ts`.

**Last verified:** 2026-12-07 against LyriX 0.1.0.

**Related:** [TechnicalSpecs.md](../TechnicalSpecs.md) (invariants 6 and 8),
[persistence.md](../persistence.md), [data-model.md](../data-model.md),
[main/lifecycle-and-ipc.md](../main/lifecycle-and-ipc.md),
[renderer/ui-map.md](ui-map.md), [renderer/styles.md](styles.md),
[renderer/shell-and-navigation.md](shell-and-navigation.md),
[renderer/lyrics-controller.md](lyrics-controller.md).

## Shared schema (`src/shared/settingsSchema.ts`)

The page-exposed settings contract is shared by main validation and the renderer page model. Each
field carries a default, an apply mode, and a strict write parser:

```ts
{
  lyricPreference: { defaultValue: 'sidecar', apply: 'immediate', parse(value) },
  rescanOnStartup: { defaultValue: true, apply: 'next-launch', parse(value) }
}
```

`parseSettingsPatch(value)` accepts only a plain object containing known field ids with valid
values. Unknown keys, wrong containers, and wrong value types reject the whole patch; writes never
silently fall back. Loading remains tolerant: an invalid persisted value falls back to the field
default in [persistence.md](../persistence.md).

## Main write path

`settings:update` takes a `SettingsPatch` and returns
`{ ok: true, settings: Settings }` or `{ ok: false, reason: 'invalid' | 'unavailable' }`.
Main parses the patch, merges it into the current `Settings`, saves atomically, and only then swaps
the in-memory value.

All settings writes in `registerIpc` share one serialized promise queue. This prevents two quick
toggles from merging stale copies of the full settings object, and keeps the feature-specific
channels (`set-volume`, `set-sidebar-*`, `set-ui`, `set-playback`, `set-lyric-preference`,
`set-translation`) compatible with the page path. Save failures are logged and resolve without
throwing across the bridge.

`shouldRefreshOnStartup(rescanOnStartup, cache, folder)` in `src/main/startupPolicy.ts` owns the
startup scan decision. `rescanOnStartup: true` always refreshes. `false` skips the background
refresh only when the cache belongs to the current folder and has entries; a missing, empty, or
mismatched cache still scans once so disabling the preference cannot strand an empty library.

## Renderer page

`SETTINGS_SECTIONS` is the pure page model: section titles, row order, field ids, descriptions, and
control type (`toggle` or `radio`). The current sections are:

| Section | Row | Control | Field |
| --- | --- | --- | --- |
| Library | Refresh on startup | toggle | `rescanOnStartup` |
| Lyrics | Preferred source | radio (Sidecar / Embedded) | `lyricPreference` |

`SettingsController` owns the loaded `Settings` snapshot and the save/apply sequence. `SettingsView`
renders the sections once and updates controls in place, so saving one row never rebuilds the modal
or loses focus. A control disables while its write is in flight; a rejected write restores the last
known value and announces a plain-text error through a `role="status"` live region. There is no Save
button.

The Settings dialog uses the shared `ModalShell` with `scrollable: true`, so it gets
`modal__body--scroll` (14px top gap, 12px right padding, stable gutter). Section eyebrows are mono;
row labels/descriptions use the normal UI font.

## Lyric preference synchronization

`LyricsController` remains the single live owner of the selected lyric preference. The Settings
radio reads `lyricsController.getState().preference` and subscribes to its state; it does not keep a
second copy.

- A change in Settings first saves through `settings:update`, then applies
  `lyricsController.setPreference(value, { persist: false })`. The controller emits, the source-menu
  model rebuilds, and the “When both exist, prefer” radio updates.
- A change in the source menu writes through `lyricsController.setPreference(value)`, which persists
  through the existing lyric-preference channel and emits; the Settings radio updates from the same
  subscription.
- In Auto mode with both sources present, the active source is recomputed and may switch. A saved
  per-track source choice still wins; only the preference radio changes. With only one available
  source the preference updates without changing the displayed source.

## Adding a setting

1. Extend `Settings` in `src/shared/types.ts`.
2. Add a strict field definition to `src/shared/settingsSchema.ts` and include it in
   `parseSettingsPatch`.
3. Add defaults and tolerant loading normalization in `src/main/settings.ts`.
4. Add the row/control to `src/renderer/settings/settingsPageModel.ts`. Rows are rendered generically
   by `SettingsView`; only a new control type needs new DOM/CSS.
5. Apply immediate side effects through `SettingsController.apply` / the composition-root
   `applySettings`; next-launch fields only need main-side reads.
6. Add unit tests for parse/defaults and any apply policy, plus a smoke interaction for the control.

The artist-split policy is the next intended setting; changing it requires a main-side snapshot
rebuild so derived artist names update without re-reading tags.
