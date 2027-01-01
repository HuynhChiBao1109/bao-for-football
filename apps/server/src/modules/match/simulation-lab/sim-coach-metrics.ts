/**
 * logic.md 7.10 DO: what a shout or a change of formation does, measured on
 * pairs. From the same frame of the same match the next frames are played
 * twice, with and without the command; everything else is equal, so the mean
 * difference over many pairs is what the command did.
 */
import { shouldFreezeMatchClock } from "../match-clock.util";
import {
  applyMatchCommandsForFrame,
  type MatchCommand,
  type MatchLineups,
  type MatchReplayLog,
} from "../match-commands.util";
import { buildEngineHistory } from "../match-history.util";
import { generateNextMatchTick, type MatchSnapshot } from "../match-simulation.util";
import { toMatchRole } from "../match-roles.util";

export type CoachSide = "home" | "away";

/** What one side did in a stretch of play. */
export type CoachWindowMetrics = {
  possessionShare: number;
  /** Share of live time with the ball in the half it attacks. */
  territory: number;
  passes: number;
  passCompletion: number;
  shots: number;
  shotsAgainst: number;
  goals: number;
  goalsAgainst: number;
  /** Times it took the ball off the other side in open play. */
  regains: number;
  /** Seconds the other side keeps the ball before it is lost. */
  opponentSpellSeconds: number;
  /** Metres from the man on the ball (other side) to the nearest of this side. */
  pressMeters: number;
  /** Metres of its centre backs from their goal line. */
  lineMeters: number;
  /** Its players in the other box while it has the ball there or near. */
  menInBox: number;
  /** Mean stamina the outfield players lost. */
  staminaLost: number;
};

const mean = (values: number[]) =>
  values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;

export function computeCoachWindow(
  before: MatchSnapshot,
  frames: readonly MatchSnapshot[],
  side: CoachSide,
): CoachWindowMetrics {
  const other: CoachSide = side === "home" ? "away" : "home";
  const last = frames.at(-1) ?? before;
  const playersOf = (frame: MatchSnapshot, who: CoachSide) =>
    who === "home" ? frame.homePlayers : frame.awayPlayers;
  const depthOf = (y: number) => (side === "home" ? 96 - y : y - 4);
  const stat = (who: CoachSide, key: "shots" | "passesAttempted" | "passesCompleted" | "possessionMs") =>
    Number(last.matchStats?.[who]?.[key] ?? 0) - Number(before.matchStats?.[who]?.[key] ?? 0);

  let liveMs = 0;
  let forwardMs = 0;
  let regains = 0;
  const spells: number[] = [];
  let spellMs = 0;
  let previous = before;
  const press: number[] = [];
  const line: number[] = [];
  const box: number[] = [];
  for (const frame of frames) {
    const live = frame.matchStep === "play" && !shouldFreezeMatchClock(frame.highlight?.event ?? null);
    if (live) {
      liveMs += frame.durationMs;
      if (depthOf(frame.ball.y) > 46) forwardMs += frame.durationMs;
      if (frame.possession === other) spellMs += frame.durationMs;
      else {
        if (spellMs > 0) spells.push(spellMs / 1000);
        spellMs = 0;
      }
      if (previous.possession === other && frame.possession === side) regains += 1;
      const carrier = playersOf(frame, other).find(
        (player) => player.userPlayerId === frame.ball.ownerPlayerId,
      );
      if (carrier) {
        press.push(
          Math.min(
            ...playersOf(frame, side).map((player) =>
              Math.hypot((player.x - carrier.x) * 0.74, (player.y - carrier.y) * 1.14),
            ),
          ),
        );
      }
      const backs = playersOf(frame, side).filter((player) => toMatchRole(player.role) === "CB");
      if (backs.length) line.push(mean(backs.map((player) => depthOf(player.y) * 1.14)));
      if (frame.possession === side && depthOf(frame.ball.y) > 62) {
        box.push(
          playersOf(frame, side).filter(
            (player) => depthOf(player.y) >= 77 && player.x >= 20 && player.x <= 80,
          ).length,
        );
      }
    }
    previous = frame;
  }
  const started = new Map(playersOf(before, side).map((player) => [player.userPlayerId, player.stamina]));
  const attempted = stat(side, "passesAttempted");
  const possession = stat("home", "possessionMs") + stat("away", "possessionMs");
  const score = (frame: MatchSnapshot, who: CoachSide) =>
    who === "home" ? frame.homeScore : frame.awayScore;
  return {
    possessionShare: possession ? stat(side, "possessionMs") / possession : 0.5,
    territory: liveMs ? forwardMs / liveMs : 0.5,
    passes: attempted,
    passCompletion: attempted ? stat(side, "passesCompleted") / attempted : Number.NaN,
    shots: stat(side, "shots"),
    shotsAgainst: stat(other, "shots"),
    goals: score(last, side) - score(before, side),
    goalsAgainst: score(last, other) - score(before, other),
    regains,
    opponentSpellSeconds: spells.length ? mean(spells) : Number.NaN,
    pressMeters: press.length ? mean(press) : Number.NaN,
    lineMeters: line.length ? mean(line) : Number.NaN,
    menInBox: box.length ? mean(box) : Number.NaN,
    staminaLost: mean(
      playersOf(last, side)
        .filter((player) => toMatchRole(player.role) !== "GK" && started.has(player.userPlayerId))
        .map((player) => Number(started.get(player.userPlayerId)) - player.stamina),
    ),
  };
}

/** Plays on from a frame of a finished timeline, with these commands on top. */
export function playOnFrom(input: {
  replay: MatchReplayLog;
  timeline: readonly MatchSnapshot[];
  /** The last frame that is kept. */
  frameId: number;
  frames: number;
  commands?: readonly MatchCommand[];
}): MatchSnapshot[] {
  const history = input.timeline.slice(0, input.frameId + 1) as MatchSnapshot[];
  let latest = history[history.length - 1];
  const played: MatchSnapshot[] = [];
  for (let index = 0; index < input.frames; index += 1) {
    let lineups: MatchLineups = {
      homeLineup: latest.homePlayers,
      awayLineup: latest.awayPlayers,
      substitutions: latest.substitutions ?? null,
      coachOrders: latest.coachOrders ?? null,
    };
    lineups = applyMatchCommandsForFrame(lineups, input.commands ?? [], latest.frameId + 1);
    const result = generateNextMatchTick({
      previousTicks: buildEngineHistory(
        [...history.slice(-60), ...played],
        latest,
      ),
      homeLineup: lineups.homeLineup,
      awayLineup: lineups.awayLineup,
      homeTeamId: input.replay.homeTeamId,
      simulationSeed: input.replay.simulationSeed,
      substitutions: lineups.substitutions ?? null,
      coachOrders: lineups.coachOrders ?? null,
      assuredWin: input.replay.assuredWin ?? null,
    });
    if (!result) break;
    latest = result.snapshot;
    played.push(latest);
    if (latest.phase === "full_time") break;
  }
  return played;
}

export type CoachArmSummary = Record<
  keyof CoachWindowMetrics,
  { base: number; arm: number; diff: number; se: number; pairs: number }
>;

/** Mean of each metric in both arms, over the pairs in which both have it, with the error of the difference. */
export function compareCoachArms(
  pairs: ReadonlyArray<{ base: CoachWindowMetrics; arm: CoachWindowMetrics }>,
): CoachArmSummary {
  const keys = Object.keys(pairs[0]?.base ?? {}) as Array<keyof CoachWindowMetrics>;
  return Object.fromEntries(
    keys.map((key) => {
      const usable = pairs.filter(
        (pair) => Number.isFinite(pair.base[key]) && Number.isFinite(pair.arm[key]),
      );
      const diffs = usable.map((pair) => pair.arm[key] - pair.base[key]);
      const diff = mean(diffs);
      const variance =
        diffs.length > 1
          ? diffs.reduce((sum, value) => sum + (value - diff) ** 2, 0) / (diffs.length - 1)
          : 0;
      return [
        key,
        {
          base: mean(usable.map((pair) => pair.base[key])),
          arm: mean(usable.map((pair) => pair.arm[key])),
          diff,
          se: Math.sqrt(variance / Math.max(1, diffs.length)),
          pairs: diffs.length,
        },
      ];
    }),
  ) as CoachArmSummary;
}
