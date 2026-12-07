const FULL_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

const DATE_FORMAT = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
  timeZone: 'UTC'
})

/** Formats a cached `YYYY-MM-DD` release date as `Month D, YYYY`. */
export function formatReleaseDate(value: string | null): string | null {
  if (!value) return null
  const match = FULL_DATE_PATTERN.exec(value)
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

  return DATE_FORMAT.format(date)
}
