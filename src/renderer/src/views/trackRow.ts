import type { MenuPosition } from '../../ui/contextMenu'
import { createFavoriteButton } from '../../ui/favoriteButton'
import { createIcon } from '../../ui/icons'
import { attachMenuTrigger } from '../../ui/menuTrigger'
import { createCover, formatTime, smallCoverUrl } from '../format'

export interface TrackRowData {
  title: string
  artist: string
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
  onPlay?(): void
  onOpenMenu?(position: MenuPosition): void
  onRemove?(): void
  onMove?(direction: -1 | 1): void
  onDragStart?(event: PointerEvent): void
  doubleClickPlay?: boolean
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

  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'track-row'
  if (data.metaSlot) button.classList.add('track-row--meta')
  if (data.playing) {
    button.classList.add('playing')
    button.setAttribute('aria-current', 'true')
  }
  if (data.missing) {
    button.classList.add('track-row--missing')
    button.setAttribute('aria-disabled', 'true')
  }

  if (data.rowNumber !== null) {
    const number = document.createElement('span')
    number.className = 'track-row-number'
    number.textContent = String(data.rowNumber)
    button.append(number)
  }

  const thumb = createCover(
    data.coverUrl ? smallCoverUrl(data.coverUrl) : '',
    data.coverAlt,
    'track-thumb'
  )

  const title = document.createElement('span')
  title.className = 'track-row-title'
  title.textContent = data.title

  const artist = document.createElement('span')
  artist.className = 'track-row-artist'
  artist.textContent = data.artist

  const album = document.createElement('span')
  album.className = 'track-row-album'
  album.textContent = data.album

  const duration = document.createElement('span')
  duration.className = 'track-row-duration'
  duration.textContent = formatTime(data.durationSec)

  button.append(thumb, title, artist, album)
  if (data.metaSlot) {
    const meta = document.createElement('span')
    meta.className = 'track-row-meta'
    meta.textContent = data.meta ?? ''
    button.append(meta)
  } else if (data.meta) {
    const meta = document.createElement('span')
    meta.className = 'track-row-meta'
    meta.textContent = data.meta
    button.append(meta)
  }
  if (data.missing) {
    const tag = document.createElement('span')
    tag.className = 'track-row-missing-tag'
    tag.textContent = 'Missing'
    button.append(tag)
  }
  button.append(duration)

  const activate = (): void => {
    if (data.missing) return
    actions.onActivate?.()
  }
  const play = (): void => {
    if (data.missing) return
    actions.onPlay?.()
  }

  button.addEventListener('click', activate)
  if (actions.onPlay && actions.doubleClickPlay) button.addEventListener('dblclick', play)
  button.addEventListener('keydown', (event) => {
    if (event.target !== button) return
    if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      if (!actions.onMove || !actions.canDrag) return
      event.preventDefault()
      actions.onMove(event.key === 'ArrowUp' ? -1 : 1)
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      play()
      return
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      if (!actions.onRemove) return
      event.preventDefault()
      actions.onRemove()
    }
  })

  if (actions.onOpenMenu) {
    attachMenuTrigger(button, (position) => actions.onOpenMenu?.(position))
  }

  wrapper.append(button)
  if (actions.favorite) {
    wrapper.append(
      createFavoriteButton(
        actions.favorite.trackId,
        actions.favorite.isFavorite,
        actions.favorite.onToggle
      )
    )
  }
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
    wrapper.append(remove)
  }

  return wrapper
}
