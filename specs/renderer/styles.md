# Styles and Visual Rules

**Purpose:** the design tokens, typography, icon system, and presentation rules for the app shell,
library views, player, Now Playing, overlays, and dialogs.

**Owning source paths:** `src/renderer/src/tokens.css`, `src/renderer/src/style.css`,
`src/renderer/assets/fonts/`, `src/renderer/assets/icons/`, and the component sheets in
`src/renderer/styles/`.

**Last verified:** 2026-12-07 against LyriX 0.1.0.

**Related:** [TechnicalSpecs.md](../TechnicalSpecs.md),
[renderer/lyric-view.md](lyric-view.md), [renderer/lyric-source-menu.md](lyric-source-menu.md),
[renderer/queue-panel.md](queue-panel.md),
[renderer/context-menu-and-toasts.md](context-menu-and-toasts.md),
[renderer/shortcuts.md](shortcuts.md), [renderer/favorites.md](favorites.md),
[renderer/history.md](history.md), [renderer/ui-map.md](ui-map.md).

## Design tokens (`src/renderer/src/tokens.css`)

> Exact values are owned by `src/renderer/src/tokens.css`. This section records the token roles and
> usage rules; the value list below is a snapshot and is not updated for value-only tuning.

`tokens.css` is imported before every component sheet. It contains the self-hosted `@font-face`
declarations and all shared values:

- Surfaces: `--canvas` `#040506`, `--ink` `#090a0c`, `--obsidian` `#121316`, `--graphite` `#1b1c1e`.
- Text: `--white` `#ffffff`, `--mist` `#e6e6e6`, `--ash` `#9c9c9d`, `--smoke` `#6a6b6c`,
  `--slate` `#2f3031`, plus the primary-button `--iron` `#454647` and disabled-input `--steel`
  `#606060`.
- Lines: `--hairline` `#1a1c1e`, `--border` `#363739` (small panels, kbd, input focus), and
  `--row-divider` `rgba(255, 255, 255, 0.04)`.
- Accent: `--coral` `#ff4040`, `--coral-hush` `#452324`. The coral allowlist is the logo, hearts,
  seek fill, active lyric marker, dropdown/radio selection, text selection, album/artist link hover
  on Now Playing, the player bar, and track rows, and the native window close hover. The queue's
  now-playing row title is also coral by contract.
- Status: `--color-info`, `--color-success`, `--color-warning`, `--color-error` (reserved; error
  doubles as coral).
- Depth: `--panel-stack` (`rgba(0,0,0,0.45) 0 10px 40px`) for every floating panel and
  `--lift-stack` for the primary action and play button only.
- Radius: 6, 8, 12, 16, 20, and pill values. Spacing, type sizes/weights, and the z-ladder
  (`60/65/70/75/80/90`) live here too.
- Tint wells (`--well-03` through `--well-09`), `--selection`, `--scrim`, `--translation-dim`,
  `--mask-solid`, and the shell sizes (`--app-bar-height: 34px`, `--player-height: 78px`,
  `--sidebar-width: 246px`, `--queue-width: 336px`).

Component CSS must consume these tokens; no component sheet contains a literal hex or rgb color.

## Typography

- `--font-ui` is Geist (400/500/600) for all proportional text. `--font-mono` is Geist Mono
  (300/400/500) for numbers, durations, counts, versions, timestamps, eyebrows, badges, kbd chips,
  and technical identifiers.
- Both fonts are self-hosted variable woff2 assets under `assets/fonts/` with OFL licenses. There is
  no font CDN or system-font fallback in the design.
- The base body is 14px/1.5 with `-webkit-font-smoothing: antialiased`.

## Icons

- The Untitled UI free pack is vendored as an inline symbol sprite in `index.html` and consumed with
  `<use href="#ui-…">`.
- Icons use a 24px viewBox, 2px stroke, round caps/joins, `fill: none`, `stroke: currentColor` (line
  icons), and `fill: currentColor` for the filled transport glyphs. The free pack has no plain pause
  glyph, so the pause symbol is a two-bar glyph in the same style.
- Named icons cover the logo, nav, search, sort, queue actions, transport, hearts, close/remove, and
  playlist actions. The logo path is inline and tinted with the coral token.

## Base rules (`style.css`)

- The canvas owns the page background; body text is white; panels use ink.
- `::selection` uses the coral tint; scrollbars are 8px with a graphite thumb and slate hover.
- `:focus-visible` uses a 1px neutral border outline, never the coral accent.
- Album/artist navigational links use the shared entity-link hover: coral, never underlined.
- The titlebar, eyebrows, table headers, and covers disable user selection.
- There are no keyframe animations; hover/motion is limited to the documented 0.12/0.15/0.2/0.25/0.3
  transitions.

## Shell and app bar

- `.app-shell` is a grid with a 34px titlebar, a `sidebar / 10px resizer / main` row, and a flat
  player row. The sidebar and main panels have 10px outer gutters and 16px radius. The shell panels
  are flat: no large panel has a border or shadow. `--panel-stack` is reserved for floating surfaces
  (menus, dialogs, the queue slide-over, toasts, and the drag ghost).
- The titlebar is 34px of canvas with a 28px hamburger, an 11px mono path strip, and an absolutely
  centered 300×24 search well. The well is a tinted 8px-radius surface with a 12px search icon and a
  bare 12px input; focus brightens the well without adding a border. At ≤1200px the album/track
  stats segment hides, at ≤1000px the well narrows to 220px, and at ≤900px the path hides.
- The path strip keeps the app name, regular hyphen, folder, and counts in one mono/smoke style.
- Sidebar: a 16px-radius ink panel with 20/22px top padding, 18px coral logo, 14/600 wordmark, 26px
  history buttons, mono section tags, 13/500 nav rows, and mono 10px counts. Expanded library rows
  are text-only; playlist cover thumbnails remain. Playlist rows use the normal pointer cursor and
  the shared drag styles. The compact rail hides the top row and restores
  24px icons and 48px playlist covers.
- The resizer is a transparent 10px gutter. A slate line appears only on hover/focus/drag; the
  large-panel border rule is not violated at rest.

## Library views

- Shared header: `LIBRARY` mono eyebrow, 24/600 title, 34px round sort trigger. The view padding is
  24px 32px 48px. Favorites and Recently played keep their status/action row below the title; the
  sort trigger remains on the title row, so those views use a two-row header rather than moving the
  app's existing sort control.
- Albums use an `auto-fill, minmax(176px, 1fr)` grid with 8px gaps. Cards are transparent at rest,
  use obsidian hover, have 8px padding, 16px radius, 12px-radius covers, 13/600 titles, and a 12px
  smoke `Artist · Year` line (the artist span keeps the plain artist text; the year is a separate
  sibling).
- Artists use borderless rows with 12px padding, obsidian hover, 14/600 name, and 12px smoke right
  meta.
- Tracks/Favorites use the virtual list as a bare table: a sticky 30px shared `.list-header` with
  mono 10px Title/Artist/Album labels, 36px covers, 13px titles, 12px ash artist/album cells, mono
  11px durations, and a 40px heart column between the last text column and the duration. Recently
  played inserts the mono meta column before the heart. Header padding and row padding align
  exactly. The duration column is right-padded 24px so the time stays inside the highlight, the
  heart is centered in its own column, and album links size to their text so the empty column does
  not trigger the coral hover. The inset top rule
  (`--space-3` on each side) is attached to the header's bottom edge, and every shared track row uses
  the same inset `--obsidian` hover/current surface: `--space-3` side insets, 8px radius, and 8px
  clearance below the rule. Album rows and queue rows keep their own surfaces.
- Favorites and Recently played show their status line and actions on the second header row. The
  Recently played empty state is a structured block: `HISTORY` eyebrow, 20/500 “Nothing played yet”,
  a 14px smoke body, the primary Start recording action, and the mono `v… | local-first | <folder>`
  strip.
- Album detail uses a 200px cover, 24/600 title, inline `Artist · Year` line with per-name artist
  links, a mono 11px smoke
  quality-summary line, Play/Shuffle actions, and a 40/1fr/auto/32 tracklist grid with mono numbers
  and durations. A static 30px shared `.list-header` carries `#` / `Title` / clock and owns the
  inset top rule on its bottom edge; the list adds 8px padding before the first row so
  hover/current backgrounds clear the rule. The release block
  below the rows has no heading and no separator: a mist 12px formatted release-date line sits
  above a standalone ash 12px copyright block (one line per value; leading `(P)`/`(C)` tokens
  display as `℗`/`©`), with a 14px date-to-copyright gap. Both sit above mono uppercase labels and a
  two-column responsive label/value grid. The app keeps its existing no-inline-back-control
  structure; sidebar history owns Back/Forward.
- Playlist detail reuses the cover/heading/action language, a mono summary line, an inset top rule,
  a bare 28px icon-only More trigger that only shows a hover well, the shared lineless track rows with
  the inset rounded hover/current surface, drag/remove variants, and a centered empty state.

## Drag reorder (`styles/drag.css`)

- The queue panel, playlist rows, and the Playlists sidebar section share one drag style:
  `.list-drag-ghost` is a fixed clone above
  the queue layer (`calc(var(--z-queue) + 1)`) with the panel shadow; `.list-drag--source` hides the
  in-flow row; `.list-drag--shifted` translates rows by `--list-drag-shift` over the 150ms transform
  transition; `.list-drag-ghost--settling` slides the clone into the drop row over 180ms while the
  shadow fades. There is no insertion line. Reorderable sidebar items keep the normal pointer cursor
  while hovering and switch to grabbing only during the drag; the compact
  rail constrains each playlist row to the 48 px square so the ghost matches the visible thumbnail.

## Player bar (`style.css`)

- The player is a flat 78px ink panel with 16px radius, no border, and 16px inner
  padding. It has a flexible left region, a 42% center region, and a flexible right region.
- Left: a content-sized card (transparent at rest, obsidian hover pill at 8px radius) with a
  44px cover, 13/600 title, 12px ash artist, favorite heart, and 34px round expand/collapse chevron.
  The title is a text-width button, so its hitbox does not stretch to the artist or action column;
  each credit turns coral only when that credit itself is hovered, with no underline. The actions
  sit beside the text, and the empty space to the card's right is not clickable.
- Center: five transport buttons (34px shuffle/prev/next/repeat, 38px play/pause) above the time /
  seek / duration row. The control row is vertically centered between the bar's top edge and the
  seek line; the skip glyphs and the play triangle use their 1px horizontal optical offsets, while
  the symmetric pause bars stay on the circle's geometric center. Times are mono 10px smoke in 38px
  columns.
- Right: 110px volume pill and 34px queue toggle.
- Seek and volume remain real range inputs for behavior, but are rendered as 4px pills: a
  `--fill` percentage paints the coral seek fill or ash volume fill over a `rgba(255,255,255,0.08)`
  track; the unfilled track brightens on hover. No native slider styling is exposed.

## Now Playing and lyrics (`styles/lyrics.css`)

- Header: ghost Close on the left; Translation, lyric-source, and neutral gray Track info `i`
  controls on the right. The info icon is 34px, `--ash` at rest, and `--white` on the same
  `--obsidian` hover as the other icon buttons; it is not a coral accent. The header owns the
  controls and has no favorite heart. The source popover is positioned under its trigger.
- Body: 300px left column / 1fr lyrics column with a 56px gap. The art is 300px at 20px radius;
  title 22/600, artist 14 ash, album 12 smoke, and one mono 11px smoke quality line under the album.
- Lyrics use exactly three text colors: unsung current-line text is `--white`; non-active lines are
  `--smoke`; the active syllable progress, already-sung syllables, and the current-line marker are
  `--coral`. Hover changes only the blur (`2.5px` → `1px`), never the color. Translations inherit
  their line color at 12px and are blurred with their line. The current line is 28px/600 and sharp;
  non-active lines are 19px/500 and blurred. The lyric scroller reserves the marker gutter and
  applies the vertical edge-fade mask.
- Timed word lyrics keep the existing karaoke classes: unsung current-line words are white; the
  active syllable is a left-to-right text-fill sweep from coral (sung progress) to white
  (remaining); completed syllables keep `lyric-seg--sung` and stay coral, so the highlight
  accumulates across the line. Plain documents are static, sharp, grey, and non-seekable. Lyric text
  has no color transitions, so only the three palette colors appear.

## Lyric source menu (`styles/lyricSourceMenu.css`)

- The trigger and quick translation toggle are ghost buttons, not outlined pills.
- The popover is a 330px borderless ink panel at z 70 with a `--panel-stack` shadow, 20px padding,
  and a scrollable max height.
- Rows are 8px-radius, transparent until hover (border + obsidian), with a 14px radio, white label,
  mono 11px detail, graphite badges, coral checked dot, and underlined In use text. Preference
  options are 12px segmented buttons; the active state uses the 0.09 tint. The translation switch is
  a small 6px-radius control; on is mist with an ink knob.
- All focus rings are neutral.

## Queue drawer (`styles/queuePanel.css`)

- Fixed at `top: 42px; right: 10px; bottom: 98px`, 336px wide, z 65, 16px radius, ink fill, no border.
- Header: 14/600 context title, mono 10px summary, and 28px round save (floppy), clear (eraser), and
  close (X) buttons. There is no divider between the header and the scroll area.
- The scroll area uses 56px virtual rows. Entries show a 16px grip, 36px cover, 12/600 title, 11px
  ash artist, mono 11px duration, 22px heart, and 12px remove X. The current row is flat obsidian
  with a coral title; history rows are at 0.45 opacity.
- Section labels use the proportional 12/500 smoke style with `· count` (except `Now playing`, which
  omits the always-one count), not mono uppercase.
- Drag reorder uses the shared `styles/drag.css` ghost, source, shift, and settle rules; there is no
  insertion line.

## Menus and overlays

- App menu: fixed at 10/38, 250px wide, z 75, 8px padding, 16px radius, no border. Items are 8px/10px
  rows with 13/500 mist text, obsidian hover, kbd-styled shortcut chips, hairline separators, and a
  mono version footer (version only; no tagline or folder name).
- Sort menu: right-aligned to its trigger, min-width 150px, z 70. Checked rows use a coral ✓ and
  white/600 text.
- Generic right-click menus use the same ink panel and item styling at z 70.
- All floating windows share `styles/modal.css`: fixed z 80, blurred `--scrim` backdrop, borderless
  ink panel with 20px padding and a 16px radius, a header with a bottom hairline, a 34px ghost close
  button, and a scrollable body. Sizes vary only by purpose: confirmation 460px, page/disclaimer
  520px, playlist/shortcuts/Track info 560px, and shortcuts cap at 74vh. There is no bordered modal.
- Scrollable bodies add `modal__body--scroll`: a 14px top margin so the thumb clears the header rule,
  12px right padding, and `scrollbar-gutter: stable` so content never touches the scrollbar or shifts
  when it appears. Future scrollable menus reuse the same rule.
- Shortcut content keeps grouped mono eyebrows and `kbd` chips; Settings keeps its Lyrix eyebrow and
  description, while About omits the eyebrow and keeps only the description; playlist dialogs keep
  their picker/list rows. About uses left-aligned plaintext rows with a mono 11px smoke label and
  ash value, an 8px row gap, and lowercase field content. Long ids are mono with an icon-only Copy
  control; the LyrixData state row carries a static 7px status dot (success/warning/error). Settings
  uses mono section eyebrows, 13px mist labels, 12px ash descriptions, a neutral pill switch, an
  inline native-radio group, 10px row padding without divider lines, and a 12px polite status line;
  its modal body uses the shared scroll gutter. Track info uses a 560px modal, a bordered summary, mono uppercase section
  eyebrows, a 132px label/value grid, 12px mist values, and pre-wrapped native tag text. Toasts are
  graphite pills above the player and are not modal windows.

## Verification

The computed-style and visual checks are owned by
[testing-and-verification.md](../testing-and-verification.md).
