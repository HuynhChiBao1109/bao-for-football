/**
 * logic.md 25.48: the team reads the pitch once, then decides together.
 *
 * Nobody asks "where should I run?" on his own. Every decision frame the team
 * in possession gets one picture (state of play, ball, the opponents' block,
 * the numbers on each flank, who controls which space). From it comes one idea
 * for the whole team, held for a few frames; the runs, the plays, the swaps and
 * the carrier's pass all follow that idea. The players' stats decide how well
 * the team reads the picture and how well each one carries out his part.
 */
import { PITCH } from "./match-pitch.util";
import { toMatchRole } from "./match-roles.util";
import { leanTeamIdeas, type AttackLean } from "./match-team-memory.util";

export type TeamReadPoint = { x: number; y: number };

export type TeamReadPlayer = {
  id: number;
  role: string;
  position: TeamReadPoint;
  velocity?: TeamReadPoint;
  speed: number;
};

/** What the team is trying to do together. */
export type TeamIdeaKind =
  /** Go at a defence that is not set. */
  | "counter"
  /** Outnumber them on one flank: full back up, midfielder covers. */
  | "overload_flank"
  /** They are drawn to one side: get the ball to the other. */
  | "switch"
  /** They are set and compact: move them with decoys and swaps. */
  | "draw_out"
  /** Ball wide near their goal: fill the box. */
  | "attack_box"
  /** Nothing is on, or it is not safe: keep the ball and the shape. */
  | "keep";

export const TEAM_IDEAS: readonly TeamIdeaKind[] = [
  "counter",
  "overload_flank",
  "switch",
  "draw_out",
  "attack_box",
  "keep",
];

export type TeamIdea = {
  kind: TeamIdeaKind;
  /** The flank it is about (−1 left, 1 right, 0 none). */
  flank: -1 | 0 | 1;
  startedAtTick: number;
  expiresAtTick: number;
  /** How well it fitted the picture when it was picked. */
  value?: number;
};

export type FlankPicture = {
  own: number;
  opponents: number;
  /** −1…1: who controls the space ahead of the ball on this side. */
  control: number;
};

export type TeamPicture = {
  phase: "build_up" | "progress" | "attack";
  isTransition: boolean;
  /** 0–1 */
  pressure: number;
  /** Units from the own goal line. */
  ballDepth: number;
  ballFlank: -1 | 0 | 1;
  /** Units between the ball and the goal line attacked. */
  goalDepth: number;
  block: {
    /** Units of their line from the goal it defends. */
    lineDepth: number;
    /** Metres between their back line and their midfield. */
    depthMeters: number;
    /** Metres between their outermost midfielders and defenders. */
    widthMeters: number;
    /** Share of their outfield players behind the ball. */
    behindBall: number;
  };
  flanks: { left: FlankPicture; right: FlankPicture };
  /** Own outfield players behind the ball minus the opponents left up the pitch. */
  restSafety: number;
  /** The best free space ahead of the ball, or null. */
  bestSpace: { point: TeamReadPoint; value: number } | null;
  /** −1…1: who gets to this point first. */
  controlAt: (point: TeamReadPoint) => number;
};

export const TEAM_READ_BALANCE = Object.freeze({
  /** TR2: influence map: cells across and along the pitch, and the time scale (s). */
  columns: 8,
  rows: 12,
  controlSeconds: 0.9,
  /** TR2: a player's reaction before he turns to a new run (s), and base pace (m/s). */
  reactionSeconds: 0.35,
  slowMetersPerSecond: 5.6,
  fastMetersPerSecond: 8.6,
  /** TR3: an idea is held this many frames. */
  holdTicks: 8,
  /** TR3: how sharply the best idea wins: poor readers / good readers. */
  temperaturePoor: 0.55,
  temperatureGood: 0.16,
  /** TR3: the idea of the last frames is kept a little longer. */
  currentIdeaBonus: 0.15,
  /** TR3: it is dropped early when it fits this much worse than when it was picked. */
  dropWhenWorseBy: 0.25,
  /** TR4: points a pass that serves the idea gains with a carrier who reads it. */
  switchPassBonus: 7,
  keepPassBonus: 4,
});

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const clamp01 = (value: number) => clamp(value, 0, 1);

/** TR2: seconds a player needs to a point: he reacts, then runs from where he is heading. */
function secondsTo(player: TeamReadPlayer, point: TeamReadPoint) {
  const balance = TEAM_READ_BALANCE;
  const pace =
    balance.slowMetersPerSecond +
    (balance.fastMetersPerSecond - balance.slowMetersPerSecond) *
      clamp01((player.speed - 50) / 50);
  const from = {
    x: player.position.x + (player.velocity?.x ?? 0) * balance.reactionSeconds,
    y: player.position.y + (player.velocity?.y ?? 0) * balance.reactionSeconds,
  };
  const meters = Math.hypot(
    ((from.x - point.x) / PITCH.coordinateMax) * PITCH.widthMeters,
    ((from.y - point.y) / PITCH.coordinateMax) * PITCH.lengthMeters,
  );
  return balance.reactionSeconds + meters / pace;
}

/** TR1–TR2: what the whole team sees in this frame. */
export function readTeamPicture(input: {
  side: "home" | "away";
  ball: TeamReadPoint;
  own: TeamReadPlayer[];
  opponents: TeamReadPlayer[];
  phase: "launch" | "progress" | "finish" | string;
  isTransition: boolean;
  pressure: number;
}): TeamPicture {
  const balance = TEAM_READ_BALANCE;
  const forward = input.side === "home" ? -1 : 1;
  const goalY = PITCH.attackingGoalLineY[input.side];
  const depthOf = (point: TeamReadPoint) => (forward < 0 ? 96 - point.y : point.y - 4);
  const goalDepthOf = (point: TeamReadPoint) => Math.abs(goalY - point.y);
  const isOutfield = (player: TeamReadPlayer) => toMatchRole(player.role) !== "GK";
  const own = input.own.filter(isOutfield);
  const opponents = input.opponents.filter(isOutfield);
  const ballDepth = depthOf(input.ball);

  const controlAt = (point: TeamReadPoint) => {
    const mine = Math.min(9, ...own.map((player) => secondsTo(player, point)));
    const theirs = Math.min(9, ...opponents.map((player) => secondsTo(player, point)));
    return Math.tanh((theirs - mine) / balance.controlSeconds);
  };

  const depths = opponents.map((player) => goalDepthOf(player.position)).sort((a, b) => a - b);
  const mean = (values: number[]) =>
    values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
  const byRole = (...roles: string[]) =>
    opponents.filter((player) => roles.includes(toMatchRole(player.role)));
  const backs = byRole("CB", "FB");
  const middle = byRole("DM", "CM", "W", "AM");
  const lineDepth = backs.length
    ? mean(backs.map((player) => goalDepthOf(player.position)))
    : (depths[1] ?? 0);
  const widthOf = (players: TeamReadPlayer[]) =>
    players.length < 2
      ? 0
      : ((Math.max(...players.map((player) => player.position.x)) -
          Math.min(...players.map((player) => player.position.x))) /
          PITCH.coordinateMax) *
        PITCH.widthMeters;

  // TR2: the map. Only space ahead of the ball and not clearly offside counts.
  const onsideDepth = Math.min(depths[0] ?? 0, goalDepthOf(input.ball)) - 6;
  const flankTotals = { left: [] as number[], right: [] as number[] };
  let bestSpace: TeamPicture["bestSpace"] = null;
  for (let column = 0; column < balance.columns; column += 1) {
    for (let row = 0; row < balance.rows; row += 1) {
      const point = {
        x: ((column + 0.5) / balance.columns) * 100,
        y: 4 + ((row + 0.5) / balance.rows) * 92,
      };
      const ahead = depthOf(point) - ballDepth;
      if (ahead < -4 || ahead > 38 || goalDepthOf(point) < onsideDepth) continue;
      const control = controlAt(point);
      if (point.x <= 32) flankTotals.left.push(control);
      if (point.x >= 68) flankTotals.right.push(control);
      const value =
        control +
        clamp01(ahead / 30) * 0.5 +
        clamp01(1 - goalDepthOf(point) / 45) * 0.4 * (1 - Math.abs(point.x - 50) / 60);
      if (!bestSpace || value > bestSpace.value) bestSpace = { point, value };
    }
  }
  const flank = (sign: -1 | 1): FlankPicture => {
    const inFlank = (player: TeamReadPlayer) =>
      (player.position.x - 50) * sign >= 14 &&
      Math.abs(depthOf(player.position) - ballDepth) <= 24;
    return {
      own: own.filter(inFlank).length,
      opponents: opponents.filter(inFlank).length,
      control: mean(sign < 0 ? flankTotals.left : flankTotals.right),
    };
  };

  return {
    phase: input.phase === "launch" ? "build_up" : input.phase === "finish" ? "attack" : "progress",
    isTransition: input.isTransition,
    pressure: clamp01(input.pressure),
    ballDepth,
    ballFlank: input.ball.x <= 36 ? -1 : input.ball.x >= 64 ? 1 : 0,
    goalDepth: goalDepthOf(input.ball),
    block: {
      lineDepth,
      depthMeters: Math.max(
        0,
        (mean(middle.map((player) => goalDepthOf(player.position))) - lineDepth) * 1.05,
      ),
      widthMeters: widthOf([...backs, ...middle]),
      behindBall: opponents.length
        ? opponents.filter((player) => depthOf(player.position) >= ballDepth - 2).length /
          opponents.length
        : 1,
    },
    flanks: { left: flank(-1), right: flank(1) },
    restSafety:
      own.filter((player) => depthOf(player.position) < ballDepth - 6).length -
      opponents.filter((player) => depthOf(player.position) < ballDepth - 2).length,
    bestSpace,
    controlAt,
  };
}

/**
 * TR3: how much each idea fits the picture (about 0–1.3). `flank` is the side
 * the idea is about.
 */
export function rateTeamIdeas(
  picture: TeamPicture,
  coachStyle?: string | null,
  /** logic.md 25.50 TA2: −1…1: the flank that has worked so far. */
  flankLean = 0,
): Record<TeamIdeaKind, { value: number; flank: -1 | 0 | 1 }> {
  const { block, flanks } = picture;
  const near = picture.ballFlank < 0 ? flanks.left : flanks.right;
  const far = picture.ballFlank < 0 ? flanks.right : flanks.left;
  // Without a ball side the better flank is the one with more numbers and room.
  const worth = (side: FlankPicture) => (side.own - side.opponents) * 0.2 + side.control;
  const openFlank: -1 | 1 = worth(flanks.left) >= worth(flanks.right) + flankLean ? -1 : 1;
  const attackFlank = picture.ballFlank || openFlank;
  const attacked = attackFlank < 0 ? flanks.left : flanks.right;
  const safe = clamp01((picture.restSafety + 1) / 3);
  const set = clamp01((block.behindBall - 0.55) / 0.35);
  const compact = clamp01((17 - block.depthMeters) / 9) * 0.5 + clamp01((46 - block.widthMeters) / 16) * 0.5;
  const tilt = (style: string, amount: number) => (coachStyle === style ? amount : 0);
  const further = picture.phase !== "build_up";
  return {
    counter: {
      value:
        // Winning the ball is not enough: it is a counter while they are not back.
        (picture.isTransition ? 0.15 + (1 - set) * 0.45 : 0) +
        (1 - set) * 0.5 +
        clamp01((block.lineDepth - 18) / 22) * 0.2 +
        tilt("long_ball_counter", 0.2) +
        tilt("quick_counter", 0.2),
      flank: 0,
    },
    overload_flank: {
      value: further
        ? 0.3 +
          (picture.ballFlank ? 0.2 : 0) +
          clamp((attacked.own - attacked.opponents) * 0.12, -0.2, 0.24) +
          attacked.control * 0.2 +
          safe * 0.25 +
          tilt("overload", 0.25) +
          tilt("out_wide", 0.2)
        : 0,
      flank: attackFlank,
    },
    switch: {
      value:
        further && picture.ballFlank
          ? 0.12 +
            clamp((near.opponents - near.own) * 0.13, -0.1, 0.4) +
            clamp((far.control - near.control) * 0.35, -0.1, 0.4) +
            tilt("overload", 0.12) +
            tilt("possession_game", 0.08)
          : 0,
      flank: picture.ballFlank ? (-picture.ballFlank as -1 | 1) : 0,
    },
    draw_out: {
      value: further ? 0.2 + set * 0.35 + compact * 0.3 + tilt("possession_game", 0.15) : 0.1,
      flank: 0,
    },
    attack_box: {
      value:
        picture.ballFlank && picture.goalDepth <= 34
          ? 0.55 + clamp01((34 - picture.goalDepth) / 24) * 0.45 + tilt("out_wide", 0.12)
          : 0,
      flank: picture.ballFlank,
    },
    keep: {
      value: 0.2 + picture.pressure * 0.35 + (1 - safe) * 0.3 + (further ? 0 : 0.3),
      flank: 0,
    },
  };
}

/** TR3: the idea that is on goes on; otherwise the team picks one from the picture. */
export function chooseTeamIdea(input: {
  picture: TeamPicture;
  previous: TeamIdea | null | undefined;
  tick: number;
  /** 0–1: how well the team reads the game (vision and awareness of those near the ball). */
  teamRead: number;
  coachStyle?: string | null;
  /** logic.md 25.50 TA2. */
  lean?: AttackLean | null;
  random: () => number;
}): TeamIdea {
  const balance = TEAM_READ_BALANCE;
  const ratings = leanTeamIdeas(
    rateTeamIdeas(input.picture, input.coachStyle, input.lean?.flank),
    input.lean,
  );
  const previous = input.previous;
  if (
    previous &&
    previous.expiresAtTick > input.tick &&
    // The picture has turned against it: they look up again.
    ratings[previous.kind].value >= (previous.value ?? 0) - balance.dropWhenWorseBy
  ) {
    return previous;
  }
  const temperature =
    balance.temperaturePoor +
    (balance.temperatureGood - balance.temperaturePoor) * clamp01(input.teamRead);
  const rated = TEAM_IDEAS.map((kind) => ({
    kind,
    flank: ratings[kind].flank,
    value: ratings[kind].value + (previous?.kind === kind ? balance.currentIdeaBonus : 0),
  })).filter((item) => item.value > 0.05);
  const best = Math.max(...rated.map((item) => item.value));
  const weights = rated.map((item) => Math.exp((item.value - best) / temperature));
  let roll = input.random() * weights.reduce((sum, weight) => sum + weight, 0);
  const picked =
    rated.find((_item, index) => {
      roll -= weights[index];
      return roll <= 0;
    }) ?? rated[rated.length - 1];
  return {
    kind: picked.kind,
    flank: picked.flank,
    startedAtTick: input.tick,
    expiresAtTick: input.tick + balance.holdTicks,
    value: Number(ratings[picked.kind].value.toFixed(3)),
  };
}

/** TR4: how much an idea calls for each movement play (25.44). */
export const IDEA_PLAY_WEIGHT: Record<TeamIdeaKind, Record<string, number>> = {
  counter: {
    drop_and_run: 0.8, wide_drag: 0.5, inside_drag: 0.4, cross_runs: 1.5,
    near_post: 0.8, lane_opener: 0.6, overload_switch: 0.2,
  },
  overload_flank: {
    drop_and_run: 0.8, wide_drag: 1.6, inside_drag: 2, cross_runs: 0.8,
    near_post: 0.9, lane_opener: 0.7, overload_switch: 0.6,
  },
  switch: {
    drop_and_run: 0.6, wide_drag: 0.4, inside_drag: 0.4, cross_runs: 0.5,
    near_post: 0.5, lane_opener: 0.7, overload_switch: 2.4,
  },
  draw_out: {
    drop_and_run: 1.7, wide_drag: 1.4, inside_drag: 1.2, cross_runs: 1.4,
    near_post: 0.8, lane_opener: 1.8, overload_switch: 0.8,
  },
  attack_box: {
    drop_and_run: 0.5, wide_drag: 0.6, inside_drag: 0.8, cross_runs: 0.9,
    near_post: 2, lane_opener: 0.3, overload_switch: 0.3,
  },
  keep: {
    drop_and_run: 0.5, wide_drag: 0.3, inside_drag: 0.3, cross_runs: 0.3,
    near_post: 0.4, lane_opener: 0.8, overload_switch: 0.6,
  },
};

/** TR4: how much it calls for the full back to go, and for swapping places (25.46, 25.47). */
export const IDEA_FULL_BACK_WEIGHT: Record<TeamIdeaKind, number> = {
  counter: 0.8,
  overload_flank: 1.6,
  switch: 0.5,
  draw_out: 1,
  attack_box: 1.2,
  keep: 0.35,
};
export const IDEA_ROTATION_WEIGHT: Record<TeamIdeaKind, number> = {
  counter: 0.5,
  overload_flank: 1.2,
  switch: 0.8,
  draw_out: 1.7,
  attack_box: 0.8,
  keep: 0.7,
};

/** TR4: with nobody spare behind the ball fewer players leave their place (0.3–1.15). */
export function getRestSafetyShare(picture: Pick<TeamPicture, "restSafety">) {
  return clamp(0.55 + picture.restSafety * 0.2, 0.3, 1.15);
}
