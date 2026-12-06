/** Column labels shared by the Tracks, Favorites, and Recently played lists. */
export function createTrackListHeader(showFavoriteAction: boolean, hasMeta: boolean): HTMLElement {
  const header = document.createElement('div')
  header.className = hasMeta ? 'track-list-header track-list-header--meta' : 'track-list-header'
  header.setAttribute('aria-hidden', 'true')

  const grid = document.createElement('div')
  grid.className = 'track-list-header__grid'
  const labels = hasMeta
    ? ['', 'Title', 'Artist', 'Album', '', '']
    : ['', 'Title', 'Artist', 'Album', '']
  for (const label of labels) {
    const cell = document.createElement('span')
    cell.className = 'track-list-header__cell'
    cell.textContent = label
    grid.append(cell)
  }
  header.append(grid)

  if (showFavoriteAction) {
    const actions = document.createElement('span')
    actions.className = 'track-list-header__actions'
    header.append(actions)
  }

  return header
}
