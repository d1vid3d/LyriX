# Styles and Visual Rules

**Purpose:** theme variables and the presentation rules for the app shell, lyric view, Now Playing,
source menu, and translation controls.

**Owning source paths:** `src/renderer/src/style.css`, `src/renderer/assets/`,
`src/renderer/styles/lyrics.css`,
`src/renderer/styles/lyricSourceMenu.css`, `src/renderer/styles/contextMenu.css`,
`src/renderer/styles/queuePanel.css`, `src/renderer/styles/toast.css`,
`src/renderer/styles/shortcutOverlay.css`, `src/renderer/styles/favorites.css`,
`src/renderer/styles/dataDisclaimer.css`, `src/renderer/styles/history.css`,
`src/renderer/styles/confirmDialog.css`, `src/renderer/styles/appPageDialog.css`.

**Last verified:** 2026-12-06 against LyriX 0.1.0.

**Related:** [TechnicalSpecs.md](../TechnicalSpecs.md),
[renderer/lyric-view.md](lyric-view.md), [renderer/lyric-source-menu.md](lyric-source-menu.md),
[renderer/queue-panel.md](queue-panel.md),
[renderer/context-menu-and-toasts.md](context-menu-and-toasts.md),
[renderer/shortcuts.md](shortcuts.md), [renderer/favorites.md](favorites.md),
[renderer/history.md](history.md), [renderer/ui-map.md](ui-map.md).

## App shell and layout (`src/renderer/src/style.css`)

Theme variables (`--bg`, `--panel`, `--border`, `--text`, `--muted`, `--accent`), app bar,
Library header, views, album grid, artist rows, track lists, detail views, floating dialogs,
player bar, and scrollbars.

App bar: `--app-bar-height` is 48px (matched by the main-process title-bar overlay), with
`--app-bar-gap`, `--app-bar-padding`, `--app-bar-search-width`,
`--app-bar-search-min-width`, `--app-bar-search-height`, `--app-bar-search-font-size`, and
`--app-bar-menu-size` for the layout. The bar is a three-column grid with equal side columns, so the
search is centered in the window; the native caption buttons overlay the empty right column. The bar
is the drag region (`-webkit-app-region: drag`); buttons/inputs are `no-drag`. macOS adds left/right
traffic-light padding. The search wrapper is a positioned pill with a decorative magnifier icon.
The app name, regular hyphen separator, and folder/count data are one muted 12px info style (same
font, size, weight, and color); the name is not styled as branding.

Library header: `--collection-header-padding`, `--collection-eyebrow-size`,
`--collection-eyebrow-spacing`, `--collection-title-size`, and `--sort-button-size` size the shared
heading above list views. The eyebrow is the sidebar section label (`Library` or `Collection`), the
title is the view heading, and the icon-only sort button sits at the right. The header is hidden for
detail views and Now Playing. Favorites/Recently played keep only their status/action toolbar below
it.

Sidebar geometry variables: `--sidebar-width` (live, default 224px), `--sidebar-min-width` (64px),
`--sidebar-max-width` (360px), and the 6 px resizer column. The resizer draws a 1 px resting line and
an accent line on hover, focus, and drag (`body.is-resizing-sidebar`); it uses `cursor: col-resize`
and disables selection while dragging. The sidebar top row is space-between: brand mark/wordmark on
the left, Back/Forward on the right. Expanded nav rows hide their `.sidebar__icon` and show text only;
playlist cover thumbnails remain. Compact rails (below 184px) hide the whole top row (brand and
Back/Forward), drop labels/headings/badges, and restore the nav icons. Rail rows are uniform 48 px
squares: 24 px nav icons, or a 48 px playlist cover that fills the rail width with rounded corners
and no extra padding. Below 900px the CSS forces the same rail and hides the resizer.

Track lists: `--track-list-header-height`, `--track-list-header-font-size`,
`--track-list-header-spacing`, `--track-list-header-action-width`, `--track-row-grid`, and
`--track-row-grid-meta` define the sticky Title/Artist/Album header and the shared row grid.
Tracks/Favorites use five columns (cover, title, artist, album, duration); Recently played adds the
meta column. The header includes a trailing spacer matching the favorite button so its columns align
with the rows.

Player bar layout: `--player-height` is 96px at every supported width and
`--player-card-max-width` is 420px. The footer is a three-column grid with equal flexible side
columns and a center column of `clamp(240px, 36vw, 500px)`. The left block is a padded track card
that hugs its content up to 420px and is left-aligned, with a 64px cover, centered title/artist text,
and a favorite heart + expand chevron at the right edge; short credits keep them next to the text,
long credits ellipsize. The chevron is a 16px muted stroke icon, brightens with the card hover/focus
state, and rotates 180° while Now Playing is open. The middle stacks the five transport buttons over
`current-time / seek / duration`; the right holds the volume slider and queue toggle. At ≤900px the
volume hides; at ≤760px the right block hides and the grid becomes `card | center`, with
`overflow: hidden` clipping the outer edges below the minimum window width. The bar never stacks.

## Lyric and Now Playing presentation (`src/renderer/styles/lyrics.css`)

All lyric and Now Playing presentation. Variables:

Now Playing layout: `.now-playing-view` is a column with a fixed header row and a flexible body.
The header is `space-between` (Close left, `.now-playing-toolbar` with Translation + lyric source
right) and sits above the body. The body is a flex row with the 280px cover/meta column and the
lyric column; below 820px it stacks. There is no favorite heart in this screen.

Settings/About floating windows reuse the modal conventions from the shortcut overlay: a fixed
full-viewport layer with a dim backdrop and a centered dialog. Variables at the top of
`styles/appPageDialog.css` cover the z-index, backdrop, width, padding, radius, background, border,
shadow, muted text, eyebrow, and description line height. The dialog has a header/title/close row and
a scrollable body with the Lyrix eyebrow and placeholder description.

| Variable | Default | Purpose |
| --- | --- | --- |
| `--lyric-font-size` | `20px` | Base lyric size. |
| `--lyric-font-size-current` | `23px` | Current-line size. |
| `--lyric-color-upcoming` | `#70707a` | Dim future lines/words. |
| `--lyric-color-past` | `#55555d` | Past/ended lines. |
| `--lyric-color-active` | `#f1f1f4` | Bright current-line text. |
| `--lyric-color-sung` | `var(--accent)` | Sung words and fill. |
| `--lyric-line-gap` | `14px` | Space between lines. |
| `--lyric-translation-font-size` | `calc(var(--lyric-font-size) * 0.8)` | Translation size under each line. |
| `--lyric-translation-color-upcoming` | `#5a5a63` | Dim future translations. |
| `--lyric-translation-color-past` | `#45454c` | Past/ended translations. |
| `--lyric-translation-color-active` | `#c9c9d2` | Current/overlapping translations. |
| `--lyric-translation-gap` | `4px` | Space between a line and its translation. |
| `--lyric-transition` | color/opacity/font-size/transform 180 ms ease | Line transitions. |
| `--lyric-transition-fast` | color 120 ms linear | Segment transitions. |

## Source menu and translation toggle (`src/renderer/styles/lyricSourceMenu.css`)

Source chip and popover presentation. It defines its own variables at the top, all derived from the
theme where possible: `--lsm-font-size`, `--lsm-small-font-size`, `--lsm-background`, `--lsm-border`,
`--lsm-text`, `--lsm-muted`, `--lsm-accent`, `--lsm-warning`, `--lsm-hover`, `--lsm-badge-background`,
`--lsm-radius`, `--lsm-radius-small`, `--lsm-radius-pill`, `--lsm-shadow`, `--lsm-padding`,
`--lsm-row-padding`, `--lsm-gap`, `--lsm-popover-min-width`, `--lsm-popover-max-width`,
`--lsm-popover-max-height`, `--lsm-z-index`, and `--lsm-disabled-opacity`.

Menu visual rules:

- The trigger is a quiet pill above the lyric scroller; the `Auto` tag is a small muted pill.
- The popover is right-aligned under the chip, has a border/shadow, scrolls when taller than
  `--lsm-popover-max-height`, and stays above the lyric area via `--lsm-z-index`.
- Rows are comfortable padded radio rows; badges are small muted pills; the `In use` pill uses the
  accent color; warning badges use `--lsm-warning`.
- Disabled rows use `--lsm-disabled-opacity` and no hover/cursor affordance.
- The Translation section reuses the preference-title styling, adds a small switch control
  (`--lsm-switch-*`), a muted hint line, and the same row/badge visuals as sources. Language badges
  are muted; alignment warnings reuse `--lsm-warning`.
- The quick translation pill reuses the trigger padding/border/radius variables and uses the accent
  color for its pressed (`aria-pressed="true"`) state.
- Focus-visible outlines use the accent color on the chip, rows, preference options, translation
  switch/rows, quick toggle, and Reload.

## Context menu (`src/renderer/styles/contextMenu.css`)

Floating menu presentation. Variables at the top: `--context-menu-x`, `--context-menu-y`,
`--context-menu-z-index`, `--context-menu-min-width`, `--context-menu-max-width`,
`--context-menu-padding`, `--context-menu-gap`, `--context-menu-radius`, `--context-menu-item-radius`,
`--context-menu-item-padding`, `--context-menu-font-size`, `--context-menu-hint-size`,
`--context-menu-background`, `--context-menu-border`, `--context-menu-hover`, `--context-menu-text`,
`--context-menu-muted`, and `--context-menu-shadow`.

The menu is `position: fixed` at the `--context-menu-x/y` custom properties (set by JS), sits above
the queue panel and source menu, and animates in with a short fade/slide. Items are full-width
buttons with hover and accent focus-visible states; disabled items dim and lose the pointer cursor;
hints are small muted text; separators are 1 px inset lines. Items with `checked` reserve a
`--context-menu-check-width` slot and use `--context-menu-check-color` for the check glyph; they are
`menuitemradio` rows in the sort menu. Closing a menu clears its rendered items.

## Queue panel (`src/renderer/styles/queuePanel.css`)

Slide-over presentation. Variables at the top: `--queue-panel-width`, `--queue-panel-z-index`,
`--queue-panel-background`, `--queue-panel-border`, `--queue-panel-radius`, `--queue-panel-shadow`,
`--queue-panel-header-padding`, `--queue-panel-row-height`, `--queue-panel-row-padding`,
`--queue-panel-row-gap`, `--queue-panel-cover-size`, `--queue-panel-muted`,
`--queue-panel-current-background`, `--queue-panel-hover`, `--queue-panel-insert-color`,
`--queue-panel-insert-height`, and `--queue-panel-insert-top`, `--queue-panel-row-shift`,
`--queue-panel-drag-x`, `--queue-panel-drag-y`, `--queue-panel-drag-width`,
`--queue-panel-drag-transition`, `--queue-panel-ghost-background`,
`--queue-panel-ghost-z-index`, `--queue-panel-action-size`, and `--queue-panel-action-icon-size`.
The panel is absolutely positioned on the right edge of the content area, above the views and Now
Playing but below the player bar and the lyric source menu. The header is fixed; the row area scrolls.
Header actions are three 28 px icon-only buttons (floppy save, trash clear, X close) with accessible
labels/tooltips and a shared hover/disabled treatment. Entry rows use a grid of drag handle / small
cover / title+artist / duration / remove. The current row
uses an accent left bar and tinted background; history rows dim. Section rows are uppercase muted
labels with a count and optional chevron. The insertion indicator is a 2 px accent line positioned by
`--queue-panel-insert-top`.

While dragging (`.queue-panel--dragging`), upcoming entry rows transition `transform` over
`--queue-panel-drag-transition` and are individually shifted by `--queue-panel-row-shift` to open the
drop hole; the source row (`.queue-entry--source`) is transparent but keeps its space. The floating
clone (`.queue-drag-ghost`) is fixed at `--queue-panel-drag-x/y` with `--queue-panel-drag-width`, sits
in a higher layer, and is non-interactive. Dragging also sets a grabbing cursor on the body.

## Toasts (`src/renderer/styles/toast.css`)

Variables: `--toast-bottom`, `--toast-z-index`, `--toast-padding`, `--toast-radius`,
`--toast-background`, `--toast-border`, `--toast-shadow`, and `--toast-font-size`. The region is fixed
bottom-center above the player bar, centered with a transform, and non-interactive. The single toast
is a small dark pill with a border/shadow, truncates long text, and fades/slides in when shown. There
is no toast stack.

## Shortcuts overlay (`src/renderer/styles/shortcutOverlay.css`)

Variables at the top: `--shortcut-overlay-z-index`, `--shortcut-overlay-backdrop`,
`--shortcut-overlay-width`, `--shortcut-overlay-max-height`, `--shortcut-overlay-padding`,
`--shortcut-overlay-radius`, `--shortcut-overlay-background`, `--shortcut-overlay-border`,
`--shortcut-overlay-shadow`, `--shortcut-overlay-muted`, `--shortcut-overlay-key-background`,
`--shortcut-overlay-key-border`, `--shortcut-overlay-key-radius`, and
`--shortcut-overlay-key-padding`.

The root is a fixed full-viewport layer with a dim backdrop and a centered dialog. The body scrolls
inside the dialog; category headings are uppercase muted labels; each row is a two-column
label/chords grid with `kbd` chips for the generated chord labels.

## Favorites (`src/renderer/styles/favorites.css`)

Variables at the top: `--favorite-size`, `--favorite-icon-size`, `--favorite-color`,
`--favorite-color-on`, `--favorites-header-padding`, `--favorites-missing-border`, and
`--favorites-missing-muted`.

The heart is a borderless 28 px button; its inline SVG uses `currentColor`, fills only for
`aria-pressed="true"`, and keeps a focus-visible ring. Tracks-view rows use a flex wrapper with the
row button and heart as siblings; album-detail list items and queue rows place the heart next to the
row. The Favorites view is a column with a fixed status/action toolbar (the shared Library header
owns the title), a scrolling virtual list, an empty state, and a bordered missing section with a
disclosure toggle.

## Data disclaimer (`src/renderer/styles/dataDisclaimer.css`)

Variables: `--data-disclaimer-z-index`, `--data-disclaimer-backdrop`, `--data-disclaimer-width`,
`--data-disclaimer-padding`, `--data-disclaimer-radius`, `--data-disclaimer-background`,
`--data-disclaimer-border`, `--data-disclaimer-shadow`, `--data-disclaimer-muted`, and
`--data-disclaimer-warning`. The modal mirrors the shortcuts overlay: dim backdrop, centered dialog,
header/close, message, warning-toned feature list, and right-aligned Retry/Close actions.

## Recently played and confirmation (`history.css`, `confirmDialog.css`)

`history.css` variables: `--recent-header-padding`, `--recent-muted`, `--recent-warning`,
`--recent-error`, `--recent-meta-size`. It styles the Recent status/action toolbar (the shared
Library header owns the title), the Record-history pressed state, the Clear button, the
Start-recording action, and the optional `.track-row-meta` slot.

`confirmDialog.css` variables: `--confirm-dialog-z-index`, `--confirm-dialog-backdrop`,
`--confirm-dialog-width`, `--confirm-dialog-padding`, `--confirm-dialog-radius`,
`--confirm-dialog-background`, `--confirm-dialog-border`, `--confirm-dialog-shadow`. It mirrors the
disclaimer modal with a danger-toned Confirm button.

## Lyric visual rules

- Upcoming lines are dim; past lines are dimmer; the current line is full opacity, slightly larger,
  and shifted right.
- Ended primary lines are dimmed.
- The current line's unsung words use `--lyric-color-active`, so the whole line reads as highlighted
  while the accent fill sweeps through it.
- Sung segments use `--lyric-color-sung`.
- The active segment uses `background-clip: text` with a left-to-right gradient: sung color up to
  `--progress`, active color after it. `-webkit-text-fill-color: transparent` reveals the gradient;
  `color` stays opaque so leaving the active state never flashes dark.
- `.lyric-translation` is a block under the line text, smaller, wrapping normally. It follows the
  line state through ancestor classes: the current line is bright, other overlapping active lines
  are slightly dimmer, and past/upcoming/ended translations stay dim. It inherits the line's
  movement/scale and transitions through the DOM hierarchy.
- Plain documents are static: no highlight, no seek cursor.
- Now Playing uses a 280 px cover column beside the lyrics; at ≤ 820 px it stacks the cover/meta above
  the lyrics.
- The bottom-bar track target gets hover/focus styling and a pointer cursor.
- Shuffle and Repeat share `.control-button`; their pressed state (`aria-pressed="true"`) uses the
  accent border/text color. `.repeat-one-badge` is an absolutely positioned accent "1" shown only for
  `data-repeat="one"`. Detail-view Play/Shuffle buttons reuse the header button styling.

For lyric presentation, JavaScript never sets inline visual styles except the `--progress` custom
property. Floating menu positions, the queue insertion indicator, drag ghost position, and row shift
distances likewise use CSS custom properties (`--context-menu-x/y`, `--queue-panel-insert-top`,
`--queue-panel-drag-x/y/width`, `--queue-panel-row-shift`). (The virtual list and layout code still
set structural inline styles such as position, height, and transform.)

Class names, `data-*` attributes, and ARIA roles are owned by [renderer/lyric-view.md](lyric-view.md),
[renderer/lyric-source-menu.md](lyric-source-menu.md), and [renderer/ui-map.md](ui-map.md).
