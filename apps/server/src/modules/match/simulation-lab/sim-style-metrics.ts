import { EMatchEvent } from "../enums";
import { MatchRenderPlayer, MatchSnapshot } from "../match-simulation.util";
import { toMatchRole } from "../match-roles.util";

/**
 * logic.md 7.7 PS11: per-team signature metrics of the coach's play styles,
 * from the public snapshot stream only (what the client sees).
 */

const PITCH_WIDTH_M = 68;
const PITCH_LENGTH_M = 105;
/** A pass at least this long, or lofted (long / lob / switch), is a long ball. */
const LONG_PASS_METERS = 30;
/** The ball this far from the own goal line (units) is in the opponent half. */
const HALF_DEPTH_UNITS = 46;
/** "Ball side" is counted only with the ball this far off the centre line. */
const BALL_SIDE_MIN_OFF_CENTRE = 12;

const RESTART_EVENTS = new Set<EMatchEvent | null>([
  EMatchEvent.THROW_IN,
  EMatchEvent.CORNER_KICK,
  EMatchEvent.GOAL_KICK,
  EMatchEvent.FREE_KICK,
  EMatchEvent.FOUL,
  EMatchEvent.OFFSIDE,
  EMatchEvent.GOAL_RESET,
  EMatchEvent.PENALTY,
  EMatchEvent.GOAL,
]);

type Side = "home" | "away";

export type SimStyleSideMetrics = {
  goals: number;
  goalsAgainst: number;
  shots: number;
  shotsOnTarget: number;
  possessionShare: number;
  passesAttempted: number;
  passesCompleted: number;
  /** Open-play pass frames of this side. */
  passes: number;
  longPasses: number;
  crosses: number;
  /** Metres from the own goal line of the deepest four outfielders, summed over defending frames. */
  defensiveLineSum: number;
  defendingFrames: number;
  /** The same, only while the opponent has the ball in its own half (high line vs deep block). */
  highLineSum: number;
  highLineFrames: number;
  /** Open-play possession changes won by this side, and those in the opponent half. */
  regains: number;
  highRegains: number;
  /** Regains followed by a shot of the same possession; match seconds and passes until it. */
  regainShots: number;
  regainToShotSeconds: number;
  regainToShotPasses: number;
  /** Outfield players on the ball's half (ball off-centre), summed over attacking frames. */
  ballSideSum: number;
  ballSideFrames: number;
  /** Average distance of outfield players from the centre line (m), summed over attacking frames. */
  widthSum: number;
  attackingFrames: number;
};

function emptySide(): SimStyleSideMetrics {
  return {
    goals: 0,
    goalsAgainst: 0,
    shots: 0,
    shotsOnTarget: 0,
    possessionShare: 0,
    passesAttempted: 0,
    passesCompleted: 0,
    passes: 0,
    longPasses: 0,
    crosses: 0,
    defensiveLineSum: 0,
    defendingFrames: 0,
    highLineSum: 0,
    highLineFrames: 0,
    regains: 0,
    highRegains: 0,
    regainShots: 0,
    regainToShotSeconds: 0,
    regainToShotPasses: 0,
    ballSideSum: 0,
    ballSideFrames: 0,
    widthSum: 0,
    attackingFrames: 0,
  };
}

function ownGoalY(side: Side) {
  return side === "home" ? 96 : 4;
}

function outfield(players: MatchRenderPlayer[]) {
  return players.filter((player) => toMatchRole(player.role) !== "GK");
}

function meters(from: { x: number; y: number }, to: { x: number; y: number }) {
  return Math.hypot(
    ((from.x - to.x) / 100) * PITCH_WIDTH_M,
    ((from.y - to.y) / 100) * PITCH_LENGTH_M,
  );
}

function clockSeconds(snapshot: MatchSnapshot) {
  return Number(snapshot.displaySecond ?? snapshot.second ?? 0);
}

export function computeStyleSideMetrics(
  timeline: MatchSnapshot[],
): Record<Side, SimStyleSideMetrics> {
  const result: Record<Side, SimStyleSideMetrics> = { home: emptySide(), away: emptySide() };
  const last = timeline.at(-1);
  const stats = last?.matchStats;
  const possessionTotal =
    Number(stats?.home?.possessionMs ?? 0) + Number(stats?.away?.possessionMs ?? 0);
  (["home", "away"] as Side[]).forEach((side) => {
    const own = result[side];
    own.goals = Number(side === "home" ? last?.homeScore : last?.awayScore) || 0;
    own.goalsAgainst = Number(side === "home" ? last?.awayScore : last?.homeScore) || 0;
    own.shots = Number(stats?.[side]?.shots ?? 0);
    own.shotsOnTarget = Number(stats?.[side]?.shotsOnTarget ?? 0);
    own.passesAttempted = Number(stats?.[side]?.passesAttempted ?? 0);
    own.passesCompleted = Number(stats?.[side]?.passesCompleted ?? 0);
    own.possessionShare =
      possessionTotal > 0 ? Number(stats?.[side]?.possessionMs ?? 0) / possessionTotal : 0.5;
  });

  timeline.forEach((snapshot, index) => {
    if (snapshot.matchStep !== "play") return;
    const event = snapshot.highlight?.event ?? null;
    const side = snapshot.possession as Side;
    if (side !== "home" && side !== "away") return;
    const defending: Side = side === "home" ? "away" : "home";
    const attackers = outfield(side === "home" ? snapshot.homePlayers : snapshot.awayPlayers);
    const defenders = outfield(defending === "home" ? snapshot.homePlayers : snapshot.awayPlayers);

    // Defensive line of the side without the ball.
    if (defenders.length >= 4) {
      const depths = defenders
        .map((player) => Math.abs(player.y - ownGoalY(defending)))
        .sort((a, b) => a - b)
        .slice(0, 4);
      const line = depths.reduce((sum, depth) => sum + depth, 0) / depths.length;
      result[defending].defensiveLineSum += (line / 100) * PITCH_LENGTH_M;
      result[defending].defendingFrames += 1;
      if (Math.abs(snapshot.ball.y - ownGoalY(defending)) > HALF_DEPTH_UNITS) {
        result[defending].highLineSum += (line / 100) * PITCH_LENGTH_M;
        result[defending].highLineFrames += 1;
      }
    }

    // Shape of the side with the ball.
    if (attackers.length) {
      const own = result[side];
      own.attackingFrames += 1;
      own.widthSum +=
        attackers.reduce((sum, player) => sum + (Math.abs(player.x - 50) / 100) * PITCH_WIDTH_M, 0) /
        attackers.length;
      const offCentre = snapshot.ball.x - 50;
      if (Math.abs(offCentre) >= BALL_SIDE_MIN_OFF_CENTRE) {
        own.ballSideFrames += 1;
        own.ballSideSum += attackers.filter(
          (player) => Math.sign(player.x - 50) === Math.sign(offCentre),
        ).length;
      }
    }

    // Open-play passes.
    if (event === EMatchEvent.PASS && snapshot.highlight.teamSide) {
      const passer = result[snapshot.highlight.teamSide];
      const style = snapshot.highlight.passStyle;
      passer.passes += 1;
      if (style === "cross") passer.crosses += 1;
      else {
        const from = { x: Number(snapshot.ball.fromX ?? snapshot.ball.x), y: Number(snapshot.ball.fromY ?? snapshot.ball.y) };
        const length = meters(from, snapshot.ball);
        if (style === "long" || style === "lob" || style === "switch" || length >= LONG_PASS_METERS) {
          passer.longPasses += 1;
        }
      }
    }

    // Regains: possession changes in open play.
    const previous = index > 0 ? timeline[index - 1] : null;
    if (
      !previous ||
      previous.matchStep !== "play" ||
      previous.possession === side ||
      RESTART_EVENTS.has(event) ||
      RESTART_EVENTS.has(previous.highlight?.event ?? null)
    ) {
      return;
    }
    const own = result[side];
    own.regains += 1;
    if (Math.abs(snapshot.ball.y - ownGoalY(side)) > HALF_DEPTH_UNITS) own.highRegains += 1;
    const shotsAtRegain = Number(snapshot.matchStats?.[side]?.shots ?? 0);
    let passes = 0;
    for (let next = index + 1; next < timeline.length; next += 1) {
      const frame = timeline[next];
      if (frame.possession !== side || frame.matchStep !== "play") {
        // A shot ends the possession too: count it if the frame recorded it.
        if (Number(frame.matchStats?.[side]?.shots ?? 0) > shotsAtRegain) {
          own.regainShots += 1;
          own.regainToShotSeconds += clockSeconds(frame) - clockSeconds(snapshot);
          own.regainToShotPasses += passes;
        }
        break;
      }
      if (frame.highlight?.event === EMatchEvent.PASS && frame.highlight.teamSide === side) passes += 1;
      if (Number(frame.matchStats?.[side]?.shots ?? 0) > shotsAtRegain) {
        own.regainShots += 1;
        own.regainToShotSeconds += clockSeconds(frame) - clockSeconds(snapshot);
        own.regainToShotPasses += passes;
        break;
      }
    }
  });
  return result;
}
