export type IconName =
  | 'menu'
  | 'search'
  | 'chevron-left'
  | 'chevron-right'
  | 'chevron-up'
  | 'disc'
  | 'users'
  | 'note'
  | 'heart'
  | 'clock'
  | 'list'
  | 'plus'
  | 'upload'
  | 'sliders'
  | 'eraser'
  | 'close'
  | 'info'
  | 'more'
  | 'save'
  | 'copy'
  | 'check'
  | 'shuffle'
  | 'repeat'
  | 'skip-back'
  | 'skip-forward'
  | 'play'
  | 'pause'

/** Builds an inline icon that resolves against the shared symbol sprite in index.html. */
export function createIcon(name: IconName, className = 'icon'): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.classList.add(...className.split(' ').filter(Boolean))
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('focusable', 'false')

  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use')
  use.setAttribute('href', `#ui-${name}`)
  svg.append(use)
  return svg
}
