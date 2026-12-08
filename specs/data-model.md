# Shared Data Model

**Purpose:** cross-process types, persisted-state shapes, and the identity rules for tracks and
albums.

**Owning source paths:** `src/shared/types.ts`, `src/shared/metadata.ts`,
`src/shared/appInfo.ts`, `src/main/ids.ts`.

**Last verified:** 2026-12-07 against LyriX 0.1.0.

**Related:** [TechnicalSpecs.md](TechnicalSpecs.md), [persistence.md](persistence.md),
[shared-lyric-core.md](shared-lyric-core.md), [main/lifecycle-and-ipc.md](main/lifecycle-and-ipc.md).

## Core types (`src/shared/types.ts`)

| Type | Fields / purpose |
| --- | --- |
| `Track` | `id`, `title`, `artist`, `album`, `albumArtist`, optional `artistNames` (derived split credit), `trackNumber`, `discNumber`, `year`, `duration`, `extras`, `quality`, `url` (`media://track/<id>`). |
| `Album` | `id`, `title`, `artist` (album artist), optional `albumArtistNames` (derived split credit), `year`, `coverUrl` (`media://cover/<id>`), `tracks`. |
| `CachedTrack` | Tag values plus `extras`, `quality`, `mtimeMs` and `size` for cache validation. |
| `TrackExtras` | Cached album-display subset: `genre`, `copyright`, `composer`, `label`, `catalogNumber`, and a nullable full `releaseDate` (`YYYY-MM-DD`). |
| `TrackQuality` | Cached audio facts: `codec`, `container`, `lossless`, `bitDepth`, `sampleRate`, `bitrate`, `channels`, `codecProfile`. |
| `TrackInfo` | On-demand inspector shape: `trackId`, `fileName`, readable `details`, full `format`, and sanitized `native` tag groups. |
| `LibraryCache` | `version`, `folder`, `tracks: Record<absolutePath, CachedTrack>`. |
| `UiState` | `lastView`, `sortByView`. |
| `Settings` | `UiState` + `lastFolder`, `volume`, `sidebarWidth`, `sidebarCollapsed`, `lyricPreference`, `translationEnabled`, `translationLanguage`, `shuffle`, `repeat`, `rescanOnStartup`. |
| `SettingsPatch` / `SettingsUpdateResult` | Page-write contract: a partial of the exposed fields, and `{ ok, settings }` or `{ ok: false, reason }` with `invalid`/`unavailable`. |
| `SettingsPageFieldId` | `"lyricPreference"` or `"rescanOnStartup"`; the fields accepted by `settings:update`. |
| `Sidebar width constants` | `SIDEBAR_MIN_WIDTH` (64), `SIDEBAR_DEFAULT_WIDTH` (246), `SIDEBAR_MAX_WIDTH` (360), shared by settings normalization and the renderer. |
| `ArtistSplitPolicy` | Data-driven credit rule: `enabled`, `separators`, `keepPrefixes`, `keepSuffixes`; defaults live in `src/shared/artistNames.ts` and main selects the active policy. |
| `RepeatMode` | `"off"`, `"all"`, or `"one"` (shared by settings and the renderer queue). |
| `QueueContext` | `kind` (`album`/`artist`/`tracks`/`search`/`favorites`/`recent`/`playlist`/`other`) and `label`; shared because the session serializes it. |
| `QueueOrigin` | `"context"`, `"playNext"`, or `"added"`. |
| `SessionQueueEntry` | `entryId`, `trackId`, `origin` (plain JSON; no paths). |
| `SessionQueueState` | `version: 1`, `entries`, `originalOrder`, `currentEntryId`, `context`. |
| `SessionPositionState` | `entryId`, `trackId`, `position` (finite, non-negative). |
| `RestoredSession` | `queue` plus `position | null` after main's folder/validation checks. |
| `MediaKeyAction` | `"playpause"`, `"next"`, `"previous"`, or `"stop"` for the shortcut fallback. |
| `LyrixDataStatus` | `state`, `writable`, `libraryId`, `message`; the renderer-facing LyrixData state. |
| `AppInfo` | `packaged`, `machineId`, and `lyrixData: { status: LyrixDataStatus, formatVersion }`; display-only About facts, no paths. |
| `FavoritesState` | `items: [{ trackId, addedAt }]` and `missing: [{ path, title, artist, album, addedAt }]`. |
| `FavoritesSetResult` | `{ ok: true, state }` or `{ ok: false, reason }` with `read-only`, `unavailable`, `newer-version`, or `invalid`. |
| `PlaylistSummary` / `PlaylistDetailView` | Renderer-safe playlist list/detail shapes (ids, names, statuses, counts, `coverTrackId` fallback, custom `coverUrl`, no paths). The array order is the persisted sidebar order. |
| `PlaylistsMutationResult` / `PlaylistCreateResult` / `PlaylistCoverResult` | `{ ok: true, ... }` or `{ ok: false, reason }` with `read-only`, `unavailable`, `newer-version`, `not-found`, or `invalid`; the cover result may also carry `canceled`. |
| `PlaylistReorderInput` | `{ id, toIndex }` for moving a playlist within the persisted sidebar order. |
| `HistoryItem` | `trackId`, `lastPlayedAt`, `playCount` after aggregation. |
| `HistoryRecordingState` | `enabled`, `status` (`off`/`recording`/`not-created`/`blocked`), and blocked `reason`. |
| `HistoryState` | `recent: HistoryItem[]` plus the recording state. |
| `HistorySetResult` | `{ ok: true, state }` or `{ ok: false, reason }`. |
| `PlaybackSettingsInput` | `shuffle: boolean`, `repeat: RepeatMode` for the playback-settings IPC. |
| `TranslationSettingsInput` | `enabled: boolean`, `language: string \| null` for the translation IPC. |
| `ScanProgress` | `scanned`, `total`. |
| `LibrarySnapshot` | `folderName`, `albums`. |
| `LyricPreference` | `"sidecar"` or `"embedded"` (global auto-selection default). |
| `LyricSourceKind` | `"embedded"` or `"sidecar"`. |
| `LyricSourceOption` | `id`, `kind`, `label`, `detail`, `available`, `text`, `variant`; ids are `"embedded"` or `"sidecar:<file name>"` (file name only). `variant` is the text between the base name and `.lrc` as written, or `null` for embedded and the exact sidecar. |
| `LyricSources` | `trackId`, ordered `options`, `savedChoice`, `savedTranslationChoice`, `preference`, `expectedSidecarName` (file name only). |
| `LibraryApi` | Typed preload surface (see [main/lifecycle-and-ipc.md](main/lifecycle-and-ipc.md)); includes `getSettings`, the validated `updateSettings(patch)` page write, and id-only `getTrackInfo(trackId)`. |

Queue implementation types (`QueueEntry`, `QueueSnapshot`) live in
`src/renderer/player/queue/types.ts`, which re-exports `QueueContext`, `QueueOrigin`, and
`RepeatMode` from `src/shared/types.ts`. The visible queue-panel row model and the context-menu
item/action types are renderer-local (`src/renderer/queue/queuePanelModel.ts`,
`src/renderer/menus/contextMenuModels.ts`). The reveal shape that crosses IPC is `trackId: string` in
and `boolean` out (`LibraryApi.revealTrack`); session IPC carries only id-based queue/position shapes,
favorites IPC carries only track ids plus main-derived missing metadata, and playlist IPC carries
playlist ids, item ids, track ids, and dialog results only. History IPC carries track ids and bounded
limits; timestamps are stamped in main. `TrackRef` and the LyrixData file shapes live in
`src/main/lyrixdata/` and never cross the bridge.

The metadata display types (`TrackExtras`, `TrackQuality`, `TrackInfo`, `TrackInfoDetails`,
`TrackInfoFormat`, `NativeTag`, and `NativeTagGroup`) live in `src/shared/metadata.ts`; their
display and cache rules are owned by [renderer/metadata.md](renderer/metadata.md).

The lyric document types (`LyricFormat`, `LyricDocument`, `LyricLine`, `LyricSegment`, and parse
options) live in [shared-lyric-core.md](shared-lyric-core.md); they are not duplicated here.

## Ids

Ids are 40-character lowercase SHA-1 hex strings:

- Track id = SHA-1 of the absolute file path.
- Album id = SHA-1 of `albumArtist + "\u0000" + album`.
- Both are validated with `/^[a-f0-9]{40}$/` before use.

`hashId(value)` in `src/main/ids.ts` returns the lowercase SHA-1 hex digest used by both rules. The
same 40-hex shape is re-checked by the IPC layer, the cover service, and the media protocol; those
call sites are described in their own specs and refer back to this contract.

## Where the model is produced

- Track/album objects are assembled in `src/main/library.ts` and `src/main/albums.ts`; album
  grouping and ordering are documented in [main/library-scanning.md](main/library-scanning.md).
- `LibrarySnapshot` is the only library shape that crosses to the renderer.
- Persisted `Settings` and `LibraryCache` fields are normalized/validated in `src/main/settings.ts`
  and `src/main/cache.ts`; see [persistence.md](persistence.md).
