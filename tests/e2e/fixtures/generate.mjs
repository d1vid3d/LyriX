#!/usr/bin/env node
// Regenerates the committed E2E fixtures. ffmpeg is only needed for this maintenance script;
// `npm run test:e2e` uses the committed files directly.
import { spawnSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { e2eRoot, fixturesRoot } from '../lib/app.mjs'

const LYRICS_DIR = join(fixturesRoot, 'lyrics')
const LIBRARY_DIR = join(fixturesRoot, 'library')
const FORMATS_DIR = join(fixturesRoot, 'formats')
const WORK_DIR = join(e2eRoot, '.fixture-work')

const LINE_LYRICS = [
  '[00:00.50]First line of the song',
  '[00:02.00]Second line follows',
  '[00:04.00]Third line ends here'
].join('\n')

const WORD_LYRICS = [
  '[00:00.50]<00:00.50>To <00:01.00>the <00:01.50>up<00:02.00>tight <00:02.50>tempo',
  '[00:04.00]<00:04.00>Second <00:04.50>word <00:05.00>line'
].join('\n')

const PLAIN_LYRICS = ['Just a plain line', 'Another plain line', 'No timing here'].join('\n')

const FORMAT_LYRICS = [
  '[00:00.20]First format line',
  '[00:01.20]Second format line',
  '[00:02.40]Third format line'
].join('\n')

function requireFfmpeg() {
  const probe = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore', windowsHide: true })
  if (probe.error || probe.status !== 0) {
    throw new Error('ffmpeg was not found on PATH; install it or keep the committed fixtures')
  }
}

function ffmpeg(args) {
  const result = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', ...args, '-y'], {
    stdio: 'inherit',
    windowsHide: true
  })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(`ffmpeg exited with ${result.status}: ${args.join(' ')}`)
}

function flacArgs(output, { seconds, tags = {}, lyrics = null }) {
  const args = ['-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo']
  if (seconds !== undefined) args.push('-t', String(seconds))
  args.push('-c:a', 'flac')
  for (const [key, value] of Object.entries(tags)) args.push('-metadata', `${key}=${value}`)
  if (lyrics !== null) args.push('-metadata', `lyrics=${lyrics}`)
  args.push(output)
  return args
}

function libraryFlac(output, frequency, seconds, tags) {
  const args = ['-f', 'lavfi', '-i', `sine=frequency=${frequency}:duration=${seconds}`, '-c:a', 'flac']
  for (const [key, value] of Object.entries(tags)) args.push('-metadata', `${key}=${value}`)
  args.push(output)
  return args
}

function metadataArgs(tags) {
  const args = []
  for (const [key, value] of Object.entries(tags)) args.push('-metadata', `${key}=${value}`)
  return args
}

function formatTone(frequency, seconds = 3) {
  return `sine=frequency=${frequency}:duration=${seconds}:sample_rate=44100`
}

function formatTags(title, track) {
  return {
    artist: 'Format Artist',
    album: 'Format Album',
    album_artist: 'Format Artist',
    genre: 'Format Genre',
    date: '2024-11-13',
    label: 'Format Records',
    copyright: '(C) 2026 Format',
    composer: 'Format Composer',
    catalognumber: 'FMT-001',
    title,
    track
  }
}

function syncSafeSize(value) {
  return Buffer.from([
    (value >> 21) & 0x7f,
    (value >> 14) & 0x7f,
    (value >> 7) & 0x7f,
    value & 0x7f
  ])
}

function id3Frame(id, body) {
  const header = Buffer.alloc(10)
  header.write(id, 0, 4, 'ascii')
  header.writeUInt32BE(body.length, 4)
  return Buffer.concat([header, body])
}

function id3TextFrame(id, value) {
  return id3Frame(id, Buffer.concat([Buffer.from([0]), Buffer.from(value, 'latin1')]))
}

function id3TxxxFrame(description, value) {
  return id3Frame(
    'TXXX',
    Buffer.concat([
      Buffer.from([0]),
      Buffer.from(description, 'latin1'),
      Buffer.from([0]),
      Buffer.from(value, 'latin1')
    ])
  )
}

function id3UsltFrame(text) {
  return id3Frame(
    'USLT',
    Buffer.concat([
      Buffer.from([0]),
      Buffer.from('eng', 'ascii'),
      Buffer.from([0]),
      Buffer.from(text, 'latin1')
    ])
  )
}

function id3ApicFrame(image) {
  return id3Frame(
    'APIC',
    Buffer.concat([
      Buffer.from([0]),
      Buffer.from('image/jpeg', 'latin1'),
      Buffer.from([0]),
      Buffer.from([3]),
      Buffer.from([0]),
      image
    ])
  )
}

function stripId3v2(buffer) {
  if (buffer.length < 10 || buffer.toString('ascii', 0, 3) !== 'ID3') return buffer
  const size =
    ((buffer[6] & 0x7f) << 21) |
    ((buffer[7] & 0x7f) << 14) |
    ((buffer[8] & 0x7f) << 7) |
    (buffer[9] & 0x7f)
  return buffer.subarray(10 + size)
}

async function tagMp3WithId3(filePath, { tags, lyrics, coverPath }) {
  const frames = [
    id3TextFrame('TIT2', tags.title),
    id3TextFrame('TPE1', tags.artist),
    id3TextFrame('TALB', tags.album),
    id3TextFrame('TPE2', tags.album_artist),
    id3TextFrame('TRCK', tags.track),
    id3TextFrame('TYER', tags.date.slice(0, 4)),
    id3TextFrame('TCON', tags.genre),
    id3TextFrame('TCOP', tags.copyright),
    id3TextFrame('TCOM', tags.composer),
    id3TxxxFrame('label', tags.label),
    id3TxxxFrame('catalognumber', tags.catalognumber),
    id3UsltFrame(lyrics),
    id3ApicFrame(await fs.readFile(coverPath))
  ]
  const body = Buffer.concat([...frames, Buffer.alloc(512)])
  const header = Buffer.concat([
    Buffer.from([0x49, 0x44, 0x33, 0x03, 0x00, 0x00]),
    syncSafeSize(body.length)
  ])
  const audio = stripId3v2(await fs.readFile(filePath))
  await fs.writeFile(filePath, Buffer.concat([header, body, audio]))
}

async function makeLyricsFixtures() {
  await fs.rm(LYRICS_DIR, { recursive: true, force: true })
  await fs.mkdir(LYRICS_DIR, { recursive: true })

  const coverPng = join(WORK_DIR, 'lyrics-cover.png')
  ffmpeg(['-f', 'lavfi', '-i', 'color=c=#224466:s=600x600', '-frames:v', '1', coverPng])
  ffmpeg(['-i', coverPng, '-q:v', '3', join(LYRICS_DIR, 'cover.jpg')])

  const common = {
    artist: 'Lyric Artist',
    album: 'Lyric Album',
    album_artist: 'Lyric Artist',
    genre: 'Test Genre',
    label: 'Lyrix Test Records',
    copyright: '(C) 2025 Lyrix Test',
    catalognumber: 'LYX-001',
    composer: 'Test Composer',
    date: '2024-11-13'
  }

  ffmpeg(flacArgs(join(LYRICS_DIR, '01 - Lyric Test.flac'), {
    seconds: 8,
    tags: {
      ...common,
      title: 'Lyric Test',
      track: '1',
      copyright: '(P) 2026 Lyrix Test',
      isrc: 'US-LYX-26-00001',
      bpm: '120',
      comment: 'Metadata fixture'
    },
    lyrics: LINE_LYRICS
  }))

  ffmpeg(flacArgs(join(LYRICS_DIR, '02 - Word Test.flac'), {
    seconds: 8,
    tags: { ...common, title: 'Word Test', track: '2' },
    lyrics: WORD_LYRICS
  }))

  ffmpeg(flacArgs(join(LYRICS_DIR, '03 - Plain Test.flac'), {
    seconds: 8,
    tags: { ...common, title: 'Plain Test', track: '3' },
    lyrics: PLAIN_LYRICS
  }))

  ffmpeg(flacArgs(join(LYRICS_DIR, '04 - No Lyrics.flac'), {
    seconds: 8,
    tags: { ...common, title: 'No Lyrics', track: '4' }
  }))

  for (let index = 0; index < 16; index += 1) {
    const number = index + 5
    const label = String(index + 1).padStart(2, '0')
    ffmpeg(flacArgs(join(LYRICS_DIR, `${String(number).padStart(2, '0')} - Filler ${label}.flac`), {
      seconds: 1,
      tags: { ...common, title: `Filler ${label}`, track: String(number) }
    }))
  }
}

async function makeLibraryFixtures() {
  await fs.rm(LIBRARY_DIR, { recursive: true, force: true })
  for (const folder of ['Album A', 'Other', 'NoTags', 'Broken', 'FolderCover', 'NoCover']) {
    await fs.mkdir(join(LIBRARY_DIR, folder), { recursive: true })
  }

  const coverPng = join(WORK_DIR, 'cover.png')
  ffmpeg(['-f', 'lavfi', '-i', 'color=c=#3355aa:s=600x600', '-frames:v', '1', coverPng])

  const first = join(LIBRARY_DIR, 'Album A', '01 - First.flac')
  ffmpeg(libraryFlac(first, 440, 2, {
    title: 'First Song',
    artist: 'Artist One',
    album: 'Shared Album',
    album_artist: 'Album Artist A',
    track: '1',
    disc: '1',
    date: '2020'
  }))

  // Attach the embedded cover through a temp file: ffmpeg cannot overwrite its own input.
  const firstTagged = join(WORK_DIR, 'first-tagged.flac')
  ffmpeg([
    '-i', first,
    '-i', coverPng,
    '-map', '0:a',
    '-map', '1:v',
    '-c:a', 'copy',
    '-c:v', 'copy',
    '-disposition:v', 'attached_pic',
    '-metadata', 'title=First Song',
    '-metadata', 'artist=Artist One',
    '-metadata', 'album=Shared Album',
    '-metadata', 'album_artist=Album Artist A',
    '-metadata', 'track=1',
    '-metadata', 'disc=1',
    '-metadata', 'date=2020',
    firstTagged
  ])
  await fs.copyFile(firstTagged, first)

  ffmpeg(libraryFlac(join(LIBRARY_DIR, 'Album A', '02 - Second.flac'), 550, 5, {
    title: 'Second Song',
    artist: 'Artist One',
    album: 'Shared Album',
    album_artist: 'Album Artist A',
    track: '2',
    disc: '1',
    date: '2020'
  }))

  ffmpeg(libraryFlac(join(LIBRARY_DIR, 'Other', '03 - Third.flac'), 660, 1, {
    title: 'Third Song',
    artist: 'Artist Two',
    album: 'Shared Album',
    album_artist: 'Album Artist B',
    track: '1',
    date: '2021'
  }))

  ffmpeg(libraryFlac(join(LIBRARY_DIR, 'NoTags', 'Untagged.flac'), 770, 1, {}))

  await fs.writeFile(join(LIBRARY_DIR, 'Broken', 'broken.flac'), 'not a flac file', 'utf8')

  ffmpeg(libraryFlac(join(LIBRARY_DIR, 'FolderCover', 'Cover Song.flac'), 880, 1, {
    title: 'Folder Cover Song',
    artist: 'Folder Artist',
    album: 'Folder Cover Album',
    album_artist: 'Folder Artist',
    track: '1',
    date: '2019'
  }))
  ffmpeg(['-i', coverPng, '-q:v', '3', join(LIBRARY_DIR, 'FolderCover', 'cover.jpg')])

  ffmpeg(libraryFlac(join(LIBRARY_DIR, 'NoCover', 'No Art.flac'), 990, 1, {
    title: 'No Art Song',
    artist: 'No Art Artist',
    album: 'No Art Album',
    album_artist: 'No Art Artist',
    track: '1'
  }))
}

async function makeFormatFixtures() {
  await fs.rm(FORMATS_DIR, { recursive: true, force: true })
  await fs.mkdir(FORMATS_DIR, { recursive: true })

  const coverPng = join(WORK_DIR, 'formats-cover.png')
  const coverJpg = join(WORK_DIR, 'formats-cover.jpg')
  ffmpeg(['-f', 'lavfi', '-i', 'color=c=#2e6b5a:s=600x600', '-frames:v', '1', coverPng])
  ffmpeg(['-i', coverPng, '-q:v', '3', coverJpg])

  const tracks = [
    {
      file: '01 - FLAC.flac',
      title: 'FLAC Track',
      track: '1',
      frequency: 440,
      codec: ['-c:a', 'flac'],
      lyrics: true
    },
    {
      file: '02 - MP3.mp3',
      title: 'MP3 Track',
      track: '2',
      frequency: 550,
      codec: ['-c:a', 'libmp3lame', '-b:a', '192k'],
      lyrics: true,
      mp3: true
    },
    {
      file: '03 - Ogg Vorbis.ogg',
      title: 'Vorbis Track',
      track: '3',
      frequency: 660,
      codec: ['-c:a', 'libvorbis', '-q:a', '5'],
      lyrics: true
    },
    {
      file: '04 - Opus.opus',
      title: 'Opus Track',
      track: '4',
      frequency: 770,
      codec: ['-c:a', 'libopus', '-b:a', '96k'],
      lyrics: true
    },
    {
      file: '05 - AAC.m4a',
      title: 'AAC Track',
      track: '5',
      frequency: 880,
      codec: ['-c:a', 'aac', '-b:a', '128k'],
      lyrics: true,
      cover: true
    },
    {
      file: '06 - WAV.wav',
      title: 'WAV Track',
      track: '6',
      frequency: 990,
      codec: ['-c:a', 'pcm_s16le'],
      lyrics: false
    },
    {
      file: '07 - WAV 24-bit.wav',
      title: 'WAV 24-bit Track',
      track: '7',
      frequency: 1040,
      codec: ['-c:a', 'pcm_s24le'],
      lyrics: false
    },
    {
      file: '08 - WAV 32-bit float.wav',
      title: 'WAV Float Track',
      track: '8',
      frequency: 1060,
      codec: ['-c:a', 'pcm_f32le'],
      lyrics: false
    },
    {
      file: '09 - ALAC.m4a',
      title: 'ALAC Track',
      track: '9',
      frequency: 1100,
      codec: ['-c:a', 'alac'],
      lyrics: false
    },
    {
      file: '10 - Speex.ogg',
      title: 'Speex Track',
      track: '10',
      frequency: 1200,
      codec: ['-c:a', 'libspeex', '-ar', '16000', '-ac', '1'],
      lyrics: false
    },
    {
      file: '11 - ADPCM.wav',
      title: 'ADPCM Track',
      track: '11',
      frequency: 1300,
      codec: ['-c:a', 'adpcm_ima_wav'],
      lyrics: false
    },
    {
      file: '12 - AIFF.aiff',
      title: 'AIFF Track',
      track: '12',
      frequency: 1400,
      codec: ['-c:a', 'pcm_s16be'],
      lyrics: false
    }
  ]

  for (const track of tracks) {
    const output = join(FORMATS_DIR, track.file)
    const tags = formatTags(track.title, track.track)
    const lyrics = track.lyrics ? ['-metadata', `lyrics=${FORMAT_LYRICS}`] : []

    if (track.mp3) {
      const base = join(WORK_DIR, 'format-mp3-base.mp3')
      ffmpeg([
        '-f',
        'lavfi',
        '-i',
        formatTone(track.frequency),
        '-ac',
        '2',
        ...track.codec,
        '-map_metadata',
        '-1',
        '-write_id3v1',
        '0',
        base
      ])
      await tagMp3WithId3(base, { tags, lyrics: FORMAT_LYRICS, coverPath: coverJpg })
      await fs.copyFile(base, output)
      continue
    }

    if (track.cover) {
      ffmpeg([
        '-f',
        'lavfi',
        '-i',
        formatTone(track.frequency),
        '-i',
        coverJpg,
        '-map',
        '0:a',
        '-map',
        '1:v',
        '-ac',
        '2',
        ...track.codec,
        '-c:v',
        'copy',
        '-disposition:v',
        'attached_pic',
        ...metadataArgs(tags),
        ...lyrics,
        output
      ])
      continue
    }

    ffmpeg([
      '-f',
      'lavfi',
      '-i',
      formatTone(track.frequency),
      '-ac',
      '2',
      ...track.codec,
      ...metadataArgs(tags),
      ...lyrics,
      output
    ])
  }
}

async function main() {
  requireFfmpeg()
  await fs.rm(WORK_DIR, { recursive: true, force: true })
  await fs.mkdir(WORK_DIR, { recursive: true })
  try {
    await makeLyricsFixtures()
    await makeLibraryFixtures()
    await makeFormatFixtures()
  } finally {
    await fs.rm(WORK_DIR, { recursive: true, force: true })
  }
  console.log(`E2E fixtures written to ${fixturesRoot}`)
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
