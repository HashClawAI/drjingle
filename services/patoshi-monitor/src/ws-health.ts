export function wsFeedIsStale(
  connected: boolean,
  lastMessageAt: string | null,
  openedAt: string | null,
  nowMs: number,
  staleAfterMs: number,
  openGraceMs: number,
): boolean {
  if (!connected) return false;
  if (lastMessageAt) {
    return nowMs - Date.parse(lastMessageAt) > staleAfterMs;
  }
  if (openedAt) {
    return nowMs - Date.parse(openedAt) > openGraceMs;
  }
  return false;
}