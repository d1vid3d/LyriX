# Renderer Shell, Navigation, and View Rendering

**Purpose:** the renderer composition root, DOM lookup, shell layout, sidebar registry, browser-like
navigation history, toolbar state, library snapshot handling, section choice, and the stateless view
renderers.

**Owning source paths:** `src/renderer/src/main.ts`, `src/renderer/src/dom.ts`,
`src/renderer/src/navigation.ts`, `src/renderer/src/navigationScroll.ts`,
`src/renderer/src/toolbar.ts`, `src/renderer/src/libraryController.ts`,
`src/renderer/src/screen.ts`, `src/renderer/src/collectionHeader.ts`, `src/renderer/src/views/`,
`src/renderer/src/format.ts`, `src/renderer/navigation/` (`navRegistry.ts`, `navModel.ts`,
`navIcons.ts`, `sidebar.ts`, `sidebarResizer.ts`, `sidebarResizeModel.ts`,
`navigationHistory.ts`, `detailKinds.ts`, `appPageModel.ts`, `aboutModel.ts`, `scrollRestore.ts`,
`mouseNavigation.ts`), `src/renderer/ui/appMenu.ts`, `src/renderer/ui/sortMenu.ts`,
`src/renderer/ui/appPageDialog.ts`, `src/renderer/menus/appMenuModel.ts`,
`src/renderer/library/artistTracks.ts`, `src/renderer/assets/lyrix-mark.svg`.

**Last verified:** 2026-12-07 against LyriX 0.1.0.

**Related:** [TechnicalSpecs.md](../TechnicalSpecs.md) (invariants 8 and 10),
[renderer/library-query-and-lists.md](library-query-and-lists.md),
[renderer/playback.md](playback.md), [renderer/shortcuts.md](shortcuts.md),
[renderer/ui-map.md](ui-map.md), [persistence.md](../persistence.md), [flows.md](../flows.md).

## Shell layout (`src/renderer/index.html`, `src/renderer/src/style.css`)

The app is one CSS-grid shell (`.app-shell`) with five named areas:

| Area | Element | Contents |
| --- | --- | --- |
| `header` | `<header class="app-bar">` | Application menu trigger, brand + folder/count status/progress, and the scoped search box. |
| `sidebar` | `<aside id="sidebar">` containing `<nav aria-label="Library navigation">` | Brand mark + wordmark, Back/Forward, and registry-rendered sections/footer. |
| `resizer` | `<div id="sidebar-resizer" role="separator">` | Draggable splitter between the sidebar and main. |
| `main` | `<main class="content">` | Library header, library views, detail views, Now Playing, and the queue panel. |
| `player` | `<footer class="player">` | Player bar, transport, seek/volume. |

Shell sizes are variables only: `--sidebar-width` (live, default 246px), `--sidebar-min-width`
(64px), `--sidebar-max-width` (360px), `--app-bar-height` (34px), and `--player-height` (78px at
every supported width). The grid uses `header`, `sidebar`, `resizer`, `main`, and `player` areas with
`sidebar / 10px resizer / main` columns. The app bar is the window drag region: the menu/title starts
on the left, the search is absolutely centered, and the native caption buttons overlay the right
side. Its buttons and search are `no-drag`. The folder/count stats segment collapses at 1200px; the
path hides at 900px. The
main area is a column: a shared Library header followed by exactly one visible view. `SidebarResizer` owns the live width: pointer drag,
`←/→` steps, `Home`/`End`, and double-click/Enter toggle between the 64px rail and the last open
width. Crossing below 184px collapses instantly to the 64px rail while the drag continues; dragging
back past the threshold re-expands. The rail hides the entire top row (brand, wordmark, and
Back/Forward) and labels/headings/badges.
Rail rows are uniform 48 px squares: 24 px nav icons, or a 48 px playlist cover with rounded corners
and no inner padding. Below `900px` the CSS forces the rail width and hides the resizer; the
persisted width returns when the window grows. The sidebar's `<nav>` is its own vertical scroller.

The shared Library header (`#collection-header`) sits above the list views, shows the active
view's `Library` eyebrow and title, and owns the icon-only sort
menu. It is hidden for detail views and Now Playing. The app bar's left trigger opens the application
menu: Open folder, Rescan library, Settings, Keyboard shortcuts, disabled Check for updates, and
About LyriX; its fixed footer shows only the app version. Settings/About open as floating modal
dialogs over the current view; they are not navigation destinations. About is a permanent,
data-driven page: each open loads read-only runtime details (version, build type, install ID,
LyrixData format/state) through `window.library.getAppInfo()` and rebuilds its rows from
`buildAboutContent()`.

The segmented view switcher is not part of the header anymore; the sidebar owns view selection.
Back/Forward live in the sidebar top row and are the only navigation buttons. Detail views render no
separate Back button.

## Composition root (`src/renderer/src/main.ts`)

`main.ts` is deliberately composition-only. It:

- Looks up all DOM elements once through `getAppElements()`.
- Creates the `HtmlAudioEngine`, `PlaybackQueue`, `LyricsController`, `LyricView`, `PlayerBar`,
  `TracksList`, `QueuePanel`/`QueuePanelController`, `ContextMenu`, `ContextActions`, `Toast`,
  `Sidebar`, and `ShortcutOverlay`.
- Constructs every controller with explicit dependency interfaces and wires cross-controller calls
  through callbacks.
- Builds the application menu, the shared Collection-header sort menu, and one
  `closeFloatingMenus` helper so the context, app, sort, and lyric-source menus stay mutually
  exclusive. Settings/About open the shared floating `AppPageDialog` modal (`ModalShell`); they do
  not create navigation history. Settings reloads its controls on every open through the settings
  controller; About refreshes its detail rows on every open.
- Uses `contextMenus.ts` for every menu trigger and `shellFeatures.ts` for shortcut commands, the
  Escape layer stack, session tracking, and Media Session wiring.
- Builds the sidebar model from the navigation registry, the current route, library counts, the
  favorites count, and the live width's compact state; refreshes it from screen refreshes and
  favorites changes.
- Constructs `SidebarResizer` against the shell, sidebar, and separator, restores the persisted
  width, and persists committed widths through `saveSidebarWidth`.
- Appends generated navigation shortcuts to the default shortcut table before constructing the
  help overlay and shortcut controller.
- Subscribes to engine, library, lyric, queue, and queue-panel events, starts the restore/session/
  media flow after `library.initialize()`, and cleans up on `beforeunload`.
- `applySettings` restores volume, shuffle/repeat, view/sort, sidebar width, lyric preference, and
  translation settings without writing them back to disk. The Settings controller calls the same
  function after a successful page write, so the source menu and other surfaces see one state.
- Wires the DOM-free favorites/status controllers, the Favorites view/list, the disclaimer modal,
  and every heart surface; favorites state changes sync rendered hearts and refresh the library
  index/Favorites view/sidebar badge without touching the library snapshot.
- Wires the DOM-free history controller, the Recently played view/list, the play tracker into the
  transport, the Record/Clear actions, and the clear-history confirmation; history changes refresh
  the library index/Recent view without touching the snapshot.

It owns no routing, playback, search, queue-panel, menu, shortcut, session, favorites, history, or
rendering state; those live in the controllers below. The queue panel and context-menu behavior are
owned by [renderer/queue-panel.md](queue-panel.md) and
[renderer/context-menu-and-toasts.md](context-menu-and-toasts.md); the shortcut/Escape/session/media
wiring by [renderer/shortcuts.md](shortcuts.md) and
[main/window-and-session.md](../main/window-and-session.md); favorites by
[renderer/favorites.md](favorites.md); history by [renderer/history.md](history.md).

## Element lookup (`src/renderer/src/dom.ts`)

`getAppElements()` returns a typed `AppElements` object. It looks up every required element by id
once and throws `Missing element #<id>` immediately when the markup is incomplete. `AppElements`
includes the sidebar Back/Forward buttons, sidebar root/nav/resizer, shell, and the link-style
player-bar and Now Playing artist/album buttons.

## Navigation registry (`src/renderer/navigation/navRegistry.ts`)

The sidebar is declarative. Section and item types:

```ts
interface NavItemDefinition {
  id: string
  label: string
  icon: NavIconKey
  viewId: LibraryView
  section: string
  badge?: 'albums' | 'artists' | 'tracks' | 'favorites'
  shortcut?: KeyChord | null
}

interface NavSectionDefinition {
  id: string
  label: string
  items: readonly NavItemDefinition[]
  emptyText?: string
  reorderable?: boolean
}
```

Initial sections are **Library** (Albums, Artists, Tracks, Favorites, Recently played) and a dynamic
Playlists section. `NAV_FOOTER_ITEMS` is empty until a real footer destination exists. Icons are path
data in `navIcons.ts`; no icon library and no dynamic markup. The expanded sidebar renders library
rows text-only; the compact rail restores the nav icons. `getAllNavItems()` flattens sections then
footer items.

`buildNavShortcuts()` generates `Ctrl/Cmd+1...N` in registry order (maximum nine), with ids
`nav.<itemId>` and labels such as "Go to Albums". `buildNavShortcutCommands()` maps those ids to a
view activation callback. The app combines these definitions with `DEFAULT_SHORTCUTS` for both
matching and the generated help overlay.

To add a section without touching the shell:

1. Add a `NavSectionDefinition` to `NAV_SECTIONS` (or build it dynamically and pass it to
   `buildNavModel`).
2. Add items with a `viewId` that already exists in the view registry and an icon key.
3. Register the view itself per [renderer/library-query-and-lists.md](library-query-and-lists.md);
   the sidebar renders the new section, badges, and shortcuts automatically.

A future dynamic section (for example playlists) can supply its own sections/footer items to the
same model builder. The current **Playlists** section is built by
`renderer/playlists/playlistNav.ts`, uses detail targets instead of `viewId`, has plus and upload
icon-only section actions, shows "No playlists yet" when empty, resolves each row thumbnail from the
custom cover or the first resolved track's small album cover, and marks the section `reorderable`.
A footer item uses the same item shape and is rendered below the sections.

## Sidebar model and DOM (`navModel.ts`, `sidebar.ts`)

`buildNavModel` takes `{ route, badges, collapsed, isMac, sections?, footerItems? }` and returns
section/footer item models. Rules:

- An item is active when its `viewId` is the current view. A detail uses its registered parent view
  (album detail keeps **Albums** active, artist detail keeps **Artists** active).
- The active item gets `active: true` and `ariaCurrent: 'page'`; all others get `null`.
- Badges come from the badge source and are omitted when the count is zero, negative, missing, or
  not finite.
- `collapsed` is passed through and means "compact rail": labels, headings, badges, the wordmark, and
  Back/Forward are hidden, while nav icons become visible. Shortcut labels are formatted from the
  generated definitions.

`Sidebar` renders the model into the existing `<nav>` and footer. Items are real buttons with a
visible label, badge, icon, `title` tooltip (`label (shortcut)`), and `aria-current="page"` when
active. An item with `thumbnailUrl` (playlists) renders a 24 px rounded `<img>` instead of the SVG
icon and swaps back to the icon when the image fails. Up/Down/Home/End move roving focus within the
sidebar; Enter/Space use native button activation. A `reorderable` section adds a pointer-threshold
drag on its rows in both sidebar widths, reuses the shared `ListDragController`
ghost/shift/settle animation, blocks native image drag from its thumbnails, and reports
`onReorderItem(sectionId, itemId, toIndex)` without owning persistence. The component knows nothing
about controllers.

`SidebarResizer` (`sidebarResizer.ts`) owns the splitter. It captures the pointer, applies
`--sidebar-width` to the shell, toggles `.sidebar--collapsed` and `aria-valuenow`, and reports live
and committed widths. `sidebarResizeModel.ts` holds the pure clamp/snap/compact/keyboard-step rules.

## Detail kind registry (`src/renderer/navigation/detailKinds.ts`)

A detail is `{ kind: string, id: string }`. The open registry defines, per kind:

- `parentView` (the sidebar item kept active),
- `label`,
- `detailSection` (the `AppElements` key that hosts the detail),
- `findId(context, id)` (validates against albums/artists),
- `render(id, handlers)` (dispatches to the detail renderer).

Only `album`, `artist`, and `playlist` are registered. Adding another detail
kind means adding one definition, a detail section element/key, a render handler, and the destination
item. Navigation, pruning, and the sidebar do not check for hardcoded kinds. The playlist kind has a
null `parentView`; its sidebar item is active by detail id instead of a library view.

## Navigation history (`src/renderer/navigation/navigationHistory.ts`)

`NavigationHistory` is pure (no DOM, timers, or storage). An entry is:

```ts
interface HistoryEntry {
  view: LibraryView
  detail: DetailRef | null // { kind, id }
  scrollTop: number
}
```

API: `current()`, `push(entry)`, `replaceCurrent(patch)`, `back()`, `forward()`, `canGoBack()`,
`canGoForward()`, plus `reset(entry)`, `pruneDetails(isValid)`, and `size()` for the controller and
tests.

- A push after going back drops every forward entry.
- A push identical to the current route is ignored (the scroll offset is not part of identity).
- `replaceCurrent` updates the current entry without moving the cursor.
- The stack is capped at 100 entries; the oldest entry is dropped.
- `back`/`forward` return the new current entry, or `null` at the edge.
- The stack is not persisted. At startup it holds one entry for the restored `lastView`.

## Navigation controller (`src/renderer/src/navigation.ts`)

Owns the current history and exposes `getActiveView`, `setActiveView`, `getDetail`,
`showSection`, `currentSection`, `openAlbum`, `openArtist`, `openDetail`, `goBack`, `goForward`,
`canGoBack`, `canGoForward`, `switchView`, `popRoute`, `resetStack`, and `pruneInvalidRoutes`.

- `showSection` makes exactly one section visible, closes floating menus when the visible section
  actually changes, and synchronizes the shared Library header (visible only for list views, with
  the active view's eyebrow/title).

- `openAlbum`/`openArtist` close Now Playing, store the current scroll offset, push a detail entry
  at scroll 0, refresh, and restore (top).
- `goBack`/`goForward` close Now Playing, store the current scroll offset, move the history cursor,
  refresh, and restore that entry's scroll.
- `switchView` on a different view (or from a detail) closes Now Playing, clears the pending search,
  applies the current search text, pushes a list entry at scroll 0, refreshes, restores, and persists
  UI state.
- `switchView` on the already-active list does not push; it closes Now Playing and scrolls the main
  list to the top.
- `setActiveView` resets history to one entry and is used only for startup settings restore.
- `resetStack` resets to one entry for the current view (Open Folder). `pruneInvalidRoutes` turns
  invalid detail entries back into their parent lists after a library snapshot.
- Now Playing is an overlay and never creates a history entry.
- Sidebar Back/Forward disabled states come from `canGoBack()`/`canGoForward()`.
- `Alt+ArrowLeft`/`Alt+ArrowRight` and mouse side buttons 3/4 call Back/Forward. The mouse mapping
  is pure in `mouseNavigation.ts`; the window `mouseup` glue calls `preventDefault`.

Search text stays applied across Back/Forward because only `switchView` re-applies the input value.
The old `routeStack.ts` module and its per-detail Back labels are removed.

## Scroll restore (`navigationScroll.ts`, `scrollRestore.ts`)

`scrollRestore.ts` is pure: `clampScrollTop(target, scrollHeight, clientHeight)` returns the
clamped target (0 for invalid metrics, negative targets, or non-scrolling content).

`navigationScroll.ts` maps routes to scroll containers:

| Route | Container |
| --- | --- |
| Albums list | `#album-grid` |
| Artists list | `#artist-list` |
| Tracks list | `#track-scroll` |
| Favorites list | `#favorites-scroll` |
| Recently played list | `#recent-scroll` |
| Album detail | `#detail-view` (via `detailKinds.album.detailSection`) |
| Artist detail | `#artist-detail-view` (via `detailKinds.artist.detailSection`) |
| Playlist detail | `#playlist-view` (via `detailKinds.playlist.detailSection`) |

Before leaving an entry, the controller stores its container `scrollTop` with `replaceCurrent`.
After navigation it restores on the next animation frame. For virtualized lists it waits until the
`.virtual-list-spacer` has a non-zero height; for the album grid it waits until album cards exist;
otherwise it waits for a laid-out scroller. The stored target is clamped to the real range before
assignment. A fresh push stores 0, so new navigations start at the top.

## Toolbar (`src/renderer/src/toolbar.ts`, `src/renderer/ui/sortMenu.ts`)

Owns `sortByView`, `appliedSearch`, the 150 ms search debounce, and the Library header's sort
menu. The app bar no longer contains a view switcher, sort select, or help button.

- `applyUiSettings` validates persisted view/sort keys, sets the restored view through navigation,
  and selects defaults.
- `syncViewControls` updates the scoped search placeholder/`aria-label` for the active view (using
  `Search this playlist...` / `Search this playlist` when a playlist detail is open), closes a
  stale sort menu if the view changed, and refreshes the sort button's label, `data-sort-key`, and
  `aria-expanded`.
- The sort button opens a radio-style `SortMenu` built from `getSortOptions(activeView)`, with the
  current sort checked. Selection re-renders the active view and persists through `saveUiState`.
- `applySearch` closes Now Playing if necessary, re-renders the active library view, then restores
  the appropriate section. Search still applies only to the active view.
- `focusSearch()` and `clearSearch()` are called by the shortcut command map and the search-clear
  Escape layer; the shortcut table owns Ctrl/Cmd+F, `/`, Q, and the Escape chain
  ([renderer/shortcuts.md](shortcuts.md)).
- `dispose()` clears the pending search timer and destroys the sort menu; there is no global keydown
  handler here.

The application menu is a separate `AppMenu` (`src/renderer/ui/appMenu.ts`) fed by the pure
`buildAppMenuModel` (`src/renderer/menus/appMenuModel.ts`); its Open folder/Rescan actions call the
library controller, Settings/About open the floating `AppPageDialog`, and Keyboard shortcuts opens
the help overlay. The Settings page's schema, controller, rows, and lyric-preference synchronization
are owned by [renderer/settings.md](settings.md). The search/sort definitions and validators live in
[renderer/library-query-and-lists.md](library-query-and-lists.md). The keyboard map is in
[renderer/ui-map.md](ui-map.md).

## Library snapshot and scan state (`src/renderer/src/libraryController.ts`)

Owns `albums`, `libraryIndex`, `folderName`, and `libraryEventReceived`.

- `applySnapshot` replaces the snapshot/index, reconciles the queue through the transport interface,
  prunes invalid detail entries through the registry, marks Now Playing dirty, refreshes the screen,
  and updates status/controls.
- `openFolder` / `rescanLibrary` drive the scan buttons and progress label. Opening a folder also
  resets navigation history to a single list entry.
- `initialize` loads settings first, then `getState`; a `library:updated` event that arrives first
  wins. Loaded settings are applied through the composition root's `applySettings`.
- `start()` subscribes to scan progress and library updates and returns one disposer.
- `emptyMessage` uses generic supported-audio copy; `updateStatus` and `findAlbumForTrack` keep view
  text and cover lookup out of the renderers.

Startup ordering is summarized in [flows.md](../flows.md); scan-side behavior is in
[main/library-scanning.md](../main/library-scanning.md).

## Section choice and rendering (`src/renderer/src/screen.ts`)

`ScreenController.refresh()` syncs the sort controls and sidebar, then:

- While Now Playing is open it shows the Now Playing section and leaves the hidden library DOM
  untouched, so closing restores scroll position.
- With a detail entry it re-renders the hidden library view first (so Back restores search and
  sort), resolves the detail kind registry, shows that detail section, and dispatches to its
  renderer. A missing kind or missing target pops the route and refreshes.
- Otherwise it shows the active library section and renders it.

`renderLibraryView(view)` runs `queryLibrary` with the applied search and per-view sort and hands the
results to the matching view renderer. `updateTrackHighlight()` toggles the album-detail row
highlight and refreshes the virtualized tracks list.

## View renderers (`src/renderer/src/views/*`)

Each renderer takes data plus callbacks and owns no global state. Album cards, artist rows, track
lists, and detail tracks accept optional menu callbacks so the composition root can attach context
menus without giving the views menu state.

| File | Responsibility |
| --- | --- |
| `views/albumCards.ts` | Album card and card-grid DOM shared by albums and artist detail; optional card menu callback. |
| `views/albumGrid.ts` | Albums grid plus empty state; forwards the optional card menu callback. |
| `views/artistList.ts` | Artist rows with album/track counts plus empty state; optional row menu callback. |
| `views/tracksList.ts` | Virtualized tracks list with the shared sticky column header; owns the visible track list used for queueing, exposes artist/album navigation callbacks, and takes an optional row menu callback. |
| `views/trackRow.ts` | Shared track row with a transparent play target, one navigable link per parsed artist plus an album link, favorite/remove hooks, and drag/keyboard behavior. |
| `views/trackListHeader.ts` | Track-column wrapper around the shared `ui/listHeader` sticky header, with a clock icon, an optional Recently played meta column, and a favorite-action spacer. |
| `views/favoritesView.ts` | Favorites header/status/missing-section renderer; the row list is a second `TracksList`. |
| `views/recentView.ts` | Recently played header/status/empty-state renderer; the row list is a third `TracksList` with a meta slot. |
| `views/albumDetail.ts` | Album header with Play/Shuffle, cover/year, quality line, track-list header, ordered rows, and release date/copyright/metadata block; no inline Back button. |
| `views/artistDetail.ts` | Artist header with Play/Shuffle, counts, and album grid; no inline Back button. |

`src/renderer/library/artistTracks.ts` holds the pure `getArtistTracks(artist)` helper used for
artist Play/Shuffle ordering (album year → title, then disc → track → title).

`src/renderer/src/format.ts` holds the shared `formatTime`, `smallCoverUrl`, `createCover`, and
`setCoverImage` DOM helpers, plus `attachCoverFallbacks`, used by `main.ts`.

The virtual scroller itself is owned by
[renderer/library-query-and-lists.md](library-query-and-lists.md). Playback and Now Playing are owned
by [renderer/playback.md](playback.md); album release/quality display and Track info are owned by
[renderer/metadata.md](metadata.md). Markup and accessibility are owned by
[renderer/ui-map.md](ui-map.md).
