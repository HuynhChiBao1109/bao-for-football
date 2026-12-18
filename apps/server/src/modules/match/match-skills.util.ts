import { EPlayerSkill } from "src/modules/player/enum/player-skill.enum";
import { EMatchEvent } from "./enums";

export type SkillContext = {
  /** logic.md 5.0: the shooter's finishing. */
  actorFinish: number;
  actorDribbling: number;
  actorSpeed: number;
  keeperReflex: number;
  keeperDiving: number;
  keeperReach: number;
  defenderTackle: number;
  attackScore: number;
  defenseScore: number;
  /** logic.md 8.3 DS1: the rest of the duel stats (70 when unknown). */
  actorAcceleration?: number;
  actorBalance?: number;
  defenderAcceleration?: number;
  defenderBalance?: number;
  defenderSpeed?: number;
  random: () => number;
};

export type SkillActivation = {
  skill: EPlayerSkill;
  label: string;
  attackBonus: number;
  defensePenalty: number;
  event: EMatchEvent | null;
  dribbleSuccess?: boolean;
  /** DS1: the chance the take-on had (dribble skills). */
  dribbleChance?: number;
};

export type TrajectoryPoint = { x: number; y: number };

const SKILL_META: Record<
  EPlayerSkill,
  { label: string; triggerThreshold: number; attackRole?: string[] }
> = {
  [EPlayerSkill.SHOOT_THUNDER]: {
    label: "Thunder Shot",
    triggerThreshold: 0.34,
    attackRole: ["ST", "LW", "RW", "LST", "RST", "CF", "CAM"],
  },
  [EPlayerSkill.DRIBBLE_MAGIC]: {
    label: "Magic Dribble",
    triggerThreshold: 0.42,
    attackRole: ["LW", "RW", "ST", "LST", "RST", "LM", "RM", "LCM", "CM", "RCM", "CAM"],
  },
  [EPlayerSkill.TANK_TACKLE]: {
    label: "Tank Tackle",
    triggerThreshold: 0.38,
    attackRole: ["CB", "LB", "RB", "DM", "CDM", "CM", "LCM", "RCM"],
  },
  [EPlayerSkill.LIGHTNING_DRIBBLE]: {
    label: "Lightning Dribble",
    triggerThreshold: 0.32,
    attackRole: ["LW", "RW", "ST", "LST", "RST", "CF", "LM", "RM", "CAM", "CM"],
  },
  [EPlayerSkill.KAISER_SHOT]: {
    label: "Kaiser Shot",
    triggerThreshold: 0.36,
    attackRole: ["ST", "CF", "LST", "RST", "CAM", "LW", "RW"],
  },
  [EPlayerSkill.EAGLE_EYE]: {
    label: "Eagle Eye",
    triggerThreshold: 0.34,
    attackRole: ["DM", "CDM", "CM", "LCM", "RCM", "CAM", "CB"],
  },
  [EPlayerSkill.IRON_GRIP]: {
    label: "Iron Grip",
    triggerThreshold: 0.3,
    attackRole: ["GK"],
  },
  [EPlayerSkill.ARC_CROSS]: {
    label: "Arc Cross",
    triggerThreshold: 0.32,
    attackRole: ["RB", "LB", "RWB", "LWB", "RM", "LM", "RW", "LW", "FB"],
  },
  [EPlayerSkill.CRESCENT_SHOT]: {
    label: "Crescent Shot",
    triggerThreshold: 0.34,
    attackRole: ["LW", "RW", "LM", "RM", "CAM", "ST", "LST", "RST", "CF", "SS"],
  },
};

export type SkillPhase = "shoot" | "dribble" | "tackle" | "build_up" | "save" | "cross";

/** Which skills can fire in which situation, in priority order. */
const SKILLS_BY_PHASE: Record<SkillPhase, EPlayerSkill[]> = {
  shoot: [EPlayerSkill.KAISER_SHOT, EPlayerSkill.SHOOT_THUNDER, EPlayerSkill.CRESCENT_SHOT],
  dribble: [EPlayerSkill.LIGHTNING_DRIBBLE, EPlayerSkill.DRIBBLE_MAGIC],
  tackle: [EPlayerSkill.TANK_TACKLE],
  build_up: [EPlayerSkill.EAGLE_EYE],
  save: [EPlayerSkill.IRON_GRIP],
  cross: [EPlayerSkill.ARC_CROSS],
};

/** logic.md 8.2 SK1–SK6: how the rage bar fills, and the readiness the AI sees. */
export const SKILL_CHARGE_RULES = Object.freeze({
  /** SK4: after a use the bar restarts this far below zero (shown as 0). */
  cooldownCharge: 15,
  /** SK2: a single long frame (restart, celebration) counts at most this long. */
  maxFrameSeconds: 2,
  /** SK2: fill per second of presentation time. */
  passivePerSecond: {
    [EPlayerSkill.SHOOT_THUNDER]: 2.2,
    [EPlayerSkill.KAISER_SHOT]: 2.2,
    [EPlayerSkill.CRESCENT_SHOT]: 2.2,
    [EPlayerSkill.DRIBBLE_MAGIC]: 1.5,
    [EPlayerSkill.LIGHTNING_DRIBBLE]: 2,
    [EPlayerSkill.TANK_TACKLE]: 0.8,
    // logic.md 8.3 EE8: each use needs a forward in a first-time spot.
    [EPlayerSkill.EAGLE_EYE]: 2.2,
    [EPlayerSkill.IRON_GRIP]: 2,
    [EPlayerSkill.ARC_CROSS]: 2,
  } as Record<EPlayerSkill, number>,
  /** SK3: per frame of involvement. */
  involvement: {
    shotOnBallFinalThird: 4,
    dribbleOnBall: 3,
    eagleOnBallAttackingHalf: 2,
    arcOnBallWide: 3,
    tankNearCarrier: 0.5,
    ironGripDanger: 2,
  },
  finalThirdMeters: 35,
  attackingHalfMeters: 52,
  ownThirdMeters: 35,
  wideUnits: 14,
  nearCarrierUnits: 6,
  /** SK3: per take-on or forced duel of a dribble-skill holder. */
  takeOnCharge: 15,
  /** SK6: utility points the AI adds while a skill is charged. */
  readyShotBonus: 50,
  readyDribbleBonus: 40,
  readyCrossBonus: 45,
  /** SK11: a pass into a spot where a team-mate's charged shot skill is worth it (× completion). */
  // Small on purpose: at 18 / 20 the extra carrying and holding in the final
  // third left the striker beyond the line more often (Loki V1–V5 test 0.12 → 0.15).
  readyFeedBonus: 8,
  /** SK12: carrying into a spot where his own charged shot skill is worth it (× safety). */
  readyCarryToShotBonus: 8,
  /** EE10: Eagle Eye charged, nobody placed: keeping the ball this close to goal (m). */
  readyEagleHoldBonus: 15,
  readyEagleHoldMeters: 45,
});

/** logic.md 8.3 EE7: the chance a charged Eagle Eye holder plays the pass now. */
export const EAGLE_EYE_PLAY = Object.freeze({
  base: 0.7,
  /** Per 30 points of vision above 70. */
  vision: 0.1,
  /** Per 30 points of attack awareness above 70. */
  awareness: 0.05,
  /** Per 0.30 of the forward's first-time xG above 0.10. */
  quality: 0.15,
  min: 0.6,
  max: 0.9,
});

export function getEagleEyePlayChance(input: {
  vision: number;
  attackAwareness: number;
  expectedGoal: number;
}): number {
  const chance =
    EAGLE_EYE_PLAY.base +
    (EAGLE_EYE_PLAY.vision * (input.vision - 70)) / 30 +
    (EAGLE_EYE_PLAY.awareness * (input.attackAwareness - 70)) / 30 +
    (EAGLE_EYE_PLAY.quality * (input.expectedGoal - 0.1)) / 0.3;
  return Math.min(EAGLE_EYE_PLAY.max, Math.max(EAGLE_EYE_PLAY.min, chance));
}

export const SHOT_SKILLS: ReadonlySet<EPlayerSkill> = new Set([
  EPlayerSkill.SHOOT_THUNDER,
  EPlayerSkill.KAISER_SHOT,
  EPlayerSkill.CRESCENT_SHOT,
]);
export const DRIBBLE_SKILLS: ReadonlySet<EPlayerSkill> = new Set([
  EPlayerSkill.DRIBBLE_MAGIC,
  EPlayerSkill.LIGHTNING_DRIBBLE,
]);

/** logic.md 8.5 IG1–IG5: Iron Grip, the keeper's spectacular save. */
export const IRON_GRIP_BALANCE = Object.freeze({
  /** Charge per second, and per shot on target he faces. */
  passiveChargePerSecond: 2,
  chargePerShotFaced: 20,
  /** IG2: only a real threat is worth the skill. */
  // logic.md 8.2: every shot on target qualifies.
  minGoalChance: 0,
  maxMeters: 200,
  /** IG3: rescue = base + (keeper quality − pivot) / scale, within [min, max]. */
  // 2026-12-17: lowered from 0.30 / 0.15–0.70 once the skill fired ≥ 2× a
  // match (batch: −0.2 goals per match on its own). Per-use effect, not frequency.
  rescueBase: 0.12,
  rescuePivot: 75,
  rescueScale: 60,
  minRescue: 0.08,
  maxRescue: 0.45,
  /** IG5: skill shots are harder to stop. */
  thunderPenalty: 0.15,
  kaiserPenalty: 0.1,
  /** IG4: extra share of the remaining catch chance. */
  catchBase: 0.35,
  catchScale: 80,
  minCatchBoost: 0.2,
  maxCatchBoost: 0.65,
});

/** IG3 / IG5: chance that Iron Grip saves a shot that would have gone in. */
export function getIronGripRescueChance(input: {
  /** gkKeeping·0.44 + gkReflex·0.34 + gkDiving·0.22, the engine's keeper quality. */
  keeperQuality: number;
  shotSkill?: EPlayerSkill | null;
}): number {
  const balance = IRON_GRIP_BALANCE;
  const skillPenalty =
    input.shotSkill === EPlayerSkill.SHOOT_THUNDER
      ? balance.thunderPenalty
      : input.shotSkill === EPlayerSkill.KAISER_SHOT
        ? balance.kaiserPenalty
        : 0;
  return clamp(
    balance.rescueBase + (input.keeperQuality - balance.rescuePivot) / balance.rescueScale - skillPenalty,
    balance.minRescue,
    balance.maxRescue,
  );
}

/** IG4: the catch chance once Iron Grip has stopped the shot. */
export function getIronGripCatchChance(baseCatchChance: number, gkKeeping: number): number {
  const balance = IRON_GRIP_BALANCE;
  const boost = clamp(
    balance.catchBase + (gkKeeping - balance.rescuePivot) / balance.catchScale,
    balance.minCatchBoost,
    balance.maxCatchBoost,
  );
  const base = clamp(baseCatchChance, 0, 1);
  return base + (1 - base) * boost;
}

/** logic.md 8.5 TT2: Tank Tackle through the receiver's first touch. */
export const TANK_RECEIVE_BALANCE = Object.freeze({
  /** He must get to the ball this quickly when it arrives. */
  maxSeconds: 0.8,
  /** Chance he goes for it once in reach (else he keeps the skill). */
  // logic.md 8.2 SK1: a full bar is used at once.
  attemptChance: 1,
  stealBase: 0.45,
  stealScale: 120,
  minSteal: 0.25,
  maxSteal: 0.75,
});

/** TT2: chance a tank's step-in wins the ball clean (else it is knocked loose). */
export function getTankReceiveStealChance(input: {
  tackle: number;
  /** Receiver's (dribbling + balance) / 2. */
  receiverControl: number;
}): number {
  const balance = TANK_RECEIVE_BALANCE;
  return clamp(
    balance.stealBase + (input.tackle - input.receiverControl) / balance.stealScale,
    balance.minSteal,
    balance.maxSteal,
  );
}

/** logic.md 8.5 AC1–AC4: Arc Cross, the whipped lofted cross. */
export const ARC_CROSS_BALANCE = Object.freeze({
  passiveChargePerSecond: 2,
  chargePerLoftedPass: 12,
  /** AC2: from wide, near enough to the goal, landing in front of it. */
  minWidthUnits: 14,
  /** Deep "early" crosses and diagonals from wide in the attacking half count. */
  maxGoalMeters: 75,
  /** Landing in the final third. */
  maxTargetGoalMeters: 52,
  /** AC3: landing spread share = base − loftedPass/100 × slope. */
  spreadBase: 0.55,
  spreadSlope: 0.25,
  minSpreadShare: 0.2,
  /** AC4: logit added to the attacker's aerial-duel odds. */
  duelBonus: 0.6,
  /** AC6: score points added to the attacker in the corner duel. */
  cornerDuelBonus: 8,
});

/** AC3: how much of the normal landing spread an Arc Cross keeps. */
export function getArcCrossSpreadShare(loftedPass: number): number {
  const balance = ARC_CROSS_BALANCE;
  return clamp(
    balance.spreadBase - (clamp(loftedPass, 0, 100) / 100) * balance.spreadSlope,
    balance.minSpreadShare,
    1,
  );
}

/** AC2: is this a crossing spot for Arc Cross? */
export function isArcCrossSpot(input: {
  ballX: number;
  goalMeters: number;
  /** Metres from the landing spot to the goal. */
  targetGoalMeters: number;
}): boolean {
  return (
    Math.abs(input.ballX - 50) >= ARC_CROSS_BALANCE.minWidthUnits &&
    input.goalMeters <= ARC_CROSS_BALANCE.maxGoalMeters &&
    input.targetGoalMeters <= ARC_CROSS_BALANCE.maxTargetGoalMeters
  );
}

/** logic.md 8.5 TV1–TV5: Crescent Shot, the outside-of-the-foot curler. */
export const CRESCENT_SHOT_BALANCE = Object.freeze({
  /** TV1: from the inside channel or the flank, not straight in front of goal. */
  minWidthUnits: 3,
  maxMeters: 36,
  /** TV1: the curler bends round bodies: KS1 limits for this skill. */
  // TV1: the curler is the tight-angle shot (KS1 for the others is 0.15).
  minAngleScore: 0.05,
  maxCoverage: 0.85,
  /** TV2: its own passive charge per second (× shootSkillChargeMultiplier). */
  passiveChargePerSecond: 2,
  /** TV6: what the AI adds once the skill is charged. */
  readyShotBonus: 16,
  readyCutInsideBonus: 1,
  /** TV3 */
  // logic.md 8.2 SK8 (SK7 had 0.7 / 0.5 / 0.7 / 0.03).
  errorShare: 0.6,
  openGoalExponent: 0.35,
  catchShare: 0.6,
  // logic.md 8.2 SK8 (2026-12-18, was 0.2): it has no share of the common skill bonus.
  goalBonus: 0.4,
  /** SK8: the curler from the edge of the box keeps its full bonus to 28 m (others 20 m). */
  rangeFullMeters: 48,
  /** TV4: aimed this far inside the far post: the curve brings it back in (units). */
  aimInsetUnits: 2.5,
  /** TV4: bulge of the curve, units: distance × share within [min, max]. */
  bulgeShare: 0.22,
  minBulge: 4.5,
  maxBulge: 7.5,
  /** TV5: cut-inside lane value per unit of cutInsideBias above 1. */
  cutInsideBiasValue: 0.5,
});

/**
 * logic.md 8.2 SK9: what the AI and the engine both read to decide whether a
 * shot is worth the charged skill. Mirrors SK8 (match-simulation
 * SHOT_SKILL_BALANCE, SHOT_CONVERSION_BALANCE): kept in step by a test.
 */
export const SKILL_SHOT_USE = Object.freeze({
  /** The skill is used only when its shot goes in at least this often. */
  minGoalChance: 0.25,
  /** Share of skill shots on target (KS4 aim error × 0.5 / × 0.6; measured 0.84 / 0.95 / 0.80). */
  onTargetShare: {
    [EPlayerSkill.SHOOT_THUNDER]: 0.84,
    [EPlayerSkill.KAISER_SHOT]: 0.9,
    [EPlayerSkill.CRESCENT_SHOT]: 0.75,
  } as Partial<Record<EPlayerSkill, number>>,
  /** SK8 bonus per skill: share of the common bonus × its full value + its own. */
  bonus: {
    [EPlayerSkill.SHOOT_THUNDER]: 0.6 * 0.24 + 0.3,
    [EPlayerSkill.KAISER_SHOT]: 0.6 * 0.22 + 0.18,
    [EPlayerSkill.CRESCENT_SHOT]: CRESCENT_SHOT_BALANCE.goalBonus,
  } as Partial<Record<EPlayerSkill, number>>,
  /** KS2: share of a normal block chance left (the curler gets none). */
  blockShare: {
    [EPlayerSkill.SHOOT_THUNDER]: 0.4,
    [EPlayerSkill.KAISER_SHOT]: 0.5,
    [EPlayerSkill.CRESCENT_SHOT]: 1,
  } as Partial<Record<EPlayerSkill, number>>,
  blockPerCoverage: 1.4,
  maxBlockChance: 0.75,
  /** SK8 range factor: (fullMeters − distance) / fadeMeters within [min, 1]. */
  rangeFullMeters: 40,
  rangeFadeMeters: 20,
  minRangeShare: 0.35,
  /** KS5: typical share of the saves a frozen keeper lets in (Kaiser). */
  kaiserFreezeShare: 0.17,
});

/** SK8: share of a skill shot's goal bonus kept at this distance. */
export function getSkillShotRangeShare(distanceToGoal: number, skill?: EPlayerSkill | null): number {
  const rules = SKILL_SHOT_USE;
  const fullMeters =
    skill === EPlayerSkill.CRESCENT_SHOT ? CRESCENT_SHOT_BALANCE.rangeFullMeters : rules.rangeFullMeters;
  return Math.min(
    1,
    Math.max(rules.minRangeShare, (fullMeters - distanceToGoal) / rules.rangeFadeMeters),
  );
}

/** SK9: the goal chance of this shot taken with the skill. */
export function estimateSkillShotGoalChance(input: {
  skill: EPlayerSkill;
  /** xG of the same shot without the skill (the AI's). */
  expectedGoal: number;
  distanceToGoal: number;
  /** Share of the goal the defenders cover, 0–1. */
  coverage: number;
}): number {
  const rules = SKILL_SHOT_USE;
  const bonus = rules.bonus[input.skill] ?? 0;
  const block = Math.min(
    rules.maxBlockChance,
    Math.max(0, input.coverage) * rules.blockPerCoverage * (rules.blockShare[input.skill] ?? 1),
  );
  const onTarget = (rules.onTargetShare[input.skill] ?? 0.6) * (1 - block);
  const rangeShare = getSkillShotRangeShare(input.distanceToGoal, input.skill);
  const chance = Math.max(0, input.expectedGoal) + onTarget * rangeShare * bonus;
  // KS5: Kaiser also freezes the keeper on part of the shots he would have
  // saved; a long shot is an easy save, so this fades with range too.
  return input.skill === EPlayerSkill.KAISER_SHOT
    ? chance + onTarget * (1 - Math.min(1, chance)) * rules.kaiserFreezeShare * rangeShare
    : chance;
}

/** SK9: use the charged shot skill on this shot, or keep the bar for a better one. */
export function isSkillShotWorthIt(input: Parameters<typeof estimateSkillShotGoalChance>[0]): boolean {
  return estimateSkillShotGoalChance(input) >= SKILL_SHOT_USE.minGoalChance;
}

/** TV1: is the shooter wide enough for the curler to make sense? */
export function isCrescentShotSpot(input: { ballX: number; goalMeters: number }): boolean {
  return (
    Math.abs(input.ballX - 50) >= CRESCENT_SHOT_BALANCE.minWidthUnits &&
    input.goalMeters <= CRESCENT_SHOT_BALANCE.maxMeters
  );
}

/**
 * TV4: the banana curve. The ball bulges out beyond the far post, on the side
 * it travels toward, then bends back in; `bulge` is in pitch units.
 */
export function getCrescentCurve(input: {
  from: TrajectoryPoint;
  aim: TrajectoryPoint;
}): { curveSide: number; curveStrength: number } {
  const lateral = Math.sign(input.aim.x - input.from.x) || (input.from.x <= 50 ? 1 : -1);
  const length = Math.hypot(input.aim.x - input.from.x, input.aim.y - input.from.y);
  return {
    curveSide: lateral,
    curveStrength: clamp(
      length * CRESCENT_SHOT_BALANCE.bulgeShare,
      CRESCENT_SHOT_BALANCE.minBulge,
      CRESCENT_SHOT_BALANCE.maxBulge,
    ),
  };
}

/** AM is the same position as CAM; the lists only name CAM. */
const ROLE_ALIASES: Record<string, string> = { AM: "CAM", LAM: "CAM", RAM: "CAM" };

export function isSkillAllowedForRole(skill: EPlayerSkill, role: string): boolean {
  const allowed = SKILL_META[skill]?.attackRole;
  const value = String(role ?? "").toUpperCase();
  return !allowed || allowed.includes(ROLE_ALIASES[value] ?? value);
}

/**
 * The single skill gate (plan.md 1.2): a skill fires only if the player owns
 * it, its charge is full, the situation (phase) matches and the player's role
 * is allowed to use it. Skills fire automatically when all hold (AI auto
 * mode); coach control comes in Phase 3.2.
 */
export function tryActivateSkill(input: {
  skills: EPlayerSkill[];
  charges: Array<{ skill: EPlayerSkill; charge: number }>;
  role: string;
  phase: SkillPhase;
}): EPlayerSkill | null {
  for (const skill of SKILLS_BY_PHASE[input.phase]) {
    if (!input.skills.includes(skill)) continue;
    const charge = input.charges.find((item) => item.skill === skill)?.charge ?? 0;
    if (charge < 100) continue;
    if (!isSkillAllowedForRole(skill, input.role)) continue;
    return skill;
  }
  return null;
}

export function resolveSkillActivation(
  skill: EPlayerSkill,
  context: SkillContext,
): SkillActivation {
  if (skill === EPlayerSkill.SHOOT_THUNDER) {
    const keeperPenalty =
      context.keeperReflex * 0.18 + context.keeperDiving * 0.14 + context.keeperReach * 0.1;

    return {
      skill,
      label: SKILL_META[skill].label,
      attackBonus: 28 + context.actorFinish * 0.16,
      defensePenalty: keeperPenalty * 0.55,
      event: EMatchEvent.SKILL_USED,
    };
  }

  if (skill === EPlayerSkill.DRIBBLE_MAGIC || skill === EPlayerSkill.LIGHTNING_DRIBBLE) {
    // logic.md 8.3 DS1: a chance from both players' stats, never certain.
    const chance = getSkillTakeOnChance({
      skill,
      carrier: {
        dribbling: context.actorDribbling,
        tackle: 0,
        balance: context.actorBalance ?? 70,
        acceleration: context.actorAcceleration ?? 70,
        speed: context.actorSpeed,
      },
      defender: {
        dribbling: 0,
        tackle: context.defenderTackle,
        balance: context.defenderBalance ?? 70,
        acceleration: context.defenderAcceleration ?? 70,
        speed: context.defenderSpeed ?? 70,
      },
    });
    const isLightning = skill === EPlayerSkill.LIGHTNING_DRIBBLE;

    return {
      skill,
      label: SKILL_META[skill].label,
      attackBonus: isLightning
        ? 24 + context.actorDribbling * 0.16 + context.actorSpeed * 0.12
        : 12 + context.actorDribbling * 0.1,
      defensePenalty: isLightning ? 18 + context.defenderTackle * 0.36 : context.defenderTackle * 0.28,
      event: EMatchEvent.SKILL_USED,
      dribbleSuccess: context.random() < chance,
      dribbleChance: chance,
    };
  }

  if (skill === EPlayerSkill.TANK_TACKLE) {
    const tacklePower = context.defenderTackle * 0.48 + context.defenseScore * 0.08;

    return {
      skill,
      label: SKILL_META[skill].label,
      attackBonus: 0,
      defensePenalty: 24 + tacklePower * 0.18,
      event: EMatchEvent.SKILL_USED,
      dribbleSuccess:
        tacklePower + context.random() * 30 >
        context.actorDribbling * 0.62 + context.actorSpeed * 0.24,
    };
  }

  if (skill === EPlayerSkill.KAISER_SHOT) {
    const keeperStability =
      context.keeperReflex * 0.16 + context.keeperDiving * 0.1 + context.keeperReach * 0.08;

    return {
      skill,
      label: SKILL_META[skill].label,
      attackBonus: 32 + context.actorFinish * 0.2,
      defensePenalty: keeperStability * 0.62,
      event: EMatchEvent.SKILL_USED,
    };
  }

  if (
    skill === EPlayerSkill.IRON_GRIP ||
    skill === EPlayerSkill.ARC_CROSS ||
    skill === EPlayerSkill.CRESCENT_SHOT
  ) {
    // logic.md 8.5: their effects live where they act (shot resolver, lofted
    // landing, aerial duel); here they only carry the label.
    return {
      skill,
      label: SKILL_META[skill].label,
      attackBonus: 0,
      defensePenalty: 0,
      event: EMatchEvent.SKILL_USED,
    };
  }

  if (skill === EPlayerSkill.EAGLE_EYE) {
    const fieldScan = context.attackScore * 0.18 + context.actorSpeed * 0.08;

    return {
      skill,
      label: SKILL_META[skill].label,
      attackBonus: 24 + fieldScan,
      defensePenalty: context.defenderTackle * 0.2,
      event: EMatchEvent.SKILL_USED,
    };
  }

  return {
    skill,
    label: "Skill",
    attackBonus: 0,
    defensePenalty: 0,
    event: null,
  };
}

export function buildThunderShotTrajectory(
  fromX: number,
  fromY: number,
  goalY: number,
  side: "home" | "away",
  segments: number,
  random: () => number,
): TrajectoryPoint[] {
  const points: TrajectoryPoint[] = [{ x: fromX, y: fromY }];
  const totalSteps = Math.max(4, segments);
  const targetX = clamp(50 + (random() - 0.5) * 10, 42, 58);
  const lightningPhase = random() * Math.PI;

  for (let index = 1; index <= totalSteps; index += 1) {
    const progress = index / totalSteps;
    const zigzag = Math.sin(progress * Math.PI * 5 + lightningPhase) * (1 - progress) * 1.8;
    const x = clamp(lerp(fromX, targetX, progress) + zigzag, 8, 92);
    const y = clamp(fromY + (goalY - fromY) * progress, 6, 94);
    points.push({ x, y });
  }

  points[points.length - 1] = { x: targetX, y: clamp(goalY, 6, 94) };
  return points;
}

/**
 * logic.md 8.3 DS1–DS8. Every number here is the end of a range: where in the
 * range a move lands depends on the two players' stats and a seeded roll.
 */
export const SKILL_DRIBBLE_BALANCE = Object.freeze({
  /** DS2: metres he ends beyond the defender, toward goal: [scrappy, clean]. */
  pastMeters: { magic: [1.6, 4], lightning: [2.6, 5.8] },
  /** DS2: metres to the side of the defender he ends: [scrappy, clean]. */
  sideMeters: [1.3, 2.3],
  /** DS3: the path passes the defender this much wider than the end point (metres). */
  passMarginMeters: 0.4,
  /** DS2: longest move in one frame (metres); a defender further away is only reached and gone beside. */
  maxMoveMeters: { magic: 7.5, lightning: 10 },
  /** DS7: forward burst when nobody is left in front (metres): [slow, quick]. */
  burstMeters: { magic: [2, 3.5], lightning: [3.5, 6] },
  /** DS7: the defender counts as passed once the carrier is this far goal-side (metres). */
  alreadyPastMeters: 0.5,
  /** DS2: rating gap (stat points) that moves cleanness from 0.5 to 0 or 1. */
  cleannessScale: 60,
  /** DS2: share of cleanness left to the roll of the day. */
  cleannessRandomShare: 0.5,
  /** DS1: rating points the skill itself is worth in the take-on. */
  // logic.md 8.2 SK7: used 2–4 times a match, so worth less per use (were 7 / 14).
  takeOnBonus: { magic: 5, lightning: 10 },
  /** DS1: rating gap that moves the take-on chance along the logistic curve. */
  takeOnScale: 18,
  /** DS1: a skill take-on is never certain and never hopeless. */
  takeOnRange: [0.15, 0.95],
  /** DS8: ease from distance: none at the first value (metres), full at the second. */
  easeDistanceMeters: [3.5, 8],
  /** DS8: largest ease (a skill move is never certain). */
  maxEase: 0.9,
  /** DS5: lunge of the beaten defender (metres): [slow, quick]. */
  lungeMeters: [0.5, 1.4],
  /** DS5: chance the beaten defender also loses the next frame, for an even duel. */
  turnSlowBase: 0.6,
  /** DS5: limits of that chance. */
  turnSlowRange: [0.15, 0.92],
  /** DS6: chance to get away from a second, different presser, for an even duel. */
  evadeBase: { magic: 0.72, lightning: 0.84 },
  /** DS6: limits of that chance. */
  evadeRange: [0.45, 0.95],
  /** DS2: keep the end point this far inside the touchlines and goal lines (units). */
  edgeUnits: 4,
});

const PITCH_WIDTH_METERS = 68;
const PITCH_LENGTH_METERS = 105;

type DribbleSkill = EPlayerSkill.DRIBBLE_MAGIC | EPlayerSkill.LIGHTNING_DRIBBLE;

/** The stats a dribble duel is fought with (0–100). */
export type DribbleDuelStats = {
  dribbling: number;
  tackle: number;
  balance: number;
  acceleration: number;
  speed: number;
};

/** DS2: the carrier's side of the duel: close control first, then quick feet. */
function getDribblerRating(stats: DribbleDuelStats) {
  return stats.dribbling * 0.45 + stats.acceleration * 0.25 + stats.balance * 0.15 + stats.speed * 0.15;
}

/** DS2 / DS5: the defender's side: winning the ball, then turning and keeping up. */
function getStopperRating(stats: DribbleDuelStats) {
  return stats.tackle * 0.45 + stats.acceleration * 0.25 + stats.balance * 0.15 + stats.speed * 0.15;
}

/**
 * DS1: the take-on chance of a dribble skill against a set defender (no ease
 * yet): a logistic curve of the rating gap plus what the skill is worth.
 */
export function getSkillTakeOnChance(input: {
  skill: DribbleSkill;
  carrier: DribbleDuelStats;
  defender: DribbleDuelStats;
}) {
  const balance = SKILL_DRIBBLE_BALANCE;
  const isLightning = input.skill === EPlayerSkill.LIGHTNING_DRIBBLE;
  const carrier =
    getDribblerRating(input.carrier) + (isLightning ? (input.carrier.speed - 70) * 0.15 : 0);
  const edge =
    carrier +
    (isLightning ? balance.takeOnBonus.lightning : balance.takeOnBonus.magic) -
    getStopperRating(input.defender);
  return clamp(
    1 / (1 + Math.exp(-edge / balance.takeOnScale)),
    balance.takeOnRange[0],
    balance.takeOnRange[1],
  );
}

/**
 * DS8: how easy the duel is before stats count: a defender far from the ball,
 * moving the wrong way, or still getting up beats nobody. 0 = a set defender
 * right on the ball.
 */
export function getSkillDribbleEase(input: {
  defenderDistanceMeters: number;
  /** −1..1: his velocity toward the carrier (1) or away from him (−1), scaled by how fast. */
  defenderMomentumToward: number;
  defenderRecovering: boolean;
}): number {
  const balance = SKILL_DRIBBLE_BALANCE;
  const [near, far] = balance.easeDistanceMeters;
  const distanceEase = clamp01((input.defenderDistanceMeters - near) / (far - near));
  const wrongFooted = clamp01(-input.defenderMomentumToward);
  return clamp(
    Math.max(distanceEase * 0.85, wrongFooted * 0.7, input.defenderRecovering ? 0.8 : 0),
    0,
    balance.maxEase,
  );
}

/** DS8: the skill's own success chance, raised in an easy duel. */
export function applySkillDribbleEase(baseChance: number, ease: number) {
  return clamp01(baseChance + (1 - clamp01(baseChance)) * clamp01(ease));
}

/**
 * DS2: 0 = barely got past, 1 = left him for dead. Stats set the mean, the
 * roll spreads it, an easy duel makes it cleaner.
 */
export function getSkillDribbleCleanness(input: {
  skill: DribbleSkill;
  carrier: DribbleDuelStats;
  defender: DribbleDuelStats | null;
  ease: number;
  roll: number;
}) {
  const balance = SKILL_DRIBBLE_BALANCE;
  const carrier =
    getDribblerRating(input.carrier) +
    (input.skill === EPlayerSkill.LIGHTNING_DRIBBLE ? (input.carrier.speed - 70) * 0.15 : 0);
  const defender = input.defender ? getStopperRating(input.defender) : carrier - balance.cleannessScale / 2;
  const statEdge = (carrier - defender) / balance.cleannessScale;
  return clamp01(
    0.5 +
      statEdge * (1 - balance.cleannessRandomShare) +
      (input.roll - 0.5) * balance.cleannessRandomShare +
      clamp01(input.ease) * 0.3,
  );
}

/** DS5: chance the beaten defender also loses the next frame turning round. */
export function getBeatenDefenderTurnSlowChance(input: {
  carrier: DribbleDuelStats;
  defender: DribbleDuelStats;
  ease: number;
}) {
  const balance = SKILL_DRIBBLE_BALANCE;
  const carrierFeet = input.carrier.dribbling * 0.5 + input.carrier.acceleration * 0.3 + input.carrier.balance * 0.2;
  const defenderTurn = input.defender.balance * 0.4 + input.defender.acceleration * 0.4 + input.defender.speed * 0.2;
  return clamp(
    balance.turnSlowBase + (carrierFeet - defenderTurn) / 100 + clamp01(input.ease) * 0.2,
    balance.turnSlowRange[0],
    balance.turnSlowRange[1],
  );
}

/** DS5: how far the beaten defender lunges at the ball (metres). */
export function getBeatenDefenderLungeMeters(defender: DribbleDuelStats) {
  const [slow, quick] = SKILL_DRIBBLE_BALANCE.lungeMeters;
  return slow + (quick - slow) * clamp01((defender.acceleration * 0.6 + defender.speed * 0.4 - 40) / 55);
}

/** DS6: chance to get away from a second presser who did not take part in the duel. */
export function getSkillDribbleEvadeChance(input: {
  skill: DribbleSkill;
  carrier: DribbleDuelStats;
  presser: DribbleDuelStats;
}) {
  const balance = SKILL_DRIBBLE_BALANCE;
  const base =
    input.skill === EPlayerSkill.LIGHTNING_DRIBBLE ? balance.evadeBase.lightning : balance.evadeBase.magic;
  return clamp(
    base + (getDribblerRating(input.carrier) - getStopperRating(input.presser)) / 200,
    balance.evadeRange[0],
    balance.evadeRange[1],
  );
}

function clamp01(value: number) {
  return Math.min(1, Math.max(0, value));
}

export type SkillDribbleMove = {
  /** Where the carrier and the ball are at the end of the frame. */
  end: TrajectoryPoint;
  /** The point beside the defender the path goes through; null for a straight burst (DS7). */
  around: TrajectoryPoint | null;
  /** -1 = passes him on the lower-x side, 1 = on the higher-x side. */
  passSide: -1 | 1;
};

/**
 * logic.md 8.3 DS2 / DS7: a successful dribble skill ends on the goal side of
 * the defender, to one side of him, not at the short carry target the AI had
 * picked before the skill fired.
 */
export function resolveSkillDribbleMove(input: {
  skill: DribbleSkill;
  /** Attacking side: home attacks toward y = 0, away toward y = 100. */
  side: "home" | "away";
  carrier: TrajectoryPoint;
  defender: TrajectoryPoint | null;
  /** Where the AI wanted to go. */
  aim: TrajectoryPoint;
  /** DS2: 0–1 from getSkillDribbleCleanness. */
  cleanness: number;
}): SkillDribbleMove {
  const balance = SKILL_DRIBBLE_BALANCE;
  const kind = input.skill === EPlayerSkill.LIGHTNING_DRIBBLE ? "lightning" : "magic";
  const cleanness = clamp01(input.cleanness);
  const within = (range: readonly number[]) => range[0] + (range[1] - range[0]) * cleanness;
  const direction = input.side === "home" ? -1 : 1;
  const toMeters = (point: TrajectoryPoint) => ({
    x: (point.x * PITCH_WIDTH_METERS) / 100,
    y: (point.y * PITCH_LENGTH_METERS) / 100,
  });
  const toUnits = (point: TrajectoryPoint) => ({
    x: (point.x * 100) / PITCH_WIDTH_METERS,
    y: (point.y * 100) / PITCH_LENGTH_METERS,
  });
  const keepOnPitch = (point: TrajectoryPoint) => ({
    x: clamp(point.x, balance.edgeUnits, 100 - balance.edgeUnits),
    y: clamp(point.y, balance.edgeUnits, 100 - balance.edgeUnits),
  });
  const carrier = toMeters(input.carrier);
  const aim = toMeters(input.aim);
  const defender = input.defender ? toMeters(input.defender) : null;
  const goalSideOfDefender = defender ? (carrier.y - defender.y) * direction : 0;

  // DS7: nobody left in front: a straight burst the way the AI wanted to go.
  if (!defender || goalSideOfDefender >= balance.alreadyPastMeters) {
    const toAim = { x: aim.x - carrier.x, y: aim.y - carrier.y };
    const forward = { x: toAim.x, y: Math.max(0, toAim.y * direction) * direction };
    const length = Math.hypot(forward.x, forward.y);
    const heading = length > 0.3 ? { x: forward.x / length, y: forward.y / length } : { x: 0, y: direction };
    const burst = within(balance.burstMeters[kind]);
    return {
      end: keepOnPitch(toUnits({ x: carrier.x + heading.x * burst, y: carrier.y + heading.y * burst })),
      around: null,
      passSide: heading.x >= 0 ? 1 : -1,
    };
  }

  // DS2: the side he goes past: where the AI wanted to go, else the side he is
  // already on, else the side with more room.
  const pitchCentre = PITCH_WIDTH_METERS / 2;
  const roomSide: -1 | 1 = defender.x <= pitchCentre ? 1 : -1;
  const preferred: -1 | 1 =
    Math.abs(aim.x - defender.x) >= 0.4
      ? aim.x > defender.x
        ? 1
        : -1
      : Math.abs(carrier.x - defender.x) >= 0.25
        ? carrier.x > defender.x
          ? 1
          : -1
        : roomSide;
  const sideMeters = within(balance.sideMeters);
  const passMeters = sideMeters + balance.passMarginMeters;
  const minX = (balance.edgeUnits * PITCH_WIDTH_METERS) / 100;
  const maxX = PITCH_WIDTH_METERS - minX;
  const fits = (side: -1 | 1) => {
    const x = defender.x + side * passMeters;
    return x >= minX && x <= maxX;
  };
  const passSide: -1 | 1 = fits(preferred) ? preferred : (-preferred as -1 | 1);
  let end = {
    x: defender.x + passSide * sideMeters,
    y: defender.y + direction * within(balance.pastMeters[kind]),
  };
  const move = { x: end.x - carrier.x, y: end.y - carrier.y };
  const moveLength = Math.hypot(move.x, move.y);
  const maxMove = balance.maxMoveMeters[kind];
  if (moveLength > maxMove) {
    end = { x: carrier.x + (move.x / moveLength) * maxMove, y: carrier.y + (move.y / moveLength) * maxMove };
  }
  const around = { x: defender.x + passSide * passMeters, y: defender.y };

  return {
    end: keepOnPitch(toUnits(end)),
    around: keepOnPitch(toUnits(around)),
    passSide,
  };
}

/**
 * logic.md 8.3 DS3: the ball (and the carrier with it) goes round the
 * defender through `around`, smoothly. Magic first shows the ball to the other
 * side; Lightning covers most of the ground early.
 */
export function buildSkillDribbleTrajectory(input: {
  skill: DribbleSkill;
  from: TrajectoryPoint;
  move: SkillDribbleMove;
  segments: number;
}): TrajectoryPoint[] {
  const { from, move } = input;
  const totalSteps = Math.max(6, input.segments);
  const isLightning = input.skill === EPlayerSkill.LIGHTNING_DRIBBLE;
  // A quadratic curve through `around` halfway: control = 2·around − (from + end) / 2.
  const control = move.around
    ? {
        x: 2 * move.around.x - (from.x + move.end.x) / 2,
        y: 2 * move.around.y - (from.y + move.end.y) / 2,
      }
    : { x: (from.x + move.end.x) / 2, y: (from.y + move.end.y) / 2 };
  const points: TrajectoryPoint[] = [{ x: from.x, y: from.y }];

  for (let index = 1; index <= totalSteps; index += 1) {
    const progress = index / totalSteps;
    const t = isLightning ? 1 - Math.pow(1 - progress, 1.45) : progress;
    const x =
      (1 - t) * (1 - t) * from.x + 2 * t * (1 - t) * control.x + t * t * move.end.x;
    const y =
      (1 - t) * (1 - t) * from.y + 2 * t * (1 - t) * control.y + t * t * move.end.y;
    // Magic: a feint the other way over the first third.
    const feint =
      !isLightning && move.around && progress < 0.34
        ? -move.passSide * Math.sin((progress / 0.34) * Math.PI) * 1.2
        : 0;
    points.push({ x: clamp(x + feint, 2, 98), y: clamp(y, 2, 98) });
  }

  points[points.length - 1] = { x: move.end.x, y: move.end.y };
  return points;
}

export function buildMagicDribbleTrajectory(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  segments: number,
  random: () => number,
): TrajectoryPoint[] {
  const points: TrajectoryPoint[] = [{ x: fromX, y: fromY }];
  const totalSteps = Math.max(4, segments);
  // One side for the whole move: a fresh side per point made the ball jitter (DS3).
  const curveSide = random() > 0.5 ? 1 : -1;

  for (let index = 1; index <= totalSteps; index += 1) {
    const progress = index / totalSteps;
    const curve = Math.sin(progress * Math.PI) * 6 * curveSide;
    const x = clamp(fromX + (toX - fromX) * progress + curve, 8, 92);
    const y = clamp(fromY + (toY - fromY) * progress, 6, 94);
    points.push({ x, y });
  }

  return points;
}

export function buildLightningDribbleTrajectory(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  segments: number,
  random: () => number,
): TrajectoryPoint[] {
  const points: TrajectoryPoint[] = [{ x: fromX, y: fromY }];
  const totalSteps = Math.max(6, segments);
  const side = random() > 0.5 ? 1 : -1;

  for (let index = 1; index <= totalSteps; index += 1) {
    const progress = index / totalSteps;
    const burstProgress = 1 - Math.pow(1 - progress, 1.45);
    const evadeArc = Math.sin(progress * Math.PI) * side * 4.8;
    const firstTouchCut = Math.sin(progress * Math.PI * 2) * side * (1 - progress) * 1.15;

    points.push({
      x: clamp(lerp(fromX, toX, progress) + evadeArc + firstTouchCut, 6, 94),
      y: clamp(lerp(fromY, toY, burstProgress), 5, 95),
    });
  }

  points[points.length - 1] = {
    x: clamp(toX, 6, 94),
    y: clamp(toY, 5, 95),
  };
  return points;
}

export function buildEagleEyePassTrajectory(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  side: "home" | "away",
  segments: number,
): TrajectoryPoint[] {
  const points: TrajectoryPoint[] = [{ x: fromX, y: fromY }];
  const totalSteps = Math.max(4, segments);
  const direction = side === "home" ? -1 : 1;
  const sideBend = fromX < toX ? 1 : -1;

  for (let index = 1; index <= totalSteps; index += 1) {
    const progress = index / totalSteps;
    const arc = Math.sin(progress * Math.PI);
    const scanBend = Math.sin(progress * Math.PI * 2) * 2.5;
    points.push({
      x: clamp(fromX + (toX - fromX) * progress + sideBend * arc * 5 + scanBend, 4, 96),
      y: clamp(fromY + (toY - fromY) * progress - direction * arc * 7.5, 4, 96),
    });
  }

  return points;
}

export function getSkillLabel(skill: EPlayerSkill | null): string {
  if (!skill) {
    return "Build-up";
  }
  return SKILL_META[skill]?.label ?? "Skill";
}

function lerp(from: number, to: number, progress: number) {
  return from + (to - from) * progress;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, Number(value.toFixed(2))));
}
