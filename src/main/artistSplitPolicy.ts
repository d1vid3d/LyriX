import { DEFAULT_ARTIST_SPLIT_POLICY } from '../shared/artistNames'
import type { ArtistSplitPolicy } from '../shared/artistNames'

let activePolicy: ArtistSplitPolicy = DEFAULT_ARTIST_SPLIT_POLICY

/** Active split rule used when the library snapshot derives artist names. */
export function getArtistSplitPolicy(): ArtistSplitPolicy {
  return activePolicy
}

/**
 * Seam for the future settings page. Set a policy and rebuild the snapshot afterwards so the
 * derived names change without re-reading tags.
 */
export function setArtistSplitPolicy(policy: ArtistSplitPolicy): void {
  activePolicy = policy
}
