import { describe, expect, it } from 'vitest'
import { mouseButtonToCommand } from '../src/renderer/navigation/mouseNavigation'

describe('mouseButtonToCommand', () => {
  it('maps side buttons 3 and 4 to back and forward', () => {
    expect(mouseButtonToCommand(3)).toBe('back')
    expect(mouseButtonToCommand(4)).toBe('forward')
  })

  it('ignores primary, middle, and secondary buttons', () => {
    expect(mouseButtonToCommand(0)).toBeNull()
    expect(mouseButtonToCommand(1)).toBeNull()
    expect(mouseButtonToCommand(2)).toBeNull()
    expect(mouseButtonToCommand(5)).toBeNull()
  })
})
