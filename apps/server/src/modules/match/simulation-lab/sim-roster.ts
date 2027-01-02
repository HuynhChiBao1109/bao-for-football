import { EPlayerSkill, getPlayerSkillSlug } from "../../player/enum/player-skill.enum";
import { DEFAULT_PLAYER_AI_PROFILE } from "../../player/player-ai.types";
import {
  deriveAttackAwareness,
  deriveDefenseAwareness,
  derivePreferredFoot,
  deriveWeakFoot,
} from "../../player/player-stats.util";
import { ETeamFormation } from "../../team/enums/team-formation.enum";
import {
  DEFAULT_TEAM_TACTICS,
  getLegacyTacticRatios,
  TEAM_MENTALITIES,
  TEAM_PLAY_STYLES,
  TeamTactics,
} from "../../team/team-tactics";
import {
  FORMATION_LAYOUTS,
  SimulationRosterPlayer,
  SimulationTeamInput,
} from "../match-simulation.util";
import { isSkillAllowedForRole } from "../match-skills.util";
import { SUBSTITUTION_BALANCE } from "../match-substitution.util";
import { derivePlayerStyle } from "../../player/player-style.util";

/**
 * Synthetic, seed-reproducible teams for batch simulation. They only need to
 * look like real squads to the engine: one player per formation slot, stats
 * around a team level, and a spread of skills so every skill can fire.
 */

export type SimRandom = () => number;

/** mulberry32: small, fast and identical on every platform. */
export function createSimRandom(seed: number): SimRandom {
  let state = Math.floor(seed) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function pick<T>(random: SimRandom, items: readonly T[]): T {
  return items[Math.floor(random() * items.length) % items.length];
}

function jitter(random: SimRandom, base: number, spread: number) {
  return Math.round(Math.max(30, Math.min(99, base + (random() * 2 - 1) * spread)));
}

type SlotTemplate = { slotId: string; role: string };

/** Mirrors FORMATION_LAYOUTS in match-simulation.util.ts (slot ids and roles). */
const FORMATION_SLOTS: Record<ETeamFormation, SlotTemplate[]> = {
  [ETeamFormation.F433]: [
    { slotId: "gk", role: "GK" },
    { slotId: "lb", role: "LB" },
    { slotId: "lcb", role: "CB" },
    { slotId: "rcb", role: "CB" },
    { slotId: "rb", role: "RB" },
    { slotId: "lcm", role: "LCM" },
    { slotId: "cm", role: "CM" },
    { slotId: "rcm", role: "RCM" },
    { slotId: "lw", role: "LW" },
    { slotId: "st", role: "ST" },
    { slotId: "rw", role: "RW" },
  ],
  [ETeamFormation.F442]: [
    { slotId: "gk", role: "GK" },
    { slotId: "lb", role: "LB" },
    { slotId: "lcb", role: "CB" },
    { slotId: "rcb", role: "CB" },
    { slotId: "rb", role: "RB" },
    { slotId: "lm", role: "LM" },
    { slotId: "lcm", role: "LCM" },
    { slotId: "rcm", role: "RCM" },
    { slotId: "rm", role: "RM" },
    { slotId: "st", role: "LST" },
    { slotId: "st2", role: "RST" },
  ],
  [ETeamFormation.F352]: [
    { slotId: "gk", role: "GK" },
    { slotId: "lcb", role: "CB" },
    { slotId: "cb", role: "CB" },
    { slotId: "rcb", role: "CB" },
    { slotId: "lm", role: "LM" },
    { slotId: "lcm", role: "LCM" },
    { slotId: "cm", role: "CM" },
    { slotId: "rcm", role: "RCM" },
    { slotId: "rm", role: "RM" },
    { slotId: "st", role: "LST" },
    { slotId: "st2", role: "RST" },
  ],
  [ETeamFormation.F343]: [
    { slotId: "gk", role: "GK" },
    { slotId: "lcb", role: "CB" },
    { slotId: "cb", role: "CB" },
    { slotId: "rcb", role: "CB" },
    { slotId: "lm", role: "LM" },
    { slotId: "lcm", role: "LCM" },
    { slotId: "rcm", role: "RCM" },
    { slotId: "rm", role: "RM" },
    { slotId: "lw", role: "LW" },
    { slotId: "st", role: "ST" },
    { slotId: "rw", role: "RW" },
  ],
  [ETeamFormation.F451]: [
    { slotId: "gk", role: "GK" },
    { slotId: "lb", role: "LB" },
    { slotId: "lcb", role: "CB" },
    { slotId: "rcb", role: "CB" },
    { slotId: "rb", role: "RB" },
    { slotId: "lm", role: "LM" },
    { slotId: "lcm", role: "LCM" },
    { slotId: "cm", role: "CM" },
    { slotId: "rcm", role: "RCM" },
    { slotId: "rm", role: "RM" },
    { slotId: "st", role: "ST" },
  ],
  [ETeamFormation.F541]: [
    { slotId: "gk", role: "GK" },
    { slotId: "lb", role: "LB" },
    { slotId: "lcb", role: "CB" },
    { slotId: "cb", role: "CB" },
    { slotId: "rcb", role: "CB" },
    { slotId: "rb", role: "RB" },
    { slotId: "lm", role: "LM" },
    { slotId: "lcm", role: "LCM" },
    { slotId: "rcm", role: "RCM" },
    { slotId: "rm", role: "RM" },
    { slotId: "st", role: "ST" },
  ],
};

export const SIM_FORMATIONS: ETeamFormation[] = [
  ETeamFormation.F433,
  ETeamFormation.F442,
  ETeamFormation.F352,
  ETeamFormation.F343,
  ETeamFormation.F451,
  ETeamFormation.F541,
];

export type SimRoleBucket = "GK" | "CB" | "FB" | "DM" | "CM" | "AM" | "W" | "ST";

export function getSimRoleBucket(role: string | null | undefined): SimRoleBucket {
  const value = String(role ?? "").toUpperCase();
  if (value === "GK") return "GK";
  if (value === "CB" || value === "LCB" || value === "RCB") return "CB";
  if (["LB", "RB", "LWB", "RWB"].includes(value)) return "FB";
  if (["CDM", "DM", "LDM", "RDM"].includes(value)) return "DM";
  if (["AM", "CAM", "LAM", "RAM"].includes(value)) return "AM";
  if (["CM", "LCM", "RCM"].includes(value)) return "CM";
  if (["LW", "RW", "LM", "RM"].includes(value)) return "W";
  return "ST";
}

type StatKey = keyof SimulationRosterPlayer["stats"];

const ROLE_STAT_BIAS: Record<SimRoleBucket, Partial<Record<StatKey, number>>> = {
  GK: { gkKeeping: 14, gkReflex: 14, gkDiving: 12, gkReach: 12, finish: -30, heading: -20, jumping: 6, kickingPower: 4, dribbling: -20 },
  CB: { tackle: 10, balance: 4, heading: 10, jumping: 8, finish: -14, dribbling: -8, speed: -2 },
  FB: { speed: 6, acceleration: 6, stamina: 6, tackle: 4, heading: -2, finish: -8, loftedPass: 2 },
  DM: { tackle: 7, lowPass: 5, loftedPass: 4, stamina: 6, heading: 2, jumping: 2, kickingPower: 3, finish: -6 },
  CM: { lowPass: 7, vision: 7, loftedPass: 5, stamina: 4, kickingPower: 3 },
  AM: { vision: 7, finish: 6, dribbling: 6, lowPass: 5, kickingPower: 4, heading: -4, tackle: -18 },
  W: { speed: 8, acceleration: 8, dribbling: 8, finish: 2, heading: -6, jumping: -4, loftedPass: 3, tackle: -25 },
  ST: { finish: 12, heading: 6, jumping: 4, kickingPower: 6, dribbling: 4, balance: 4, tackle: -30, loftedPass: -4 },
};

/**
 * logic.md 25.27: awareness per role on top of the stats it is derived from. Computed,
 * not drawn, so adding it does not shift the random stream of existing rosters.
 */
const ROLE_AWARENESS_BIAS: Record<SimRoleBucket, { attack: number; defense: number }> = {
  GK: { attack: -25, defense: 4 },
  CB: { attack: -10, defense: 8 },
  FB: { attack: -2, defense: 4 },
  DM: { attack: -4, defense: 6 },
  CM: { attack: 2, defense: 0 },
  AM: { attack: 6, defense: -6 },
  W: { attack: 5, defense: -6 },
  ST: { attack: 8, defense: -10 },
};

/** Skills a role may receive, so skill effects show up where they make sense. */
// logic.md 8.5: the three special-player skills are in the pool too, so the
// batch measures their balance (Iron Grip for keepers, Arc Cross for full-backs,
// Crescent Shot for wingers).
const ROLE_SKILLS: Record<SimRoleBucket, EPlayerSkill[]> = {
  GK: [EPlayerSkill.IRON_GRIP],
  CB: [EPlayerSkill.TANK_TACKLE],
  FB: [EPlayerSkill.TANK_TACKLE, EPlayerSkill.LIGHTNING_DRIBBLE, EPlayerSkill.ARC_CROSS],
  DM: [EPlayerSkill.TANK_TACKLE, EPlayerSkill.EAGLE_EYE],
  CM: [EPlayerSkill.EAGLE_EYE, EPlayerSkill.DRIBBLE_MAGIC],
  AM: [EPlayerSkill.EAGLE_EYE, EPlayerSkill.LIGHTNING_DRIBBLE, EPlayerSkill.SHOOT_THUNDER],
  W: [
    EPlayerSkill.LIGHTNING_DRIBBLE,
    EPlayerSkill.DRIBBLE_MAGIC,
    EPlayerSkill.SHOOT_THUNDER,
    EPlayerSkill.CRESCENT_SHOT,
  ],
  ST: [EPlayerSkill.SHOOT_THUNDER, EPlayerSkill.KAISER_SHOT],
};

function buildFeet(stats: { dribbling: number; lowPass: number }, id: number, role: string) {
  const source = { id, positions: [{ position: role }], dribbling: stats.dribbling, lowPass: stats.lowPass };
  return { preferredFoot: derivePreferredFoot(source), weakFoot: deriveWeakFoot(source) };
}

/** logic.md 25.63 JR1: average height by line (cm); not drawn either, so the rosters stay the same. */
const ROLE_HEIGHT: Record<SimRoleBucket, number> = {
  GK: 189,
  CB: 187,
  FB: 178,
  DM: 182,
  CM: 180,
  AM: 177,
  W: 176,
  ST: 184,
};

function buildStats(random: SimRandom, level: number, bucket: SimRoleBucket) {
  const stats = buildBaseStats(random, level, bucket);
  const awareness = ROLE_AWARENESS_BIAS[bucket];
  const toStat = (value: number) => Math.round(Math.max(30, Math.min(97, value)));
  return {
    ...stats,
    height:
      ROLE_HEIGHT[bucket] + ((stats.heading * 7 + stats.jumping * 13 + stats.speed * 5) % 13) - 6,
    attackAwareness: toStat(deriveAttackAwareness(stats) + awareness.attack),
    defenseAwareness: toStat(deriveDefenseAwareness(stats) + awareness.defense),
  };
}

function buildBaseStats(random: SimRandom, level: number, bucket: SimRoleBucket) {
  const bias = ROLE_STAT_BIAS[bucket];
  const outfieldGk = bucket === "GK" ? 0 : -50;
  const stat = (key: StatKey, extra = 0) => jitter(random, level + (bias[key] ?? 0) + extra, 5);
  return {
    lowPass: stat("lowPass"),
    loftedPass: stat("loftedPass"),
    vision: stat("vision"),
    finish: stat("finish"),
    heading: stat("heading"),
    jumping: stat("jumping"),
    kickingPower: stat("kickingPower"),
    tackle: stat("tackle"),
    balance: stat("balance"),
    dribbling: stat("dribbling"),
    acceleration: stat("acceleration"),
    speed: stat("speed"),
    stamina: stat("stamina"),
    gkKeeping: stat("gkKeeping", outfieldGk),
    gkReflex: stat("gkReflex", outfieldGk),
    gkDiving: stat("gkDiving", outfieldGk),
    gkReach: stat("gkReach", outfieldGk),
  };
}

export function createSimTactics(random: SimRandom, variety: "default" | "random"): TeamTactics {
  if (variety === "default") return { ...DEFAULT_TEAM_TACTICS };
  const level = () => 1 + Math.floor(random() * 10);
  return {
    mentality: pick(random, TEAM_MENTALITIES),
    defensiveWidth: level(),
    defensiveDepth: level(),
    buildUpPlay: pick(random, TEAM_PLAY_STYLES),
    chanceCreation: pick(random, TEAM_PLAY_STYLES),
    attackingWidth: level(),
    playersInBox: level(),
    corners: 1 + Math.floor(random() * 5),
    freeKicks: 1 + Math.floor(random() * 5),
    // logic.md 7.7: no style unless the batch asks for one (no random draw).
    playStyle: null,
  };
}

/**
 * logic.md 27.4: the batch needs holding and attacking midfielders too. Each
 * team draws one midfield shape; the coach's position (CDM / AM) is saved on
 * a central midfield slot, a CAM a little higher and a CDM a little deeper.
 */
type MidfieldShape = "flat" | "holding" | "attacking" | "both";
const MIDFIELD_SHAPES: MidfieldShape[] = ["flat", "holding", "attacking", "both"];
const AM_HEIGHT = 9;
const DM_DEPTH = 5;

function getMidfieldPositions(formation: ETeamFormation, shape: MidfieldShape) {
  const central = FORMATION_SLOTS[formation]
    .map((slot) => slot.slotId)
    .filter((slotId) => ["lcm", "cm", "rcm"].includes(slotId));
  const positions = new Map<string, "CDM" | "CAM">();
  if (shape === "flat" || !central.length) return positions;
  const middle = central.includes("cm") ? "cm" : null;
  if (shape === "holding") positions.set(middle ?? central[0], "CDM");
  if (shape === "attacking") positions.set(middle ?? central[central.length - 1], "CAM");
  if (shape === "both") {
    positions.set(middle ?? central[0], "CDM");
    positions.set(central[central.length - 1], "CAM");
  }
  return positions;
}

export type SimTeamOptions = {
  teamId: number;
  /** userPlayerId of the first player; ids must not collide between teams. */
  firstPlayerId: number;
  seed: number;
  formation?: ETeamFormation;
  /** Team average around which stats are generated (default 75). */
  level?: number;
  tactics?: TeamTactics;
  /** Probability each non-GK player receives one skill (default 0.45). */
  skillRate?: number;
  /**
   * logic.md 5.10 PB8: give every player a style derived from his stats (ST4),
   * drawn with the identity `${playerStyleSeed}-${index}`. Off by default, so
   * batches without it keep the same matches.
   */
  playerStyles?: boolean;
  /** Identity prefix of the style draw (default `sim-${seed}`). */
  playerStyleSeed?: string;
  /** logic.md 7.9 GD5: also build a bench of seven (createSimBench). Default: no bench. */
  bench?: boolean;
};

/** logic.md 7.9 GD4 / GD5: one keeper, two defenders, two midfielders, two forwards. */
const SIM_BENCH_ROLES = ["GK", "CB", "RB", "CM", "CDM", "LW", "ST"] as const;
/** Bench ids start here after `firstPlayerId` (the XI uses 0–10). */
const SIM_BENCH_ID_OFFSET = 20;

/**
 * logic.md 7.9 GD5: the bench of a sim team. Own random stream, so the XI of
 * a seed is the same with or without a bench. Ordinary players: no skill, no
 * style; a little weaker than the XI (`benchStrengthDrop`).
 */
export function createSimBench(options: SimTeamOptions): SimulationRosterPlayer[] {
  const random = createSimRandom(options.seed + 0xbe9c);
  const level = (options.level ?? 75) - SUBSTITUTION_BALANCE.benchStrengthDrop;
  return SIM_BENCH_ROLES.map((role, index): SimulationRosterPlayer => {
    const id = options.firstPlayerId + SIM_BENCH_ID_OFFSET + index;
    const stats = buildStats(random, level, getSimRoleBucket(role));
    return {
      userPlayerId: id,
      playerId: id,
      teamId: options.teamId,
      name: `${role}-${id}`,
      slug: null,
      aiProfile: DEFAULT_PLAYER_AI_PROFILE,
      savedSlotId: null,
      savedPosition: null,
      savedX: null,
      savedY: null,
      positions: [{ position: role, effect: 1 }],
      skills: [],
      skillSlugs: [],
      stats,
      feet: buildFeet(stats, id, role),
    };
  });
}

export function createSimTeam(options: SimTeamOptions): SimulationTeamInput {
  const random = createSimRandom(options.seed);
  const formation = options.formation ?? pick(random, SIM_FORMATIONS);
  const level = options.level ?? 75;
  const tactics = options.tactics ?? createSimTactics(random, "default");
  const skillRate = options.skillRate ?? 0.45;
  // Own stream, so the rest of the roster stays the same for a given seed.
  const midfieldShape = pick(createSimRandom(options.seed + 0x5eed), MIDFIELD_SHAPES);
  const midfieldPositions = getMidfieldPositions(formation, midfieldShape);
  const layout = FORMATION_LAYOUTS[formation] ?? [];

  const players = FORMATION_SLOTS[formation].map((slot, index): SimulationRosterPlayer => {
    const savedPosition = midfieldPositions.get(slot.slotId) ?? null;
    const role = savedPosition ?? slot.role;
    const bucket = getSimRoleBucket(role);
    const slotY = layout.find((item) => item.slotId === slot.slotId)?.y;
    const savedY =
      savedPosition && slotY != null
        ? slotY + (savedPosition === "CAM" ? -AM_HEIGHT : DM_DEPTH)
        : null;
    // Only skills the slot role may use (match-skills.util gate, plan.md 1.2).
    const choices = ROLE_SKILLS[bucket].filter((skill) => isSkillAllowedForRole(skill, role));
    const skills = choices.length && random() < skillRate ? [pick(random, choices)] : [];
    const id = options.firstPlayerId + index;
    const stats = buildStats(random, level, bucket);
    return {
      userPlayerId: id,
      playerId: id,
      teamId: options.teamId,
      name: `${role}-${id}`,
      slug: null,
      aiProfile: DEFAULT_PLAYER_AI_PROFILE,
      savedSlotId: slot.slotId,
      savedPosition,
      savedX: null,
      savedY,
      positions: [{ position: role, effect: 1 }],
      skills,
      skillSlugs: skills.map((skill) => getPlayerSkillSlug(skill) ?? `skill-${skill}`),
      stats,
      // logic.md 25.38 WF6: feet from the id and technique, no RNG draw, so
      // every other roster stat stays the same as before.
      feet: buildFeet(stats, id, role),
      // logic.md 5.10 PB8: no RNG draw either (the identity hash decides).
      ...(options.playerStyles
        ? {
            playStyle: derivePlayerStyle({
              ...stats,
              identityKey: `${options.playerStyleSeed ?? `sim-${options.seed}`}-${index}`,
              positions: [{ position: role, rating: 1 }],
            }),
          }
        : {}),
    };
  });

  return {
    id: options.teamId,
    name: `Sim ${options.teamId}`,
    formation,
    ...getLegacyTacticRatios(tactics),
    ...tactics,
    players,
    ...(options.bench ? { bench: createSimBench(options) } : {}),
  };
}
