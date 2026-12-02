import type { RoomState } from './types';

/** Saves from before `revealed` only have `reviewIndex`: every card up to it was shown. */
export function migrateRoom(s: RoomState): RoomState {
  const legacy = s as RoomState & { reviewIndex?: number };
  if (Array.isArray(s.revealed) && typeof s.reviewCurrent === 'string') return s;
  const order = Array.isArray(s.reviewOrder) ? s.reviewOrder : [];
  const revealed = Array.isArray(s.revealed) ? s.revealed : order.slice(0, (legacy.reviewIndex ?? 0) + 1);
  const { reviewIndex: _, ...rest } = legacy;
  return { ...rest, reviewOrder: order, revealed, reviewCurrent: revealed.at(-1) ?? '' };
}

/** Drops ids of cards that no longer exist; the spotlight falls back to the last revealed card. */
export function pruneReview(s: RoomState) {
  const ids = new Set(s.cards.map((c) => c.id));
  s.revealed = s.revealed.filter((id) => ids.has(id));
  if (!s.revealed.includes(s.reviewCurrent)) s.reviewCurrent = s.revealed.at(-1) ?? '';
}

/** Reveals `id` to everyone and puts it in the spotlight. Returns false when nothing changes. */
export function showCard(s: RoomState, id: unknown): boolean {
  if (s.phase !== 'review' || typeof id !== 'string' || !s.reviewOrder.includes(id) || !s.cards.some((c) => c.id === id)) return false;
  if (s.reviewCurrent === id && s.revealed.includes(id)) return false;
  if (!s.revealed.includes(id)) s.revealed.push(id);
  s.reviewCurrent = id;
  return true;
}

/** Forward through what was already shown, then the next hidden card in the default order. */
export function nextCard(s: RoomState): string | undefined {
  const at = s.revealed.indexOf(s.reviewCurrent);
  if (at >= 0 && at < s.revealed.length - 1) return s.revealed[at + 1];
  const shown = new Set(s.revealed);
  return s.reviewOrder.find((id) => !shown.has(id));
}

export function prevCard(s: RoomState): string | undefined {
  const at = s.revealed.indexOf(s.reviewCurrent);
  return at > 0 ? s.revealed[at - 1] : undefined;
}
