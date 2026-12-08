# Persistence and On-Disk Layout

**Purpose:** every file LyriX writes under Electron `userData`, its format, validation rules, and the
atomic-write helpers shared by all stores.

**Owning source paths:** `src/main/cache.ts`, `src/main/settings.ts`, `src/main/lyrics/choices.ts`,
`src/main/json-file.ts`, `src/main/windowState.ts`, `src/main/sessionStore.ts`,
`src/main/lyrixdata/`.

**Last verified:** 2026-12-07 against LyriX 0.1.0.

**Related:** [TechnicalSpecs.md](TechnicalSpecs.md) (invariants 6 and 8),
[data-model.md](data-model.md), [main/library-scanning.md](main/library-scanning.md),
[main/covers-and-media.md](main/covers-and-media.md), [main/lifecycle-and-ipc.md](main/lifecycle-and-ipc.md).

## On-disk layout

All paths are under Electron `userData`.

| Path | Contents | Write strategy |
| --- | --- | --- |
| `settings.json` | `lastFolder`, `volume`, `sidebarWidth`, `sidebarCollapsed`, `lastView`, `sortByView`, `lyricPreference`, `translationEnabled`, `translationLanguage`, `shuffle`, `repeat`, `rescanOnStartup`. | Normalized, atomic. |
| `library-cache.json` | Version 3, folder, per-path tag entries with `mtimeMs`/`size`, curated `extras` (including a full `releaseDate`), and audio `quality`. | Validated, atomic. |
| `lyric-choices.json` | Version 1 plus `tracks` and optional `translations`: `Record<trackId, sourceId>`. | Validated, atomic, capped at 5000 entries per map. |
| `window-state.json` | Version 1, normal bounds `{ x, y, width, height }`, maximized flag. | Debounced 500 ms, atomic, flushed on close. |
| `session-queue.json` | Version 1, library folder, and the exported queue state (entries by track id, natural order, current entry, context). | Validated, atomic, change-driven. |
| `session-position.json` | Version 1, library folder, and `{ entryId, trackId, position }` for the current entry. | Validated, atomic, throttled to 1 s. |
| `machine-id.json` | `{ machineId }`, a random UUID created once for `writtenBy` stamps. | Atomic. |
| `<library>/LyrixData/README.txt` | Portable user note. | Created on first write only. |
| `<library>/LyrixData/library.json` | Version 1, stable `libraryId`, `createdAt`, optional `historyRecording` and `playlistOrder`, `writtenBy`. | Atomic, `.bak`, unknown fields kept. |
| `<library>/LyrixData/favorites.json` | Version 1, `items: [{ ref, addedAt }]`, `writtenBy`. | Atomic, `.bak`, unknown fields kept. |
| `<library>/LyrixData/history.jsonl` | One `{ v, ref, at, m }` JSON object per line, append-only; `library.json` carries `historyRecording`. | Append-only; atomically replaced only by Clear history. |
| `<library>/LyrixData/playlists/<id>.json` | Version 1 playlist; see [main/playlists.md](main/playlists.md). | Atomic, `.bak`, unknown fields kept. |
| `<library>/LyrixData/playlists/<id>.jpg` | Optional 512 px custom playlist cover. | Atomic replace; deleted with the playlist. |
| `covers/<albumId>.jpg` | Full cover JPEG. Dimensions and quality are owned by [main/covers-and-media.md](main/covers-and-media.md). | Atomic. |
| `covers/<albumId>-small.jpg` | Small cover JPEG, generated from the full cover. Dimensions are owned by [main/covers-and-media.md](main/covers-and-media.md). | Atomic. |

The cache is keyed by absolute path. Entries are reused only when both `mtimeMs` and `size` match;
otherwise tags are re-read. Files that no longer exist are naturally dropped because a scan rebuilds
the entry map from the current directory walk.

Sidecar `.lrc` files are user-owned inputs and are never written by LyriX. Per-track source and
translation choices are independent of the library cache, so they survive rescans and
path-preserving tag updates. A missing `translations` map is equivalent to an empty one.

## Machine-local vs library-resident data

| Machine-local (`userData`) | Library-resident (`<library>/LyrixData`) |
| --- | --- |
| settings, window state, resume session, lyric/translation choices, tag cache, covers, `machine-id.json` | `README.txt`, `library.json`, `favorites.json`, `history.jsonl`, `playlists/<id>.json`, `playlists/<id>.jpg` |

Only LyrixData follows the library across disks and mounts, and LyriX writes there only during an
explicit write (favorites, history after opt-in, a playlist/import, or a sidebar playlist order
change). Opening, scanning, and
browsing a library never creates it. Playlist files, limits, and M3U8 export rules are owned by
[main/playlists.md](main/playlists.md). The write invariant and file formats are owned by
[main/lyrixdata.md](main/lyrixdata.md) and [main/history.md](main/history.md); invariant 13 in
[TechnicalSpecs.md](TechnicalSpecs.md) states the rule, including the user-initiated M3U8 export
exception. History grows by about 200 bytes per play and is read from its last 10 MB;
compaction/rotation is out of scope.

Window state and both session files are machine-local: they are never stored in the music library,
and the session only contains track ids (never paths). Their validation and restore rules are owned
by [main/window-and-session.md](main/window-and-session.md).

## Library cache (`src/main/cache.ts`)

- Schema version `3`.
- `loadLibraryCache` validates the version, folder type, and every entry; malformed entries are
  dropped individually. Invalid top-level data yields an empty cache.
- A v3 entry requires both `extras` (string arrays, nullable copyright, nullable full
  `releaseDate`) and `quality` (nullable codec/container/profile, boolean lossless, and finite
  nullable numerics). A version mismatch drops the cache; because the restored cache is then empty,
  the startup policy still refreshes even when `rescanOnStartup` is off. Upgrading therefore performs
  exactly one full rescan.
- `saveLibraryCache` writes atomically.
- `CachedTrack` field meanings and the `LibraryCache` shape are in [data-model.md](data-model.md).

## Settings (`src/main/settings.ts`)

Defaults:

- `lastFolder: null`
- `volume: 1`
- `sidebarWidth: 246` (clamped 64–360)
- `sidebarCollapsed: false` (kept in sync as `sidebarWidth <= 64` for older builds)
- `lastView: 'albums'`
- `sortByView: {}`
- `lyricPreference: 'sidecar'`
- `translationEnabled: false`
- `translationLanguage: null`
- `shuffle: false`
- `repeat: 'off'`
- `rescanOnStartup: true`

Normalization rules:

- `clampVolume` keeps `[0, 1]` and replaces non-finite values with `1`.
- `normalizeSidebarWidth` clamps `[64, 360]` and rounds; a missing width derives from the legacy
  `sidebarCollapsed` boolean (64 or 246).
- `normalizeSidebarCollapsed` returns true only for the boolean `true`.
- `normalizeUiState` keeps only string view names and non-empty string sort values.
- `normalizeTranslationLanguage` accepts only `/^[A-Za-z0-9_-]{1,32}$/`; anything else becomes `null`.
- `translationEnabled` is true only for the boolean `true`.
- `normalizeShuffle` returns true only for the boolean `true`.
- `normalizeRepeat` accepts only `"all"` or `"one"`; anything else becomes `"off"`.
- `normalizeRescanOnStartup` accepts only a boolean; invalid or missing values become `true`.
- `normalize` validates the folder string, clamps volume, merges normalized UI state, clamps the
  sidebar width (deriving it from the legacy collapsed flag when absent and writing the flag back as
  `width <= 64`), validates the lyric preference, normalizes both translation fields, normalizes
  shuffle/repeat, and defaults `rescanOnStartup` to on.
- Reads use `readJsonFile`; writes use `writeJsonAtomic` with normalization.
- The Settings page writes through the strict shared schema (`src/shared/settingsSchema.ts`) and
  `settings:update`; the settings IPC handlers serialize their writes so concurrent toggles cannot
  overwrite each other with stale snapshots. Details: [renderer/settings.md](renderer/settings.md).

Unknown view and sort keys currently pass through main-side normalization and are validated by the
renderer ([renderer/library-query-and-lists.md](renderer/library-query-and-lists.md)); the test that
pins this behavior is listed in [testing-and-verification.md](testing-and-verification.md). The
sidebar width is written through `settings:set-sidebar-width` (which also refreshes the legacy
collapsed flag) and read back with the rest of `Settings`.

The artist-split rule is not a persisted setting yet: main uses the shared default policy in
`src/shared/artistNames.ts` through `src/main/artistSplitPolicy.ts`. A future settings row should map
its choices to that policy and rebuild the snapshot; no cache migration is needed.

## Lyric choice store (`src/main/lyrics/choices.ts`)

`LyricChoiceStore` for `userData/lyric-choices.json`.

- Shape: `{ version: 1, tracks: Record<trackId, sourceId>, translations?: Record<trackId, sourceId> }`.
- A missing `translations` map is treated as empty; existing `tracks` choices survive.
- Tolerant read: bad JSON, wrong version, or malformed containers become empty maps.
- Source ids must be `embedded` or `sidecar:` followed by a file name with no path separators, at
  most 255 characters. Invalid ids are ignored.
- Writes atomically and caps each map independently at 5000 entries by dropping the oldest.
- API: `get`, `set`, `clear`, `getTranslation`, `setTranslation`, `clearTranslation`.

The provider side that produces these ids is documented in [main/lyric-sources.md](main/lyric-sources.md).
The renderer side that persists and consumes them is documented in
[renderer/lyrics-controller.md](renderer/lyrics-controller.md).

## Atomic JSON helpers (`src/main/json-file.ts`)

- `hashId(value)` → lowercase SHA-1 hex lives in `src/main/ids.ts`; see [data-model.md](data-model.md).
- `readJsonFile(path, fallback)` returns the fallback on any read/parse error and only logs non-ENOENT
  failures.
- `writeFileAtomic(path, data)` writes a temp file in the same directory, renames it into place, and
  removes the temp file on failure.
- `writeJsonAtomic` writes pretty-printed JSON via the same path.

These helpers implement invariant 6 in [TechnicalSpecs.md](TechnicalSpecs.md). Covers use the same
atomic-write path when materializing JPEGs; see [main/covers-and-media.md](main/covers-and-media.md).
