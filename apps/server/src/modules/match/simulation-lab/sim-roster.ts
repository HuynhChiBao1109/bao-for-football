import { EPlayerSkill, getPlayerSkillSlug } from "../../player/enum/player-skill.enum";
import { DEFAULT_PLAYER_AI_PROFILE } from "../../player/player-ai.types";
import { ETeamFormation } from "../../team/enums/team-formation.enum";
import {
  DEFAULT_TEAM_TACTICS,
  getLegacyTacticRatios,
  TEAM_MENTALITIES,
  TEAM_PLAY_STYLES,
  TeamTactics,
} from "../../team/team-tactics";
import { SimulationRosterPlayer, SimulationTeamInput } from "../match-simulation.util";
import { isSkillAllowedForRole } from "../match-skills.util";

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

export type SimRoleBucket = "GK" | "CB" | "FB" | "DM" | "CM" | "W" | "ST";

export function getSimRoleBucket(role: string | null | undefined): SimRoleBucket {
  const value = String(role ?? "").toUpperCase();
  if (value === "GK") return "GK";
  if (value === "CB" || value === "LCB" || value === "RCB") return "CB";
  if (["LB", "RB", "LWB", "RWB"].includes(value)) return "FB";
  if (["CDM", "DM", "LDM", "RDM"].includes(value)) return "DM";
  if (["CM", "LCM", "RCM", "AM", "CAM"].includes(value)) return "CM";
  if (["LW", "RW", "LM", "RM"].includes(value)) return "W";
  return "ST";
}

type StatKey = keyof SimulationRosterPlayer["stats"];

const ROLE_STAT_BIAS: Record<SimRoleBucket, Partial<Record<StatKey, number>>> = {
  GK: { gkKeeping: 14, gkReflex: 14, gkDiving: 12, gkReach: 12, shoot: -30, dribbling: -20 },
  CB: { tackle: 10, balance: 4, shoot: -14, dribbling: -8, speed: -2 },
  FB: { speed: 6, acceleration: 6, stamina: 6, tackle: 4, shoot: -8 },
  DM: { tackle: 7, pass: 4, longPass: 4, stamina: 6, shoot: -6 },
  CM: { pass: 7, vision: 7, longPass: 5, stamina: 4 },
  W: { speed: 8, acceleration: 8, dribbling: 8, shoot: 2, tackle: -10 },
  ST: { shoot: 12, dribbling: 4, balance: 4, tackle: -14, longPass: -4 },
};

/** Skills a role may receive, so skill effects show up where they make sense. */
const ROLE_SKILLS: Record<SimRoleBucket, EPlayerSkill[]> = {
  GK: [],
  CB: [EPlayerSkill.TANK_TACKLE],
  FB: [EPlayerSkill.TANK_TACKLE, EPlayerSkill.LIGHTNING_DRIBBLE],
  DM: [EPlayerSkill.TANK_TACKLE, EPlayerSkill.EAGLE_EYE],
  CM: [EPlayerSkill.EAGLE_EYE, EPlayerSkill.DRIBBLE_MAGIC],
  W: [EPlayerSkill.LIGHTNING_DRIBBLE, EPlayerSkill.DRIBBLE_MAGIC, EPlayerSkill.SHOOT_THUNDER],
  ST: [EPlayerSkill.SHOOT_THUNDER, EPlayerSkill.KAISER_SHOT],
};

function buildStats(random: SimRandom, level: number, bucket: SimRoleBucket) {
  const bias = ROLE_STAT_BIAS[bucket];
  const outfieldGk = bucket === "GK" ? 0 : -50;
  const stat = (key: StatKey, extra = 0) => jitter(random, level + (bias[key] ?? 0) + extra, 5);
  return {
    pass: stat("pass"),
    longPass: stat("longPass"),
    vision: stat("vision"),
    shoot: stat("shoot"),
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
  };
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
};

export function createSimTeam(options: SimTeamOptions): SimulationTeamInput {
  const random = createSimRandom(options.seed);
  const formation = options.formation ?? pick(random, SIM_FORMATIONS);
  const level = options.level ?? 75;
  const tactics = options.tactics ?? createSimTactics(random, "default");
  const skillRate = options.skillRate ?? 0.45;

  const players = FORMATION_SLOTS[formation].map((slot, index): SimulationRosterPlayer => {
    const bucket = getSimRoleBucket(slot.role);
    // Only skills the slot role may use (match-skills.util gate, plan.md 1.2).
    const choices = ROLE_SKILLS[bucket].filter((skill) => isSkillAllowedForRole(skill, slot.role));
    const skills = choices.length && random() < skillRate ? [pick(random, choices)] : [];
    const id = options.firstPlayerId + index;
    return {
      userPlayerId: id,
      playerId: id,
      teamId: options.teamId,
      name: `${slot.role}-${id}`,
      slug: null,
      aiProfile: DEFAULT_PLAYER_AI_PROFILE,
      savedSlotId: slot.slotId,
      savedPosition: null,
      savedX: null,
      savedY: null,
      positions: [{ position: slot.role, effect: 1 }],
      skills,
      skillSlugs: skills.map((skill) => getPlayerSkillSlug(skill) ?? `skill-${skill}`),
      stats: buildStats(random, level, bucket),
    };
  });

  return {
    id: options.teamId,
    name: `Sim ${options.teamId}`,
    formation,
    ...getLegacyTacticRatios(tactics),
    ...tactics,
    players,
  };
}
