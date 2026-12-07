import { basename } from 'node:path'
import { parseFile } from 'music-metadata'
import type { TrackInfo } from '../shared/metadata'
import { sanitizeNativeTags } from './nativeTags'
import { buildTrackInfoDetails, buildTrackInfoFormat } from './trackInfoDetails'

/** Reads the full, sanitized tag/format view for one scanned track on demand. */
export async function readTrackInfo(trackId: string, filePath: string): Promise<TrackInfo | null> {
  try {
    const metadata = await parseFile(filePath, { duration: true, skipCovers: true })
    return {
      trackId,
      fileName: basename(filePath),
      details: buildTrackInfoDetails(metadata.common),
      format: buildTrackInfoFormat(metadata.format),
      native: sanitizeNativeTags(metadata.native)
    }
  } catch (error) {
    console.warn(
      `[metadata] Could not read track info for ${trackId}:`,
      error instanceof Error ? error.message : error
    )
    return null
  }
}
