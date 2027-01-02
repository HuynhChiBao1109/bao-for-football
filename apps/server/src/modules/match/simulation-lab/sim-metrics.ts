import { EPlayerSkill } from "../../player/enum/player-skill.enum";
import { EMatchEvent } from "../enums";
import { MatchRenderPlayer, MatchSnapshot } from "../match-simulation.util";
import { getSimRoleBucket, SimRoleBucket } from "./sim-roster";

/**
 * Football-sanity metrics for one simulated match, computed only from the
 * public snapshot stream (what the client sees), never from engine internals.
 */

const PITCH_WIDTH_M = 68;
const PITCH_LENGTH_M = 105;

const SHOT_EVENTS = new Set<EMatchEvent>([
  EMatchEvent.SHOOT,
  EMatchEvent.GOALKEEPER_SAVE,
  EMatchEvent.GOAL,
  EMatchEvent.BLOCK,
]);

export type SimMatchMetrics = {
  frames: number;
  endSecond: number;
  presentationMs: number;
  goals: number;
  homeGoals: number;
  awayGoals: number;
  shots: number;
  shotsOnTarget: number;
  passesAttempted: number;
  passesCompleted: number;
  interceptions: number;
  tackles: number;
  fouls: number;
  offsides: number;
  corners: number;
  saves: number;
  yellowCards: number;
  redCards: number;
  dribbles: number;
  homePossessionShare: number;
  /** Charge consumptions per skill (a skill fired), keyed by EPlayerSkill name. */
  skillActivations: Record<string, number>;
  /** Frames whose highlight was SKILL_USED. */
  skillUsedEvents: number;
  /** Shot origin distance to the goal centre, metres, per role bucket. */
  shotDistancesByRole: Partial<Record<SimRoleBucket, number[]>>;
  eventCounts: Record<string, number>;
  /**
   * Attack funnel (plan.md 1.0): open-play decisions of the ball carrier,
   * bucketed by the carrier's distance to the goal it attacks.
   */
  carrierDecisions: number;
  decisionsInBox: number;
  decisionsNearBox: number;
  decisionsMidRange: number;
  shootDecisions: number;
  /** Why shot options were rejected, by reason category. */
  shotRejections: Record<string, number>;
};

export const FUNNEL_ZONES_M = Object.freeze({ box: 16.5, nearBox: 25, midRange: 35 });

export function categorizeShotRejection(reason: string): string {
  if (reason.startsWith("low expected goal value")) return "lowXg";
  if (reason.startsWith("shoot score must beat")) return "beatenByAlternative";
  if (reason.startsWith("minimum possession time")) return "settling";
  return reason
    .replace(/[^a-z]+/gi, " ")
    .trim()
    .split(" ")
    .slice(0, 4)
    .join("_");
}

const EVENT_NAMES: Record<number, string> = Object.fromEntries(
  Object.entries(EMatchEvent)
    .filter(([, value]) => typeof value === "number")
    .map(([key, value]) => [value, key]),
);

const SKILL_NAMES: Record<number, string> = Object.fromEntries(
  Object.entries(EPlayerSkill)
    .filter(([, value]) => typeof value === "number")
    .map(([key, value]) => [value, key]),
);

function allPlayers(snapshot: MatchSnapshot): MatchRenderPlayer[] {
  return [...(snapshot.homePlayers ?? []), ...(snapshot.awayPlayers ?? [])];
}

function distanceToGoalMeters(point: { x: number; y: number }, attackingSide: "home" | "away") {
  // Home attacks toward y = 0, away toward y = 100 (see logic.md §2.1).
  const goalY = attackingSide === "home" ? 0 : 100;
  const dx = ((point.x - 50) / 100) * PITCH_WIDTH_M;
  const dy = ((point.y - goalY) / 100) * PITCH_LENGTH_M;
  return Math.hypot(dx, dy);
}

export function computeMatchMetrics(timeline: MatchSnapshot[]): SimMatchMetrics {
  const last = timeline.at(-1);
  const stats = last?.matchStats;
  const eventCounts: Record<string, number> = {};
  const skillActivations: Record<string, number> = Object.fromEntries(
    Object.values(SKILL_NAMES).map((name) => [name, 0]),
  );
  const shotDistancesByRole: SimMatchMetrics["shotDistancesByRole"] = {};
  let yellowCards = 0;
  let redCards = 0;
  let skillUsedEvents = 0;
  let presentationMs = 0;
  let carrierDecisions = 0;
  let decisionsInBox = 0;
  let decisionsNearBox = 0;
  let decisionsMidRange = 0;
  let shootDecisions = 0;
  const shotRejections: Record<string, number> = {};

  timeline.forEach((snapshot, index) => {
    presentationMs += snapshot.durationMs ?? 0;
    const event = snapshot.highlight?.event ?? null;
    const eventName = event == null ? "NONE" : (EVENT_NAMES[event] ?? `E${event}`);
    eventCounts[eventName] = (eventCounts[eventName] ?? 0) + 1;
    if (event === EMatchEvent.SKILL_USED) skillUsedEvents += 1;

    const previous = index > 0 ? timeline[index - 1] : null;
    if (!previous) return;

    const previousById = new Map(
      allPlayers(previous).map((player) => [player.userPlayerId, player]),
    );
    allPlayers(snapshot).forEach((player) => {
      const before = previousById.get(player.userPlayerId);
      if (!before) return;

      if (before.card !== player.card) {
        if (player.card === "yellow") yellowCards += 1;
        if (player.card === "red") redCards += 1;
      }

      const beforeCharges = new Map(
        (before.skillCharges ?? []).map((item) => [item.skill, item.charge]),
      );
      (player.skillCharges ?? []).forEach((item) => {
        const charge = beforeCharges.get(item.skill);
        // Charges only grow, except when the skill fires and resets them.
        if (charge != null && charge >= 100 && item.charge < charge) {
          const name = SKILL_NAMES[item.skill] ?? `SKILL_${item.skill}`;
          skillActivations[name] = (skillActivations[name] ?? 0) + 1;
        }
      });
    });

    const decision = snapshot.tactical?.attackingDecision;
    const decisionActor = decision ? previousById.get(decision.actorPlayerId) : undefined;
    if (decision && decisionActor) {
      // The decision is taken at the start of the frame, where the carrier
      // stood in the previous snapshot.
      carrierDecisions += 1;
      const meters = distanceToGoalMeters(decisionActor, decisionActor.side);
      if (meters <= FUNNEL_ZONES_M.box) decisionsInBox += 1;
      else if (meters <= FUNNEL_ZONES_M.nearBox) decisionsNearBox += 1;
      else if (meters <= FUNNEL_ZONES_M.midRange) decisionsMidRange += 1;
      if (decision.kind === "shoot") shootDecisions += 1;
      (decision.scores?.rejectedShots ?? []).forEach((rejected) => {
        const category = categorizeShotRejection(rejected.reason);
        shotRejections[category] = (shotRejections[category] ?? 0) + 1;
      });
    }

    if (event != null && SHOT_EVENTS.has(event) && snapshot.highlight.teamSide) {
      const shooter = allPlayers(snapshot).find(
        (player) => player.userPlayerId === snapshot.highlight.actorPlayerId,
      );
      const origin = previous.ball ?? snapshot.ball;
      const bucket = getSimRoleBucket(shooter?.role);
      const list = shotDistancesByRole[bucket] ?? [];
      list.push(Number(distanceToGoalMeters(origin, snapshot.highlight.teamSide).toFixed(2)));
      shotDistancesByRole[bucket] = list;
    }
  });

  const home = stats?.home;
  const away = stats?.away;
  const sum = (key: keyof NonNullable<typeof home>) =>
    Number(home?.[key] ?? 0) + Number(away?.[key] ?? 0);
  const possessionTotal = sum("possessionMs");

  return {
    frames: timeline.length,
    endSecond: Number(last?.second ?? 0),
    presentationMs,
    goals: Number(last?.homeScore ?? 0) + Number(last?.awayScore ?? 0),
    homeGoals: Number(last?.homeScore ?? 0),
    awayGoals: Number(last?.awayScore ?? 0),
    shots: sum("shots"),
    shotsOnTarget: sum("shotsOnTarget"),
    passesAttempted: sum("passesAttempted"),
    passesCompleted: sum("passesCompleted"),
    interceptions: eventCounts.INTERCEPTION ?? 0,
    tackles: sum("tackles"),
    fouls: sum("fouls"),
    offsides: sum("offsides"),
    corners: sum("corners"),
    saves: sum("saves"),
    yellowCards,
    redCards,
    dribbles: eventCounts.DRIBBLE ?? 0,
    homePossessionShare:
      possessionTotal > 0 ? Number(home?.possessionMs ?? 0) / possessionTotal : 0.5,
    skillActivations,
    skillUsedEvents,
    shotDistancesByRole,
    eventCounts,
    carrierDecisions,
    decisionsInBox,
    decisionsNearBox,
    decisionsMidRange,
    shootDecisions,
    shotRejections,
  };
}

// ---------------------------------------------------------------------------
// Aggregation over a batch
// ---------------------------------------------------------------------------

export type SimAggregate = {
  matches: number;
  /** Per-match averages of every scalar metric. */
  perMatch: Record<string, number>;
  /** Derived ratios computed over batch totals. */
  ratios: {
    shotsOnTargetRate: number;
    passCompletionRate: number;
    goalsPerShot: number;
    drawRate: number;
    homeWinRate: number;
  };
  skillActivationsPerMatch: Record<string, number>;
  shotRejectionsPerMatch: Record<string, number>;
  shotDistanceByRole: Partial<Record<SimRoleBucket, { shots: number; avgMeters: number }>>;
  unfinishedMatches: number;
};

const SCALAR_KEYS = [
  "frames",
  "endSecond",
  "presentationMs",
  "goals",
  "shots",
  "shotsOnTarget",
  "passesAttempted",
  "passesCompleted",
  "interceptions",
  "tackles",
  "fouls",
  "offsides",
  "corners",
  "saves",
  "yellowCards",
  "redCards",
  "dribbles",
  "skillUsedEvents",
  "carrierDecisions",
  "decisionsInBox",
  "decisionsNearBox",
  "decisionsMidRange",
  "shootDecisions",
] as const satisfies readonly (keyof SimMatchMetrics)[];

function round(value: number, digits = 3) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function aggregateMetrics(
  list: SimMatchMetrics[],
  options: { unfinishedMatches?: number } = {},
): SimAggregate {
  const count = Math.max(1, list.length);
  const total = (key: keyof SimMatchMetrics) =>
    list.reduce((acc, item) => acc + Number(item[key] ?? 0), 0);

  const perMatch = Object.fromEntries(
    SCALAR_KEYS.map((key) => [key, round(total(key) / count)]),
  ) as Record<string, number>;

  const skillTotals: Record<string, number> = {};
  list.forEach((item) =>
    Object.entries(item.skillActivations).forEach(([name, value]) => {
      skillTotals[name] = (skillTotals[name] ?? 0) + value;
    }),
  );

  const rejectionTotals: Record<string, number> = {};
  list.forEach((item) =>
    Object.entries(item.shotRejections ?? {}).forEach(([name, value]) => {
      rejectionTotals[name] = (rejectionTotals[name] ?? 0) + value;
    }),
  );

  const distances: Partial<Record<SimRoleBucket, number[]>> = {};
  list.forEach((item) =>
    Object.entries(item.shotDistancesByRole).forEach(([bucket, values]) => {
      const key = bucket as SimRoleBucket;
      distances[key] = [...(distances[key] ?? []), ...(values ?? [])];
    }),
  );

  const shots = total("shots");
  const passes = total("passesAttempted");
  return {
    matches: list.length,
    perMatch,
    ratios: {
      shotsOnTargetRate: round(shots ? total("shotsOnTarget") / shots : 0),
      passCompletionRate: round(passes ? total("passesCompleted") / passes : 0),
      goalsPerShot: round(shots ? total("goals") / shots : 0),
      drawRate: round(list.filter((item) => item.homeGoals === item.awayGoals).length / count),
      homeWinRate: round(list.filter((item) => item.homeGoals > item.awayGoals).length / count),
    },
    skillActivationsPerMatch: Object.fromEntries(
      Object.entries(skillTotals).map(([name, value]) => [name, round(value / count)]),
    ),
    shotRejectionsPerMatch: Object.fromEntries(
      Object.entries(rejectionTotals).map(([name, value]) => [name, round(value / count)]),
    ),
    shotDistanceByRole: Object.fromEntries(
      Object.entries(distances).map(([bucket, values]) => [
        bucket,
        {
          shots: values.length,
          avgMeters: round(
            values.reduce((acc, value) => acc + value, 0) / Math.max(1, values.length),
            2,
          ),
        },
      ]),
    ),
    unfinishedMatches: options.unfinishedMatches ?? 0,
  };
}

// ---------------------------------------------------------------------------
// Targets (plan.md, Phase 0.1) and baseline comparison (Phase 0.3)
// ---------------------------------------------------------------------------

export type SimTarget = {
  label: string;
  /** Reads the value out of an aggregate. */
  read: (aggregate: SimAggregate) => number;
  min: number;
  max: number;
};

/**
 * Football-sanity ranges. They are a direction to tune toward, not a test that
 * must pass today: the report shows which ones the current engine misses.
 */
export const SIM_TARGETS: SimTarget[] = [
  { label: "Bàn thắng / trận", read: (a) => a.perMatch.goals, min: 2.2, max: 3.2 },
  { label: "Cú sút / đội", read: (a) => a.perMatch.shots / 2, min: 5.5, max: 9 },
  { label: "Tỉ lệ sút trúng đích", read: (a) => a.ratios.shotsOnTargetRate, min: 0.3, max: 0.45 },
  {
    label: "Tỉ lệ chuyền thành công",
    read: (a) => a.ratios.passCompletionRate,
    min: 0.75,
    max: 0.88,
  },
  // logic.md 25.39 OF5: an offside pass the defence cuts out is an interception,
  // not an offside. Measured after it: 0.74 a match (1.2 before), so the floor is 0.5.
  { label: "Việt vị / trận", read: (a) => a.perMatch.offsides, min: 0.5, max: 5 },
  // logic.md 25.53: asked for, both sides together; about one foul in four is booked.
  { label: "Phạm lỗi / trận", read: (a) => a.perMatch.fouls, min: 2, max: 4 },
  { label: "Thẻ vàng / trận", read: (a) => a.perMatch.yellowCards, min: 0.8, max: 2.5 },
  { label: "Thẻ đỏ / trận", read: (a) => a.perMatch.redCards, min: 0, max: 0.2 },
  { label: "Tỉ lệ hoà", read: (a) => a.ratios.drawRate, min: 0.2, max: 0.32 },
];

export type TargetCheck = { label: string; value: number; min: number; max: number; ok: boolean };

export function checkTargets(aggregate: SimAggregate): TargetCheck[] {
  return SIM_TARGETS.map((target) => {
    const value = round(target.read(aggregate));
    return {
      label: target.label,
      value,
      min: target.min,
      max: target.max,
      ok: value >= target.min && value <= target.max,
    };
  });
}

export type BaselineDiff = {
  metric: string;
  baseline: number;
  current: number;
  /** Relative change; null when the baseline is 0. */
  change: number | null;
  exceeded: boolean;
};

function flattenAggregate(aggregate: SimAggregate): Record<string, number> {
  const flat: Record<string, number> = {};
  Object.entries(aggregate.perMatch).forEach(([key, value]) => (flat[`perMatch.${key}`] = value));
  Object.entries(aggregate.ratios).forEach(([key, value]) => (flat[`ratios.${key}`] = value));
  Object.entries(aggregate.skillActivationsPerMatch).forEach(
    ([key, value]) => (flat[`skill.${key}`] = value),
  );
  Object.entries(aggregate.shotRejectionsPerMatch ?? {}).forEach(
    ([key, value]) => (flat[`shotRejection.${key}`] = value),
  );
  Object.entries(aggregate.shotDistanceByRole).forEach(([key, value]) => {
    if (value) flat[`shotDistance.${key}`] = value.avgMeters;
  });
  return flat;
}

/**
 * Compares two aggregates. A metric is flagged when it moves more than
 * `tolerance` relative to the baseline, or appears / disappears entirely
 * (absolute change above `absoluteFloor` when the baseline is 0).
 */
export function compareToBaseline(
  baseline: SimAggregate,
  current: SimAggregate,
  options: { tolerance?: number; absoluteFloor?: number } = {},
): BaselineDiff[] {
  const tolerance = options.tolerance ?? 0.15;
  const absoluteFloor = options.absoluteFloor ?? 0.05;
  const before = flattenAggregate(baseline);
  const after = flattenAggregate(current);
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();

  return keys.map((metric) => {
    const base = before[metric] ?? 0;
    const value = after[metric] ?? 0;
    const change = base === 0 ? null : round((value - base) / Math.abs(base));
    const exceeded =
      change === null ? Math.abs(value - base) > absoluteFloor : Math.abs(change) > tolerance;
    return { metric, baseline: base, current: value, change, exceeded };
  });
}
