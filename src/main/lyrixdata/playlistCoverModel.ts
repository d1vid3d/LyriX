/** Source guards and crop math for playlist covers; kept free of Electron so it stays testable. */
export const MAX_COVER_SOURCE_BYTES = 25 * 1024 * 1024
export const COVER_SIZE = 512
export const COVER_QUALITY = 85
export const COVER_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png'])

export interface CoverCropRect {
  x: number
  y: number
  width: number
  height: number
}

export function isCoverSourceName(filePath: string): boolean {
  const dot = filePath.lastIndexOf('.')
  if (dot < 0) return false
  return COVER_EXTENSIONS.has(filePath.slice(dot).toLowerCase())
}

/** Center square, used before downscaling so playlist covers stay uniform. */
export function coverCropRect(width: number, height: number): CoverCropRect | null {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null
  const side = Math.floor(Math.min(width, height))
  return {
    x: Math.floor((width - side) / 2),
    y: Math.floor((height - side) / 2),
    width: side,
    height: side
  }
}
