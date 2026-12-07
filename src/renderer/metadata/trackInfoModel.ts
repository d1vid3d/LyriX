import type { TrackInfo, TrackInfoFormat } from '../../shared/metadata'
import type { Track } from '../../shared/types'
import { formatTime } from '../src/format'
import { normalizeCopyrightText } from './copyrightText'
import {
  formatBitrate,
  formatChannels,
  formatQualityName,
  formatSampleRate,
  isApproximateBitrate
} from './qualityLabel'

export interface TrackInfoRow {
  label: string
  value: string
  multiline?: boolean
}

export interface TrackInfoSection {
  title: string
  rows: TrackInfoRow[]
}

export interface NativeTagSection {
  title: string
  rows: TrackInfoRow[]
  omitted: number
}

const TAG_TYPE_LABELS: Record<string, string> = {
  vorbis: 'Vorbis comments',
  'ID3v2.4': 'ID3v2.4',
  'ID3v2.3': 'ID3v2.3',
  'ID3v2.2': 'ID3v2.2',
  ID3v1: 'ID3v1',
  APEv2: 'APEv2',
  iTunes: 'iTunes',
  asf: 'ASF',
  AIFF: 'AIFF',
  CAF: 'CAF',
  matroska: 'Matroska',
  exif: 'Exif'
}

/** Builds the readable Track/Release/Audio sections for the dialog. */
export function buildTrackInfoSections(info: TrackInfo, track: Track): TrackInfoSection[] {
  const details = info.details
  const format = info.format

  const trackRows: TrackInfoRow[] = []
  add(trackRows, 'Title', details.title)
  add(trackRows, 'Artist', details.artist)
  add(trackRows, 'Album', details.album)
  add(trackRows, 'Album artist', details.albumArtist)
  add(trackRows, 'Track', formatNumberPair(details.trackNumber, details.trackTotal))
  add(trackRows, 'Disc', formatNumberPair(details.discNumber, details.discTotal))
  add(trackRows, 'Year', details.year === null ? null : String(details.year))
  add(
    trackRows,
    'Date',
    details.date && details.date !== String(details.year) ? details.date : null
  )
  add(
    trackRows,
    'Original year',
    details.originalYear === null ? null : String(details.originalYear)
  )
  add(trackRows, 'Original date', details.originalDate)
  add(trackRows, 'Release date', details.releaseDate)
  const duration = format.duration ?? track.duration
  if (duration > 0) add(trackRows, 'Duration', formatTime(duration))
  addList(trackRows, 'Genre', details.genre)
  addList(trackRows, 'Composer', details.composer)
  addList(trackRows, 'Lyricist', details.lyricist)
  addList(trackRows, 'Writer', details.writer)
  add(trackRows, 'BPM', details.bpm === null ? null : String(details.bpm))
  add(trackRows, 'Language', details.language)
  add(trackRows, 'Comment', details.comment, true)

  const releaseRows: TrackInfoRow[] = []
  addList(releaseRows, 'Label', details.label)
  addList(releaseRows, 'Catalog #', details.catalogNumber)
  add(releaseRows, 'Barcode', details.barcode)
  addList(releaseRows, 'ISRC', details.isrc)
  add(releaseRows, 'Copyright', normalizeCopyrightText(details.copyright))
  add(releaseRows, 'Media', details.media)
  addList(releaseRows, 'Release type', details.releaseType)
  add(releaseRows, 'Release status', details.releaseStatus)
  add(releaseRows, 'Release country', details.releaseCountry)
  add(
    releaseRows,
    'Compilation',
    details.compilation === null ? null : details.compilation ? 'Yes' : 'No'
  )
  add(releaseRows, 'Grouping', details.grouping)
  addList(releaseRows, 'Subtitle', details.subtitle)
  addList(releaseRows, 'Disc subtitle', details.discSubtitle)
  add(releaseRows, 'Encoded by', details.encodedBy)
  add(releaseRows, 'Encoder settings', details.encoderSettings)
  add(releaseRows, 'Website', details.website)
  add(releaseRows, 'License', details.license)

  const audioRows = buildAudioRows(format)
  audioRows.unshift({ label: 'File', value: info.fileName })

  return [
    { title: 'Track', rows: trackRows },
    { title: 'Release', rows: releaseRows },
    { title: 'Audio', rows: audioRows }
  ].filter((section) => section.rows.length > 0)
}

export function buildNativeTagSections(groups: TrackInfo['native']): NativeTagSection[] {
  return groups.map((group) => ({
    title: TAG_TYPE_LABELS[group.tagType] ?? group.tagType,
    rows: group.tags.map((tag) => ({
      label: tag.id,
      value: tag.value,
      multiline: true
    })),
    omitted: group.omitted
  }))
}

function buildAudioRows(format: TrackInfoFormat): TrackInfoRow[] {
  const rows: TrackInfoRow[] = []
  const formatName = formatQualityName(format.codec, format.container)
  add(rows, 'Format', formatName)
  if (format.codec && format.codec !== formatName) add(rows, 'Codec', format.codec)
  add(rows, 'Container', format.container)
  add(rows, 'Lossless', format.lossless === null ? null : format.lossless ? 'Yes' : 'No')
  if (format.lossless === true) {
    add(rows, 'Bit depth', format.bitDepth === null ? null : `${format.bitDepth}-bit`)
  }
  if (format.sampleRate !== null) add(rows, 'Sample rate', formatSampleRate(format.sampleRate))
  if (format.bitrate !== null) {
    add(rows, 'Bitrate', formatBitrate(format.bitrate, isApproximateBitrate(format, formatName)))
  }
  if (format.channels !== null) add(rows, 'Channels', formatChannels(format.channels))
  add(rows, 'Encoder', format.tool)
  addList(rows, 'Tag types', format.tagTypes)
  if (format.numberOfSamples !== null && format.numberOfSamples > 0) {
    add(rows, 'Samples', String(format.numberOfSamples))
  }
  return rows
}

function add(
  rows: TrackInfoRow[],
  label: string,
  value: string | null | undefined,
  multiline = false
): void {
  const text = value?.trim()
  if (!text) return
  rows.push(multiline ? { label, value: text, multiline: true } : { label, value: text })
}

function addList(rows: TrackInfoRow[], label: string, values: readonly string[]): void {
  if (values.length === 0) return
  add(rows, label, values.join(' · '))
}

function formatNumberPair(no: number | null, of: number | null): string | null {
  if (no !== null && of !== null) return `${no} / ${of}`
  if (no !== null) return String(no)
  return null
}
