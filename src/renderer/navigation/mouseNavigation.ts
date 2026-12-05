export type MouseNavigationCommand = 'back' | 'forward'

/** Maps mouse side buttons to navigation commands. Buttons 3 and 4 are the usual back/forward. */
export function mouseButtonToCommand(button: number): MouseNavigationCommand | null {
  if (button === 3) return 'back'
  if (button === 4) return 'forward'
  return null
}
