# Supported Audio Formats

**Purpose:** the single policy for which local audio files LyriX scans, serves through `media://`,
and allows the OS to reveal.

**Owning source paths:** `src/main/audioFormats.ts`.

**Last verified:** 2026-12-07 against LyriX 0.1.0 (Electron 45.2.3, Chromium 156.0.8078.80, Windows
x64).

**Related:** [TechnicalSpecs.md](../TechnicalSpecs.md) (invariant 3),
[main/library-scanning.md](library-scanning.md), [main/covers-and-media.md](covers-and-media.md),
[security-and-robustness.md](../security-and-robustness.md), [known-limitations.md](../known-limitations.md).

## Verified matrix

The matrix was measured with actual `<audio>` load, playback, midpoint seek, and duration checks—not
with `canPlayType` alone. The plain MIME string is what `media://` sends.

| Extension | Accepted content | MIME | Status |
| --- | --- | --- | --- |
| `.flac` | FLAC | `audio/flac` | Supported |
| `.mp3` | MPEG Layer III | `audio/mpeg` | Supported |
| `.ogg` | Vorbis or Opus | `audio/ogg` | Supported |
| `.opus` | Opus | `audio/ogg` | Supported |
| `.m4a` | AAC | `audio/mp4` | Supported; AAC only |
| `.wav` | Integer PCM, 32-bit float, or 24-bit WAVE_FORMAT_EXTENSIBLE | `audio/wav` | Supported |
| `.aiff` | AIFF PCM | — | Excluded: decode failed |
| `.m4a` | ALAC | — | Excluded: decode failed |
| `.ogg` | Speex | — | Excluded: decode failed |
| `.wav` | ADPCM | — | Excluded: decode failed |
| `.wma`, `.ape`, `.dsf`, `.dff` | WMA, Monkey's Audio, DSD | — | Excluded: no decoder |
| `.aac` | Raw ADTS AAC | `audio/aac` | Deferred: playback worked, but no usable tag mapping |
| `.oga` | Ogg Vorbis | `audio/ogg` | Deferred: playback worked; `.ogg` already covers the container |

Codec-qualified MIME variants such as `audio/ogg; codecs=vorbis`, `audio/ogg; codecs=opus`, and
`audio/mp4; codecs=mp4a.40.2` also loaded in the spike, but the registry keeps the plain MIME values
above. FLAC, MP3, Vorbis, Opus, AAC-in-M4A, and WAV all passed load, duration, playback, and midpoint
seek; the existing FLAC suites cover normal end-of-track playback.

## Registry contract (`src/main/audioFormats.ts`)

- `AUDIO_FORMATS` is the ordered extension/MIME table.
- `SUPPORTED_AUDIO_EXTENSIONS` is the extension set used by scanning and reveal validation.
- `audioFormatForPath(filePath)` resolves the table entry case-insensitively.
- `isSupportedAudioFile(filePath)` reports whether the extension is in the table.
- `mimeTypeForAudioFile(filePath)` returns the exact `Content-Type` from the table.
- `isPlayableAudioFile(filePath, quality)` rejects ambiguous containers whose parsed codec Chromium
  cannot decode.

No scanner, protocol, reveal, or renderer module keeps its own extension list. The renderer uses
generic “audio files” empty-state copy and does not import this main-side registry.

## Codec gate

The extension is checked first; after tags are parsed, ambiguous containers are checked by codec:

| Extension | Accept | Reject |
| --- | --- | --- |
| `.flac` | `FLAC` or unknown fallback | any other identified codec |
| `.mp3` | `MP3` or MPEG Layer III | MPEG Layer I/II |
| `.ogg` | Vorbis or Opus | Speex and other codecs |
| `.opus` | Opus | any non-Opus codec |
| `.m4a` | AAC | ALAC and other codecs |
| `.wav` | `PCM`, `IEEE_FLOAT`, or 24-bit WAVE_FORMAT_EXTENSIBLE | ADPCM and other codecs |

A null codec means the tag read failed. Those files keep the existing filename/unknown fallback and
playback-failure handling rather than disappearing silently. Files rejected by the codec gate are
omitted from the snapshot but still advance scan progress.

## Integration

- **Scanner:** `collectAudioFiles` filters extensions; `scanLibrary` applies the codec gate after
  reading or reusing an entry. The cache stays at version 3, so existing entries are reused and new
  formats are parsed once on the next scan. Startup refresh is on by default; with it disabled,
  **Rescan** picks up new formats. Rejected codec files are not stored in the cache, so their tags
  are read again on a later scan.
- **`media://`:** `serveTrack` resolves the canonical path, then requires a supported extension and
  serves its registry MIME type. `HEAD`, `200`, `206`, `416`, malformed ranges, and abort handling are
  unchanged.
- **Reveal:** `isRevealPathAllowed` requires the supported extension set after `realpath` and before
  the regular-file check.
- **Empty state:** generic “supported audio files” copy; no format list is duplicated in the renderer.

## Verification

- `tests/audioFormats.test.ts` — extension/MIME mapping, case handling, unknown paths, codec gate.
- `tests/scannerFormats.test.ts` — recursive extension collection and unsupported-file exclusion.
- `tests/revealPath.test.ts` — supported extensions plus containment/traversal guards.
- `tests/tagFormats.test.ts` — real non-FLAC fixtures through `readTrackTags`, including the negative
  controls.
- `tests/embeddedLyrics.test.ts` — USLT, Vorbis comments, and MP4 `©lyr` through
  `readEmbeddedLyrics`.
- `tests/e2e/formats.mjs` — mixed album scan, per-format playback/seek, quality labels, embedded
  cover, MP3 lyrics, unsupported-file exclusion, and console cleanliness.

Fixture and command details are owned by [testing-and-verification.md](../testing-and-verification.md).
