import type { ICommonTagsResult, IFormat } from 'music-metadata'
import type { TrackInfoDetails, TrackInfoFormat } from '../shared/metadata'
import {
  cleanBoolean,
  cleanMultilineText,
  cleanNumber,
  cleanText,
  cleanTextList
} from './tagValues'

/** Builds the readable Track/Release rows from normalized common tags. */
export function buildTrackInfoDetails(common: Partial<ICommonTagsResult>): TrackInfoDetails {
  return {
    title: cleanText(common.title, 500),
    artist: cleanText(common.artist, 500),
    artists: cleanTextList(common.artists, { maxItems: 20, maxLength: 200 }),
    album: cleanText(common.album, 500),
    albumArtist: cleanText(common.albumartist, 500),
    albumArtists: cleanTextList(common.albumartists, { maxItems: 20, maxLength: 200 }),
    trackNumber: cleanNumber(common.track?.no, { min: 0, integer: true }),
    trackTotal: cleanNumber(common.track?.of, { min: 0, integer: true }),
    discNumber: cleanNumber(common.disk?.no, { min: 0, integer: true }),
    discTotal: cleanNumber(common.disk?.of, { min: 0, integer: true }),
    year: cleanNumber(common.year, { min: 0, max: 9999, integer: true }),
    date: cleanText(common.date, 100),
    originalYear: cleanNumber(common.originalyear, { min: 0, max: 9999, integer: true }),
    originalDate: cleanText(common.originaldate, 100),
    releaseDate: cleanText(common.releasedate, 100),
    genre: cleanTextList(common.genre, { maxItems: 20, maxLength: 200 }),
    composer: cleanTextList(common.composer, { maxItems: 20, maxLength: 200 }),
    lyricist: cleanTextList(common.lyricist, { maxItems: 20, maxLength: 200 }),
    writer: cleanTextList(common.writer, { maxItems: 20, maxLength: 200 }),
    label: cleanTextList(common.label, { maxItems: 20, maxLength: 200 }),
    catalogNumber: cleanTextList(common.catalognumber, { maxItems: 20, maxLength: 100 }),
    barcode: cleanText(common.barcode, 100),
    isrc: cleanTextList(common.isrc, { maxItems: 20, maxLength: 50 }),
    copyright: cleanText(common.copyright, 500),
    comment: buildComments(common.comment),
    bpm: cleanNumber(common.bpm, { min: 1, max: 1000 }),
    language: cleanText(common.language, 100),
    mood: cleanText(common.mood, 200),
    media: cleanText(common.media, 100),
    releaseType: cleanTextList(common.releasetype, { maxItems: 10, maxLength: 100 }),
    releaseStatus: cleanText(common.releasestatus, 100),
    releaseCountry: cleanText(common.releasecountry, 100),
    compilation: cleanBoolean(common.compilation),
    grouping: cleanText(common.grouping, 200),
    subtitle: cleanTextList(common.subtitle, { maxItems: 10, maxLength: 200 }),
    discSubtitle: cleanTextList(common.discsubtitle, { maxItems: 10, maxLength: 200 }),
    encodedBy: cleanText(common.encodedby, 200),
    encoderSettings: cleanText(common.encodersettings, 500),
    website: cleanText(common.website, 500),
    license: cleanText(common.license, 500)
  }
}

/** Builds the full audio-format facts for the Track info dialog. */
export function buildTrackInfoFormat(format: Partial<IFormat>): TrackInfoFormat {
  return {
    codec: cleanText(format.codec, 100),
    container: cleanText(format.container, 100),
    codecProfile: cleanText(format.codecProfile, 100),
    lossless: cleanBoolean(format.lossless),
    bitDepth: cleanNumber(format.bitsPerSample, { min: 1, max: 64, integer: true }),
    sampleRate: cleanNumber(format.sampleRate, {
      min: 1,
      max: 1_000_000,
      integer: true
    }),
    bitrate: cleanNumber(format.bitrate, { min: 1, max: 100_000_000 }),
    channels: cleanNumber(format.numberOfChannels, { min: 1, max: 64, integer: true }),
    duration: cleanNumber(format.duration, { min: 0 }),
    numberOfSamples: cleanNumber(format.numberOfSamples, { min: 0, integer: true }),
    tool: cleanText(format.tool, 200),
    tagTypes: cleanTextList(format.tagTypes, { maxItems: 20, maxLength: 50 })
  }
}

function buildComments(value: unknown): string | null {
  if (!Array.isArray(value)) return null
  const lines: string[] = []
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue
    const text = cleanMultilineText((entry as { text?: unknown }).text, 1000)
    if (text) lines.push(text)
  }
  return lines.length > 0 ? lines.join('\n') : null
}
