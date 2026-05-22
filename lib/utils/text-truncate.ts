/**
 * Trims to at most `maxChars` characters without breaking words when possible:
 * cuts at the last whitespace before the limit, then appends "...".
 * If the first word exceeds `maxChars`, hard-truncates at `maxChars` + "...".
 */
export function truncateWordAware(text: string, maxChars: number): string {
  const normalized = text.trim();
  if (normalized.length <= maxChars) {
    return normalized;
  }

  const slice = normalized.slice(0, maxChars);
  const lastSpace = slice.lastIndexOf(" ");
  if (lastSpace <= 0) {
    return `${normalized.slice(0, maxChars)}...`;
  }
  const wordBound = slice.slice(0, lastSpace).trimEnd();
  return wordBound.length > 0 ? `${wordBound}...` : `${normalized.slice(0, maxChars)}...`;
}

/** For tooltips: first `maxChars` with word-aware ellipsis (no forced "..." if short). */
export function truncateWordAwareWithEllipsis(
  text: string | null | undefined,
  maxChars: number,
): string {
  const raw = typeof text === "string" ? text.trim() : "";
  if (raw.length === 0) return "—";
  if (raw.length <= maxChars) return raw;
  return truncateWordAware(raw, maxChars);
}
