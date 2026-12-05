import { describe, expect, it } from 'vitest'
import {
  COVER_SIZE,
  coverCropRect,
  isCoverSourceName
} from '../src/main/lyrixdata/playlistCoverModel'

describe('playlist cover source guards', () => {
  it('accepts only JPEG and PNG source names', () => {
    expect(isCoverSourceName('cover.jpg')).toBe(true)
    expect(isCoverSourceName('Cover.JPEG')).toBe(true)
    expect(isCoverSourceName('C:\\Music\\art.png')).toBe(true)
    expect(isCoverSourceName('cover.webp')).toBe(false)
    expect(isCoverSourceName('cover.gif')).toBe(false)
    expect(isCoverSourceName('cover')).toBe(false)
  })

  it('center-crops landscape, portrait, and square images', () => {
    expect(coverCropRect(1000, 600)).toEqual({ x: 200, y: 0, width: 600, height: 600 })
    expect(coverCropRect(600, 1000)).toEqual({ x: 0, y: 200, width: 600, height: 600 })
    expect(coverCropRect(800, 800)).toEqual({ x: 0, y: 0, width: 800, height: 800 })
  })

  it('rejects unusable dimensions and exposes the 512px target', () => {
    expect(coverCropRect(0, 100)).toBeNull()
    expect(coverCropRect(Number.NaN, 100)).toBeNull()
    expect(COVER_SIZE).toBe(512)
  })
})
