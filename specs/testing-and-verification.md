# Testing and Verification

**Purpose:** the Vitest coverage map, fixtures, verification commands, and the pre-merge checklist.
This is the **only** file where volatile verification numbers (test counts, file counts) may appear.

**Owning source paths:** `tests/`, `package.json`.

**Last verified:** 2026-12-08 against LyriX 0.1.0.

**Related:** [TechnicalSpecs.md](TechnicalSpecs.md), [build-and-config.md](build-and-config.md),
[shared-lyric-core.md](shared-lyric-core.md), [persistence.md](persistence.md),
[renderer/metadata.md](renderer/metadata.md).

## Current verification status

| Command | Result |
| --- | --- |
| `npm run format:check` | Passes (Prettier, code and configuration only). |
| `npm run lint` | Passes (ESLint flat config, including type-aware TypeScript rules). |
| `npm run typecheck` | Passes (main/preload and renderer projects). |
| `npm test` | 873 tests pass across 94 files. |
| `npm run verify:fast` | Passes; runs `format:check`, lint, both typechecks, and the unit tests. |
| `npm run verify:strict` | Passes; runs the fast gate, build, Tier 1, and Tier 2. |
| `npm run build` | Passes; emits `build/main`, `build/preload`, `build/renderer`. |
| `npm run test:e2e` | Passes; 311 smoke checks, 11 multi-artist checks, and 80 format checks (Tier 1). |
| `npm run test:e2e:full` | Passes; 161 checks (Tier 2 regression). |
| `npm run test:e2e:visual` | Passes; 36 checks (Tier 3 visual). |
| `npm run dev` | Starts electron-vite and Electron. |

## Strategy

Tests use **Vitest** and target pure logic plus the DOM-free controller. They run in the Node
environment; nothing mocks Electron or the DOM. The tested modules either have no imports beyond
`node:*` and shared types, or keep their Electron access outside the tested functions.

A separate in-repo CDP suite (`tests/e2e/`) drives the built Electron app. It complements Vitest:
unit tests pin pure logic, while the E2E tiers verify the real main/preload/renderer wiring,
filesystem scanning, audio playback, and DOM behavior. The E2E tiers are not part of `npm test`.

`AGENTS.md` defines four change classes (Cosmetic, Logic, UI, Contract). The fast gate is required
for every class; the E2E tiers are selected by the class. This file owns the commands and expected
results for that matrix.

The non-E2E checks also run in CI on every pull request and on pushes to `main` and `dev`; the
workflow scope is owned by [build-and-config.md](build-and-config.md). Tier 1 also runs in the
separate `e2e` CI job on pull requests, pushes, and manual dispatch.

## Coverage map

| File | Coverage |
| --- | --- |
| `tests/albums.test.ts` | Grouping by album artist + album title; `albumArtist` used verbatim (the artist fallback happens in `tags.ts`); derived `albumArtistNames`; disc/track/title ordering; album title sorting; first non-null year; deterministic 40-hex ids and cover URLs; input array not reordered. |
| `tests/artistNames.test.ts` | Single/empty credits; comma and semicolon splitting; `The` prefix and `Jr`/`II` suffix guards; case-insensitive dedupe; disabled and custom separator policies; primary-credit helper. |
| `tests/cache.test.ts` | Empty/missing cache; malformed JSON; wrong version; invalid folder and tracks containers; malformed entries dropped individually; nullable track/disc/year fields; required extras/quality shapes; save/load round-trip. |
| `tests/tagExtras.test.ts` | Curated tag mapping, trimming/dedupe, blank filtering, caps, missing values, full release-date preference/fallback and invalid-date rejection. |
| `tests/audioFormats.test.ts` | Extension/MIME registry, case-insensitive paths, unknown extensions, all codec-gate accept/reject branches and null-codec fallback. |
| `tests/scannerFormats.test.ts` | Recursive collection of all supported extensions case-insensitively and exclusion of AIFF/AAC/OGA/WMA/text files. |
| `tests/tagFormats.test.ts` | Real MP3, Vorbis, Opus, AAC-in-M4A, and 16/24-bit/float WAV fixtures through `readTrackTags`; duration, album-artist fallback and quality; ALAC/Speex/ADPCM/AIFF rejected by the gate. |
| `tests/embeddedLyrics.test.ts` | Line-timed FLAC, MP3 USLT, Ogg Vorbis, Opus and MP4 `©lyr`; WAV returns null. |
| `tests/qualityFormat.test.ts` | Lossless/lossy format mapping, codec profiles, invalid numeric rejection, empty format. |
| `tests/qualityLabel.test.ts` | FLAC/MP3/Vorbis/Opus/AAC/WAV labels, approximate bitrate, AAC bit-depth suppression, channel labels, album agree/mixed/hidden rules. |
| `tests/copyrightText.test.ts` | Leading `(P)`/`(C)` case-insensitive normalization, already-correct symbols, mid-string preservation, trimming and blank input. |
| `tests/releaseDate.test.ts` | English `Month D, YYYY` release-date formatting; missing, partial and invalid dates. |
| `tests/albumMetadata.test.ts` | Genre/label/composer/catalog unions, first full release date, normalized standalone copyright line dedupe/order, four-credit cap, release row order, empty hiding. |
| `tests/trackInfoDetails.test.ts` | Common-detail mapping, comment joining, format facts, invalid values. |
| `tests/nativeTags.test.ts` | Group order, picture/lyric exclusion, primitive/array/text flattening, per-group caps, malformed input. |
| `tests/trackInfoModel.test.ts` | Track/Release/Audio order, empty-section hiding, duration/bitrate/lossless formatting, native group labels and omitted counts. |
| `tests/libraryMetadata.test.ts` | Cached extras/quality copied into the restored snapshot track; cached entries with unsupported codecs are dropped. |
| `tests/ids.test.ts` | Known SHA-1 digests; determinism; 40 lowercase hex characters; different inputs produce different ids. |
| `tests/json-file.test.ts` | Missing and malformed JSON fall back; valid JSON parses; atomic string and binary writes; parent-directory creation; overwrite; no temporary files left behind; pretty-printed JSON. |
| `tests/lyricChoices.test.ts` | Main-choice and translation round-trips; missing `translations` tolerance; tolerant reads (bad JSON, wrong version, malformed containers); invalid id rejection; independent 5000-entry caps and oldest eviction; existing choices surviving. |
| `tests/lyricSourceProviders.test.ts` | Canonical slot assembly; exact-sidecar id vs actual file name; variant ordering and extraction; provider failure isolation; saved-choice/preference/translation echo. |
| `tests/lyricSources.test.ts` | Saved vs auto selection; sidecar/embedded preference order; missing and unusable saved choices; variant fallback; custom usability predicate; nothing usable; translation saved/auto, language matching, single fallback, ambiguity, and primary exclusion. |
| `tests/lyrics.test.ts` | Both fixtures; format detection; metadata; word segments and agents; fractional timestamps; overlapping lines; gap behavior; offsets; warnings; sync helpers and progress clamps. |
| `tests/lyricsController.test.ts` | Auto vs saved selection; embedded/sidecar preference; unusable source skipping; manual switch without refetch; clearing a choice; preference recomputation; reload bypassing the cache; stale-response guard; LRU eviction; cached “none”; reset behavior; translation enable/disable, auto by language, saved choice, sticky language, ineligible saved translation, reload preservation, and stable derived-document identity. |
| `tests/sourceMenuModel.test.ts` | Trigger/auto/saved states; canonical row order; badges (format, line count, singers, warnings); disabled reasons; loading labels; preference options; empty-state hints with and without `expectedSidecarName`; translation status, switch/hint rules, auto row, hidden/disabled rows, language and alignment badges, quick-toggle states; pure keyboard wrap/skip/edge helpers with translation rows. |
| `tests/translationLabels.test.ts` | Language-tag detection; English `Intl.DisplayNames` labels; raw-variant fallback for invalid tags; sidecar example names with/without a sticky language. |
| `tests/translationText.test.ts` | Per-line translation lookup: missing key, missing entry, blank text, matching plain text. |
| `tests/sidecar.test.ts` | Exact/variant matching; case-insensitive names and extension; ignored names and directories; 1 MiB cap; UTF-8/UTF-16 BOM decoding; symlink skip where supported; unreadable directory. |
| `tests/query.test.ts` | `normalizeText`; every-word and order-independent search; substring matching; empty search; all three views and every sort key; unknown-sort fallback; collab albums grouped under every credited artist with shared counts; album search by track title; view/sort validators and defaults; Collection headings and scoped search copy. |
| `tests/appMenuModel.test.ts` | Application-menu order/separators, platform shortcut hints, disabled library actions while scanning/no folder, and the disabled updates placeholder. |
| `tests/appPageModel.test.ts` | Settings/About identity copy, About's missing eyebrow and updated audio-library description, and the page-kind guard. |
| `tests/aboutModel.test.ts` | About rows: lowercase plaintext version/build labels, status-dot tones for every state, install and library ID copy values, LyrixData format, lowercase field content, and missing-library-id fallback. |
| `tests/queue.test.ts` | Editable queue: start clamping, empty queue, advance/peek with repeat-one/all, shuffle on/off with injectable RNG, play-next/add ordering, remove/move/jump, clear/clear-upcoming, snapshot freezing/memoization/version, subscriptions, reconcile, and origins. |
| `tests/queuePanelModel.test.ts` | Queue-panel rows and sections, collapsed/expanded history, current/upcoming/history classification, counts/duration/context labels, empty text, singular/plural labels, album-lookup fallbacks, and drag/remove affordances. |
| `tests/dragReorder.test.ts` | Pointer row-gap rounding with scroll offset, upcoming-slot conversion, post-removal move destinations, drop-hole slots, per-row shift direction, keyboard move bounds, edge auto-scroll direction, and row-top offsets. |
| `tests/contextMenuModels.test.ts` | Exact track/album/artist/queue-row/current-track/playlist-row labels, `Track info…` placement on track/queue/playlist/current-track menus, pluralized queue counts, separators, payloads, play closures, album first-track reveal payload/disabled state, playlist remove/move payloads, and current-row disabled actions. |
| `tests/contextActions.test.ts` | Play vs queue dispatch, empty-queue play-next/add fallback, album/artist play/shuffle, album/track go-to-artist navigation (first credit, exact comma-name precedence), album reveal via the first track, track-info dispatch, missing navigation targets, reveal failure toast, queue-row jump/move/remove, and disabled-item no-ops. |
| `tests/toastMessages.test.ts` | Exact toast strings, single/multiple track messages, empty input, and title truncation. |
| `tests/revealPath.test.ts` | Strict path containment, sibling-prefix/traversal rejection, supported-audio extension requirement, and null root/file guards. |
| `tests/queueSession.test.ts` | Queue export/import round-trips, shuffled natural-order restore, vanished tracks/current, empty/malformed input, duplicate ids, and no reshuffle. |
| `tests/windowBounds.test.ts` | Default fallback, invalid saves, min-size clamp, sufficient/insufficient overlap, unplugged monitor recentering, and maximized pass-through. |
| `tests/sessionValidation.test.ts` | Queue/position validation, entry caps, id/label bounds, origins, current-entry membership, and position/entry matching. |
| `tests/sessionWritePolicy.test.ts` | First write, unchanged no-op, queue changes, position throttling, and immediate track-change writes. |
| `tests/sessionStore.test.ts` | Folder-mismatch discard, corrupt/wrong-version reads, independent queue/position payloads, invalid updates, and flush. |
| `tests/sessionTiming.test.ts` | Time-update interval and immediate pause/seek/track-change/flush reasons. |
| `tests/sessionController.test.ts` | No writeback before start, queue debounce, position throttling, track-change zero, flush, and the seek hook. |
| `tests/shortcutRegistry.test.ts` | Exact modifier matching, mod mapping, when/scopes, conflict detection, labels, and the typing/native-activation guard. |
| `tests/layerStack.test.ts` | Priority ordering, exactly-one close, closed-layer skipping, ties, and unregister. |
| `tests/overlayModel.test.ts` | Category grouping and platform-aware chord labels. |
| `tests/mediaSessionModel.test.ts` | Metadata/artwork URLs and Media Session action mapping including default seeks. |
| `tests/lyrixDataPaths.test.ts` | Portable path normalization, containment, exact/fingerprint resolution, relinking, duration tolerance, ambiguity and duplicates. |
| `tests/versionedStore.test.ts` | Versioned round trips, `.bak`, unknown-field preservation, newer versions, size cap, cleanup and write classification. |
| `tests/lyrixDataStore.test.ts` | No-create bind/read, first-write files, stable library id, error classes, retry, generation guard, ordering and symlink refusal. |
| `tests/favoritesStore.test.ts` | Idempotent add/remove, concurrent mutation ordering, external RMW, healing only on write, re-resolution, missing reporting and removal. |
| `tests/favoritesCap.test.ts` | 100,000-item cap without a write. |
| `tests/favoritesIpc.test.ts` | `favorites:set` shape/id/cap validation. |
| `tests/favoritesController.test.ts` | Optimistic add/remove, rollback, retry closure, external events, missing removal and toast strings. |
| `tests/favoritesQuery.test.ts` | Favorites view registry, Recently added default, sorts and search. |
| `tests/dataDisclaimerModel.test.ts` | Disclaimer messages/features and status-line Why variants. |
| `tests/scannerLyrixData.test.ts` | Root-level LyrixData is never scanned as music. |
| `tests/playTracker.test.ts` | Thresholds, pause/seek behavior, delta caps, once-per-instance counting, duplicate-entry identity, repeat restarts, changes/failures and restored sessions. |
| `tests/historyLog.test.ts` | JSONL round trips, partial/unknown/malformed lines, relink aggregation, ordering and limits. |
| `tests/historyStore.test.ts` | Off means no create/write, opt-in creation, appends and the 5 s guard, clear, unknown-field flag preservation, blocked append and tail cap. |
| `tests/historyIpc.test.ts` | History get/record/recording validation and the default flag helper. |
| `tests/historyController.test.ts` | Passive recording, quiet once-only blocked toasts, explicit action disclaimer routing and state application. |
| `tests/historyModels.test.ts` | Relative time/play meta, status/empty text and quiet blocked messages. |
| `tests/recentQuery.test.ts` | Recent view registry, Last played/Most played ordering, search and missing tracks. |
| `tests/queueContext.test.ts` | Favorites/recent queue context labels. |
| `tests/transportDecisions.test.ts` | Ended (stop/play/restart), previous (>3 s restart), failure cap, and repeat-mode cycling. |
| `tests/artistTracks.test.ts` | Artist playback order: album year then title (unknown last), disc then track then title, missing disc as one, input not reordered. |
| `tests/range.test.ts` | `start-end`, open-ended, and suffix ranges; end beyond file size; suffix larger than the file; start beyond file size; malformed and multiple ranges; zero-size files; non-safe integers. |
| `tests/navigationHistory.test.ts` | Initial entry; push/back/forward; forward-entry truncation on push; identical-push ignored; replace current; 100-entry cap; reset; pruning invalid detail entries; empty/edge states. |
| `tests/navRegistry.test.ts` | Unique item ids; every `viewId` exists in the view registry; generated Ctrl/Cmd+1…N ids, keys, and labels; no conflicts with the default shortcut table on either platform. |
| `tests/navModel.test.ts` | One Library section containing every view; active sidebar item for every view and detail parent; `aria-current` only on the active item; badge passthrough and omission for zero/unknown; collapsed passthrough; generated shortcut labels; playlist plus/upload section-action icons; playlist thumbnail precedence (custom cover, resolver fallback, icon). |
| `tests/scrollRestore.test.ts` | Clamped scroll target for normal, negative, oversized, non-scrolling, and invalid metrics. |
| `tests/mouseNavigation.test.ts` | Mouse side buttons 3/4 map to back/forward; other buttons are ignored. |
| `tests/playlistsStore.test.ts` | Playlist path validation; lazy directory creation; main+.bak delete; create/default names/rename/delete; new-playlist-top sidebar order, move persistence, and reload; duplicate adds and insertion index; remove by itemId; move edges; missing fingerprint rows; re-resolution and library switch; external RMW/unknown fields; relink healing on the next write; newer-version read-only; unreadable-file skip count; missing removal requires an index; portable cover write/version/URL, replace, remove, delete-with-playlist, malformed-stamp ignore, and invalid-version/empty-bytes rejection. |
| `tests/m3u8.test.ts` | Writer BOM/EXT tags, relative/absolute path fallback, forward slashes, skipped missing count; parser BOM/CRLF/comments/backslashes/file URLs/commas/playlist/limits. |
| `tests/m3u8Resolve.test.ts` | Directory and root resolution, unique/ambiguous suffix, fingerprint duration fallback, cross-root import, unmatched reporting. |
| `tests/playlistsController.test.ts` | Optimistic sidebar reorder and item reorder/remove rollback and retry, disclaimer routing, library-change reload/clear, cover picker success/cancel/invalid handling, and cover-removal toast. |
| `tests/playlistCover.test.ts` | JPEG/PNG source-name guards, center-crop math for landscape/portrait/square, invalid dimensions, and the 512 px target. |
| `tests/playlistName.test.ts` | Name trim/length/control rules, default Untitled naming, playlist/item id patterns. |
| `tests/playlistPickerModel.test.ts` | New row order, natural filter, missing meta. |
| `tests/playlistModels.test.ts` | Playlist row status/missing/search/summary/cover precedence and fallback, cover menu enablement, status-line read-only, queue/album/artist id conversions. |
| `tests/detailKinds.test.ts` | Playlist detail-kind registration and id validation. |
| `tests/segmentGroups.test.ts` | Syllable grouping; `spaceAfter` boundaries; trailing final group; empty input. |
| `tests/settings.test.ts` | Volume clamping; missing/malformed files; invalid fields; empty sort values dropped; folder, view, sidebar-width clamp/legacy-collapsed fallback, sidebar-collapsed, lyric-preference, translation, shuffle, repeat, and rescan-on-startup fallbacks; save normalization. Documents that unknown view and sort keys currently pass through main-side normalization and are validated by the renderer. |
| `tests/settingsSchema.test.ts` | Page-field defaults/apply modes, strict lyric-preference and boolean parsing, known patches, and rejection of unknown keys/wrong containers/invalid values. |
| `tests/settingsPageModel.test.ts` | Library/Lyrics section order, row fields, toggle/radio controls, and next-launch/Auto descriptions. |
| `tests/settingsController.test.ts` | Load caching, successful update/apply, rejected update rollback, slow-load revision guard, and IPC-throw handling. |
| `tests/startupPolicy.test.ts` | Refresh-on-startup decision for the setting, matching/empty/mismatched cache, and no folder. |
| `tests/sidebarResize.test.ts` | Width clamping, compact threshold, release snapping, and keyboard Home/End/arrow stepping for the resizable sidebar. |
| `tests/translation.test.ts` | Time matching within/outside tolerance; equal-count index fallback; partial/none; missing and extra lines; blank and music-note lines; duet timestamps; untimed documents; custom options; non-mutating attachment with merged translations. |

Tests that pin behavior which conflicts with a stated invariant are marked with an inline comment
rather than changing production code.

## Fixtures

Unit fixtures:

- `tests/fixtures/LineByLine.txt` — line-timed LRC.
- `tests/fixtures/TimedWordByWord.txt` — enhanced LRC with singer labels and overlapping lines.

E2E fixtures (committed and canonical):

- `tests/e2e/fixtures/lyrics/` — one album with 20 FLAC tracks: line-timed (`01 - Lyric Test`),
  word-timed (`02 - Word Test`), untimed plain text (`03 - Plain Test`), missing lyrics
  (`04 - No Lyrics`), 16 filler tracks, and an album `cover.jpg`. All tracks carry a shared
  genre/label/catalog/composer, a `(C) 2025` copyright, and `2024-11-13` date; the first track also
  carries a `(P) 2026` copyright, ISRC, BPM, and comment so the footer and inspector exercise symbol
  normalization, full-date formatting, raw-tag preservation, and real multi-value data.
- `tests/e2e/fixtures/library/` — 5 albums across 7 `.flac` files: a shared album by two album
  artists, an embedded cover, a folder `cover.jpg`, an album without art, an untagged track, and
  one intentionally corrupt file.
- `tests/e2e/fixtures/formats/` — one mixed album with eight playable tracks (FLAC, MP3, Ogg Vorbis,
  Opus, AAC-in-M4A, 16-bit WAV, 24-bit WAV, and 32-bit-float WAV), embedded MP3/M4A covers, line-timed
  embedded lyrics on every format except WAV, and four negative controls that must be skipped: ALAC
  M4A, Speex Ogg, ADPCM WAV, and AIFF. Tags share the album artist and album so WAV's missing
  album-artist tag still groups correctly.

`npm run fixtures:e2e` regenerates all three trees with ffmpeg. ffmpeg is needed only for
regeneration; the suites read the committed files. The full suite creates 600 temporary copies at
runtime for the virtualization/rescan checks and does not commit them. A 100-track mixed scan of the
format fixtures measured roughly 210 ms cold and 6 ms warm on the development machine; this is a
regression reference, not a pass/fail threshold.

## End-to-end suites

Three tiers drive the built app through raw Chrome DevTools Protocol (CDP). They use Node's built-in
`WebSocket` and `fetch`, so they add no runtime dependency. None of them are part of `npm test`.

| Tier | Command | Scope | When to run |
| --- | --- | --- | --- |
| 1 - smoke | `npm run test:e2e` | Scan, album open, playback, mixed-format scan, per-format playback/midpoint seek/quality/cover/lyrics, unsupported-format exclusion, album quality header, shared track/playlist list headers and clock icons, inset rounded row hover/current surfaces with header clearance, heart-before-time order with an inset duration, album-link text-sized hitbox, track-row artist/album links, album-header artist links, playlist bare icon-only More, playlist inline-name commit on blur and navigation, playlist sidebar drag order in expanded and collapsed modes with new playlists first, playlist search placeholder and label, Now Playing album/artist hover, shared list-header/post-rule gap, formatted release date above the normalized copyright block and release rows, Now Playing quality, Track info via context menu and the `i` toggle, player-bar current-track Track info, vertically centered transport controls with optical offsets for the skip/play glyphs and centered pause bars, stable seek timeline across track changes, player-card hover/hitbox, seek-bar drag preview/commit, shared queue/playlist drag pickup/settle, lineless track lists, queue header/count cleanup, shared floating-window chrome, shuffle/repeat controls, queue panel/drag/context menus + icon-only header actions + Escape priority, album-card menu Go to artist, favorites not-created/ready states, first-write LyrixData files, Favorites view/empty state, heart removal, F shortcut, queue hearts, history off/opt-in, counted play append, Recent view/meta, immediate Recent highlight on playback, recent queue context, Clear confirmation, shortcuts overlay + Escape layering, Media Session metadata/state, line/word/plain lyrics, missing lyrics, line seek, live track changes, Now Playing open/close, search/view/scroll preservation, console cleanliness. | Required for UI and Contract changes. Not for Cosmetic or Logic changes. |
| 2 — full | `npm run test:e2e:full` | Startup and cached settings, library metadata, transport wiring, volume persistence, rescan, relaunch, views/search/sort, virtualization with 600 tracks, renderer health. | Required for Contract changes. Not for UI, Logic, or Cosmetic changes. |
| 3 — visual | `npm run test:e2e:visual` | Three-color word highlighting (white unsung current words, grey inactive, coral sweep/marker, coral retained on sung syllables), close/reopen stale-progress regression, active-line sharpness, neutral gray Now Playing info toggle, mono smoke quality line, player-bar button colors/sizes/icons, optical offsets for the skip/play glyphs with centered pause bars, neutral shuffle/repeat states, and the mist play button. | Required when appearance changed and the visual suite covers the area; otherwise use a screenshot or manual eyeball. |

Each `test:e2e*` script runs `npm run build` first; the `e2e:*` scripts assume the current `build/`.
The harness layout is:

- `tests/e2e/main.cjs` — test-only entry point. The harness passes `--user-data-dir`, and the entry
  point sets Electron's `userData` before loading the main entry from `package.json`, so the
  single-instance lock, profile, and cached state are isolated from the developer's app.
- `tests/e2e/lib/` — CDP client, app launch/stop, DOM actions and state snapshots, and the shared
  PASS/FAIL runner with failure artifacts.
- `tests/e2e/smoke.mjs` - Tier 1. Native file/folder dialogs are not driveable over CDP, so the
  playlist-cover checks seed the portable JSON stamp and JPEG, then rescan to exercise the sidebar,
  app bar, media route, and removal fallback. Sidebar chrome checks move Back/Forward into the
  sidebar, drive the separator with Home/End/arrows and a pointer drag across the compact threshold,
  assert the compact rail hides the top row/nav, and confirm the width round-trips through settings.
  Playlist section-action checks assert the plus and upload buttons are icon-only with accessible
  labels, while the rest of the smoke flow covers the actual New/Import behavior through the picker
  and import modal. Sidebar icon checks assert the expanded Library rows are text-only, the compact
  rail restores the nav icons, and reopening hides them again. Track-list checks assert the sticky
  Title/Artist/Album/heart/clock header exists in Tracks, Favorites, and Recently played, that
  Recently played keeps its meta column between the album and the heart, that the playlist list has
  the same aligned header and clock, that the first row's hover/current surface matches the header
  rule inset, is rounded, and clears the rule, that the heart sits between the last text column and
  an inset duration, that the album link's hover hitbox stops at its text, that artist/album cells
  navigate to their detail pages, that the album header artist is a link, and that the playlist More
  action is a bare icon-only three-dot button. Playlist-name
  checks assert blur commits the draft, an invalid blur is discarded, and switching playlists flushes
  the previous draft before the next detail renders. Playlist sidebar-order checks assert a new
  playlist is first in both the sidebar and main summaries, then drag the first row to the end in the
  expanded sidebar and the compact rail, checking the shared ghost/source/shift visuals, that
  playlist thumbnails are not native drag sources, and the
  persisted order after each drop. Playlist search-copy checks assert `Search this playlist...` and
  the matching `Search this playlist` label while the detail is open. Now Playing hover checks
  assert both album and artist links turn coral with no underline.
  App-bar checks verify the menu trigger, brand/status, and centered scoped search live in one
  drag-region bar; per-view checks verify the Library eyebrow, Library title, and
  search placeholder, the sort menu's radio state, rescan and keyboard shortcuts through the
  application menu, and Settings/About opening as centered floating dialogs with focus/backdrop and
  closing through Escape or their close button. The app-menu footer check asserts it shows only the
  app version. About checks assert no redundant Lyrix eyebrow, the updated audio-library
  description, left-aligned plaintext lowercase rows, one mono font for labels and values, the UID
  ash color for every field value with distinct smoke labels, no tag chips, icon-only Copy controls,
  and a status dot whose color matches the LyrixData state. Settings checks open the modal, assert the Library/Lyrics sections and
  toggle/radio controls, verify startup-refresh and preferred-source writes survive close/reopen,
  and drive a temporary sidecar plus embedded source through both Settings→source-menu and
  source-menu→Settings preference changes. Metadata checks open the fixture album and assert the
  mono `FLAC · 16-bit / 44.1 kHz` header summary, the shared `#`/`Title`/clock `.list-header` at its
  30px height and consistent label-to-rule gap, an 8px gap before the first row, the
  Genre/Label/Composer/Catalog # release rows, a formatted `November 13, 2024` date with a 14px
  gap above both distinct copyright lines, and no visible `RELEASE` heading or separator. They
  verify `(P)`/`(C)` display as `℗`/`©` while the native `COPYRIGHT` tag stays raw, and Track info
  keeps the raw `2024-11-13` date.
  They play the first track, assert the Now Playing
  `FLAC · 16-bit / 44.1 kHz · Stereo` line, open Track info from both a track context menu and the
  `i` toggle, and verify Track/Release/Audio/native rows (composer, BPM, copyright, ISRC, format,
  bit depth, sample rate, filename, `COMPOSER`), lyric/picture exclusion, no filesystem path,
  `aria-expanded` sync, and Escape restoring focus without closing Now Playing. Player-bar checks
  assert the floating three-region layout: queue toggle in the right block, exactly five transport
  buttons vertically centered between the bar top and seek line, optical offsets for the skip/play
  glyphs with centered pause bars, the
  time/seek/duration progress row, the 44px cover, and the heart + chevron action group beside the
  track text. A track-change check observes the seek element while advancing and asserts it never
  becomes disabled or collapses to a zero maximum. Player-card checks assert the card hugs its
  content, the title hitbox does not stretch
  with a longer artist credit, clicking the empty bar space leaves Now Playing closed, and hover adds
  the obsidian card highlight while each credit only turns coral when itself hovered, without
  underline. Seek-bar checks drag while paused, assert the fill and label preview without moving
  `audio.currentTime`, then release and assert the seek and the paused bar state stay in sync.
  Drag checks cover the queue, playlist, and sidebar playlist section: the fixed clone renders above the queue panel, the
  source row hides, neighbouring rows shift, no insertion line is present, and the clone settles into
  the drop slot before it is removed. Lineless-list checks assert the track, album, and playlist rows
  have no bottom border while the track header, album info, and playlist header each keep an inset top
  rule; the queue header/count checks assert no divider below the queue header and no count beside
  `Now playing`. Floating-window checks open Settings, About, and Keyboard shortcuts and assert all
  three use `modal`, the shared blurred `.modal__backdrop`, a borderless panel, the 1px header rule,
  and z 80; the shortcut check also asserts the scroll body reserves a stable gutter with a 14px
  header gap and 12px right padding.
  Responsive checks at 900/760/620px assert the bar stays one 78px row, volume hides
  first, the right block hides at 760px, and the card/center never overlap or overflow. The Now Playing checks toggle the overlay from the card/chevron, verify the header owns
  Close + Translation + source controls on one row, confirm the duplicate heart is gone, and verify
  the track title opens the album instead.
- `tests/e2e/artists.mjs` - Tier 1 companion. Seeds a v3 `library-cache.json` (including empty
  extras and FLAC quality) with patched multi-artist credits and disables startup refresh so the
  patch is authoritative, then checks split artist rows/counts, collab albums under both artists,
  the full display credit, per-name Now Playing/player-bar/track-row links, and first-credit
  `Go to artist`.
- `tests/e2e/full/index.mjs` — Tier 2 orchestrator; `library.mjs`, `playback.mjs`, and `views.mjs`
  hold the domain checks.
- `tests/e2e/full/visual.mjs` — Tier 3.
- `tests/e2e/fixtures/generate.mjs` — fixture regeneration.

The harness launches Electron with `--remote-debugging-port=0`, reads the port from
`DevToolsActivePort` in the isolated `userData` directory, and seeds `settings.json` with
`lastFolder` so no native folder dialog is needed. Fixtures are copied into the OS temp directory
and never scanned in place. Temp roots are canonicalized with `fs.realpath` so seeded cache paths
match the app's realpath-normalized folder. Prerequisites are Node 22+ and a graphical desktop
session; fixture regeneration additionally needs ffmpeg on `PATH`.

On failure, the suites keep the temp root and print its path. `<tempRoot>/artifacts/` contains
`failure.png`, `renderer-console.log`, `app.log`, `state.json`, and `failures.json` when available.
Set `LYRIX_E2E_KEEP=1` to keep artifacts after a passing run too.

## Commands

Run the unit/integration suite with:

```bash
npm test
```

Format code and configuration with:

```bash
npm run format
```

Check formatting without writing with:

```bash
npm run format:check
```

Lint the repository with:

```bash
npm run lint
```

Type-check both projects with:

```bash
npm run typecheck
```

Run the fast gate (every change) with:

```bash
npm run verify:fast
```

Run the full gate (Contract changes) with:

```bash
npm run verify:strict
```

Run the end-to-end tiers individually with:

```bash
npm run test:e2e          # Tier 1: UI and Contract changes
npm run test:e2e:full     # Tier 2: Contract changes
npm run test:e2e:visual   # Tier 3: appearance changes covered by the visual suite
```

The `e2e:smoke`, `e2e:full`, and `e2e:visual` scripts run against the current `build/`. Use them
after one `npm run build` when running more than one tier.

Regenerate the committed E2E fixtures (requires ffmpeg) with:

```bash
npm run fixtures:e2e
```

## Verification checklist

Every change runs the fast gate:

```bash
npm run verify:fast
```

Then run the row that matches the change class in `AGENTS.md`:

```bash
# Cosmetic: visual suite covers the area; otherwise screenshot or eyeball
npm run test:e2e:visual

# Logic
npm run build

# UI
npm run test:e2e
npm run test:e2e:visual   # when appearance changed

# Contract: verify:strict includes the fast gate
npm run verify:strict
npm run test:e2e:visual   # when UI changed
```

Expected:

- `verify:fast` passes: Prettier reports no code or configuration changes, ESLint has no errors or
  warnings, both TypeScript projects pass, and all Vitest files pass.
- The class row passes. `test:e2e` and `test:e2e:full` pass for the tiers they run.
- `verify:strict` passes for Contract changes: fast gate, build, Tier 1, and Tier 2.
- `test:e2e:visual` passes when appearance changed and the visual suite covers the area.
- `test:e2e:full` includes a real process restart: the queue/context/current track and paused
  position are restored and never autoplay.
- Manual checks are limited to surfaces the CDP suites cannot drive.

## Release and manual checklist

Run these before a release, or when the change touches the surface:

- Lyrics still load for line, word, and plain fixtures; missing lyrics shows the empty state.
- Media keys and the Windows media overlay cannot be driven by the CDP suites. Check by hand with dev
  or a packaged build: play a track, then use the keyboard media keys and the Windows media flyout
  while LyriX is unfocused. If either does not respond, flip `MEDIA_KEY_MODE` in
  `src/shared/mediaKeys.ts` to `global-shortcuts` and repeat (only one route is active at a time).
- Window state resumes bounds/maximized state between launches; a second launch focuses the existing
  window instead of starting another process.
- Favorites: opening/scanning/browsing a library creates nothing; the first heart creates
  `LyrixData` with README/library/favorites; favorites survive a relaunch; missing refs appear under
  the Favorites view after moving a file; a read-only/unavailable library shows the disclaimer.
- History: recording is off by default and creates nothing; enabling it writes the library flag;
  a counted play appends one line; Recent shows counts/relative time; Clear empties only
  `history.jsonl`; blocking recording shows one quiet toast or the explicit disclaimer.
- Shuffle and repeat toggle their labels/active states and survive a relaunch.
- The Queue button and `Q` toggle the panel; opening a context menu then pressing Escape closes the
  menu before the queue panel.
- Now Playing open/close preserves search, view, and scroll.
