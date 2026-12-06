export type ShortcutCommandId =
  | 'playPause'
  | 'nextTrack'
  | 'previousTrack'
  | 'navigateBack'
  | 'navigateForward'
  | 'seekBackward'
  | 'seekForward'
  | 'volumeUp'
  | 'volumeDown'
  | 'toggleShuffle'
  | 'cycleRepeat'
  | 'openFolder'
  | 'rescan'
  | 'openSettings'
  | 'toggleQueue'
  | 'focusSearch'
  | 'toggleNowPlaying'
  | 'toggleTranslation'
  | 'toggleCurrentFavorite'
  | 'addToPlaylist'
  | 'showShortcuts'

export interface ShortcutCommandDeps {
  playPause(): void
  nextTrack(): void
  previousTrack(): void
  navigateBack(): void
  navigateForward(): void
  seekBy(delta: number): void
  adjustVolume(delta: number): void
  toggleShuffle(): void
  cycleRepeat(): void
  openFolder(): void
  rescan(): void
  openSettings(): void
  toggleQueuePanel(): void
  focusSearch(): void
  toggleNowPlaying(): void
  translationAvailable(): boolean
  toggleTranslation(): void
  toggleCurrentFavorite(): void
  addToPlaylist(): void
  openShortcuts(): void
}

const SEEK_STEP_SECONDS = 10
const VOLUME_STEP = 0.05

/** Maps command ids to explicitly injected handlers. No command reaches for globals. */
export function createShortcutCommands(
  deps: ShortcutCommandDeps
): Record<ShortcutCommandId, () => void> {
  return {
    playPause: () => deps.playPause(),
    nextTrack: () => deps.nextTrack(),
    previousTrack: () => deps.previousTrack(),
    navigateBack: () => deps.navigateBack(),
    navigateForward: () => deps.navigateForward(),
    seekBackward: () => deps.seekBy(-SEEK_STEP_SECONDS),
    seekForward: () => deps.seekBy(SEEK_STEP_SECONDS),
    volumeUp: () => deps.adjustVolume(VOLUME_STEP),
    volumeDown: () => deps.adjustVolume(-VOLUME_STEP),
    toggleShuffle: () => deps.toggleShuffle(),
    cycleRepeat: () => deps.cycleRepeat(),
    openFolder: () => deps.openFolder(),
    rescan: () => deps.rescan(),
    openSettings: () => deps.openSettings(),
    toggleQueue: () => deps.toggleQueuePanel(),
    focusSearch: () => deps.focusSearch(),
    toggleNowPlaying: () => deps.toggleNowPlaying(),
    toggleTranslation: () => {
      if (deps.translationAvailable()) deps.toggleTranslation()
    },
    toggleCurrentFavorite: () => deps.toggleCurrentFavorite(),
    addToPlaylist: () => deps.addToPlaylist(),
    showShortcuts: () => deps.openShortcuts()
  }
}
