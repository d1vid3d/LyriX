/** Curated per-track tag data cached for the album footer. */
export interface TrackExtras {
  genre: string[]
  copyright: string | null
  composer: string[]
  label: string[]
  catalogNumber: string[]
  /** Full release date normalized to `YYYY-MM-DD`, or null when no complete date exists. */
  releaseDate: string | null
}

/** Audio format facts cached for quality labels and the album header. */
export interface TrackQuality {
  codec: string | null
  container: string | null
  lossless: boolean | null
  bitDepth: number | null
  sampleRate: number | null
  bitrate: number | null
  channels: number | null
  codecProfile: string | null
}

/** Full, sanitized per-track metadata returned on demand. */
export interface TrackInfo {
  trackId: string
  fileName: string
  details: TrackInfoDetails
  format: TrackInfoFormat
  native: NativeTagGroup[]
}

export interface TrackInfoDetails {
  title: string | null
  artist: string | null
  artists: string[]
  album: string | null
  albumArtist: string | null
  albumArtists: string[]
  trackNumber: number | null
  trackTotal: number | null
  discNumber: number | null
  discTotal: number | null
  year: number | null
  date: string | null
  originalYear: number | null
  originalDate: string | null
  releaseDate: string | null
  genre: string[]
  composer: string[]
  lyricist: string[]
  writer: string[]
  label: string[]
  catalogNumber: string[]
  barcode: string | null
  isrc: string[]
  copyright: string | null
  comment: string | null
  bpm: number | null
  language: string | null
  mood: string | null
  media: string | null
  releaseType: string[]
  releaseStatus: string | null
  releaseCountry: string | null
  compilation: boolean | null
  grouping: string | null
  subtitle: string[]
  discSubtitle: string[]
  encodedBy: string | null
  encoderSettings: string | null
  website: string | null
  license: string | null
}

export interface TrackInfoFormat {
  codec: string | null
  container: string | null
  codecProfile: string | null
  lossless: boolean | null
  bitDepth: number | null
  sampleRate: number | null
  bitrate: number | null
  channels: number | null
  duration: number | null
  numberOfSamples: number | null
  tool: string | null
  tagTypes: string[]
}

export interface NativeTag {
  id: string
  value: string
}

export interface NativeTagGroup {
  tagType: string
  tags: NativeTag[]
  /** Tags present in this group beyond the per-group display cap. */
  omitted: number
}

export function emptyTrackExtras(): TrackExtras {
  return {
    genre: [],
    copyright: null,
    composer: [],
    label: [],
    catalogNumber: [],
    releaseDate: null
  }
}

export function emptyTrackQuality(): TrackQuality {
  return {
    codec: null,
    container: null,
    lossless: null,
    bitDepth: null,
    sampleRate: null,
    bitrate: null,
    channels: null,
    codecProfile: null
  }
}
