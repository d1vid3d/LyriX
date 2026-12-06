# Editable Queue Panel

**Purpose:** the visible play queue: the pure row model, the controller that mutates the queue, the
virtualized slide-over DOM, drag/keyboard reordering, and the player-bar toggle.

**Owning source paths:** `src/renderer/queue/queuePanelModel.ts`,
`src/renderer/queue/dragReorder.ts`, `src/renderer/ui/queuePanel.ts`,
`src/renderer/src/queuePanelController.ts`, `src/renderer/styles/queuePanel.css`.

**Last verified:** 2026-11-08 against LyriX 0.1.0.

**Related:** [TechnicalSpecs.md](../TechnicalSpecs.md) (invariant 10),
[renderer/playback.md](playback.md) (the queue itself), [renderer/ui-map.md](ui-map.md),
[renderer/context-menu-and-toasts.md](context-menu-and-toasts.md),
[renderer/styles.md](styles.md), [performance.md](../performance.md).

## Row model (`src/renderer/queue/queuePanelModel.ts`)

`buildQueuePanelModel({ snapshot, historyCollapsed, findAlbum })` is pure and DOM-free. It splits the
snapshot into the current entry, the upcoming entries, and history (everything before the current
entry), then emits one flat `rows` array for virtualization.

- Every row has a shared height, `QUEUE_PANEL_ROW_HEIGHT` (56 px), including section headers and the
  empty row. The panel shows the empty text `Nothing queued. Play something to start.` when the queue
  is empty.
- Section rows are `Now playing`, `Next up`, and `History`. `History` is collapsible and starts
  collapsed; `Next up` and `Now playing` are never collapsible. Section labels carry their entry
  counts, except `Now playing`, which omits the always-one count.
- Entry rows carry `entryId`, `entryIndex`, `section`, `track`, `albumId`, `coverUrl`,
  `artistName`, `durationLabel`, `isCurrent`, `canDrag`, and `canRemove`. `canDrag` is true only for
  `Next up`; `canRemove` is false for the current entry.
- The header model carries `contextLabel` from the queue context (`Album · …`, `Artist · …`,
  `Search · …`, `Tracks`, `Favorites`, `Recently played`, `Playlist · <name>`, or `Queue`),
  `countLabel` (`1 track` / `N tracks`), `durationLabel`, the combined `summaryLabel`,
  `clearDisabled`, `currentEntryId`, `currentIndex`, `currentRowIndex`, `upcomingStartRow`,
  `upcomingRowCount`, and `upcomingEntryIds`.
- With no current entry, every entry is treated as upcoming, so a queue filled only by play-next is
  still visible and reorderable.

## Controller (`src/renderer/src/queuePanelController.ts`)

The controller owns the history-collapsed flag and the latest model. It subscribes to queue snapshots
and rebuilds the model on every change. It translates DOM intents into queue mutations:

- `open`/`close`/`toggle` refresh and drive the panel, then notify the player bar so the toggle's
  `aria-pressed`/`aria-expanded` stay in sync.
- `handleClear` calls `clearUpcoming()` and toasts `Queue cleared` only when something was removed.
- `handleSaveQueue` hands the full queue (in play order) to the composition root, which opens the
  playlist name prompt and creates a playlist. The floppy icon button is disabled when the queue is
  empty.
- `handlePlayEntry` calls `jumpTo` and starts the current track; `handleRemoveEntry` calls `remove`
  (the queue refuses the current entry) and toasts `Removed from queue`.
- `handleReorderEntry` maps an upcoming insertion slot to a `queue.move` destination with
  `moveDestinationForSlot`; `handleMoveEntry` uses `keyboardMoveTarget` for Alt+Arrow moves.
- `handleToggleHistory` flips the collapsed flag and refreshes.
- The panel click on a row's context menu is forwarded to the composition root, which builds the
  queue-row menu owned by
  [renderer/context-menu-and-toasts.md](context-menu-and-toasts.md).

## Panel DOM (`src/renderer/ui/queuePanel.ts`)

The panel is an `<aside id="queue-panel">` inside `main.content`. It is fixed at 42px from the top,
10px from the right, and 98px from the bottom (the 78px player bar plus its 10px gutters), so it
overlays the content and Now Playing areas while staying above the player bar; the lyric source menu
stays above it. It contains a header (context label, count/duration summary, floppy save, eraser
clear, and X close icon buttons) with no divider below it, and one scroll container.
Rows render through the shared `VirtualList` with the fixed 56 px row height, so a 2000+ entry queue
keeps a bounded DOM. On queue updates while open, `VirtualList.setItems(rows, { preserveScroll: true })`
keeps the current scroll offset; the current entry is scrolled into view only when the panel opens.

Each entry row exposes a drag handle, a small cover, title, artist, duration, and a remove button, plus
a favorite heart. The current row is highlighted with `aria-current="true"`; history rows are dimmed.

Interactions:

- Double-click or `Enter` on a row plays that entry.
- The remove button, `Delete`, or `Backspace` removes a non-current entry.
- Right-click or `Shift+F10`/the Menu key opens the queue-row menu.
- `ArrowUp`/`ArrowDown` move row focus, `Home`/`End` jump to the first/last entry.
- `Alt+ArrowUp`/`Alt+ArrowDown` moves a `Next up` entry one slot; moves stop at the current entry and
  the end of the queue.
- Dragging starts only from the handle of a `Next up` row. The shared `ListDragController` clones the
  row into a fixed `list-drag-ghost` above the panel (decorative, `aria-hidden`, no pointer events)
  and hides the source row. `dragReorder.ts` maps the pointer to an insertion slot; every intervening
  upcoming row shifts one row with a short CSS transform transition, opening the drop gap. There is
  no separate insertion line. Dragging near the top/bottom edge auto-scrolls, and freshly rendered
  rows reapply the same source/shift state. `Escape`/`pointercancel` settles the clone back to its
  source without committing; `pointerup` commits through the controller and settles the clone into
  the final drop row before removing it.
- Only one panel is open; the toggle button and `Q` (when no text input has focus and no floating
  menu is open) both toggle it.

## Styling and accessibility

`styles/drag.css` owns the shared reorder animation: the fixed `list-drag-ghost`, the hidden
`list-drag--source` row, the 150ms `list-drag--shifted` transform, and the 180ms drop settle. The
ghost sits above the queue layer via `calc(var(--z-queue) + 1)`. `styles/queuePanel.css` defines the
panel width, z-index, row grid, drag handle, current/history states, section headers, and empty row.
No visual inline drag styles are set outside the shared custom properties. Rows are a
`role="list"` with entry rows as list items, section headers as presentational rows, and the History
header as a disclosure button with `aria-expanded`. The player-bar toggle uses an inline SVG icon,
`aria-label="Queue"`, and synchronized `aria-pressed`/`aria-expanded`.

The Escape priority order is owned by [renderer/ui-map.md](ui-map.md). The queue model itself is owned
by [renderer/playback.md](playback.md); this panel never changes queue semantics.
