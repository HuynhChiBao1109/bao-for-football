/**
 * What gives a move away before the ball leaves (logic.md 21.4 TD11–TD13): the
 * leg swung back before a driven shot, a look up before a long pass. Derived
 * from the progress of the frame, like the other poses; nothing here is state.
 *
 * Plain logic, no React Native: apps/server/test/match-viewing-mobile.test.js reads it.
 */
import type { MatchPitchPlayer, MatchSnapshot, PlayerCue } from '@/types';
import { MATCH_EVENT } from './matchEvents';

export const PLAY_CUES = Object.freeze({
  /** TD11: the ball waits this long for the leg (ms of match time), and no more than this share of the flight. */
  swingMs: 140,
  swingMaxShare: 0.22,
  /** TD12: and this long for the look up. */
  lookMs: 160,
  lookMaxShare: 0.18,
  /** A pass is long from here (metres). */
  longPassMeters: 24,
  /** The follow-through of the leg, and the look, are seen this long after the kick (ms). */
  afterMs: 180,
});

export type PlayCueKind = PlayerCue['kind'];

const SHOT_EVENTS: ReadonlySet<number> = new Set([
  MATCH_EVENT.SHOOT,
  MATCH_EVENT.GOAL,
  MATCH_EVENT.GOALKEEPER_SAVE,
  MATCH_EVENT.BLOCK,
]);
const DRIVEN_STYLES: ReadonlySet<string> = new Set(['power', 'long_range']);
const LONG_STYLES: ReadonlySet<string> = new Set(['long', 'switch', 'lob']);

/** Metres along x and y from one pitch point to another. */
function metresTo(from: { x: number; y: number }, to: { x: number; y: number }) {
  return { x: (to.x - from.x) * 0.68, y: (to.y - from.y) * 1.05 };
}

export function isShotFrame(snapshot: MatchSnapshot) {
  return SHOT_EVENTS.has(Number(snapshot.highlight?.event ?? -1));
}

/** A shot hit hard with a full swing; one played with a skill has the skill's own charge. */
export function isDrivenShot(snapshot: MatchSnapshot) {
  return (
    isShotFrame(snapshot) &&
    !snapshot.highlight.skill &&
    DRIVEN_STYLES.has(String(snapshot.highlight.shotStyle ?? ''))
  );
}

/** Which cue opens this frame; null for an ordinary touch and for a set kick, which has its run-up (25.9 T12). */
export function getPlayCue(snapshot: MatchSnapshot, from: { x: number; y: number }): PlayCueKind | null {
  const highlight = snapshot.highlight;
  if (!highlight?.actorPlayerId || highlight.runUpMs || highlight.skill) return null;
  if (isDrivenShot(snapshot)) return 'swing';
  if (highlight.event !== MATCH_EVENT.PASS || snapshot.ball.ownerPlayerId) return null;
  if (!LONG_STYLES.has(String(highlight.passStyle ?? ''))) return null;
  const way = metresTo(from, snapshot.ball);
  return Math.hypot(way.x, way.y) >= PLAY_CUES.longPassMeters ? 'look' : null;
}

/** How long the ball waits for the cue (ms of match time); `flightMs` is the time it has in this frame. */
export function getCueLeadMs(cue: PlayCueKind | null, flightMs: number) {
  if (!cue) return 0;
  return cue === 'swing'
    ? Math.min(PLAY_CUES.swingMs, flightMs * PLAY_CUES.swingMaxShare)
    : Math.min(PLAY_CUES.lookMs, flightMs * PLAY_CUES.lookMaxShare);
}

/** The same players; while the cue lasts, the one who plays the ball carries it. */
export function withPlayCue(
  players: MatchPitchPlayer[],
  snapshot: MatchSnapshot,
  cue: PlayCueKind | null,
  from: { x: number; y: number },
  elapsedMs: number,
  leadMs: number,
): MatchPitchPlayer[] {
  if (!cue || leadMs <= 0 || elapsedMs >= leadMs + PLAY_CUES.afterMs) return players;
  const actorId = String(snapshot.highlight.actorPlayerId);
  if (!players.some((player) => String(player.id) === actorId)) return players;
  const way = metresTo(from, snapshot.ball);
  const length = Math.hypot(way.x, way.y) || 1;
  const phase = elapsedMs < leadMs ? elapsedMs / leadMs : 1 + (elapsedMs - leadMs) / PLAY_CUES.afterMs;
  const drawn: PlayerCue = { kind: cue, phase, x: way.x / length, y: way.y / length };
  return players.map((player) => (String(player.id) === actorId ? { ...player, cue: drawn } : player));
}

/**
 * How the cue is drawn at a phase, in widths of the shirt along the way of the
 * ball (negative: behind him), its turn off that way (degrees) and how clear it is.
 */
export function getCueDrawing(cue: Pick<PlayerCue, 'kind' | 'phase'>) {
  const phase = Math.min(2, Math.max(0, cue.phase));
  const fade = phase <= 1 ? Math.min(1, phase / 0.25) : Math.max(0, 2 - phase);
  if (cue.kind === 'look') {
    // The head comes up and round to where the ball will go, and stays on it.
    const turn = Math.min(1, phase / 0.8);
    return { along: 0.92, turn: -55 * (1 - turn) * (1 - turn), opacity: fade };
  }
  // Back until two thirds of the wait, then through the ball.
  const back = 0.66;
  const along =
    phase < back
      ? -0.74 * Math.sin((phase / back) * (Math.PI / 2))
      : phase < 1
        ? -0.74 + 1.24 * ((phase - back) / (1 - back)) ** 2
        : 0.5 + 0.3 * Math.min(1, (phase - 1) * 2);
  return { along, turn: 0, opacity: fade };
}
