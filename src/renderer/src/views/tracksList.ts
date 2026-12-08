import type { Track } from '../../../shared/types'
import type { TrackItem } from '../../library/query'
import type { MenuPosition } from '../../ui/contextMenu'
import { VirtualList } from '../../ui/virtualList'
import { createTrackListHeader } from './trackListHeader'
import { createTrackRow } from './trackRow'

export interface TracksListOptions {
  scroll: HTMLElement
  empty: HTMLElement
  /** Optional child that receives the empty message when the empty state is structured. */
  emptyBody?: HTMLElement
  rowHeight: number
  emptyMessage(): string
  getCurrentTrackId(): string | null
  onPlayTrack(index: number): void
  isFavorite?(trackId: string): boolean
  onToggleFavorite?(trackId: string): void
  /** Optional extra line/slot used by Recently played. */
  metaFor?(item: TrackItem): string | null
  onOpenTrackMenu?(item: TrackItem, index: number, play: () => void, position: MenuPosition): void
  onOpenArtist?(item: TrackItem, artistName: string): void
  onOpenAlbum?(item: TrackItem): void
}

export class TracksList {
  private readonly options: TracksListOptions
  private readonly virtualList: VirtualList<TrackItem>
  private visibleItems: TrackItem[] = []

  constructor(options: TracksListOptions) {
    this.options = options
    const hasMeta = Boolean(options.metaFor)
    this.virtualList = new VirtualList<TrackItem>({
      container: options.scroll,
      rowHeight: options.rowHeight,
      overscan: 4,
      header: createTrackListHeader(
        Boolean(options.isFavorite && options.onToggleFavorite),
        hasMeta
      ),
      renderRow: (item, index) => this.createRow(item, index)
    })
  }

  render(items: readonly TrackItem[], options: { preserveScroll?: boolean } = {}): void {
    this.visibleItems = [...items]

    if (items.length === 0) {
      this.options.scroll.hidden = true
      this.options.empty.hidden = false
      const message = this.options.emptyMessage()
      if (this.options.emptyBody) this.options.emptyBody.textContent = message
      else this.options.empty.textContent = message
      this.virtualList.setItems([])
      return
    }

    this.options.scroll.hidden = false
    this.options.empty.hidden = true
    this.virtualList.setItems(items, options)
  }

  getVisibleTracks(): Track[] {
    return this.visibleItems.map((item) => item.track)
  }

  refreshHighlight(): void {
    this.virtualList.refresh()
  }

  destroy(): void {
    this.virtualList.destroy()
  }

  private createRow(item: TrackItem, index: number): HTMLElement {
    const play = (): void => this.options.onPlayTrack(index)
    const favorite =
      this.options.isFavorite && this.options.onToggleFavorite
        ? {
            trackId: item.track.id,
            isFavorite: this.options.isFavorite(item.track.id),
            onToggle: this.options.onToggleFavorite
          }
        : undefined

    return createTrackRow(
      {
        title: item.track.title,
        artist: item.track.artist,
        artistNames: item.track.artistNames,
        album: item.album.title,
        durationSec: item.track.duration,
        coverUrl: item.album.coverUrl,
        coverAlt: `${item.album.title} cover`,
        playing: this.options.getCurrentTrackId() === item.track.id,
        missing: false,
        rowNumber: null,
        meta: this.options.metaFor?.(item) ?? null,
        metaSlot: Boolean(this.options.metaFor)
      },
      {
        onActivate: play,
        onOpenMenu: this.options.onOpenTrackMenu
          ? (position) => this.options.onOpenTrackMenu?.(item, index, play, position)
          : undefined,
        onOpenArtist: this.options.onOpenArtist
          ? (artistName) => this.options.onOpenArtist?.(item, artistName)
          : undefined,
        onOpenAlbum: this.options.onOpenAlbum ? () => this.options.onOpenAlbum?.(item) : undefined,
        favorite
      }
    )
  }
}
