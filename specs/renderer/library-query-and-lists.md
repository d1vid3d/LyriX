# Library Query and Virtual Lists

**Purpose:** the pure library index/search/sort registry and the fixed-row virtual scroller used by
the tracks view.

**Owning source paths:** `src/renderer/library/query.ts`, `src/renderer/ui/virtualList.ts`.

**Last verified:** 2026-12-06 against LyriX 0.1.0.

**Related:** [TechnicalSpecs.md](../TechnicalSpecs.md) (invariants 8 and 10),
[renderer/shell-and-navigation.md](shell-and-navigation.md),
[performance.md](../performance.md), [testing-and-verification.md](../testing-and-verification.md).

## Pure index, views, search, sort (`src/renderer/library/query.ts`)

- `normalizeText` strips diacritics, lowercases, trims, and collapses whitespace.
- `filterBySearch` requires **every** query word to appear in the item's precomputed `searchText`.
- `VIEWS` is the registry for albums, artists, tracks, favorites, and recent:
  - Each view has a label, `Library` eyebrow, search placeholder, default sort, sort map, and item
    builder.
  - Albums: title, artist, year.
  - Artists: name, track count.
  - Tracks: title, artist, album.
  - Favorites: Recently added (default), title, artist, album; items are built from the current
    albums filtered by the favorites ids and carry `addedAt`.
  - Recent: Last played (default), Most played, title, artist, album; items are built from the
    resolved history list and carry `lastPlayedAt`/`playCount`. Its display label is
    **Recently played**.
- `buildLibraryIndex(albums, favorites?, history?)` precomputes items for all views once per
  snapshot. Favorites and history inputs are plain `{ ids, addedAt }` / `{ items }`; the registry
  never depends on the DOM or controllers.
- `queryLibrary(index, { view, search, sort })` filters and sorts without touching the DOM.
- `getViewIds`, `getSortOptions`, `getDefaultSort`, `isLibraryView`, `isSortKey` support the UI and
  validate persisted values. `getViewHeading` returns the shared `Library` eyebrow/title;
  `getSearchPlaceholder`/`getSearchLabel` supply the scoped app-bar search copy.
- Artists are grouped by every name in `album.albumArtistNames` (falling back to the raw album
  artist). A collab album appears once under each credited artist and counts toward each one's album
  and track totals. Display strings keep the full credit.

The persisted view/sort values that these helpers validate are written by the toolbar
([renderer/shell-and-navigation.md](shell-and-navigation.md)) and normalized by
[persistence.md](../persistence.md). The shared Library header's sort button opens a radio menu
built from `getSortOptions`; view selection is rendered by the registry-driven sidebar, which maps
each item to a `viewId` from `getViewIds()`. The test coverage for every view, sort key, and artist
grouping is listed in [testing-and-verification.md](../testing-and-verification.md).

## Fixed-row virtual scroller (`src/renderer/ui/virtualList.ts`)

- Builds a spacer with the full height and an absolutely positioned window inside it.
- An optional sticky `header` element (the track column labels) is kept above the spacer so it stays
  visible while the rows scroll. The shared track headers use a clock icon for the duration column.
- Renders only the visible rows plus an overscan buffer (default 4) above and below.
- Re-renders on scroll via `requestAnimationFrame` and on container resize via `ResizeObserver`.
- `setItems(items, { preserveScroll })` resets scroll and invalidates by default, or keeps the current
  scroll offset when `preserveScroll` is `true`; `refresh` re-renders the current window (used when the
  playing highlight changes); `destroy` removes listeners and DOM.
- Used by the tracks view with 52 px rows, the favorites/recent lists with 52 px rows, the playlist
  list with 56 px rows, and the queue panel with 56 px rows.

The tracks view renderer that supplies rows is owned by
[renderer/shell-and-navigation.md](shell-and-navigation.md). The scrolling/animation budget is
summarized in [performance.md](../performance.md).
