import { computeMatchMetrics, SimMatchMetrics } from "./sim-metrics";
import { createSimRandom, createSimTactics, createSimTeam, SIM_FORMATIONS } from "./sim-roster";
import { createSimReplay, replayMatch } from "./sim-runner";

export type SimBatchConfig = {
  /** Number of matches in the batch. */
  matches: number;
  /** Batch seed: the same seed always produces the same matchups and results. */
  seed: number;
};

export type SimMatchupSummary = {
  index: number;
  simulationSeed: number;
  homeFormation: number;
  awayFormation: number;
  homeLevel: number;
  awayLevel: number;
  tacticsVariety: "default" | "random";
};

export type SimMatchRecord = {
  matchup: SimMatchupSummary;
  finished: boolean;
  /** Hash of the final frame, a cheap fingerprint for the whole match. */
  finalFrameHash: string;
  metrics: SimMatchMetrics;
};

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
  const awayLevel = Math.round(68 + random() * 14);
  const homeSeed = Math.floor(random() * 2 ** 31);
  const awaySeed = Math.floor(random() * 2 ** 31);
  const simulationSeed = Math.floor(random() * 2 ** 31);

  const home = createSimTeam({
    teamId: 1,
    firstPlayerId: 100,
    seed: homeSeed,
    formation: homeFormation,
    level: homeLevel,
    tactics: createSimTactics(createSimRandom(homeSeed + 13), tacticsVariety),
  });
  const away = createSimTeam({
    teamId: 2,
    firstPlayerId: 200,
    seed: awaySeed,
    formation: awayFormation,
    level: awayLevel,
    tactics: createSimTactics(createSimRandom(awaySeed + 13), tacticsVariety),
  });

  const summary: SimMatchupSummary = {
    index,
    simulationSeed,
    homeFormation,
    awayFormation,
    homeLevel,
    awayLevel,
    tacticsVariety,
  };
  return { home, away, simulationSeed, summary };
}

export function runBatchMatch(config: SimBatchConfig, index: number): SimMatchRecord {
  const matchup = createBatchMatchup(config, index);
  const result = replayMatch(
    createSimReplay({
      home: matchup.home,
      away: matchup.away,
      simulationSeed: matchup.simulationSeed,
    }),
  );
  return {
    matchup: matchup.summary,
    finished: result.finished,
    finalFrameHash: result.frameHashes.at(-1) ?? "",
    metrics: computeMatchMetrics(result.timeline),
  };
}
