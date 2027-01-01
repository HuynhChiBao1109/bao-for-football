import { COACH_PLAY_STYLES, type CoachPlayStyle } from "../../team/team-tactics";
import { computeDefenceMetrics, type SimDefenceMetrics } from "./sim-defence-metrics";
import { computeAttackMetrics, type SimAttackMetrics } from "./sim-attack-metrics";
import { computeMatchMetrics, SimMatchMetrics } from "./sim-metrics";
import { computeStyleSideMetrics, type SimStyleSideMetrics } from "./sim-style-metrics";
import {
  buildPlanInstructions,
  computeInstructionMetrics,
  type SimInstructionMetrics,
  type SimInstructionPlan,
} from "./sim-instruction-metrics";
import { prepareMatchKickoffLineups } from "../match-simulation.util";
import { createSimRandom, createSimTactics, createSimTeam, SIM_FORMATIONS } from "./sim-roster";
import { createSimReplay, replayMatch } from "./sim-runner";

export type SimBatchConfig = {
  /** Number of matches in the batch. */
  matches: number;
  /** Batch seed: the same seed always produces the same matchups and results. */
  seed: number;
  /**
   * Share of outfield players with a skill (createSimTeam default 0.45 when
   * left out). logic.md 8.0 SP1: in real matches only special players have a
   * skill, so 0 measures two teams of ordinary players.
   */
  skillRate?: number;
  /**
   * logic.md 7.7 PS11: coach play styles of [home, away]. Each is a style,
   * "none" (no style, as before) or "mix" (the six styles spread over the
   * batch). Left out: no style at all, the batch is unchanged.
   */
  styles?: [string, string];
  /**
   * logic.md 7.7 PS11: every ordered pair of styles (6 × 6, mirrors included)
   * plays this many matches at equal strength with default tactics; the
   * batch has 36 × N matches.
   */
  styleMatrix?: number;
  /**
   * logic.md 5.10 PB8: every sim player gets a style derived from his stats
   * (ST4). Left out: no player style, the batch is unchanged.
   */
  playerStyles?: boolean;
  /**
   * logic.md 7.8 IM2: instructions by position for the home side (the
   * `--instructions` file). Left out: no instruction, the batch is unchanged.
   */
  instructions?: SimInstructionPlan;
  /**
   * The control arm of an instruction A/B: the players the plan picks are
   * measured, nobody gets an instruction (the matches are the plain batch's).
   */
  instructionsControl?: boolean;
  /** logic.md 7.9 GD5: a bench for both teams and the AI coach on both sides. */
  subs?: boolean;
};

export type SimMatchupSummary = {
  index: number;
  simulationSeed: number;
  homeFormation: number;
  awayFormation: number;
  homeLevel: number;
  awayLevel: number;
  tacticsVariety: "default" | "random";
  homeStyle?: CoachPlayStyle | null;
  awayStyle?: CoachPlayStyle | null;
};

export type SimMatchRecord = {
  matchup: SimMatchupSummary;
  finished: boolean;
  /** Hash of the final frame, a cheap fingerprint for the whole match. */
  finalFrameHash: string;
  metrics: SimMatchMetrics;
  /** logic.md 25.59: pressing after a loss, pairs on the flank, covered passes. */
  defenceMetrics: SimDefenceMetrics;
  /** logic.md 25.58: how the match was attacked. */
  attackMetrics: SimAttackMetrics;
  /** Only when the batch plays styles (logic.md 7.7 PS11). */
  styleMetrics?: Record<"home" | "away", SimStyleSideMetrics>;
  /** Only with an instruction plan (logic.md 7.8 IM2): the home players it picks. */
  instructionMetrics?: SimInstructionMetrics;
};

/** The styles of matchup `index`, or null for a batch without styles. */
export function getBatchStyles(
  config: SimBatchConfig,
  index: number,
): { home: CoachPlayStyle | null; away: CoachPlayStyle | null } | null {
  const count = COACH_PLAY_STYLES.length;
  if (config.styleMatrix && config.styleMatrix > 0) {
    const cell = Math.floor(index / config.styleMatrix) % (count * count);
    return {
      home: COACH_PLAY_STYLES[Math.floor(cell / count)],
      away: COACH_PLAY_STYLES[cell % count],
    };
  }
  if (!config.styles) return null;
  const pick = (value: string, offset: number): CoachPlayStyle | null => {
    if (value === "mix") {
      // Home walks the list, away is shifted by a growing step: every pair shows up.
      const step = offset ? 1 + (Math.floor(index / count) % (count - 1)) : 0;
      return COACH_PLAY_STYLES[(index + step) % count];
    }
    return (COACH_PLAY_STYLES as readonly string[]).includes(value) ? (value as CoachPlayStyle) : null;
  };
  return { home: pick(config.styles[0], 0), away: pick(config.styles[1], 1) };
}

/**
 * Builds matchup `index` of a batch. Formations rotate so every pairing shows
 * up, team strength varies within ±7 of 75, and every other match uses random
 * tactics so tactical extremes are covered too.
 */
export function createBatchMatchup(config: SimBatchConfig, index: number) {
  const random = createSimRandom(config.seed * 7_919 + index * 104_729 + 1);
  const tacticsVariety: "default" | "random" = index % 2 === 0 ? "default" : "random";
  const homeFormation = SIM_FORMATIONS[index % SIM_FORMATIONS.length];
  const awayFormation =
    SIM_FORMATIONS[(index + Math.floor(index / SIM_FORMATIONS.length) + 1) % SIM_FORMATIONS.length];
  const homeLevel = Math.round(68 + random() * 14);
  const drawnAwayLevel = Math.round(68 + random() * 14);
  const styles = getBatchStyles(config, index);
  const isMatrix = Boolean(config.styleMatrix && config.styleMatrix > 0);
  // The style matrix compares styles, not squads: equal strength, default tactics.
  const awayLevel = isMatrix ? homeLevel : drawnAwayLevel;
  const variety: "default" | "random" = isMatrix ? "default" : tacticsVariety;
  const homeSeed = Math.floor(random() * 2 ** 31);
  const awaySeed = Math.floor(random() * 2 ** 31);
  const simulationSeed = Math.floor(random() * 2 ** 31);

  const home = createSimTeam({
    teamId: 1,
    firstPlayerId: 100,
    seed: homeSeed,
    formation: homeFormation,
    level: homeLevel,
    tactics: createSimTactics(createSimRandom(homeSeed + 13), variety),
    skillRate: config.skillRate,
    ...(config.playerStyles ? { playerStyles: true } : {}),
    ...(config.subs ? { bench: true } : {}),
  });
  const away = createSimTeam({
    teamId: 2,
    firstPlayerId: 200,
    seed: awaySeed,
    formation: awayFormation,
    level: awayLevel,
    tactics: createSimTactics(createSimRandom(awaySeed + 13), variety),
    skillRate: config.skillRate,
    ...(config.playerStyles ? { playerStyles: true } : {}),
    ...(config.subs ? { bench: true } : {}),
  });
  if (styles) {
    home.playStyle = styles.home;
    away.playStyle = styles.away;
  }

  const summary: SimMatchupSummary = {
    index,
    simulationSeed,
    homeFormation,
    awayFormation,
    homeLevel,
    awayLevel,
    tacticsVariety: variety,
    ...(styles ? { homeStyle: styles.home, awayStyle: styles.away } : {}),
  };
  // logic.md 7.8 IM2: the plan's instructions for the home XI, by lineup role.
  let trackedIds: number[] | null = null;
  // MM1: the men the plan's man-marking orders point at, resolved as at kick-off in both arms.
  const markTargets: Record<number, number> = {};
  if (config.instructions) {
    const planned = buildPlanInstructions(
      config.instructions,
      prepareMatchKickoffLineups(home, away).homeLineup,
    );
    trackedIds = Object.keys(planned).map(Number);
    for (const player of prepareMatchKickoffLineups({ ...home, playerInstructions: planned }, away)
      .homeLineup) {
      if (player.markTargetId != null) markTargets[player.userPlayerId] = player.markTargetId;
    }
    if (!config.instructionsControl) home.playerInstructions = planned;
  }
  return { home, away, simulationSeed, summary, trackedIds, markTargets };
}

export function runBatchMatch(config: SimBatchConfig, index: number): SimMatchRecord {
  const matchup = createBatchMatchup(config, index);
  const result = replayMatch(
    createSimReplay({
      home: matchup.home,
      away: matchup.away,
      simulationSeed: matchup.simulationSeed,
      // logic.md 7.9 GD5: with --subs the AI coach runs both benches.
      ...(config.subs ? { autoSubstitutions: { home: true, away: true } } : {}),
    }),
  );
  return {
    matchup: matchup.summary,
    finished: result.finished,
    finalFrameHash: result.frameHashes.at(-1) ?? "",
    metrics: computeMatchMetrics(result.timeline),
    defenceMetrics: computeDefenceMetrics(result.timeline),
    attackMetrics: computeAttackMetrics(result.timeline),
    ...(getBatchStyles(config, index) ? { styleMetrics: computeStyleSideMetrics(result.timeline) } : {}),
    ...(matchup.trackedIds
      ? {
          instructionMetrics: computeInstructionMetrics(
            result.timeline,
            "home",
            matchup.trackedIds,
            matchup.markTargets,
          ),
        }
      : {}),
  };
}
