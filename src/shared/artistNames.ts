/**
 * Artist credit parsing. The rule is data so a future settings page can map user choices onto a
 * policy without touching call sites; main derives the snapshot names from the active policy.
 */
export interface ArtistSplitPolicy {
  enabled: boolean
  separators: readonly string[]
  /** Protected when the next segment starts with one of these (lower-case). */
  keepPrefixes: readonly string[]
  /** Protected when the next segment's first token is one of these (lower-case). */
  keepSuffixes: readonly string[]
}

export const DEFAULT_ARTIST_SPLIT_POLICY: ArtistSplitPolicy = Object.freeze({
  enabled: true,
  separators: Object.freeze([',', ';']),
  keepPrefixes: Object.freeze(['the ']),
  keepSuffixes: Object.freeze(['jr', 'jr.', 'sr', 'sr.', 'ii', 'iii', 'iv'])
})

export function withArtistSplitPolicy(overrides: Partial<ArtistSplitPolicy>): ArtistSplitPolicy {
  return { ...DEFAULT_ARTIST_SPLIT_POLICY, ...overrides }
}

function normalizeSpaces(value: string): string {
  return value.trim().replace(/\s+/g, ' ')
}

function isSeparator(character: string, policy: ArtistSplitPolicy): boolean {
  return policy.separators.includes(character)
}

function nextSegment(text: string, policy: ArtistSplitPolicy): string {
  let end = 0
  while (end < text.length && !isSeparator(text[end], policy)) end += 1
  return normalizeSpaces(text.slice(0, end)).toLowerCase()
}

function keepNextSegmentTogether(segment: string, policy: ArtistSplitPolicy): boolean {
  if (segment === '') return false
  if (policy.keepPrefixes.some((prefix) => segment.startsWith(prefix))) return true

  const token = segment
    .split(' ')[0]
    .replace(/^[("'[]+/, '')
    .replace(/[)"'.,]+$/, '')
  return policy.keepSuffixes.includes(token)
}

function dedupe(names: readonly string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const name of names) {
    const key = name.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(name)
  }
  return result
}

/**
 * Splits a credit on the policy separators, preserving guarded comma names such as
 * "Tyler, The Creator". Inherently ambiguous names such as "Earth, Wind & Fire" still split.
 */
export function parseArtistNames(
  value: string | null | undefined,
  policy: ArtistSplitPolicy = DEFAULT_ARTIST_SPLIT_POLICY
): string[] {
  const text = normalizeSpaces(value ?? '')
  if (text === '') return []
  if (!policy.enabled) return [text]

  const parts: string[] = []
  let current = ''

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index]
    if (!isSeparator(character, policy)) {
      current += character
      continue
    }

    let next = index + 1
    while (next < text.length && /\s/.test(text[next])) next += 1
    if (keepNextSegmentTogether(nextSegment(text.slice(next), policy), policy)) {
      current += character
      continue
    }

    const name = normalizeSpaces(current)
    if (name !== '') parts.push(name)
    current = ''
  }

  const tail = normalizeSpaces(current)
  if (tail !== '') parts.push(tail)

  return dedupe(parts.length > 0 ? parts : [text])
}

export function primaryArtistName(
  value: string | null | undefined,
  policy: ArtistSplitPolicy = DEFAULT_ARTIST_SPLIT_POLICY
): string {
  return parseArtistNames(value, policy)[0] ?? ''
}
