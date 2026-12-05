/** Clamps a requested scroll offset to the real scroll range of a container. */
export function clampScrollTop(target: number, scrollHeight: number, clientHeight: number): number {
  if (
    !Number.isFinite(target) ||
    !Number.isFinite(scrollHeight) ||
    !Number.isFinite(clientHeight)
  ) {
    return 0
  }

  const max = Math.max(0, Math.max(0, scrollHeight) - Math.max(0, clientHeight))
  return Math.min(Math.max(0, target), max)
}
