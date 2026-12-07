import { describe, expect, it } from 'vitest'
import { buildTrackInfoDetails, buildTrackInfoFormat } from '../src/main/trackInfoDetails'

describe('buildTrackInfoDetails', () => {
  it('maps common tags into the readable detail shape', () => {
    const details = buildTrackInfoDetails({
      title: ' Song ',
      artist: 'Artist',
      artists: ['Artist', 'Guest'],
      album: 'Album',
      albumartist: 'Album Artist',
      albumartists: ['Album Artist'],
      track: { no: 2, of: 10 },
      disk: { no: 1, of: 2 },
      year: 2020,
      date: '2020-05-01',
      originalyear: 1999,
      originaldate: '1999-01-01',
      releasedate: '2020-05-01',
      genre: ['Rock'],
      composer: ['Composer'],
      lyricist: ['Lyricist'],
      writer: ['Writer'],
      label: ['Label'],
      catalognumber: ['CAT-1'],
      barcode: '12345',
      isrc: ['US-ABC-26-00001'],
      copyright: 'Copyright 2026',
      comment: [{ text: 'First comment' }, { text: 'Second comment' }],
      bpm: 120,
      language: 'en',
      mood: 'Calm',
      media: 'CD',
      releasetype: ['album'],
      releasestatus: 'official',
      releasecountry: 'US',
      compilation: false,
      grouping: 'Group',
      subtitle: ['Subtitle'],
      discsubtitle: ['Disc subtitle'],
      encodedby: 'Encoder',
      encodersettings: '-V0',
      website: 'https://example.test',
      license: 'CC'
    })

    expect(details).toMatchObject({
      title: 'Song',
      artist: 'Artist',
      artists: ['Artist', 'Guest'],
      album: 'Album',
      albumArtist: 'Album Artist',
      trackNumber: 2,
      trackTotal: 10,
      discNumber: 1,
      discTotal: 2,
      year: 2020,
      date: '2020-05-01',
      originalYear: 1999,
      genre: ['Rock'],
      composer: ['Composer'],
      label: ['Label'],
      catalogNumber: ['CAT-1'],
      isrc: ['US-ABC-26-00001'],
      copyright: 'Copyright 2026',
      comment: 'First comment\nSecond comment',
      bpm: 120,
      language: 'en',
      compilation: false
    })
  })

  it('returns empty values and joins comment text only', () => {
    expect(buildTrackInfoDetails({ comment: [{}, { text: '  ' }] })).toMatchObject({
      title: null,
      artists: [],
      comment: null,
      bpm: null,
      compilation: null
    })
  })
})

describe('buildTrackInfoFormat', () => {
  it('maps audio format facts and drops invalid values', () => {
    expect(
      buildTrackInfoFormat({
        codec: 'FLAC',
        container: 'FLAC',
        codecProfile: 'CBR',
        lossless: true,
        bitsPerSample: 24,
        sampleRate: 96000,
        bitrate: 2300000,
        numberOfChannels: 2,
        duration: 180,
        numberOfSamples: 17_280_000,
        tool: 'reference libFLAC',
        tagTypes: ['vorbis']
      })
    ).toEqual({
      codec: 'FLAC',
      container: 'FLAC',
      codecProfile: 'CBR',
      lossless: true,
      bitDepth: 24,
      sampleRate: 96000,
      bitrate: 2300000,
      channels: 2,
      duration: 180,
      numberOfSamples: 17_280_000,
      tool: 'reference libFLAC',
      tagTypes: ['vorbis']
    })
  })

  it('returns empty values for an empty format', () => {
    expect(buildTrackInfoFormat({})).toMatchObject({
      codec: null,
      container: null,
      lossless: null,
      bitDepth: null,
      sampleRate: null,
      duration: null,
      tagTypes: []
    })
  })
})
