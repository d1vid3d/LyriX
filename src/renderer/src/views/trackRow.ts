import type { MenuPosition } from '../../ui/contextMenu'
import { createFavoriteButton } from '../../ui/favoriteButton'
import { createIcon } from '../../ui/icons'
import { attachMenuTrigger } from '../../ui/menuTrigger'
import { renderArtistLinks } from '../artistLinks'
import { createCover, formatTime, smallCoverUrl } from '../format'

export interface TrackRowData {
  title: string
  artist: string
  artistNames?: readonly string[]
  album: string
  durationSec: number
  coverUrl: string | null
  coverAlt: string
  playing: boolean
  missing: boolean
  rowNumber: number | null
  meta?: string | null
  /** Reserve the metadata column even when this row has no meta text (Recently played). */
  metaSlot?: boolean
}

export interface TrackRowActions {
  onActivate?(): void
  onOpenMenu?(position: MenuPosition): void
  onOpenArtist?(artistName: string): void
  onOpenAlbum?(): void
  onRemove?(): void
  onMove?(direction: -1 | 1): void
  onDragStart?(event: PointerEvent): void
  canDrag?: boolean
  favorite?: {
    trackId: string
    isFavorite: boolean
    onToggle(trackId: string): void
  }
}

/** Shared track row used by the library lists and the playlist list. */
export function createTrackRow(data: TrackRowData, actions: TrackRowActions): HTMLElement {
  const wrapper = document.createElement('div')
  wrapper.className = 'track-row-wrap'
  if (data.rowNumber !== null) wrapper.classList.add('track-row-wrap--playlist')
  if (data.missing) wrapper.classList.add('track-row-wrap--missing')

  if (actions.onDragStart) {
    const handle = document.createElement('span')
    handle.className = 'playlist-drag-handle'
    handle.textContent = '⋮⋮'
    handle.setAttribute('aria-hidden', 'true')
    handle.title = actions.canDrag
      ? 'Drag to reorder'
      : 'Reordering is disabled while searching or for a read-only playlist'
    if (actions.canDrag) handle.addEventListener('pointerdown', actions.onDragStart)
    else handle.classList.add('playlist-drag-handle--disabled')
    wrapper.append(handle)
  }

  const row = document.createElement('div')
  row.className = 'track-row'
  if (data.metaSlot) row.classList.add('track-row--meta')
  if (data.playing) {
    row.classList.add('playing')
    row.setAttribute('aria-current', 'true')
  }
  if (data.missing) {
    row.classList.add('track-row--missing')
    row.setAttribute('aria-disabled', 'true')
  }

  const playButton = document.createElement('button')
  playButton.type = 'button'
  playButton.className = 'track-row-play'
  playButton.setAttribute(
    'aria-label',
    data.missing ? `${data.title} unavailable` : `Play ${data.title}`
  )
  if (data.missing) {
    playButton.disabled = true
    playButton.setAttribute('aria-disabled', 'true')
  }
  if (data.playing) playButton.setAttribute('aria-current', 'true')
  row.append(playButton)

  if (data.rowNumber !== null) {
    const number = document.createElement('span')
    number.className = 'track-row-number'
    number.textContent = String(data.rowNumber)
    number.setAttribute('aria-hidden', 'true')
    row.append(number)
  }

  const thumb = createCover(
    data.coverUrl ? smallCoverUrl(data.coverUrl) : '',
    data.coverAlt,
    'track-thumb'
  )
  thumb.setAttribute('aria-hidden', 'true')

  const title = document.createElement('span')
  title.className = 'track-row-title'
  title.textContent = data.title
  title.setAttribute('aria-hidden', 'true')

  const artist = document.createElement('span')
  artist.className = 'track-row-artist artist-links'
  if (data.missing || !actions.onOpenArtist) {
    artist.textContent = data.artist
  } else {
    renderArtistLinks(
      artist,
      data.artistNames?.length ? data.artistNames : [data.artist],
      actions.onOpenArtist
    )
  }
  const album = createTrackRowEntity(
    'track-row-album',
    data.album,
    data.missing ? undefined : actions.onOpenAlbum
  )

  const duration = document.createElement('span')
  duration.className = 'track-row-duration'
  duration.textContent = formatTime(data.durationSec)
  duration.setAttribute('aria-hidden', 'true')

  row.append(thumb, title, artist, album)
  if (data.metaSlot || data.meta) {
    const meta = document.createElement('span')
    meta.className = 'track-row-meta'
    meta.textContent = data.meta ?? ''
    meta.setAttribute('aria-hidden', 'true')
    row.append(meta)
  }
  if (data.missing) {
    const tag = document.createElement('span')
    tag.className = 'track-row-missing-tag'
    tag.textContent = 'Missing'
    row.append(tag)
  }
  if (actions.favorite) {
    const favorite = createFavoriteButton(
      actions.favorite.trackId,
      actions.favorite.isFavorite,
      actions.favorite.onToggle
    )
    favorite.addEventListener('contextmenu', (event) => event.stopPropagation())
    row.append(favorite)
  }
  row.append(duration)

  const activate = (): void => {
    if (data.missing) return
    actions.onActivate?.()
  }

  // The row itself remains clickable for programmatic clicks and tests; real pointer clicks land on
  // the transparent play button except when an artist/album link intercepts them.
  row.addEventListener('click', (event) => {
    const target = event.target as HTMLElement | null
    if (
      target?.closest('.track-row-link') ||
      target?.closest('.artist-link') ||
      target?.closest('.track-row-play')
    ) {
      return
    }
    activate()
  })
  playButton.addEventListener('click', (event) => {
    event.stopPropagation()
    activate()
  })
  playButton.addEventListener('keydown', (event) => {
    if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      if (!actions.onMove || !actions.canDrag) return
      event.preventDefault()
      actions.onMove(event.key === 'ArrowUp' ? -1 : 1)
      return
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      if (!actions.onRemove) return
      event.preventDefault()
      actions.onRemove()
    }
  })

  if (actions.onOpenMenu) {
    attachMenuTrigger(row, (position) => actions.onOpenMenu?.(position), playButton)
  }

  wrapper.append(row)
  if (actions.onRemove) {
    const remove = document.createElement('button')
    remove.type = 'button'
    remove.className = 'playlist-row-remove'
    remove.append(createIcon('close', 'playlist-row-remove-icon'))
    remove.setAttribute('aria-label', `Remove ${data.title} from playlist`)
    remove.title = 'Remove from playlist'
    remove.addEventListener('click', (event) => {
      event.stopPropagation()
      actions.onRemove?.()
    })
    remove.addEventListener('contextmenu', (event) => event.stopPropagation())
    row.append(remove)
  }

  return wrapper
}

function createTrackRowEntity(
  className: string,
  text: string,
  onOpen: (() => void) | undefined
): HTMLElement {
  if (!onOpen) {
    const span = document.createElement('span')
    span.className = className
    span.textContent = text
    return span
  }

  const button = document.createElement('button')
  button.type = 'button'
  button.className = `${className} track-row-link entity-link`
  button.textContent = text
  button.addEventListener('click', (event) => {
    event.stopPropagation()
    onOpen()
  })
  return button
}
