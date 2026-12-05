import type { LibraryView } from '../library/query'

/** A detail route points at a registry kind and an id understood by that kind. */
export interface DetailRef {
  kind: string
  id: string
}

export interface HistoryEntry {
  view: LibraryView
  detail: DetailRef | null
  scrollTop: number
}

const DEFAULT_LIMIT = 100

function cloneDetail(detail: DetailRef | null): DetailRef | null {
  return detail ? { kind: detail.kind, id: detail.id } : null
}

function sameDetail(a: DetailRef | null, b: DetailRef | null): boolean {
  if (a === null || b === null) return a === b
  return a.kind === b.kind && a.id === b.id
}

function normalizeEntry(entry: HistoryEntry): HistoryEntry {
  return {
    view: entry.view,
    detail: cloneDetail(entry.detail),
    scrollTop: Number.isFinite(entry.scrollTop) ? Math.max(0, entry.scrollTop) : 0
  }
}

/**
 * Browser-like navigation history. Pure: no DOM, timers, storage, or callbacks. A push after a
 * back/forward step drops the forward entries; an identical route push is ignored.
 */
export class NavigationHistory {
  private entries: HistoryEntry[]
  private index = 0
  private readonly limit: number

  constructor(initial: HistoryEntry, limit = DEFAULT_LIMIT) {
    this.limit = Number.isFinite(limit) ? Math.max(1, Math.floor(limit)) : DEFAULT_LIMIT
    this.entries = [normalizeEntry(initial)]
  }

  current(): HistoryEntry {
    return this.entries[this.index]
  }

  size(): number {
    return this.entries.length
  }

  push(entry: HistoryEntry): void {
    const next = normalizeEntry(entry)
    if (this.isSameRoute(this.current(), next)) return

    this.entries = [...this.entries.slice(0, this.index + 1), next]
    if (this.entries.length > this.limit) {
      this.entries = this.entries.slice(this.entries.length - this.limit)
    }
    this.index = this.entries.length - 1
  }

  replaceCurrent(patch: Partial<HistoryEntry>): void {
    this.entries[this.index] = normalizeEntry({ ...this.current(), ...patch })
  }

  back(): HistoryEntry | null {
    if (!this.canGoBack()) return null
    this.index -= 1
    return this.current()
  }

  forward(): HistoryEntry | null {
    if (!this.canGoForward()) return null
    this.index += 1
    return this.current()
  }

  canGoBack(): boolean {
    return this.index > 0
  }

  canGoForward(): boolean {
    return this.index < this.entries.length - 1
  }

  /** Replaces the whole history with one entry; used at startup and when the library changes. */
  reset(entry: HistoryEntry): void {
    this.entries = [normalizeEntry(entry)]
    this.index = 0
  }

  /** Turns invalid detail entries back into their parent list without moving the history cursor. */
  pruneDetails(isValid: (detail: DetailRef) => boolean): void {
    this.entries = this.entries.map((entry) =>
      entry.detail && !isValid(entry.detail) ? { ...entry, detail: null } : entry
    )
  }

  private isSameRoute(a: HistoryEntry, b: HistoryEntry): boolean {
    return a.view === b.view && sameDetail(a.detail, b.detail)
  }
}
