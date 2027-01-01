/**
 * logic.md 7.10 YD / PH: what a coach is told about his own side while the
 * match runs: the idea his team is playing (YD), the shout and the formation
 * in force, and, after he changed something, what is changing and what the
 * minutes after it looked like beside the minutes before (PH).
 *
 * This reads finished frames only. The engine never reads it back, so it has
 * no place in the snapshot: it lives in the match's runtime state (Redis) and
 * goes to one coach, never to the match room.
 */
import { shouldFreezeMatchClock } from "./match-clock.util";
import type { MatchCommand, MatchCommandSide } from "./match-commands.util";
import { MATCH_ACTIVE_DURATION_MS } from "./match-flow.util";
import type { MatchShoutKind } from "./match-shout.util";
import type { TeamIdeaKind } from "./match-team-read.util";
import type { MatchRenderPlayer, MatchSnapshot } from "./match-types";

const MINUTE_MS = MATCH_ACTIVE_DURATION_MS / 90;

export const COACH_VIEW_BALANCE = Object.freeze({
  /** YD2: frames in a row the same idea must have been on before the coach reads it. */
  ideaSettleFrames: 3,
  /** YD2: frames a line stays up before another may take its place. */
  ideaHoldFrames: 8,
  /** YD3: frames without the ball after which the line goes. */
  ideaLostFrames: 5,
  /** PH2: match minutes (of live play) compared, before and after, and the fewest worth comparing. */
  reviewMinutes: 10,
  reviewLeastMinutes: 5,
  /**
   * PH3: how far apart two neighbouring ten-minute windows of a match lie when
   * nobody changes anything (standard deviation over 560 pairs of windows,
   * scripts/sim-coach.js --review 1); shorter windows differ more (by the square root).
   */
  noise: Object.freeze({ possession: 0.21, territory: 0.275, shots: 1.58 }),
  /**
   * PH3: said to be better or worse only beyond this many of those deviations.
   * At 2 about one match stretch in ten would be called so by chance alone
   * (the counts go together, so a sum of them spreads more than one).
   */
  claimFrom: 2,
});

export type CoachIdea = { kind: TeamIdeaKind; flank: -1 | 0 | 1 };

/** What a change of tactics does to the team, in the engine's own numbers. */
export type CoachChangeEffect = {
  key: "line" | "press" | "risk" | "tempo" | "direct" | "width" | "box" | "compact";
  direction: 1 | -1;
};

export type CoachReviewWindow = {
  /** 0–1, of the ball in play. */
  possession: number;
  /** 0–1: share of the time the ball was in the half the side attacks. */
  territory: number;
  shots: number;
  shotsAgainst: number;
};

export type CoachReview = {
  /** The command's id. */
  id: string | null;
  type: "tactics" | "formation" | "shout";
  /** What was changed. */
  effects?: CoachChangeEffect[];
  formation?: { from: number | null; to: number };
  shout?: MatchShoutKind;
  frameId: number;
  clockLabel: string;
  status: "running" | "done";
  /** Minutes compared on each side of the change. */
  minutes: number;
  before: CoachReviewWindow | null;
  after: CoachReviewWindow | null;
  /** Of `status: "done"`: what the two windows show. Never a claim about the cause. */
  verdict?: "better" | "worse" | "unclear";
  /** Why it is unclear: too little play on one side of the change, or no clear difference. */
  reason?: "short" | "close";
};

/**
 * Cumulative counts after a frame, kept as a row because there is one per
 * frame: live ms, ms with the ball in the away half, then possession ms and
 * shots of home and away.
 */
type CountRow = [
  liveMs: number,
  awayHalfMs: number,
  homeMs: number,
  awayMs: number,
  homeShots: number,
  awayShots: number,
];

type SideView = {
  shown: (CoachIdea & { frameId: number }) | null;
  candidate: (CoachIdea & { frames: number }) | null;
  /** Frames in a row without the ball. */
  lostFrames: number;
  review: CoachReview | null;
  /** Live ms at which the change under review was made. */
  reviewFromMs?: number;
};

export type MatchCoachView = { rows: CountRow[] } & Record<MatchCommandSide, SideView>;

const SIDES: readonly MatchCommandSide[] = ["home", "away"];
const emptySide = (): SideView => ({ shown: null, candidate: null, lostFrames: 0, review: null });

export function createCoachView(): MatchCoachView {
  return { rows: [[0, 0, 0, 0, 0, 0]], home: emptySide(), away: emptySide() };
}

const sameIdea = (left: CoachIdea | null, right: CoachIdea | null) =>
  left?.kind === right?.kind && left?.flank === right?.flank;

/** YD1: the idea the side with the ball is playing in this frame, or null. */
function readIdea(snapshot: MatchSnapshot, side: MatchCommandSide): CoachIdea | null {
  const players = side === "home" ? snapshot.homePlayers : snapshot.awayPlayers;
  const idea = players.find((player) => player.attackingIntent?.teamIdea)?.attackingIntent?.teamIdea;
  return idea ? { kind: idea.kind, flank: idea.flank } : null;
}

/** YD2–YD3: the line changes only when an idea has settled, and not before it could be read. */
function advanceIdea(view: SideView, snapshot: MatchSnapshot, side: MatchCommandSide): SideView {
  const balance = COACH_VIEW_BALANCE;
  if (snapshot.possession !== side) {
    const lostFrames = view.lostFrames + 1;
    return {
      ...view,
      lostFrames,
      candidate: null,
      shown: lostFrames >= balance.ideaLostFrames ? null : view.shown,
    };
  }
  const idea = readIdea(snapshot, side);
  // A dead ball has no idea of its own: the last one stands.
  if (!idea) return { ...view, lostFrames: 0 };
  const candidate = {
    ...idea,
    frames: sameIdea(view.candidate, idea) ? Number(view.candidate?.frames) + 1 : 1,
  };
  const readable = !view.shown || snapshot.frameId - view.shown.frameId >= balance.ideaHoldFrames;
  const changes =
    !sameIdea(view.shown, idea) && candidate.frames >= balance.ideaSettleFrames && readable;
  return {
    ...view,
    lostFrames: 0,
    candidate,
    shown: changes ? { ...idea, frameId: snapshot.frameId } : view.shown,
  };
}

function addRow(rows: CountRow[], snapshot: MatchSnapshot): CountRow[] {
  const last = rows[rows.length - 1];
  const live =
    snapshot.matchStep === "play" && !shouldFreezeMatchClock(snapshot.highlight?.event ?? null);
  const ms = live ? Math.max(0, Number(snapshot.durationMs) || 0) : 0;
  const stats = snapshot.matchStats;
  return [
    ...rows,
    [
      last[0] + ms,
      last[1] + (snapshot.ball.y < 50 ? ms : 0),
      Number(stats?.home.possessionMs ?? 0),
      Number(stats?.away.possessionMs ?? 0),
      Number(stats?.home.shots ?? 0),
      Number(stats?.away.shots ?? 0),
    ],
  ];
}

/** The first row at or after this moment. */
function rowAt(rows: readonly CountRow[], ms: number): CountRow {
  return rows.find((row) => row[0] >= ms) ?? rows[rows.length - 1];
}

/** PH2: what the side did between two rows. Home attacks the half of y < 50, which is the away half. */
function readWindow(from: CountRow, to: CountRow, side: MatchCommandSide): CoachReviewWindow {
  const live = Math.max(1, to[0] - from[0]);
  const ball = Math.max(1, to[2] - from[2] + to[3] - from[3]);
  const awayHalf = (to[1] - from[1]) / live;
  const home = side === "home";
  const shots = [to[4] - from[4], to[5] - from[5]];
  return {
    possession: Number(((home ? to[2] - from[2] : to[3] - from[3]) / ball).toFixed(3)),
    territory: Number((home ? awayHalf : 1 - awayHalf).toFixed(3)),
    shots: home ? shots[0] : shots[1],
    shotsAgainst: home ? shots[1] : shots[0],
  };
}

/** PH3: what each change is for: how much every count weighs in "better". */
const REVIEW_WEIGHTS: Record<
  CoachReview["type"] | MatchShoutKind,
  { possession: number; territory: number; shots: number }
> = {
  tactics: { possession: 0.5, territory: 1, shots: 1 },
  formation: { possession: 0.5, territory: 1, shots: 1 },
  shout: { possession: 1, territory: 1, shots: 1 },
  push_up: { possession: 0, territory: 1, shots: 0.7 },
  keep_ball: { possession: 1, territory: 0, shots: 0 },
  press_now: { possession: 1, territory: 1, shots: 0 },
};

/**
 * PH3: the difference between the windows in deviations of ordinary play.
 * Two windows of a match in which nothing was changed differ too; only a
 * difference that is rare among those is called one.
 */
export function judgeReview(
  before: CoachReviewWindow,
  after: CoachReviewWindow,
  minutes: number,
  purpose: keyof typeof REVIEW_WEIGHTS,
): { verdict: "better" | "worse" | "unclear"; score: number } {
  const balance = COACH_VIEW_BALANCE;
  const weights = REVIEW_WEIGHTS[purpose];
  const scale = Math.sqrt(balance.reviewMinutes / Math.max(1, minutes));
  const parts = [
    [weights.possession, (after.possession - before.possession) / (balance.noise.possession * scale)],
    [weights.territory, (after.territory - before.territory) / (balance.noise.territory * scale)],
    [
      weights.shots,
      (after.shots - after.shotsAgainst - (before.shots - before.shotsAgainst)) /
        // (Counts grow with the time; the share of chance in them does not.)
        (balance.noise.shots / scale),
    ],
  ];
  const size = Math.sqrt(parts.reduce((sum, [weight]) => sum + weight ** 2, 0)) || 1;
  const score = parts.reduce((sum, [weight, value]) => sum + weight * value, 0) / size;
  return {
    score: Number(score.toFixed(3)),
    verdict: score >= balance.claimFrom ? "better" : score <= -balance.claimFrom ? "worse" : "unclear",
  };
}

/** PH1: the largest differences between two sets of tactics, in the order of their size. */
export function describeTacticsChange(
  before: readonly MatchRenderPlayer[],
  after: readonly MatchRenderPlayer[],
): CoachChangeEffect[] {
  const read = (lineup: readonly MatchRenderPlayer[]) => {
    const player = lineup.find((item) => item.teamTactics && item.defensiveTactics);
    const attack = player?.teamTactics;
    const defence = player?.defensiveTactics;
    return {
      line: defence?.defensiveLine,
      press: defence?.pressingIntensity,
      risk: attack?.risk,
      tempo: attack?.tempo,
      direct: attack?.directness,
      width: attack?.width,
      box: attack?.playersInBox,
      compact: defence?.compactness,
    };
  };
  const from = read(before);
  const to = read(after);
  return (Object.keys(from) as Array<CoachChangeEffect["key"]>)
    .map((key) => ({ key, change: Number(to[key] ?? 0) - Number(from[key] ?? 0) }))
    .filter((item) => Math.abs(item.change) >= 0.05)
    .sort((left, right) => Math.abs(right.change) - Math.abs(left.change))
    .slice(0, 3)
    .map(({ key, change }) => ({ key, direction: change > 0 ? 1 : -1 }));
}

/** PH1: what an applied command changes, or null when there is nothing to watch. */
function openReview(
  command: MatchCommand,
  input: CoachViewInput,
  rows: readonly CountRow[],
): CoachReview | null {
  const common = {
    id: command.id ?? null,
    frameId: command.frameId,
    clockLabel: input.snapshot.clockLabel,
    status: "running" as const,
    minutes: 0,
    before: null,
    after: null,
  };
  let review: CoachReview;
  if (command.type === "shout") {
    review = { ...common, type: "shout", shout: command.payload.shout };
  } else if (command.type === "formation") {
    const from =
      input.before.coachOrders?.[command.side]?.formation?.formation ??
      command.payload.startFormation;
    review = { ...common, type: "formation", formation: { from, to: command.payload.formation } };
  } else if (command.type === "tactics") {
    const key = command.side === "home" ? "homeLineup" : "awayLineup";
    const effects = describeTacticsChange(input.before[key], input.after[key]);
    if (!effects.length) return null;
    review = { ...common, type: "tactics", effects };
  } else {
    return null;
  }
  // PH2: as long before the change as will be looked at after it; less at the start of a match.
  const now = rows[rows.length - 1];
  const minutes = Math.min(
    COACH_VIEW_BALANCE.reviewMinutes,
    Math.floor((now[0] - rows[0][0]) / MINUTE_MS),
  );
  const enough = minutes >= COACH_VIEW_BALANCE.reviewLeastMinutes;
  return {
    ...review,
    minutes: enough ? minutes : COACH_VIEW_BALANCE.reviewLeastMinutes,
    before: enough ? readWindow(rowAt(rows, now[0] - minutes * MINUTE_MS), now, command.side) : null,
  };
}

/** PH2–PH4: the review is closed when as much has been played after the change as before it. */
function settleReview(
  view: SideView,
  rows: readonly CountRow[],
  side: MatchCommandSide,
  isLast: boolean,
): SideView {
  const review = view.review;
  if (!review || review.status === "done" || view.reviewFromMs === undefined) return view;
  const balance = COACH_VIEW_BALANCE;
  const now = rows[rows.length - 1];
  const played = (now[0] - view.reviewFromMs) / MINUTE_MS;
  if (played < review.minutes && !isLast) return view;
  const minutes = Math.min(review.minutes, Math.floor(played));
  const change = rowAt(rows, view.reviewFromMs);
  const after = readWindow(change, now, side);
  const { reviewFromMs: _from, ...rest } = view;
  const close = (result: Partial<CoachReview>): SideView => ({
    ...rest,
    review: { ...review, status: "done", minutes: Math.max(1, minutes), after, ...result },
  });
  if (!review.before || minutes < balance.reviewLeastMinutes) {
    return close({ verdict: "unclear", reason: "short" });
  }
  // The whistle came first: the window before is cut to the same length.
  const before =
    minutes < review.minutes
      ? readWindow(rowAt(rows, view.reviewFromMs - minutes * MINUTE_MS), change, side)
      : review.before;
  const { verdict } = judgeReview(before, after, minutes, review.shout ?? review.type);
  return close({ before, verdict, ...(verdict === "unclear" ? { reason: "close" as const } : {}) });
}

type ViewLineups = {
  homeLineup: readonly MatchRenderPlayer[];
  awayLineup: readonly MatchRenderPlayer[];
  coachOrders?: MatchSnapshot["coachOrders"] | null;
};

export type CoachViewInput = {
  snapshot: MatchSnapshot;
  /** The commands applied in this frame, and the lineups before and after them. */
  commands: readonly MatchCommand[];
  before: ViewLineups;
  after: ViewLineups;
};

/** One frame on. Pure; the same frames and commands always tell the same. */
export function advanceCoachView(
  previous: MatchCoachView | null | undefined,
  input: CoachViewInput,
): MatchCoachView {
  const view = previous ?? createCoachView();
  const { snapshot } = input;
  const sides = { home: view.home, away: view.away };
  for (const command of input.commands) {
    const review = openReview(command, input, view.rows);
    // PH5: the last change is the one that is looked at.
    if (review) {
      sides[command.side] = {
        ...sides[command.side],
        review,
        reviewFromMs: view.rows[view.rows.length - 1][0],
      };
    }
  }
  const rows = addRow(view.rows, snapshot);
  const isLast = snapshot.phase === "full_time";
  for (const side of SIDES) {
    sides[side] = settleReview(advanceIdea(sides[side], snapshot, side), rows, side, isLast);
  }
  // Nothing older than the window before the change (or before now) is looked at again.
  const now = rows[rows.length - 1][0];
  const oldest =
    Math.min(now, sides.home.reviewFromMs ?? now, sides.away.reviewFromMs ?? now) -
    COACH_VIEW_BALANCE.reviewMinutes * MINUTE_MS;
  const firstKept = Math.max(0, rows.findIndex((row) => row[0] >= oldest) - 1);
  return { rows: rows.slice(firstKept), ...sides };
}

/** What one coach receives about his own side (socket `match:coach`, `coach` of GET /matches/:id). */
export type CoachSideReport = {
  side: MatchCommandSide;
  /** ETeamFormation played now; null when it is not known. */
  formation: number | null;
  idea: CoachIdea | null;
  shout: { kind: MatchShoutKind; fromFrame: number; untilFrame: number } | null;
  /** The first frame in which the next shout is accepted; null: at once. */
  shoutReadyFrame: number | null;
  review: CoachReview | null;
};

export function readCoachReport(input: {
  view: MatchCoachView | null | undefined;
  side: MatchCommandSide;
  coachOrders: MatchSnapshot["coachOrders"] | null | undefined;
  startFormation: number | null;
  shoutReadyFrame: number | null;
}): CoachSideReport {
  const own = input.view?.[input.side];
  const orders = input.coachOrders?.[input.side];
  return {
    side: input.side,
    formation: orders?.formation?.formation ?? input.startFormation,
    idea: own?.shown ? { kind: own.shown.kind, flank: own.shown.flank } : null,
    shout: orders?.shout ?? null,
    shoutReadyFrame: input.shoutReadyFrame,
    review: own?.review ?? null,
  };
}
