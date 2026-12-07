# Known Limitations and Non-Goals

**Purpose:** current scope boundaries and deliberate omissions, so an agent does not “fix” something
that is intentionally out of scope.

**Owning source paths:** cross-cutting; see linked specs for the implemented behavior.

**Last verified:** 2026-12-07 against LyriX 0.1.0.

**Related:** [TechnicalSpecs.md](TechnicalSpecs.md), [shared-lyric-core.md](shared-lyric-core.md),
[main/lyric-sources.md](main/lyric-sources.md), [renderer/lyrics-controller.md](renderer/lyrics-controller.md),
[renderer/queue-panel.md](renderer/queue-panel.md),
[renderer/context-menu-and-toasts.md](renderer/context-menu-and-toasts.md),
[build-and-config.md](build-and-config.md).

## Non-goals (current scope)

Gapless playback, crossfade, queue undo, queue multi-select, context-menu submenus, dragging tracks
from the library into the queue, user-configurable shortcut overrides, mute,
tray/mini-player, system-wide shortcuts other than media keys, per-track position memory, autoplay on
launch, smart/auto playlists, playlist folders, playlist sharing, multi-select
inside a playlist, playlist undo, dragging library tracks directly into a playlist, duplicate
detection in playlists, a playlists overview page, album-level favorites, per-entry history removal,
statistics pages, scrobbling, history compaction/rotation, merging history across devices,
multi-library switching, shared-drive locking, a portable scan index, fuzzy search, search history,
filters, artist images, genre browsing/filtering/search, grid/artist virtualization, online lyric or
translation lookup, singer-specific styling, translation editing, swapping original/translation,
side-by-side translation layout, word-level translation timing, per-language fonts, translation
keyboard shortcuts, TTML, tag editing, packaging.

## Limitations

- Lyric line ends are estimated when the file does not provide them (capped at 10 s; final line 5 s).
- Word-level progress exists only for enhanced LRC with inline markers.
- Singer labels (`v1:`) are parsed into `agent` and exposed as `data-agent`, but not styled or shown
  as separate voices.
- Translations are aligned and attached to lyric lines (time/index/partial/none) and rendered as
  plain line-level text under each line, chosen through the Translation section or the quick toggle.
  There is no translation editing/writing, no word-level translation timing, no swapping of
  original/translation, no side-by-side layout, no per-language fonts, no translation keyboard
  shortcut, and no online translation lookup. TTML is typed/reserved but not parsed.
- Plain lyrics are static: no highlighting and no click-to-seek.
- Sidecars are limited to the track's own directory and the `<base>.lrc` / `<base>.<variant>.lrc`
  names. The size cap, symlink/directory skips, and accepted encodings are owned by
  [main/lyric-sources.md](main/lyric-sources.md).
- No online lookup, lyric editing, sidecar writing, or tag writing.
- History is append-only and read from its last 10 MB; there is no compaction, rotation, per-entry
  deletion, or cross-device merge. Recording is off by default and only enabled per library.
- LyriX writes only inside `<library>/LyrixData`, except the explicit user-initiated M3U8 export
  target chosen in the native save dialog. No tag, lyric, or sidecar editing exists. Favorites are
  track-level only; missing refs are shown read-only until removed, and relinking requires a unique
  fingerprint match.
- **Playlist covers** accept JPEG/PNG only, are center-cropped to a square and downscaled to 512 px,
  and flatten transparent PNG areas to black. M3U8 import/export does not carry covers.
- Extended tags and audio quality are display-only. Genre/label/composer/copyright/catalog appear in
  the album footer; the Track info dialog reads the full tag set on demand. There is no tag editing,
  genre browsing/filtering, or quality-based sorting. Quality is the file's declared container
  metadata, not a measurement of fidelity (a 24-bit file may be upsampled from 16-bit).
- Playback uses Chromium's native audio pipeline only. The supported set is FLAC, MP3, Ogg
  Vorbis/Opus, AAC-in-M4A, and PCM/IEEE-float WAV. ALAC, AIFF, WMA, APE, DSD/DSF, Speex, ADPCM WAV,
  raw ADTS AAC, and `.oga` are not scanned. There is no transcoding, dedicated decoder, or gapless
  engine.
- No gapless playback, crossfade, media-key customization, or per-track position memory. Shuffle and
  repeat modes are persisted; the resume session restores one paused position for the current entry.
  The queue panel supports remove, clear, move, jump, and save-as-playlist, but not undo,
  multi-select, or context-menu submenus. Shortcut overrides are not customizable.
- **Show in file manager** works from the packaged app: main resolves and validates the track, then
  Windows Explorer opens the containing folder with the file selected. In a development launch where
  the host/security environment runs Electron at Low Mandatory Level (the same environment that
  requires the `ELECTRON_DISABLE_SANDBOX=1` workaround in `scripts/dev.mjs`), Windows blocks
  ShellExecute/Explorer requests from the low-integrity process, so reveal silently does nothing.
  Electron's `showItemInFolder` has no result value, so main cannot detect that silent failure and the
  renderer shows no toast. This is a dev launch-environment limitation, not a LyriX validation or
  product-path failure; the path validation and IPC contract are unchanged.
- No packaging/distribution configuration.

  UNVERIFIED/POSSIBLY STALE: `package.json` defines `npm run package` and `npm run make`, and
  `forge.config.js` configures an asar package with a Squirrel maker. Either that configuration is
  intentionally unfinished, or this limitation predates it. See
  [build-and-config.md](build-and-config.md).

- Album/artist grids are not virtualized.
- Search is exact-word substring matching, not fuzzy.
- Multi-artist credits split on `,`/`;` (default policy) with `The`-prefix and suffix guards. Names
  that contain a comma before an ordinary word (`Earth, Wind & Fire`) still split; the policy is
  data-driven but not exposed in settings yet.

The parsing behavior behind the timing estimates is owned by [shared-lyric-core.md](shared-lyric-core.md);
the sidecar name/size rules by [main/lyric-sources.md](main/lyric-sources.md); the translation
selection and display rules by [renderer/lyrics-controller.md](renderer/lyrics-controller.md) and
[renderer/lyric-view.md](renderer/lyric-view.md).
