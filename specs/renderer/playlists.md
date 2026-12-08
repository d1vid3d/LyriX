# Renderer Playlists

**Purpose:** the renderer playlist controller, dynamic sidebar section, playlist detail/list,
add-to-playlist picker, queue-to-playlist flow, and playlist dialogs.

**Owning source paths:** `src/renderer/playlists/` (`playlistsController.ts`,
`playlistNav.ts`, `playlistPickerModel.ts`, `playlistViewModel.ts`, `playlistStatusModel.ts`,
`playlistList.ts`, `playlistView.ts`, `playlistMenus.ts`, `playlistConversions.ts`),
`src/renderer/ui/playlistPicker.ts`, `src/renderer/ui/playlistNameDialog.ts`,
`src/renderer/ui/playlistImportResult.ts`, `src/renderer/ui/modalShell.ts`,
`src/renderer/src/main.ts`, `src/renderer/src/screen.ts`, `src/renderer/src/dom.ts`,
`src/renderer/styles/playlists.css`.

**Last verified:** 2026-12-05 against LyriX 0.1.0.

**Related:** [main/playlists.md](../main/playlists.md),
[renderer/shell-and-navigation.md](shell-and-navigation.md),
[renderer/context-menu-and-toasts.md](context-menu-and-toasts.md),
[renderer/queue-panel.md](queue-panel.md), [renderer/shortcuts.md](shortcuts.md),
[renderer/ui-map.md](ui-map.md).

## Controller (`playlistsController.ts`)

DOM-free, subscribe-style state `{ summaries, loaded }` plus a detail cache by id. API-backed methods:
`reload`, `loadDetail`, `create`, `rename`, `delete`, `move`, `addTracks`, `removeItems`, `moveItem`,
`removeMissing`, `setCover`, `removeCover`, `exportPlaylist`, `importPlaylist`.

- Explicit write failures route to the data disclaimer for `read-only`, `unavailable`, and
  `newer-version`, with the same retry-once closure pattern as favorites.
- `not-found` shows a toast and reloads; `invalid` shows a generic update failure.
- Sidebar reorder, item reorder, and remove are optimistic. A failure restores the previous
  summaries/detail and offers retry through the disclaimer path.
- `start()` subscribes to `playlists:changed`; a library change clears cached details and reloads.

## Playlist covers

The custom image is canonical and portable: `<playlistId>.jpg` beside the playlist JSON, stamped
with an 8-hex `cover.version`. The renderer only receives `media://playlist-cover/<id>?v=<version>`;
the version changes on every replacement so the long-lived media cache cannot show stale art.
Picks are JPEG/PNG up to 25 MB, center-cropped to a square, downscaled to 512 px (no upscaling), and
stored as JPEG quality 85. Transparent PNG areas flatten to black, and center-cropping can cut the
edges of non-square images. M3U8 import/export does not carry covers.

## Dynamic sidebar section (`playlistNav.ts`)

`buildPlaylistsNavSection(summaries)` produces the **Playlists** section appended to `NAV_SECTIONS`:

- One item per playlist, sorted by the main-process summaries' persisted order. A new or imported
  playlist is always first. Each item uses a square thumbnail (24 px, rounded), the playlist name, a
  track count badge (`trackCount + missingCount`), and a `playlist` detail target. The thumbnail is
  the custom cover, else the first resolved track's small album cover; a missing/failed image falls
  back to the playlist icon.
- Section actions: plus icon (default-named playlist, opened with the name in inline edit) and
  upload icon (M3U8 import); both are icon-only with accessible labels/tooltips and use
  `--sidebar-action-size`/`--sidebar-action-icon-size` from `playlists.css`.
- Playlist rows are pointer-reorderable in both the expanded sidebar and the compact rail. Dragging
  starts after a small pointer threshold, uses the shared `ListDragController` ghost/shift/settle
  animation, and calls `reorderPlaylist({ id, toIndex })`. Thumbnails are non-draggable so the native
  image drag never replaces the reorder gesture. The controller reorders its summaries
  optimistically and rolls back with the normal disclaimer path on a failed write.
- Header actions are hidden in the collapsed sidebar; the section scrolls with the sidebar.
- With no playlists the section shows the muted line “No playlists yet”.
- Sidebar context menu: Play, Shuffle, Rename, Export as M3U8…, Delete playlist. Rename opens the
  detail and starts inline edit; Delete uses the shared confirmation modal.

## Navigation

`detailKinds` registers `playlist` with `parentView: null`, `detailSection: playlistDetailView`, and
id validation against the current playlist set. A playlist item is active by matching its
`{ kind: 'playlist', id }` detail, not by a library view. If a playlist disappears while current or
while moving through history, the app toasts “Couldn't open that playlist” and falls back to the
previous entry (or the parent list/Albums when there is no previous entry). Playlist details are not
persisted as `lastView`.

## Playlist detail

- Header: the cover is a button with a hover/focus “Change cover” overlay. It shows the custom cover
  (`detail.coverUrl`), else the first resolved track's album cover, else the `♪` placeholder; a
  custom cover that fails to load falls back to the track cover. Read-only playlists hide the cover
  button.
- Inline-editable name validated by the shared name rules (Enter commits, Escape cancels, blur
  commits, and leaving the playlist flushes the draft before the next detail renders). An invalid
  blurred value is discarded. `<n> tracks · duration`, status line, Play, Shuffle, and a bare
  icon-only three-dot More menu
  (Rename, Change cover…, Remove cover, Export as M3U8…, Remove missing, Delete playlist). The
  sidebar context menu mirrors the cover actions.
- `Change cover…` calls `setPlaylistCover(id)`; main owns the native picker and writes the JPEG.
  `Remove cover` is enabled only when a custom cover exists. Success toasts `Cover updated` /
  `Cover removed`; an unusable image toasts “That image couldn't be used”. The controller serializes
  picker requests so a double-click cannot open two dialogs.
- Read-only playlists show an explanatory line and disable rename, delete, remove, drag, cover
  actions, and remove missing. Play, Shuffle, and Export remain available.
- Body: a shared Title/Artist/Album/clock column header above the scroll, then virtualized rows
  built from the shared track-row component with row number, drag handle, favorite, remove,
  relinked marker, and a greyed Missing variant that shows the stored title/artist/album
  fingerprint and is not playable or draggable. The artist cell renders one link per parsed credit;
  the album cell is one text-width link. The shared row places the heart between the album and the
  inset duration, with the remove action after the time. The transparent row play target keeps the
  rest of the row clickable for playback.
- Search filters title/artist/album. Reordering is disabled while a search is active (drag handle
  tooltip explains why). Play/click queues the visible non-missing rows with
  `{ kind: 'playlist', label: name }`; double-click/Enter starts the clicked row. The playing row
  highlight follows queue/track changes while the playlist stays open.
- Drag and keyboard reorder reuse `dragReorder.ts` helpers (`rowGapAtPointer`, `dropHoleSlot`,
  `dragRowShift`, `reorderTarget`). Dragging uses the shared `ListDragController` and `styles/drag.css`:
  a fixed clone follows the pointer, the source row is hidden, other rows shift with the 150ms
  transform transition, and the clone settles into the drop slot on release. There is no insertion
  line, and edge auto-scroll matches the queue panel. The list has an inset top rule separating the
  playlist header from the tracks, and rows use the shared inset rounded hover/current surface with
  the same side insets as the rule. Delete/Backspace removes the focused row.
- Empty text is “This playlist is empty. Use Add to playlist to add tracks.” with “No results.”
  while filtering.
- Deleting a playlist uses the existing confirmation dialog; it affects only playlist data.

## Add to playlist

The context menus for track, album, artist, queue row, and current track add “Add to playlist…”.
Payload track sets come from the pure menu builder (album tracks in order, artist tracks in the
documented artist order). The picker is a shared-shell modal with a filter, a first “New playlist…”
row with inline naming, arrow-key navigation, Enter selection, focus trap, Escape through the layer
stack, and focus return. Success toasts `Added <n> tracks to <name>`.

`Ctrl/Cmd+Shift+P` adds the current track through the same picker. The shortcut is generated in the
default registry and appears in the help overlay.

## Queue save

The queue panel header exposes “Save as playlist…”, disabled when the queue is empty. It asks for a
name (default: queue context label), saves the full queue in play order, and creates the playlist
without leaving the current view. The conversion is pure in `playlistConversions.ts`
(`queueTrackIds`, `albumTrackIds`, `artistTrackIds`).

## Import/export result UX

- Export success toasts `Exported <n> tracks to <filename> (n missing were skipped)`.
- Import opens a result modal: “Imported X of Y tracks into <name>.” with a scrollable unmatched list
  and an Open playlist button. Open navigates to the new playlist.
- The picker, name dialog, and import result use the shared `ModalShell` (also used by the
  shortcuts overlay and floating Settings/About dialogs), so they share the blurred backdrop and
  borderless modal chrome, are registered in the Escape layer stack, trap focus, close on the
  backdrop, and return focus to the opener.
