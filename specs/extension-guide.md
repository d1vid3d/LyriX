# Extension Guide

**Purpose:** recipes for the changes that are expected to recur. The original file-by-file “where to
make a change” table is intentionally not copied: each module spec lists its owning source paths, and
the index routes by concern. Use `graphify query` for the current file/import map.

**Owning source paths:** the paths named in each recipe.

**Last verified:** 2026-12-07 against LyriX 0.1.0.

**Related:** [TechnicalSpecs.md](TechnicalSpecs.md), [main/lyric-sources.md](main/lyric-sources.md),
[renderer/library-query-and-lists.md](renderer/library-query-and-lists.md),
[renderer/playback.md](renderer/playback.md), [renderer/queue-panel.md](renderer/queue-panel.md),
[renderer/context-menu-and-toasts.md](renderer/context-menu-and-toasts.md),
[renderer/shortcuts.md](renderer/shortcuts.md), [persistence.md](persistence.md).

## Add a lyric source

1. Implement a `LyricSourceProvider` in `src/main/lyrics/`:

   ```ts
   async function extraFileProvider(track: LyricsTrack): Promise<LyricSourceOption[]> {
     const text = await readExtraFile(track) // return [] when unavailable
     return text
       ? [{
           id: `sidecar:${extraFileName(track.filePath)}`,
           kind: 'sidecar',
           label: 'Extra file',
           detail: extraFileName(track.filePath),
           available: true,
           text,
           variant: null
         }]
       : []
   }
   ```

2. Add it to `PROVIDERS` in `src/main/lyrics/sources.ts` in the desired order.
3. Return `[]` for expected misses; do not throw. Provider failures are logged and skipped.
4. Keep ids file-name-only (`embedded` or `sidecar:<file name>`) and set `variant` to the
   language/region suffix as written (or `null`). A provider that fits those kinds needs no IPC or
   renderer changes: the controller parses every available option and applies the saved-choice /
   preference rules automatically, the source menu lists the new option, and translation selection
   can use it as a second layer.
5. A genuinely new kind (for example online lookup) also requires extending `LyricSourceKind`, the
   auto-selection order in `src/shared/lyrics/sources.ts`, and source-id validation in
   `src/main/lyrics/choices.ts`.

The sidecar provider is the reference implementation: same-directory discovery, regular files only,
size cap, NFC/case-insensitive matching, and UTF-8/UTF-16 BOM decoding.

## Add a library view

1. Extend `LibraryView` and add an entry to `VIEWS` in `src/renderer/library/query.ts` with a label,
   Library eyebrow, search placeholder, default sort, sort map, and item builder.
2. Add a section to `index.html`, include it in `NavigationController.showSection`/`currentSection`,
   and render it in `src/renderer/src/screen.ts` (plus a `src/renderer/src/views/` renderer). The
   shared Library header and scoped search copy pick up the registry metadata automatically.
3. Add a `NavItemDefinition` to the matching section in
   `src/renderer/navigation/navRegistry.ts` with the new `viewId`, icon key, and optional badge.
   The sidebar item and generated Ctrl/Cmd shortcut appear without shell changes.

## Add a sidebar section or item

1. Add a `NavSectionDefinition` to `NAV_SECTIONS` in `src/renderer/navigation/navRegistry.ts`, or a
   `NavItemDefinition` to an existing section. A dynamic collection (for example playlists) can
   build its own section array and pass it to `buildNavModel` instead.
2. Give each item an existing `viewId`, an icon key from `navIcons.ts`, and an optional badge source
   (`albums`, `artists`, `tracks`, `favorites`).
3. Footer destinations use `NAV_FOOTER_ITEMS` (same item shape) and render below the sections.
4. Shortcuts (`Ctrl/Cmd+1…N`), tooltips, `aria-current`, and the help-overlay rows are generated
   from registry order; no shell or shortcut-table edit is needed.

## Add a sort option

1. Add a `SortOption` entry to the relevant `VIEWS[view].sorts`.
2. The Collection sort menu, validation, and persistence pick it up automatically.

## Replace the playback backend

Implement `PlaybackEngine` and construct it in `main.ts` instead of `HtmlAudioEngine`. The lyric view
only needs `getPosition` and `seek`; the rest of the UI uses the interface.

## Add a supported audio format

1. Verify actual Electron load, duration, playback, and seek behavior for the candidate with the
   exact MIME string the `media://` response will send. `canPlayType` alone is not enough.
2. Add the extension/MIME entry to `AUDIO_FORMATS` in `src/main/audioFormats.ts`; do not add a second
   extension list to the scanner, protocol, or reveal guard.
3. If the extension is a container that can carry unsupported codecs, extend `isPlayableAudioFile`
   with the measured codec allowlist. A null codec keeps the tag-read-failure fallback.
4. Add a committed fixture and a `readTrackTags` assertion for its codec/duration/tags. Add playback
   and seek to `tests/e2e/formats.mjs`, and update the matrix in [main/audio-formats.md](main/audio-formats.md).
5. Keep the cache version unchanged unless the cached entry shape changes; new formats are parsed on
   the next scan and existing entries are reused.

## Add a persisted setting

1. Extend `Settings` in `src/shared/types.ts`.
2. Add a strict field definition to `src/shared/settingsSchema.ts` with its default, apply mode, and
   parser; include it in `parseSettingsPatch` if the Settings page can write it.
3. Add the tolerant loading default/normalization in `src/main/settings.ts`.
4. Add a row and control to `src/renderer/settings/settingsPageModel.ts`. The existing toggle/radio
   renderers pick it up; a new control type also needs DOM/CSS in `settingsView.ts` and
   `styles/settings.css`.
5. Immediate side effects belong in the composition-root `applySettings` (or a controller callback);
   next-launch fields only need main-side reads. The generic `settings:update`/preload path already
   carries the patch, so no new channel is needed for a page field.
6. Add unit tests for parsing/defaults and a smoke interaction for the control.

Details: [renderer/settings.md](renderer/settings.md), [persistence.md](persistence.md).

## Add a displayed tag

1. Decide whether the field must appear in the album view or only in the Track info dialog.
2. **Album-visible fields** are cached: extend `TrackExtras` in `src/shared/metadata.ts`, map the
   `music-metadata` field in `src/main/tagExtras.ts`, and add it to the album aggregation/rows in
   `src/renderer/metadata/albumMetadata.ts`. Bump `LIBRARY_CACHE_VERSION` in `src/main/cache.ts` so
   existing entries are re-read once; extend `isTrackExtras`.
3. **Dialog-only fields** stay uncached: add them to `TrackInfoDetails` in
   `src/shared/metadata.ts`, map them in `src/main/trackInfoDetails.ts`, and add the row/label in
   `src/renderer/metadata/trackInfoModel.ts`. Native-only or vendor tags need no mapping; they appear
   under `All tags` automatically.
4. Add unit coverage in the matching mapping/model test and, for album-visible or user-visible
   behavior, a smoke assertion.
5. Update [renderer/metadata.md](renderer/metadata.md) and the type table in
   [data-model.md](data-model.md). Cache shape changes also update [persistence.md](persistence.md).

## Add a context-menu action

1. Add the action id to `ContextActionId` and a menu item (label plus typed payload) in the relevant
   builder in `src/renderer/menus/contextMenuModels.ts`.
2. Handle the action in `ContextActions.run` in `src/renderer/menus/contextActions.ts`, using the
   injected dependencies instead of reaching for globals.
3. Reuse an existing toast string in `src/renderer/menus/toastMessages.ts` or add one there with a
   test; never inline user-facing text in the dispatcher.
4. If the action needs new data outside the existing payload, add it to the builder's payload type and
   fill it at the composition-root call site in `src/renderer/src/main.ts`.

Menus are generic: `src/renderer/ui/contextMenu.ts` only renders items and manages focus/positioning.
The exact item contract and close rules are in
[renderer/context-menu-and-toasts.md](renderer/context-menu-and-toasts.md).

## Add an editable queue-row action

1. Extend `QueuePanelModel` row/header data only if the action needs new information, and keep the
   model pure (`src/renderer/queue/queuePanelModel.ts`).
2. Add the queue intent to `QueuePanelController` so it calls the queue API, then refresh through the
   existing snapshot subscription.
3. Put pure geometry (pointer slot, move destination, bounds) in `src/renderer/queue/dragReorder.ts`
   and unit-test it; keep the shared DOM drag wiring in `src/renderer/ui/listDrag.ts` and the
   list-specific rows in `src/renderer/ui/queuePanel.ts` / `playlists/playlistList.ts`.

Queue semantics themselves are owned by [renderer/playback.md](renderer/playback.md); do not duplicate
them in the panel. The full interaction contract is in
[renderer/queue-panel.md](renderer/queue-panel.md).

## Add a LyrixData consumer (for example history)

1. Add the file name to `LYRIXDATA_FILE_ALLOWLIST` in `src/main/lyrixdata/paths.ts` and a small
   store/format beside `favoritesStore.ts` using `VersionedStore` and `writtenBy`.
2. Add the feature label to `LYRIXDATA_FEATURES` in
   `src/renderer/favorites/dataDisclaimerModel.ts` so the read-only message lists it.
3. Expose id-only IPC and a DOM-free renderer controller; never send filesystem paths.
4. Reuse the status line/disclaimer models and the first-write `ensureCreated` path.

Details: [main/lyrixdata.md](main/lyrixdata.md), [renderer/favorites.md](renderer/favorites.md).

## Add a global shortcut

1. Add a `ShortcutDefinition` to `src/renderer/shortcuts/defaultShortcuts.ts` with a unique id,
   label, category, and chord(s). Use `mod: true` for Ctrl/Cmd; matching is exact on modifiers.
2. Add the command id and handler mapping in `src/renderer/shortcuts/shortcutCommands.ts`, injecting
   the real handler through `src/renderer/src/shellFeatures.ts`.
3. Run the conflict test (the default table must stay conflict-free) and update the overlay is
   automatic because it is generated from the registry.
4. Component-local keys (menu arrows, queue-row editing) stay in their components.

## Related contracts

- New provider shape and canonical option order: [main/lyric-sources.md](main/lyric-sources.md).
- Choice validation and entry caps: [persistence.md](persistence.md).
- History format/counting/IPC: [main/history.md](main/history.md),
  [renderer/history.md](renderer/history.md).
- View/sort registry behavior: [renderer/library-query-and-lists.md](renderer/library-query-and-lists.md).
- `PlaybackEngine` interface: [renderer/playback.md](renderer/playback.md).
- Settings defaults and normalization: [persistence.md](persistence.md) and
  [renderer/settings.md](renderer/settings.md).
- Preload/IPC surface: [main/lifecycle-and-ipc.md](main/lifecycle-and-ipc.md).
- Shortcut registry and Escape layers: [renderer/shortcuts.md](renderer/shortcuts.md).
- Session files and restore flow: [main/window-and-session.md](main/window-and-session.md).
- LyrixData files and favorites: [main/lyrixdata.md](main/lyrixdata.md),
  [renderer/favorites.md](renderer/favorites.md).
