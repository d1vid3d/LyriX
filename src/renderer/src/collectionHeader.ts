import { getViewHeading } from '../library/query'
import type { LibraryView } from '../library/query'
import type { AppElements } from './dom'

const LIST_SECTION_KEYS = [
  'gridView',
  'artistsView',
  'tracksView',
  'favoritesView',
  'recentView'
] as const

/** Shows the shared Collection header only for list views and refreshes its title. */
export function syncCollectionHeader(
  elements: AppElements,
  section: HTMLElement,
  view: LibraryView
): void {
  const isList = LIST_SECTION_KEYS.some((key) => elements[key] === section)
  elements.collectionHeader.hidden = !isList
  if (!isList) return

  const heading = getViewHeading(view)
  elements.collectionEyebrow.textContent = heading.eyebrow
  elements.collectionTitle.textContent = heading.title
}
