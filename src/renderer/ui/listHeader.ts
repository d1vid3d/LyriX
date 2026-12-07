import { createIcon } from './icons'
import type { IconName } from './icons'

export interface ListHeaderCell {
  label?: string
  icon?: IconName
  className?: string
}

export interface ListHeaderOptions {
  className?: string
  cells: readonly ListHeaderCell[]
  actionsWidth?: number
}

/**
 * Shared column header and separator rule for track-style lists. The rule belongs to the header,
 * so every list gets the same label-to-rule spacing. Album detail supplies the static markup with
 * the same classes; dynamic lists use this builder.
 */
export function createListHeader(options: ListHeaderOptions): HTMLElement {
  const header = document.createElement('div')
  header.className = ['list-header', options.className].filter(Boolean).join(' ')
  header.setAttribute('aria-hidden', 'true')

  const grid = document.createElement('div')
  grid.className = 'list-header__grid'

  for (const cell of options.cells) {
    const element = document.createElement('span')
    element.className = ['list-header__cell', cell.className].filter(Boolean).join(' ')
    if (cell.icon) element.append(createIcon(cell.icon, 'icon list-header__icon'))
    else element.textContent = cell.label ?? ''
    grid.append(element)
  }

  header.append(grid)

  if (options.actionsWidth !== undefined) {
    const actions = document.createElement('span')
    actions.className = 'list-header__actions'
    actions.style.width = `${options.actionsWidth}px`
    header.append(actions)
  }

  return header
}
