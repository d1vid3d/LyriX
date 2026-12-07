import { describe, expect, it } from 'vitest'
import { sanitizeNativeTags } from '../src/main/nativeTags'

describe('sanitizeNativeTags', () => {
  it('preserves groups and flattens primitive arrays without binary values', () => {
    expect(
      sanitizeNativeTags({
        vorbis: [
          { id: 'TITLE', value: ' Song ' },
          { id: 'GENRE', value: ['Rock', 'Alternative'] },
          { id: 'COMMENT', value: { text: 'A comment' } },
          { id: 'METADATA_BLOCK_PICTURE', value: 'binary' },
          { id: 'LYRICS', value: 'line one' }
        ],
        'ID3v2.4': [
          { id: 'TIT2', value: 'Song' },
          { id: 'APIC', value: 'binary' }
        ]
      })
    ).toEqual([
      {
        tagType: 'vorbis',
        tags: [
          { id: 'TITLE', value: 'Song' },
          { id: 'GENRE', value: 'Rock; Alternative' },
          { id: 'COMMENT', value: 'A comment' }
        ],
        omitted: 0
      },
      { tagType: 'ID3v2.4', tags: [{ id: 'TIT2', value: 'Song' }], omitted: 0 }
    ])
  })

  it('orders known groups before unknown groups', () => {
    const groups = sanitizeNativeTags({
      exif: [{ id: 'Make', value: 'Camera' }],
      iTunes: [{ id: '©nam', value: 'Song' }],
      vorbis: [{ id: 'TITLE', value: 'Song' }]
    })

    expect(groups.map((group) => group.tagType)).toEqual(['vorbis', 'iTunes', 'exif'])
  })

  it('caps a group and reports omitted tags', () => {
    const tags = Array.from({ length: 105 }, (_, index) => ({
      id: `TAG${index}`,
      value: `Value ${index}`
    }))
    const [group] = sanitizeNativeTags({ vorbis: tags })

    expect(group.tags).toHaveLength(100)
    expect(group.omitted).toBe(5)
  })

  it('returns no groups for malformed input', () => {
    expect(sanitizeNativeTags(null)).toEqual([])
    expect(sanitizeNativeTags({ vorbis: 'not-an-array' })).toEqual([])
  })
})
