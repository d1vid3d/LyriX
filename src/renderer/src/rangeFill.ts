/** Percentage of a range input that should read as filled. */
export function rangeFillPercent(value: number, max: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) return 0
  return Math.min(100, Math.max(0, (value / max) * 100))
}

/** Paints the CSS-only seek/volume pill behind the real range input. */
export function syncRangeFill(input: HTMLInputElement): void {
  const percent = rangeFillPercent(Number(input.value), Number(input.max))
  input.style.setProperty('--fill', `${percent}%`)
}
