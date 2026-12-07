import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { copyFixtureTree, launchApp, makeTempRoot, stopAllApps } from './lib/app.mjs'
import {
  NOW_PLAYING_STATE_EXPRESSION,
  clickAlbum,
  clickSelector,
  clickTrack,
  readNowPlaying,
  readState
} from './lib/dom.mjs'
import { runSuite } from './lib/runner.mjs'

const EXPECTED = [
  { title: 'FLAC Track', name: 'FLAC', quality: 'FLAC' },
  { title: 'MP3 Track', name: 'MP3', quality: 'MP3' },
  { title: 'Vorbis Track', name: 'Vorbis', quality: 'Vorbis' },
  { title: 'Opus Track', name: 'Opus', quality: 'Opus' },
  { title: 'AAC Track', name: 'AAC', quality: 'AAC' },
  { title: 'WAV Track', name: 'WAV 16-bit', quality: 'WAV' },
  { title: 'WAV 24-bit Track', name: 'WAV 24-bit', quality: 'WAV' },
  { title: 'WAV Float Track', name: 'WAV float', quality: 'WAV' }
]

const EXCLUDED = ['ALAC Track', 'Speex Track', 'ADPCM Track', 'AIFF Track']

async function waitForResult(cdp, label, expression, options) {
  try {
    await cdp.waitFor(label, expression, options)
    return true
  } catch {
    return false
  }
}

async function main(runner, { app, cdp }) {
  runner.step('formats: mixed library scan')
  await cdp.waitFor(
    'mixed-format album',
    `document.querySelectorAll('#album-grid .album-card').length === 1`
  )
  let ui = await readState(cdp)
  runner.equal(
    'one mixed album',
    ui.albums.map((album) => album.title),
    ['Format Album']
  )
  runner.equal('album artist', ui.albums[0]?.artist, 'Format Artist')

  runner.check('mixed album opened', await clickAlbum(cdp, 'Format Album', 'Format Artist'))
  await cdp.waitFor('mixed album detail', `document.querySelector('#detail-view').hidden === false`)
  ui = await readState(cdp)
  runner.equal(
    'only supported formats are listed',
    ui.tracks.map((track) => track.title),
    EXPECTED.map((track) => track.title)
  )
  runner.equal('mixed album quality summary', ui.detailQuality, 'Mixed formats')
  for (const title of EXCLUDED) {
    runner.check(`${title} is ignored`, !ui.tracks.some((track) => track.title === title))
  }

  const coverLoaded = await waitForResult(
    cdp,
    'non-FLAC embedded cover',
    `(() => {
      const image = document.querySelector('#detail-cover')
      return !!image && image.complete && image.naturalWidth > 0
    })()`,
    { timeoutMs: 10_000 }
  )
  runner.check('non-FLAC embedded cover loaded', coverLoaded)

  for (const expected of EXPECTED) {
    runner.step(`formats: ${expected.name}`)
    runner.check(`${expected.name} track clicked`, await clickTrack(cdp, expected.title))

    const playing = await waitForResult(
      cdp,
      `${expected.name} playback`,
      `(() => {
        const audio = document.querySelector('#audio')
        return document.querySelector('#now-title').textContent === ${JSON.stringify(expected.title)} &&
          !audio.paused && Number.isFinite(audio.duration) && audio.duration > 2.5 &&
          audio.currentTime > 0.15
      })()`,
      { timeoutMs: 10_000 }
    )
    runner.check(`${expected.name} plays`, playing)
    if (!playing) continue

    const duration = await cdp.evaluate(`document.querySelector('#audio').duration`)
    runner.check(
      `${expected.name} reports its duration`,
      Number.isFinite(duration) && duration > 2.5 && duration < 3.7,
      `duration=${duration}`
    )

    const target = Math.round(duration * 500) / 1000
    await cdp.evaluate(`document.querySelector('#audio').currentTime = ${target}`)
    const seeked = await waitForResult(
      cdp,
      `${expected.name} seek`,
      `(() => {
        const audio = document.querySelector('#audio')
        return !audio.paused && Math.abs(audio.currentTime - ${target}) < 0.5
      })()`,
      { timeoutMs: 5_000 }
    )
    runner.check(`${expected.name} seeks`, seeked)

    runner.check(`${expected.name} Now Playing opened`, await clickSelector(cdp, '#now-playing'))
    await cdp.waitFor(
      `${expected.name} Now Playing visible`,
      `document.querySelector('#now-playing-view').hidden === false`
    )
    const nowPlaying = await readNowPlaying(cdp)
    runner.equal(`${expected.name} Now Playing title`, nowPlaying.title, expected.title)
    runner.check(
      `${expected.name} Now Playing quality`,
      nowPlaying.quality.startsWith(`${expected.quality} ·`),
      nowPlaying.quality
    )

    if (expected.name === 'MP3') {
      const lyricsLoaded = await waitForResult(
        cdp,
        'MP3 embedded lyrics',
        `document.querySelectorAll('#lyric-lines .lyric-line').length >= 3`,
        { timeoutMs: 10_000 }
      )
      runner.check('MP3 embedded lyrics rendered', lyricsLoaded)
      if (lyricsLoaded) {
        const withLyrics = await readNowPlaying(cdp)
        runner.check(
          'MP3 first lyric line',
          withLyrics.lines[0]?.text.includes('First format line') ?? false,
          JSON.stringify(withLyrics.lines)
        )
      }
    }

    runner.check(
      `${expected.name} Now Playing closed`,
      await clickSelector(cdp, '#now-playing-close')
    )
    await cdp.waitFor(
      `${expected.name} Now Playing hidden`,
      `document.querySelector('#now-playing-view').hidden === true`
    )
  }

  runner.step('formats: health')
  runner.check('no renderer exceptions', cdp.exceptions.length === 0, cdp.exceptions.join(' | '))
  runner.check('no console errors', cdp.consoleErrors.length === 0, cdp.consoleErrors.join(' | '))
  runner.check('no browser log errors', cdp.logErrors.length === 0, cdp.logErrors.join(' | '))
  runner.check('app is still running', app.running)
}

async function run() {
  const tempRoot = await makeTempRoot('formats')
  const musicDir = join(tempRoot, 'music')
  const userDataDir = join(tempRoot, 'userData')
  await copyFixtureTree('formats', musicDir)

  try {
    const app = await launchApp({
      userDataDir,
      settings: { lastFolder: musicDir, volume: 0 }
    })
    const failures = await runSuite({
      title: 'E2E formats',
      main: (runner) => main(runner, { app, cdp: app.cdp }),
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
