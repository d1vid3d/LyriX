import { describe, expect, it } from 'vitest'
import { buildTrackInfoDetails, buildTrackInfoFormat } from '../src/main/trackInfoDetails'
import { emptyTrackExtras, emptyTrackQuality } from '../src/shared/metadata'
import type { TrackInfo } from '../src/shared/metadata'
import type { Track } from '../src/shared/types'
import {
  buildNativeTagSections,
  buildTrackInfoSections
} from '../src/renderer/metadata/trackInfoModel'

function track(): Track {
  return {
    id: 'a'.repeat(40),
    title: 'Song',
    artist: 'Artist',
    album: 'Album',
    albumArtist: 'Album Artist',
    trackNumber: 1,
    discNumber: 1,
    year: 2020,
    duration: 180,
    extras: emptyTrackExtras(),
    quality: emptyTrackQuality(),
    url: `media://track/${'a'.repeat(40)}`
  }
}

function info(overrides: Partial<TrackInfo> = {}): TrackInfo {
  return {
    trackId: 'a'.repeat(40),
    fileName: 'Song.flac',
    details: buildTrackInfoDetails({
      title: 'Song',
      artist: 'Artist',
      album: 'Album',
      albumartist: 'Album Artist',
      genre: ['Rock'],
      label: ['Label'],
      catalognumber: ['CAT-1'],
      isrc: ['US-ABC-26-00001'],
      copyright: '(P) 2026',
      bpm: 120,
      comment: [{ text: 'First\nSecond' }]
    }),
    format: buildTrackInfoFormat({
      codec: 'FLAC',
      container: 'FLAC',
      lossless: true,
      bitsPerSample: 16,
      sampleRate: 44100,
      bitrate: 900000,
      numberOfChannels: 2,
      duration: 180,
      tool: 'reference libFLAC',
      tagTypes: ['vorbis']
    }),
    native: [],
    ...overrides
  }
}

describe('buildTrackInfoSections', () => {
  it('orders Track, Release, and Audio and formats the audio facts', () => {
    const sections = buildTrackInfoSections(info(), track())

    expect(sections.map((section) => section.title)).toEqual(['Track', 'Release', 'Audio'])
    expect(sections[0].rows).toContainEqual({
      label: 'Comment',
      value: 'First\nSecond',
      multiline: true
    })
    expect(sections[0].rows).toContainEqual({ label: 'Duration', value: '3:00' })
    expect(sections[1].rows).toContainEqual({ label: 'Catalog #', value: 'CAT-1' })
    expect(sections[1].rows).toContainEqual({ label: 'ISRC', value: 'US-ABC-26-00001' })
    expect(sections[1].rows).toContainEqual({ label: 'Copyright', value: '℗ 2026' })
    expect(sections[2].rows).toContainEqual({ label: 'Format', value: 'FLAC' })
    expect(sections[2].rows).toContainEqual({ label: 'Bit depth', value: '16-bit' })
    expect(sections[2].rows).toContainEqual({ label: 'Sample rate', value: '44.1 kHz' })
    expect(sections[2].rows).toContainEqual({ label: 'Bitrate', value: '~900 kbps' })
    expect(sections[2].rows).toContainEqual({ label: 'Channels', value: 'Stereo' })
  })

  it('hides bit depth for lossy files and empty sections', () => {
    const sections = buildTrackInfoSections(
      info({
        details: buildTrackInfoDetails({}),
        format: buildTrackInfoFormat({
          codec: 'MPEG 1 Layer 3',
          container: 'MPEG',
          codecProfile: 'CBR',
          lossless: false,
          bitsPerSample: 16,
          sampleRate: 44100,
          bitrate: 320000,
          numberOfChannels: 2
        })
      }),
      track()
    )

    expect(sections.map((section) => section.title)).toEqual(['Track', 'Audio'])
    const audio = sections.find((section) => section.title === 'Audio')
    expect(audio?.rows).not.toContainEqual(expect.objectContaining({ label: 'Bit depth' }))
    expect(audio?.rows).toContainEqual({ label: 'Bitrate', value: '320 kbps' })
  })
})

describe('buildNativeTagSections', () => {
  it('maps known tag groups and carries the omitted count', () => {
    expect(
      buildNativeTagSections([
        {
          tagType: 'vorbis',
          tags: [{ id: 'TITLE', value: 'Song' }],
          omitted: 2
        },
        {
          tagType: 'ID3v2.4',
          tags: [{ id: 'TIT2', value: 'Song' }],
          omitted: 0
        }
      ])
    ).toEqual([
      {
        title: 'Vorbis comments',
        rows: [{ label: 'TITLE', value: 'Song', multiline: true }],
        omitted: 2
      },
      {
        title: 'ID3v2.4',
        rows: [{ label: 'TIT2', value: 'Song', multiline: true }],
        omitted: 0
      }
    ])
  })
})
