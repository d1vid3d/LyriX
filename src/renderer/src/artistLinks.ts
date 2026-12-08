import type { Track } from '../../shared/types'

/** Split credit for display links, falling back for snapshots without derived names. */
export function artistNamesForTrack(track: Track): string[] {
  return track.artistNames?.length ? track.artistNames : [track.artist]
}

/**
 * Renders one link per artist name, separated by plain commas. The container is not interactive;
 * each name is its own keyboard-focusable button.
 */
export function renderArtistLinks(
  container: HTMLElement,
  names: readonly string[],
  onOpen: (name: string) => void
): void {
  const unique = [...new Set(names.map((name) => name.trim()).filter(Boolean))]
  container.replaceChildren()

  unique.forEach((name, index) => {
    if (index > 0) container.append(document.createTextNode(', '))

    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'link-button artist-link entity-link'
    button.textContent = name
    button.addEventListener('click', (event) => {
      event.stopPropagation()
      onOpen(name)
    })
    container.append(button)
  })

  container.hidden = unique.length === 0
}
