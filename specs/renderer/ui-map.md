# UI Structure and Interaction Map

**Purpose:** the app-shell regions, element ownership, keyboard map, and accessibility contract.

**Owning source paths:** `src/renderer/index.html`, `src/renderer/src/dom.ts`,
`src/renderer/ui/trackInfoDialog.ts`, plus the controllers and components named below.

**Last verified:** 2026-12-07 against LyriX 0.1.0.

**Related:** [TechnicalSpecs.md](../TechnicalSpecs.md),
[renderer/shell-and-navigation.md](shell-and-navigation.md),
[renderer/playback.md](playback.md), [renderer/lyric-source-menu.md](lyric-source-menu.md),
[renderer/styles.md](styles.md).

## Markup regions (`src/renderer/index.html`)

- **Shell** — `.app-shell` CSS grid with `header`, `sidebar`, `resizer`, `main`, and `player` areas.
- **App bar** — application-menu trigger, `Lyrix - <folder> · N albums · N tracks` info text
  (same font/size/color for the name, hyphen, and data; folder and counts are separate spans so the
  stats can collapse) plus scan progress, and the centered scoped search box. The bar is the window
  drag region; the native caption buttons overlay the right side. Back/Forward live in the sidebar;
  the segmented view switcher is gone.
- **Library header** — shared `LIBRARY` + view title heading with the icon-only sort
  menu, shown only for Albums, Artists, Tracks, Favorites, and Recently played.
- **Sidebar** — draggable `<aside>` with a brand row (logo mark + “Lyrix” wordmark and Back/Forward)
  and a `<nav aria-label="Library navigation">` rendered from the navigation registry: one Library
  section (Albums, Artists, Tracks, Favorites, Recently played) and a dynamic Playlists section.
  Expanded rows are text-only (playlist covers stay visible); the compact rail restores the nav
  icons. A 10px transparent separator drags the width from the 64px rail to 360px; below 184px the row labels
  and the whole top row (brand + Back/Forward) hide, and each rail row becomes a 48 px square
  with a 24 px icon or a 48 px playlist cover. Playlist items carry a square
  thumbnail (custom cover, else first-track album art, else the playlist icon), a track-count
  badge, and context menu; they are pointer-reorderable within the section in both widths using the
  shared drag ghost/shift/settle animation, and a new or imported playlist appears first. The
  section header exposes icon-only plus and upload actions and shows "No playlists yet" when empty.
- **Albums view** — album grid + empty state.
- **Artists view** - artist list (one row per credited name; collab albums appear under each) +
  empty state.
- **Tracks view** - virtualized track list with a sticky Title/Artist/Album/heart/clock column
  header, one link per parsed artist plus an album link, and an empty state.
- **Favorites view** - status/action toolbar (the shared Library header owns the title), a
  virtualized favorites list with the same column header, per-name artist links and an album link,
  an exact empty state, and a collapsed missing-favorites section.
- **Recently played view** - status/action toolbar (the shared Library header owns the title),
  Record-history toggle, Clear history, Play/Shuffle, a virtualized history list with the same
  column header, per-name artist links and an album link, plus a play-count/relative-time meta
  column between the album and the heart, and a structured empty state
  (`HISTORY` eyebrow, title, body, Start recording, mono version/folder strip).
- **Album detail** — cover, title, navigable per-name artist links plus year, a mono quality-summary
  line, Play and Shuffle, a static shared `.list-header` with `#` / `Title` / clock that owns the
  inset top rule, an 8px gap
  before the first row, an ordered track list with per-row hearts, and a separator-free release
  block below the rows with a formatted release date above a standalone multi-line copyright block,
  then Genre, Label, Composer, and Catalog # rows. There is
  no visible `RELEASE` heading, no inline Back button; sidebar Back/Forward handle history.
- **Artist detail** — artist name/counts, Play and Shuffle, album grid (no inline Back button).
- **Playlist detail** - cover button with a Change cover overlay, inline-editable name that commits
  on Enter or blur, summary/status, Play/Shuffle, a bare icon-only three-dot More, a shared
  Title/Artist/Album/clock column header, a virtualized playlist list with artist/album links and
  drag/remove/missing variants, and read-only state.
- **Now Playing** - header row with Close on the left and the Translation quick toggle, lyric source
  chip, and neutral gray Track info `i` toggle on the right; body with large cover, title, per-name
  artist links, an album link, a per-track quality line, and the lyric status/scroller. No favorite
  heart on this screen.
- **Settings / About floating windows** — shared `ModalShell` dialogs with a blurred backdrop,
  header title, and close button. Settings adds its Lyrix eyebrow; About uses only its description.
  Settings is data-driven: a Library section with a Refresh-on-startup toggle and a Lyrics section
  with a Sidecar/Embedded preferred-source radio, rendered as a scrollable body with a polite
  save-status line. About is permanent and data-driven: left-aligned mono plaintext rows
  (`Label: value`) under mono section eyebrows, always-lowercase field content, icon-only Copy
  controls for the ids, and a static green/yellow/red status dot beside the LyrixData state. They
  float over the current library view without changing navigation or the active sidebar item.
- **Track info dialog** — shared `ModalShell` with `Track info` title, track summary, and
  Track/Release/Audio/native tag sections. Opened from track, queue-row, and playlist-item context
  menus and the Now Playing `i` toggle; it is a scrollable focus-trapped modal and never shows a
  filesystem path.
- **Queue panel** — fixed slide-over with context/summary header, icon-only floppy save / eraser
  clear / X close actions, Now playing/Next up/History sections, and a virtualized entry list.
- **Player bar** - floating three-region footer: 44px cover with title/artist and a heart + expand
  chevron beside it on the left; five transport buttons vertically centered between the bar top and
  the seek line, above current-time/seek/duration; 110px volume and the queue toggle on the right.
  The card toggles Now
  Playing, the track title opens the album, and the chevron is the keyboard toggle. The bar stays one
  row: volume hides at ≤900px, and the right block hides at ≤760px so the card reclaims the space.
- **Toast region** — bottom-center live region above the player bar, outside the shell grid.
- **Shortcuts overlay** — modal `role="dialog"` generated from the shortcut registry, appended to
  `<body>` with the shared blurred backdrop, category groups, focus trap, and a close button.
- **Data disclaimer** — modal `role="dialog"` with the LyrixData reason, feature list, Retry (busy
  state), and Close; shared modal chrome, focus-trapped and layer-closed.
- **Clear-history confirmation** — modal `role="dialog"` with Cancel/Confirm; shared modal chrome,
  Escape or the backdrop cancels.
- **Playlist dialogs** — shared-shell modals with the same blurred backdrop for the add-to-playlist
  picker (filter, New playlist inline row, arrow keys), the queue-save name prompt, and the import
  result (unmatched list, Open playlist). All are focus-trapped and Escape/layer-closed.
- **Audio element** — hidden `<audio id="audio">`.

Element ids are looked up once by `getAppElements()`; see
[renderer/shell-and-navigation.md](shell-and-navigation.md).

## Keyboard

Global shortcuts are declared in `renderer/shortcuts/defaultShortcuts.ts` and dispatched by one
listener; component-local keys are listed separately. The full table and matching rules are owned by
[renderer/shortcuts.md](shortcuts.md).

| Key | Action |
| --- | --- |
| `Space` | Play / pause (native button activation wins when a button is focused). |
| `N` / `Ctrl/Cmd+→` | Next track. |
| `P` / `Ctrl/Cmd+←` | Previous track (restarts when more than 3 s in). |
| `Alt+←` / `Alt+→` | Back / Forward through navigation history. |
| `Ctrl/Cmd+1`…`Ctrl/Cmd+N` | Go to the corresponding sidebar destination in registry order. |
| `J` / `L` | Seek -10 s / +10 s. |
| `Ctrl/Cmd+↑` / `Ctrl/Cmd+↓` | Volume +5% / -5%. |
| `S` | Toggle shuffle. |
| `R` | Cycle repeat. |
| `Q` | Toggle the queue panel when no text input has focus and no floating menu is open. |
| `Ctrl/Cmd+F` | Focus and select search. |
| `/` | Focus search when focus is not in a text-entry/range target. |
| `Ctrl/Cmd+O` | Open a library folder. |
| `Ctrl/Cmd+R` | Rescan the current folder. |
| `Ctrl/Cmd+,` | Open the Settings page. |
| `Ctrl/Cmd+L` | Toggle Now Playing. |
| `T` | Toggle translation when Now Playing is open and the toggle is available. |
| `F` | Toggle the current track's favorite (plain key, typing-guarded). |
| `Ctrl/Cmd+Shift+P` | Add the current track to a playlist. |
| `?` (Shift+/) | Open the keyboard-shortcuts overlay. |
| `Escape` | Close the highest-priority open layer: context menu, app menu, sort menu, Track info dialog, data disclaimer, clear-history confirmation, shortcuts overlay, Settings/About floating window, lyric source menu, queue panel, Now Playing, then clear search if focused/non-empty. |
| `Tab` in the shortcuts overlay | Cycle focus inside the dialog; Escape or the backdrop closes it. |
| `Shift+F10` / Menu key | Open the context menu for the focused track row, album card, artist row, queue row, or current-track target. |
| `Enter`/`Space` | Activate a focused lyric line. |
| `ArrowUp`/`ArrowDown`/`Home`/`End` in the sidebar | Move roving focus through sidebar items. |
| `Enter`/`Space` on a sidebar item | Activate that destination. |
| `Enter`/`Space` on a bottom-bar artist link | Navigate to that credited artist's detail. |
| `Enter`/`Space` on the bottom-bar track title | Open the current track's album. |
| `Enter`/`Space` on the bottom-bar expand chevron | Toggle Now Playing. |
| `Enter`/`Space` on a Now Playing artist/album link | Close Now Playing and navigate to that detail. |
| `Enter`/`Space`/`ArrowDown` on the source chip | Open the source menu and focus its first enabled item. |
| `ArrowUp`/`ArrowDown` in the source menu | Move focus through enabled items, skipping disabled ones and wrapping. |
| `Home`/`End` in the source menu | Focus the first/last enabled item. |
| `Enter`/`Space` in the source menu | Activate the focused source, preference, translation switch, translation row, or Reload action. |
| `Escape` in the source menu | Close the menu and return focus to the chip; does not close the queue panel or Now Playing. |
| `Tab` in the source menu | Close the menu. |
| `ArrowUp`/`ArrowDown` in a context menu | Move focus through enabled items, skipping disabled ones and wrapping. |
| `Home`/`End` in a context menu | Focus the first/last enabled item. |
| `Enter`/`Space` in a context menu | Activate the focused item. |
| `ArrowUp`/`ArrowDown` in the app menu or sort menu | Move focus through enabled items, skipping disabled ones and wrapping. |
| `Enter`/`Space` in the app menu or sort menu | Activate the focused command or sort radio option. |
| `Escape` in the app menu or sort menu | Close it and restore focus to its trigger. |
| `Escape`/`Tab` in a context menu | Close it; Escape restores focus to the origin. |
| Click/Enter/Space on the translation quick toggle | Show or hide the selected translation. |
| `Enter`/double-click on a queue row | Play that queue entry. |
| `Delete`/`Backspace` on a queue row | Remove a non-current entry. |
| `ArrowUp`/`ArrowDown` in the queue panel | Move entry focus; `Home`/`End` jump to the ends. |
| `Alt+ArrowUp`/`Alt+ArrowDown` on a Next up row | Move the entry one slot. |
| Drag a Next up row's handle | Reorder with a floating row clone, a shifting drop gap, and edge auto-scroll; `Escape` cancels. |
| `Alt+ArrowUp`/`Alt+ArrowDown` on a playlist row | Move the row one slot (disabled while filtering or read-only). |
| Drag a playlist row's handle | Reorder with the same floating clone and drop animation; `Escape` cancels. |
| Double-click/Enter on a playlist row | Play that row from the visible list. |
| `Delete`/`Backspace` on a playlist row | Remove it from the playlist. |
| Drag a playlist sidebar row | Reorder playlists within the Playlists section in both the expanded sidebar and compact rail; the shared clone/shift/settle animation applies and the order persists. |
| Drag the sidebar separator | Resize from the 64 px rail to 360 px; crossing below 184 px collapses instantly to the rail while the drag continues. |
| `←`/`→` on the focused sidebar separator | Step width by 16 px (`←` from the open edge collapses to the rail). |
| `Home`/`End` on the sidebar separator | Jump to the rail or maximum width. |
| Double-click/`Enter`/`Space` on the sidebar separator | Toggle the rail and the last open width. |

## Accessibility details

- The app-bar menu trigger exposes `aria-haspopup="menu"` and a synchronized `aria-expanded`; the
  application menu is a labelled `role="menu"` with `menuitem` rows, disabled placeholders, and
  shortcut hints. The sort trigger is an icon-only button with an accessible “Sort … by …” label,
  `aria-haspopup="menu"`, and `aria-expanded`; its sort rows are `menuitemradio` with
  `aria-checked`.
- The Track info dialog uses the same `ModalShell` contract: `role="dialog"`, `aria-modal="true"`, a
  labelled title, Tab focus trap, backdrop/close-button dismissal, focus restore, and Escape through
  the layer stack. Its rows are semantic `dl` groups. The Now Playing `i` button uses
  `aria-haspopup="dialog"`, `aria-controls="track-info-dialog"`, and a synchronized
  `aria-expanded`; it is neutral gray, not coral.
- Settings/About and the shortcuts overlay use the shared `ModalShell`: `role="dialog"`,
  `aria-modal="true"`, a labelled title, a Tab focus trap, backdrop/close-button dismissal, focus
  restore to the opener, and Escape through the layer stack. About's details render as a semantic
  `dl`; each Copy control is a labelled button and reports success through a polite live region.
  Settings uses native radio inputs in a labelled group, a `role="switch"` button with
  `aria-checked`, and a polite `role="status"` line for load/save failures.
- Sidebar items are buttons with an accessible label, a native `title` tooltip containing the label
  and shortcut, and `aria-current="page"` only on the active destination. Detail views keep their
  parent item current. Settings/About floating windows leave the library navigation untouched and
  restore focus to the application-menu trigger when closed. The sidebar separator uses
  `role="separator"` with `aria-orientation="vertical"`, `aria-label`, `aria-valuemin/max/now`, and
  full keyboard control.
- Sidebar Back/Forward buttons are disabled at the history edges and expose shortcut tooltips; they
  hide (with `Alt+←/→` still working) when the sidebar is a compact rail.
- Playlist sidebar items use `aria-current="page"` when their detail is open; the section actions
  are real icon-only buttons with accessible labels/tooltips, and row menus are real buttons/menu
  items. Thumbnails are decorative (`alt=""`), non-draggable native images because the button
  already exposes the playlist name. The header cover is a button with an explicit
  “Change playlist cover” label and is hidden for read-only playlists. Playlist row drag handles are
  decorative; a transparent row play button carries keyboard reorder/remove behavior, and the
  artist/album cells are separate focusable links.
- Playlist dialogs use `role="dialog"`, `aria-modal="true"`, a labelled title, a Tab focus trap, and
  return focus. The picker list uses `role="listbox"` rows and arrow-key focus.
- The player-bar artist and Now Playing artist links are one keyboard-focusable `.link-button` per
  parsed credit inside a non-interactive container; the album link stays one button. Track-row
  artist/album cells use the same entity-link hover. They never nest
  inside another button. The player-bar expand chevron is a button with
  `aria-expanded`/`aria-controls="now-playing-view"`; the track title opens the album and the card
  background toggles Now Playing.
- Shuffle and Repeat use `aria-pressed` with state-driven `aria-label`/`title`; Repeat also exposes
  `data-repeat` and a decorative "1" badge for repeat-one.
- The queue toggle uses `aria-pressed` and `aria-expanded`, synchronized with the panel, and exposes
  `aria-keyshortcuts="Q"`.
- The application menu's Keyboard shortcuts item exposes `?`; the overlay uses `role="dialog"`,
  `aria-modal="true"`, a labelled title, `kbd` chord labels, a Tab focus trap, and returns focus to
  its opener.
- Favorite hearts use `aria-pressed` with state-driven `aria-label`/title; the Favorites missing
  disclosure uses `aria-expanded`; the data disclaimer and clear-history confirmation use the same
  modal/focus contract.
- The Record-history toggle uses `aria-pressed` and a state-driven label.
- The queue panel is a `role="list"`; entry rows are list items, `aria-current="true"` marks the
  playing entry, the History header is a disclosure button with `aria-expanded`, and the drag clone
  is decorative.
- Context menus use `role="menu"`/`role="menuitem"`, skip disabled items while roving focus, and set
  `disabled` + `aria-disabled="true"`; separators use `role="separator"`.
- Toasts live in an `aria-live="polite"`/`aria-atomic="true"` region, are non-focusable, and never
  block pointer input.
- Playing tracks use `aria-current="true"`.
- Lyric lines are focusable buttons only when timed.
- The source chip uses `aria-haspopup="menu"` and a synchronized `aria-expanded`.
- The source popover is `role="menu"` with labelled `role="group"` sections; source and preference
  rows use `role="menuitemradio"` + `aria-checked`, the translation switch uses
  `role="menuitemcheckbox"` + `aria-checked`, Reload uses `role="menuitem"`, and disabled rows use
  `disabled` + `aria-disabled="true"`.
- The translation quick toggle uses `aria-pressed`, a model-driven `title`, and an accessible label.
- Translation elements set `lang` only when the selected option's variant is a valid language tag.
- Focus-visible outlines use the neutral border color.
- Status/progress elements use `role="status"`.

The behavior behind these attributes is owned by
[renderer/shell-and-navigation.md](shell-and-navigation.md),
[renderer/queue-panel.md](queue-panel.md),
[renderer/context-menu-and-toasts.md](context-menu-and-toasts.md),
[renderer/lyric-view.md](lyric-view.md), and
[renderer/lyric-source-menu.md](lyric-source-menu.md). The visual rules are owned by
[renderer/styles.md](styles.md).
