/**
 * logic.md 5.10 phase B: what a player style ("style cầu thủ") does in a match.
 *
 * A style works only at the positions of its list (ST3): the lineup slot
 * decides, so the active style is resolved once when the XI is built. Every
 * effect is scaled by the fit strength e (ST5, 0.5–1): a multiplier m works as
 * 1 + (m − 1) × e. A player without an active style is never touched: every
 * helper returns its input unchanged and draws no random number, so matches
 * without player styles stay identical.
 *
 * Pure functions; the engine calls them (match-simulation.util.ts,
 * match-attacking-ai.util.ts).
 */
import type { PlayerAiProfile, PlayerAiTendencies } from "../player/player-ai.types";
import {
  getActivePlayerStyle,
  getPlayerStyleStrength,
  type PlayerStyleKey,
  type PlayerStyleStats,
} from "../player/player-style.util";

export type ActivePlayerStyle = { style: PlayerStyleKey; strength: number };

type TendencyKey = keyof PlayerAiTendencies;
type TendencyChange = {
  /** Multipliers at full strength (1 = unchanged). */
  mul?: Partial<Record<TendencyKey, number>>;
  /** Additions at full strength. */
  add?: Partial<Record<TendencyKey, number>>;
};

/** Neutral values of the optional tendencies (player-ai.types). */
const TENDENCY_DEFAULTS: Record<TendencyKey, number> = {
  defensiveWorkRate: 1,
  stayForwardBias: 0,
  passBias: 1,
  shootBias: 1,
  dribbleBias: 1,
  flairBias: 0,
  riskTaking: 0.5,
  offBallRunBias: 1,
  boxInfiltrationBias: 0,
  shootSkillChargeMultiplier: 1,
  dribbleSkillChargeMultiplier: 1,
  comboBias: 1,
  assistBias: 1,
  cutInsideBias: 1,
  crossBias: 1,
};

/** logic.md 5.10, column "Hiệu ứng dự kiến": AI-profile tendencies (5.6). */
export const PLAYER_STYLE_TENDENCIES: Readonly<Record<PlayerStyleKey, TendencyChange>> = Object.freeze({
  build_up: { mul: { passBias: 1.15 }, add: { riskTaking: -0.08 } },
  destroyer: { mul: { defensiveWorkRate: 1.25 }, add: { riskTaking: 0.1 } },
  offensive_fullback: { mul: { offBallRunBias: 1.3, crossBias: 1.25, defensiveWorkRate: 0.9 } },
  defensive_fullback: { mul: { offBallRunBias: 0.6, defensiveWorkRate: 1.2, crossBias: 0.9 } },
  fullback_finisher: {
    mul: { shootBias: 1.2, cutInsideBias: 1.3, crossBias: 0.8 },
    add: { boxInfiltrationBias: 0.35 },
  },
  anchor_man: {
    mul: { offBallRunBias: 0.75, passBias: 1.1, boxInfiltrationBias: 0 },
    add: { riskTaking: -0.1 },
  },
  box_to_box: { mul: { offBallRunBias: 1.25, defensiveWorkRate: 1.2 }, add: { boxInfiltrationBias: 0.3 } },
  orchestrator: { mul: { passBias: 1.2, comboBias: 1.15 }, add: { boxInfiltrationBias: -0.2 } },
  hole_player: {
    mul: { offBallRunBias: 1.35, shootBias: 1.15 },
    add: { stayForwardBias: 0.2, boxInfiltrationBias: 0.4 },
  },
  creative_playmaker: {
    mul: { passBias: 1.15, dribbleBias: 1.1, assistBias: 1.25, offBallRunBias: 0.8 },
    add: { flairBias: 0.15 },
  },
  prolific_winger: { mul: { cutInsideBias: 1.4, shootBias: 1.2, crossBias: 0.85 } },
  roaming_flank: {
    mul: { comboBias: 1.2, assistBias: 1.15, offBallRunBias: 1.15, crossBias: 0.75, dribbleBias: 0.9 },
  },
  cross_specialist: { mul: { crossBias: 1.5, cutInsideBias: 0.5 } },
  goal_poacher: { mul: { offBallRunBias: 1.4, defensiveWorkRate: 0.75 }, add: { stayForwardBias: 0.3 } },
  target_man: { mul: { comboBias: 1.15, passBias: 1.1, dribbleBias: 0.8 } },
  fox_in_the_box: { mul: { shootBias: 1.2, passBias: 0.85 } },
  dummy_runner: { mul: { offBallRunBias: 1.3 } },
  deep_lying_forward: { mul: { comboBias: 1.3, assistBias: 1.2, passBias: 1.15, shootBias: 0.9 } },
  offensive_goalkeeper: { add: { riskTaking: 0.1 } },
  defensive_goalkeeper: { add: { riskTaking: -0.1 } },
});

/** logic.md 5.10 phase B: the numbers of the other hooks, at full strength. */
export const PLAYER_STYLE_BALANCE = Object.freeze({
  /** Stamina drain multipliers (18). */
  staminaDrain: { box_to_box: 1.12, hole_player: 1.08, dummy_runner: 1.06 } as Partial<
    Record<PlayerStyleKey, number>
  >,
  /** Chance of being the one sent to press / step out (11.x), on top of the work rate. */
  pressSelection: { destroyer: 1.4, anchor_man: 0.8, orchestrator: 0.85, build_up: 0.7 } as Partial<
    Record<PlayerStyleKey, number>
  >,

  // Shape shifts (units, attack phase, same players applyAttackingWidth moves).
  deepLyingDrop: 8,
  poacherPush: 3,
  foxPush: 6,
  holePush: 3,
  anchorDrop: 3,
  orchestratorDrop: 3,
  /** Ball this close to the own goal line (units): build-up phase. */
  buildUpDepth: 38,
  /** Ball this far from the own goal line: the attack is in the final third. */
  finalThirdDepth: 66,
  crossHugOffCentre: 44,
  prolificWidth: 3,
  roamingInward: 7,
  /** Roaming Flank and Creative Playmaker never go more central than this (units off centre). */
  halfSpaceOffCentre: 14,
  playmakerInward: 5,
  playmakerDrop: 3,
  offensiveFullbackPush: 4,
  defensiveFullbackDrop: 5,
  finisherInward: 5,
  buildUpSplit: 3,
  buildUpDrop: 0,
  targetManCentre: 3,
  touchlineMargin: 4,
  /** SS anchor this much deeper than the ST slot (ST7). */
  secondStrikerDepth: 6,

  // Attacking AI points (PB7).
  targetManAerial: 8,
  poacherThrough: 4,
  foxBoxShot: 5,
  foxBoxMeters: 16.5,
  playmakerThrough: 5,
  /** Prolific Winger: a shot from the final third, and a carry toward the centre. */
  prolificShot: 5,
  prolificCutInside: 3,
  /** Fox in the Box: a pass that reaches him inside the box. */
  foxBoxDelivery: 4,
  orchestratorSwitch: 3,
  orchestratorShort: 1.5,
  buildUpOutlet: 6,

  // Keepers (G5 / G6 / 11.3 / 15).
  offensiveSweepDepth: 1.25,
  offensiveSweepChance: 0.06,
  defensiveSweepDepth: 0.8,
  defensiveSweepChance: -0.08,
  keeperRushOut: 12,
  offensiveRushOut: 14,
  defensiveRushOut: 9,
  offensiveHoldUp: 2,
  offensiveHighLineUp: 1.5,
  defensiveHoldBack: 1,
  offensiveChipExposure: 1.3,
  defensiveCloseMeters: 12,
  defensiveCloseSave: 0.04,
});

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/** ST5: a multiplier at strength e. */
export function scaleStyleMultiplier(multiplier: number, strength: number): number {
  return 1 + (multiplier - 1) * strength;
}

/** Q of a stat, 55 → 0 … 95 → 1 (same scale as the coach styles, 7.7 PS7). */
export function playerStyleQuality(value: number | null | undefined, fallback = 65): number {
  const numeric = Number.isFinite(Number(value)) ? Number(value) : fallback;
  return clamp((numeric - 55) / 40, 0, 1);
}

/**
 * ST3 / ST5: the style a player has at his lineup slot, with its strength,
 * or null (no style, or a style that does not work there).
 */
export function resolveActivePlayerStyle(input: {
  playStyle: string | null | undefined;
  /** The slot position the coach set (savedPosition) or the formation role. */
  position: string | null | undefined;
  stats: PlayerStyleStats;
}): ActivePlayerStyle | null {
  const style = getActivePlayerStyle(input.playStyle, input.position);
  if (!style) return null;
  return { style, strength: Number(getPlayerStyleStrength(style, input.stats).toFixed(4)) };
}

/** PB1: the AI profile with the style's tendencies (a new object; input untouched). */
export function applyPlayerStyleTendencies(
  profile: PlayerAiProfile,
  active: ActivePlayerStyle | null,
): PlayerAiProfile {
  if (!active) return profile;
  const change = PLAYER_STYLE_TENDENCIES[active.style];
  const tendencies: PlayerAiTendencies = { ...profile.tendencies };
  for (const [key, multiplier] of Object.entries(change.mul ?? {})) {
    const name = key as TendencyKey;
    const base = Number(tendencies[name] ?? TENDENCY_DEFAULTS[name]);
    tendencies[name] = Number((base * scaleStyleMultiplier(Number(multiplier), active.strength)).toFixed(4));
  }
  for (const [key, addition] of Object.entries(change.add ?? {})) {
    const name = key as TendencyKey;
    const base = Number(tendencies[name] ?? TENDENCY_DEFAULTS[name]);
    tendencies[name] = Number(Math.max(0, base + Number(addition) * active.strength).toFixed(4));
  }
  return {
    ...profile,
    code: `${profile.code}+${active.style}`,
    tendencies,
  };
}

/** PB2: stamina drain multiplier (1 without a style). */
export function getPlayerStyleStaminaScale(active: ActivePlayerStyle | null | undefined): number {
  if (!active) return 1;
  const multiplier = PLAYER_STYLE_BALANCE.staminaDrain[active.style];
  return multiplier == null ? 1 : scaleStyleMultiplier(multiplier, active.strength);
}

/** PB3: weight of being picked to press / step out (1 without a style). */
export function getPlayerStylePressScale(active: ActivePlayerStyle | null | undefined): number {
  if (!active) return 1;
  const multiplier = PLAYER_STYLE_BALANCE.pressSelection[active.style];
  return multiplier == null ? 1 : scaleStyleMultiplier(multiplier, active.strength);
}

export type PlayerStylePoint = { x: number; y: number };

/**
 * PB4: where a player holding the shape stands while his team has the ball.
 * Same gating as the attacking width (runs, receivers, chasers and set pieces
 * are left alone). `role` is the match role (toMatchRole); `position` the
 * slot code (SS is told apart from ST by it).
 */
export function applyPlayerStyleShape(input: {
  active: ActivePlayerStyle | null | undefined;
  target: PlayerStylePoint;
  role: string;
  side: "home" | "away";
  ball: PlayerStylePoint;
}): PlayerStylePoint {
  const { active, target, role, ball } = input;
  if (!active || role === "GK") return target;
  const balance = PLAYER_STYLE_BALANCE;
  const e = active.strength;
  const forward = input.side === "home" ? -1 : 1;
  const ownGoalY = input.side === "home" ? 96 : 4;
  const ballDepth = Math.abs(ball.y - ownGoalY);
  const buildUp = ballDepth <= balance.buildUpDepth;
  const finalThird = ballDepth >= balance.finalThirdDepth;
  const margin = balance.touchlineMargin;
  const offCentre = target.x - 50;
  const side = Math.sign(offCentre) || (input.side === "home" ? 1 : -1);
  const withX = (x: number) => ({ x: clamp(x, margin, 100 - margin), y: target.y });
  const withY = (y: number) => ({ x: target.x, y: clamp(y, 3, 97) });
  /** Move towards the centre by `units`, never inside `limit` units off centre. */
  const inward = (units: number, limit: number) =>
    withX(50 + side * Math.max(Math.min(Math.abs(offCentre), limit), Math.abs(offCentre) - units));

  switch (active.style) {
    case "deep_lying_forward":
      return buildUp ? target : withY(target.y - forward * balance.deepLyingDrop * e);
    case "goal_poacher":
      return withY(target.y + forward * balance.poacherPush * e);
    case "fox_in_the_box":
      return finalThird ? withY(target.y + forward * balance.foxPush * e) : target;
    case "hole_player":
      return buildUp ? target : withY(target.y + forward * balance.holePush * e);
    case "anchor_man":
      return withY(target.y - forward * balance.anchorDrop * e);
    case "orchestrator":
      return buildUp ? withY(target.y - forward * balance.orchestratorDrop * e) : target;
    case "cross_specialist": {
      if (role !== "W") return target;
      const wanted = Math.max(Math.abs(offCentre), balance.crossHugOffCentre);
      return withX(50 + side * (Math.abs(offCentre) + (wanted - Math.abs(offCentre)) * e));
    }
    case "prolific_winger":
      return role === "W" && !finalThird ? withX(target.x + side * balance.prolificWidth * e) : target;
    case "roaming_flank":
      return role === "W" ? inward(balance.roamingInward * e, balance.halfSpaceOffCentre) : target;
    case "creative_playmaker":
      if (role === "W") return inward(balance.playmakerInward * e, balance.halfSpaceOffCentre);
      return buildUp ? target : withY(target.y - forward * balance.playmakerDrop * e);
    case "offensive_fullback":
      return role === "FB" && !buildUp ? withY(target.y + forward * balance.offensiveFullbackPush * e) : target;
    case "defensive_fullback":
      return role === "FB" && !buildUp ? withY(target.y - forward * balance.defensiveFullbackDrop * e) : target;
    case "fullback_finisher":
      return role === "FB" && !buildUp ? inward(balance.finisherInward * e, balance.halfSpaceOffCentre) : target;
    case "build_up":
      if (role !== "CB" || !buildUp) return target;
      return {
        x: clamp(target.x + side * balance.buildUpSplit * e, margin, 100 - margin),
        y: clamp(target.y - forward * balance.buildUpDrop * e, 3, 97),
      };
    case "target_man":
      return role === "ST" ? inward(balance.targetManCentre * e, 0) : target;
    default:
      return target;
  }
}

/** ST7: the SS anchor sits this much deeper than the ST slot (units, toward the own goal). */
export function getSecondStrikerAnchorShift(position: string | null | undefined): number {
  return String(position ?? "").trim().toUpperCase() === "SS" ? PLAYER_STYLE_BALANCE.secondStrikerDepth : 0;
}

// ─── Keepers ────────────────────────────────────────────────────────────────

export type KeeperSweepTuning = { maxDepth: number; halfWidth: number; chance: number };

/** PB6 G5: the keeper's sweeping zone and chance (balance unchanged without a style). */
export function getKeeperStyleSweep(
  balance: KeeperSweepTuning,
  active: ActivePlayerStyle | null | undefined,
  speed: number | null | undefined,
): KeeperSweepTuning {
  if (!active) return balance;
  const e = active.strength;
  const b = PLAYER_STYLE_BALANCE;
  if (active.style === "offensive_goalkeeper") {
    const depth = scaleStyleMultiplier(b.offensiveSweepDepth, e);
    const pace = clamp((Number(speed ?? 60) - 70) / 30, -1, 1);
    return {
      maxDepth: balance.maxDepth * depth,
      halfWidth: balance.halfWidth * (1 + (depth - 1) * 0.5),
      chance: clamp(balance.chance + b.offensiveSweepChance * pace * e, 0.5, 0.95),
    };
  }
  if (active.style === "defensive_goalkeeper") {
    return {
      maxDepth: balance.maxDepth * scaleStyleMultiplier(b.defensiveSweepDepth, e),
      halfWidth: balance.halfWidth,
      chance: clamp(balance.chance + b.defensiveSweepChance * e, 0.5, 0.95),
    };
  }
  return balance;
}

/** PB6 G6: how far the keeper comes out at a forward through on goal (units). */
export function getKeeperStyleRushOut(active: ActivePlayerStyle | null | undefined): number {
  const b = PLAYER_STYLE_BALANCE;
  if (active?.style === "offensive_goalkeeper") return b.keeperRushOut + (b.offensiveRushOut - b.keeperRushOut) * active.strength;
  if (active?.style === "defensive_goalkeeper") return b.keeperRushOut + (b.defensiveRushOut - b.keeperRushOut) * active.strength;
  return b.keeperRushOut;
}

/** PB6 11.3: extra units off the line while his team has the ball (+ = further out). */
export function getKeeperStyleHoldShift(
  active: ActivePlayerStyle | null | undefined,
  defensiveLine: number | null | undefined,
): number {
  if (!active) return 0;
  const b = PLAYER_STYLE_BALANCE;
  if (active.style === "offensive_goalkeeper") {
    return (b.offensiveHoldUp + (Number(defensiveLine ?? 0) > 0.6 ? b.offensiveHighLineUp : 0)) * active.strength;
  }
  if (active.style === "defensive_goalkeeper") return -b.defensiveHoldBack * active.strength;
  return 0;
}

/** PB6 15: a chip against an advanced keeper of this style is tried more often (×). */
export function getKeeperStyleChipExposure(active: ActivePlayerStyle | null | undefined): number {
  return active?.style === "offensive_goalkeeper"
    ? scaleStyleMultiplier(PLAYER_STYLE_BALANCE.offensiveChipExposure, active.strength)
    : 1;
}

/**
 * PB6 15: the defensive keeper's close-range reflexes. Goal chance after the
 * save bonus; unchanged without that style or beyond the distance.
 */
export function applyKeeperStyleCloseSave(input: {
  goalChance: number;
  active: ActivePlayerStyle | null | undefined;
  distanceMeters: number;
  reflex: number | null | undefined;
}): number {
  const b = PLAYER_STYLE_BALANCE;
  if (input.active?.style !== "defensive_goalkeeper" || input.distanceMeters > b.defensiveCloseMeters) {
    return input.goalChance;
  }
  const bonus = b.defensiveCloseSave * playerStyleQuality(input.reflex) * input.active.strength;
  return Math.max(input.goalChance * 0.5, input.goalChance - bonus);
}
