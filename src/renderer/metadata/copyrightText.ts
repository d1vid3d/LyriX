/**
 * Normalizes the leading copyright notation used by some taggers.
 * Raw native tags are left untouched; this is display text only.
 */
export function normalizeCopyrightText(value: string | null): string | null {
  if (!value) return null
  const text = value.trim()
  if (!text) return null
  if (/^\(p\)/i.test(text)) return text.replace(/^\(p\)/i, '℗')
  if (/^\(c\)/i.test(text)) return text.replace(/^\(c\)/i, '©')
  return text
}
