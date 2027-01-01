/**
 * logic.md 7.10 YD / PH: what the server tells a coach about his own side in a
 * match (socket `match:coach`, `coach` of GET /matches/:id): the idea his team
 * is playing, his shout, his formation, and what his last change did.
 *
 * A message arrives with the frame it belongs to, which may still wait in the
 * queue: the screen shows the newest one whose frame has been drawn. Plain
 * TypeScript, covered by the server test coach-mobile.test.js.
 */
import type { TKey } from '../i18n/locales';

export const COACH_SHOUTS = ['push_up', 'keep_ball', 'press_now'] as const;
export type CoachShout = (typeof COACH_SHOUTS)[number];

/** The server's ETeamFormation numbers, by the name the app uses. */
export const COACH_FORMATIONS = ['4-4-2', '4-3-3', '3-5-2', '3-4-3', '4-5-1', '5-4-1'] as const;
export type CoachFormation = (typeof COACH_FORMATIONS)[number];

/** HH3: frames between two shouts of a side (SHOUT_BALANCE.cooldownFrames of the server). */
export const SHOUT_COOLDOWN_FRAMES = 80;
/** 90 minutes in 240 seconds of play, about 640 ms a frame. */
const FRAMES_PER_MINUTE = 4.2;
/** How long the bar says what was changed, and what came of it, before the idea is back. */
const CHANGE_TOLD_FRAMES = 14;
const RESULT_TOLD_FRAMES = 26;

const IDEA_KINDS = ['counter', 'overload_flank', 'switch', 'draw_out', 'attack_box', 'keep'] as const;
const EFFECT_KEYS = ['line', 'press', 'risk', 'tempo', 'direct', 'width', 'box', 'compact'] as const;

export type CoachIdea = { kind: (typeof IDEA_KINDS)[number]; flank: -1 | 0 | 1 };

export type CoachReviewWindow = {
  possession: number;
  territory: number;
  shots: number;
  shotsAgainst: number;
};

export type CoachReview = {
  id: string | null;
  type: 'tactics' | 'formation' | 'shout';
  effects: Array<{ key: (typeof EFFECT_KEYS)[number]; direction: 1 | -1 }>;
  formation: CoachFormation | null;
  shout: CoachShout | null;
  frameId: number;
  clockLabel: string;
  status: 'running' | 'done';
  minutes: number;
  before: CoachReviewWindow | null;
  after: CoachReviewWindow | null;
  verdict: 'better' | 'worse' | 'unclear' | null;
  reason: 'short' | 'close' | null;
};

export type CoachReport = {
  formation: CoachFormation | null;
  idea: CoachIdea | null;
  shout: { kind: CoachShout; untilFrame: number } | null;
  shoutReadyFrame: number | null;
  review: CoachReview | null;
};

type Raw = Record<string, unknown>;

function asRecord(value: unknown): Raw | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Raw) : null;
}

function oneOf<T extends string>(list: readonly T[], value: unknown): T | null {
  return list.includes(value as T) ? (value as T) : null;
}

function formationOf(value: unknown): CoachFormation | null {
  return COACH_FORMATIONS[Number(value) - 1] ?? null;
}

function windowOf(value: unknown): CoachReviewWindow | null {
  const raw = asRecord(value);
  if (!raw) return null;
  return {
    possession: Number(raw.possession) || 0,
    territory: Number(raw.territory) || 0,
    shots: Number(raw.shots) || 0,
    shotsAgainst: Number(raw.shotsAgainst) || 0,
  };
}

function reviewOf(value: unknown): CoachReview | null {
  const raw = asRecord(value);
  const type = oneOf(['tactics', 'formation', 'shout'] as const, raw?.type);
  if (!raw || !type) return null;
  const effects = (Array.isArray(raw.effects) ? raw.effects : []).flatMap((item: unknown) => {
    const effect = asRecord(item);
    const key = oneOf(EFFECT_KEYS, effect?.key);
    return key ? [{ key, direction: Number(effect?.direction) < 0 ? (-1 as const) : (1 as const) }] : [];
  });
  return {
    id: typeof raw.id === 'string' ? raw.id : null,
    type,
    effects,
    formation: formationOf(asRecord(raw.formation)?.to),
    shout: oneOf(COACH_SHOUTS, raw.shout),
    frameId: Number(raw.frameId) || 0,
    clockLabel: typeof raw.clockLabel === 'string' ? raw.clockLabel : '',
    status: raw.status === 'done' ? 'done' : 'running',
    minutes: Number(raw.minutes) || 0,
    before: windowOf(raw.before),
    after: windowOf(raw.after),
    verdict: oneOf(['better', 'worse', 'unclear'] as const, raw.verdict),
    reason: oneOf(['short', 'close'] as const, raw.reason),
  };
}

/** The server's message in the app's terms; null when there is none (nobody's coach, an older server). */
export function normalizeCoachReport(value: unknown): CoachReport | null {
  const raw = asRecord(value);
  if (!raw) return null;
  const idea = asRecord(raw.idea);
  const ideaKind = oneOf(IDEA_KINDS, idea?.kind);
  const shout = asRecord(raw.shout);
  const shoutKind = oneOf(COACH_SHOUTS, shout?.kind);
  return {
    formation: formationOf(raw.formation),
    idea: ideaKind ? { kind: ideaKind, flank: Math.sign(Number(idea?.flank) || 0) as -1 | 0 | 1 } : null,
    shout: shoutKind ? { kind: shoutKind, untilFrame: Number(shout?.untilFrame) || 0 } : null,
    shoutReadyFrame: raw.shoutReadyFrame == null ? null : Number(raw.shoutReadyFrame),
    review: reviewOf(raw.review),
  };
}

export type CoachEntry = {
  runId: string | null;
  frameId: number;
  report: CoachReport;
  /** The frame the review in it was first told to be done. */
  doneFrame: number | null;
};

/** Adds a message: one per frame, in the order of the frames, and only those of this run. */
export function addCoachEntry(
  entries: readonly CoachEntry[],
  entry: Omit<CoachEntry, 'doneFrame'>,
  shownFrame: number,
): CoachEntry[] {
  const own = entries.filter((item) => item.runId === entry.runId && item.frameId !== entry.frameId);
  const earlier = own.filter((item) => item.frameId < entry.frameId);
  const before = earlier[earlier.length - 1];
  const sameResult = before?.doneFrame != null && before.report.review?.id === entry.report.review?.id;
  const doneFrame =
    entry.report.review?.status === 'done' ? (sameResult ? before.doneFrame : entry.frameId) : null;
  const all = [...earlier, { ...entry, doneFrame }, ...own.filter((item) => item.frameId > entry.frameId)];
  // Everything older than the one on screen has had its turn.
  const shown = all.findLastIndex((item) => item.frameId <= shownFrame);
  return shown > 0 ? all.slice(shown) : all;
}

/** The message of the frame on screen. */
export function coachEntryAt(
  entries: readonly CoachEntry[],
  runId: string | null,
  frameId: number,
): CoachEntry | null {
  return entries.findLast((item) => item.runId === runId && item.frameId <= frameId) ?? null;
}

/** YD4: what the idea is called. */
export function ideaKey(idea: CoachIdea): TKey {
  if (idea.kind === 'overload_flank' || idea.kind === 'switch') {
    const side = idea.flank < 0 ? 'left' : idea.flank > 0 ? 'right' : null;
    return side ? `coach.idea.${idea.kind}.${side}` : 'coach.idea.keep';
  }
  return `coach.idea.${idea.kind}`;
}

/** Match minutes until the next shout is accepted, at least 1; 0 when it is now. */
export function shoutWaitMinutes(readyFrame: number | null, frameId: number): number {
  return readyFrame === null || readyFrame <= frameId
    ? 0
    : Math.max(1, Math.ceil((readyFrame - frameId) / FRAMES_PER_MINUTE));
}

/** What the bar says in this frame: the change just made, what came of the last one, or the idea. */
export function barSubject(entry: CoachEntry | null, frameId: number): 'change' | 'result' | 'idea' {
  const review = entry?.report.review;
  if (!entry || !review) return 'idea';
  if (entry.doneFrame !== null) {
    return frameId - entry.doneFrame < RESULT_TOLD_FRAMES ? 'result' : 'idea';
  }
  return review.status === 'running' && frameId - review.frameId < CHANGE_TOLD_FRAMES ? 'change' : 'idea';
}

/** The count a change is about, for the one line of the bar. */
export function mainFact(review: CoachReview): 'possession' | 'territory' {
  if (review.shout === 'push_up') return 'territory';
  if (review.shout) return 'possession';
  const move = (key: 'possession' | 'territory') =>
    Math.abs((review.after?.[key] ?? 0) - (review.before?.[key] ?? 0));
  return move('territory') > move('possession') ? 'territory' : 'possession';
}

export function percent(share: number): number {
  return Math.round(Math.min(1, Math.max(0, share)) * 100);
}
