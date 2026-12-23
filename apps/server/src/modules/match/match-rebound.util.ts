/**
 * Where the ball goes after a touch that does not control it: blocked shots,
 * saves, woodwork, deflected passes, heavy touches, headers and clearances
 * (logic.md 25.3–25.8). Pure geometry plus a caller-supplied random source.
 *
 * Pitch: x 0–100 across, goal lines at y = 4 (away goal) and y = 96 (home
 * goal). A ball at or beyond 4.2 / 95.8 is out of play.
 */

import type { RacePoint } from "./match-ball-race.util";

type Random = () => number;

/** Case ids of logic.md section 25, published on the snapshot highlight. */
export type MatchOutcomeCode =
  // Loose-ball race
  | "B7"
  | "B8"
  | "B9"
  // Shots
  | "S11"
  | "S12"
  | "S13"
  | "S15"
  | "S16"
  | "S17"
  | "S18"
  | "S19"
  // Passes
  | "P2"
  | "P4"
  | "P5"
  | "P6"
  | "P7"
  | "P10"
  // Carries
  | "D6"
  // Headers
  | "A2"
  | "A3"
  | "A4"
  // logic.md 25.21: aerial duel at the landing point of a lofted pass
  | "AD4"
  | "AD5"
  | "AD7"
  // Clearances
  | "C1"
  | "C2"
  | "C3"
  | "C5"
  | "C6"
  // Keeper
  | "G4"
  | "G5"
  | "A6"
  // Restarts
  | "T1"
  | "T2";

export const REBOUND_BALANCE = Object.freeze({
  /** S13 / S12 shares of blocked shots; the rest bounces back into play (S11). */
  blockControlledShare: 0.12,
  // logic.md 30 BL6: 0.27 before (1.08 corners a match; about a third of blocks go behind).
  blockBehindShare: 0.42,
  blockReboundMin: 3,
  blockReboundMax: 9,
  /** Parries: shares for a shot at the body → a shot into the corner. */
  // logic.md 25.18 G11: mostly to the sides; in front of goal less often.
  // logic.md 30 BL6: 0.22 / 0.4 before; a save the keeper cannot hold is pushed behind more often.
  parryBehindShareCentre: 0.3,
  parryBehindShareCorner: 0.5,
  parryFrontShareCentre: 0.28,
  parryFrontShareCorner: 0.08,
  /** How much a poor handler adds to the front share. */
  parryHandlingWeight: 0.14,
  /** Of the shots that miss the target, how many hit the frame. */
  woodworkShareOfMisses: 0.075,
  woodworkBackInPlayShare: 0.65,
  /** A deflected pass travels this far. */
  deflectionMin: 3,
  deflectionMax: 9,
  heavyTouchMin: 2.4,
  heavyTouchMax: 5,
  /**
   * logic.md 30 BL6: a clearance goes behind for a corner this often (× 0.5 +
   * its error) within clearBehindFullDepth units of the own goal line, fading
   * to never at clearBehindMaxDepth. Before: 0.12 / 0.07 / 0.03 inside 12
   * units, nothing beyond.
   */
  clearBehindHeader: 0.3,
  clearBehindFoot: 0.18,
  clearBehindPunch: 0.05,
  clearBehindFullDepth: 6,
  clearBehindMaxDepth: 20,
  /** A ball put into touch on purpose: as before (inside 12 units only). */
  clearBehindSideline: 0.03,
  clearBehindSidelineDepth: 12,
  /**
   * BL6: a pass or cross a defender gets a foot to deep in his own third goes
   * behind this often (full within deflectionBehindFullDepth units of his goal
   * line, never beyond deflectionBehindMaxDepth).
   */
  deflectionBehindShare: 0.5,
  deflectionBehindFullDepth: 8,
  deflectionBehindMaxDepth: 22,
});

const OUT_Y = 1.6;

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

function lerp(from: number, to: number, share: number) {
  return from + (to - from) * share;
}

function between(random: Random, minimum: number, maximum: number) {
  return lerp(minimum, maximum, random());
}

/** Keeps a ball that is meant to stay in play off the lines. */
function inPlay(point: RacePoint): RacePoint {
  return { x: clamp(point.x, 5, 95), y: clamp(point.y, 5.2, 94.8) };
}

/** +1 when the pitch lies toward higher y from this goal line, else -1. */
function fieldward(goalY: number) {
  return goalY < 50 ? 1 : -1;
}

function behindGoalLine(goalY: number) {
  return goalY - fieldward(goalY) * (4 - OUT_Y);
}

export type ReboundResult<Code extends MatchOutcomeCode> = { outcome: Code; target: RacePoint };

/** S11–S13: a defender blocks the shot. */
export function resolveBlockedShot(input: {
  blocker: RacePoint;
  goalY: number;
  random: Random;
}): ReboundResult<"S11" | "S12" | "S13"> {
  const balance = REBOUND_BALANCE;
  const { random, blocker, goalY } = input;
  const roll = random();
  const depth = Math.abs(blocker.y - goalY);
  // A block at the edge of the area rarely carries all the way behind.
  const behindShare = balance.blockBehindShare * clamp(1.45 - depth / 24, 0.35, 1.25);

  if (roll < balance.blockControlledShare) {
    return { outcome: "S13", target: inPlay(blocker) };
  }
  if (roll < balance.blockControlledShare + behindShare) {
    const side = blocker.x === 50 ? (random() < 0.5 ? -1 : 1) : Math.sign(blocker.x - 50);
    return {
      outcome: "S12",
      target: {
        // Always wide of the posts, so it cannot look like a goal.
        x: clamp(50 + side * (Math.abs(blocker.x - 50) + between(random, 11, 22)), 6, 94),
        y: behindGoalLine(goalY),
      },
    };
  }
  const distance = between(random, balance.blockReboundMin, balance.blockReboundMax);
  const angle = between(random, -80, 80) * (Math.PI / 180);
  return {
    outcome: "S11",
    target: inPlay({
      x: blocker.x + Math.sin(angle) * distance,
      y: blocker.y + fieldward(goalY) * Math.cos(angle) * distance,
    }),
  };
}

/** S15–S17: the keeper gets to the shot but cannot hold it. */
export function resolveKeeperParry(input: {
  /** Where the shot would have crossed the line. */
  shotTarget: RacePoint;
  savePoint: RacePoint;
  goalY: number;
  /** 0–1 catching ability. */
  handling: number;
  random: Random;
}): ReboundResult<"S15" | "S16" | "S17"> {
  const balance = REBOUND_BALANCE;
  const { random, goalY, savePoint } = input;
  const corner = clamp(Math.abs(input.shotTarget.x - 50) / 7.5, 0, 1);
  const side =
    Math.abs(input.shotTarget.x - 50) < 0.6
      ? random() < 0.5
        ? -1
        : 1
      : Math.sign(input.shotTarget.x - 50);
  const behindShare = lerp(balance.parryBehindShareCentre, balance.parryBehindShareCorner, corner);
  const frontShare = clamp(
    lerp(balance.parryFrontShareCentre, balance.parryFrontShareCorner, corner) +
      (0.75 - input.handling) * balance.parryHandlingWeight,
    0.05,
    0.6,
  );
  const roll = random();

  if (roll < behindShare) {
    return {
      outcome: "S16",
      target: { x: clamp(50 + side * between(random, 11, 19), 6, 94), y: behindGoalLine(goalY) },
    };
  }
  if (roll < behindShare + frontShare) {
    return {
      outcome: "S17",
      target: inPlay({
        x: savePoint.x + side * between(random, 0, 6),
        y: goalY + fieldward(goalY) * between(random, 8, 15),
      }),
    };
  }
  return {
    outcome: "S15",
    target: inPlay({
      x: savePoint.x + side * between(random, 10, 18),
      y: goalY + fieldward(goalY) * between(random, 4, 13),
    }),
  };
}

/** S18 / S19: a shot that beats the keeper but hits the frame. */
export function resolveWoodwork(input: {
  aim: RacePoint;
  goalY: number;
  random: Random;
  /** Share of these misses that hit the frame. */
  share?: number;
}): (ReboundResult<"S18" | "S19"> & { post: RacePoint }) | null {
  const balance = REBOUND_BALANCE;
  const { random, goalY } = input;
  if (random() >= (input.share ?? balance.woodworkShareOfMisses)) return null;
  const side = input.aim.x < 50 ? -1 : 1;
  // Post (42.2 / 57.8) or crossbar, seen from above.
  const post = { x: random() < 0.6 ? 50 + side * 7.8 : clamp(input.aim.x, 44, 56), y: goalY };
  if (random() >= balance.woodworkBackInPlayShare) {
    return {
      outcome: "S19",
      post,
      target: { x: 50 + side * between(random, 11, 18), y: behindGoalLine(goalY) },
    };
  }
  const distance = between(random, 6, 16);
  const angle = between(random, -55, 55) * (Math.PI / 180);
  return {
    outcome: "S18",
    post,
    target: inPlay({
      x: post.x + Math.sin(angle) * distance,
      y: post.y + fieldward(goalY) * Math.cos(angle) * distance,
    }),
  };
}

/** BL6: chance that a deflection this deep (units from the defender's goal line) goes behind. */
export function getDeflectionBehindChance(depth: number) {
  const balance = REBOUND_BALANCE;
  return (
    balance.deflectionBehindShare *
    clamp(
      (balance.deflectionBehindMaxDepth - depth) /
        (balance.deflectionBehindMaxDepth - balance.deflectionBehindFullDepth),
      0,
      1,
    )
  );
}

/** BL6: chance that a clearance from this depth goes behind (kind, 0–1 error). */
export function getClearanceBehindChance(input: {
  depth: number;
  kind: ClearanceKind;
  error: number;
}) {
  const balance = REBOUND_BALANCE;
  if (input.kind === "sideline") {
    return input.depth <= balance.clearBehindSidelineDepth
      ? balance.clearBehindSideline * (0.5 + input.error)
      : 0;
  }
  const base =
    input.kind === "header"
      ? balance.clearBehindHeader
      : input.kind === "foot"
        ? balance.clearBehindFoot
        : balance.clearBehindPunch;
  const depthShare = clamp(
    (balance.clearBehindMaxDepth - input.depth) /
      (balance.clearBehindMaxDepth - balance.clearBehindFullDepth),
    0,
    1,
  );
  return base * depthShare * (0.5 + input.error);
}

/** P2 / P4: an opponent gets a foot to the pass without controlling it. */
export function resolveDeflectedPass(input: {
  from: RacePoint;
  contact: RacePoint;
  atPasser: boolean;
  random: Random;
  /** logic.md 30 BL6: the goal line of the defender who touches it (corners). */
  ownGoalY?: number;
}): ReboundResult<"P2" | "P4"> {
  const balance = REBOUND_BALANCE;
  const { random, from, contact } = input;
  // BL6: deep in his own third the block often carries behind. Drawn only
  // there, so every other deflection is exactly as before.
  const behindChance =
    input.ownGoalY != null
      ? getDeflectionBehindChance(Math.abs(contact.y - input.ownGoalY))
      : 0;
  if (behindChance > 0 && random() < behindChance) {
    const side = Math.abs(contact.x - 50) < 3 ? (random() < 0.5 ? -1 : 1) : Math.sign(contact.x - 50);
    return {
      outcome: input.atPasser ? "P2" : "P4",
      target: {
        // Always wide of the posts, so it cannot look like a goal.
        x: clamp(50 + side * (Math.max(11, Math.abs(contact.x - 50)) + between(random, 2, 8)), 6, 94),
        y: behindGoalLine(input.ownGoalY!),
      },
    };
  }
  const length = Math.max(0.01, Math.hypot(contact.x - from.x, contact.y - from.y));
  const heading = Math.atan2((contact.y - from.y) / length, (contact.x - from.x) / length);
  // Off a foot in the lane the ball spins away to one side; charged down at
  // the passer it comes back off the defender.
  const turn =
    (random() < 0.5 ? -1 : 1) *
    between(random, input.atPasser ? 70 : 25, input.atPasser ? 165 : 110) *
    (Math.PI / 180);
  const distance = between(
    random,
    input.atPasser ? 2 : balance.deflectionMin,
    input.atPasser ? 8 : balance.deflectionMax,
  );
  return {
    outcome: input.atPasser ? "P2" : "P4",
    // Not clamped to the pitch: near the line it goes out for a throw-in.
    target: {
      x: clamp(contact.x + Math.cos(heading + turn) * distance, 2, 98),
      y: clamp(contact.y + Math.sin(heading + turn) * distance, 2, 98),
    },
  };
}

/** P10 / D6: the ball runs away from the player's foot. */
export function resolveHeavyTouch(input: {
  at: RacePoint;
  /** Direction the ball was travelling (or the carrier was running). */
  heading: RacePoint;
  random: Random;
}): RacePoint {
  const balance = REBOUND_BALANCE;
  const length = Math.hypot(input.heading.x, input.heading.y);
  const base = length > 0.01 ? Math.atan2(input.heading.y, input.heading.x) : 0;
  const angle = base + between(input.random, -50, 50) * (Math.PI / 180);
  const distance = between(input.random, balance.heavyTouchMin, balance.heavyTouchMax);
  return {
    x: clamp(input.at.x + Math.cos(angle) * distance, 2, 98),
    y: clamp(input.at.y + Math.sin(angle) * distance, 2, 98),
  };
}

export type ClearanceKind = "foot" | "header" | "punch" | "sideline";

/**
 * C1–C5, A3, A4, A6: get the ball away from the own goal. The result can land
 * in play, go out for a throw-in or behind for a corner.
 */
export function resolveClearanceTarget(input: {
  from: RacePoint;
  /** Goal line the clearing team defends. */
  ownGoalY: number;
  kind: ClearanceKind;
  /** 0–1. */
  quality: number;
  /** 0–1: how tight the nearest opponent is. */
  pressure: number;
  random: Random;
}): { target: RacePoint; result: "C10" | "C11" | "C12" | "C13" } {
  const { random, from, ownGoalY, kind } = input;
  const away = fieldward(ownGoalY);
  const depth = Math.abs(from.y - ownGoalY);
  const side = Math.abs(from.x - 50) < 3 ? (random() < 0.5 ? -1 : 1) : Math.sign(from.x - 50);
  const error = clamp(input.pressure * 0.55 + (1 - input.quality) * 0.6, 0.05, 0.95);

  // Behind for a corner: the deeper and the more hurried, the more often (BL6).
  const behindChance = getClearanceBehindChance({ depth, kind, error });
  if (random() < behindChance) {
    return {
      result: "C13",
      target: {
        x: clamp(50 + side * (Math.max(11, Math.abs(from.x - 50)) + between(random, 2, 8)), 6, 94),
        y: behindGoalLine(ownGoalY),
      },
    };
  }

  if (kind === "sideline") {
    return {
      result: "C11",
      target: { x: side < 0 ? 2 : 98, y: clamp(from.y + away * between(random, 5, 18), 6, 94) },
    };
  }

  const sliced = kind === "foot" && random() < error * 0.28;
  const length = sliced
    ? between(random, 8, 15)
    : kind === "foot"
      ? lerp(26, 52, input.quality) * between(random, 0.75, 1.15)
      : kind === "punch"
        ? between(random, 12, 20)
        : lerp(11, 23, input.quality) * between(random, 0.8, 1.15);
  // Away from the middle: 15–55° outwards, narrower the further it goes.
  const angle = between(random, kind === "foot" ? 8 : 18, kind === "foot" ? 42 : 58);
  const outward = Math.sin(angle * (Math.PI / 180)) * length;
  const upfield = Math.cos(angle * (Math.PI / 180)) * length;
  const target = { x: from.x + side * outward, y: from.y + away * upfield };
  if (target.x <= 4.2 || target.x >= 95.8) {
    return {
      result: "C11",
      target: { x: target.x <= 4.2 ? 2 : 98, y: clamp(target.y, 6, 94) },
    };
  }
  return { result: sliced ? "C12" : "C10", target: inPlay(target) };
}

/**
 * A path with a corner in it: straight to the contact point, then on to where
 * the ball ends up. `contactShare` is the share of the frame before contact.
 */
export function buildReboundPath(input: {
  incoming: RacePoint[];
  contact: RacePoint;
  target: RacePoint;
  frames: number;
  contactShare?: number;
}): RacePoint[] {
  const frames = Math.max(3, Math.floor(input.frames));
  const contactShare = clamp(input.contactShare ?? 0.6, 0.2, 0.9);
  const contactIndex = clamp(Math.round(frames * contactShare), 1, frames - 1);
  const first = input.incoming[0] ?? input.contact;
  return Array.from({ length: frames }, (_, index) => {
    const step = index + 1;
    if (step <= contactIndex) {
      const share = step / contactIndex;
      return step === contactIndex
        ? { ...input.contact }
        : {
            x: lerp(first.x, input.contact.x, share),
            y: lerp(first.y, input.contact.y, share),
          };
    }
    const share = (step - contactIndex) / (frames - contactIndex);
    return {
      x: lerp(input.contact.x, input.target.x, share),
      y: lerp(input.contact.y, input.target.y, share),
    };
  });
}
