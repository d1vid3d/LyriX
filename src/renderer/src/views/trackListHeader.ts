import { createListHeader } from '../../ui/listHeader'

/** Column labels shared by the Tracks, Favorites, and Recently played lists. */
export function createTrackListHeader(hasMeta: boolean): HTMLElement {
  const labels = hasMeta
    ? ['', 'Title', 'Artist', 'Album', '', '', '']
    : ['', 'Title', 'Artist', 'Album', '', '']

  return createListHeader({
    className: hasMeta ? 'list-header--meta' : 'list-header--tracks',
    cells: labels.map((label, index) =>
      index === labels.length - 1
        ? { icon: 'clock', className: 'list-header__cell--time' }
        : { label }
    )
  })
}

/** Header for the playlist track grid, including the leading number/cover, heart, and remove. */
export function createPlaylistTrackListHeader(): HTMLElement {
  return createListHeader({
    className: 'list-header--playlist',
    cells: [
      {},
      {},
      { label: 'Title' },
      { label: 'Artist' },
      { label: 'Album' },
      {},
      { icon: 'clock', className: 'list-header__cell--time' },
      {}
    ]
  })
}
