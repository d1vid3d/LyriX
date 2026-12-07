# Metadata Display and Track Info

**Purpose:** how LyriX caches inline release/quality metadata, aggregates it for the album view,
renders the lean Now Playing quality line, and exposes the full on-demand Track info inspector.

**Owning source paths:** `src/shared/metadata.ts`, `src/main/tagExtras.ts`,
`src/main/qualityFormat.ts`, `src/main/trackInfo.ts`, `src/main/trackInfoDetails.ts`,
`src/main/nativeTags.ts`, `src/renderer/metadata/qualityLabel.ts`,
`src/renderer/metadata/albumMetadata.ts`, `src/renderer/metadata/copyrightText.ts`,
`src/renderer/metadata/trackInfoModel.ts`,
`src/renderer/ui/trackInfoDialog.ts`, `src/renderer/styles/trackInfo.css`.

**Last verified:** 2026-12-07 against LyriX 0.1.0.

**Related:** [TechnicalSpecs.md](../TechnicalSpecs.md) (invariants 1, 2, 8),
[data-model.md](../data-model.md), [persistence.md](../persistence.md),
[main/library-scanning.md](../main/library-scanning.md),
[main/lifecycle-and-ipc.md](../main/lifecycle-and-ipc.md),
[renderer/playback.md](playback.md), [renderer/ui-map.md](ui-map.md),
[renderer/context-menu-and-toasts.md](context-menu-and-toasts.md),
[renderer/styles.md](styles.md).

## Two metadata layers

LyriX keeps the library snapshot small and reads the full tag set only when asked.

**Cached inline extras (`TrackExtras`)** — a curated per-track subset used by the album view:

- `genre`, `copyright`, `composer`, `label`, `catalogNumber`, `releaseDate`.
- These are per-track tag values, even though the album footer presents them as album data.
- `copyright` keeps one nullable string per track; the album view dedupes values into lines.
- `catalogNumber` maps `music-metadata`'s `common.catalognumber`.
- `releaseDate` keeps only a complete calendar date, preferring `common.releasedate` over
  `common.date` and normalizing to `YYYY-MM-DD`; partial/year-only values stay `null`.

**Cached audio quality (`TrackQuality`)** — `codec`, `container`, `lossless`, `bitDepth`,
`sampleRate`, `bitrate`, `channels`, `codecProfile`.

Everything else is read on demand by the Track info dialog: ISRC, BPM, comment, language,
lyricist, dates, release fields, MusicBrainz/vendor tags, native groups, encoder details, and
the per-stream format facts. Full cached/extras types are owned by
[data-model.md](../data-model.md); the cache version and validation are owned by
[persistence.md](../persistence.md).

## Inline surfaces

- **Now Playing** — the existing title, artist links, and album link stay. The only added line is
  the per-track quality label under the album. Genre/label/composer are not shown there.
- **Album header** — keeps `Artist · Year` and adds one mono/smoke quality-summary line beneath it.
- **Album footer** — the release block below the track list:
  - a full release date line above the copyright block, formatted as `Month D, YYYY` with a 14px
    gap before the copyright text;
  - a standalone copyright block above the label/value rows, with each distinct copyright on its
    own line and no `COPYRIGHT:` label;
  - rows: `Genre`, `Label`, `Composer`, `Catalog #`;
  - no visible `RELEASE` heading, no separator above the block, no `Quality` row and no `Year` row
    (the header owns both the year and the quality summary);
  - rows with no values are omitted, and the whole section is hidden when nothing remains.
- **Album track list** — the static shared `.list-header` carries `#` / `Title` / clock and owns
  the inset top rule on its bottom edge, matching the Tracks/Favorites/Recently headers. The list
  adds an 8px gap before the first row, so a hovered or playing first row does not touch the rule.
- **Player bar, track rows, and album cards** — unchanged; no quality badge and no new Track info
  entry point in the player bar.

### Album aggregation rules

- **Genre / Label / Composer / Catalog #** — unique union across tracks in track order.
  Long credit unions show the first four values followed by `+N more`.
- **Release date** — the first non-null full date in album track order, matching the existing
  album-year rule. It is formatted as a calendar date, not a timezone-shifted timestamp; the line is
  hidden when no track has a complete date.
- **Copyright** — unique non-empty values, normalized to one line each and deduped
  case-insensitively. A leading `(P)`/`(p)` becomes `℗` and a leading `(C)`/`(c)` becomes `©`
  before deduplication and display; raw native tags keep the original text. The footer renders the
  values as a standalone block, one line per value, above the release rows; there is no `Mixed`
  label and no `COPYRIGHT:` label. The block is hidden when no track has a copyright.
- **Quality summary** — only shown when every track has quality data and the tracks genuinely
  agree:
  - same codec/lossless and lossless bit depth/sample rate → `FLAC · 16-bit / 44.1 kHz`;
  - different codecs or lossless state → `Mixed formats`;
  - same lossless codec but different bit depth/sample rate →
    `FLAC · Mixed bit depth / sample rates`;
  - same lossy codec with a matching sample rate → `MP3 · 44.1 kHz`;
  - same lossy codec but different sample rates → `MP3 · Mixed sample rates`;
  - any track with no quality data → hide the summary.

## Quality labels

`formatQualityName` normalizes raw codecs before display:

| Raw | Display |
| --- | --- |
| `FLAC` | `FLAC` |
| `MPEG 1 Layer 3` / `MPEG-1 Layer III` | `MP3` |
| `Vorbis I` | `Vorbis` |
| `Opus` | `Opus` |
| `AAC` / `MPEG-4 AAC` | `AAC` |
| `PCM` / `IEEE_FLOAT` / `non-PCM (65534)` + `WAVE` | `WAV` |
| `PCM` + `AIFF` | `AIFF` |

Per-track labels:

- lossless: `FLAC · 24-bit / 96 kHz · Stereo`
- lossless WAV: `WAV · 24-bit / 48 kHz · Stereo`
- MP3 CBR: `MP3 · 320 kbps · 44.1 kHz · Stereo`
- MP3 VBR: `MP3 · VBR V2 · ~190 kbps · 44.1 kHz · Stereo`
- Vorbis/Opus/AAC: bitrate is approximate, so it uses `~`; AAC never shows container bit depth.
- Bit depth appears only when `lossless === true`. Null/zero values are hidden.
- Channels: `Mono`, `Stereo`, or `N channels`.

The values are declared by the file/container. They are not a measurement of fidelity; a 24-bit
file may contain upsampled 16-bit audio.

## Track info dialog

**Entry points**

- `Track info…` in the track, queue-row, and playlist-item context menus.
- The `i` icon in the Now Playing header; it is a neutral gray `icon-button` (`--ash` at rest,
  `--white` on `--obsidian` hover), not a coral accent.
- The player-bar current-track menu is intentionally unchanged.

**Dialog**

- Shared `ModalShell`, 560px `modal__dialog--track-info`, scrollable body, title `Track info`.
- Summary line with the track title and `artist · album`.
- Sections in order: `Track`, `Release`, `Audio`, then native tag groups.
- `Track`: title, artist, album, album artist, track/disc, year/date, duration, genre, composer,
  lyricist, writer, BPM, language, comment.
- `Release`: label, catalog #, barcode, ISRC, copyright, media, release type/status/country,
  compilation, grouping, subtitle/disc subtitle, encoded by, encoder settings, website, license.
- `Audio`: file name only, normalized format, raw codec when it differs, container, lossless,
  bit depth (lossless only), sample rate, bitrate, channels, encoder, tag types, samples.
- `All tags`: every native group (`vorbis`, ID3v2.x, APEv2, iTunes, ASF, …) with raw tag ids and
  sanitized values. Groups use a fixed order; unknown groups sort alphabetically.
- Binary pictures and lyric bodies are excluded. Each group caps at 100 tags and 500 characters
  per value; overflow is reported as `+N more tags`.
- No filesystem path crosses the bridge; `fileName` is `basename` only.
- Loading and failure states are inline. A failed read shows `Couldn't read tags for this track.`
  and keeps the snapshot summary visible.

**Behavior**

- The `i` toggle sets `aria-haspopup="dialog"`, `aria-expanded`, and
  `aria-controls="track-info-dialog"`. Its expanded state follows the dialog, including closes via
  the X, backdrop, or Escape.
- Escape priority is `trackInfoDialog` 56: Track info closes before Now Playing and before the other
  lower-priority surfaces.
- Focus is trapped by `ModalShell` and restored to the opener (row, queue/playlist row, or `i`).
- A request id guards against a slow response overwriting a newer open.

## Testing

- `tests/tagExtras.test.ts` — curated tag mapping, trimming/dedupe, caps, missing values, full-date
  preference/fallback and invalid-date rejection.
- `tests/qualityFormat.test.ts` — format mapping, invalid numerics, codec profiles.
- `tests/qualityLabel.test.ts` — lossless/lossy labels, WAV 16/24-bit and float labels, approximate
  bitrate, AAC bit depth, channel labels, album agree/mixed rules.
- `tests/copyrightText.test.ts` — leading `(P)`/`(C)` normalization, already-correct symbols,
  mid-string preservation, trimming and blank input.
- `tests/releaseDate.test.ts` — English `Month D, YYYY` formatting; missing, partial and invalid
  dates.
- `tests/albumMetadata.test.ts` — genre/label/composer/catalog unions, first full release date,
  normalized/deduped standalone copyright lines, cap, empty rows, release row order.
- `tests/trackInfoDetails.test.ts` — common-detail and format mapping.
- `tests/nativeTags.test.ts` — group order/filtering, primitive/array/text values, caps.
- `tests/trackInfoModel.test.ts` — section order, empty hiding, audio formatting, native labels.
- `tests/libraryMetadata.test.ts` — cached extras/quality propagation into the snapshot.
- `tests/cache.test.ts` — v3 round-trip and malformed extras/quality rejection.
- `tests/e2e/smoke.mjs` — album quality, shared 30px list-header geometry, post-rule gap,
  `November 13, 2024` release date with vertical gap above the normalized standalone copyright
  block, no redundant heading or separator, normalized Release
  copyright with raw native tag preserved, Now Playing quality, `i` toggle, context-menu entry, full
  dialog rows, Escape/focus, no paths.
- `tests/e2e/full/visual.mjs` — neutral gray 34px `i` button and mono smoke quality line.
