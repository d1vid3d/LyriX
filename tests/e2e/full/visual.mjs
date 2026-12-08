#!/usr/bin/env node
// Tier 3: optional visual/CSS regression checks. Kept separate from the functional suites because
// computed colors and gradients are legitimate to change during a styling refactor.
import { join } from 'node:path'
import { copyFixtureTree, launchApp, makeTempRoot, stopAllApps } from '../lib/app.mjs'
import { clickSelector, clickTrack, clickView, pauseAudio, setSearch } from '../lib/dom.mjs'
import { delay } from '../lib/cdp.mjs'
import { runSuite } from '../lib/runner.mjs'

// The most recently launched app is the artifact target if a visual check throws.
const active = { app: null, cdp: null }

function alpha(color) {
  const match = /rgba?\(([^)]+)\)/.exec(color)
  if (!match) return null
  const parts = match[1].split(',').map((part) => part.trim())
  return parts.length === 4 ? Number(parts[3]) : 1
}

function buttonStateScript() {
  return `(() => {
    const read = (id) => {
      const button = document.querySelector('#' + id)
      if (!button) return null
      const rect = button.getBoundingClientRect()
      const icons = [...button.querySelectorAll('svg.icon')]
      const visible = icons.filter((icon) => getComputedStyle(icon).display !== 'none')
      const iconRect = visible[0]?.getBoundingClientRect()
      const style = getComputedStyle(button)
      const badge = button.querySelector('.repeat-one-badge')
      return {
        text: (button.textContent ?? '').trim(),
        disabled: button.disabled,
        label: button.getAttribute('aria-label'),
        title: button.getAttribute('title'),
        playing: button.dataset.playing ?? '',
        pressed: button.getAttribute('aria-pressed') ?? '',
        repeat: button.dataset.repeat ?? '',
        badgeVisible: badge ? getComputedStyle(badge).display !== 'none' : false,
        iconCount: icons.length,
        visibleIconCount: visible.length,
        iconOffsetX: iconRect
          ? Math.round(iconRect.left + iconRect.width / 2 - (rect.left + rect.width / 2))
          : null,
        iconOffsetY: iconRect
          ? Math.round(iconRect.top + iconRect.height / 2 - (rect.top + rect.height / 2))
          : null,
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        background: style.backgroundColor,
        color: style.color
      }
    }
    return {
      shuffle: read('shuffle'),
      previous: read('previous'),
      playPause: read('play-pause'),
      next: read('next'),
      repeat: read('repeat')
    }
  })()`
}

async function wordFlash(runner, tempRoot) {
  const root = join(tempRoot, 'word-flash')
  const musicDir = join(root, 'music')
  const userDataDir = join(root, 'userData')
  await copyFixtureTree('lyrics', musicDir)

  runner.step('visual: word-highlight colors')
  const app = await launchApp({
    userDataDir,
    settings: { lastFolder: musicDir, volume: 0.4 }
  })
  const { cdp } = app
  active.app = app
  active.cdp = cdp

  await cdp.waitFor(
    'library card',
    `document.querySelectorAll('#album-grid .album-card').length === 1`
  )
  await clickSelector(cdp, '#album-grid .album-card')
  await cdp.waitFor('detail view', `document.querySelector('#detail-view').hidden === false`)
  runner.check('word track clicked', await clickTrack(cdp, 'Word Test'))
  await cdp.waitFor(
    'word track playing',
    `document.querySelector('#now-title').textContent === 'Word Test'`
  )

  // Pause immediately so the 8 s fixture cannot advance while the test runs.
  await pauseAudio(cdp)
  await clickSelector(cdp, '#now-playing')
  await cdp.waitFor(
    'word lyric DOM',
    `document.querySelectorAll('#lyric-lines .lyric-line').length === 2 &&
       document.querySelectorAll('#lyric-lines .lyric-line')[0].querySelectorAll('.lyric-seg').length === 5`
  )
  const metadataChrome = await cdp.evaluate(`(() => {
    const info = document.querySelector('#now-playing-info')
    const infoStyle = getComputedStyle(info)
    const quality = document.querySelector('#now-playing-quality')
    const qualityStyle = getComputedStyle(quality)
    return {
      infoColor: infoStyle.color,
      infoBackground: infoStyle.backgroundColor,
      infoWidth: Math.round(info.getBoundingClientRect().width),
      infoHeight: Math.round(info.getBoundingClientRect().height),
      infoHref: info.querySelector('use')?.getAttribute('href') ?? '',
      qualityText: quality?.textContent ?? '',
      qualityColor: qualityStyle.color,
      qualityFont: qualityStyle.fontFamily,
      qualityHidden: quality?.hidden ?? true
    }
  })()`)
  runner.check(
    'Now Playing info toggle is the neutral gray icon button',
    metadataChrome.infoColor === 'rgb(156, 156, 157)' &&
      metadataChrome.infoBackground === 'rgba(0, 0, 0, 0)' &&
      metadataChrome.infoWidth === 34 &&
      metadataChrome.infoHeight === 34 &&
      metadataChrome.infoHref === '#ui-info',
    JSON.stringify(metadataChrome)
  )
  runner.check(
    'Now Playing quality line is mono smoke text',
    !metadataChrome.qualityHidden &&
      metadataChrome.qualityText === 'FLAC · 16-bit / 44.1 kHz · Stereo' &&
      metadataChrome.qualityColor === 'rgb(106, 107, 108)' &&
      metadataChrome.qualityFont.includes('Geist Mono'),
    JSON.stringify(metadataChrome)
  )

  // Park inside the first syllable so it is the active segment.
  await cdp.evaluate(`(() => {
      const audio = document.querySelector('#audio')
      audio.pause()
      audio.currentTime = 0.6
    })()`)
  await cdp.waitFor(
    'first segment active',
    `document.querySelectorAll('#lyric-lines .lyric-line')[0].querySelectorAll('.lyric-seg')[0].classList.contains('lyric-seg--active')`
  )
  await delay(300)

  const lineColors = await cdp.evaluate(`(() => {
      const lines = document.querySelectorAll('#lyric-lines .lyric-line')
      const line0 = lines[0]
      const line1 = lines[1]
      const segments = line0.querySelectorAll('.lyric-seg')
      const colorOf = (element) => getComputedStyle(element).color
      return {
        current: line0.classList.contains('lyric-line--current'),
        activeSeg: colorOf(segments[0]),
        activeFill: getComputedStyle(segments[0]).webkitTextFillColor,
        upcomingInCurrent: colorOf(segments[1]),
        upcomingClass: segments[1].className,
        upcomingInLaterLine: colorOf(line1.querySelectorAll('.lyric-seg')[0]),
        currentLineColor: colorOf(line0),
        laterLineColor: colorOf(line1),
        activeFilter: getComputedStyle(line0).filter,
        laterFilter: getComputedStyle(line1).filter,
        markerWidth: getComputedStyle(line0).borderLeftWidth,
        markerColor: getComputedStyle(line0).borderLeftColor
      }
    })()`)
  runner.check('first line is current', lineColors.current)
  runner.check(
    'active lyric line is sharp white with the coral marker',
    lineColors.activeFilter === 'blur(0px)' &&
      lineColors.laterFilter === 'blur(2.5px)' &&
      lineColors.currentLineColor === 'rgb(255, 255, 255)' &&
      lineColors.laterLineColor === 'rgb(106, 107, 108)' &&
      lineColors.markerWidth === '2px' &&
      /^rgba?\(255, 64, 64(?:, 1)?\)$/.test(lineColors.markerColor),
    JSON.stringify(lineColors)
  )
  runner.check(
    'unsung words in the current line use the bright active color',
    lineColors.upcomingClass.includes('lyric-seg--upcoming') &&
      lineColors.upcomingInCurrent === 'rgb(255, 255, 255)',
    lineColors.upcomingInCurrent
  )
  runner.check(
    'unsung words in later lines stay dim',
    lineColors.upcomingInLaterLine === 'rgb(106, 107, 108)',
    lineColors.upcomingInLaterLine
  )

  // Record the computed color at the exact moment each class change lands.
  await cdp.evaluate(`(() => {
      window.__segSamples = []
      const segment = document.querySelectorAll('#lyric-lines .lyric-line')[0].querySelectorAll('.lyric-seg')[0]
      const observer = new MutationObserver(() => {
        const style = getComputedStyle(segment)
        window.__segSamples.push({
          className: segment.className,
          color: style.color,
          fill: style.webkitTextFillColor
        })
      })
      observer.observe(segment, { attributes: true, attributeFilter: ['class'] })
      window.__segObserver = observer
    })()`)

  // Cross the syllable boundary (0.5 -> 1.0).
  await cdp.evaluate(`document.querySelector('#audio').currentTime = 1.1`)
  await cdp.waitFor(
    'second segment active',
    `document.querySelectorAll('#lyric-lines .lyric-line')[0].querySelectorAll('.lyric-seg')[1].classList.contains('lyric-seg--active')`
  )
  await delay(400)

  const samples = await cdp.evaluate(`(() => {
      window.__segObserver.disconnect()
      return window.__segSamples
    })()`)
  const sungSamples = samples.filter(
    (sample) =>
      sample.className.includes('lyric-seg--sung') &&
      !sample.className.includes('lyric-seg--active')
  )
  runner.check(
    'segment recorded leaving the active state',
    sungSamples.length > 0,
    String(samples.length)
  )
  runner.check(
    'previous sung words keep the coral highlight',
    sungSamples.length > 0 &&
      sungSamples.every(
        (sample) => alpha(sample.color) === 1 && sample.color === 'rgb(255, 64, 64)'
      ),
    JSON.stringify(sungSamples)
  )
  for (const [index, sample] of sungSamples.entries()) {
    runner.check(
      `sung text fill is opaque after leaving active (#${index})`,
      alpha(sample.fill) === 1,
      `${sample.color} / ${sample.fill}`
    )
  }

  // Sanity: the gradient is still applied while the syllable is active.
  await cdp.evaluate(`(() => {
      const audio = document.querySelector('#audio')
      audio.pause()
      audio.currentTime = 1.2
    })()`)
  await cdp.waitFor(
    'second segment still active',
    `document.querySelectorAll('#lyric-lines .lyric-line')[0].querySelectorAll('.lyric-seg')[1].classList.contains('lyric-seg--active')`
  )
  const activeStyle = await cdp.evaluate(`(() => {
      const segment = document.querySelectorAll('#lyric-lines .lyric-line')[0].querySelectorAll('.lyric-seg')[1]
      const style = getComputedStyle(segment)
      return {
        backgroundImage: style.backgroundImage,
        backgroundClip: style.webkitBackgroundClip,
        fill: style.webkitTextFillColor,
        progress: segment.style.getPropertyValue('--progress')
      }
    })()`)
  runner.check(
    'active syllable sweeps coral over white',
    activeStyle.backgroundImage.includes('linear-gradient') &&
      activeStyle.backgroundImage.includes('255, 64, 64') &&
      activeStyle.backgroundImage.includes('255, 255, 255') &&
      activeStyle.backgroundClip === 'text' &&
      alpha(activeStyle.fill) === 0,
    JSON.stringify(activeStyle)
  )

  // Close while a syllable is sweeping, advance to the next lyric line, then reopen.
  await clickSelector(cdp, '#now-playing-close')
  await cdp.waitFor(
    'Now Playing closed for stale-state check',
    `document.querySelector('#now-playing-view').hidden === true`
  )
  await cdp.evaluate(`(() => {
      const audio = document.querySelector('#audio')
      audio.pause()
      audio.currentTime = 5
    })()`)
  await clickSelector(cdp, '#now-playing')
  await cdp.waitFor(
    'later lyric line current after reopen',
    `document.querySelectorAll('#lyric-lines .lyric-line')[1]?.classList.contains('lyric-line--current')`
  )
  const staleState = await cdp.evaluate(`(() => {
      const first = document.querySelectorAll('#lyric-lines .lyric-line')[0]
      const segments = [...first.querySelectorAll('.lyric-seg')]
      return {
        active: segments.filter((segment) => segment.classList.contains('lyric-seg--active')).length,
        progress: segments.filter((segment) => segment.style.getPropertyValue('--progress') !== '').length,
        sung: segments.filter((segment) => segment.classList.contains('lyric-seg--sung')).length,
        past: first.classList.contains('lyric-line--past'),
        color: getComputedStyle(first).color
      }
    })()`)
  runner.check(
    'reopening after a line change clears stale syllable progress',
    staleState.active === 0 &&
      staleState.progress === 0 &&
      staleState.sung === 0 &&
      staleState.past &&
      staleState.color === 'rgb(106, 107, 108)',
    JSON.stringify(staleState)
  )

  runner.check('no renderer exceptions', cdp.exceptions.length === 0, cdp.exceptions.join(' | '))
  runner.check('no console errors', cdp.consoleErrors.length === 0, cdp.consoleErrors.join(' | '))
  runner.check('app is still running', app.running)
}

async function playerButtons(runner, tempRoot) {
  const root = join(tempRoot, 'player-buttons')
  const musicDir = join(root, 'music')
  const userDataDir = join(root, 'userData')
  await copyFixtureTree('lyrics', musicDir)

  runner.step('visual: player bar buttons')
  const app = await launchApp({
    userDataDir,
    settings: { lastFolder: musicDir, volume: 0.4 }
  })
  const { cdp } = app
  active.app = app
  active.cdp = cdp

  await cdp.waitFor(
    'library card',
    `document.querySelectorAll('#album-grid .album-card').length === 1`
  )
  runner.check('tracks view clicked', await clickView(cdp, 'tracks'))
  await cdp.waitFor(
    'track rows',
    `document.querySelectorAll('#track-scroll .track-row').length > 0`
  )

  const idle = await cdp.evaluate(buttonStateScript())
  runner.check(
    'buttons contain no text',
    [idle.previous, idle.playPause, idle.next].every((button) => button && button.text === '')
  )
  runner.check(
    'previous has one icon',
    idle.previous.iconCount === 1 && idle.previous.visibleIconCount === 1
  )
  runner.check('next has one icon', idle.next.iconCount === 1 && idle.next.visibleIconCount === 1)
  runner.check(
    'play button has play+pause icons with one visible',
    idle.playPause.iconCount === 2 && idle.playPause.visibleIconCount === 1
  )
  runner.check(
    'transport buttons use the new 34/38px geometry',
    idle.previous.width === 34 &&
      idle.previous.height === 34 &&
      idle.next.width === 34 &&
      idle.next.height === 34 &&
      idle.playPause.width === 38 &&
      idle.playPause.height === 38
  )
  runner.check(
    'skip and play glyphs keep optical offsets while pause stays centered',
    idle.previous.iconOffsetX === -1 &&
      idle.previous.iconOffsetY === 0 &&
      idle.next.iconOffsetX === 1 &&
      idle.next.iconOffsetY === 0 &&
      idle.playPause.iconOffsetX === 1 &&
      idle.playPause.iconOffsetY === 0,
    JSON.stringify({
      previous: idle.previous,
      playPause: idle.playPause,
      next: idle.next
    })
  )
  runner.check(
    'disabled play button has no fill',
    idle.playPause.disabled && idle.playPause.background === 'rgba(0, 0, 0, 0)',
    idle.playPause.background
  )
  runner.check(
    'previous/next disabled with no current track',
    idle.previous.disabled && idle.next.disabled
  )
  runner.check(
    'shuffle and repeat start off with no badge',
    idle.shuffle.pressed === 'false' &&
      idle.shuffle.label === 'Shuffle: off' &&
      idle.shuffle.visibleIconCount === 1 &&
      idle.shuffle.width === 34 &&
      idle.repeat.pressed === 'false' &&
      idle.repeat.repeat === 'off' &&
      idle.repeat.label === 'Repeat: off' &&
      idle.repeat.visibleIconCount === 1 &&
      idle.repeat.width === 34 &&
      !idle.repeat.badgeVisible,
    JSON.stringify({ shuffle: idle.shuffle, repeat: idle.repeat })
  )

  // Filter to the 8 s word track so playback cannot end mid-assertion.
  await setSearch(cdp, 'Word Test')
  await cdp.waitFor(
    'one filtered track row',
    `document.querySelectorAll('#track-scroll .track-row').length === 1`
  )
  runner.check(
    'first filtered track row clicked',
    await clickSelector(cdp, '#track-scroll .track-row')
  )
  await cdp.waitFor(
    'playing state',
    `document.querySelector('#play-pause')?.dataset.playing === 'true'`
  )
  await delay(400)

  const playing = await cdp.evaluate(buttonStateScript())
  runner.check(
    'play label switches to Pause',
    playing.playPause.label === 'Pause' && playing.playPause.title === 'Pause'
  )
  runner.check('pause icon visible while playing', playing.playPause.visibleIconCount === 1)
  runner.check(
    'pause glyph stays centered in the circle',
    playing.playPause.iconOffsetX === 0 && playing.playPause.iconOffsetY === 0,
    JSON.stringify(playing.playPause)
  )
  runner.check('previous enabled while playing', !playing.previous.disabled)
  runner.check(
    'enabled play button uses the neutral mist fill',
    playing.playPause.background === 'rgb(230, 230, 230)',
    playing.playPause.background
  )

  const rect = await cdp.evaluate(`(() => {
      const box = document.querySelector('.player').getBoundingClientRect()
      return { x: box.x, y: box.y, width: box.width, height: box.height }
    })()`)
  await cdp.screenshot(join(tempRoot, 'player-bar.png'), { clip: rect })

  // Toggle shuffle on and cycle repeat to "one" to capture the active accent state.
  await clickSelector(cdp, '#shuffle')
  await cdp.waitFor(
    'shuffle pressed',
    `document.querySelector('#shuffle')?.getAttribute('aria-pressed') === 'true'`
  )
  await clickSelector(cdp, '#repeat')
  await cdp.waitFor('repeat all', `document.querySelector('#repeat')?.dataset.repeat === 'all'`)
  await clickSelector(cdp, '#repeat')
  await cdp.waitFor('repeat one', `document.querySelector('#repeat')?.dataset.repeat === 'one'`)

  await delay(200)
  const activeControls = await cdp.evaluate(buttonStateScript())
  runner.check(
    'shuffle active state uses the neutral white state',
    activeControls.shuffle.pressed === 'true' &&
      activeControls.shuffle.label === 'Shuffle: on' &&
      activeControls.shuffle.color === 'rgb(255, 255, 255)' &&
      activeControls.shuffle.background === 'rgb(18, 19, 22)',
    JSON.stringify(activeControls.shuffle)
  )
  runner.check(
    'repeat one shows badge and neutral active state',
    activeControls.repeat.pressed === 'true' &&
      activeControls.repeat.label === 'Repeat: one' &&
      activeControls.repeat.badgeVisible &&
      activeControls.repeat.color === 'rgb(255, 255, 255)' &&
      activeControls.repeat.background === 'rgb(18, 19, 22)',
    JSON.stringify(activeControls.repeat)
  )

  runner.check('no renderer exceptions', cdp.exceptions.length === 0, cdp.exceptions.join(' | '))
  runner.check('no console errors', cdp.consoleErrors.length === 0, cdp.consoleErrors.join(' | '))
  runner.check('app is still running', app.running)
}

async function run() {
  const tempRoot = await makeTempRoot('visual')

  const failures = await runSuite({
    title: 'E2E visual',
    main: async (runner) => {
      await wordFlash(runner, tempRoot)
      await playerButtons(runner, tempRoot)
    },
    app: null,
    cdp: null,
    tempRoot,
    getTargets: () => active,
    stopAll: stopAllApps
  })

  process.exitCode = failures === 0 ? 0 : 1
  if (failures === 0) {
    console.log(
      `Visual screenshot (kept with LYRIX_E2E_KEEP=1): ${join(tempRoot, 'player-bar.png')}`
    )
  }
}

run().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
