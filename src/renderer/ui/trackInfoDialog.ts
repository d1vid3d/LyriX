import type { TrackInfo } from '../../shared/metadata'
import type { Track } from '../../shared/types'
import { buildNativeTagSections, buildTrackInfoSections } from '../metadata/trackInfoModel'
import type { NativeTagSection, TrackInfoRow } from '../metadata/trackInfoModel'
import { ModalShell } from './modalShell'

export interface TrackInfoDialogDeps {
  loadTrackInfo(trackId: string): Promise<TrackInfo | null>
  onOpenChange?(open: boolean): void
}

/** On-demand full tag inspector, shared by context menus and the Now Playing info toggle. */
export class TrackInfoDialog {
  private readonly deps: TrackInfoDialogDeps
  private readonly shell: ModalShell
  private readonly summary: HTMLDivElement
  private readonly summaryTitle: HTMLParagraphElement
  private readonly summaryMeta: HTMLParagraphElement
  private readonly status: HTMLParagraphElement
  private readonly content: HTMLDivElement
  private requestId = 0

  constructor(deps: TrackInfoDialogDeps) {
    this.deps = deps
    this.shell = new ModalShell({
      id: 'track-info-dialog',
      className: 'track-info-dialog',
      title: 'Track info',
      sizeClass: 'modal__dialog--track-info',
      scrollable: true,
      onClose: () => deps.onOpenChange?.(false)
    })

    this.summary = document.createElement('div')
    this.summary.className = 'track-info__summary'

    this.summaryTitle = document.createElement('p')
    this.summaryTitle.className = 'track-info__title'

    this.summaryMeta = document.createElement('p')
    this.summaryMeta.className = 'track-info__meta'

    this.summary.append(this.summaryTitle, this.summaryMeta)

    this.status = document.createElement('p')
    this.status.className = 'track-info__status'
    this.status.setAttribute('role', 'status')
    this.status.setAttribute('aria-live', 'polite')

    this.content = document.createElement('div')
    this.content.className = 'track-info__content'
    this.content.hidden = true

    this.shell.body.append(this.summary, this.status, this.content)
  }

  open(track: Track): void {
    const requestId = ++this.requestId
    this.summaryTitle.textContent = track.title
    this.summaryMeta.textContent = `${track.artist} · ${track.album}`
    this.status.textContent = 'Reading tags…'
    this.status.hidden = false
    this.content.replaceChildren()
    this.content.hidden = true
    this.shell.body.scrollTop = 0
    if (!this.shell.isOpen()) this.shell.open()
    this.deps.onOpenChange?.(true)

    void this.deps
      .loadTrackInfo(track.id)
      .then((info) => {
        if (requestId !== this.requestId || !this.shell.isOpen()) return
        if (!info) {
          this.status.textContent = "Couldn't read tags for this track."
          return
        }
        this.render(info, track)
      })
      .catch((error) => {
        if (requestId !== this.requestId) return
        console.error('[metadata] Could not load track info', error)
        this.status.textContent = "Couldn't read tags for this track."
      })
  }

  close(): void {
    this.requestId += 1
    this.shell.close()
  }

  isOpen(): boolean {
    return this.shell.isOpen()
  }

  destroy(): void {
    this.requestId += 1
    this.shell.destroy()
  }

  private render(info: TrackInfo, track: Track): void {
    const sections = buildTrackInfoSections(info, track)
    const nativeSections = buildNativeTagSections(info.native)
    const fragment = document.createDocumentFragment()

    for (const section of sections) {
      fragment.append(renderSection(section.title, section.rows))
    }
    for (const section of nativeSections) {
      fragment.append(renderNativeSection(section))
    }

    if (fragment.childNodes.length === 0) {
      this.status.textContent = 'No readable tags.'
      return
    }

    this.status.hidden = true
    this.content.hidden = false
    this.content.replaceChildren(fragment)
  }
}

function renderSection(title: string, rows: readonly TrackInfoRow[]): HTMLElement {
  const section = document.createElement('section')
  section.className = 'track-info__section'

  const heading = document.createElement('h3')
  heading.className = 'track-info__section-title'
  heading.textContent = title

  const list = document.createElement('dl')
  list.className = 'track-info__rows'
  for (const row of rows) list.append(renderRow(row))

  section.append(heading, list)
  return section
}

function renderNativeSection(section: NativeTagSection): HTMLElement {
  const element = renderSection(
    section.title,
    section.rows.map((row) => ({ ...row, multiline: true }))
  )
  if (section.omitted > 0) {
    const omitted = document.createElement('p')
    omitted.className = 'track-info__omitted'
    omitted.textContent = `+${section.omitted} more ${section.omitted === 1 ? 'tag' : 'tags'}`
    element.append(omitted)
  }
  return element
}

function renderRow(row: TrackInfoRow): HTMLElement {
  const wrapper = document.createElement('div')
  wrapper.className = 'track-info__row'

  const label = document.createElement('dt')
  label.className = 'track-info__label'
  label.textContent = row.label

  const value = document.createElement('dd')
  value.className = row.multiline
    ? 'track-info__value track-info__value--multiline'
    : 'track-info__value'
  value.textContent = row.value

  wrapper.append(label, value)
  return wrapper
}
