import type { NativeTag, NativeTagGroup } from '../shared/metadata'
import { cleanMultilineText, cleanText } from './tagValues'

const TAG_TYPE_ORDER = [
  'vorbis',
  'ID3v2.4',
  'ID3v2.3',
  'ID3v2.2',
  'ID3v1',
  'APEv2',
  'iTunes',
  'asf',
  'AIFF',
  'CAF',
  'matroska',
  'exif'
]

const MAX_TAGS_PER_GROUP = 100
const MAX_TAG_VALUE_LENGTH = 500
const MAX_TAG_GROUPS = 20

const OMITTED_TAG_IDS = new Set([
  'metadata_block_picture',
  'coverart',
  'coverartmime',
  'apic',
  'pic',
  'covr',
  'picture',
  'lyrics',
  'unsyncedlyrics',
  'sylt',
  'uslt',
  '©lyr'
])

/** Flattens every native tag group into display-safe strings. */
export function sanitizeNativeTags(native: unknown): NativeTagGroup[] {
  if (!native || typeof native !== 'object') return []

  const groups: NativeTagGroup[] = []
  for (const [tagType, rawTags] of Object.entries(native as Record<string, unknown>)) {
    if (!Array.isArray(rawTags)) continue
    const tags: NativeTag[] = []
    let omitted = 0

    for (const rawTag of rawTags) {
      if (!rawTag || typeof rawTag !== 'object') continue
      const record = rawTag as Record<string, unknown>
      const id = cleanText(record.id, 100)
      if (!id || OMITTED_TAG_IDS.has(id.toLowerCase())) continue

      const value = sanitizeNativeValue(record.value)
      if (!value) continue
      if (tags.length >= MAX_TAGS_PER_GROUP) {
        omitted += 1
        continue
      }
      tags.push({ id, value })
    }

    if (tags.length > 0) groups.push({ tagType, tags, omitted })
  }

  return groups.sort((a, b) => compareTagTypes(a.tagType, b.tagType)).slice(0, MAX_TAG_GROUPS)
}

function sanitizeNativeValue(value: unknown): string | null {
  if (typeof value === 'string') {
    return cleanMultilineText(value, MAX_TAG_VALUE_LENGTH)
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value)
  }
  if (Array.isArray(value)) {
    const parts = value
      .map((entry) => sanitizeNativeValue(entry))
      .filter((entry): entry is string => entry !== null)
    if (parts.length === 0) return null
    return cleanMultilineText(parts.join('; '), MAX_TAG_VALUE_LENGTH)
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    const text = cleanMultilineText(record.text, MAX_TAG_VALUE_LENGTH)
    if (text) return text
    const nested = record.value
    if (typeof nested === 'string' || typeof nested === 'number' || typeof nested === 'boolean') {
      return sanitizeNativeValue(nested)
    }
  }
  return null
}

function compareTagTypes(a: string, b: string): number {
  const aIndex = TAG_TYPE_ORDER.indexOf(a)
  const bIndex = TAG_TYPE_ORDER.indexOf(b)
  if (aIndex !== -1 || bIndex !== -1) {
    if (aIndex === -1) return 1
    if (bIndex === -1) return -1
    return aIndex - bIndex
  }
  return a.localeCompare(b)
}
