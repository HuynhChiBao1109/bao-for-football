/**
 * logic.md 25.44: movement plays. Two players move together: the decoy runs so
 * that his marker has a choice (go with him or leave him free), the runner
 * attacks the room this opens, and the carrier plays whichever of the two the
 * defence has given up.
 *
 * Nothing here is an on/off rule: starting a play, reading it, following the
 * decoy and seeing the pass are all chances that come from the players' stats.
 * This module only knows points and stats; the attacking AI asks it for a play
 * and what a pass is worth, the defensive AI whether the marker goes along.
 */
import { metersBetween, PITCH } from "./match-pitch.util";
import { toMatchRole, type MatchRole } from "./match-roles.util";
import type { PlayerAIState } from "./match-movement.util";

export type PlayPoint = { x: number; y: number };
export type PlaySide = "home" | "away";

export type MovementPlayKind =
  /** The forward drops towards the ball, a team-mate runs where his marker was. */
  | "drop_and_run"
  /** The winger pulls the full back to the touchline, a team-mate takes the inside channel. */
  | "wide_drag"
  /** The winger goes inside with the full back, the own full back goes round the outside. */
  | "inside_drag"
  /** Two forwards cross: one pulls the centre back aside, the other takes his place. */
  | "cross_runs"
  /** Ball wide in the final third: a run to the near post frees the spot behind it. */
  | "near_post"
  /** A midfielder pulls his marker out of the lane to a forward. */
  | "lane_opener"
  /** Short options on one side, the far winger waits alone for the switch. */
  | "overload_switch";

export const MOVEMENT_PLAY_KINDS: readonly MovementPlayKind[] = [
  "drop_and_run",
  "wide_drag",
  "inside_drag",
  "cross_runs",
  "near_post",
  "lane_opener",
  "overload_switch",
];

export type MovementPlay = {
  kind: MovementPlayKind;
  decoyId: number;
  runnerId: number;
  /** The opponent the decoy wants to take away. */
  markerId: number;
  /** Where that opponent stood when the play started: the room it should open. */
  markerFrom: PlayPoint;
  decoySpot: PlayPoint;
  runnerSpot: PlayPoint;
  /** Runs only once the marker has moved, or a beat later on his own reading. */
  runnerStarted: boolean;
  startedAtTick: number;
  expiresAtTick: number;
};

export type PlayPlayer = {
  id: number;
  role: string;
  position: PlayPoint;
  /** 0–100. */
  attackAwareness: number;
  speed: number;
  playStyle?: string | null;
  playStyleStrength?: number | null;
  isOffside?: boolean;
  /** How much he likes to run without the ball (1 = average); orders to stay back lower it. */
  runBias?: number | null;
};

export type PlayOpponent = { id: number; role: string; position: PlayPoint };

export const MOVEMENT_PLAY_BALANCE = Object.freeze({
  /** MP1: chance per decision that two players who see it start a play. */
  startBase: 0.24,
  startAwareness: 0.4,
  /** MP1: share of that chance when the carrier is closed down, and on a counter. */
  pressuredShare: 0.4,
  pressuredFrom: 0.66,
  transitionShare: 0.5,
  /** MP1: attack awareness at which a player sees nothing / everything. */
  awarenessFloor: 45,
  awarenessSpan: 50,
  /** MP1: a play lasts this many frames. */
  durationTicks: 6,
  /** MP2: a decoy needs an opponent this close (metres) to have somebody to pull. */
  markerMeters: 12,
  /** MP2: the runner is this near the room, not already in it. */
  runnerMinMeters: 5,
  runnerMaxMeters: 26,
  /** MP2: how much the pick between possible plays spreads (0 = always the best). */
  pickTemperature: 0.3,
  /** MP3: the run stays this far (units) on the right side of the offside line. */
  onsideMargin: 1.4,
  /** MP3: the runner goes when the marker has moved this far (metres)... */
  goAfterDragMeters: 2,
  /** ...or after this many frames, with a chance from his awareness. */
  goAfterTicks: 2,
  goUnaidedChance: 0.55,
  /** MP4: chance that the marker goes with the decoy. */
  followBase: 0.66,
  followAwareness: -0.42,
  followLure: 0.34,
  followManMarking: 0.18,
  followZonal: -0.16,
  followMin: 0.12,
  followMax: 0.92,
  /** MP4: how far (units) from his place in the line he lets himself be pulled. */
  leashUnits: 20,
  leashAwareness: -6,
  /** MP4: he stays this close to the decoy (units). */
  markDistance: 2.2,
  /** MP5: chance that the carrier reads the play. */
  seeBase: 0.35,
  seeVision: 0.6,
  seePressure: -0.25,
  /** MP5: points for the pass into the room, times how open it is. */
  runnerPassBonus: 17,
  /** MP5: points for the decoy when nobody went with him. */
  freeDecoyBonus: 11,
  /** MP5: points a marked decoy loses while the runner is the better pass. */
  markedDecoyPenalty: 6,
  /** MP5: distance of the nearest opponent (metres) at which the room is shut / open. */
  shutMeters: 2,
  openMeters: 8,
  /** MP5: a decoy counts as free with his nearest opponent this far off (metres). */
  decoyMarkedMeters: 2.5,
  decoyFreeMeters: 7,
  /** MP6: the decoy who gets the ball lays it off to the runner: share of the bonus on top. */
  thirdManShare: 0.35,
  /** MP7: weight of a style whose job this is. */
  dummyRunnerShare: 1.9,
  deepLyingShare: 1.5,
  holePlayerShare: 1.3,
});

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const clamp01 = (value: number) => clamp(value, 0, 1);
const lerp = (from: number, to: number, share: number) => from + (to - from) * share;
const forwardOf = (side: PlaySide): -1 | 1 => (side === "home" ? -1 : 1);
const round = (point: PlayPoint): PlayPoint => ({
  x: Number(point.x.toFixed(2)),
  y: Number(point.y.toFixed(2)),
});

/** 0–1: how well a player reads space (attack awareness 45 → 0, 95 → 1). */
export function getPlayRead(awareness: number) {
  const balance = MOVEMENT_PLAY_BALANCE;
  return clamp01((awareness - balance.awarenessFloor) / balance.awarenessSpan);
}

type PlayStyleHolder = Pick<PlayPlayer, "playStyle" | "playStyleStrength">;

/** MP7: a style that lives from this movement looks for it more often. */
function getStyleShare(kind: MovementPlayKind, decoy: PlayStyleHolder, runner: PlayStyleHolder) {
  const balance = MOVEMENT_PLAY_BALANCE;
  const share = (player: PlayStyleHolder, style: string, value: number) =>
    player.playStyle === style ? 1 + (value - 1) * (player.playStyleStrength ?? 0.75) : 1;
  return (
    share(decoy, "dummy_runner", balance.dummyRunnerShare) *
    (kind === "drop_and_run" ? share(decoy, "deep_lying_forward", balance.deepLyingShare) : 1) *
    share(runner, "hole_player", balance.holePlayerShare)
  );
}

export type FindMovementPlayInput = {
  side: PlaySide;
  tick: number;
  zone: "launch" | "progress" | "finish" | string;
  ball: PlayPoint;
  carrierId: number;
  /** The player the ball is being played to now: he is busy. */
  receiverId?: number | null;
  /** The rest defence and the player who keeps the ball company stay out of it. */
  busyIds?: ReadonlySet<number>;
  teammates: PlayPlayer[];
  opponents: PlayOpponent[];
  closePressure: number;
  isTransition: boolean;
  /** logic.md 25.48 TR4: what the team's idea and the picture make of each play. */
  teamWeight?: (kind: MovementPlayKind) => number;
  controlAt?: (point: PlayPoint) => number;
  random: () => number;
};

type PlayCandidate = {
  kind: MovementPlayKind;
  decoy: PlayPlayer;
  runner: PlayPlayer;
  marker: PlayOpponent;
  decoySpot: PlayPoint;
  runnerSpot: PlayPoint;
  /** 0–1: how well the picture on the pitch fits. */
  fit: number;
};

/** The deepest y an attacker may stand at without being offside. */
export function getPlayOnsideY(side: PlaySide, opponents: PlayOpponent[], ball: PlayPoint) {
  const forward = forwardOf(side);
  const depths = opponents.map((opponent) => opponent.position.y * forward).sort((a, b) => b - a);
  const line = Math.max(depths[1] ?? -Infinity, ball.y * forward, 50 * forward);
  return (line - MOVEMENT_PLAY_BALANCE.onsideMargin) * forward;
}

/** MP2: every play the picture allows. */
export function listMovementPlays(input: FindMovementPlayInput): PlayCandidate[] {
  const balance = MOVEMENT_PLAY_BALANCE;
  const forward = forwardOf(input.side);
  const goalY = PITCH.attackingGoalLineY[input.side];
  const depthOf = (point: PlayPoint) => point.y * forward;
  const goalDepth = (point: PlayPoint) => Math.abs(goalY - point.y);
  const onsideY = getPlayOnsideY(input.side, input.opponents, input.ball);
  const keepOnside = (point: PlayPoint): PlayPoint => ({
    x: clamp(point.x, 5, 95),
    y: clamp(depthOf(point) > onsideY * forward ? onsideY : point.y, 6, 94),
  });
  const opponents = input.opponents.filter((opponent) => toMatchRole(opponent.role) !== "GK");
  const free = input.teammates.filter(
    (player) =>
      player.id !== input.carrierId &&
      player.id !== input.receiverId &&
      !input.busyIds?.has(player.id) &&
      !player.isOffside &&
      !["GK", "CB"].includes(toMatchRole(player.role)),
  );
  const is = (player: { role: string }, ...roles: MatchRole[]) =>
    roles.includes(toMatchRole(player.role));
  const sideOf = (point: PlayPoint) => (point.x < 50 ? -1 : 1);
  const isBack = (opponent: PlayOpponent) => is(opponent, "CB", "FB");
  /** His marker: the nearest opponent level with him or goal-side. */
  const markerOf = (player: PlayPlayer, fits: (opponent: PlayOpponent) => boolean) =>
    opponents
      .filter(
        (opponent) => fits(opponent) && depthOf(opponent.position) >= depthOf(player.position) - 3,
      )
      .map((opponent) => ({ opponent, meters: metersBetween(opponent.position, player.position) }))
      .filter((item) => item.meters <= balance.markerMeters)
      .sort((left, right) => left.meters - right.meters || left.opponent.id - right.opponent.id)[0];
  const candidates: PlayCandidate[] = [];
  const add = (
    kind: MovementPlayKind,
    decoy: PlayPlayer,
    marker: { opponent: PlayOpponent; meters: number } | undefined,
    runners: PlayPlayer[],
    decoySpot: PlayPoint,
    runnerSpot: PlayPoint,
    weight: number,
    maxRunMeters: number = balance.runnerMaxMeters,
  ) => {
    if (!marker) return;
    const spot = keepOnside(runnerSpot);
    const runner = runners
      .filter((player) => player.id !== decoy.id)
      .map((player) => ({ player, meters: metersBetween(player.position, spot) }))
      .filter((item) => item.meters >= balance.runnerMinMeters && item.meters <= maxRunMeters)
      .map((item) => ({
        player: item.player,
        value:
          1 -
          item.meters / 40 +
          getPlayRead(item.player.attackAwareness) * 0.35 +
          clamp01((item.player.speed - 55) / 40) * 0.2,
      }))
      .sort((left, right) => right.value - left.value || left.player.id - right.player.id)[0];
    if (!runner) return;
    candidates.push({
      kind,
      decoy,
      runner: runner.player,
      marker: marker.opponent,
      decoySpot: round(keepOnside(decoySpot)),
      runnerSpot: round(spot),
      fit:
        weight *
        (0.55 + 0.45 * (1 - marker.meters / balance.markerMeters)) *
        clamp(runner.value, 0.2, 1.4) *
        getStyleShare(kind, decoy, runner.player),
    });
  };

  const ballSide = sideOf(input.ball);
  const ballWide = Math.abs(input.ball.x - 50);
  const inOwnThird = input.zone === "launch";

  for (const decoy of free) {
    const ahead = depthOf(decoy.position) - depthOf(input.ball);
    const lateral = Math.abs(decoy.position.x - 50);
    const flank = sideOf(decoy.position);

    if (!inOwnThird && is(decoy, "ST", "AM") && ahead >= 9 && ahead <= 42) {
      const marker = markerOf(decoy, isBack);
      if (marker && goalDepth(decoy.position) >= 16) {
        add(
          "drop_and_run",
          decoy,
          marker,
          free.filter((player) => is(player, "ST", "W", "AM", "CM")),
          {
            x: lerp(decoy.position.x, input.ball.x, 0.28),
            y: decoy.position.y - forward * Math.min(11, ahead - 5),
          },
          { x: marker.opponent.position.x, y: marker.opponent.position.y + forward * 5 },
          1,
        );
      }
    }

    if (!inOwnThird && is(decoy, "W") && lateral >= 12 && lateral <= 40 && ahead >= -6) {
      const marker = markerOf(decoy, (opponent) => is(opponent, "FB", "CB"));
      add(
        "wide_drag",
        decoy,
        marker,
        free.filter(
          (player) => is(player, "CM", "AM", "ST", "FB") && Math.abs(player.position.x - 50) <= 42,
        ),
        { x: 50 + flank * 45, y: decoy.position.y - forward * 4 },
        {
          x: 50 + flank * 20,
          y: (marker?.opponent.position.y ?? decoy.position.y) + forward * 4,
        },
        0.95,
      );
    }

    if (!inOwnThird && is(decoy, "W") && lateral >= 18 && ahead >= -4) {
      const marker = markerOf(decoy, (opponent) => is(opponent, "FB"));
      add(
        "inside_drag",
        decoy,
        marker,
        free.filter((player) => is(player, "FB") && sideOf(player.position) === flank),
        { x: 50 + flank * 13, y: decoy.position.y + forward * 3 },
        { x: 50 + flank * 43, y: decoy.position.y + forward * 1 },
        ballSide === flank ? 1.1 : 0.8,
        34,
      );
    }

    if (!inOwnThird && is(decoy, "ST") && ahead >= 6 && goalDepth(decoy.position) >= 12) {
      const marker = markerOf(decoy, (opponent) => is(opponent, "CB"));
      const toBall = Math.sign(input.ball.x - decoy.position.x) || 1;
      add(
        "cross_runs",
        decoy,
        marker,
        free.filter((player) => is(player, "ST", "W", "AM")),
        { x: decoy.position.x + toBall * 17, y: decoy.position.y + forward * 3 },
        {
          x: marker?.opponent.position.x ?? decoy.position.x,
          y: (marker?.opponent.position.y ?? decoy.position.y) + forward * 4,
        },
        0.9,
      );
    }

    if (
      input.zone === "finish" &&
      ballWide >= 18 &&
      is(decoy, "ST", "AM", "W") &&
      Math.abs(decoy.position.x - 50) <= 24 &&
      goalDepth(decoy.position) <= 30
    ) {
      const marker = markerOf(decoy, (opponent) => is(opponent, "CB", "FB", "DM", "CM"));
      add(
        "near_post",
        decoy,
        marker,
        free.filter((player) => is(player, "ST", "AM", "W", "CM")),
        { x: 50 + ballSide * 7, y: goalY - forward * 6.5 },
        // The spot the near-post run leaves: the penalty spot or the far post.
        input.tick % 2 === 0
          ? { x: 50 - ballSide * 2, y: goalY - forward * 11 }
          : { x: 50 - ballSide * 10, y: goalY - forward * 7.5 },
        1.15,
      );
    }
  }

  // The lane to a forward runs past an opponent: a midfielder takes him away.
  for (const forwardPlayer of free.filter((player) => is(player, "ST", "AM", "W"))) {
    const laneMeters = metersBetween(input.ball, forwardPlayer.position);
    if (laneMeters < 14 || laneMeters > 36) continue;
    if (depthOf(forwardPlayer.position) - depthOf(input.ball) < 9) continue;
    const blocker = opponents
      .filter((opponent) => is(opponent, "DM", "CM", "AM", "ST", "W"))
      .map((opponent) => ({
        opponent,
        aside: distanceToLane(opponent.position, input.ball, forwardPlayer.position),
      }))
      .filter((item) => item.aside <= 5)
      .sort((left, right) => left.aside - right.aside || left.opponent.id - right.opponent.id)[0];
    if (!blocker) continue;
    const decoy = free
      .filter((player) => player.id !== forwardPlayer.id && is(player, "DM", "CM", "AM"))
      .map((player) => ({
        player,
        meters: metersBetween(player.position, blocker.opponent.position),
      }))
      .filter((item) => item.meters <= balance.markerMeters)
      .sort((left, right) => left.meters - right.meters || left.player.id - right.player.id)[0];
    if (!decoy) continue;
    const laneX = lerp(input.ball.x, forwardPlayer.position.x, 0.5);
    const away = Math.sign(decoy.player.position.x - laneX) || -ballSide;
    candidates.push({
      kind: "lane_opener",
      decoy: decoy.player,
      runner: forwardPlayer,
      marker: blocker.opponent,
      decoySpot: round(
        keepOnside({
          x: decoy.player.position.x + away * 13,
          y: decoy.player.position.y - forward * 2,
        }),
      ),
      runnerSpot: round({
        x: lerp(forwardPlayer.position.x, input.ball.x, 0.12),
        y: lerp(forwardPlayer.position.y, input.ball.y, 0.16),
      }),
      fit:
        0.8 *
        (0.6 + 0.4 * (1 - decoy.meters / balance.markerMeters)) *
        (0.75 + 0.35 * getPlayRead(forwardPlayer.attackAwareness)) *
        getStyleShare("lane_opener", decoy.player, forwardPlayer),
    });
  }

  // Many opponents on the ball's side: the far winger stays out for the switch.
  if (!inOwnThird && ballWide >= 14) {
    const crowd = opponents.filter(
      (opponent) => metersBetween(opponent.position, input.ball) <= 20,
    ).length;
    const farPlayer = free
      .filter(
        (player) =>
          is(player, "W", "FB") &&
          sideOf(player.position) !== ballSide &&
          Math.abs(player.position.x - input.ball.x) >= 32 &&
          depthOf(player.position) >= depthOf(input.ball) - 14,
      )
      .sort(
        (left, right) =>
          Number(is(right, "W")) - Number(is(left, "W")) ||
          depthOf(right.position) - depthOf(left.position) ||
          left.id - right.id,
      )[0];
    const helper = free
      .filter((player) => player.id !== farPlayer?.id && is(player, "CM", "AM", "W", "ST"))
      .map((player) => ({ player, meters: metersBetween(player.position, input.ball) }))
      .filter((item) => item.meters >= 9 && item.meters <= 26)
      .sort((left, right) => left.meters - right.meters || left.player.id - right.player.id)[0];
    const marker = helper ? markerOf(helper.player, () => true) : undefined;
    if (crowd >= 4 && farPlayer && helper && marker) {
      candidates.push({
        kind: "overload_switch",
        decoy: helper.player,
        runner: farPlayer,
        marker: marker.opponent,
        decoySpot: round(
          keepOnside({
            x: input.ball.x - ballSide * 6,
            y: input.ball.y + forward * 8,
          }),
        ),
        runnerSpot: round(
          keepOnside({
            x: 50 - ballSide * 43,
            y:
              Math.max(depthOf(farPlayer.position), depthOf(input.ball) + 6) * forward,
          }),
        ),
        fit: 0.6 + 0.08 * Math.min(4, crowd - 3),
      });
    }
  }
  return candidates;
}

/** Units from a point to the ball → receiver lane, 99 outside its middle part. */
function distanceToLane(point: PlayPoint, from: PlayPoint, to: PlayPoint) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared <= 0) return 99;
  const share = ((point.x - from.x) * dx + (point.y - from.y) * dy) / lengthSquared;
  if (share < 0.2 || share > 0.88) return 99;
  return Math.hypot(point.x - (from.x + dx * share), point.y - (from.y + dy * share));
}

/** MP1: chance that these two start the play now. */
export function getPlayStartChance(input: {
  decoyAwareness: number;
  runnerAwareness: number;
  fit: number;
  closePressure: number;
  isTransition: boolean;
  runBias?: number;
}) {
  const balance = MOVEMENT_PLAY_BALANCE;
  const read =
    (getPlayRead(input.decoyAwareness) + getPlayRead(input.runnerAwareness)) / 2;
  return clamp01(
    (balance.startBase + balance.startAwareness * read) *
      clamp(input.fit, 0.1, 2.2) *
      clamp(input.runBias ?? 1, 0.3, 1.4) *
      (input.closePressure >= balance.pressuredFrom ? balance.pressuredShare : 1) *
      (input.isTransition ? balance.transitionShare : 1),
  );
}

/** MP1–MP2: a new play, or null when nothing fits or nobody goes this time. */
export function findMovementPlay(input: FindMovementPlayInput): MovementPlay | null {
  const balance = MOVEMENT_PLAY_BALANCE;
  const candidates = listMovementPlays(input)
    .map((candidate) => ({
      ...candidate,
      // TR4: the team's idea decides which play; the space it aims at must be there to win.
      fit:
        candidate.fit *
        (input.teamWeight?.(candidate.kind) ?? 1) *
        (1 + 0.35 * (input.controlAt?.(candidate.runnerSpot) ?? 0)),
    }))
    .filter((candidate) => candidate.fit > 0.05);
  if (!candidates.length) return null;
  const best = Math.max(...candidates.map((candidate) => candidate.fit));
  const weights = candidates.map((candidate) =>
    Math.exp((candidate.fit - best) / balance.pickTemperature),
  );
  let roll = input.random() * weights.reduce((sum, weight) => sum + weight, 0);
  const picked =
    candidates.find((_candidate, index) => {
      roll -= weights[index];
      return roll <= 0;
    }) ?? candidates[candidates.length - 1];
  const chance = getPlayStartChance({
    decoyAwareness: picked.decoy.attackAwareness,
    runnerAwareness: picked.runner.attackAwareness,
    fit: picked.fit,
    runBias: ((picked.decoy.runBias ?? 1) + (picked.runner.runBias ?? 1)) / 2,
    closePressure: input.closePressure,
    isTransition: input.isTransition,
  });
  if (input.random() >= chance) return null;
  return {
    kind: picked.kind,
    decoyId: picked.decoy.id,
    runnerId: picked.runner.id,
    markerId: picked.marker.id,
    markerFrom: round(picked.marker.position),
    decoySpot: picked.decoySpot,
    runnerSpot: picked.runnerSpot,
    runnerStarted: false,
    startedAtTick: input.tick,
    expiresAtTick: input.tick + balance.durationTicks,
  };
}

/**
 * Metres the marker has gone the decoy's way from where he stood. Only that
 * part counts: the whole line also shifts with the ball.
 */
export function getDraggedMeters(play: MovementPlay, opponents: PlayOpponent[]) {
  const marker = opponents.find((opponent) => opponent.id === play.markerId);
  const pull = metersBetween(play.decoySpot, play.markerFrom);
  if (!marker || pull < 0.5) return 0;
  const along = (point: PlayPoint) => ({
    x: ((point.x - play.markerFrom.x) / PITCH.coordinateMax) * PITCH.widthMeters,
    y: ((point.y - play.markerFrom.y) / PITCH.coordinateMax) * PITCH.lengthMeters,
  });
  const way = along(play.decoySpot);
  const moved = along(marker.position);
  return Math.max(0, (moved.x * way.x + moved.y * way.y) / pull);
}

/**
 * MP3: the play in the next frame. The runner waits for the marker to move;
 * after a beat he may go on his own reading. Null when it is over.
 */
export function advanceMovementPlay(input: {
  play: MovementPlay;
  tick: number;
  side: PlaySide;
  ball: PlayPoint;
  carrierId: number;
  teammates: PlayPlayer[];
  opponents: PlayOpponent[];
  random: () => number;
}): MovementPlay | null {
  const balance = MOVEMENT_PLAY_BALANCE;
  const { play } = input;
  if (input.tick > play.expiresAtTick || input.carrierId === play.runnerId) return null;
  const runner = input.teammates.find((player) => player.id === play.runnerId);
  const decoy = input.teammates.find((player) => player.id === play.decoyId);
  if (!runner || !decoy) return null;
  const elapsed = input.tick - play.startedAtTick;
  const started =
    play.runnerStarted ||
    // These two only have to be in the right place in time.
    play.kind === "overload_switch" ||
    play.kind === "near_post" ||
    getDraggedMeters(play, input.opponents) >= balance.goAfterDragMeters ||
    (elapsed >= balance.goAfterTicks &&
      input.random() <
        balance.goUnaidedChance * (0.6 + 0.8 * getPlayRead(runner.attackAwareness)));
  const forward = forwardOf(input.side);
  const onsideY = getPlayOnsideY(input.side, input.opponents, input.ball);
  const keep = (point: PlayPoint) =>
    round({ x: point.x, y: point.y * forward > onsideY * forward ? onsideY : point.y });
  return {
    ...play,
    runnerStarted: started,
    decoySpot: keep(play.decoySpot),
    runnerSpot: keep(play.runnerSpot),
  };
}

const PLAY_STATES: Record<MovementPlayKind, { decoy: PlayerAIState; runner: PlayerAIState }> = {
  drop_and_run: { decoy: "DROP_SHORT", runner: "ATTACK_SPACE_BEHIND" },
  wide_drag: { decoy: "MOVE_TO_SPACE", runner: "THIRD_MAN_RUN" },
  inside_drag: { decoy: "CUT_INSIDE", runner: "OVERLAP" },
  cross_runs: { decoy: "DIAGONAL_RUN", runner: "ATTACK_SPACE_BEHIND" },
  near_post: { decoy: "ATTACK_SPACE", runner: "BACK_POST_RUN" },
  lane_opener: { decoy: "MOVE_TO_SPACE", runner: "DROP_SHORT" },
  overload_switch: { decoy: "PASS_SUPPORT", runner: "HOLD_WIDTH" },
};

/** MP3: how the two of them move. */
export function getPlayMoveState(kind: MovementPlayKind, part: "decoy" | "runner") {
  return PLAY_STATES[kind][part];
}

/** MP4: chance that the marker goes with the decoy instead of holding his zone. */
export function getDecoyFollowChance(input: {
  /** 0–1. */
  markerAwareness: number;
  /** 0–100: the decoy's attack awareness. */
  decoyAwareness: number;
  markingStyle: "man" | "zonal" | "hybrid" | string;
}) {
  const balance = MOVEMENT_PLAY_BALANCE;
  return clamp(
    balance.followBase +
      balance.followAwareness * (clamp01(input.markerAwareness) - 0.6) +
      balance.followLure * (getPlayRead(input.decoyAwareness) - 0.5) +
      (input.markingStyle === "man" ? balance.followManMarking : 0) +
      (input.markingStyle === "zonal" ? balance.followZonal : 0),
    balance.followMin,
    balance.followMax,
  );
}

/** MP4: one roll per play: he goes along or he does not, he does not dither. */
export function getPlayRoll(play: Pick<MovementPlay, "startedAtTick">, id: number, salt: number) {
  let value = Math.imul(
    ((play.startedAtTick * 7919 + id * 104_729 + salt * 31) >>> 0) ^ 0x9e3779b9,
    0x85ebca6b,
  );
  value ^= value >>> 13;
  value = Math.imul(value, 0xc2b2ae35);
  value ^= value >>> 16;
  return ((value >>> 0) + 0.5) / 4_294_967_296;
}

/** MP4: how far from his place he lets himself be pulled (units). */
export function getDecoyLeash(markerAwareness: number) {
  const balance = MOVEMENT_PLAY_BALANCE;
  return balance.leashUnits + balance.leashAwareness * clamp01(markerAwareness);
}

/** MP5: chance that the carrier reads the play (one roll per play and carrier). */
export function getPlaySeenChance(input: { vision: number; closePressure: number }) {
  const balance = MOVEMENT_PLAY_BALANCE;
  return clamp(
    balance.seeBase +
      balance.seeVision * clamp01(input.vision / 100) +
      balance.seePressure * clamp01(input.closePressure),
    0.1,
    0.97,
  );
}

/** MP5–MP6: points a pass gains or loses because of the play. */
export function getPlayPassBonus(input: {
  play: MovementPlay;
  receiverId: number;
  target: PlayPoint;
  carrierId: number;
  opponents: PlayOpponent[];
}) {
  const balance = MOVEMENT_PLAY_BALANCE;
  const outfield = input.opponents.filter((opponent) => toMatchRole(opponent.role) !== "GK");
  const nearest = (point: PlayPoint) =>
    Math.min(99, ...outfield.map((opponent) => metersBetween(opponent.position, point)));
  const isDecoyOnBall = input.carrierId === input.play.decoyId;
  if (input.receiverId === input.play.runnerId) {
    if (!input.play.runnerStarted) return 0;
    const open = clamp01(
      (nearest(input.target) - balance.shutMeters) / (balance.openMeters - balance.shutMeters),
    );
    return balance.runnerPassBonus * open * (isDecoyOnBall ? 1 + balance.thirdManShare : 1);
  }
  if (input.receiverId === input.play.decoyId) {
    const free = clamp01(
      (nearest(input.target) - balance.decoyMarkedMeters) /
        (balance.decoyFreeMeters - balance.decoyMarkedMeters),
    );
    return free * balance.freeDecoyBonus - (1 - free) * balance.markedDecoyPenalty;
  }
  return 0;
}
