/**
 * logic.md 25.57 TC2, TC5: the jump of the men who contest a lofted ball, as it
 * is drawn. It runs over two frames (up at the end of the flight, down after
 * the header), so it is timed on the clock, not on a frame.
 *
 * Plain logic, no React Native: apps/server/test/match-aerial-meet.test.js reads it.
 */
import type { MatchPitchPlayer } from '@/types';

/** From leaving the grass to the highest point, and as long down again (ms). */
export const JUMP_RISE_MS = 300;
/** The header is played this long after the next frame opens (ms): they are highest then. */
export const JUMP_PEAK_AFTER_MS = 60;

export type AerialJump = {
  playerIds: string[];
  /** When they are highest, on the clock the frames are drawn by (ms). */
  peakAt: number;
};

/** 0 on the grass, 1 at the highest point. */
export function getJumpShare(jump: AerialJump | null, now: number) {
  if (!jump) return 0;
  const away = (now - jump.peakAt) / JUMP_RISE_MS;
  return Math.max(0, 1 - away * away);
}

export function withAerialJump(players: MatchPitchPlayer[], jump: AerialJump | null, now: number) {
  const share = getJumpShare(jump, now);
  if (!jump || share <= 0) return players;
  return players.map((player) =>
    jump.playerIds.includes(String(player.id)) ? { ...player, jump: share } : player,
  );
}

/**
 * How high a lofted ball is (m), `share` of the way along: up to `peak`, then
 * down to `meets`, where it is headed or taken on the chest instead of landing.
 */
export function getMetFlightHeight(peak: number, meets: number, share: number) {
  const value = Math.min(1, Math.max(0, share));
  return peak * 4 * value * (1 - value) + meets * value;
}
