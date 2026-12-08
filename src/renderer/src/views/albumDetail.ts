import type { Album, Track } from '../../../shared/types'
import type { MenuPosition } from '../../ui/contextMenu'
import { createFavoriteButton } from '../../ui/favoriteButton'
import { attachMenuTrigger } from '../../ui/menuTrigger'
import { renderArtistLinks } from '../artistLinks'
import {
  buildAlbumCopyrightLines,
  buildAlbumInfoRows,
  buildAlbumReleaseDate
} from '../../metadata/albumMetadata'
import { formatAlbumQuality } from '../../metadata/qualityLabel'
import { formatReleaseDate } from '../../metadata/releaseDate'
import { formatTime, setCoverImage } from '../format'

export interface AlbumDetailOptions {
  coverImage: HTMLImageElement
  title: HTMLElement
  artist: HTMLElement
  year: HTMLElement
  quality: HTMLElement
  info: HTMLElement
  releaseDate: HTMLElement
  copyright: HTMLElement
  infoList: HTMLElement
  playButton: HTMLButtonElement
  shuffleButton: HTMLButtonElement
  trackList: HTMLElement
  getCurrentTrackId(): string | null
  isFavorite?(trackId: string): boolean
  onToggleFavorite?(trackId: string): void
  onPlayTrack(album: Album, track: Track): void
  onOpenTrackMenu?(album: Album, track: Track, play: () => void, position: MenuPosition): void
  onOpenArtist(artistName: string): void
  onPlayAlbum(album: Album): void
  onShuffleAlbum(album: Album): void
}

export function renderAlbumDetail(options: AlbumDetailOptions, album: Album): void {
  options.title.textContent = album.title
  renderArtistLinks(
    options.artist,
    album.albumArtistNames?.length ? album.albumArtistNames : [album.artist],
    options.onOpenArtist
  )
  options.playButton.onclick = () => options.onPlayAlbum(album)
  options.shuffleButton.onclick = () => options.onShuffleAlbum(album)

  if (album.year === null) {
    options.year.hidden = true
    options.year.textContent = ''
  } else {
    options.year.hidden = false
    options.year.textContent = String(album.year)
  }

  const quality = formatAlbumQuality(album.tracks)
  options.quality.hidden = quality === null
  options.quality.textContent = quality ?? ''

  setCoverImage(options.coverImage, album.coverUrl, `${album.title} cover`)
  renderAlbumInfo(options, album)
  renderTrackList(options, album)
}

function renderAlbumInfo(options: AlbumDetailOptions, album: Album): void {
  const releaseDate = formatReleaseDate(buildAlbumReleaseDate(album))
  const copyrightLines = buildAlbumCopyrightLines(album)
  const rows = buildAlbumInfoRows(album)
  if (releaseDate === null && copyrightLines.length === 0 && rows.length === 0) {
    options.info.hidden = true
    options.releaseDate.hidden = true
    options.releaseDate.textContent = ''
    options.copyright.hidden = true
    options.copyright.replaceChildren()
    options.infoList.hidden = true
    options.infoList.replaceChildren()
    return
  }

  options.info.hidden = false
  options.releaseDate.hidden = releaseDate === null
  options.releaseDate.textContent = releaseDate ?? ''
  options.copyright.hidden = copyrightLines.length === 0
  const copyrightFragment = document.createDocumentFragment()
  for (const line of copyrightLines) {
    const entry = document.createElement('span')
    entry.className = 'detail-info__copyright-line'
    entry.textContent = line
    copyrightFragment.append(entry)
  }
  options.copyright.replaceChildren(copyrightFragment)

  options.infoList.hidden = rows.length === 0
  const fragment = document.createDocumentFragment()
  for (const row of rows) {
    const wrapper = document.createElement('div')
    wrapper.className = 'detail-info__row'

    const label = document.createElement('dt')
    label.className = 'detail-info__label'
    label.textContent = row.label

    const value = document.createElement('dd')
    value.className = 'detail-info__value'
    for (const line of row.values) {
      const entry = document.createElement('span')
      entry.className = 'detail-info__value-line'
      entry.textContent = line
      value.append(entry)
    }

    wrapper.append(label, value)
    fragment.append(wrapper)
  }
  options.infoList.replaceChildren(fragment)
}

function renderTrackList(options: AlbumDetailOptions, album: Album): void {
  options.trackList.replaceChildren()
  const fragment = document.createDocumentFragment()
  const currentId = options.getCurrentTrackId()

  for (const track of album.tracks) {
    const item = document.createElement('li')
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'track'
    button.dataset.trackId = track.id

    if (currentId === track.id) {
      button.classList.add('playing')
      button.setAttribute('aria-current', 'true')
    }

    const number = document.createElement('span')
    number.className = 'track-number'
    number.textContent = track.trackNumber === null ? '—' : String(track.trackNumber)

    const title = document.createElement('span')
    title.className = 'track-title'
    title.textContent = track.title

    const duration = document.createElement('span')
    duration.className = 'track-duration'
    duration.textContent = formatTime(track.duration)

    button.append(title, duration)
    button.prepend(number)
    const play = (): void => options.onPlayTrack(album, track)
    button.addEventListener('click', play)
    if (options.onOpenTrackMenu) {
      const onMenu = options.onOpenTrackMenu
      attachMenuTrigger(button, (position) => onMenu(album, track, play, position))
    }

    item.append(button)
    if (options.isFavorite && options.onToggleFavorite) {
      item.append(
        createFavoriteButton(track.id, options.isFavorite(track.id), options.onToggleFavorite)
      )
    }
    fragment.append(item)
  }

  options.trackList.append(fragment)
}
