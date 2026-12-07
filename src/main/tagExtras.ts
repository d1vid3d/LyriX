import type { ICommonTagsResult } from 'music-metadata'
import type { TrackExtras } from '../shared/metadata'
import { cleanText, cleanTextList, normalizeFullDate } from './tagValues'

/** Maps normalized common tags to the curated fields cached for the album footer. */
export function buildTrackExtras(common: Partial<ICommonTagsResult>): TrackExtras {
  return {
    genre: cleanTextList(common.genre, { maxItems: 12, maxLength: 200 }),
    copyright: cleanText(common.copyright, 500),
    composer: cleanTextList(common.composer, { maxItems: 12, maxLength: 200 }),
    label: cleanTextList(common.label, { maxItems: 8, maxLength: 200 }),
    catalogNumber: cleanTextList(common.catalognumber, { maxItems: 8, maxLength: 100 }),
    releaseDate: normalizeFullDate(common.releasedate) ?? normalizeFullDate(common.date)
  }
}
