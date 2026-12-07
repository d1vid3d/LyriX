export interface AppElements {
  audio: HTMLAudioElement

  appMenuButton: HTMLButtonElement
  statusLabel: HTMLSpanElement
  statusFolderLabel: HTMLSpanElement
  statusStatsLabel: HTMLSpanElement
  progressLabel: HTMLSpanElement
  backButton: HTMLButtonElement
  forwardButton: HTMLButtonElement
  searchInput: HTMLInputElement

  collectionHeader: HTMLElement
  collectionEyebrow: HTMLSpanElement
  collectionTitle: HTMLHeadingElement
  sortButton: HTMLButtonElement

  sidebarRoot: HTMLElement
  sidebarNav: HTMLElement
  sidebarResizer: HTMLElement
  appShell: HTMLElement

  gridView: HTMLElement
  detailView: HTMLElement
  artistsView: HTMLElement
  tracksView: HTMLElement
  favoritesView: HTMLElement
  artistDetailView: HTMLElement
  playlistDetailView: HTMLElement
  albumGrid: HTMLDivElement
  emptyState: HTMLParagraphElement

  artistList: HTMLUListElement
  artistsEmpty: HTMLParagraphElement
  trackScroll: HTMLDivElement
  tracksEmpty: HTMLParagraphElement

  favoritesScroll: HTMLDivElement
  favoritesEmpty: HTMLParagraphElement
  favoritesStatus: HTMLParagraphElement
  favoritesWhyButton: HTMLButtonElement
  favoritesPlayButton: HTMLButtonElement
  favoritesShuffleButton: HTMLButtonElement
  favoritesMissing: HTMLElement
  favoritesMissingToggle: HTMLButtonElement
  favoritesMissingBody: HTMLElement
  favoritesMissingList: HTMLUListElement
  favoritesRemoveMissingButton: HTMLButtonElement

  recentView: HTMLElement
  recentScroll: HTMLDivElement
  recentEmpty: HTMLDivElement
  recentEmptyBody: HTMLParagraphElement
  recentEmptyMeta: HTMLParagraphElement
  recentStatus: HTMLParagraphElement
  recentWhyButton: HTMLButtonElement
  recentPlayButton: HTMLButtonElement
  recentShuffleButton: HTMLButtonElement
  recentRecordButton: HTMLButtonElement
  recentClearButton: HTMLButtonElement
  recentStartButton: HTMLButtonElement

  detailCoverImage: HTMLImageElement
  detailTitle: HTMLHeadingElement
  detailArtist: HTMLParagraphElement
  detailYear: HTMLParagraphElement
  detailQuality: HTMLParagraphElement
  detailInfo: HTMLElement
  detailReleaseDate: HTMLParagraphElement
  detailCopyright: HTMLElement
  detailInfoList: HTMLDListElement
  albumPlayButton: HTMLButtonElement
  albumShuffleButton: HTMLButtonElement
  trackList: HTMLOListElement

  artistNameLabel: HTMLHeadingElement
  artistMetaLabel: HTMLParagraphElement
  artistPlayButton: HTMLButtonElement
  artistShuffleButton: HTMLButtonElement
  artistAlbumGrid: HTMLDivElement

  playlistCoverImage: HTMLImageElement
  playlistCoverButton: HTMLButtonElement
  playlistNameButton: HTMLButtonElement
  playlistNameInput: HTMLInputElement
  playlistSummary: HTMLParagraphElement
  playlistStatus: HTMLParagraphElement
  playlistWhyButton: HTMLButtonElement
  playlistPlayButton: HTMLButtonElement
  playlistShuffleButton: HTMLButtonElement
  playlistMoreButton: HTMLButtonElement
  playlistReadOnly: HTMLParagraphElement
  playlistScroll: HTMLDivElement
  playlistEmpty: HTMLParagraphElement

  shuffleButton: HTMLButtonElement
  previousButton: HTMLButtonElement
  playPauseButton: HTMLButtonElement
  nextButton: HTMLButtonElement
  repeatButton: HTMLButtonElement
  queueToggleButton: HTMLButtonElement
  currentTimeLabel: HTMLSpanElement
  seekBar: HTMLInputElement
  durationLabel: HTMLSpanElement
  volumeSlider: HTMLInputElement
  nowCoverImage: HTMLImageElement
  nowTitle: HTMLButtonElement
  nowArtist: HTMLElement
  nowExpandButton: HTMLButtonElement
  favoriteCurrentHost: HTMLSpanElement

  nowPlayingSection: HTMLElement
  nowPlayingTarget: HTMLElement
  nowPlayingCloseButton: HTMLButtonElement
  nowPlayingCoverImage: HTMLImageElement
  nowPlayingTitle: HTMLHeadingElement
  nowPlayingArtist: HTMLElement
  nowPlayingAlbum: HTMLButtonElement
  nowPlayingQuality: HTMLParagraphElement
  nowPlayingInfoButton: HTMLButtonElement
  lyricSourceMenu: HTMLDivElement
  translationToggle: HTMLDivElement
  lyricsStatus: HTMLParagraphElement
  lyricScroll: HTMLDivElement
  lyricLines: HTMLDivElement

  queuePanel: HTMLElement
  queueScroll: HTMLDivElement
  queueContextLabel: HTMLElement
  queueSummaryLabel: HTMLElement
  queueClearButton: HTMLButtonElement
  queueSaveButton: HTMLButtonElement
  queueCloseButton: HTMLButtonElement
  toastRegion: HTMLDivElement
}

function getElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id)
  if (!element) throw new Error(`Missing element #${id}`)
  return element as T
}

/** Looks up every required element once and fails early when markup is missing. */
export function getAppElements(): AppElements {
  return {
    audio: getElement<HTMLAudioElement>('audio'),

    appMenuButton: getElement<HTMLButtonElement>('app-menu-button'),
    statusLabel: getElement<HTMLSpanElement>('status'),
    statusFolderLabel: getElement<HTMLSpanElement>('status-folder'),
    statusStatsLabel: getElement<HTMLSpanElement>('status-stats'),
    progressLabel: getElement<HTMLSpanElement>('scan-progress'),
    backButton: getElement<HTMLButtonElement>('nav-back'),
    forwardButton: getElement<HTMLButtonElement>('nav-forward'),
    searchInput: getElement<HTMLInputElement>('search'),

    collectionHeader: getElement<HTMLElement>('collection-header'),
    collectionEyebrow: getElement<HTMLSpanElement>('collection-eyebrow'),
    collectionTitle: getElement<HTMLHeadingElement>('collection-title'),
    sortButton: getElement<HTMLButtonElement>('sort-button'),

    sidebarRoot: getElement<HTMLElement>('sidebar'),
    sidebarNav: getElement<HTMLElement>('sidebar-nav'),
    sidebarResizer: getElement<HTMLElement>('sidebar-resizer'),
    appShell: getElement<HTMLElement>('app-shell'),

    gridView: getElement<HTMLElement>('grid-view'),
    detailView: getElement<HTMLElement>('detail-view'),
    artistsView: getElement<HTMLElement>('artists-view'),
    tracksView: getElement<HTMLElement>('tracks-view'),
    favoritesView: getElement<HTMLElement>('favorites-view'),
    artistDetailView: getElement<HTMLElement>('artist-detail-view'),
    playlistDetailView: getElement<HTMLElement>('playlist-view'),
    albumGrid: getElement<HTMLDivElement>('album-grid'),
    emptyState: getElement<HTMLParagraphElement>('empty-state'),

    artistList: getElement<HTMLUListElement>('artist-list'),
    artistsEmpty: getElement<HTMLParagraphElement>('artists-empty'),
    trackScroll: getElement<HTMLDivElement>('track-scroll'),
    tracksEmpty: getElement<HTMLParagraphElement>('tracks-empty'),

    favoritesScroll: getElement<HTMLDivElement>('favorites-scroll'),
    favoritesEmpty: getElement<HTMLParagraphElement>('favorites-empty'),
    favoritesStatus: getElement<HTMLParagraphElement>('favorites-status'),
    favoritesWhyButton: getElement<HTMLButtonElement>('favorites-why'),
    favoritesPlayButton: getElement<HTMLButtonElement>('favorites-play'),
    favoritesShuffleButton: getElement<HTMLButtonElement>('favorites-shuffle'),
    favoritesMissing: getElement<HTMLElement>('favorites-missing'),
    favoritesMissingToggle: getElement<HTMLButtonElement>('favorites-missing-toggle'),
    favoritesMissingBody: getElement<HTMLElement>('favorites-missing-body'),
    favoritesMissingList: getElement<HTMLUListElement>('favorites-missing-list'),
    favoritesRemoveMissingButton: getElement<HTMLButtonElement>('favorites-remove-missing'),

    recentView: getElement<HTMLElement>('recent-view'),
    recentScroll: getElement<HTMLDivElement>('recent-scroll'),
    recentEmpty: getElement<HTMLDivElement>('recent-empty'),
    recentEmptyBody: getElement<HTMLParagraphElement>('recent-empty-body'),
    recentEmptyMeta: getElement<HTMLParagraphElement>('recent-empty-meta'),
    recentStatus: getElement<HTMLParagraphElement>('recent-status'),
    recentWhyButton: getElement<HTMLButtonElement>('recent-why'),
    recentPlayButton: getElement<HTMLButtonElement>('recent-play'),
    recentShuffleButton: getElement<HTMLButtonElement>('recent-shuffle'),
    recentRecordButton: getElement<HTMLButtonElement>('recent-record'),
    recentClearButton: getElement<HTMLButtonElement>('recent-clear'),
    recentStartButton: getElement<HTMLButtonElement>('recent-start'),

    detailCoverImage: getElement<HTMLImageElement>('detail-cover'),
    detailTitle: getElement<HTMLHeadingElement>('detail-title'),
    detailArtist: getElement<HTMLParagraphElement>('detail-artist'),
    detailYear: getElement<HTMLParagraphElement>('detail-year'),
    detailQuality: getElement<HTMLParagraphElement>('detail-quality'),
    detailInfo: getElement<HTMLElement>('detail-info'),
    detailReleaseDate: getElement<HTMLParagraphElement>('detail-release-date'),
    detailCopyright: getElement<HTMLElement>('detail-copyright'),
    detailInfoList: getElement<HTMLDListElement>('detail-info-list'),
    albumPlayButton: getElement<HTMLButtonElement>('album-play'),
    albumShuffleButton: getElement<HTMLButtonElement>('album-shuffle'),
    trackList: getElement<HTMLOListElement>('track-list'),

    artistNameLabel: getElement<HTMLHeadingElement>('artist-name'),
    artistMetaLabel: getElement<HTMLParagraphElement>('artist-meta'),
    artistPlayButton: getElement<HTMLButtonElement>('artist-play'),
    artistShuffleButton: getElement<HTMLButtonElement>('artist-shuffle'),
    artistAlbumGrid: getElement<HTMLDivElement>('artist-album-grid'),

    playlistCoverImage: getElement<HTMLImageElement>('playlist-cover'),
    playlistCoverButton: getElement<HTMLButtonElement>('playlist-cover-button'),
    playlistNameButton: getElement<HTMLButtonElement>('playlist-name'),
    playlistNameInput: getElement<HTMLInputElement>('playlist-name-input'),
    playlistSummary: getElement<HTMLParagraphElement>('playlist-summary'),
    playlistStatus: getElement<HTMLParagraphElement>('playlist-status'),
    playlistWhyButton: getElement<HTMLButtonElement>('playlist-why'),
    playlistPlayButton: getElement<HTMLButtonElement>('playlist-play'),
    playlistShuffleButton: getElement<HTMLButtonElement>('playlist-shuffle'),
    playlistMoreButton: getElement<HTMLButtonElement>('playlist-more'),
    playlistReadOnly: getElement<HTMLParagraphElement>('playlist-readonly'),
    playlistScroll: getElement<HTMLDivElement>('playlist-scroll'),
    playlistEmpty: getElement<HTMLParagraphElement>('playlist-empty'),

    shuffleButton: getElement<HTMLButtonElement>('shuffle'),
    previousButton: getElement<HTMLButtonElement>('previous'),
    playPauseButton: getElement<HTMLButtonElement>('play-pause'),
    nextButton: getElement<HTMLButtonElement>('next'),
    repeatButton: getElement<HTMLButtonElement>('repeat'),
    queueToggleButton: getElement<HTMLButtonElement>('queue-toggle'),
    currentTimeLabel: getElement<HTMLSpanElement>('current-time'),
    seekBar: getElement<HTMLInputElement>('seek'),
    durationLabel: getElement<HTMLSpanElement>('duration'),
    volumeSlider: getElement<HTMLInputElement>('volume'),
    nowCoverImage: getElement<HTMLImageElement>('now-cover'),
    nowTitle: getElement<HTMLButtonElement>('now-title'),
    nowArtist: getElement<HTMLElement>('now-artist'),
    nowExpandButton: getElement<HTMLButtonElement>('now-expand'),
    favoriteCurrentHost: getElement<HTMLSpanElement>('favorite-current-host'),

    nowPlayingSection: getElement<HTMLElement>('now-playing-view'),
    nowPlayingTarget: getElement<HTMLElement>('now-playing'),
    nowPlayingCloseButton: getElement<HTMLButtonElement>('now-playing-close'),
    nowPlayingCoverImage: getElement<HTMLImageElement>('now-playing-cover'),
    nowPlayingTitle: getElement<HTMLHeadingElement>('now-playing-title'),
    nowPlayingArtist: getElement<HTMLElement>('now-playing-artist'),
    nowPlayingAlbum: getElement<HTMLButtonElement>('now-playing-album'),
    nowPlayingQuality: getElement<HTMLParagraphElement>('now-playing-quality'),
    nowPlayingInfoButton: getElement<HTMLButtonElement>('now-playing-info'),
    lyricSourceMenu: getElement<HTMLDivElement>('lyric-source-menu'),
    translationToggle: getElement<HTMLDivElement>('translation-toggle'),
    lyricsStatus: getElement<HTMLParagraphElement>('lyrics-status'),
    lyricScroll: getElement<HTMLDivElement>('lyric-scroll'),
    lyricLines: getElement<HTMLDivElement>('lyric-lines'),

    queuePanel: getElement<HTMLElement>('queue-panel'),
    queueScroll: getElement<HTMLDivElement>('queue-scroll'),
    queueContextLabel: getElement<HTMLElement>('queue-context'),
    queueSummaryLabel: getElement<HTMLElement>('queue-summary'),
    queueClearButton: getElement<HTMLButtonElement>('queue-clear'),
    queueSaveButton: getElement<HTMLButtonElement>('queue-save'),
    queueCloseButton: getElement<HTMLButtonElement>('queue-close'),
    toastRegion: getElement<HTMLDivElement>('toast-region')
  }
}
