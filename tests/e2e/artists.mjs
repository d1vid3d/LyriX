#!/usr/bin/env node
// Tier 1 companion: multi-artist (comma) credits must split into real artist rows, keep the full
// display credit, and resolve per-name navigation. Seeds library-cache.json so the scan reuses the
// patched metadata without rewriting fixture tags.
import { promises as fs } from 'node:fs'
import { dirname, join } from 'node:path'
import { fixturePath, launchApp, makeTempRoot, stopAllApps } from './lib/app.mjs'
import {
  clickAlbum,
  clickArtist,
  clickMenuItem,
  clickSelector,
  clickTrack,
  clickView,
  NOW_PLAYING_STATE_EXPRESSION,
  readState,
  rightClickSelector
} from './lib/dom.mjs'
import { runSuite } from './lib/runner.mjs'

const COLLAB_ARTIST = 'Artist One, Artist Two'

async function cachedEntry(source, target, overrides) {
  await fs.mkdir(dirname(target), { recursive: true })
  await fs.copyFile(source, target)
  const stats = await fs.stat(target)
  return {
    mtimeMs: stats.mtimeMs,
    size: stats.size,
    title: 'Track',
    artist: 'Artist One',
    album: 'Album',
    albumArtist: 'Artist One',
    trackNumber: 1,
    discNumber: 1,
    year: 2020,
    duration: 2,
    extras: {
      genre: [],
      copyright: null,
      composer: [],
      label: [],
      catalogNumber: [],
      releaseDate: null
    },
    quality: {
      codec: 'FLAC',
      container: 'FLAC',
      lossless: true,
      bitDepth: 16,
      sampleRate: 44100,
      bitrate: null,
      channels: 2,
      codecProfile: null
    },
    ...overrides
  }
}

async function main(runner, { cdp }) {
  runner.step('multi-artist credits split into artist rows')

  await cdp.waitFor(
    'seeded albums load',
    `document.querySelectorAll('#album-grid .album-card').length === 2`,
    { timeoutMs: 30000 }
  )
  await clickView(cdp, 'artists')
  await cdp.waitFor(
    'artist rows render',
    `document.querySelectorAll('#artist-list .artist-row').length === 2`
  )

  const ui = await readState(cdp)
  runner.equal(
    'comma credits split into separate artist rows',
    ui.artists.map((artist) => artist.name),
    ['Artist One', 'Artist Two']
  )
  runner.check(
    'no raw comma artist row remains',
    !ui.artists.some((artist) => artist.name.includes(','))
  )
  runner.equal(
    'primary artist counts the collab album',
    ui.artists.find((artist) => artist.name === 'Artist One')?.meta,
    '1 album · 2 tracks'
  )
  runner.equal(
    'guest artist counts both albums',
    ui.artists.find((artist) => artist.name === 'Artist Two')?.meta,
    '2 albums · 3 tracks'
  )

  await clickArtist(cdp, 'Artist One')
  await cdp.waitFor(
    'primary artist detail shows the collab album',
    `document.querySelector('#artist-detail-view').hidden === false &&
      document.querySelector('#artist-name').textContent === 'Artist One' &&
      [...document.querySelectorAll('#artist-album-grid .album-card')]
        .some((card) => card.querySelector('.album-title')?.textContent === 'Collab Album')`
  )

  runner.step('per-credit links and primary menu navigation')

  await clickView(cdp, 'albums')
  await cdp.waitFor('album grid returns', `document.querySelector('#grid-view').hidden === false`)
  runner.check(
    'collab album keeps the full display credit',
    await clickAlbum(cdp, 'Collab Album', COLLAB_ARTIST)
  )
  await cdp.waitFor('collab album opens', `document.querySelector('#detail-view').hidden === false`)
  await clickTrack(cdp, 'Together One')
  await cdp.waitFor(
    'collab track plays',
    `document.querySelector('#now-title').textContent === 'Together One' &&
      document.querySelector('#audio').paused === false`
  )

  const barLinks = await cdp.evaluate(
    `[...document.querySelectorAll('#now-artist .link-button')].map((item) => item.textContent)`
  )
  runner.equal('player bar splits both credits into links', barLinks, ['Artist One', 'Artist Two'])

  await clickSelector(cdp, '#now-playing')
  await cdp.waitFor(
    'now playing opens',
    `document.querySelector('#now-playing-view').hidden === false`
  )
  const cardLinks = await cdp.evaluate(
    `[...document.querySelectorAll('#now-playing-artist .link-button')].map((item) => item.textContent)`
  )
  runner.equal('now playing splits both credits into links', cardLinks, [
    'Artist One',
    'Artist Two'
  ])
  const cardText = await cdp.evaluate(
    `document.querySelector('#now-playing-artist')?.textContent ?? ''`
  )
  runner.equal('now playing keeps the full display credit', cardText, COLLAB_ARTIST)

  await cdp.evaluate(`document.querySelectorAll('#now-playing-artist .link-button')[1].click()`)
  await cdp.waitFor(
    'second credit opens the second artist',
    `document.querySelector('#artist-detail-view').hidden === false &&
      document.querySelector('#artist-name').textContent === 'Artist Two'`
  )

  runner.step('track view splits both credits into links')
  await clickView(cdp, 'tracks')
  await cdp.waitFor(
    'tracks view shows the collab row',
    `[...document.querySelectorAll('#track-scroll .track-row')].some(
      (row) => row.querySelector('.track-row-title')?.textContent === 'Together One'
    )`
  )
  const trackArtistLinks = await cdp.evaluate(`(() => {
    const row = [...document.querySelectorAll('#track-scroll .track-row')].find(
      (item) => item.querySelector('.track-row-title')?.textContent === 'Together One'
    )
    return row
      ? [...row.querySelectorAll('.track-row-artist .link-button')].map(
          (item) => item.textContent
        )
      : []
  })()`)
  runner.equal('track view splits both credits into links', trackArtistLinks, [
    'Artist One',
    'Artist Two'
  ])
  await cdp.evaluate(`(() => {
    const row = [...document.querySelectorAll('#track-scroll .track-row')].find(
      (item) => item.querySelector('.track-row-title')?.textContent === 'Together One'
    )
    row?.querySelectorAll('.track-row-artist .link-button')[1]?.click()
  })()`)
  await cdp.waitFor(
    'track view second credit opens the second artist',
    `document.querySelector('#artist-detail-view').hidden === false &&
      document.querySelector('#artist-name').textContent === 'Artist Two'`
  )
  runner.check('track view second credit opens the second artist', true)

  await clickView(cdp, 'albums')
  await cdp.waitFor(
    'grid returns for menu test',
    `document.querySelector('#grid-view').hidden === false`
  )
  await clickAlbum(cdp, 'Collab Album', COLLAB_ARTIST)
  await cdp.waitFor(
    'collab album reopens',
    `document.querySelector('#detail-view').hidden === false`
  )
  await rightClickSelector(cdp, '#track-list .track')
  await cdp.waitFor('track menu opens', `document.querySelector('.context-menu')?.hidden === false`)
  runner.check('track menu offers Go to artist', await clickMenuItem(cdp, 'Go to artist'))
  await cdp.waitFor(
    'Go to artist resolves the first credit',
    `document.querySelector('#artist-detail-view').hidden === false &&
      document.querySelector('#artist-name').textContent === 'Artist One'`
  )
}

async function run() {
  const tempRoot = await makeTempRoot('artists')
  const musicDir = join(tempRoot, 'music')
  const userDataDir = join(tempRoot, 'userData')
  let app = null

  try {
    const collabOne = await cachedEntry(
      fixturePath('library', 'Album A', '01 - First.flac'),
      join(musicDir, 'Collab', '01 - Together One.flac'),
      {
        title: 'Together One',
        artist: COLLAB_ARTIST,
        album: 'Collab Album',
        albumArtist: COLLAB_ARTIST,
        trackNumber: 1
      }
    )
    const collabTwo = await cachedEntry(
      fixturePath('library', 'Album A', '02 - Second.flac'),
      join(musicDir, 'Collab', '02 - Together Two.flac'),
      {
        title: 'Together Two',
        artist: 'Artist Two',
        album: 'Collab Album',
        albumArtist: COLLAB_ARTIST,
        trackNumber: 2,
        duration: 5
      }
    )
    const solo = await cachedEntry(
      fixturePath('library', 'Other', '03 - Third.flac'),
      join(musicDir, 'Solo', '01 - Alone.flac'),
      {
        title: 'Alone',
        artist: 'Artist Two',
        album: 'Solo Album',
        albumArtist: 'Artist Two',
        trackNumber: 1,
        duration: 1
      }
    )

    await fs.mkdir(userDataDir, { recursive: true })
    await fs.writeFile(
      join(userDataDir, 'library-cache.json'),
      JSON.stringify({
        version: 3,
        folder: musicDir,
        tracks: {
          [join(musicDir, 'Collab', '01 - Together One.flac')]: collabOne,
          [join(musicDir, 'Collab', '02 - Together Two.flac')]: collabTwo,
          [join(musicDir, 'Solo', '01 - Alone.flac')]: solo
        }
      }),
      'utf8'
    )

    app = await launchApp({
      userDataDir,
      settings: { lastFolder: musicDir, volume: 0, rescanOnStartup: false }
    })
    const failures = await runSuite({
      title: 'E2E artists',
      main: (runner) => main(runner, { cdp: app.cdp }),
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
      console.error(`Temp directory: ${tempRoot}`)
    } else if (!process.env.LYRIX_E2E_KEEP) {
      await fs.rm(tempRoot, { recursive: true, force: true }).catch(() => {})
    }
  }
}

run()
