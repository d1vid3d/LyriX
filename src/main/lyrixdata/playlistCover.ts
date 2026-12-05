import { randomBytes } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { nativeImage } from 'electron'
import type { NativeImage } from 'electron'
import {
  COVER_QUALITY,
  COVER_SIZE,
  MAX_COVER_SOURCE_BYTES,
  coverCropRect,
  isCoverSourceName
} from './playlistCoverModel'

/**
 * Reads a user-picked JPEG/PNG and returns a 512px center-cropped JPEG. Everything here runs in
 * main; the renderer only ever sees the resulting id-keyed URL.
 */
export async function preparePlaylistCover(sourcePath: string): Promise<Buffer | null> {
  if (!isCoverSourceName(sourcePath)) return null

  try {
    const stats = await fs.stat(sourcePath)
    if (!stats.isFile() || stats.size <= 0 || stats.size > MAX_COVER_SOURCE_BYTES) return null

    const image = nativeImage.createFromPath(sourcePath)
    if (image.isEmpty()) return null

    const jpeg = encodeCover(image)
    return jpeg.length > 0 ? jpeg : null
  } catch (error) {
    console.warn('[playlists] Could not read the chosen cover image', error)
    return null
  }
}

export function newCoverVersion(): string {
  return randomBytes(4).toString('hex')
}

function encodeCover(image: NativeImage): Buffer {
  const { width, height } = image.getSize()
  const rect = coverCropRect(width, height)
  if (!rect) return Buffer.alloc(0)

  const square = rect.width === width && rect.height === height ? image : image.crop(rect)
  const resized =
    square.getSize().width > COVER_SIZE
      ? square.resize({ width: COVER_SIZE, height: COVER_SIZE, quality: 'good' })
      : square
  return resized.toJPEG(COVER_QUALITY)
}
