/** Shared sanitizers for values coming from `music-metadata`. */

export function cleanText(value: unknown, maxLength = 500): string | null {
  if (typeof value !== 'string') return null
  const normalized = value.replace(/\s+/g, ' ').trim()
  if (!normalized) return null
  return normalized.slice(0, maxLength)
}

export function cleanMultilineText(value: unknown, maxLength = 2000): string | null {
  if (typeof value !== 'string') return null
  const normalized = value.replace(/\r\n?/g, '\n').trim()
  if (!normalized) return null
  return normalized.slice(0, maxLength)
}

export function cleanTextList(
  value: unknown,
  options: { maxItems?: number; maxLength?: number } = {}
): string[] {
  const maxItems = options.maxItems ?? 12
  const maxLength = options.maxLength ?? 200
  const values = Array.isArray(value) ? value : [value]
  const seen = new Set<string>()
  const result: string[] = []

  for (const entry of values) {
    const text = cleanText(entry, maxLength)
    if (!text) continue
    const key = text.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(text)
    if (result.length >= maxItems) break
  }

  return result
}

export function cleanNumber(
  value: unknown,
  options: { min?: number; max?: number; integer?: boolean } = {}
): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  const min = options.min ?? Number.NEGATIVE_INFINITY
  const max = options.max ?? Number.POSITIVE_INFINITY
  if (value < min || value > max) return null
  return options.integer ? Math.trunc(value) : value
}

export function cleanBoolean(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null
}

const FULL_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/

/** Accepts only a complete calendar date and returns it as `YYYY-MM-DD`. */
export function normalizeFullDate(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const match = FULL_DATE_PATTERN.exec(value.trim())
  if (!match) return null

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(Date.UTC(year, month - 1, day))
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null
  }

  return `${match[1]}-${match[2]}-${match[3]}`
}
