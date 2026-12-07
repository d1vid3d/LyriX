import { createListHeader } from '../../ui/listHeader'

/** Column labels shared by the Tracks, Favorites, and Recently played lists. */
export function createTrackListHeader(showFavoriteAction: boolean, hasMeta: boolean): HTMLElement {
  const labels = hasMeta
    ? ['', 'Title', 'Artist', 'Album', '', '']
    : ['', 'Title', 'Artist', 'Album', '']

  return createListHeader({
    className: hasMeta ? 'list-header--meta' : 'list-header--tracks',
    cells: labels.map((label) => ({ label })),
    actionsWidth: showFavoriteAction ? 40 : undefined
  })
}
