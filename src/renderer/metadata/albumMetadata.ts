import type { Album, Track } from '../../shared/types'
import { normalizeCopyrightText } from './copyrightText'
import { formatAlbumQuality } from './qualityLabel'

export interface AlbumMetadata {
  genre: string[]
  label: string[]
  composer: string[]
  catalogNumber: string[]
  copyrightLines: string[]
  releaseDate: string | null
  quality: string | null
}

export interface AlbumInfoRow {
  label: string
  /** One value per rendered line; copyright may have several. */
  values: string[]
}

const ALBUM_CREDIT_DISPLAY_LIMIT = 4

/** Aggregates per-track tags honestly for the album header/footer. */
export function aggregateAlbumMetadata(tracks: readonly Track[]): AlbumMetadata {
  return {
    genre: collectUnique(tracks.flatMap((track) => track.extras.genre)),
    label: collectUnique(tracks.flatMap((track) => track.extras.label)),
    composer: collectUnique(tracks.flatMap((track) => track.extras.composer)),
    catalogNumber: collectUnique(tracks.flatMap((track) => track.extras.catalogNumber)),
    copyrightLines: collectUnique(
      tracks
        .map((track) => track.extras.copyright)
        .filter((value): value is string => !!value)
        .map((value) => normalizeCopyrightText(value))
        .filter((value): value is string => !!value)
    ),
    releaseDate: tracks.find((track) => track.extras.releaseDate)?.extras.releaseDate ?? null,
    quality: formatAlbumQuality(tracks)
  }
}

/** Builds the ordered release rows; empty rows are omitted. */
export function buildAlbumInfoRows(album: Album): AlbumInfoRow[] {
  const metadata = aggregateAlbumMetadata(album.tracks)
  const rows: AlbumInfoRow[] = []

  addJoined(rows, 'Genre', metadata.genre)
  addJoined(rows, 'Label', metadata.label)
  addJoined(rows, 'Composer', metadata.composer)
  addJoined(rows, 'Catalog #', metadata.catalogNumber)

  return rows
}

/** Copyright is rendered as a standalone block above the release rows. */
export function buildAlbumCopyrightLines(album: Album): string[] {
  return aggregateAlbumMetadata(album.tracks).copyrightLines
}

/** First complete release date in album track order, matching the existing year rule. */
export function buildAlbumReleaseDate(album: Album): string | null {
  return aggregateAlbumMetadata(album.tracks).releaseDate
}

function addJoined(rows: AlbumInfoRow[], label: string, values: readonly string[]): void {
  if (values.length === 0) return
  rows.push({ label, values: [joinLimited(values)] })
}

function joinLimited(values: readonly string[]): string {
  if (values.length <= ALBUM_CREDIT_DISPLAY_LIMIT) return values.join(' · ')
  const shown = values.slice(0, ALBUM_CREDIT_DISPLAY_LIMIT).join(' · ')
  return `${shown} · +${values.length - ALBUM_CREDIT_DISPLAY_LIMIT} more`
}

function collectUnique(values: readonly string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const value of values) {
    const text = value.replace(/\s+/g, ' ').trim()
    if (!text) continue
    const key = text.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(text)
  }
  return result
}
