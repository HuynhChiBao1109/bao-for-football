/**
 * logic.md 5.8: player EXP, levels and stat points.
 *
 * A level gives stat points (G4); the manager spends them himself or lets the
 * auto spread do it (G5, G7–G9). Pure functions only: the match service awards
 * EXP with them at the end of a match, the player service spends the points,
 * the match roster and the player card add the stored growth on top of the
 * template stats.
 */

/** Engine stat keys that can grow (the stats of `players`, as the engine names them). */
export const GROWTH_STAT_KEYS = [
  "finish",
  "heading",
  "kickingPower",
  "lowPass",
  "loftedPass",
  "vision",
  "jumping",
  "attackAwareness",
  "defenseAwareness",
  "defensiveEngagement",
  "aggression",
  "setPieceTaking",
  "tackle",
  "balance",
  "dribbling",
  "acceleration",
  "speed",
  "stamina",
  "gkKeeping",
  "gkReflex",
  "gkDiving",
  "gkReach",
] as const;

export type GrowthStatKey = (typeof GROWTH_STAT_KEYS)[number];
export type GrowthStats = Partial<Record<GrowthStatKey, number>>;

export const PLAYER_PROGRESS_BALANCE = Object.freeze({
  maxLevel: 30,
  /** G2: OVR gained from level 1 to the max level. */
  ovrGainAtMax: 10,
  statCap: 99,
  /** L1: EXP from level L to L + 1 = round(base + perLevel·L + square·L²). */
  curve: { base: 30, perLevel: 8, square: 0.3 },
  /** X1–X7: EXP sources of one match. */
  exp: {
    played: 50,
    bench: 15,
    win: 30,
    draw: 15,
    goal: 20,
    assist: 12,
    save: 3,
    maxSaveExp: 15,
    cleanSheetKeeper: 20,
    cleanSheetDefender: 12,
    /** X7: the total is multiplied by 1 ± spread. */
    spread: 0.1,
  },
});

// ─── Level curve (L1–L3) ────────────────────────────────────────────────────

/** L1: EXP needed to go from `level` to `level + 1` (0 at the max level). */
export function getExpForNextLevel(level: number): number {
  if (level >= PLAYER_PROGRESS_BALANCE.maxLevel) return 0;
  const { base, perLevel, square } = PLAYER_PROGRESS_BALANCE.curve;
  return Math.round(base + perLevel * level + square * level * level);
}

/** Total EXP a player has when he reaches `level` (level 1 = 0). */
export function getTotalExpForLevel(level: number): number {
  let total = 0;
  for (let current = 1; current < Math.min(level, PLAYER_PROGRESS_BALANCE.maxLevel); current += 1) {
    total += getExpForNextLevel(current);
  }
  return total;
}

/** L3: EXP stops counting once the max level is reached. */
export function getMaxTotalExp(): number {
  return getTotalExpForLevel(PLAYER_PROGRESS_BALANCE.maxLevel);
}

export function getLevelForExp(totalExp: number): number {
  let level = 1;
  let remaining = Math.max(0, Math.floor(totalExp));
  while (level < PLAYER_PROGRESS_BALANCE.maxLevel && remaining >= getExpForNextLevel(level)) {
    remaining -= getExpForNextLevel(level);
    level += 1;
  }
  return level;
}

export function getLevelProgress(totalExp: number) {
  const level = getLevelForExp(totalExp);
  const isMax = level >= PLAYER_PROGRESS_BALANCE.maxLevel;
  return {
    level,
    isMax,
    expInLevel: isMax ? 0 : Math.max(0, Math.floor(totalExp) - getTotalExpForLevel(level)),
    expToNextLevel: getExpForNextLevel(level),
    totalExp: Math.min(Math.max(0, Math.floor(totalExp)), getMaxTotalExp()),
  };
}

// ─── OVR by position (G1) ───────────────────────────────────────────────────

/** The card stats of the player card and how they come from the engine stats (logic.md 5.3). */
const CARD_TO_ENGINE: Record<string, Partial<Record<GrowthStatKey, number>>> = {
  finish: { finish: 1 },
  heading: { heading: 1 },
  kickingPower: { kickingPower: 1 },
  lowPass: { lowPass: 1 },
  loftedPass: { loftedPass: 1 },
  vision: { vision: 1 },
  jumping: { jumping: 1 },
  attackingAwareness: { attackAwareness: 1 },
  defensiveAwareness: { defenseAwareness: 1 },
  defensiveEngagement: { defensiveEngagement: 1 },
  aggression: { aggression: 1 },
  setPieceTaking: { setPieceTaking: 1 },
  duels: { tackle: 0.5, balance: 0.5 },
  pace: { speed: 1 },
  stamina: { stamina: 1 },
  balance: { balance: 1 },
  technique: { dribbling: 0.5, vision: 0.5 },
  determination: { stamina: 0.5, balance: 0.5 },
  strength: { balance: 1 },
  standingTackle: { tackle: 1 },
  slidingTackle: { tackle: 1 },
  dribbling: { dribbling: 1 },
  curve: { finish: 0.5, loftedPass: 0.5 },
  gkParrying: { gkKeeping: 1 },
  gkReflex: { gkReflex: 1 },
  gkReach: { gkReach: 1 },
};

/**
 * G1: position weights of the OVR, in card stats. Same table as
 * apps/web/src/lib/lineupRating.ts POSITION_PROFILES: keep both in step.
 */
const CARD_PROFILES: Record<string, Record<string, number>> = {
  GK: { gkReach: 0.34, gkReflex: 0.33, gkParrying: 0.25, lowPass: 0.08 },
  FB: { defensiveAwareness: 0.27, standingTackle: 0.24, pace: 0.25, stamina: 0.12, lowPass: 0.12 },
  CB: {
    defensiveAwareness: 0.3,
    standingTackle: 0.24,
    duels: 0.2,
    strength: 0.08,
    heading: 0.08,
    loftedPass: 0.1,
  },
  CDM: {
    defensiveAwareness: 0.26,
    standingTackle: 0.22,
    duels: 0.18,
    strength: 0.14,
    lowPass: 0.12,
    loftedPass: 0.08,
  },
  CM: { lowPass: 0.24, vision: 0.22, stamina: 0.17, duels: 0.12, defensiveAwareness: 0.1, finish: 0.15 },
  LCM: { lowPass: 0.24, vision: 0.2, stamina: 0.16, duels: 0.12, defensiveAwareness: 0.12, finish: 0.16 },
  CAM: {
    vision: 0.2,
    lowPass: 0.18,
    dribbling: 0.18,
    technique: 0.16,
    finish: 0.16,
    attackingAwareness: 0.12,
  },
  LM: { pace: 0.24, dribbling: 0.2, lowPass: 0.18, stamina: 0.16, vision: 0.12, curve: 0.1 },
  LW: {
    pace: 0.25,
    dribbling: 0.24,
    finish: 0.2,
    attackingAwareness: 0.15,
    curve: 0.08,
    lowPass: 0.08,
  },
  SS: {
    finish: 0.25,
    attackingAwareness: 0.22,
    dribbling: 0.18,
    technique: 0.14,
    lowPass: 0.11,
    pace: 0.1,
  },
  ST: {
    finish: 0.26,
    heading: 0.08,
    attackingAwareness: 0.2,
    pace: 0.18,
    dribbling: 0.12,
    technique: 0.08,
    strength: 0.08,
  },
};

/** Primary position code → profile key. */
export function toProgressProfile(position: string | null | undefined): keyof typeof CARD_PROFILES {
  const code = String(position ?? "")
    .trim()
    .toUpperCase();
  if (code === "GK") return "GK";
  if (["LB", "RB", "LWB", "RWB", "FB", "WB"].includes(code)) return "FB";
  if (["CB", "LCB", "RCB"].includes(code)) return "CB";
  if (["CDM", "DM", "LDM", "RDM", "DMF"].includes(code)) return "CDM";
  if (["LCM", "RCM"].includes(code)) return "LCM";
  if (["CAM", "AM", "LAM", "RAM", "AMF"].includes(code)) return "CAM";
  if (["LM", "RM", "LMF", "RMF"].includes(code)) return "LM";
  if (["LW", "RW", "LF", "RF"].includes(code)) return "LW";
  if (code === "SS") return "SS";
  if (["ST", "CF", "LST", "RST", "ST2", "FW"].includes(code)) return "ST";
  return "CM";
}

/** G1: OVR weights of a position over the engine stats; they add up to 1. */
export function getOvrWeights(position: string | null | undefined): GrowthStats {
  const weights: GrowthStats = {};
  Object.entries(CARD_PROFILES[toProgressProfile(position)]).forEach(([cardKey, weight]) => {
    Object.entries(CARD_TO_ENGINE[cardKey] ?? {}).forEach(([statKey, share]) => {
      const key = statKey as GrowthStatKey;
      weights[key] = (weights[key] ?? 0) + weight * Number(share);
    });
  });
  return weights;
}

export function computeOvr(stats: GrowthStats, position: string | null | undefined): number {
  return Object.entries(getOvrWeights(position)).reduce(
    (sum, [key, weight]) => sum + Number(stats[key as GrowthStatKey] ?? 0) * Number(weight),
    0,
  );
}

// ─── Stat growth (G2–G6) ────────────────────────────────────────────────────

/** Stats with the stored growth added, never above the cap. */
export function applyGrowth<T extends GrowthStats>(stats: T, growth: GrowthStats | null | undefined): T {
  if (!growth) return stats;
  const grown = { ...stats };
  GROWTH_STAT_KEYS.forEach((key) => {
    const add = Number(growth[key] ?? 0);
    if (!add || stats[key] == null) return;
    (grown as GrowthStats)[key] = Math.min(
      PLAYER_PROGRESS_BALANCE.statCap,
      Number(stats[key]) + add,
    );
  });
  return grown;
}

/**
 * G2–G3: growth every stat gets by the max level: +ovrGainAtMax on every stat
 * the position's OVR uses; what the cap takes away moves to the heaviest stats
 * that still have room, so the OVR still gains (almost exactly) ovrGainAtMax.
 */
export function planStatGrowth(base: GrowthStats, position: string | null | undefined): GrowthStats {
  const { ovrGainAtMax, statCap } = PLAYER_PROGRESS_BALANCE;
  const weights = getOvrWeights(position);
  const keys = (Object.keys(weights) as GrowthStatKey[]).filter((key) => Number(weights[key]) > 0);
  const room = (key: GrowthStatKey, plan: GrowthStats) =>
    statCap - Number(base[key] ?? 0) - Number(plan[key] ?? 0);
  const plan: GrowthStats = {};
  let lost = 0;
  keys.forEach((key) => {
    const points = Math.max(0, Math.min(ovrGainAtMax, statCap - Number(base[key] ?? 0)));
    plan[key] = points;
    lost += Number(weights[key]) * (ovrGainAtMax - points);
  });
  const byWeight = [...keys].sort(
    (left, right) => Number(weights[right]) - Number(weights[left]) || left.localeCompare(right),
  );
  while (lost > 1e-9) {
    const next = byWeight.find((key) => room(key, plan) > 0);
    if (!next || lost < Number(weights[next]) / 2) break;
    plan[next] = Number(plan[next] ?? 0) + 1;
    lost -= Number(weights[next]);
  }
  return plan;
}

function totalPoints(growth: GrowthStats | null | undefined) {
  return GROWTH_STAT_KEYS.reduce((sum, key) => sum + Number(growth?.[key] ?? 0), 0);
}

/** Small seeded generator (mulberry32) for the growth spread and the EXP spread. */
export function createProgressRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** A stable 32-bit seed from any text. */
export function hashProgressSeed(text: string): number {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * G4–G5: the auto spread, from `fromLevel` to `toLevel`, one level at a
 * time. By level L, round(P·(L−1)/(max−1)) of the plan's P points are given;
 * each new point goes to a stat still short of its plan, picked at random
 * weighted by OVR weight × how much is still missing.
 */
export function growStats(input: {
  base: GrowthStats;
  position: string | null | undefined;
  growth: GrowthStats | null | undefined;
  fromLevel: number;
  toLevel: number;
  seed: number;
}): { growth: GrowthStats; gains: GrowthStats } {
  const { maxLevel } = PLAYER_PROGRESS_BALANCE;
  const growth: GrowthStats = { ...(input.growth ?? {}) };
  const gains: GrowthStats = {};
  const weights = getOvrWeights(input.position);
  const plan = planStatGrowth(input.base, input.position);
  const planTotal = totalPoints(plan);
  const target = Math.min(maxLevel, Math.max(1, input.toLevel));
  for (let level = Math.max(1, input.fromLevel) + 1; level <= target; level += 1) {
    const random = createProgressRandom(input.seed + level * 7919);
    const due = Math.round((planTotal * (level - 1)) / (maxLevel - 1));
    let toGive = due - totalPoints(growth);
    while (toGive > 0) {
      const open = (Object.keys(plan) as GrowthStatKey[]).filter(
        (key) => Number(growth[key] ?? 0) < Number(plan[key] ?? 0),
      );
      if (!open.length) break;
      const scores = open.map(
        (key) => Number(weights[key] ?? 0.01) * (Number(plan[key]) - Number(growth[key] ?? 0)),
      );
      const sum = scores.reduce((total, value) => total + value, 0);
      let roll = random() * sum;
      let index = 0;
      while (index < open.length - 1 && roll >= scores[index]) {
        roll -= scores[index];
        index += 1;
      }
      const key = open[index];
      growth[key] = Number(growth[key] ?? 0) + 1;
      gains[key] = Number(gains[key] ?? 0) + 1;
      toGive -= 1;
    }
  }
  return { growth, gains };
}

// ─── Stat points (G4, G7–G9) ───────────────────────────────────────────────

/** Not in any OVR of an outfield player: never offered to him. */
const KEEPER_STATS: readonly GrowthStatKey[] = ["gkKeeping", "gkReflex", "gkDiving", "gkReach"];
/** What a goalkeeper may raise next to the keeper stats. */
const KEEPER_FIELD_STATS: readonly GrowthStatKey[] = [
  "lowPass",
  "loftedPass",
  "kickingPower",
  "vision",
  "jumping",
  "acceleration",
  "speed",
];

type GrowthOwner = { base: GrowthStats; position: string | null | undefined };

/** G4: points a player has been given by `level`, spent or not. */
export function getEarnedStatPoints({ base, position }: GrowthOwner, level: number): number {
  const { maxLevel } = PLAYER_PROGRESS_BALANCE;
  const reached = Math.min(maxLevel, Math.max(1, Math.floor(level)));
  const planTotal = totalPoints(planStatGrowth(base, position));
  return Math.round((planTotal * (reached - 1)) / (maxLevel - 1));
}

/** G7: points still to spend. Players levelled by the old automatic growth have none left over. */
export function getFreeStatPoints(
  owner: GrowthOwner & { level: number; growth: GrowthStats | null | undefined },
): number {
  return Math.max(0, getEarnedStatPoints(owner, owner.level) - totalPoints(owner.growth));
}

/**
 * G8: how far each stat of this position may be raised in all: the plan of G3
 * for the stats the OVR uses (so the OVR never gains more than ovrGainAtMax),
 * up to ovrGainAtMax for the others, never past the cap.
 */
export function getStatGrowthLimits({ base, position }: GrowthOwner): GrowthStats {
  const { ovrGainAtMax, statCap } = PLAYER_PROGRESS_BALANCE;
  const plan = planStatGrowth(base, position);
  const keys =
    toProgressProfile(position) === "GK"
      ? [...KEEPER_STATS, ...KEEPER_FIELD_STATS]
      : GROWTH_STAT_KEYS.filter((key) => !KEEPER_STATS.includes(key));
  return Object.fromEntries(
    keys.map((key) => [
      key,
      plan[key] ?? Math.max(0, Math.min(ovrGainAtMax, statCap - Number(base[key] ?? 0))),
    ]),
  );
}

export type StatSpendProblem = "bad_amount" | "unknown_stat" | "stat_full" | "not_enough_points";

/** G7–G8: the growth after spending `spend`, or why it is refused. */
export function spendStatPoints(
  owner: GrowthOwner & { level: number; growth: GrowthStats | null | undefined },
  spend: Record<string, unknown>,
): { ok: true; growth: GrowthStats; spent: number } | { ok: false; reason: StatSpendProblem } {
  const limits = getStatGrowthLimits(owner);
  const growth: GrowthStats = { ...(owner.growth ?? {}) };
  let spent = 0;
  for (const [name, value] of Object.entries(spend)) {
    const amount = Number(value);
    if (!Number.isInteger(amount) || amount < 0) return { ok: false, reason: "bad_amount" };
    if (!amount) continue;
    if (!Object.prototype.hasOwnProperty.call(limits, name)) return { ok: false, reason: "unknown_stat" };
    const key = name as GrowthStatKey;
    const next = Number(growth[key] ?? 0) + amount;
    if (next > Number(limits[key])) return { ok: false, reason: "stat_full" };
    growth[key] = next;
    spent += amount;
  }
  if (!spent) return { ok: false, reason: "bad_amount" };
  if (spent > getFreeStatPoints(owner)) return { ok: false, reason: "not_enough_points" };
  return { ok: true, growth, spent };
}

/** G9: the auto spread of every point still free (the gains, and the growth with them). */
export function autoSpendStatPoints(
  owner: GrowthOwner & { level: number; growth: GrowthStats | null | undefined; seed: number },
): { growth: GrowthStats; gains: GrowthStats } {
  return growStats({ ...owner, fromLevel: 1, toLevel: owner.level });
}

// ─── Adding EXP (after a match, or from a training card, logic.md 5.9 SH4) ──

/** The seed that spreads a player's level-up points: the same for every EXP source. */
export function getGrowthSeed(userPlayerId: number): number {
  return hashProgressSeed(`growth:${userPlayerId}`);
}

export type ExpGainResult = {
  expBefore: number;
  totalExp: number;
  /** EXP actually added (the part past the max level is dropped, L3). */
  expGained: number;
  /** EXP that did not count because the max level was reached. */
  expWasted: number;
  levelBefore: number;
  levelAfter: number;
  /** G4: stat points the new levels gave; the manager spends them (G7). */
  pointsGained: number;
};

/**
 * L1–L3 and G4: add `amount` EXP to an owned player and count the stat points
 * his new levels give; his stats do not change here. Shared by the match award
 * and the training cards so both level a player up exactly the same way.
 */
export function applyExpGain(input: {
  exp: number | null | undefined;
  level: number | null | undefined;
  base: GrowthStats;
  position: string | null | undefined;
  amount: number;
}): ExpGainResult {
  const maxExp = getMaxTotalExp();
  const expBefore = Math.min(maxExp, Math.max(0, Math.floor(Number(input.exp ?? 0))));
  const amount = Math.max(0, Math.floor(Number(input.amount ?? 0)));
  const totalExp = Math.min(maxExp, expBefore + amount);
  const levelBefore = Math.max(1, Math.floor(Number(input.level ?? 1)));
  const levelAfter = Math.max(levelBefore, getLevelForExp(totalExp));
  return {
    expBefore,
    totalExp,
    expGained: totalExp - expBefore,
    expWasted: amount - (totalExp - expBefore),
    levelBefore,
    levelAfter,
    pointsGained: getEarnedStatPoints(input, levelAfter) - getEarnedStatPoints(input, levelBefore),
  };
}

// ─── EXP of a match (X1–X7) ─────────────────────────────────────────────────

export type MatchExpInput = {
  played: boolean;
  result: "win" | "draw" | "loss";
  goals: number;
  assists: number;
  saves: number;
  cleanSheet: boolean;
  /** Primary position (GK, CB, LB…). */
  position: string | null | undefined;
  seed: number;
  /**
   * logic.md 7.9 NR5: minutes on the pitch, for a player who came on or went
   * off. Missing = the whole match, the EXP of before.
   */
  minutesPlayed?: number;
};

/** logic.md 7.9 NR5: a part-match counts in full from this many minutes. */
export const FULL_APPEARANCE_MINUTES = 45;

export function computeMatchExp(input: MatchExpInput): number {
  const exp = PLAYER_PROGRESS_BALANCE.exp;
  if (!input.played) {
    return Math.round(exp.bench * spreadFactor(input.seed));
  }
  const profile = toProgressProfile(input.position);
  const isKeeper = profile === "GK";
  const isDefender = profile === "CB" || profile === "FB";
  // logic.md 7.9 NR5: the appearance and the result are earned by the minute up
  // to 45; what he did on the pitch counts in full; the clean sheet needs 45.
  const share =
    input.minutesPlayed == null
      ? 1
      : Math.min(1, Math.max(0, input.minutesPlayed / FULL_APPEARANCE_MINUTES));
  const cleanSheet = input.cleanSheet && share >= 1;
  const total =
    exp.bench +
    (exp.played - exp.bench) * share +
    (input.result === "win" ? exp.win : input.result === "draw" ? exp.draw : 0) * share +
    exp.goal * Math.max(0, input.goals) +
    exp.assist * Math.max(0, input.assists) +
    (isKeeper ? Math.min(exp.maxSaveExp, exp.save * Math.max(0, input.saves)) : 0) +
    (cleanSheet && isKeeper ? exp.cleanSheetKeeper : 0) +
    (cleanSheet && isDefender ? exp.cleanSheetDefender : 0);
  return Math.round(total * spreadFactor(input.seed));
}

function spreadFactor(seed: number) {
  const spread = PLAYER_PROGRESS_BALANCE.exp.spread;
  return 1 - spread + 2 * spread * createProgressRandom(seed)();
}
