/**
 * Which sound a match frame makes, when and how loud (logic.md 21.4
 * TD21–TD25). The files are made by scripts/make-whistles.mjs and
 * scripts/make-match-sounds.mjs; useMatchSounds.ts plays them.
 *
 * Plain logic, no React Native: apps/server/test/match-viewing-mobile.test.js reads it.
 */
import type { MatchSnapshot } from '@/types';
import { getWhistleShare } from './frameTiming';
import { MATCH_EVENT, STOPPAGE_EVENTS, WHISTLED_RESTARTS } from './matchEvents';
import { isDrivenShot, isShotFrame } from './playCues';

/** The sounds that are played once; the crowd is a loop of its own. */
export const MATCH_SOUNDS = [
  'kickoff',
  'stoppage',
  'restart',
  'kickSoft',
  'kickFirm',
  'kickHard',
  'gasp',
  'cheer',
  'skill',
] as const;

export type MatchSoundId = (typeof MATCH_SOUNDS)[number];

export type SoundPlay = { sound: MatchSoundId; volume: number };

/** When in the frame: this share of the frame's own time, or of the ball's way. */
type SoundCue = SoundPlay & {
  clock: 'frame' | 'ball';
  at: number;
  /** The frame was over before its moment came: it is still played, at once. */
  must?: boolean;
};

export const SOUND_RULES = Object.freeze({
  /**
   * logic.md 25.9 T11: the restart whistle sounds this long before the set-up
   * frame ends: players stand still, the whistle, a short gap, then the kick.
   */
  restartWhistleLeadMs: 700,
  /** TD22: a pass is soft up to here and firm from there on (metres). */
  softPassMeters: 12,
  firmPassMeters: 26,
  /** TD24: the stand of the other side is not as loud. */
  otherSideCheer: 0.6,
  /** TD23: the shortest time between two of a kind (ms of the phone's clock), at x2 as well. */
  gapMs: {
    kickoff: 1500,
    stoppage: 400,
    restart: 400,
    kickSoft: 120,
    kickFirm: 120,
    kickHard: 120,
    gasp: 1200,
    cheer: 3000,
    skill: 500,
  } satisfies Record<MatchSoundId, number>,
  /** TD24: how loud the crowd is: play far from goal, near it, in the box, and the match not on. */
  crowd: { quiet: 0.35, near: 0.6, box: 1, rest: 0.25 },
});

/** More missing frames than this: the screen jumps, and a jump makes no sound. */
const MAX_FRAME_GAP = 3;

const KICKED_RESTARTS: ReadonlySet<number> = new Set([
  MATCH_EVENT.FREE_KICK,
  MATCH_EVENT.CORNER_KICK,
  MATCH_EVENT.GOAL_KICK,
  MATCH_EVENT.PENALTY,
]);
const KICKS: ReadonlySet<MatchSoundId> = new Set(['kickSoft', 'kickFirm', 'kickHard']);

function frameIdOf(snapshot: MatchSnapshot) {
  return Number(snapshot.frameId ?? snapshot.tick ?? -1);
}

function eventOf(snapshot: MatchSnapshot) {
  return Number(snapshot.highlight?.event ?? -1);
}

function ballMetres(previous: MatchSnapshot, next: MatchSnapshot) {
  return Math.hypot((next.ball.x - previous.ball.x) * 0.68, (next.ball.y - previous.ball.y) * 1.05);
}

/** TD22: the kick that opens the ball's way in this frame, by how hard the ball is hit. */
function getKickCue(snapshot: MatchSnapshot, previous: MatchSnapshot): SoundCue | null {
  const highlight = snapshot.highlight;
  const at = { clock: 'ball', at: 0.01 } as const;
  if (isShotFrame(snapshot)) {
    if (highlight.skill || isDrivenShot(snapshot)) return { sound: 'kickHard', volume: 1, ...at };
    if (highlight.shotStyle === 'header' || highlight.shotHeight === 'chip') {
      return { sound: 'kickSoft', volume: 1, ...at };
    }
    return { sound: 'kickFirm', volume: 1, ...at };
  }
  const event = eventOf(snapshot);
  const isOnItsWay = !snapshot.ball.ownerPlayerId;
  // The set-up frame of a restart only places the ball; the kick has the run-up.
  if (KICKED_RESTARTS.has(event)) {
    return highlight.runUpMs && isOnItsWay ? { sound: 'kickFirm', volume: 1, ...at } : null;
  }
  if (event !== MATCH_EVENT.PASS || !isOnItsWay) return null;
  const metres = ballMetres(previous, snapshot);
  if (metres >= SOUND_RULES.firmPassMeters) return { sound: 'kickFirm', volume: 0.8, ...at };
  return { sound: 'kickSoft', volume: metres >= SOUND_RULES.softPassMeters ? 0.8 : 0.5, ...at };
}

/** logic.md 25.9 T9, T11; 25.39 OF3; 25.55: the whistles of a frame. */
function getWhistleCues(snapshot: MatchSnapshot, previous: MatchSnapshot | null): SoundCue[] {
  const cues: SoundCue[] = [];
  if (snapshot.highlight?.kickoffWhistle) {
    cues.push({ sound: 'kickoff', volume: 1, clock: 'frame', at: 0 });
  }
  if (!previous) return cues;
  const event = eventOf(snapshot);
  const previousEvent = eventOf(previous);
  // An offside is whistled when the offside player touches the ball, a foul when the two have met.
  const whistleShare = getWhistleShare(snapshot);
  // A free kick or penalty given for a foul has had its whistle already.
  const isFollowUp =
    (previousEvent === MATCH_EVENT.FOUL || previousEvent === MATCH_EVENT.OFFSIDE) && event !== MATCH_EVENT.FOUL;
  if (whistleShare > 0) {
    cues.push({ sound: 'stoppage', volume: 1, clock: 'frame', at: whistleShare, must: true });
  } else if (STOPPAGE_EVENTS.has(event) && !isFollowUp) {
    cues.push({ sound: 'stoppage', volume: 1, clock: 'frame', at: 0 });
  }
  const holdMs = Number(snapshot.highlight?.restartHoldMs ?? 0);
  const frameMs = Number(snapshot.durationMs ?? 0);
  if (WHISTLED_RESTARTS.has(event) && holdMs > 0 && frameMs > 0) {
    const at = Math.max(0, frameMs - Math.min(holdMs, SOUND_RULES.restartWhistleLeadMs)) / frameMs;
    cues.push({ sound: 'restart', volume: 1, clock: 'frame', at, must: true });
  }
  return cues;
}

/** Everything that is heard once in this frame. `ownSide` is the side the user coaches, null for none. */
export function getFrameSounds(
  snapshot: MatchSnapshot,
  previous: MatchSnapshot | null,
  ownSide: 'home' | 'away' | null,
): SoundCue[] {
  const cues = getWhistleCues(snapshot, previous);
  if (!previous) return cues;
  const highlight = snapshot.highlight;
  const skill = Number(highlight?.skill ?? 0);
  const goesOn =
    Number(previous.highlight?.skill ?? 0) === skill &&
    String(previous.highlight?.actorPlayerId ?? '') === String(highlight?.actorPlayerId ?? '');
  if (skill && !goesOn) cues.push({ sound: 'skill', volume: 1, clock: 'frame', at: 0 });
  const kick = getKickCue(snapshot, previous);
  if (kick) cues.push(kick);
  const event = eventOf(snapshot);
  if (event === MATCH_EVENT.GOAL) {
    const isTheirs = ownSide !== null && Boolean(highlight.teamSide) && highlight.teamSide !== ownSide;
    const volume = isTheirs ? SOUND_RULES.otherSideCheer : 1;
    cues.push({ sound: 'cheer', volume, clock: 'ball', at: 0.9, must: true });
  } else if (event === MATCH_EVENT.SHOOT) {
    cues.push({ sound: 'gasp', volume: 1, clock: 'ball', at: 0.85, must: true });
  } else if (event === MATCH_EVENT.GOALKEEPER_SAVE) {
    cues.push({ sound: 'gasp', volume: 0.7, clock: 'ball', at: 0.85, must: true });
  }
  return cues;
}

/** TD23: two of a kind do not follow each other too closely, whatever the speed; a cheer leaves no room for a gasp. */
export function createSoundGate() {
  const last = new Map<string, number>();
  return (sound: MatchSoundId, now: number) => {
    // The three kicks are one kind: a foot strikes once.
    const kind = KICKS.has(sound) ? 'kick' : sound;
    const gap = SOUND_RULES.gapMs[sound];
    if (now - (last.get(kind) ?? -Infinity) < gap) return false;
    if (sound === 'gasp' && now - (last.get('cheer') ?? -Infinity) < SOUND_RULES.gapMs.cheer) return false;
    last.set(kind, now);
    return true;
  };
}

/**
 * Follows the frames as they are drawn and says what to play. A frame is heard
 * once, however often it is drawn or sent; `now` is the phone's clock.
 */
export function createMatchSoundtrack() {
  const mayPlay = createSoundGate();
  let current: MatchSnapshot | null = null;
  let waiting: SoundCue[] = [];

  return (
    snapshot: MatchSnapshot,
    progress: { frame: number; ball: number },
    now: number,
    ownSide: 'home' | 'away' | null = null,
  ): SoundPlay[] => {
    const due: SoundCue[] = [];
    const step = current ? frameIdOf(snapshot) - frameIdOf(current) : 0;
    const sameRun = (current?.simulationRunId ?? null) === (snapshot.simulationRunId ?? null);
    if (!current || !sameRun || step !== 0) {
      const follows = current !== null && sameRun && step > 0 && step <= MAX_FRAME_GAP;
      if (follows) due.push(...waiting.filter((cue) => cue.must));
      waiting = getFrameSounds(snapshot, follows ? current : null, ownSide);
      current = snapshot;
    }
    const later: SoundCue[] = [];
    for (const cue of waiting) {
      (progress[cue.clock] >= cue.at ? due : later).push(cue);
    }
    waiting = later;
    return due
      .filter((cue) => mayPlay(cue.sound, now))
      .map(({ sound, volume }) => ({ sound, volume }));
  };
}

/** TD24: 0 to 1, how loud the crowd is for a ball here (engine coordinates) in this part of the match. */
export function getCrowdLevel(snapshot: MatchSnapshot, ballAt: { x: number; y: number }) {
  const levels = SOUND_RULES.crowd;
  const step = snapshot.matchStep ?? 'play';
  if (step === 'half_time' || step === 'full_time') return levels.rest;
  if (step === 'goal_celebration' || eventOf(snapshot) === MATCH_EVENT.GOAL) return levels.box;
  const toGoalLine = Math.min(ballAt.y, 100 - ballAt.y) - 4;
  const inBox = toGoalLine <= 15.8 && Math.abs(ballAt.x - 50) <= 29.7;
  if (inBox) return levels.box;
  // From the edge of the last third on it rises, without a step, to what the box takes over from.
  const share = Math.min(1, Math.max(0, (33 - toGoalLine) / (33 - 15.8)));
  return levels.quiet + (levels.near - levels.quiet) * share;
}

/** The crowd takes a moment to rise and longer to settle. */
export function followCrowdLevel(from: number, to: number, elapsedMs: number) {
  const pace = to > from ? 450 : 1400;
  return from + (to - from) * (1 - Math.exp(-Math.max(0, elapsedMs) / pace));
}
