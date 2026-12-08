#!/usr/bin/env node
// Tier 1: the required end-to-end smoke flow. Fast, deterministic, and focused on the path a
// user actually takes: scan -> open album -> play -> read lyrics -> seek -> switch tracks ->
// open/close Now Playing -> preserve view state.
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { copyFixtureTree, launchApp, makeTempRoot, stopAllApps } from './lib/app.mjs'
import { delay } from './lib/cdp.mjs'
import {
  blurActiveElement,
  clickAlbum,
  clickAppMenuItem,
  clickMenuItem,
  clickSelector,
  clickTrack,
  clickView,
  NOW_PLAYING_STATE_EXPRESSION,
  pressKey,
  readAppMenu,
  readAppMenuFooter,
  readNowPlaying,
  readSortOptions,
  readState,
  readTrackInfoDialog,
  rightClickSelector,
  setSearch
} from './lib/dom.mjs'
import { runSuite } from './lib/runner.mjs'

const EXPECTED_LINE_TEXT = 'First line of the song|Second line follows|Third line ends here'
const SIDECAR_LYRICS = [
  '[00:00.50]First line of the song',
  '[00:02.00]Second line follows',
  '[00:04.00]Third line ends here'
].join('\n')

async function main(runner, ctx) {
  const { cdp } = ctx
  const packageJson = JSON.parse(
    await fs.readFile(new URL('../../package.json', import.meta.url), 'utf8')
  )

  runner.step('startup and scan')
  await cdp.waitFor(
    'one album card',
    `document.querySelectorAll('#album-grid .album-card').length === 1`
  )
  let ui = await readState(cdp)
  runner.equal('window title', ui.title, 'LyriX')
  runner.equal('one library album', ui.albums.length, 1)
  runner.equal('album title', ui.albums[0]?.title, 'Lyric Album')
  runner.equal('album artist', ui.albums[0]?.artist, 'Lyric Artist')
  runner.check(
    'status counts after startup scan',
    /^music · 1 album · 20 tracks$/.test(ui.status),
    ui.status
  )
  const appMenuItems = await readAppMenu(cdp)
  const rescanItem = appMenuItems?.find((item) => item.id === 'rescan')
  runner.equal('app menu enables rescan once a folder is loaded', rescanItem?.disabled, false)
  const appMenuFooter = await readAppMenuFooter(cdp)
  runner.equal('app menu footer shows only the version', appMenuFooter, `v${packageJson.version}`)

  const appBar = await cdp.evaluate(`(() => {
    const bar = document.querySelector('.app-bar')
    const barRect = bar.getBoundingClientRect()
    const searchRect = document.querySelector('.app-bar__search').getBoundingClientRect()
    const brandStyle = getComputedStyle(document.querySelector('.app-bar__brand'))
    const statusStyle = getComputedStyle(document.querySelector('#status'))
    return {
      hasBar: Boolean(bar),
      menu: Boolean(document.querySelector('#app-menu-button')),
      brand: document.querySelector('.app-bar__brand')?.textContent ?? '',
      statusInBar: Boolean(document.querySelector('#status')?.closest('.app-bar')),
      searchInBar: Boolean(document.querySelector('#search')?.closest('.app-bar')),
      separator: document.querySelector('.app-bar__separator')?.textContent ?? '',
      sameInfoStyle:
        brandStyle.fontFamily === statusStyle.fontFamily &&
        brandStyle.fontSize === statusStyle.fontSize &&
        brandStyle.fontWeight === statusStyle.fontWeight &&
        brandStyle.color === statusStyle.color,
      searchCentered:
        Math.abs(
          (searchRect.left + searchRect.right) / 2 - (barRect.left + barRect.right) / 2
        ) <= 2,
      legacyControls: Boolean(
        document.querySelector('#open-folder, #rescan, #sort-select, #shortcuts-help')
      )
    }
  })()`)
  runner.check(
    'app bar owns the menu, title, status, and centered search',
    appBar.hasBar &&
      appBar.menu &&
      appBar.brand === 'Lyrix' &&
      appBar.statusInBar &&
      appBar.searchInBar &&
      appBar.separator === '-' &&
      appBar.sameInfoStyle &&
      appBar.searchCentered &&
      !appBar.legacyControls,
    JSON.stringify(appBar)
  )

  const sidebarState = await cdp.evaluate(`(() => ({
    items: document.querySelectorAll('#sidebar-nav button[data-view]').length,
    activeView: document.querySelector('#sidebar-nav [aria-current="page"]')?.dataset.view ?? '',
    sections: [...document.querySelectorAll('.sidebar__heading')].map((node) => node.textContent)
  }))()`)
  runner.equal('sidebar exposes every library destination', sidebarState.items, 5)
  runner.equal('sidebar marks the active view', sidebarState.activeView, 'albums')
  runner.equal(
    'sidebar groups sections',
    JSON.stringify(sidebarState.sections),
    JSON.stringify(['Library', 'Playlists'])
  )

  const sidebarChrome = await cdp.evaluate(`(() => ({
    brandSymbol: document.querySelector('#sidebar .sidebar__brand-mark use')?.getAttribute('href') ?? '',
    brandTag: document.querySelector('#sidebar .sidebar__brand-mark')?.tagName ?? '',
    wordmark: document.querySelector('#sidebar .sidebar__brand-text')?.textContent ?? '',
    backInSidebar: Boolean(document.querySelector('#sidebar #nav-back')),
    forwardInSidebar: Boolean(document.querySelector('#sidebar #nav-forward')),
    navInHeader: Boolean(document.querySelector('.app-bar #nav-back')),
    width: getComputedStyle(document.querySelector('#app-shell')).getPropertyValue('--sidebar-width').trim()
  }))()`)
  runner.check(
    'sidebar shows the app mark and wordmark',
    sidebarChrome.brandSymbol === '#ui-logo' &&
      sidebarChrome.brandTag.toLowerCase() === 'svg' &&
      sidebarChrome.wordmark === 'Lyrix',
    JSON.stringify(sidebarChrome)
  )
  runner.check(
    'back and forward live in the sidebar top row',
    sidebarChrome.backInSidebar && sidebarChrome.forwardInSidebar && !sidebarChrome.navInHeader,
    JSON.stringify(sidebarChrome)
  )
  runner.equal('sidebar starts at the default width', sidebarChrome.width, '246px')
  runner.equal(
    'expanded sidebar hides nav icons',
    await cdp.evaluate(
      `getComputedStyle(document.querySelector('#sidebar-nav button[data-view="albums"] .sidebar__icon')).display`
    ),
    'none'
  )

  const playlistActions = await cdp.evaluate(`(() =>
    [...document.querySelectorAll('[data-section-action]')].map((button) => ({
      id: button.dataset.sectionAction ?? '',
      label: button.getAttribute('aria-label') ?? '',
      title: button.title,
      text: (button.textContent ?? '').trim(),
      icon: Boolean(button.querySelector('svg.sidebar__action-icon'))
    }))
  )()`)
  runner.check(
    'playlist section actions are icon-only plus and upload buttons',
    playlistActions.length === 2 &&
      playlistActions[0].id === 'new-playlist' &&
      playlistActions[0].label === 'New playlist' &&
      playlistActions[0].text === '' &&
      playlistActions[0].icon &&
      playlistActions[1].id === 'import-playlist' &&
      playlistActions[1].label === 'Import playlist…' &&
      playlistActions[1].text === '' &&
      playlistActions[1].icon,
    JSON.stringify(playlistActions)
  )

  await cdp.evaluate(`(() => {
    const handle = document.querySelector('#sidebar-resizer')
    handle.focus()
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }))
  })()`)
  await cdp.waitFor(
    'sidebar collapses to the rail',
    `document.querySelector('#sidebar').classList.contains('sidebar--collapsed') &&
      document.querySelector('#sidebar-resizer').getAttribute('aria-valuenow') === '64' &&
      getComputedStyle(document.querySelector('.sidebar__top')).display === 'none'`
  )
  runner.check(
    'collapsed sidebar removes the brand row and nav buttons',
    await cdp.evaluate(
      `getComputedStyle(document.querySelector('.sidebar__top')).display === 'none' &&
        document.querySelector('#nav-back').getBoundingClientRect().width === 0 &&
        document.querySelector('.sidebar__brand-mark').getBoundingClientRect().width === 0`
    )
  )
  runner.equal(
    'collapsed sidebar shows nav icons',
    await cdp.evaluate(
      `getComputedStyle(document.querySelector('#sidebar-nav button[data-view="albums"] .sidebar__icon')).display`
    ),
    'block'
  )

  await cdp.evaluate(`(() => {
    const handle = document.querySelector('#sidebar-resizer')
    handle.focus()
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }))
  })()`)
  await cdp.waitFor(
    'sidebar expands to the maximum width',
    `!document.querySelector('#sidebar').classList.contains('sidebar--collapsed') &&
      document.querySelector('#sidebar-resizer').getAttribute('aria-valuenow') === '360' &&
      getComputedStyle(document.querySelector('.sidebar__nav-buttons')).display !== 'none'`
  )

  await cdp.evaluate(`(() => {
    const handle = document.querySelector('#sidebar-resizer')
    handle.focus()
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
  })()`)
  await cdp.waitFor(
    'sidebar width persists through settings',
    `(async () => (await window.library.getSettings()).sidebarWidth === 328)()`
  )
  await cdp.evaluate(`(() => {
    const handle = document.querySelector('#sidebar-resizer')
    handle.focus()
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }))
    handle.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
  })()`)
  await cdp.waitFor(
    'double click restores the last open width',
    `document.querySelector('#sidebar-resizer').getAttribute('aria-valuenow') === '328' &&
      !document.querySelector('#sidebar').classList.contains('sidebar--collapsed')`
  )
  runner.equal(
    'reopened sidebar hides nav icons again',
    await cdp.evaluate(
      `getComputedStyle(document.querySelector('#sidebar-nav button[data-view="albums"] .sidebar__icon')).display`
    ),
    'none'
  )

  // Dragging across the compact threshold must collapse instantly, not on release.
  const resizerPoint = await cdp.evaluate(`(() => {
    const rect = document.querySelector('#sidebar-resizer').getBoundingClientRect()
    return { x: rect.x + rect.width / 2, y: rect.y + 40 }
  })()`)
  await cdp.send('Input.dispatchMouseEvent', {
    type: 'mousePressed',
    x: resizerPoint.x,
    y: resizerPoint.y,
    button: 'left',
    buttons: 1,
    clickCount: 1
  })
  await cdp.send('Input.dispatchMouseEvent', {
    type: 'mouseMoved',
    x: resizerPoint.x - 200,
    y: resizerPoint.y,
    button: 'left',
    buttons: 1
  })
  await cdp.waitFor(
    'sidebar collapses while the drag is still held',
    `document.querySelector('#sidebar').classList.contains('sidebar--collapsed') &&
      document.querySelector('#sidebar-resizer').getAttribute('aria-valuenow') === '64'`
  )
  await cdp.send('Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    x: resizerPoint.x - 200,
    y: resizerPoint.y,
    button: 'left',
    buttons: 0,
    clickCount: 1
  })
  await cdp.evaluate(
    `document.querySelector('#sidebar-resizer').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))`
  )
  await cdp.waitFor(
    'double click reopens after the drag collapse',
    `document.querySelector('#sidebar-resizer').getAttribute('aria-valuenow') === '328'`
  )

  runner.step('app bar, collection header, sorting, and app pages')
  const albumHeader = await readState(cdp)
  runner.check(
    'Library header shows the Library section above Albums',
    !albumHeader.collection.hidden &&
      albumHeader.collection.eyebrow === 'Library' &&
      albumHeader.collection.title === 'Albums',
    JSON.stringify(albumHeader.collection)
  )
  runner.equal(
    'albums use the album search placeholder',
    albumHeader.searchPlaceholder,
    'Search albums…'
  )

  const albumSorts = await readSortOptions(cdp)
  runner.equal(
    'sort menu lists the album sorts',
    albumSorts.map((option) => option.key),
    ['title', 'artist', 'year']
  )
  runner.equal(
    'sort menu checks the current sort',
    albumSorts.find((option) => option.checked)?.key,
    'title'
  )

  for (const [view, section, title, placeholder] of [
    ['artists', 'Library', 'Artists', 'Search artists…'],
    ['tracks', 'Library', 'Tracks', 'Search tracks…'],
    ['favorites', 'Library', 'Favorites', 'Search favorites…'],
    ['recent', 'Library', 'Recently played', 'Search recent…']
  ]) {
    await clickView(cdp, view)
    await cdp.waitFor(
      `${view} view visible`,
      `document.querySelector('#sidebar-nav [aria-current="page"]')?.dataset.view === ${JSON.stringify(view)}`
    )
    const state = await readState(cdp)
    runner.equal(`${view} collection eyebrow`, state.collection.eyebrow, section)
    runner.equal(`${view} collection title`, state.collection.title, title)
    runner.equal(`${view} search placeholder`, state.searchPlaceholder, placeholder)
    runner.check(`${view} collection header is visible`, !state.collection.hidden)

    if (view === 'tracks' || view === 'favorites' || view === 'recent') {
      const scroll = `#${view === 'tracks' ? 'track' : view}-scroll`
      const listHeader = await cdp.evaluate(`(() => {
        const root = document.querySelector('${scroll} .list-header')
        const cells = [...root.querySelectorAll('.list-header__cell')]
        const row = document.querySelector('${scroll} .track-row')
        const heart = row?.querySelector('.favorite-button')
        const duration = row?.querySelector('.track-row-duration')
        const album = row?.querySelector('.track-row-album')
        const meta = row?.querySelector('.track-row-meta')
        const lastText = meta ?? album
        const left = (element) => element.getBoundingClientRect().left
        const right = (element) => element.getBoundingClientRect().right
        return {
          labels: cells.map((cell) => cell.textContent ?? ''),
          timeIcon:
            cells[cells.length - 1]?.querySelector('use')?.getAttribute('href') ?? '',
          meta: root.classList.contains('list-header--meta'),
          aligned: row
            ? Math.abs(left(cells[1]) - left(row.querySelector('.track-row-title'))) <= 2 &&
              Math.abs(left(cells[2]) - left(row.querySelector('.track-row-artist'))) <= 2 &&
              Math.abs(left(cells[3]) - left(row.querySelector('.track-row-album'))) <= 2
            : null,
          heartBetween:
            !!heart && !!duration && !!lastText
              ? right(lastText) < left(heart) && right(heart) < left(duration)
              : null,
          durationInset: row && duration ? Math.round(right(row) - right(duration)) : null,
          durationPadding: duration
            ? parseFloat(getComputedStyle(duration).paddingRight)
            : null
        }
      })()`)
      const expectedLabels =
        view === 'recent'
          ? ['', 'Title', 'Artist', 'Album', '', '', '']
          : ['', 'Title', 'Artist', 'Album', '', '']
      runner.check(
        `${view} track list header has the expected columns`,
        JSON.stringify(listHeader.labels) === JSON.stringify(expectedLabels) &&
          listHeader.timeIcon === '#ui-clock' &&
          listHeader.meta === (view === 'recent') &&
          (view !== 'tracks' || listHeader.aligned === true) &&
          (listHeader.heartBetween === null
            ? true
            : listHeader.heartBetween === true &&
              listHeader.durationInset !== null &&
              listHeader.durationInset >= 16 &&
              listHeader.durationPadding !== null &&
              listHeader.durationPadding >= 24) &&
          (view !== 'tracks' || listHeader.heartBetween === true),
        JSON.stringify(listHeader)
      )
    }
  }

  runner.step('tracks: artist and album links')
  await clickView(cdp, 'tracks')
  await setSearch(cdp, 'Word Test')
  await cdp.waitFor(
    'one track row for link test',
    `document.querySelectorAll('#track-scroll .track-row').length === 1`
  )
  const artistLinkClicked = await cdp.evaluate(`(() => {
    const link = document.querySelector('#track-scroll .track-row .track-row-artist .link-button')
    if (!link) return false
    link.click()
    return true
  })()`)
  runner.check('track row artist is a link', artistLinkClicked)
  await cdp.waitFor(
    'artist detail from track row',
    `document.querySelector('#artist-detail-view').hidden === false &&
      document.querySelector('#artist-name').textContent === 'Lyric Artist'`
  )
  await clickSelector(cdp, '#nav-back')
  await cdp.waitFor(
    'tracks restored from artist link',
    `document.querySelector('#tracks-view').hidden === false`
  )
  await setSearch(cdp, 'Word Test')
  await cdp.waitFor(
    'one track row for album link',
    `document.querySelectorAll('#track-scroll .track-row').length === 1`
  )
  const albumHitbox = await cdp.evaluate(`(() => {
    const album = document.querySelector('#track-scroll .track-row .track-row-album.track-row-link')
    const column = document.querySelectorAll('#track-scroll .list-header__cell')[3]
    if (!album || !column) return null
    const rect = album.getBoundingClientRect()
    return {
      albumWidth: rect.width,
      columnWidth: column.getBoundingClientRect().width,
      outsideX: rect.right + 8,
      insideX: rect.x + rect.width / 2,
      y: rect.top + rect.height / 2
    }
  })()`)
  await cdp.send('Input.dispatchMouseEvent', {
    type: 'mouseMoved',
    x: albumHitbox.outsideX,
    y: albumHitbox.y
  })
  await delay(80)
  const albumGapHover = await cdp.evaluate(`(() => {
    const style = getComputedStyle(document.querySelector('#track-scroll .track-row-album'))
    return { color: style.color, decoration: style.textDecorationLine }
  })()`)
  runner.check(
    'album link hitbox stops at its text, not the whole column',
    albumHitbox.albumWidth < albumHitbox.columnWidth &&
      albumGapHover.color !== 'rgb(255, 64, 64)' &&
      albumGapHover.decoration === 'none',
    JSON.stringify({ albumHitbox, albumGapHover })
  )
  await cdp.send('Input.dispatchMouseEvent', {
    type: 'mouseMoved',
    x: albumHitbox.insideX,
    y: albumHitbox.y
  })
  await delay(80)
  const albumTextHover = await cdp.evaluate(`(() => {
    const style = getComputedStyle(document.querySelector('#track-scroll .track-row-album'))
    return { color: style.color, decoration: style.textDecorationLine }
  })()`)
  runner.check(
    'album link still turns coral over its text without underline',
    albumTextHover.color === 'rgb(255, 64, 64)' && albumTextHover.decoration === 'none',
    JSON.stringify(albumTextHover)
  )
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 10, y: 300 })

  const albumLinkClicked = await cdp.evaluate(`(() => {
    const link = document.querySelector('#track-scroll .track-row .track-row-album.track-row-link')
    if (!link) return false
    link.click()
    return true
  })()`)
  runner.check('track row album is a link', albumLinkClicked)
  await cdp.waitFor(
    'album detail from track row',
    `document.querySelector('#detail-view').hidden === false &&
      document.querySelector('#detail-title').textContent === 'Lyric Album'`
  )
  await clickSelector(cdp, '#nav-back')
  await cdp.waitFor(
    'tracks restored from album link',
    `document.querySelector('#tracks-view').hidden === false`
  )
  await setSearch(cdp, '')

  await clickView(cdp, 'albums')
  await cdp.waitFor(
    'albums restored after the header tour',
    `document.querySelector('#grid-view').hidden === false`
  )

  runner.check('Settings opens from the app menu', await clickAppMenuItem(cdp, 'Settings'))
  await cdp.waitFor(
    'Settings dialog visible',
    `document.querySelector('#app-page-settings').hidden === false`
  )
  const settingsDialog = await cdp.evaluate(`(() => {
    const root = document.querySelector('#app-page-settings')
    const dialog = root.querySelector('.app-page-dialog__dialog')
    const backdrop = root.querySelector('.modal__backdrop')
    const header = root.querySelector('.modal__header')
    const rect = dialog.getBoundingClientRect()
    return {
      role: dialog.getAttribute('role'),
      modal: dialog.getAttribute('aria-modal'),
      title: dialog.querySelector('.app-page-dialog__title')?.textContent ?? '',
      centered:
        Math.abs(rect.left + rect.width / 2 - window.innerWidth / 2) <= 2 &&
        Math.abs(rect.top + rect.height / 2 - window.innerHeight / 2) <= 2,
      focused: document.activeElement === dialog,
      collectionHidden: document.querySelector('#collection-header').hidden,
      activeView: document.querySelector('#sidebar-nav [aria-current="page"]')?.dataset.view ?? '',
      rootModal: root.classList.contains('modal'),
      backdropBlur: backdrop ? getComputedStyle(backdrop).backdropFilter : '',
      borderWidth: getComputedStyle(dialog).borderTopWidth,
      headerRule: header ? getComputedStyle(header).borderBottomWidth : '',
      zIndex: getComputedStyle(root).zIndex
    }
  })()`)
  runner.check(
    'Settings is a focused floating modal over the library',
    settingsDialog.role === 'dialog' &&
      settingsDialog.modal === 'true' &&
      settingsDialog.title === 'Settings' &&
      settingsDialog.centered &&
      settingsDialog.focused &&
      !settingsDialog.collectionHidden &&
      settingsDialog.activeView === 'albums',
    JSON.stringify(settingsDialog)
  )
  runner.check(
    'Settings uses the shared blurred modal chrome',
    settingsDialog.rootModal &&
      settingsDialog.backdropBlur === 'blur(8px)' &&
      settingsDialog.borderWidth === '0px' &&
      settingsDialog.headerRule === '1px' &&
      settingsDialog.zIndex === '80',
    JSON.stringify(settingsDialog)
  )
  await cdp.waitFor(
    'Settings controls rendered',
    `document.querySelectorAll('#app-page-settings .settings-row').length === 2`
  )
  const settingsContent = await cdp.evaluate(`(() => {
    const root = document.querySelector('#app-page-settings')
    const body = root.querySelector('.modal__body')
    const toggle = root.querySelector('[data-setting="rescanOnStartup"] .settings-toggle')
    const sidecar = root.querySelector(
      'input[name="setting-lyricPreference"][value="sidecar"]'
    )
    const embedded = root.querySelector(
      'input[name="setting-lyricPreference"][value="embedded"]'
    )
    return {
      sections: [...root.querySelectorAll('.settings-section__title')].map(
        (element) => element.textContent ?? ''
      ),
      labels: [...root.querySelectorAll('.settings-row__label')].map(
        (element) => element.textContent ?? ''
      ),
      scrollable: body?.classList.contains('modal__body--scroll') ?? false,
      gutter: body ? getComputedStyle(body).scrollbarGutter : '',
      toggleRole: toggle?.getAttribute('role') ?? '',
      toggleChecked: toggle?.getAttribute('aria-checked') ?? '',
      sidecarChecked: sidecar?.checked ?? false,
      embeddedChecked: embedded?.checked ?? false
    }
  })()`)
  runner.check(
    'Settings groups the library and lyric preferences',
    settingsContent.sections.join('|') === 'Library|Lyrics' &&
      settingsContent.labels.join('|') === 'Refresh on startup|Preferred source',
    JSON.stringify(settingsContent)
  )
  runner.check(
    'Settings uses a scrollable shared modal body',
    settingsContent.scrollable && settingsContent.gutter === 'stable',
    JSON.stringify(settingsContent)
  )
  runner.check(
    'Settings starts from the current defaults',
    settingsContent.toggleRole === 'switch' &&
      settingsContent.toggleChecked === 'true' &&
      settingsContent.sidecarChecked &&
      !settingsContent.embeddedChecked,
    JSON.stringify(settingsContent)
  )

  await cdp.evaluate(
    `document.querySelector('#app-page-settings [data-setting="rescanOnStartup"] .settings-toggle').click()`
  )
  await cdp.waitFor(
    'refresh-on-startup setting saved',
    `(async () => (await window.library.getSettings()).rescanOnStartup === false)()`
  )
  const toggleOff = await cdp.evaluate(
    `document.querySelector('#app-page-settings [data-setting="rescanOnStartup"] .settings-toggle').getAttribute('aria-checked')`
  )
  runner.equal('Settings persists the startup refresh toggle', toggleOff, 'false')

  await cdp.evaluate(
    `document.querySelector('#app-page-settings input[name="setting-lyricPreference"][value="embedded"]').click()`
  )
  await cdp.waitFor(
    'preferred lyric source saved',
    `(async () => (await window.library.getSettings()).lyricPreference === 'embedded')()`
  )
  const embeddedChecked = await cdp.evaluate(
    `document.querySelector('#app-page-settings input[name="setting-lyricPreference"][value="embedded"]').checked`
  )
  runner.check('Settings persists the preferred lyric source', embeddedChecked)

  await pressKey(cdp, 'Escape')
  await cdp.waitFor(
    'Settings dialog closed after changes',
    `document.querySelector('#app-page-settings').hidden === true`
  )
  await clickAppMenuItem(cdp, 'Settings')
  await cdp.waitFor(
    'Settings reopened',
    `document.querySelector('#app-page-settings').hidden === false &&
      document.querySelectorAll('#app-page-settings .settings-row').length === 2`
  )
  const reopenedSettings = await cdp.evaluate(`(() => {
    const root = document.querySelector('#app-page-settings')
    const toggle = root.querySelector('[data-setting="rescanOnStartup"] .settings-toggle')
    const embedded = root.querySelector(
      'input[name="setting-lyricPreference"][value="embedded"]'
    )
    return {
      toggleChecked: toggle?.getAttribute('aria-checked') ?? '',
      embeddedChecked: embedded?.checked ?? false
    }
  })()`)
  runner.check(
    'Settings reopens with the saved values',
    reopenedSettings.toggleChecked === 'false' && reopenedSettings.embeddedChecked,
    JSON.stringify(reopenedSettings)
  )

  await cdp.evaluate(
    `document.querySelector('#app-page-settings [data-setting="rescanOnStartup"] .settings-toggle').click()`
  )
  await cdp.evaluate(
    `document.querySelector('#app-page-settings input[name="setting-lyricPreference"][value="sidecar"]').click()`
  )
  await cdp.waitFor(
    'default settings restored',
    `(async () => {
      const settings = await window.library.getSettings()
      return settings.rescanOnStartup === true && settings.lyricPreference === 'sidecar'
    })()`
  )
  await pressKey(cdp, 'Escape')
  await cdp.waitFor(
    'Settings dialog closed',
    `document.querySelector('#app-page-settings').hidden === true`
  )

  runner.check('About opens from the app menu', await clickAppMenuItem(cdp, 'About LyriX'))
  await cdp.waitFor(
    'About dialog visible',
    `document.querySelector('#app-page-about').hidden === false`
  )
  const aboutTitle = await cdp.evaluate(
    `document.querySelector('#app-page-about .app-page-dialog__title')?.textContent ?? ''`
  )
  runner.equal('About dialog title', aboutTitle, 'About LyriX')
  const aboutChrome = await cdp.evaluate(`(() => {
    const root = document.querySelector('#app-page-about')
    const dialog = root.querySelector('.app-page-dialog__dialog')
    const backdrop = root.querySelector('.modal__backdrop')
    return {
      rootModal: root.classList.contains('modal'),
      backdropBlur: backdrop ? getComputedStyle(backdrop).backdropFilter : '',
      borderWidth: getComputedStyle(dialog).borderTopWidth,
      zIndex: getComputedStyle(root).zIndex
    }
  })()`)
  runner.check(
    'About uses the shared blurred modal chrome',
    aboutChrome.rootModal &&
      aboutChrome.backdropBlur === 'blur(8px)' &&
      aboutChrome.borderWidth === '0px' &&
      aboutChrome.zIndex === '80',
    JSON.stringify(aboutChrome)
  )
  await cdp.waitFor(
    'About details rendered',
    `document.querySelectorAll('#app-page-about .app-page-dialog__label').length === 6`
  )
  const aboutDetails = await cdp.evaluate(`(() => {
    const root = document.querySelector('#app-page-about')
    const rows = [...root.querySelectorAll('.app-page-dialog__label')].map((label) => {
      const value = label.nextElementSibling
      return {
        label: label.textContent ?? '',
        value: value?.querySelector('.app-page-dialog__value-text')?.textContent ?? ''
      }
    })
    const read = (label) => rows.find((row) => row.label === label)?.value ?? ''
    const copy = root.querySelector('.app-page-dialog__copy')
    return {
      sections: [...root.querySelectorAll('.app-page-dialog__section-title')].map(
        (element) => element.textContent ?? ''
      ),
      values: rows.map((row) => row.value),
      version: read('Version'),
      build: read('Build'),
      installId: read('Install ID'),
      format: read('Format'),
      state: read('State'),
      copyIcon: copy?.querySelector('use')?.getAttribute('href') ?? '',
      copyText: copy?.textContent?.trim() ?? '',
      copyAria: copy?.getAttribute('aria-label') ?? ''
    }
  })()`)
  const appInfo = await cdp.evaluate(`(async () => {
    const info = await window.library.getAppInfo()
    return {
      packaged: info.packaged,
      machineId: info.machineId,
      formatVersion: info.lyrixData.formatVersion,
      state: info.lyrixData.status.state
    }
  })()`)
  const stateLabels = {
    unbound: 'no folder open',
    'not-created': 'not created yet',
    ready: 'ready',
    'read-only': 'read-only',
    unavailable: 'unavailable',
    'newer-version': 'newer format'
  }
  runner.equal(
    'About shows the application version',
    aboutDetails.version,
    `v${packageJson.version}`
  )
  runner.equal(
    'About labels the development build in lowercase',
    aboutDetails.build,
    'development build'
  )
  runner.equal(
    'About groups its details',
    aboutDetails.sections.join('|'),
    'Application|Install|LyrixData'
  )
  runner.check(
    'About shows a lowercase UUID install id',
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(aboutDetails.installId),
    aboutDetails.installId
  )
  runner.equal('About shows the LyrixData format version', aboutDetails.format, 'v1')
  runner.equal(
    'About shows the LyrixData state in lowercase',
    aboutDetails.state,
    stateLabels[appInfo.state]
  )
  runner.check(
    'About keeps every field value lowercase',
    aboutDetails.values.every((value) => value === value.toLowerCase()),
    JSON.stringify(aboutDetails.values)
  )
  runner.check(
    'About offers an icon-only copy control for the install id',
    aboutDetails.copyIcon === '#ui-copy' &&
      aboutDetails.copyText === '' &&
      aboutDetails.copyAria === 'Copy Install ID',
    JSON.stringify(aboutDetails)
  )
  const aboutLayout = await cdp.evaluate(`(() => {
    const root = document.querySelector('#app-page-about')
    const rows = root.querySelector('.app-page-dialog__rows')
    const row = root.querySelector('.app-page-dialog__row')
    const label = root.querySelector('.app-page-dialog__label')
    const value = root.querySelector('.app-page-dialog__value')
    const sectionTitle = root.querySelector('.app-page-dialog__section-title')
    const dot = root.querySelector('.app-page-dialog__status-dot')
    const copy = root.querySelector('.app-page-dialog__copy')
    const rowsStyle = getComputedStyle(rows)
    const rowStyle = row ? getComputedStyle(row) : null
    const values = [...root.querySelectorAll('.app-page-dialog__value')]
    return {
      display: rowsStyle.display,
      direction: rowsStyle.flexDirection,
      gap: rowsStyle.gap,
      rowDisplay: rowStyle?.display ?? '',
      rowAlign: rowStyle?.alignItems ?? '',
      valueJustify: value ? getComputedStyle(value).justifyContent : '',
      valueAlign: value ? getComputedStyle(value).textAlign : '',
      labelFont: label ? getComputedStyle(label).fontFamily : '',
      valueFont: value ? getComputedStyle(value).fontFamily : '',
      sectionFont: sectionTitle ? getComputedStyle(sectionTitle).fontFamily : '',
      labelSize: label ? getComputedStyle(label).fontSize : '',
      valueSize: value ? getComputedStyle(value).fontSize : '',
      tagCount: root.querySelectorAll('.app-page-dialog__tag').length,
      dotColor: dot ? getComputedStyle(dot).backgroundColor : '',
      dotWidth: dot ? getComputedStyle(dot).width : '',
      copyBorder: copy ? getComputedStyle(copy).borderTopWidth : '',
      copyBackground: copy ? getComputedStyle(copy).backgroundColor : '',
      copyIcon: copy?.querySelector('use')?.getAttribute('href') ?? '',
      eyebrowCount: root.querySelectorAll('.app-page-dialog__eyebrow').length,
      description: root.querySelector('.app-page-dialog__description')?.textContent ?? '',
      labelColor: label ? getComputedStyle(label).color : '',
      valueColors: values.map((item) => getComputedStyle(item).color),
      installColor: root.querySelector('.app-page-dialog__mono')
        ? getComputedStyle(root.querySelector('.app-page-dialog__mono')).color
        : ''
    }
  })()`)
  const expectedDotColor =
    appInfo.state === 'ready'
      ? 'rgb(89, 212, 153)'
      : appInfo.state === 'unavailable'
        ? 'rgb(255, 64, 64)'
        : 'rgb(210, 153, 34)'
  runner.check(
    'About uses left-aligned plaintext rows without badges',
    aboutLayout.display === 'flex' &&
      aboutLayout.direction === 'column' &&
      aboutLayout.gap === '8px' &&
      aboutLayout.rowDisplay === 'flex' &&
      aboutLayout.rowAlign === 'center' &&
      aboutLayout.valueJustify === 'flex-start' &&
      aboutLayout.valueAlign === 'left' &&
      aboutLayout.tagCount === 0,
    JSON.stringify(aboutLayout)
  )
  runner.check(
    'About uses one mono font for labels and values',
    aboutLayout.labelFont === aboutLayout.valueFont &&
      aboutLayout.valueFont === aboutLayout.sectionFont &&
      aboutLayout.labelSize === aboutLayout.valueSize,
    JSON.stringify({
      labelFont: aboutLayout.labelFont,
      valueFont: aboutLayout.valueFont,
      sectionFont: aboutLayout.sectionFont,
      labelSize: aboutLayout.labelSize,
      valueSize: aboutLayout.valueSize
    })
  )
  runner.equal('About omits the redundant LyriX eyebrow', aboutLayout.eyebrowCount, 0)
  runner.equal(
    'About describes the supported audio library',
    aboutLayout.description,
    'A minimal, local-first desktop player for audio libraries.'
  )
  runner.check(
    'About uses the UID color for every field value',
    aboutLayout.valueColors.length > 0 &&
      new Set(aboutLayout.valueColors).size === 1 &&
      aboutLayout.valueColors[0] === aboutLayout.installColor,
    JSON.stringify({
      valueColors: aboutLayout.valueColors,
      installColor: aboutLayout.installColor
    })
  )
  runner.check(
    'About keeps field labels visually distinct',
    aboutLayout.labelColor !== aboutLayout.valueColors[0],
    JSON.stringify({
      labelColor: aboutLayout.labelColor,
      valueColor: aboutLayout.valueColors[0]
    })
  )
  runner.check(
    'About ties the static status dot to the state',
    aboutLayout.dotWidth === '7px' && aboutLayout.dotColor === expectedDotColor,
    JSON.stringify({ state: appInfo.state, ...aboutLayout })
  )
  runner.check(
    'About uses an icon-only copy control',
    aboutLayout.copyBorder === '0px' &&
      aboutLayout.copyBackground === 'rgba(0, 0, 0, 0)' &&
      aboutLayout.copyIcon === '#ui-copy',
    JSON.stringify(aboutLayout)
  )
  runner.check(
    'app info bridge returns runtime facts',
    appInfo.packaged === false &&
      appInfo.formatVersion === 1 &&
      appInfo.machineId === aboutDetails.installId,
    JSON.stringify(appInfo)
  )
  runner.check(
    'About closes from its floating window',
    await clickSelector(cdp, '#app-page-about .app-page-dialog__close')
  )
  await cdp.waitFor(
    'About dialog closed',
    `document.querySelector('#app-page-about').hidden === true`
  )

  runner.step('open album and start playback')
  const opened = await clickAlbum(cdp, 'Lyric Album', 'Lyric Artist')
  runner.check('album opened', opened)
  await cdp.waitFor('detail view', `document.querySelector('#detail-view').hidden === false`)
  const detailMetadata = await readState(cdp)
  runner.equal(
    'album header shows the track quality summary',
    detailMetadata.detailQuality,
    'FLAC · 16-bit / 44.1 kHz'
  )
  runner.check('album quality line is visible', !detailMetadata.detailQualityHidden)
  runner.check('album release block is visible', !detailMetadata.detailInfo.hidden)
  runner.equal(
    'album release date is formatted',
    detailMetadata.detailInfo.releaseDate,
    'November 13, 2024'
  )
  runner.check(
    'album release date is visible and sits above copyright',
    !detailMetadata.detailInfo.releaseDateHidden &&
      (await cdp.evaluate(`(() => {
        const date = document.querySelector('#detail-release-date')
        const copyright = document.querySelector('#detail-copyright')
        return Boolean(date && copyright) &&
          (date.compareDocumentPosition(copyright) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0 &&
          parseFloat(getComputedStyle(date).marginBottom) >= 12
      })()`))
  )
  runner.equal(
    'album release row order',
    detailMetadata.detailInfo.rows.map((row) => row.label),
    ['Genre', 'Label', 'Composer', 'Catalog #']
  )
  runner.equal(
    'album release values',
    detailMetadata.detailInfo.rows.map((row) => row.values),
    [['Test Genre'], ['Lyrix Test Records'], ['Test Composer'], ['LYX-001']]
  )
  runner.check(
    'album copyright is a standalone block',
    !detailMetadata.detailInfo.copyrightHidden &&
      JSON.stringify(detailMetadata.detailInfo.copyrightLines) ===
        JSON.stringify(['℗ 2026 Lyrix Test', '© 2025 Lyrix Test'])
  )
  runner.check(
    'album release block has no redundant heading',
    await cdp.evaluate(
      `document.querySelector('#detail-info-title') === null &&
        !document.querySelector('#detail-info')?.textContent.includes('RELEASE')`
    )
  )
  runner.check(
    'album copyright sits above the release rows',
    await cdp.evaluate(`(() => {
      const copyright = document.querySelector('#detail-copyright')
      const rows = document.querySelector('#detail-info-list')
      return Boolean(copyright && rows) &&
        (copyright.compareDocumentPosition(rows) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
    })()`)
  )
  runner.check(
    'album release block sits below the track list',
    await cdp.evaluate(`(() => {
      const tracks = document.querySelector('#track-list')
      const info = document.querySelector('#detail-info')
      return Boolean(tracks && info) &&
        (tracks.compareDocumentPosition(info) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
    })()`)
  )
  const albumTrackHeader = await cdp.evaluate(`(() => {
    const header = document.querySelector('#album-track-header')
    const list = document.querySelector('#track-list')
    const first = list?.querySelector('li')
    if (!header || !list || !first) return null
    const headerRect = header.getBoundingClientRect()
    const listRect = list.getBoundingClientRect()
    const firstRect = first.getBoundingClientRect()
    const titleRect = header
      .querySelector('.list-header__cell--title')
      ?.getBoundingClientRect()
    return {
      sharedClass:
        header.classList.contains('list-header') &&
        header.classList.contains('list-header--album'),
      number: header.querySelector('.list-header__cell--number')?.textContent ?? '',
      title: header.querySelector('.list-header__cell--title')?.textContent ?? '',
      clock: header.querySelector('.list-header__cell--time use')?.getAttribute('href') ?? '',
      headerAboveList: headerRect.bottom <= listRect.top + 1,
      height: Math.round(headerRect.height),
      textToRule: titleRect ? Math.round(headerRect.bottom - titleRect.bottom) : null,
      gap: Math.round(firstRect.top - listRect.top)
    }
  })()`)
  runner.check(
    'album track header uses the shared list-header pattern',
    albumTrackHeader?.sharedClass &&
      albumTrackHeader?.number === '#' &&
      albumTrackHeader?.title === 'Title' &&
      albumTrackHeader?.clock === '#ui-clock' &&
      albumTrackHeader?.headerAboveList,
    JSON.stringify(albumTrackHeader)
  )
  runner.check(
    'album header keeps the shared 30px label-to-rule geometry',
    albumTrackHeader?.height === 30 &&
      (albumTrackHeader?.textToRule ?? 0) >= 6 &&
      (albumTrackHeader?.textToRule ?? 0) <= 9,
    JSON.stringify(albumTrackHeader)
  )
  runner.check(
    'album track list leaves a gap below the top rule',
    (albumTrackHeader?.gap ?? 0) >= 7,
    JSON.stringify(albumTrackHeader)
  )
  const albumRowBorders = await cdp.evaluate(`(() => {
    const header = document.querySelector('#album-track-header')
    const list = document.querySelector('#track-list')
    const row = document.querySelector('#track-list li')
    const rule = header ? getComputedStyle(header, '::after') : null
    return {
      border: row ? getComputedStyle(row).borderBottomWidth : '',
      ruleHeight: rule?.height ?? '',
      ruleLeft: rule ? parseFloat(rule.left) : 0,
      ruleRight: rule ? parseFloat(rule.right) : 0,
      ruleBottom: rule?.bottom ?? '',
      headerLineAtBottom: header && list
        ? Math.abs(header.getBoundingClientRect().bottom - list.getBoundingClientRect().top) <= 1
        : false
    }
  })()`)
  runner.check(
    'album header owns the inset top rule',
    albumRowBorders.border === '0px' &&
      albumRowBorders.ruleHeight === '1px' &&
      albumRowBorders.ruleLeft > 0 &&
      albumRowBorders.ruleRight > 0 &&
      albumRowBorders.ruleBottom === '0px' &&
      albumRowBorders.headerLineAtBottom,
    JSON.stringify(albumRowBorders)
  )
  runner.check(
    'detail view hides the Library header',
    await cdp.evaluate(`document.querySelector('#collection-header').hidden === true`)
  )
  runner.check(
    'header back is enabled after opening a detail',
    await cdp.evaluate(`!document.querySelector('#nav-back').disabled`)
  )
  const albumActions = await cdp.evaluate(`(() => {
    const play = document.querySelector('#album-play')
    const shuffle = document.querySelector('#album-shuffle')
    return {
      playText: play?.textContent.trim() ?? '',
      playLabel: play?.getAttribute('aria-label') ?? '',
      shuffleText: shuffle?.textContent.trim() ?? '',
      shuffleLabel: shuffle?.getAttribute('aria-label') ?? ''
    }
  })()`)
  runner.check(
    'album header exposes Play and Shuffle',
    albumActions.playText === 'Play' &&
      albumActions.playLabel === 'Play album' &&
      albumActions.shuffleText === 'Shuffle' &&
      albumActions.shuffleLabel === 'Shuffle album',
    JSON.stringify(albumActions)
  )
  const started = await clickTrack(cdp, 'Lyric Test')
  runner.check('line-lyrics track started', started)
  await cdp.waitFor(
    'line track playing',
    `document.querySelector('#now-title').textContent === 'Lyric Test' && !document.querySelector('#audio').paused`
  )
  ui = await readState(cdp)
  runner.equal('now playing title', ui.nowTitle, 'Lyric Test')
  runner.equal('now playing artist', ui.nowArtist, 'Lyric Artist')
  runner.equal('play button shows pause', ui.playing, 'true')
  runner.equal('one highlighted track', ui.tracks.filter((track) => track.playing).length, 1)

  const playerLayout = await cdp.evaluate(`(() => {
    const player = document.querySelector('.player')
    const center = document.querySelector('.player-center')
    const controls = document.querySelector('.controls')
    const progress = document.querySelector('.progress')
    const queue = document.querySelector('#queue-toggle')
    const playerRect = player.getBoundingClientRect()
    const centerRect = center.getBoundingClientRect()
    const controlsRect = controls.getBoundingClientRect()
    const progressRect = progress.getBoundingClientRect()
    const meta = document.querySelector('.now-meta')
    const heart = document.querySelector('#favorite-current-host')
    const expand = document.querySelector('#now-expand')
    const actions = document.querySelector('.now-actions')
    const card = document.querySelector('#now-playing')
    const cardRect = card.getBoundingClientRect()
    const metaRect = meta.getBoundingClientRect()
    const heartRect = heart.getBoundingClientRect()
    const expandRect = expand.getBoundingClientRect()
    return {
      controlIds: [...controls.querySelectorAll('button')].map((button) => button.id),
      progressIds: [...progress.children].map((item) => item.id),
      queueInRight: Boolean(queue.closest('.player-right')) && !controls.contains(queue),
      actionsGrouped:
        actions.contains(heart) &&
        actions.contains(expand) &&
        heart.nextElementSibling === expand,
      heartCentered:
        Math.abs((heartRect.top + heartRect.bottom) / 2 - (metaRect.top + metaRect.bottom) / 2) <= 2,
      expandSize: Math.round(expandRect.width),
      cardMaxWidth: getComputedStyle(card).maxWidth,
      cardWidth: Math.round(cardRect.width),
      coverSize: Math.round(document.querySelector('#now-cover').getBoundingClientRect().width),
      centered:
        Math.abs((centerRect.left + centerRect.right) / 2 - (playerRect.left + playerRect.right) / 2) <= 2,
      controlsAbove: controlsRect.bottom <= progressRect.top + 1,
      verticalCenterError: Math.abs(
        (controlsRect.top + controlsRect.bottom) / 2 -
          (playerRect.top + (progressRect.top + progressRect.bottom) / 2) / 2
      )
    }
  })()`)
  runner.check(
    'queue toggle sits at the right end',
    playerLayout.queueInRight,
    JSON.stringify(playerLayout)
  )
  runner.equal(
    'central controls keep five buttons',
    playerLayout.controlIds.join('|'),
    'shuffle|previous|play-pause|next|repeat'
  )
  runner.equal(
    'progress row groups time, seek, and duration',
    playerLayout.progressIds.join('|'),
    'current-time|seek|duration'
  )
  runner.check(
    'heart and chevron are grouped next to the track text',
    playerLayout.actionsGrouped && playerLayout.heartCentered && playerLayout.expandSize === 34,
    JSON.stringify(playerLayout)
  )
  runner.check(
    'track card uses the 44px cover',
    playerLayout.coverSize === 44,
    String(playerLayout.coverSize)
  )
  runner.check(
    'track card caps its width to the player bar region',
    playerLayout.cardMaxWidth === '100%' && playerLayout.cardWidth > 0,
    JSON.stringify({ max: playerLayout.cardMaxWidth, width: playerLayout.cardWidth })
  )
  runner.check(
    'controls sit vertically centered between the top and seek line',
    playerLayout.centered && playerLayout.controlsAbove && playerLayout.verticalCenterError <= 1.5,
    JSON.stringify(playerLayout)
  )

  const pausedForQueue = await cdp.evaluate(`(() => {
    const audio = document.querySelector('#audio')
    if (!audio.paused) document.querySelector('#play-pause').click()
    audio.currentTime = 1.2
    return { paused: audio.paused, time: audio.currentTime }
  })()`)
  runner.check(
    'line track paused at the first lyric line for stable queue checks',
    pausedForQueue.paused && pausedForQueue.time >= 1 && pausedForQueue.time < 2,
    JSON.stringify(pausedForQueue)
  )

  const measurePlayerLayout = async (width) => {
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width,
      height: 760,
      deviceScaleFactor: 1,
      mobile: false
    })
    await cdp.waitFor(`viewport ${width}`, `window.innerWidth === ${width}`)
    await cdp.evaluate(
      `new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))`
    )
    return cdp.evaluate(`(() => {
      const player = document.querySelector('.player')
      const card = document.querySelector('#now-playing')
      const center = document.querySelector('.player-center')
      const playerRect = player.getBoundingClientRect()
      const cardRect = card.getBoundingClientRect()
      const centerRect = center.getBoundingClientRect()
      return {
        height: Math.round(playerRect.height),
        cardWidth: Math.round(cardRect.width),
        centerWidth: Math.round(centerRect.width),
        overlap: cardRect.right > centerRect.left + 1,
        overflow: player.scrollWidth > player.clientWidth + 1,
        volume: getComputedStyle(document.querySelector('#volume')).display,
        right: getComputedStyle(document.querySelector('.player-right')).display
      }
    })()`)
  }

  const at900 = await measurePlayerLayout(900)
  runner.check(
    'player stays one row at 900px and drops the volume',
    at900.height === 78 &&
      at900.volume === 'none' &&
      at900.right !== 'none' &&
      !at900.overlap &&
      !at900.overflow,
    JSON.stringify(at900)
  )

  const at760 = await measurePlayerLayout(760)
  runner.check(
    'player hides the right controls at 760px without stacking',
    at760.height === 78 &&
      at760.volume === 'none' &&
      at760.right === 'none' &&
      at760.cardWidth > 150 &&
      !at760.overlap &&
      !at760.overflow,
    JSON.stringify(at760)
  )

  const at620 = await measurePlayerLayout(620)
  runner.check(
    'player stays clean at the minimum width',
    at620.height === 78 &&
      at620.right === 'none' &&
      at620.cardWidth > 150 &&
      at620.centerWidth >= 230 &&
      !at620.overlap &&
      !at620.overflow,
    JSON.stringify(at620)
  )

  await cdp.send('Emulation.clearDeviceMetricsOverride')
  await cdp.waitFor('viewport metrics reset', `window.innerWidth > 900`)

  runner.step('player card hover and hitbox')
  const cardState = await cdp.evaluate(`(() => {
    const card = document.querySelector('#now-playing')
    const center = document.querySelector('.player-center')
    const title = document.querySelector('#now-title')
    const meta = document.querySelector('.now-meta')
    const artist = document.querySelector('#now-artist .link-button')
    const cardRect = card.getBoundingClientRect()
    const centerRect = center.getBoundingClientRect()
    const titleRect = title.getBoundingClientRect()
    const artistRect = artist.getBoundingClientRect()
    const titleBefore = titleRect.width
    const originalArtist = artist.textContent
    artist.textContent = 'An Artist Credit That Is Much Longer Than The Title'
    const titleWithLongArtist = title.getBoundingClientRect().width
    const metaWithLongArtist = meta.getBoundingClientRect().width
    artist.textContent = originalArtist
    return {
      cardRight: cardRect.right,
      centerLeft: centerRect.left,
      cardBox: { x: cardRect.x, y: cardRect.y, width: cardRect.width, height: cardRect.height },
      titleBox: { x: titleRect.x, y: titleRect.y, width: titleRect.width, height: titleRect.height },
      artistBox: {
        x: artistRect.x,
        y: artistRect.y,
        width: artistRect.width,
        height: artistRect.height
      },
      titleBefore,
      titleWithLongArtist,
      metaWithLongArtist
    }
  })()`)
  runner.check(
    'player card hugs its content instead of filling the bar region',
    cardState.cardRight + 16 < cardState.centerLeft,
    JSON.stringify(cardState)
  )
  runner.check(
    'title hitbox stays at the title width with a longer artist credit',
    Math.abs(cardState.titleWithLongArtist - cardState.titleBefore) < 1 &&
      cardState.metaWithLongArtist > cardState.titleBefore + 10,
    JSON.stringify(cardState)
  )

  const cardGapPoint = {
    x: (cardState.cardRight + cardState.centerLeft) / 2,
    y: cardState.cardBox.y + cardState.cardBox.height / 2
  }
  await cdp.send('Input.dispatchMouseEvent', {
    type: 'mousePressed',
    x: cardGapPoint.x,
    y: cardGapPoint.y,
    button: 'left',
    clickCount: 1
  })
  await cdp.send('Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    x: cardGapPoint.x,
    y: cardGapPoint.y,
    button: 'left',
    clickCount: 1
  })
  await delay(100)
  runner.check(
    'clicking the empty player-bar space does not open Now Playing',
    await cdp.evaluate(`document.querySelector('#now-playing-view').hidden === true`),
    `gap=${JSON.stringify(cardGapPoint)} cardRight=${cardState.cardRight}`
  )

  const readCardHover = () =>
    cdp.evaluate(`(() => {
      const card = document.querySelector('#now-playing')
      const title = document.querySelector('#now-title')
      const artist = document.querySelector('#now-artist .link-button')
      return {
        cardBackground: getComputedStyle(card).backgroundColor,
        titleColor: getComputedStyle(title).color,
        titleDecoration: getComputedStyle(title).textDecorationLine,
        artistColor: getComputedStyle(artist).color,
        artistDecoration: getComputedStyle(artist).textDecorationLine
      }
    })()`)

  // Hover the card padding, not either credit.
  await cdp.send('Input.dispatchMouseEvent', {
    type: 'mouseMoved',
    x: cardState.cardBox.x + 3,
    y: cardState.cardBox.y + cardState.cardBox.height / 2
  })
  await delay(100)
  const cardHover = await readCardHover()
  runner.check(
    'card hover highlights the card without reddening either credit',
    cardHover.cardBackground === 'rgb(18, 19, 22)' &&
      cardHover.titleColor === 'rgb(255, 255, 255)' &&
      cardHover.artistColor === 'rgb(156, 156, 157)' &&
      cardHover.titleDecoration === 'none' &&
      cardHover.artistDecoration === 'none',
    JSON.stringify(cardHover)
  )

  await cdp.send('Input.dispatchMouseEvent', {
    type: 'mouseMoved',
    x: cardState.titleBox.x + cardState.titleBox.width / 2,
    y: cardState.titleBox.y + cardState.titleBox.height / 2
  })
  await delay(100)
  const titleHover = await readCardHover()
  runner.check(
    'title hover reddens only the title without underline',
    titleHover.titleColor === 'rgb(255, 64, 64)' &&
      titleHover.artistColor === 'rgb(156, 156, 157)' &&
      titleHover.titleDecoration === 'none' &&
      titleHover.artistDecoration === 'none',
    JSON.stringify(titleHover)
  )

  await cdp.send('Input.dispatchMouseEvent', {
    type: 'mouseMoved',
    x: cardState.artistBox.x + cardState.artistBox.width / 2,
    y: cardState.artistBox.y + cardState.artistBox.height / 2
  })
  await delay(100)
  const artistHover = await readCardHover()
  runner.check(
    'artist hover reddens only the artist without underline',
    artistHover.artistColor === 'rgb(255, 64, 64)' &&
      artistHover.titleColor === 'rgb(255, 255, 255)' &&
      artistHover.titleDecoration === 'none' &&
      artistHover.artistDecoration === 'none',
    JSON.stringify(artistHover)
  )
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 10, y: 300 })

  runner.step('shuffle and repeat controls')
  runner.equal('shuffle starts off', ui.shufflePressed, 'false')
  runner.equal('shuffle starts with an off label', ui.shuffleLabel, 'Shuffle: off')
  runner.equal('repeat starts off', ui.repeatPressed, 'false')
  runner.equal('repeat starts with an off label', ui.repeatLabel, 'Repeat: off')

  await clickSelector(cdp, '#shuffle')
  await cdp.waitFor(
    'shuffle on',
    `document.querySelector('#shuffle').getAttribute('aria-pressed') === 'true'`
  )
  ui = await readState(cdp)
  runner.equal('shuffle label turns on', ui.shuffleLabel, 'Shuffle: on')

  await clickSelector(cdp, '#repeat')
  await cdp.waitFor('repeat all', `document.querySelector('#repeat').dataset.repeat === 'all'`)
  ui = await readState(cdp)
  runner.equal('repeat label shows all', ui.repeatLabel, 'Repeat: all')

  await clickSelector(cdp, '#repeat')
  await cdp.waitFor('repeat one', `document.querySelector('#repeat').dataset.repeat === 'one'`)
  ui = await readState(cdp)
  runner.equal('repeat label shows one', ui.repeatLabel, 'Repeat: one')
  runner.check('repeat one shows its badge', ui.repeatBadgeVisible)

  await clickSelector(cdp, '#repeat')
  await cdp.waitFor(
    'repeat off again',
    `document.querySelector('#repeat').dataset.repeat === 'off'`
  )
  await clickSelector(cdp, '#shuffle')
  await cdp.waitFor(
    'shuffle off again',
    `document.querySelector('#shuffle').getAttribute('aria-pressed') === 'false'`
  )
  ui = await readState(cdp)
  runner.equal('repeat returns to off', ui.repeatLabel, 'Repeat: off')
  runner.equal('shuffle returns to off', ui.shuffleLabel, 'Shuffle: off')

  runner.step('queue panel and context menu')
  const queueOpened = await clickSelector(cdp, '#queue-toggle')
  runner.check('queue toggle opens the panel', queueOpened)
  await cdp.waitFor(
    'queue panel visible',
    `document.querySelector('#queue-panel').hidden === false`
  )

  let queue = await cdp.evaluate(`(() => {
    const toggle = document.querySelector('#queue-toggle')
    const current = document.querySelector('#queue-scroll .queue-entry--current')
    const spacer = document.querySelector('#queue-scroll .virtual-list-spacer')
    const sections = [...document.querySelectorAll('#queue-scroll .queue-section')]
    const sectionFor = (name) =>
      sections.find((row) => row.querySelector('.queue-section-label')?.textContent === name)
    const nowSection = sectionFor('Now playing')
    const nextSection = sectionFor('Next up')
    return {
      pressed: toggle?.getAttribute('aria-pressed') ?? '',
      expanded: toggle?.getAttribute('aria-expanded') ?? '',
      context: document.querySelector('#queue-context')?.textContent ?? '',
      summary: document.querySelector('#queue-summary')?.textContent ?? '',
      currentTitle: current?.querySelector('.queue-entry-title')?.textContent ?? '',
      currentArtist: current?.querySelector('.queue-entry-artist')?.textContent ?? '',
      hasNextUp: Boolean(nextSection),
      headerBorder: getComputedStyle(
        document.querySelector('#queue-panel .queue-panel-header')
      ).borderBottomWidth,
      nowPlayingLabel: nowSection?.querySelector('.queue-section-label')?.textContent ?? '',
      nowPlayingCount: nowSection?.querySelector('.queue-section-count')?.textContent ?? null,
      nextUpCount: nextSection?.querySelector('.queue-section-count')?.textContent ?? null,
      clearDisabled: document.querySelector('#queue-clear')?.disabled ?? true,
      headerActions: ['queue-save', 'queue-clear', 'queue-close'].map((id) => {
        const button = document.getElementById(id)
        return {
          id,
          text: (button?.textContent ?? '').trim(),
          icon: Boolean(button?.querySelector('svg.queue-panel-icon')),
          label: button?.getAttribute('aria-label') ?? '',
          title: button?.title ?? ''
        }
      }),
      spacerHeight: spacer ? parseFloat(spacer.style.height) : 0
    }
  })()`)
  runner.check(
    'queue toggle reflects the open panel',
    queue.pressed === 'true' && queue.expanded === 'true',
    JSON.stringify(queue)
  )
  runner.equal('queue header shows the album context', queue.context, 'Album · Lyric Album')
  runner.check(
    'queue summary counts and times the queue',
    /^20 tracks · \d+:\d{2}$/.test(queue.summary),
    queue.summary
  )
  runner.check(
    'queue shows the current row',
    queue.currentTitle === 'Lyric Test' && queue.currentArtist === 'Lyric Artist',
    JSON.stringify(queue)
  )
  runner.check('queue renders the Next up section', queue.hasNextUp)
  runner.equal('queue header drops the separator', queue.headerBorder, '0px')
  runner.check(
    'Now playing section drops the redundant count',
    queue.nowPlayingLabel === 'Now playing' &&
      queue.nowPlayingCount === null &&
      queue.nextUpCount !== null,
    JSON.stringify({
      label: queue.nowPlayingLabel,
      now: queue.nowPlayingCount,
      next: queue.nextUpCount
    })
  )
  runner.equal('clear is enabled with upcoming tracks', queue.clearDisabled, false)
  runner.check(
    'queue header actions are icon-only with labels',
    queue.headerActions.length === 3 &&
      queue.headerActions.every((action) => action.text === '' && action.icon) &&
      queue.headerActions[0].label === 'Save as playlist' &&
      queue.headerActions[0].title === 'Save as playlist' &&
      queue.headerActions[1].label === 'Clear queue' &&
      queue.headerActions[1].title === 'Clear queue' &&
      queue.headerActions[2].label === 'Close queue' &&
      queue.headerActions[2].title === 'Close queue',
    JSON.stringify(queue.headerActions)
  )
  // 20 entries plus the Now playing and Next up headers, all at the shared 56px row height.
  runner.equal('queue spacer covers every row and header', queue.spacerHeight, 22 * 56)

  const queueMenuOpened = await rightClickSelector(cdp, '#queue-scroll .queue-entry--current')
  runner.check('queue row opens a context menu', queueMenuOpened)
  await cdp.waitFor(
    'queue row menu visible',
    `document.querySelector('.context-menu').hidden === false`
  )
  const queueMenu = await cdp.evaluate(`(() => {
    const menu = document.querySelector('.context-menu')
    const items = [...menu.querySelectorAll('[data-menu-item]')]
    return {
      role: menu.getAttribute('role') ?? '',
      labels: items.map((item) => item.querySelector('.context-menu__label')?.textContent ?? ''),
      disabled: items.map((item) => item.disabled),
      focused: document.activeElement?.querySelector('.context-menu__label')?.textContent ?? ''
    }
  })()`)
  runner.equal('context menu exposes the menu role', queueMenu.role, 'menu')
  runner.equal(
    'queue row menu lists every row action',
    queueMenu.labels.join('|'),
    'Play now|Play next|Move to top of Next up|Move to bottom|Remove|Add to Favorites|Add to playlist…|Go to album|Go to artist|Track info…|Show in file manager'
  )
  runner.check(
    'current queue row disables move and remove actions',
    !queueMenu.disabled[0] &&
      queueMenu.disabled[1] &&
      queueMenu.disabled[2] &&
      queueMenu.disabled[3] &&
      queueMenu.disabled[4],
    JSON.stringify(queueMenu.disabled)
  )
  runner.equal('context menu focuses its first item', queueMenu.focused, 'Play now')

  await pressKey(cdp, 'Escape')
  await cdp.waitFor(
    'Escape closes the context menu',
    `document.querySelector('.context-menu').hidden === true`
  )
  const panelSurvivedMenu = await cdp.evaluate(
    `document.querySelector('#queue-panel').hidden === false`
  )
  runner.check('Escape closes the menu before the queue panel', panelSurvivedMenu)

  runner.step('fluid queue drag reorder')
  const dragStart = await cdp.evaluate(`(() => {
    const upcoming = [...document.querySelectorAll('#queue-scroll .queue-entry')].filter(
      (row) =>
        !row.classList.contains('queue-entry--current') &&
        !row.classList.contains('queue-entry--history')
    )
    const titles = upcoming.map(
      (row) => row.querySelector('.queue-entry-title')?.textContent ?? ''
    )
    const source = upcoming[2]
    const handle = source?.querySelector('.queue-drag-handle')
    if (!source || !handle) return null

    const rect = handle.getBoundingClientRect()
    const x = Math.round(rect.left + rect.width / 2)
    const y = Math.round(rect.top + rect.height / 2)
    handle.dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        cancelable: true,
        pointerId: 1,
        isPrimary: true,
        button: 0,
        buttons: 1,
        clientX: x,
        clientY: y
      })
    )
    window.dispatchEvent(
      new PointerEvent('pointermove', {
        bubbles: true,
        cancelable: true,
        pointerId: 1,
        isPrimary: true,
        buttons: 1,
        clientX: x,
        clientY: y + 56
      })
    )
    return { titles, sourceTitle: titles[2], x, y: y + 56 }
  })()`)
  runner.check('drag starts from a Next up handle', dragStart !== null)

  await cdp.waitFor(
    'drag ghost follows the pointer',
    `document.querySelectorAll('.list-drag-ghost').length === 1`
  )
  const dragVisuals = await cdp.evaluate(`(() => {
    const ghost = document.querySelector('.list-drag-ghost')
    const panel = document.querySelector('#queue-panel')
    const shifted = [...document.querySelectorAll('#queue-scroll .list-drag--shifted')]
    const ghostStyle = ghost ? getComputedStyle(ghost) : null
    return {
      ghostTitle: ghost?.querySelector('.queue-entry-title')?.textContent ?? '',
      ghostHidden: ghost?.getAttribute('aria-hidden') ?? '',
      ghostZ: ghostStyle ? Number(ghostStyle.zIndex) : 0,
      panelZ: Number(getComputedStyle(panel).zIndex),
      ghostOpacity: ghostStyle?.opacity ?? '',
      hasSource: !!document.querySelector('#queue-scroll .list-drag--source'),
      shiftedCount: shifted.length,
      shiftTransform: shifted[0] ? getComputedStyle(shifted[0]).transform : '',
      insertionLines: document.querySelectorAll(
        '.queue-insert-indicator, .playlist-insertion-indicator'
      ).length
    }
  })()`)
  runner.equal('drag ghost mirrors the dragged row', dragVisuals.ghostTitle, dragStart?.sourceTitle)
  runner.equal('drag ghost is decorative', dragVisuals.ghostHidden, 'true')
  runner.check(
    'drag ghost renders above the queue panel',
    dragVisuals.ghostZ > dragVisuals.panelZ && dragVisuals.ghostOpacity === '0.97',
    JSON.stringify(dragVisuals)
  )
  runner.check('dragged row leaves its slot', dragVisuals.hasSource)
  runner.check(
    'neighbouring row makes way with a transform',
    dragVisuals.shiftedCount >= 1 && dragVisuals.shiftTransform !== 'none',
    JSON.stringify(dragVisuals)
  )
  runner.equal('queue drag shows no insertion line', dragVisuals.insertionLines, 0)

  const queueSettling = await cdp.evaluate(`(() => {
    window.dispatchEvent(
      new PointerEvent('pointerup', {
        bubbles: true,
        pointerId: 1,
        clientX: ${Math.round(dragStart?.x ?? 0)},
        clientY: ${Math.round(dragStart?.y ?? 0)}
      })
    )
    const ghost = document.querySelector('.list-drag-ghost')
    return {
      present: Boolean(ghost),
      settling: ghost?.classList.contains('list-drag-ghost--settling') ?? false
    }
  })()`)
  runner.check(
    'queue drop settles the ghost instead of cutting it',
    queueSettling.present && queueSettling.settling,
    JSON.stringify(queueSettling)
  )
  await cdp.waitFor(
    'drag ghost is removed after the settle',
    `document.querySelectorAll('.list-drag-ghost').length === 0`
  )
  const dragResult = await cdp.evaluate(`(() => {
    const upcoming = [...document.querySelectorAll('#queue-scroll .queue-entry')].filter(
      (row) =>
        !row.classList.contains('queue-entry--current') &&
        !row.classList.contains('queue-entry--history')
    )
    return {
      titles: upcoming.map(
        (row) => row.querySelector('.queue-entry-title')?.textContent ?? ''
      ),
      leftovers:
        document.querySelectorAll('#queue-scroll .list-drag--shifted').length +
        document.querySelectorAll('#queue-scroll .list-drag--source').length
    }
  })()`)
  runner.check(
    'dropping commits the one-slot move',
    dragResult.titles[2] === dragStart?.titles[3] && dragResult.titles[3] === dragStart?.titles[2],
    JSON.stringify({ before: dragStart?.titles, after: dragResult.titles })
  )
  runner.equal('drag classes are cleared after the drop', dragResult.leftovers, 0)

  await pressKey(cdp, 'Escape')
  await cdp.waitFor(
    'Escape closes the queue panel',
    `document.querySelector('#queue-panel').hidden === true`
  )
  queue = await cdp.evaluate(`(() => {
    const toggle = document.querySelector('#queue-toggle')
    return {
      pressed: toggle?.getAttribute('aria-pressed') ?? '',
      expanded: toggle?.getAttribute('aria-expanded') ?? ''
    }
  })()`)
  runner.check(
    'queue toggle clears the open state',
    queue.pressed === 'false' && queue.expanded === 'false',
    JSON.stringify(queue)
  )

  await pressKey(cdp, 'q')
  await cdp.waitFor(
    'Q opens the queue panel',
    `document.querySelector('#queue-panel').hidden === false`
  )
  const qOpened = await cdp.evaluate(
    `document.querySelector('#queue-toggle').getAttribute('aria-pressed') === 'true'`
  )
  runner.check('Q toggles the queue panel open', qOpened)
  await pressKey(cdp, 'q')
  await cdp.waitFor(
    'Q closes the queue panel',
    `document.querySelector('#queue-panel').hidden === true`
  )

  const trackMenuOpened = await rightClickSelector(cdp, '#track-list .track')
  runner.check('album track row opens a context menu', trackMenuOpened)
  await cdp.waitFor(
    'album track menu visible',
    `document.querySelector('.context-menu').hidden === false`
  )
  const trackMenuLabels = await cdp.evaluate(
    `[...document.querySelectorAll('.context-menu [data-menu-item]')].map(
      (item) => item.querySelector('.context-menu__label')?.textContent ?? ''
    )`
  )
  runner.check(
    'track menu offers playback, navigation, reveal, and track info',
    trackMenuLabels.join('|') ===
      'Play|Play next|Add to queue|Add to playlist…|Add to Favorites|Go to album|Go to artist|Track info…|Show in file manager',
    trackMenuLabels.join('|')
  )
  const infoFromMenu = await clickMenuItem(cdp, 'Track info…')
  runner.check('album track menu opens Track info', infoFromMenu)
  await cdp.waitFor(
    'Track info dialog opens from the context menu',
    `document.querySelector('#track-info-dialog')?.hidden === false &&
      document.querySelector('#track-info-dialog .track-info__section') !== null`
  )
  const menuInfo = await readTrackInfoDialog(cdp)
  runner.equal(
    'context-menu Track info targets the clicked track',
    menuInfo?.trackTitle,
    'Lyric Test'
  )
  await pressKey(cdp, 'Escape')
  await cdp.waitFor(
    'context-menu Track info closes',
    `document.querySelector('#track-info-dialog')?.hidden === true`
  )

  runner.step('album card menu navigation')
  await clickSelector(cdp, '#nav-back')
  await cdp.waitFor(
    'back to the album grid',
    `document.querySelector('#grid-view').hidden === false &&
      document.querySelectorAll('#album-grid .album-card').length === 1`
  )
  const albumMenuOpened = await rightClickSelector(cdp, '#album-grid .album-card')
  runner.check('album card opens a context menu', albumMenuOpened)
  await cdp.waitFor(
    'album card menu visible',
    `document.querySelector('.context-menu').hidden === false`
  )
  const albumMenuLabels = await cdp.evaluate(
    `[...document.querySelectorAll('.context-menu [data-menu-item]')].map(
      (item) => item.querySelector('.context-menu__label')?.textContent ?? ''
    )`
  )
  runner.check(
    'album menu offers queue, navigation, and reveal actions',
    albumMenuLabels.join('|') ===
      'Play|Shuffle|Play next (20 tracks)|Add to queue (20 tracks)|Add to playlist… (20 tracks)|Go to artist|Show in file manager',
    albumMenuLabels.join('|')
  )

  const goToArtistClicked = await clickMenuItem(cdp, 'Go to artist')
  runner.check('album menu Go to artist runs', goToArtistClicked)
  await cdp.waitFor(
    'artist detail opens from the album menu',
    `document.querySelector('#artist-detail-view').hidden === false &&
      document.querySelector('#artist-name').textContent === 'Lyric Artist'`
  )

  await clickSelector(cdp, '#nav-back')
  await cdp.waitFor(
    'artist back returns to the album grid',
    `document.querySelector('#grid-view').hidden === false`
  )
  const albumReopened = await clickAlbum(cdp, 'Lyric Album', 'Lyric Artist')
  runner.check('album reopened after menu navigation', albumReopened)
  await cdp.waitFor(
    'detail view after reopen',
    `document.querySelector('#detail-view').hidden === false`
  )

  const detailArtistLink = await cdp.evaluate(`(() => {
    const link = document.querySelector('#detail-artist .link-button')
    return { text: link?.textContent ?? '', tag: link?.tagName ?? '' }
  })()`)
  runner.check(
    'album header artist is a link',
    detailArtistLink.tag === 'BUTTON' && detailArtistLink.text === 'Lyric Artist',
    JSON.stringify(detailArtistLink)
  )
  await clickSelector(cdp, '#detail-artist .link-button')
  await cdp.waitFor(
    'album header artist link opens the artist',
    `document.querySelector('#artist-detail-view').hidden === false &&
      document.querySelector('#artist-name').textContent === 'Lyric Artist'`
  )
  await clickSelector(cdp, '#nav-back')
  await cdp.waitFor(
    'back from album artist link restores the album',
    `document.querySelector('#detail-view').hidden === false &&
      document.querySelector('#detail-title').textContent === 'Lyric Album'`
  )

  runner.step('open Now Playing and read line-timed lyrics')
  const openedNowPlaying = await clickSelector(cdp, '#now-playing')
  runner.check('bottom bar opens Now Playing', openedNowPlaying)
  await cdp.waitFor(
    'Now Playing visible',
    `document.querySelector('#now-playing-view').hidden === false`
  )
  const nowHeader = await cdp.evaluate(`(() => {
    const header = document.querySelector('.now-playing-header')
    const body = document.querySelector('.now-playing-body')
    const close = document.querySelector('#now-playing-close')
    const translation = document.querySelector('#translation-toggle')
    const source = document.querySelector('#lyric-source-menu')
    const info = document.querySelector('#now-playing-info')
    const centerY = (element) => {
      const rect = element.getBoundingClientRect()
      return (rect.top + rect.bottom) / 2
    }
    const headerRect = header.getBoundingClientRect()
    const bodyRect = body.getBoundingClientRect()
    return {
      heartAbsent: !document.querySelector('#favorite-now-playing-host'),
      collectionHidden: document.querySelector('#collection-header').hidden,
      closeInHeader: close.closest('.now-playing-header') === header,
      translationInHeader: translation.closest('.now-playing-header') === header,
      sourceInHeader: source.closest('.now-playing-header') === header,
      infoInHeader: info.closest('.now-playing-header') === header,
      controlsInBody:
        body.contains(close) ||
        body.contains(translation) ||
        body.contains(source) ||
        body.contains(info),
      aligned:
        Math.abs(centerY(close) - centerY(translation)) <= 2 &&
        Math.abs(centerY(close) - centerY(source)) <= 2 &&
        Math.abs(centerY(close) - centerY(info)) <= 2,
      aboveBody: headerRect.bottom <= bodyRect.top + 1
    }
  })()`)
  runner.check(
    'Now Playing header drops the duplicate heart and owns the controls',
    nowHeader.heartAbsent &&
      nowHeader.collectionHidden &&
      nowHeader.closeInHeader &&
      nowHeader.translationInHeader &&
      nowHeader.sourceInHeader &&
      nowHeader.infoInHeader &&
      !nowHeader.controlsInBody,
    JSON.stringify(nowHeader)
  )
  runner.check(
    'translation and lyric source share the close-button row',
    nowHeader.aligned && nowHeader.aboveBody,
    JSON.stringify(nowHeader)
  )
  await cdp.waitFor(
    'line lyric DOM',
    `document.querySelectorAll('#lyric-lines .lyric-line').length === 3`
  )

  let now = await readNowPlaying(cdp)
  runner.equal('Now Playing title', now.title, 'Lyric Test')
  runner.equal('Now Playing artist', now.artist, 'Lyric Artist')
  runner.equal('Now Playing album', now.album, 'Lyric Album')
  runner.check('Now Playing replaces the detail view', now.detailHidden)
  runner.check('line lyrics are ready', now.statusHidden && !now.scrollerHidden)
  runner.check(
    'line lyric text',
    now.lines.map((line) => line.text).join('|') === EXPECTED_LINE_TEXT,
    JSON.stringify(now.lines.map((line) => line.text))
  )
  runner.check(
    'line data-index',
    now.lines.every((line, index) => line.index === String(index))
  )
  runner.check(
    'line data-agent absent',
    now.lines.every((line) => line.agent === '')
  )
  runner.equal('Now Playing quality', now.quality, 'FLAC · 16-bit / 44.1 kHz · Stereo')
  runner.check('Now Playing quality is visible', !now.qualityHidden)
  runner.equal('Now Playing info toggle starts collapsed', now.infoExpanded, 'false')

  runner.step('Now Playing artist and album hover')
  const nowPlayingLinks = await cdp.evaluate(`(() => {
    const read = (element) => {
      if (!element) return null
      const rect = element.getBoundingClientRect()
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
    }
    return {
      artist: read(document.querySelector('#now-playing-artist .link-button')),
      album: read(document.querySelector('#now-playing-album'))
    }
  })()`)
  await cdp.send('Input.dispatchMouseEvent', {
    type: 'mouseMoved',
    x: nowPlayingLinks.artist.x,
    y: nowPlayingLinks.artist.y
  })
  await delay(80)
  const nowArtistHover = await cdp.evaluate(`(() => {
    const style = getComputedStyle(document.querySelector('#now-playing-artist .link-button'))
    return { color: style.color, decoration: style.textDecorationLine }
  })()`)
  runner.check(
    'Now Playing artist hover is coral without underline',
    nowArtistHover.color === 'rgb(255, 64, 64)' && nowArtistHover.decoration === 'none',
    JSON.stringify(nowArtistHover)
  )
  await cdp.send('Input.dispatchMouseEvent', {
    type: 'mouseMoved',
    x: nowPlayingLinks.album.x,
    y: nowPlayingLinks.album.y
  })
  await delay(80)
  const nowAlbumHover = await cdp.evaluate(`(() => {
    const style = getComputedStyle(document.querySelector('#now-playing-album'))
    return { color: style.color, decoration: style.textDecorationLine }
  })()`)
  runner.check(
    'Now Playing album hover is coral without underline',
    nowAlbumHover.color === 'rgb(255, 64, 64)' && nowAlbumHover.decoration === 'none',
    JSON.stringify(nowAlbumHover)
  )

  runner.step('open Track info from Now Playing')
  const infoOpened = await clickSelector(cdp, '#now-playing-info')
  runner.check('Now Playing info toggle opens Track info', infoOpened)
  await cdp.waitFor(
    'Track info dialog visible',
    `document.querySelector('#track-info-dialog')?.hidden === false &&
      document.querySelector('#track-info-dialog .track-info__section') !== null &&
      document.querySelector('#track-info-dialog .track-info__status')?.hidden === true`
  )
  const infoDialog = await readTrackInfoDialog(cdp)
  const rowsFor = (sectionTitle) =>
    infoDialog.sections.find((section) => section.title === sectionTitle)?.rows ?? []
  runner.equal('Track info dialog title', infoDialog.title, 'Track info')
  runner.equal('Track info summary title', infoDialog.trackTitle, 'Lyric Test')
  runner.equal('Track info summary meta', infoDialog.trackMeta, 'Lyric Artist · Lyric Album')
  runner.check(
    'Track info exposes Track, Release, Audio, and native groups',
    ['Track', 'Release', 'Audio', 'Vorbis comments'].every((title) =>
      infoDialog.sections.some((section) => section.title === title)
    ),
    JSON.stringify(infoDialog.sections.map((section) => section.title))
  )
  runner.equal(
    'Track info composer row',
    rowsFor('Track').find((row) => row.label === 'Composer')?.value,
    'Test Composer'
  )
  runner.equal(
    'Track info BPM row',
    rowsFor('Track').find((row) => row.label === 'BPM')?.value,
    '120'
  )
  runner.equal(
    'Track info date row',
    rowsFor('Track').find((row) => row.label === 'Date')?.value,
    '2024-11-13'
  )
  runner.equal(
    'Track info copyright row',
    rowsFor('Release').find((row) => row.label === 'Copyright')?.value,
    '℗ 2026 Lyrix Test'
  )
  runner.equal(
    'Track info keeps the raw copyright tag',
    rowsFor('Vorbis comments').find((row) => row.label === 'COPYRIGHT')?.value,
    '(P) 2026 Lyrix Test'
  )
  runner.equal(
    'Track info ISRC row',
    rowsFor('Release').find((row) => row.label === 'ISRC')?.value,
    'US-LYX-26-00001'
  )
  runner.equal(
    'Track info format row',
    rowsFor('Audio').find((row) => row.label === 'Format')?.value,
    'FLAC'
  )
  runner.equal(
    'Track info bit depth row',
    rowsFor('Audio').find((row) => row.label === 'Bit depth')?.value,
    '16-bit'
  )
  runner.equal(
    'Track info sample rate row',
    rowsFor('Audio').find((row) => row.label === 'Sample rate')?.value,
    '44.1 kHz'
  )
  runner.equal(
    'Track info shows the file name only',
    rowsFor('Audio').find((row) => row.label === 'File')?.value,
    '01 - Lyric Test.flac'
  )
  runner.equal(
    'Track info exposes a native composer tag',
    rowsFor('Vorbis comments').find((row) => row.label === 'COMPOSER')?.value,
    'Test Composer'
  )
  runner.check(
    'Track info omits binary and lyric tags',
    !rowsFor('Vorbis comments').some((row) => row.label === 'LYRICS') &&
      !infoDialog.text.includes('First line of the song')
  )
  runner.check(
    'Track info adds no filesystem path',
    !/[A-Za-z]:\\/.test(infoDialog.text),
    infoDialog.text
  )
  runner.equal('Track info sets the toggle expanded state', infoDialog.nowPlayingExpanded, 'true')
  await pressKey(cdp, 'Escape')
  await cdp.waitFor(
    'Escape closes Track info',
    `document.querySelector('#track-info-dialog')?.hidden === true`
  )
  runner.check(
    'Track info closes without closing Now Playing',
    await cdp.evaluate(
      `document.querySelector('#now-playing-view').hidden === false &&
        document.querySelector('#now-playing-info').getAttribute('aria-expanded') === 'false'`
    )
  )

  runner.step('settings and lyric source stay in sync')
  const sourceMenuOpened = await clickSelector(cdp, '#lyric-source-trigger')
  runner.check('lyric source menu opens', sourceMenuOpened)
  await cdp.waitFor(
    'lyric source menu visible',
    `document.querySelector('#lyric-source-popover').hidden === false`
  )
  const initialSourceSync = await cdp.evaluate(`(() => {
    const popover = document.querySelector('#lyric-source-popover')
    return {
      trigger: document.querySelector('#lyric-source-trigger')?.textContent ?? '',
      sidecar: popover?.querySelector('[data-preference="sidecar"]')?.getAttribute('aria-checked') ?? '',
      embedded:
        popover?.querySelector('[data-preference="embedded"]')?.getAttribute('aria-checked') ?? ''
    }
  })()`)
  runner.check(
    'Auto mode starts from the sidecar preference',
    initialSourceSync.trigger.includes('Sidecar file') &&
      initialSourceSync.sidecar === 'true' &&
      initialSourceSync.embedded === 'false',
    JSON.stringify(initialSourceSync)
  )
  await pressKey(cdp, 'Escape')
  await cdp.waitFor(
    'lyric source menu closed',
    `document.querySelector('#lyric-source-popover').hidden === true`
  )

  await clickAppMenuItem(cdp, 'Settings')
  await cdp.waitFor(
    'Settings opened over Now Playing',
    `document.querySelector('#app-page-settings').hidden === false &&
      document.querySelectorAll('#app-page-settings .settings-row').length === 2`
  )
  await cdp.evaluate(
    `document.querySelector('#app-page-settings input[name="setting-lyricPreference"][value="embedded"]').click()`
  )
  await cdp.waitFor(
    'embedded preference saved from settings',
    `(async () => (await window.library.getSettings()).lyricPreference === 'embedded')()`
  )
  await cdp.waitFor(
    'source trigger follows the settings preference',
    `document.querySelector('#lyric-source-trigger')?.textContent.includes('Embedded tag') === true`
  )
  await pressKey(cdp, 'Escape')
  await cdp.waitFor(
    'Settings closed after sync change',
    `document.querySelector('#app-page-settings').hidden === true`
  )

  await clickSelector(cdp, '#lyric-source-trigger')
  await cdp.waitFor(
    'lyric source menu reopened',
    `document.querySelector('#lyric-source-popover').hidden === false`
  )
  const settingsToSource = await cdp.evaluate(`(() => {
    const popover = document.querySelector('#lyric-source-popover')
    return {
      trigger: document.querySelector('#lyric-source-trigger')?.textContent ?? '',
      sidecar: popover?.querySelector('[data-preference="sidecar"]')?.getAttribute('aria-checked') ?? '',
      embedded:
        popover?.querySelector('[data-preference="embedded"]')?.getAttribute('aria-checked') ?? ''
    }
  })()`)
  runner.check(
    'the source menu reflects the Settings preference',
    settingsToSource.trigger.includes('Embedded tag') &&
      settingsToSource.sidecar === 'false' &&
      settingsToSource.embedded === 'true',
    JSON.stringify(settingsToSource)
  )

  await cdp.evaluate(
    `document.querySelector('#lyric-source-popover [data-preference="sidecar"]').click()`
  )
  await cdp.waitFor(
    'sidecar preference restored from the source menu',
    `(async () => (await window.library.getSettings()).lyricPreference === 'sidecar')()`
  )
  await cdp.waitFor(
    'source trigger returns to sidecar',
    `document.querySelector('#lyric-source-trigger')?.textContent.includes('Sidecar file') === true`
  )
  const sourceToSettings = await cdp.evaluate(`(() => ({
    sidecar: document
      .querySelector('#lyric-source-popover [data-preference="sidecar"]')
      ?.getAttribute('aria-checked') ?? '',
    embedded:
      document
        .querySelector('#lyric-source-popover [data-preference="embedded"]')
        ?.getAttribute('aria-checked') ?? ''
  }))()`)
  runner.check(
    'the source menu can switch the preference back',
    sourceToSettings.sidecar === 'true' && sourceToSettings.embedded === 'false',
    JSON.stringify(sourceToSettings)
  )
  await pressKey(cdp, 'Escape')
  await cdp.waitFor(
    'source menu closed after restoring sidecar',
    `document.querySelector('#lyric-source-popover').hidden === true`
  )

  await clickAppMenuItem(cdp, 'Settings')
  await cdp.waitFor(
    'Settings reopened for source-menu sync',
    `document.querySelector('#app-page-settings').hidden === false &&
      document.querySelectorAll('#app-page-settings .settings-row').length === 2`
  )
  const sourceToSettingsPage = await cdp.evaluate(
    `document.querySelector('#app-page-settings input[name="setting-lyricPreference"][value="sidecar"]').checked`
  )
  runner.check('Settings reflects the source-menu preference', sourceToSettingsPage)
  await pressKey(cdp, 'Escape')
  await cdp.waitFor(
    'Settings closed after source-menu sync',
    `document.querySelector('#app-page-settings').hidden === true`
  )

  runner.step('line timing and line seeking')
  await cdp.waitFor(
    'first line current',
    `(() => {
      const line = document.querySelector('#lyric-lines .lyric-line')
      return !!line && line.classList.contains('lyric-line--current') && line.classList.contains('lyric-line--active')
    })()`
  )
  now = await readNowPlaying(cdp)
  runner.check('first line is current', now.lines[0].current && now.lines[0].active)
  runner.check('later lines are upcoming', now.lines[1].upcoming && now.lines[2].upcoming)

  const pausedBeforeSeek = await cdp.evaluate(`document.querySelector('#audio').paused`)
  const seekClicked = await cdp.evaluate(`(() => {
    const line = document.querySelectorAll('#lyric-lines .lyric-line')[2]
    if (!line) return false
    line.click()
    return true
  })()`)
  runner.check('lyric line clicked', seekClicked)
  await cdp.waitFor('line click seeks', `document.querySelector('#audio').currentTime >= 3.9`)
  const pausedAfterSeek = await cdp.evaluate(`document.querySelector('#audio').paused`)
  runner.check('line click keeps play/pause state', pausedBeforeSeek === pausedAfterSeek)
  await cdp.waitFor(
    'third line current after seek',
    `document.querySelectorAll('#lyric-lines .lyric-line')[2].classList.contains('lyric-line--current')`
  )

  runner.step('close and reopen Now Playing')
  const toggledClosed = await clickSelector(cdp, '#now-playing')
  runner.check('bottom bar toggles Now Playing closed', toggledClosed)
  await cdp.waitFor(
    'Now Playing closes from the bottom bar',
    `document.querySelector('#now-playing-view').hidden === true`
  )
  runner.check(
    'card clears its expanded state when closed',
    await cdp.evaluate(
      `document.querySelector('#now-expand').getAttribute('aria-expanded') === 'false' &&
        document.querySelector('#now-expand').getAttribute('aria-label') === 'Open Now Playing' &&
        !document.querySelector('#now-playing').classList.contains('now-playing--open') &&
        document.querySelector('#now-playing').title === 'Open Now Playing'`
    )
  )

  await clickSelector(cdp, '#now-playing')
  await cdp.waitFor(
    'bottom bar reopens Now Playing',
    `document.querySelector('#now-playing-view').hidden === false`
  )
  runner.check(
    'card shows its expanded state while open',
    await cdp.evaluate(
      `document.querySelector('#now-expand').getAttribute('aria-expanded') === 'true' &&
        document.querySelector('#now-expand').getAttribute('aria-label') === 'Close Now Playing' &&
        document.querySelector('#now-playing').classList.contains('now-playing--open') &&
        document.querySelector('#now-playing').title === 'Close Now Playing' &&
        getComputedStyle(document.querySelector('#now-expand')).transform !== 'none'`
    )
  )

  const titleClicked = await clickSelector(cdp, '#now-title')
  runner.check('track title opens the album', titleClicked)
  await cdp.waitFor(
    'title opens the album detail',
    `document.querySelector('#now-playing-view').hidden === true &&
      document.querySelector('#detail-view').hidden === false &&
      document.querySelector('#detail-title').textContent === 'Lyric Album'`
  )

  await clickSelector(cdp, '#now-playing')
  await cdp.waitFor(
    'Now Playing reopened after the title click',
    `document.querySelector('#now-playing-view').hidden === false`
  )

  const closed = await clickSelector(cdp, '#now-playing-close')
  runner.check('close button clicked', closed)
  await cdp.waitFor(
    'Now Playing closed',
    `document.querySelector('#now-playing-view').hidden === true`
  )
  now = await readNowPlaying(cdp)
  runner.check('close restores the detail view', !now.detailHidden)
  runner.equal('close keeps the selected view', now.activeView, 'albums')

  await clickSelector(cdp, '#now-playing')
  await cdp.waitFor(
    'Now Playing reopened',
    `document.querySelector('#now-playing-view').hidden === false`
  )

  runner.step('live track change: word-timed lyrics')
  const trackChangeSeek = await cdp.evaluate(`(async () => {
    const seek = document.querySelector('#seek')
    const button = document.querySelector('#next')
    if (!seek || !button || button.disabled) {
      return { clicked: false, disabledMutations: [], maxZero: false, disabled: true }
    }
    const disabledMutations = []
    let maxZero = seek.max === '0'
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        if (record.attributeName === 'disabled') disabledMutations.push(record.oldValue ?? '')
        if (record.attributeName === 'max' && (record.oldValue === '0' || seek.max === '0')) {
          maxZero = true
        }
      }
    })
    observer.observe(seek, {
      attributes: true,
      attributeFilter: ['disabled', 'max'],
      attributeOldValue: true
    })
    button.click()
    await new Promise((resolve) => setTimeout(resolve, 400))
    observer.disconnect()
    return {
      clicked: true,
      disabledMutations,
      maxZero,
      disabled: seek.disabled,
      max: seek.max
    }
  })()`)
  runner.check('next track while Now Playing is open', trackChangeSeek.clicked)
  runner.check(
    'track change leaves the seek timeline visible',
    trackChangeSeek.disabledMutations.length === 0 &&
      !trackChangeSeek.maxZero &&
      !trackChangeSeek.disabled,
    JSON.stringify(trackChangeSeek)
  )
  await cdp.waitFor(
    'word track title',
    `document.querySelector('#now-playing-title').textContent === 'Word Test'`
  )
  await cdp.waitFor(
    'word lyric DOM',
    `document.querySelectorAll('#lyric-lines .lyric-line').length === 2`
  )

  now = await readNowPlaying(cdp)
  runner.equal('word line has 4 word containers', now.lines[0].words, 4)
  runner.equal('word line has 5 segments', now.lines[0].segments, 5)
  runner.equal('word line text', now.lines[0].text, 'To the uptight tempo')
  runner.check(
    'word data-agent absent',
    now.lines.every((line) => line.agent === '')
  )

  await cdp.waitFor(
    'active segment progress',
    `(() => {
      const segment = document.querySelector('#lyric-lines .lyric-seg--active')
      return !!segment && segment.style.getPropertyValue('--progress') !== ''
    })()`
  )
  now = await readNowPlaying(cdp)
  runner.check(
    'word active segment has progress',
    now.lines[0].activeSegments === 1 && now.lines[0].activeProgress !== '',
    JSON.stringify(now.lines[0])
  )

  runner.step('plain lyrics stay static')
  const nextToPlain = await cdp.evaluate(`(() => {
    const button = document.querySelector('#next')
    if (!button || button.disabled) return false
    button.click()
    return true
  })()`)
  runner.check('next to plain track', nextToPlain)
  await cdp.waitFor(
    'plain title',
    `document.querySelector('#now-playing-title').textContent === 'Plain Test'`
  )
  await cdp.waitFor(
    'plain lyric DOM',
    `document.querySelectorAll('#lyric-lines .lyric-line').length === 3`
  )
  await cdp.waitFor(
    'plain static class',
    `document.querySelector('#lyric-lines').classList.contains('lyric-lines--static')`
  )
  await delay(600)
  now = await readNowPlaying(cdp)
  runner.check('plain lyrics are static', now.staticLines)
  runner.check(
    'plain lyrics have no current line',
    now.lines.every((line) => !line.current && !line.active)
  )

  const paused = await cdp.evaluate(`(() => {
    const audio = document.querySelector('#audio')
    if (!audio.paused) document.querySelector('#play-pause').click()
    return audio.paused
  })()`)
  runner.check('paused before plain line click', paused)
  const plainTimeBefore = await cdp.evaluate(`document.querySelector('#audio').currentTime`)
  await cdp.evaluate(`document.querySelectorAll('#lyric-lines .lyric-line')[0].click()`)
  await delay(250)
  const plainTimeAfter = await cdp.evaluate(`document.querySelector('#audio').currentTime`)
  runner.check(
    'plain line click does not seek',
    Math.abs(plainTimeAfter - plainTimeBefore) < 0.1,
    `before=${plainTimeBefore} after=${plainTimeAfter}`
  )

  runner.step('seek bar previews while dragging and commits on release')
  const seekPreview = await cdp.evaluate(`(() => {
    const seek = document.querySelector('#seek')
    const audio = document.querySelector('#audio')
    if (!audio.paused) audio.pause()
    const duration = Number(seek.max)
    const before = audio.currentTime
    let target = before + 0.6
    if (target > duration - 0.2) target = Math.max(0.1, before - 0.6)
    target = Math.round(target * 10) / 10
    seek.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    seek.value = String(target)
    seek.dispatchEvent(new Event('input', { bubbles: true }))
    const total = Math.floor(Number(seek.value))
    return {
      before,
      target,
      paused: audio.paused,
      duringTime: audio.currentTime,
      duringValue: Number(seek.value),
      duringFill: Number.parseFloat(seek.style.getPropertyValue('--fill') || '0'),
      expectedFill: (Number(seek.value) / duration) * 100,
      label: document.querySelector('#current-time').textContent,
      expectedLabel: Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0')
    }
  })()`)
  runner.check(
    'dragging previews the seek fill and time label',
    seekPreview.duringValue === seekPreview.target &&
      Math.abs(seekPreview.duringFill - seekPreview.expectedFill) < 0.6 &&
      seekPreview.label === seekPreview.expectedLabel &&
      seekPreview.paused,
    JSON.stringify(seekPreview)
  )
  runner.check(
    'dragging does not move playback',
    Math.abs(seekPreview.duringTime - seekPreview.before) < 0.05,
    JSON.stringify(seekPreview)
  )

  await cdp.evaluate(`(() => {
    const seek = document.querySelector('#seek')
    seek.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))
    seek.dispatchEvent(new Event('change', { bubbles: true }))
  })()`)
  await delay(250)
  const seekCommitted = await cdp.evaluate(`(() => {
    const seek = document.querySelector('#seek')
    const audio = document.querySelector('#audio')
    const total = Math.floor(Number(seek.value))
    return {
      time: audio.currentTime,
      value: Number(seek.value),
      fill: Number.parseFloat(seek.style.getPropertyValue('--fill') || '0'),
      expectedFill: (Number(seek.value) / Number(seek.max)) * 100,
      label: document.querySelector('#current-time').textContent,
      expectedLabel: Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0'),
      paused: audio.paused
    }
  })()`)
  runner.check(
    'releasing the seek bar commits the preview',
    Math.abs(seekCommitted.time - seekPreview.target) < 0.15 && seekCommitted.paused,
    JSON.stringify({ target: seekPreview.target, committed: seekCommitted })
  )
  runner.check(
    'committed bar stays in sync while paused',
    Math.abs(seekCommitted.value - seekPreview.target) < 0.15 &&
      Math.abs(seekCommitted.fill - seekCommitted.expectedFill) < 0.6 &&
      seekCommitted.label === seekCommitted.expectedLabel,
    JSON.stringify(seekCommitted)
  )

  runner.step('missing lyrics show the expected sidecar hint')
  const nextToMissing = await cdp.evaluate(`(() => {
    const button = document.querySelector('#next')
    if (!button || button.disabled) return false
    button.click()
    return true
  })()`)
  runner.check('next to no-lyrics track', nextToMissing)
  await cdp.waitFor(
    'no-lyrics title',
    `document.querySelector('#now-playing-title').textContent === 'No Lyrics'`
  )
  await cdp.waitFor(
    'no lyrics status',
    `(() => {
      const status = document.querySelector('#lyrics-status')
      return status.hidden === false && status.textContent.includes('No lyrics found')
    })()`
  )
  now = await readNowPlaying(cdp)
  runner.check(
    'missing lyrics name the expected sidecar',
    now.statusText.includes('"04 - No Lyrics.lrc"'),
    now.statusText
  )
  runner.check('missing lyrics hide the scroller', now.scrollerHidden)

  runner.step('Escape closes Now Playing')
  await pressKey(cdp, 'Escape')
  await cdp.waitFor(
    'Escape closes Now Playing',
    `document.querySelector('#now-playing-view').hidden === true`
  )

  runner.step('tracks view, search, and scroll survive Now Playing')
  const tracksViewClicked = await clickView(cdp, 'tracks')
  runner.check('tracks view clicked', tracksViewClicked)
  await cdp.waitFor(
    'tracks view rows',
    `document.querySelectorAll('#track-scroll .track-row').length > 10`
  )
  const trackListBorders = await cdp.evaluate(`(() => {
    const row = document.querySelector('#track-scroll .track-row-wrap')
    const header = document.querySelector('#track-scroll .list-header')
    const rule = header ? getComputedStyle(header, '::after') : null
    const surface = row ? getComputedStyle(row, '::before') : null
    const headerBox = header?.getBoundingClientRect()
    const rowBox = row?.getBoundingClientRect()
    return {
      row: row ? getComputedStyle(row).borderBottomWidth : '',
      header: header ? getComputedStyle(header).borderBottomWidth : '',
      ruleHeight: rule?.height ?? '',
      ruleLeft: rule ? parseFloat(rule.left) : 0,
      ruleRight: rule ? parseFloat(rule.right) : 0,
      surfaceLeft: surface ? parseFloat(surface.left) : 0,
      surfaceRight: surface ? parseFloat(surface.right) : 0,
      surfaceRadius: surface ? parseFloat(surface.borderTopLeftRadius) : 0,
      gap: headerBox && rowBox ? Math.round(rowBox.top - headerBox.bottom) : null
    }
  })()`)
  runner.check(
    'track list keeps only an inset, rounded, gapped hover surface',
    trackListBorders.row === '0px' &&
      trackListBorders.header === '0px' &&
      trackListBorders.ruleHeight === '1px' &&
      trackListBorders.ruleLeft > 0 &&
      trackListBorders.ruleRight > 0 &&
      trackListBorders.surfaceLeft === trackListBorders.ruleLeft &&
      trackListBorders.surfaceRight === trackListBorders.ruleRight &&
      trackListBorders.surfaceRadius === 8 &&
      trackListBorders.gap !== null &&
      trackListBorders.gap >= 6,
    JSON.stringify(trackListBorders)
  )

  await setSearch(cdp, 'Plain')
  await cdp.waitFor(
    'search filtered',
    `document.querySelectorAll('#track-scroll .track-row').length === 1`
  )
  ui = await readState(cdp)
  runner.equal('search finds the plain track', ui.trackRows[0]?.title, 'Plain Test')

  await setSearch(cdp, '')
  await cdp.waitFor(
    'search cleared',
    `document.querySelectorAll('#track-scroll .track-row').length > 10`
  )
  await cdp.evaluate(
    `document.querySelector('#track-scroll').scrollTop = document.querySelector('#track-scroll').scrollHeight`
  )
  await cdp.waitFor(
    'track list scrolled to the final row',
    `[...document.querySelectorAll('#track-scroll .track-row')].some(
      (row) => row.querySelector('.track-row-title')?.textContent === 'Word Test'
    )`
  )
  const scrollBefore = await cdp.evaluate(`document.querySelector('#track-scroll').scrollTop`)
  runner.check('tracks view actually scrolled', scrollBefore > 0, String(scrollBefore))

  await clickSelector(cdp, '#now-playing')
  await cdp.waitFor(
    'Now Playing from tracks view',
    `document.querySelector('#now-playing-view').hidden === false`
  )
  await clickSelector(cdp, '#now-playing-close')
  await cdp.waitFor(
    'Now Playing closed to tracks',
    `document.querySelector('#now-playing-view').hidden === true`
  )
  // Closing re-shows the preserved tracks view; its virtual row window is laid out on the next
  // frame, so wait for it before snapshotting or the row count is transiently zero.
  await cdp.waitFor(
    'tracks row window restored',
    `document.querySelectorAll('#track-scroll .track-row').length > 10`
  )

  now = await readNowPlaying(cdp)
  runner.equal('close keeps the search text', now.search, '')
  runner.check('close keeps the tracks view', now.activeView === 'tracks' && !now.tracksHidden)
  runner.check('close does not reset the row window', now.trackRows > 10, String(now.trackRows))
  runner.check(
    'close keeps the scroll position',
    Math.abs(now.trackScrollTop - scrollBefore) < 2,
    `before=${scrollBefore} after=${now.trackScrollTop}`
  )

  runner.step('favorites and LyrixData')
  const musicRoot = join(ctx.tempRoot, 'music')
  const rootsBefore = await fs.readdir(musicRoot).catch(() => [])
  runner.check(
    'browsing never creates LyrixData',
    !rootsBefore.some((name) => name.toLowerCase() === 'lyrixdata'),
    rootsBefore.join(',')
  )

  await clickView(cdp, 'favorites')
  await cdp.waitFor(
    'favorites view opens before any write',
    `document.querySelector('#favorites-view').hidden === false`
  )
  const notCreated = await cdp.evaluate(`(() => ({
    status: document.querySelector('#favorites-status')?.textContent ?? '',
    emptyHidden: document.querySelector('#favorites-empty')?.hidden ?? true
  }))()`)
  runner.equal(
    'favorites not-created status is exact',
    notCreated.status,
    'Not created yet. It will be created when you add your first favorite.'
  )
  runner.check('favorites empty state is visible', !notCreated.emptyHidden)

  await clickView(cdp, 'tracks')
  await cdp.waitFor(
    'tracks view returns for favoriting',
    `document.querySelector('#tracks-view').hidden === false &&
      document.querySelectorAll('#track-scroll .track-row-wrap').length > 0`
  )

  const favoriteClicked = await cdp.evaluate(`(() => {
    const button = document.querySelector('#track-scroll .track-row-wrap [data-favorite-track-id]')
    if (!button) return ''
    const title = button.closest('.track-row-wrap')?.querySelector('.track-row-title')?.textContent ?? ''
    button.click()
    return title
  })()`)
  runner.check('track row heart starts a favorite', favoriteClicked !== '', favoriteClicked)
  await cdp.waitFor(
    'favorite heart turns on',
    `document.querySelector('#track-scroll .track-row-wrap [data-favorite-track-id]')?.getAttribute('aria-pressed') === 'true'`
  )
  const favoritesFile = join(musicRoot, 'LyrixData', 'favorites.json')
  const libraryFile = join(musicRoot, 'LyrixData', 'library.json')
  const readmeFile = join(musicRoot, 'LyrixData', 'README.txt')
  const createdDeadline = Date.now() + 5000
  let created = [false, false, false]
  while (Date.now() < createdDeadline) {
    created = await Promise.all([
      fs
        .stat(favoritesFile)
        .then(() => true)
        .catch(() => false),
      fs
        .stat(libraryFile)
        .then(() => true)
        .catch(() => false),
      fs
        .stat(readmeFile)
        .then(() => true)
        .catch(() => false)
    ])
    if (created.every(Boolean)) break
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  runner.check(
    'first write creates README, library.json, and favorites.json',
    created.every(Boolean),
    JSON.stringify({ favorites: created[0], library: created[1], readme: created[2] })
  )

  await clickView(cdp, 'favorites')
  await cdp.waitFor(
    'favorites view visible',
    `document.querySelector('#favorites-view').hidden === false`
  )
  const favoritesView = await cdp.evaluate(`(() => ({
    title: document.querySelector('#favorites-scroll .track-row-title')?.textContent ?? '',
    status: document.querySelector('#favorites-status')?.textContent ?? '',
    playDisabled: document.querySelector('#favorites-play')?.disabled ?? true,
    askKeys: document.querySelector('#sort-button')?.dataset.sortKey ?? ''
  }))()`)
  runner.equal('favorites view lists the added track', favoritesView.title, favoriteClicked)
  runner.equal(
    'favorites status reports the LyrixData folder',
    favoritesView.status,
    "Saved in this library's LyrixData folder"
  )
  runner.equal('favorites Play is enabled', favoritesView.playDisabled, false)
  runner.equal('favorites default sort is Recently added', favoritesView.askKeys, 'recent')

  const favoriteRemoved = await cdp.evaluate(`(() => {
    const button = document.querySelector('#favorites-scroll [data-favorite-track-id]')
    if (!button) return false
    button.click()
    return true
  })()`)
  runner.check('favorites row heart removes the favorite', favoriteRemoved)
  await cdp.waitFor(
    'favorites empty state returns',
    `document.querySelector('#favorites-empty').hidden === false`
  )
  const emptyText = await cdp.evaluate(`document.querySelector('#favorites-empty').textContent`)
  runner.equal(
    'favorites empty state is exact',
    emptyText,
    'No favorites yet. Press the heart on any track.'
  )

  await pressKey(cdp, 'f')
  await cdp.waitFor(
    'F favors the current track from the player bar heart',
    `document.querySelector('#favorite-current-host [data-favorite-track-id]')?.getAttribute('aria-pressed') === 'true'`
  )
  await cdp.waitFor(
    'favorite toast confirms the add',
    `document.querySelector('#toast-region')?.textContent === 'Added to Favorites'`
  )
  await pressKey(cdp, 'f')
  await cdp.waitFor(
    'F removes the current favorite again',
    `document.querySelector('#favorite-current-host [data-favorite-track-id]')?.getAttribute('aria-pressed') === 'false'`
  )

  await pressKey(cdp, 'q')
  await cdp.waitFor(
    'queue panel opens for favorite check',
    `document.querySelector('#queue-panel').hidden === false`
  )
  const queueHearts = await cdp.evaluate(
    `document.querySelectorAll('#queue-scroll .queue-entry [data-favorite-track-id]').length`
  )
  runner.check('queue rows expose favorite hearts', queueHearts > 0, String(queueHearts))
  await pressKey(cdp, 'Escape')

  runner.step('play history and Recently played')
  await clickView(cdp, 'recent')
  await cdp.waitFor(
    'recent view opens with history off',
    `document.querySelector('#recent-view').hidden === false &&
      document.querySelector('#recent-record').getAttribute('aria-pressed') === 'false'`
  )
  const historyOff = await cdp.evaluate(`(() => ({
    status: document.querySelector('#recent-status')?.textContent ?? '',
    eyebrow: document.querySelector('.recent-empty__eyebrow')?.textContent ?? '',
    title: document.querySelector('.recent-empty__title')?.textContent ?? '',
    body: document.querySelector('#recent-empty-body')?.textContent ?? '',
    meta: document.querySelector('#recent-empty-meta')?.textContent ?? '',
    startHidden: document.querySelector('#recent-start')?.hidden ?? true
  }))()`)
  runner.equal(
    'history not-created status is exact',
    historyOff.status,
    "History isn't being recorded yet. Turn on Record history to create this library's LyrixData folder."
  )
  runner.check(
    'history off empty state is structured',
    historyOff.eyebrow === 'History' &&
      historyOff.title === 'Nothing played yet' &&
      historyOff.body === "History isn't being recorded for this library." &&
      /^v\d+\.\d+\.\d+\|local-first\|music$/.test(historyOff.meta),
    JSON.stringify(historyOff)
  )
  runner.equal('history off shows the start action', historyOff.startHidden, false)
  const historyFile = join(musicRoot, 'LyrixData', 'history.jsonl')
  runner.check(
    'history file does not exist before opt-in',
    !(await fs
      .stat(historyFile)
      .then(() => true)
      .catch(() => false))
  )

  await clickSelector(cdp, '#recent-record')
  await cdp.waitFor(
    'record history turns on',
    `document.querySelector('#recent-record').getAttribute('aria-pressed') === 'true'`
  )
  const historyOn = await cdp.evaluate(
    `document.querySelector('#recent-status')?.textContent ?? ''`
  )
  runner.equal(
    'history recording status is exact',
    historyOn,
    "Recording to this library's LyrixData folder"
  )

  await clickView(cdp, 'albums')
  const historyAlbumOpened = await clickAlbum(cdp, 'Lyric Album', 'Lyric Artist')
  runner.check('history album opens', historyAlbumOpened)
  const historyTrackTitle = 'Lyric Test'
  const historyTrackStarted = await clickTrack(cdp, historyTrackTitle)
  runner.check('history play track starts', historyTrackStarted)
  await cdp.waitFor(
    'history play starts',
    `document.querySelector('#play-pause').dataset.playing === 'true'`
  )
  await new Promise((resolve) => setTimeout(resolve, 4300))
  await cdp.evaluate(`document.querySelector('#play-pause')?.click()`)
  await cdp.waitFor(
    'history play paused',
    `document.querySelector('#play-pause').dataset.playing === 'false'`
  )

  const historyDeadline = Date.now() + 5000
  let historyLines = []
  while (Date.now() < historyDeadline) {
    try {
      historyLines = (await fs.readFile(historyFile, 'utf8')).split('\n').filter(Boolean)
    } catch {
      historyLines = []
    }
    if (historyLines.length > 0) break
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  runner.check(
    'counted play appends one history line',
    historyLines.length === 1,
    String(historyLines.length)
  )
  const historyRecord = historyLines.length > 0 ? JSON.parse(historyLines[0]) : null
  runner.equal('history line is version 1', historyRecord?.v, 1)
  runner.check(
    'history line carries a main timestamp',
    Number.isFinite(historyRecord?.at),
    String(historyRecord?.at)
  )

  // Move playback to a different track so the recent-row highlight must update on play.
  const otherTrackStarted = await clickTrack(cdp, 'Word Test')
  runner.check('other track starts before recent playback', otherTrackStarted)
  await cdp.waitFor(
    'other track is playing',
    `document.querySelector('#play-pause').dataset.playing === 'true'`
  )
  await clickSelector(cdp, '#play-pause')
  await cdp.waitFor(
    'other track is paused',
    `document.querySelector('#play-pause').dataset.playing === 'false'`
  )

  await clickView(cdp, 'recent')
  await cdp.waitFor(
    'recent view lists the played track',
    `document.querySelector('#recent-scroll .track-row-title')?.textContent === ${JSON.stringify(historyTrackTitle)}`
  )
  const recentMeta = await cdp.evaluate(
    `document.querySelector('#recent-scroll .track-row-meta')?.textContent ?? ''`
  )
  runner.check(
    'recent row shows plays and relative time',
    /^1 play · /.test(recentMeta),
    recentMeta
  )
  const recentOrder = await cdp.evaluate(`(() => {
    const row = document.querySelector('#recent-scroll .track-row')
    const meta = row?.querySelector('.track-row-meta')
    const heart = row?.querySelector('.favorite-button')
    const duration = row?.querySelector('.track-row-duration')
    const left = (element) => element?.getBoundingClientRect().left ?? 0
    const right = (element) => element?.getBoundingClientRect().right ?? 0
    return {
      ordered:
        !!meta && !!heart && !!duration && right(meta) < left(heart) && right(heart) < left(duration),
      durationInset: row && duration ? Math.round(right(row) - right(duration)) : null,
      durationPadding: duration ? parseFloat(getComputedStyle(duration).paddingRight) : null
    }
  })()`)
  runner.check(
    'recent heart separates the play info from an inset time column',
    recentOrder.ordered &&
      recentOrder.durationInset !== null &&
      recentOrder.durationInset >= 16 &&
      recentOrder.durationPadding !== null &&
      recentOrder.durationPadding >= 24,
    JSON.stringify(recentOrder)
  )

  await clickSelector(cdp, '#recent-play')
  await cdp.waitFor(
    'recent row highlight updates immediately',
    `document.querySelector('#recent-scroll .track-row.playing .track-row-title')?.textContent === ${JSON.stringify(historyTrackTitle)}`
  )
  await pressKey(cdp, 'q')
  await cdp.waitFor(
    'recent queue context label',
    `document.querySelector('#queue-context')?.textContent === 'Recently played'`
  )
  await pressKey(cdp, 'Escape')

  await cdp.evaluate(`(() => {
    const audio = document.querySelector('#audio')
    if (!audio.paused) document.querySelector('#play-pause').click()
  })()`)
  await clickSelector(cdp, '#recent-clear')
  await cdp.waitFor(
    'clear history asks for confirmation',
    `document.querySelector('#confirm-dialog').hidden === false`
  )
  await clickSelector(cdp, '.confirm-dialog__confirm')
  await cdp.waitFor(
    'history clears to the recorded-empty state',
    `document.querySelector('#recent-empty-body')?.textContent === 'Play a track to start building the list.'`
  )
  await new Promise((resolve) => setTimeout(resolve, 250))
  const historyAfterClear = await fs.readFile(historyFile, 'utf8').catch(() => 'missing')
  runner.equal('clear history empties the file', historyAfterClear, '')
  runner.check(
    'clear history keeps library.json',
    await fs
      .stat(join(musicRoot, 'LyrixData', 'library.json'))
      .then(() => true)
      .catch(() => false)
  )

  await clickSelector(cdp, '#recent-record')
  await cdp.waitFor(
    'record history turns off again',
    `document.querySelector('#recent-record').getAttribute('aria-pressed') === 'false'`
  )

  runner.step('playlists: add, rename, play, save queue, delete')
  await rightClickSelector(cdp, '#now-playing')
  await cdp.waitFor(
    'current track menu opens for playlist',
    `document.querySelector('.context-menu')?.hidden === false`
  )
  const currentTrackMenuLabels = await cdp.evaluate(
    `[...document.querySelectorAll('.context-menu [data-menu-item] .context-menu__label')].map(
      (item) => item.textContent
    )`
  )
  runner.check(
    'player-bar current-track menu offers Track info',
    currentTrackMenuLabels.includes('Track info…'),
    JSON.stringify(currentTrackMenuLabels)
  )
  runner.check(
    'current track menu offers Add to playlist',
    await clickMenuItem(cdp, 'Add to playlist…')
  )
  await cdp.waitFor(
    'playlist picker opens',
    `document.querySelector('#playlist-picker')?.hidden === false`
  )
  await clickSelector(cdp, '[data-picker-row="new-playlist"]')
  await cdp.waitFor(
    'picker asks for a new playlist name inline',
    `document.querySelector('#playlist-picker .playlist-picker__create')?.hidden === false`
  )
  await cdp.evaluate(`(() => {
    const input = document.querySelector('#playlist-picker .playlist-picker__create-input')
    input.value = 'Smoke Mix'
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  })()`)
  await cdp.waitFor(
    'new playlist appears in the sidebar',
    `[...document.querySelectorAll('#sidebar-nav button[data-detail-kind="playlist"]')].some((item) => item.textContent.includes('Smoke Mix'))`
  )
  const playlistFiles = await fs.readdir(join(musicRoot, 'LyrixData', 'playlists')).catch(() => [])
  runner.check(
    'playlist file uses a 32-hex id',
    playlistFiles.length === 1 && /^[0-9a-f]{32}\.json$/.test(playlistFiles[0]),
    playlistFiles.join(',')
  )

  await cdp.evaluate(`(() => {
    const item = [...document.querySelectorAll('#sidebar-nav button[data-detail-kind="playlist"]')]
      .find((candidate) => candidate.textContent.includes('Smoke Mix'))
    item?.click()
  })()`)
  await cdp.waitFor(
    'playlist detail opens',
    `document.querySelector('#playlist-view').hidden === false &&
      document.querySelector('#playlist-name').textContent === 'Smoke Mix'`
  )
  const playlistSummary = await cdp.evaluate(
    `document.querySelector('#playlist-summary')?.textContent ?? ''`
  )
  runner.check(
    'playlist summary counts the added track',
    playlistSummary.startsWith('1 track · '),
    playlistSummary
  )
  const playlistSearch = await cdp.evaluate(`(() => {
    const input = document.querySelector('#search')
    return {
      placeholder: input?.getAttribute('placeholder') ?? '',
      label: input?.getAttribute('aria-label') ?? ''
    }
  })()`)
  runner.check(
    'playlist detail scopes the search placeholder and label',
    playlistSearch.placeholder === 'Search this playlist...' &&
      playlistSearch.label === 'Search this playlist',
    JSON.stringify(playlistSearch)
  )

  await clickSelector(cdp, '#playlist-name')
  await cdp.waitFor(
    'playlist name enters inline edit',
    `document.querySelector('#playlist-name-input').hidden === false`
  )
  await cdp.evaluate(`(() => {
    const input = document.querySelector('#playlist-name-input')
    input.value = 'Smoke Mix Renamed'
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  })()`)
  await cdp.waitFor(
    'playlist rename commits',
    `document.querySelector('#playlist-name').textContent === 'Smoke Mix Renamed'`
  )
  await cdp.waitFor(
    'sidebar playlist label updates after rename',
    `[...document.querySelectorAll('#sidebar-nav button[data-detail-kind="playlist"]')].some((item) => item.textContent.includes('Smoke Mix Renamed'))`
  )

  const playlistTrackData = await cdp.evaluate(`(async () => {
    const item = [...document.querySelectorAll('#sidebar-nav button[data-detail-kind="playlist"]')]
      .find((candidate) => candidate.textContent.includes('Smoke Mix Renamed'))
    const state = await window.library.getState()
    const other = state.albums.flatMap((album) => album.tracks)
      .find((track) => track.title !== ${JSON.stringify(historyTrackTitle)})
    const result = await window.library.addPlaylistTracks({
      id: item.dataset.detailId,
      trackIds: [other.id]
    })
    return { result, otherTitle: other.title }
  })()`)
  runner.equal('playlist receives a second distinct track', playlistTrackData.result.ok, true)

  await clickView(cdp, 'albums')
  await cdp.evaluate(`(() => {
    const item = [...document.querySelectorAll('#sidebar-nav button[data-detail-kind="playlist"]')]
      .find((candidate) => candidate.textContent.includes('Smoke Mix Renamed'))
    item?.click()
  })()`)
  await cdp.waitFor(
    'playlist reopens with two rows',
    `document.querySelector('#playlist-summary')?.textContent.startsWith('2 tracks · ')`
  )
  const playlistHeader = await cdp.evaluate(`(() => {
    const scroll = document.querySelector('#playlist-scroll')
    const header = document.querySelector('#playlist-view .list-header')
    const cells = header ? [...header.querySelectorAll('.list-header__cell')] : []
    const row = scroll?.querySelector('.track-row')
    const rowWrap = scroll?.querySelector('.track-row-wrap--playlist')
    const rule = header ? getComputedStyle(header, '::after') : null
    const surface = rowWrap ? getComputedStyle(rowWrap, '::before') : null
    const headerBox = header?.getBoundingClientRect()
    const rowBox = rowWrap?.getBoundingClientRect()
    const heart = row?.querySelector('.favorite-button')
    const duration = row?.querySelector('.track-row-duration')
    const album = row?.querySelector('.track-row-album')
    const remove = row?.querySelector('.playlist-row-remove')
    const left = (element) => element?.getBoundingClientRect().left ?? 0
    const right = (element) => element?.getBoundingClientRect().right ?? 0
    return {
      labels: cells.map((cell) => cell.textContent ?? ''),
      timeIcon: cells[6]?.querySelector('use')?.getAttribute('href') ?? '',
      aligned:
        !!row &&
        Math.abs(left(cells[2]) - left(row.querySelector('.track-row-title'))) <= 2 &&
        Math.abs(left(cells[3]) - left(row.querySelector('.track-row-artist'))) <= 2 &&
        Math.abs(left(cells[4]) - left(row.querySelector('.track-row-album'))) <= 2,
      border: rowWrap ? getComputedStyle(rowWrap).borderBottomWidth : '',
      ruleHeight: rule?.height ?? '',
      ruleLeft: rule ? parseFloat(rule.left) : 0,
      ruleRight: rule ? parseFloat(rule.right) : 0,
      surfaceLeft: surface ? parseFloat(surface.left) : 0,
      surfaceRadius: surface ? parseFloat(surface.borderTopLeftRadius) : 0,
      gap: headerBox && rowBox ? Math.round(rowBox.top - headerBox.bottom) : null,
      heartBetween:
        !!heart && !!duration && !!album
          ? right(album) < left(heart) && right(heart) < left(duration)
          : null,
      durationInset: row && duration ? Math.round(right(row) - right(duration)) : null,
      durationPadding: duration ? parseFloat(getComputedStyle(duration).paddingRight) : null,
      removeAfterTime: !!remove && !!duration ? right(remove) > right(duration) : null
    }
  })()`)
  runner.check(
    'playlist header labels the columns, aligns, and keeps an inset gapped surface',
    JSON.stringify(playlistHeader.labels) ===
      JSON.stringify(['', '', 'Title', 'Artist', 'Album', '', '', '']) &&
      playlistHeader.timeIcon === '#ui-clock' &&
      playlistHeader.aligned &&
      playlistHeader.border === '0px' &&
      playlistHeader.ruleHeight === '1px' &&
      playlistHeader.ruleLeft > 0 &&
      playlistHeader.ruleRight > 0 &&
      playlistHeader.surfaceLeft === playlistHeader.ruleLeft &&
      playlistHeader.surfaceRadius === 8 &&
      playlistHeader.gap !== null &&
      playlistHeader.gap >= 6 &&
      playlistHeader.heartBetween === true &&
      playlistHeader.durationInset !== null &&
      playlistHeader.durationInset >= 16 &&
      playlistHeader.durationPadding !== null &&
      playlistHeader.durationPadding >= 24 &&
      playlistHeader.removeAfterTime === true,
    JSON.stringify(playlistHeader)
  )

  await clickSelector(cdp, '#playlist-play')
  await cdp.waitFor(
    'playlist play starts the first track',
    `document.querySelector('#now-title').textContent === ${JSON.stringify(historyTrackTitle)} &&
      document.querySelector('#audio').paused === false &&
      document.querySelector('#playlist-scroll .track-row.playing .track-row-title')?.textContent === ${JSON.stringify(historyTrackTitle)}`
  )

  await clickSelector(cdp, '#next')
  await cdp.waitFor(
    'playlist highlight follows the next track',
    `document.querySelector('#now-title').textContent === ${JSON.stringify(playlistTrackData.otherTitle)} &&
      document.querySelector('#playlist-scroll .track-row.playing .track-row-title')?.textContent === ${JSON.stringify(playlistTrackData.otherTitle)}`
  )

  runner.step('playlist drag reorder uses the shared animation')
  const playlistDragStart = await cdp.evaluate(`(() => {
    const rows = [...document.querySelectorAll('#playlist-scroll .track-row-wrap--playlist')]
    const titles = rows.map((row) => row.querySelector('.track-row-title')?.textContent ?? '')
    const source = rows[1]
    const handle = source?.querySelector('.playlist-drag-handle')
    if (!source || !handle) return null
    const rect = handle.getBoundingClientRect()
    const x = Math.round(rect.left + rect.width / 2)
    const y = Math.round(rect.top + rect.height / 2)
    handle.dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        cancelable: true,
        pointerId: 2,
        isPrimary: true,
        button: 0,
        buttons: 1,
        clientX: x,
        clientY: y
      })
    )
    window.dispatchEvent(
      new PointerEvent('pointermove', {
        bubbles: true,
        cancelable: true,
        pointerId: 2,
        isPrimary: true,
        buttons: 1,
        clientX: x,
        clientY: y - 80
      })
    )
    return { titles, sourceTitle: titles[1], x, y: y - 80 }
  })()`)
  runner.check('playlist drag starts from the row handle', playlistDragStart !== null)

  await cdp.waitFor(
    'playlist drag ghost follows the pointer',
    `document.querySelectorAll('.list-drag-ghost').length === 1`
  )
  const playlistVisuals = await cdp.evaluate(`(() => {
    const ghost = document.querySelector('.list-drag-ghost')
    const shifted = [...document.querySelectorAll('#playlist-scroll .list-drag--shifted')]
    return {
      ghostTitle: ghost?.querySelector('.track-row-title')?.textContent ?? '',
      ghostZ: ghost ? Number(getComputedStyle(ghost).zIndex) : 0,
      hasSource: !!document.querySelector('#playlist-scroll .list-drag--source'),
      shiftedCount: shifted.length,
      shiftTransform: shifted[0] ? getComputedStyle(shifted[0]).transform : '',
      insertionLines: document.querySelectorAll(
        '.queue-insert-indicator, .playlist-insertion-indicator'
      ).length
    }
  })()`)
  runner.equal(
    'playlist ghost mirrors the dragged row',
    playlistVisuals.ghostTitle,
    playlistDragStart?.sourceTitle
  )
  runner.check(
    'playlist rows make way while dragging',
    playlistVisuals.hasSource &&
      playlistVisuals.shiftedCount >= 1 &&
      playlistVisuals.shiftTransform !== 'none' &&
      playlistVisuals.ghostZ > 0,
    JSON.stringify(playlistVisuals)
  )
  runner.equal('playlist drag shows no insertion line', playlistVisuals.insertionLines, 0)

  const playlistSettling = await cdp.evaluate(`(() => {
    window.dispatchEvent(
      new PointerEvent('pointerup', {
        bubbles: true,
        pointerId: 2,
        clientX: ${Math.round(playlistDragStart?.x ?? 0)},
        clientY: ${Math.round(playlistDragStart?.y ?? 0)}
      })
    )
    const ghost = document.querySelector('.list-drag-ghost')
    return {
      present: Boolean(ghost),
      settling: ghost?.classList.contains('list-drag-ghost--settling') ?? false
    }
  })()`)
  runner.check(
    'playlist drop settles the row instead of cutting it',
    playlistSettling.present && playlistSettling.settling,
    JSON.stringify(playlistSettling)
  )
  await cdp.waitFor(
    'playlist drag ghost is removed after the settle',
    `document.querySelectorAll('.list-drag-ghost').length === 0`
  )
  const playlistAfterDrag = await cdp.evaluate(`(() => {
    const rows = [...document.querySelectorAll('#playlist-scroll .track-row-wrap--playlist')]
    return {
      titles: rows.map((row) => row.querySelector('.track-row-title')?.textContent ?? ''),
      leftovers:
        document.querySelectorAll('#playlist-scroll .list-drag--shifted').length +
        document.querySelectorAll('#playlist-scroll .list-drag--source').length
    }
  })()`)
  runner.check(
    'playlist drop swaps the rows',
    playlistAfterDrag.titles[0] === playlistDragStart?.titles[1] &&
      playlistAfterDrag.titles[1] === playlistDragStart?.titles[0],
    JSON.stringify({ before: playlistDragStart?.titles, after: playlistAfterDrag.titles })
  )
  runner.equal('playlist drag classes clear after the drop', playlistAfterDrag.leftovers, 0)

  // The native image picker is not driveable over CDP, so seed the portable cover files and let a
  // rescan exercise the summary reload, media protocol, header, and sidebar thumbnail.
  const playlistId = await cdp.evaluate(`(() => {
    const item = [...document.querySelectorAll('#sidebar-nav button[data-detail-kind="playlist"]')]
      .find((candidate) => candidate.textContent.includes('Smoke Mix Renamed'))
    return item?.dataset.detailId ?? null
  })()`)
  runner.check(
    'playlist id is available for cover seeding',
    typeof playlistId === 'string',
    playlistId
  )
  const playlistJsonPath = join(musicRoot, 'LyrixData', 'playlists', `${playlistId}.json`)
  const playlistCoverPath = join(musicRoot, 'LyrixData', 'playlists', `${playlistId}.jpg`)
  await fs.copyFile(join(musicRoot, 'cover.jpg'), playlistCoverPath)
  const rawPlaylist = JSON.parse(await fs.readFile(playlistJsonPath, 'utf8'))
  rawPlaylist.cover = { version: 'a1b2c3d4' }
  await fs.writeFile(playlistJsonPath, JSON.stringify(rawPlaylist), 'utf8')

  await clickAppMenuItem(cdp, 'Rescan library')
  await cdp.waitFor(
    'playlist cover appears in the sidebar',
    `[...document.querySelectorAll('#sidebar-nav button[data-detail-kind="playlist"]')]
      .find((item) => item.textContent.includes('Smoke Mix Renamed'))
      ?.querySelector('.sidebar__thumb')?.getAttribute('src') ===
        'media://playlist-cover/${playlistId}?v=a1b2c3d4'`,
    { timeoutMs: 30000 }
  )
  await cdp.waitFor(
    'playlist header shows the custom cover',
    `document.querySelector('#playlist-cover')?.getAttribute('src') === 'media://playlist-cover/${playlistId}?v=a1b2c3d4'`
  )
  const coverImage = await cdp.evaluate(`(() => {
    const image = document.querySelector('#playlist-cover')
    return { width: image?.naturalWidth ?? 0, complete: image?.complete ?? false }
  })()`)
  runner.check(
    'playlist cover image decodes',
    coverImage.complete === true && coverImage.width > 0,
    JSON.stringify(coverImage)
  )

  const playlistMore = await cdp.evaluate(`(() => {
    const button = document.querySelector('#playlist-more')
    const style = button ? getComputedStyle(button) : null
    return {
      text: (button?.textContent ?? '').trim(),
      icon: button?.querySelector('use')?.getAttribute('href') ?? '',
      label: button?.getAttribute('aria-label') ?? '',
      background: style?.backgroundColor ?? '',
      iconFilled: button?.querySelector('svg')?.classList.contains('icon--filled') ?? false
    }
  })()`)
  runner.check(
    'playlist More is a bare icon-only three-dot action',
    playlistMore.text === '' &&
      playlistMore.icon === '#ui-more' &&
      playlistMore.label === 'Playlist actions' &&
      playlistMore.background === 'rgba(0, 0, 0, 0)' &&
      playlistMore.iconFilled,
    JSON.stringify(playlistMore)
  )
  await clickSelector(cdp, '#playlist-more')
  await cdp.waitFor(
    'playlist More menu opens after cover seeding',
    `document.querySelector('.context-menu')?.hidden === false`
  )
  const coverMenuLabels = await cdp.evaluate(
    `[...document.querySelectorAll('.context-menu button')].map((item) => item.textContent)`
  )
  runner.check(
    'playlist More offers cover actions',
    coverMenuLabels.includes('Change cover…') && coverMenuLabels.includes('Remove cover'),
    coverMenuLabels.join('|')
  )
  await clickMenuItem(cdp, 'Remove cover')
  await cdp.waitFor(
    'removing the cover falls back to the track cover',
    `document.querySelector('#playlist-cover')?.getAttribute('src')?.startsWith('media://cover/') === true`
  )
  const sidebarFallback = await cdp.evaluate(`(() => {
    const item = [...document.querySelectorAll('#sidebar-nav button[data-detail-kind="playlist"]')]
      .find((candidate) => candidate.textContent.includes('Smoke Mix Renamed'))
    return item?.querySelector('.sidebar__thumb')?.getAttribute('src') ?? ''
  })()`)
  runner.check(
    'sidebar thumbnail falls back to the first track cover',
    sidebarFallback.startsWith('media://cover/') && sidebarFallback.endsWith('?size=small'),
    sidebarFallback
  )

  runner.step('playlist name edit commits on blur and navigation')
  await clickSelector(cdp, '[data-section-action="new-playlist"]')
  await cdp.waitFor(
    'new playlist starts inline edit',
    `document.querySelector('#playlist-name-input').hidden === false &&
      document.activeElement === document.querySelector('#playlist-name-input')`
  )
  await cdp.evaluate(`(() => {
    const input = document.querySelector('#playlist-name-input')
    input.value = 'Blur Mix'
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
  await blurActiveElement(cdp)
  await cdp.waitFor(
    'blur commits the inline playlist name',
    `document.querySelector('#playlist-name').textContent === 'Blur Mix' &&
      document.querySelector('#playlist-name-input').hidden === true`
  )
  await cdp.waitFor(
    'blur rename reaches the sidebar',
    `[...document.querySelectorAll('#sidebar-nav button[data-detail-kind="playlist"]')]
      .some((item) => item.textContent.includes('Blur Mix'))`
  )

  await clickSelector(cdp, '#playlist-name')
  await cdp.waitFor(
    'blur-mix playlist re-enters inline edit for invalid check',
    `document.querySelector('#playlist-name-input').hidden === false`
  )
  await cdp.evaluate(`(() => {
    const input = document.querySelector('#playlist-name-input')
    input.value = ''
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
  await blurActiveElement(cdp)
  await cdp.waitFor(
    'an invalid blurred name is discarded',
    `document.querySelector('#playlist-name').textContent === 'Blur Mix' &&
      document.querySelector('#playlist-name-input').hidden === true`
  )

  await clickSelector(cdp, '#playlist-name')
  await cdp.waitFor(
    'blur-mix playlist re-enters inline edit',
    `document.querySelector('#playlist-name-input').hidden === false`
  )
  await cdp.evaluate(`(() => {
    const input = document.querySelector('#playlist-name-input')
    input.value = 'Navigation Mix'
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
  await cdp.evaluate(`(() => {
    const item = [...document.querySelectorAll('#sidebar-nav button[data-detail-kind="playlist"]')]
      .find((candidate) => candidate.textContent.includes('Smoke Mix Renamed'))
    item?.click()
  })()`)
  await cdp.waitFor(
    'switching playlists flushes the previous draft',
    `document.querySelector('#playlist-name').textContent === 'Smoke Mix Renamed' &&
      document.querySelector('#playlist-name-input').hidden === true &&
      [...document.querySelectorAll('#sidebar-nav button[data-detail-kind="playlist"]')]
        .some((item) => item.textContent.includes('Navigation Mix'))`
  )

  await cdp.evaluate(`(() => {
    const item = [...document.querySelectorAll('#sidebar-nav button[data-detail-kind="playlist"]')]
      .find((candidate) => candidate.textContent.includes('Navigation Mix'))
    item?.click()
  })()`)
  await cdp.waitFor(
    'navigation-mix detail shows its committed name',
    `document.querySelector('#playlist-name').textContent === 'Navigation Mix'`
  )
  await clickSelector(cdp, '#playlist-more')
  await cdp.waitFor(
    'navigation-mix More menu opens',
    `document.querySelector('.context-menu')?.hidden === false`
  )
  await clickMenuItem(cdp, 'Delete playlist')
  await cdp.waitFor(
    'navigation-mix delete asks for confirmation',
    `document.querySelector('#confirm-dialog').hidden === false`
  )
  await clickSelector(cdp, '.confirm-dialog__confirm')
  await cdp.waitFor(
    'navigation-mix playlist is removed',
    `![...document.querySelectorAll('#sidebar-nav button[data-detail-kind="playlist"]')]
      .some((item) => item.textContent.includes('Navigation Mix'))`
  )
  await cdp.evaluate(`(() => {
    const item = [...document.querySelectorAll('#sidebar-nav button[data-detail-kind="playlist"]')]
      .find((candidate) => candidate.textContent.includes('Smoke Mix Renamed'))
    item?.click()
  })()`)
  await cdp.waitFor(
    'smoke playlist reopens after cleanup',
    `document.querySelector('#playlist-view').hidden === false &&
      document.querySelector('#playlist-name').textContent === 'Smoke Mix Renamed'`
  )

  runner.step('playlist sidebar order: new at top, drag in both sidebar modes')
  const readPlaylistOrder = () =>
    cdp.evaluate(
      `window.library.getPlaylists().then((items) => items.map((item) => ({ id: item.id, name: item.name })))`
    )
  const orderBeforeCreate = await readPlaylistOrder()
  await clickSelector(cdp, '[data-section-action="new-playlist"]')
  await cdp.waitFor(
    'sidebar-created playlist starts inline edit',
    `document.querySelector('#playlist-name-input').hidden === false`
  )
  await cdp.evaluate(`(() => {
    const input = document.querySelector('#playlist-name-input')
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  })()`)
  await cdp.waitFor(
    'new playlist appears at the top of the sidebar',
    `document.querySelector('#sidebar-nav button[data-detail-kind="playlist"] .sidebar__label')?.textContent === 'Untitled playlist'`
  )
  const orderAfterCreate = await readPlaylistOrder()
  runner.check(
    'new playlist spawns at the top and is persisted first',
    orderAfterCreate.length === orderBeforeCreate.length + 1 &&
      orderAfterCreate[0]?.name === 'Untitled playlist',
    JSON.stringify({ orderBeforeCreate, orderAfterCreate })
  )

  const expandedStart = await cdp.evaluate(`(() => {
    const buttons = [...document.querySelectorAll('#sidebar-nav button[data-detail-kind="playlist"]')]
    if (buttons.length < 2) return null
    const source = buttons[0]
    const last = buttons[buttons.length - 1]
    const sourceRect = source.getBoundingClientRect()
    const lastRect = last.getBoundingClientRect()
    const x = Math.round(sourceRect.left + sourceRect.width / 2)
    const y = Math.round(sourceRect.top + sourceRect.height / 2)
    const targetY = Math.round(lastRect.bottom + 12)
    const init = {
      bubbles: true,
      cancelable: true,
      pointerId: 21,
      isPrimary: true,
      button: 0,
      buttons: 1
    }
    source.dispatchEvent(new PointerEvent('pointerdown', { ...init, clientX: x, clientY: y }))
    window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientX: x, clientY: y + 10 }))
    return {
      sourceName: source.querySelector('.sidebar__label')?.textContent ?? '',
      x,
      y,
      targetY
    }
  })()`)
  runner.check('expanded sidebar drag starts from a playlist row', expandedStart !== null)
  await cdp.waitFor(
    'expanded sidebar drag ghost appears',
    `document.querySelectorAll('.list-drag-ghost').length === 1`
  )
  const expandedVisuals = await cdp.evaluate(`(() => {
    window.dispatchEvent(
      new PointerEvent('pointermove', {
        bubbles: true,
        cancelable: true,
        pointerId: 21,
        isPrimary: true,
        buttons: 1,
        clientX: ${Math.round(expandedStart?.x ?? 0)},
        clientY: ${Math.round(expandedStart?.targetY ?? 0)}
      })
    )
    const ghost = document.querySelector('.list-drag-ghost')
    const shifted = [...document.querySelectorAll('.sidebar__playlist-item.list-drag--shifted')]
    return {
      ghostLabel: ghost?.querySelector('.sidebar__label')?.textContent ?? '',
      ghostZ: ghost ? Number(getComputedStyle(ghost).zIndex) : 0,
      hasSource: !!document.querySelector('.sidebar__playlist-item.list-drag--source'),
      shiftedCount: shifted.length,
      insertionLines: document.querySelectorAll(
        '.queue-insert-indicator, .playlist-insertion-indicator'
      ).length
    }
  })()`)
  runner.equal(
    'expanded sidebar ghost mirrors the dragged playlist',
    expandedVisuals.ghostLabel,
    expandedStart?.sourceName
  )
  runner.check(
    'expanded sidebar rows make way with the shared drag animation',
    expandedVisuals.hasSource &&
      expandedVisuals.shiftedCount >= 1 &&
      expandedVisuals.ghostZ > 0 &&
      expandedVisuals.insertionLines === 0,
    JSON.stringify(expandedVisuals)
  )

  const expandedExpected = [...orderAfterCreate.slice(1), orderAfterCreate[0]].map(
    (item) => item.id
  )
  await cdp.evaluate(`(() => {
    window.dispatchEvent(
      new PointerEvent('pointerup', {
        bubbles: true,
        pointerId: 21,
        clientX: ${Math.round(expandedStart?.x ?? 0)},
        clientY: ${Math.round(expandedStart?.targetY ?? 0)}
      })
    )
  })()`)
  await cdp.waitFor(
    'expanded sidebar drag persists the order',
    `(async () => {
      const items = await window.library.getPlaylists()
      return items.map((item) => item.id).join(',') === ${JSON.stringify(expandedExpected.join(','))}
    })()`
  )
  await cdp.waitFor(
    'expanded sidebar drag settles',
    `document.querySelectorAll('.list-drag-ghost').length === 0`
  )

  await cdp.evaluate(`(() => {
    const handle = document.querySelector('#sidebar-resizer')
    handle.focus()
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }))
  })()`)
  await cdp.waitFor(
    'sidebar collapses before the second drag',
    `document.querySelector('#sidebar').classList.contains('sidebar--collapsed')`
  )
  const thumbDragSafe = await cdp.evaluate(
    `[...document.querySelectorAll('#sidebar-nav .sidebar__thumb')].every((image) => image.draggable === false)`
  )
  runner.check('sidebar playlist thumbnails are not native drag sources', thumbDragSafe)
  const collapsedOrder = await readPlaylistOrder()
  const collapsedStart = await cdp.evaluate(`(() => {
    const buttons = [...document.querySelectorAll('#sidebar-nav button[data-detail-kind="playlist"]')]
    if (buttons.length < 2) return null
    const source = buttons[0]
    const last = buttons[buttons.length - 1]
    const sourceRect = source.getBoundingClientRect()
    const lastRect = last.getBoundingClientRect()
    const x = Math.round(sourceRect.left + sourceRect.width / 2)
    const y = Math.round(sourceRect.top + sourceRect.height / 2)
    const targetY = Math.round(lastRect.bottom + 12)
    const init = {
      bubbles: true,
      cancelable: true,
      pointerId: 22,
      isPrimary: true,
      button: 0,
      buttons: 1
    }
    source.dispatchEvent(new PointerEvent('pointerdown', { ...init, clientX: x, clientY: y }))
    window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientX: x, clientY: y + 10 }))
    window.dispatchEvent(
      new PointerEvent('pointermove', { ...init, clientX: x, clientY: targetY })
    )
    window.dispatchEvent(
      new PointerEvent('pointerup', { ...init, buttons: 0, clientX: x, clientY: targetY })
    )
    return {
      x,
      targetY,
      sourceName: source.querySelector('.sidebar__label')?.textContent ?? '',
      ghost: document.querySelectorAll('.list-drag-ghost').length
    }
  })()`)
  runner.check(
    'collapsed sidebar drag starts from a playlist thumbnail',
    collapsedStart !== null && collapsedStart.ghost === 1
  )
  const collapsedExpected = [...collapsedOrder.slice(1), collapsedOrder[0]].map((item) => item.id)
  await cdp.waitFor(
    'collapsed sidebar drag persists the order',
    `(async () => {
      const items = await window.library.getPlaylists()
      return items.map((item) => item.id).join(',') === ${JSON.stringify(collapsedExpected.join(','))}
    })()`
  )
  await cdp.waitFor(
    'collapsed sidebar drag settles',
    `document.querySelectorAll('.list-drag-ghost').length === 0`
  )
  await cdp.evaluate(
    `document.querySelector('#sidebar-resizer').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))`
  )
  await cdp.waitFor(
    'sidebar reopens after the collapsed drag',
    `!document.querySelector('#sidebar').classList.contains('sidebar--collapsed')`
  )
  await cdp.evaluate(`(() => {
    const item = [...document.querySelectorAll('#sidebar-nav button[data-detail-kind="playlist"]')]
      .find((candidate) => candidate.textContent.includes('Smoke Mix Renamed'))
    item?.click()
  })()`)
  await cdp.waitFor(
    'smoke playlist reopens after order testing',
    `document.querySelector('#playlist-view').hidden === false &&
      document.querySelector('#playlist-name').textContent === 'Smoke Mix Renamed'`
  )
  const finalOrder = await readPlaylistOrder()
  const smokeSummary = finalOrder.find((item) => item.name === 'Smoke Mix Renamed')
  for (const item of finalOrder) {
    if (item.id === smokeSummary?.id) continue
    await cdp.evaluate(`window.library.deletePlaylist(${JSON.stringify(item.id)})`)
  }
  await cdp.waitFor(
    'sidebar order test playlists are cleaned up',
    `[...document.querySelectorAll('#sidebar-nav button[data-detail-kind="playlist"]')].length === 1`
  )

  await clickSelector(cdp, '#playlist-more')
  await cdp.waitFor(
    'playlist More menu opens',
    `document.querySelector('.context-menu')?.hidden === false`
  )
  runner.check('playlist More offers delete', await clickMenuItem(cdp, 'Delete playlist'))
  await cdp.waitFor(
    'delete playlist asks for confirmation',
    `document.querySelector('#confirm-dialog').hidden === false`
  )
  await clickSelector(cdp, '.confirm-dialog__confirm')
  await cdp.waitFor(
    'deleted playlist disappears and view falls back',
    `document.querySelector('#playlist-view').hidden === true &&
      ![...document.querySelectorAll('#sidebar-nav button[data-detail-kind="playlist"]')].some((item) => item.textContent.includes('Smoke Mix'))`
  )

  await pressKey(cdp, 'q')
  await cdp.waitFor(
    'queue opens for save as playlist',
    `document.querySelector('#queue-panel').hidden === false`
  )
  await clickSelector(cdp, '#queue-save')
  await cdp.waitFor(
    'save queue asks for a playlist name',
    `document.querySelector('#playlist-name-dialog').hidden === false`
  )
  await cdp.evaluate(
    `document.querySelector('#playlist-name-dialog .playlist-name-dialog__input').value = 'Queue Mix'`
  )
  await clickSelector(cdp, '.playlist-name-dialog__submit')
  await cdp.waitFor(
    'saved queue playlist appears in the sidebar',
    `[...document.querySelectorAll('#sidebar-nav button[data-detail-kind="playlist"]')].some((item) => item.textContent.includes('Queue Mix'))`
  )
  await clickSelector(cdp, '#queue-close')
  await cdp.waitFor(
    'queue panel closes after saving the playlist',
    `document.querySelector('#queue-panel').hidden === true`
  )

  runner.step('keyboard shortcut registry, overlay, and Escape layers')
  const shuffleBefore = await cdp.evaluate(
    `document.querySelector('#shuffle').getAttribute('aria-pressed')`
  )
  await pressKey(cdp, 's')
  await cdp.waitFor(
    'S toggles shuffle',
    `document.querySelector('#shuffle').getAttribute('aria-pressed') !== ${JSON.stringify(shuffleBefore)}`
  )
  await pressKey(cdp, 's')
  await cdp.waitFor(
    'S toggles shuffle back',
    `document.querySelector('#shuffle').getAttribute('aria-pressed') === ${JSON.stringify(shuffleBefore)}`
  )

  const playingBefore = await cdp.evaluate(`document.querySelector('#play-pause').dataset.playing`)
  await pressKey(cdp, ' ')
  await cdp.waitFor(
    'Space toggles play/pause',
    `document.querySelector('#play-pause').dataset.playing !== ${JSON.stringify(playingBefore)}`
  )
  await pressKey(cdp, ' ')
  await cdp.waitFor(
    'Space restores the play state',
    `document.querySelector('#play-pause').dataset.playing === ${JSON.stringify(playingBefore)}`
  )

  await pressKey(cdp, 'q')
  await cdp.waitFor(
    'Q opens the queue before the overlay',
    `document.querySelector('#queue-panel').hidden === false`
  )

  await pressKey(cdp, '?', { shiftKey: true })
  await cdp.waitFor(
    'Shift+/ opens the shortcuts overlay',
    `document.querySelector('#shortcut-overlay').hidden === false`
  )
  const overlay = await cdp.evaluate(`(() => {
    const root = document.querySelector('#shortcut-overlay')
    const dialog = root.querySelector('[role="dialog"]')
    const backdrop = root.querySelector('.modal__backdrop')
    const header = root.querySelector('.modal__header')
    const body = root.querySelector('.modal__body')
    const bodyRect = body?.getBoundingClientRect()
    const headerRect = header?.getBoundingClientRect()
    const chords = [...root.querySelectorAll('.shortcut-overlay__chords')]
    const lastChord = chords.at(-1)?.getBoundingClientRect()
    const bodyStyle = body ? getComputedStyle(body) : null
    return {
      modal: dialog?.getAttribute('aria-modal') ?? '',
      groups: root.querySelectorAll('.shortcut-overlay__group').length,
      labels: [...root.querySelectorAll('.shortcut-overlay__list dt')].map(
        (item) => item.textContent ?? ''
      ),
      focusedInside: dialog ? dialog.contains(document.activeElement) : false,
      rootModal: root.classList.contains('modal'),
      backdropBlur: backdrop ? getComputedStyle(backdrop).backdropFilter : '',
      borderWidth: dialog ? getComputedStyle(dialog).borderTopWidth : '',
      headerRule: header ? getComputedStyle(header).borderBottomWidth : '',
      zIndex: getComputedStyle(root).zIndex,
      scrollBody: body?.classList.contains('modal__body--scroll') ?? false,
      scrollbarGutter: bodyStyle?.scrollbarGutter ?? '',
      bodyPaddingRight: bodyStyle?.paddingRight ?? '',
      bodyMarginTop: bodyStyle?.marginTop ?? '',
      headerToBody: bodyRect && headerRect ? bodyRect.top - headerRect.bottom : 0,
      contentToBody:
        bodyRect && lastChord ? bodyRect.right - lastChord.right : 0
    }
  })()`)
  runner.equal('shortcuts overlay is a modal dialog', overlay.modal, 'true')
  runner.check('overlay groups shortcuts by category', overlay.groups >= 5, String(overlay.groups))
  runner.check(
    'overlay lists playback and help shortcuts',
    overlay.labels.includes('Play / pause') && overlay.labels.includes('Show keyboard shortcuts'),
    overlay.labels.join('|')
  )
  runner.check('overlay takes focus', overlay.focusedInside)
  runner.check(
    'shortcuts use the shared borderless blurred modal chrome',
    overlay.rootModal &&
      overlay.backdropBlur === 'blur(8px)' &&
      overlay.borderWidth === '0px' &&
      overlay.headerRule === '1px' &&
      overlay.zIndex === '80',
    JSON.stringify(overlay)
  )
  runner.check(
    'shortcut scrollbar keeps clear of the header rule and chord badges',
    overlay.scrollBody &&
      overlay.scrollbarGutter === 'stable' &&
      overlay.bodyPaddingRight === '12px' &&
      overlay.bodyMarginTop === '14px' &&
      overlay.headerToBody >= 12 &&
      overlay.contentToBody >= 16,
    JSON.stringify(overlay)
  )

  await pressKey(cdp, 'Escape')
  await cdp.waitFor(
    'Escape closes the overlay before the queue',
    `document.querySelector('#shortcut-overlay').hidden === true &&
      document.querySelector('#queue-panel').hidden === false`
  )
  await pressKey(cdp, 'Escape')
  await cdp.waitFor(
    'Escape then closes the queue panel',
    `document.querySelector('#queue-panel').hidden === true`
  )

  const helpOpened = await clickAppMenuItem(cdp, 'Keyboard shortcuts')
  runner.check('toolbar help button opens the overlay', helpOpened)
  await cdp.waitFor(
    'help button overlay visible',
    `document.querySelector('#shortcut-overlay').hidden === false`
  )
  await pressKey(cdp, 'Escape')
  await cdp.waitFor(
    'help button overlay closes',
    `document.querySelector('#shortcut-overlay').hidden === true`
  )

  const mediaSession = await cdp.evaluate(`(() => ({
    supported: 'mediaSession' in navigator,
    title: navigator.mediaSession?.metadata?.title ?? '',
    state: navigator.mediaSession?.playbackState ?? '',
    nowTitle: document.querySelector('#now-title').textContent
  }))()`)
  runner.check('Media Session API is available', mediaSession.supported)
  runner.equal(
    'Media Session metadata matches the playing track',
    mediaSession.title,
    mediaSession.nowTitle
  )
  runner.check(
    'Media Session playback state is published',
    mediaSession.state === 'playing' || mediaSession.state === 'paused',
    mediaSession.state
  )

  runner.step('renderer stayed clean')
  runner.check('no renderer exceptions', cdp.exceptions.length === 0, cdp.exceptions.join(' | '))
  runner.check('no console errors', cdp.consoleErrors.length === 0, cdp.consoleErrors.join(' | '))
  runner.check('no browser log errors', cdp.logErrors.length === 0, cdp.logErrors.join(' | '))
  runner.check('app is still running', ctx.app.running)
  if (process.env.LYRIX_E2E_VERBOSE === '1') {
    console.log('--- app log ---')
    console.log(ctx.app.logs)
  }
}

async function run() {
  const tempRoot = await makeTempRoot('smoke')
  const musicDir = join(tempRoot, 'music')
  const userDataDir = join(tempRoot, 'userData')
  let ctx = { app: null, cdp: null, tempRoot }

  try {
    await copyFixtureTree('lyrics', musicDir)
    await fs.writeFile(join(musicDir, '01 - Lyric Test.lrc'), `${SIDECAR_LYRICS}\n`, 'utf8')
    const app = await launchApp({
      userDataDir,
      settings: { lastFolder: musicDir, volume: 0.5 }
    })
    ctx = { app, cdp: app.cdp, tempRoot }

    const failures = await runSuite({
      title: 'E2E smoke',
      main: (runner) => main(runner, ctx),
      app,
      cdp: app.cdp,
      tempRoot,
      stateExpression: NOW_PLAYING_STATE_EXPRESSION,
      stopAll: stopAllApps
    })
    process.exitCode = failures === 0 ? 0 : 1
  } catch (error) {
    console.error(error)
    process.exitCode = 1
  } finally {
    await stopAllApps()
    if (process.exitCode !== 0 && process.exitCode !== undefined) {
      // Keep the temp directory for diagnosis; runSuite already prints the path.
      console.error(`Temp directory: ${tempRoot}`)
    } else if (!process.env.LYRIX_E2E_KEEP) {
      await fs.rm(tempRoot, { recursive: true, force: true }).catch(() => {})
    }
  }
}

run()
