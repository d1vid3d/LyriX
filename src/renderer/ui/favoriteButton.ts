import { createIcon } from './icons'

function heartSvg(): SVGSVGElement {
  return createIcon('heart', 'favorite-button__icon')
}

export function updateFavoriteButton(button: HTMLButtonElement, isFavorite: boolean): void {
  const label = isFavorite ? 'Remove from Favorites' : 'Add to Favorites'
  button.setAttribute('aria-pressed', String(isFavorite))
  button.setAttribute('aria-label', label)
  button.title = label
  button.classList.toggle('favorite-button--on', isFavorite)
}

export function createFavoriteButton(
  trackId: string,
  isFavorite: boolean,
  onToggle: (trackId: string) => void
): HTMLButtonElement {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'favorite-button'
  button.dataset.favoriteTrackId = trackId
  button.append(heartSvg())
  updateFavoriteButton(button, isFavorite)

  button.addEventListener('click', (event) => {
    event.stopPropagation()
    onToggle(trackId)
  })
  button.addEventListener('dblclick', (event) => event.stopPropagation())
  return button
}

/** Updates every rendered heart after a favorites state change. */
export function syncFavoriteButtons(
  root: ParentNode,
  isFavorite: (trackId: string) => boolean
): void {
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-favorite-track-id]')) {
    const trackId = button.dataset.favoriteTrackId
    if (trackId) updateFavoriteButton(button, isFavorite(trackId))
  }
}
