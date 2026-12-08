# Playlists (LyrixData, IPC, and M3U8)

**Purpose:** portable user playlists stored inside `<library>/LyrixData`, their main-process store,
IPC contract, and the M3U8 import/export pipeline.

**Owning source paths:** `src/main/lyrixdata/playlistsFormat.ts`,
`src/main/lyrixdata/playlistsStore.ts`, `src/main/lyrixdata/playlistsIpc.ts`,
`src/main/lyrixdata/playlistsTransfer.ts`, `src/main/lyrixdata/playlistsCoverFlow.ts`,
`src/main/lyrixdata/playlistCover.ts`, `src/main/lyrixdata/playlistCoverModel.ts`,
`src/main/lyrixdata/m3u8.ts`, `src/main/lyrixdata/m3u8Resolve.ts`,
`src/main/lyrixdata/lyrixDataStore.ts`, `src/main/lyrixdata/versionedStore.ts`, `src/main/ipc.ts`,
`src/main/index.ts`.

**Last verified:** 2026-12-05 against LyriX 0.1.0.

**Related:** [TechnicalSpecs.md](../TechnicalSpecs.md) (invariants 1, 2, 6, 7, 8, 12, 13),
[persistence.md](../persistence.md), [main/lyrixdata.md](lyrixdata.md),
[renderer/playlists.md](../renderer/playlists.md), [main/lifecycle-and-ipc.md](lifecycle-and-ipc.md).

## On-disk format

- One file per playlist: `<library>/LyrixData/playlists/<playlistId>.json`.
- An optional custom cover sits beside it: `<library>/LyrixData/playlists/<playlistId>.jpg`. It is a
  portable 512 px center-cropped JPEG and travels with the library.
- `playlistId` is a random 32-character lowercase hex string, independent of the name. Renaming never
  moves a file.
- Sidebar order is not stored in playlist files. The optional `playlistOrder: string[]` in
  `library.json` lists playlist ids in display order. It is not an index: the directory listing
  remains the source of truth, and ids whose files disappeared are ignored.
- File shape:

```json
{
  "version": 1,
  "id": "32 lowercase hex",
  "name": "Road trip",
  "createdAt": 0,
  "updatedAt": 0,
  "items": [{ "itemId": "16 lowercase hex", "ref": { "path": "...", "fp": {} }, "addedAt": 0 }],
  "cover": { "version": "8 lowercase hex" },
  "writtenBy": { "app": "LyriX", "appVersion": "...", "machineId": "...", "at": 0 }
}
```

- `cover` is optional. Its 8-hex `version` is regenerated on every cover change and becomes the
  cache key in `media://playlist-cover/<id>?v=<version>`. A missing, malformed, or unreadable JPEG
  makes the renderer fall back to the first resolved track's album cover.
- JPEG/PNG picks are accepted up to 25 MB, then center-cropped to a square, downscaled to 512 px
  (never upscaled), and written as JPEG quality 85. Transparent PNG areas flatten to black. M3U8
  export/import never carries covers.
- The schema stays at version 1: older builds preserve `cover` as an unknown field and still write
  the file.
- `itemId` is a short random id, stable for the item's life. Duplicate tracks are allowed and receive
  different item ids.
- There is no index file. The list is the directory listing.
- The `playlists` directory is created lazily by the first playlist write. Reading, listing, and
  browsing never create it.
- Files use the same versioned-store rules as other LyrixData files: 10 MB read cap, tolerant reads,
  `.bak` fallback, atomic writes, unknown top-level and item fields preserved, and a `writtenBy`
  stamp on every write.
- A newer-version playlist is listed and viewable but `readOnly`; mutations return
  `newer-version`.
- A file whose main copy and `.bak` cannot be parsed is skipped and counted; it is never deleted.
- Limits: name 1–100 characters after trimming with no control characters; at most 1,000 playlists;
  at most 20,000 items per playlist. Default names are `Untitled playlist`, `Untitled playlist 2`,
  and so on via a pure helper. Duplicate names are allowed.

## Safe paths and store operations (`lyrixDataStore.ts`)

Playlist access is limited to `playlists/<32 lowercase hex>.json` and
`playlists/<32 lowercase hex>.jpg`. Ids are pattern-checked before any `join`, so separators and
traversal never reach the filesystem. The `playlists` directory itself is checked with `lstat`; a
symlink or non-directory is treated as read-only/unsafe instead of being followed.

Operations: list ids, read one file, write one file, write/delete one cover JPEG, and delete the file
plus `.bak` and cover. They use the same serialized write queue, generation guard, status
classification, and fs adapter as favorites. Cover bytes are written through a temp file plus rename.
`ensureCreated()` runs before the first playlist or cover write, and the cover write creates the
`playlists` directory on demand.

## Store (`playlistsStore.ts`)

`setLibrary(root, albums)` builds a `TrackRefIndex` and reloads summaries. Every mutation re-reads
the target file from disk before applying changes, so external edits from another device are not
clobbered. Unknown item ids are ignored. Relinked refs are reported immediately but only written
during a real successful mutation.

Summaries: `{ id, name, trackCount, missingCount, durationSec, updatedAt, readOnly,
coverTrackId, coverUrl }`, sorted by `library.json`'s optional `playlistOrder`. New and imported
playlists are written first. Playlists missing from the order (legacy or externally added files)
sort by name above ordered entries, so a library with no order stays name-sorted. `trackCount` and
duration cover resolved items; `missingCount` covers unresolved stored refs. `coverTrackId` is the
first resolved track (the renderer's fallback cover); `coverUrl` is the custom cover URL or null.

Detail items: `{ itemId, status: found | relinked | missing, trackId | null, addedAt, title,
artist, album, durationSec }`. Missing items use the stored fingerprint text. `PlaylistDetailView`
also carries `coverUrl`.

Operations: `create(name?, trackIds?)`, `rename`, `delete`, `move(id, toIndex)`,
`addTracks(trackIds, index?)` (duplicates and insertion index supported), `removeItems(itemIds)`,
`moveItem(itemId, toIndex)`, `removeMissing`, `setCover(jpeg, version)`, and `removeCover`. `create`
writes the new id first in `playlistOrder`; `move` rewrites the order and does not touch playlist
files. Removing missing items requires a live library index. A mutation with no real change does not
write. `setCover` writes the JPEG first and then the JSON stamp; `removeCover` clears the stamp first
and then deletes the JPEG (best effort).
The native picker lives in `playlistsCoverFlow.ts`: it validates the id and write status in main,
opens the dialog, compresses the image, and passes bytes to `setCover`. The renderer never supplies a
path.

## IPC

| Channel | Input | Output |
| --- | --- | --- |
| `playlists:list` | — | `PlaylistSummary[]` |
| `playlists:get` | playlist id | `PlaylistDetailView \| null` |
| `playlists:create` | `{ name, trackIds? }` | `{ ok: true, playlistId } \| failure` |
| `playlists:rename` | `{ id, name }` | mutation result |
| `playlists:delete` | playlist id | mutation result |
| `playlists:add-tracks` | `{ id, trackIds, index? }` | mutation result |
| `playlists:remove-items` | `{ id, itemIds }` | mutation result |
| `playlists:move-item` | `{ id, itemId, toIndex }` | mutation result |
| `playlists:reorder` | `{ id, toIndex }` | mutation result |
| `playlists:remove-missing` | playlist id | mutation result |
| `playlists:set-cover` | playlist id | `{ ok: true } \| { ok: true, canceled: true } \| failure` |
| `playlists:remove-cover` | playlist id | mutation result |
| `playlists:export` | playlist id | export result |
| `playlists:import` | — | import result |

Failures are `{ ok: false, reason }` with `read-only`, `unavailable`, `newer-version`, `not-found`,
or `invalid`. Every handler validates inputs, catches errors, and never throws across IPC. Inputs
carry only playlist ids, item ids, track ids, and order indices; no paths. `playlists:changed` is
debounced about 300 ms and carries renderer-safe summaries.

## M3U8 export (`m3u8.ts`, `playlistsTransfer.ts`)

- Writer emits UTF-8 without BOM, `#EXTM3U`, `#PLAYLIST:<name>`, then
  `#EXTINF:<seconds>,<artist> - <title>` and the path.
- Paths are relative to the target file's directory using forward slashes. If no relative path
  exists (different drive on Windows), the absolute path is written.
- Missing items are skipped and counted.
- The main process owns `dialog.showSaveDialog`, defaults the folder to the library root and the name
  to a filesystem-sanitized `<playlist name>.m3u8`, and writes through the atomic helper.
- **Invariant 13 exception:** this explicit user-initiated export may write one file outside
  LyrixData to the path chosen in the native dialog. The renderer never supplies that path.

## M3U8 import

`m3u8.ts` parses BOM, CRLF/LF, blanks, comments, backslash paths, `file://` URLs with percent
encoding, commas in `#EXTINF` titles, and `#PLAYLIST`. Caps are 5 MB and 100,000 entries.

The pure `resolveM3u8Import` function (entries, M3U directory, library root, ref index) never reads or
stats paths from the file. Resolution order:

1. Entry path resolved against the M3U8's own directory, then made relative to the library root and
   matched case-insensitively.
2. Entry path as written, interpreted against the library root.
3. A unique match by the longest trailing path-segment suffix against library-relative paths, with at
   least the last two segments. An ambiguous suffix counts as unmatched.
4. A unique fingerprint match from `#EXTINF` artist/title with duration within 1 s.

The import creates a new playlist using `#PLAYLIST` or the file basename, keeps matched tracks in M3U
order (duplicates allowed), and returns
`{ playlistId, imported, total, unmatched: [{ line, label }] }` with the unmatched report capped at
200. Cancellation is a non-error result.
