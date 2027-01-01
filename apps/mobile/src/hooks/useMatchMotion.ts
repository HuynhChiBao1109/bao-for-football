import { useEffect, useRef, useState } from 'react';
import { EPlayerSkill } from '../enums/skill';
import { regularEndSecond } from '../match/addedTime';
import {
  getMetFlightHeight,
  JUMP_PEAK_AFTER_MS,
  withAerialJump,
  type AerialJump,
} from '../match/aerialJump';
import {
  createMotionClock,
  FRAME_DURATION_MAX_MS,
  FRAME_DURATION_MIN_MS,
  getWhistleShare,
  readMotionClock,
  setMotionRate,
} from '../match/frameTiming';
import { getCueLeadMs, getPlayCue, withPlayCue } from '../match/playCues';
import type { MatchPitchPlayer, MatchShotHeight, MatchSnapshot } from '../types';

/**
 * Presentation only. A skill plays in two beats: `charge`, where the pitch
 * holds still while the player powers up, then `release`, where the frame
 * plays normally and the effect follows the ball.
 */
export type SkillCast = {
  skill: number;
  actorId: string | null;
  phase: 'charge' | 'release';
  /** Length of the charge beat. */
  chargeMs: number;
  /** 0..1 through the current phase. */
  progress: number;
  /** Where the ball is going (Eagle Eye marks the landing spot). */
  target: { x: number; y: number };
};

export type BallTrail = {
  points: Array<{ x: number; y: number }>;
  /** Changes a few times a second so lightning can re-draw its jags. */
  seed: number;
};

/** A place the ball was drawn at: pitch units, metres up, and 1 (just now) to 0 (gone). */
export type BallWakePoint = { x: number; y: number; height: number; fresh: number };

export type RenderedMatchSnapshot = MatchSnapshot & {
  homePlayers: MatchPitchPlayer[];
  awayPlayers: MatchPitchPlayer[];
  ball: MatchSnapshot['ball'] & {
    /** Presentation only: height of the ball above the grass, in metres. */
    height?: number;
    /** Presentation only: recent ball positions while a skill drives the ball. */
    trail?: BallTrail | null;
    /** Presentation only (logic.md 25.51 CB10): where a cleared or cut-out ball has just been. */
    wake?: BallWakePoint[] | null;
    /** Presentation only (CB10): where a clearance still in the air will come down. */
    landing?: { x: number; y: number } | null;
  };
  skillCast?: SkillCast | null;
  /** Presentation only (logic.md 21.4): how much of this frame has been played, 0 to 1. */
  frameProgress?: number;
  /**
   * Presentation only (logic.md 25.39 OF3, 25.55): an offside frame in which
   * the offside player has not touched the ball yet, or a foul frame in which
   * the offender has not reached his man. Play looks live: no banner.
   */
  whistlePending?: boolean;
  /** Presentation only (logic.md 25.55): the foul this frame shows, whistled or played on. */
  foulContact?: FoulContact | null;
};

export { getWhistleShare };

export type FoulContact = {
  offenderId: string;
  fouledId: string;
  sliding: boolean;
  /** The fouled man keeps his feet: he goes on with the ball, or has just played it. */
  staysUp: boolean;
  /** When the two meet, ms into the frame as it is played here. */
  atMs: number;
  /** The way the offender goes in: a unit vector in metre space, engine coordinates. */
  x: number;
  y: number;
  /** They have not met yet. */
  pending: boolean;
};

const PASS_EVENT = 35;
const GOAL_EVENT = 7;
const SHOOT_EVENT = 36;
const GOALKEEPER_SAVE_EVENT = 38;
const FREE_KICK_EVENT = 8;
const FIRST_HALF_END_EVENT = 3;
const SECOND_HALF_START_EVENT = 4;
const HALF_TIME_TUNNEL_EVENT = 45;
const TACKLE_EVENT = 42;
const SLIDE_TACKLE_EVENT = 43;
const FOUL_EVENT = 49;
const BLOCK_EVENT = 37;
const INTERCEPTION_EVENT = 40;
const CORNER_KICK_EVENT = 51;
const GOAL_KICK_EVENT = 52;
const THROW_IN_EVENT = 50;
const PENALTY_EVENT = 53;
const OFFSIDE_EVENT = 47;
/** The least time a frame waits for the next one before it gives way (ms of the phone's clock). */
const FRAME_JITTER_BUFFER_MIN_MS = 48;
/** Pitch size in metres: snapshot x runs across (68 m), y runs goal to goal (105 m). */
const PITCH_WIDTH_M = 68;
const PITCH_LENGTH_M = 105;
/** Pass styles the engine plays in the air (match-flow.util.ts, "lofted"). */
const LOFTED_PASS_STYLES = new Set(['long', 'lob', 'cross', 'switch']);
/** Where the ball sits relative to the carrier while dribbling, in metres. */
const CARRIER_BALL_DISTANCE_M = 0.95;
/** Time constant for turning the ball around the carrier's feet. */
const CARRIER_BALL_TURN_MS = 170;
/** Further than this from the carrier, the ball is not at his feet (restarts, keeper). */
const CARRIER_BALL_MAX_GAP_M = 3;
const PASS_RELEASE_SHARE = 0.1;
const TACKLE_CONTACT_SHARE = 0.3;
const FRAME_JITTER_BUFFER_MAX_MS = 120;
/** More missing frames than this (reconnect, dropped queue) cut to the new frame. */
const MAX_INTERPOLATED_FRAME_GAP = 3;
/** Pitch units a player cannot cover in one frame, unless the frame is long enough. */
const PLAYER_JUMP_DISTANCE = 25;
const PLAYER_JUMP_SPEED = 40;
/** How long the pitch holds still while a skill charges, per skill. */
const SKILL_CHARGE_MS: Record<number, number> = {
  [EPlayerSkill.SHOOT_THUNDER]: 950,
  [EPlayerSkill.KAISER_SHOT]: 950,
  [EPlayerSkill.EAGLE_EYE]: 850,
  [EPlayerSkill.DRIBBLE_MAGIC]: 600,
  [EPlayerSkill.LIGHTNING_DRIBBLE]: 600,
  [EPlayerSkill.TANK_TACKLE]: 600,
  // logic.md 8.5 IG6 / AC5 / TV4.
  [EPlayerSkill.IRON_GRIP]: 700,
  [EPlayerSkill.ARC_CROSS]: 650,
  [EPlayerSkill.CRESCENT_SHOT]: 900,
};
/** Skills whose ball leaves a visible stream behind it. */
const TRAIL_SKILLS = new Set<number>([
  EPlayerSkill.SHOOT_THUNDER,
  EPlayerSkill.KAISER_SHOT,
  EPlayerSkill.LIGHTNING_DRIBBLE,
  EPlayerSkill.ARC_CROSS,
  EPlayerSkill.CRESCENT_SHOT,
]);
/** IG6: the keeper, not the shooter, casts Iron Grip. */
const SECONDARY_CASTER_SKILLS = new Set<number>([EPlayerSkill.IRON_GRIP]);
const TRAIL_MAX_POINTS = 16;
const TRAIL_MIN_STEP = 0.35;
const TRAIL_RESEED_MS = 70;
/**
 * The charge pause puts the view behind the server. Later frames are played
 * up to this share faster until the pause is paid back.
 */
const CHARGE_CATCH_UP_SHARE = 0.18;

function lerp(from: number, to: number, alpha: number) {
  return from + (to - from) * alpha;
}

function easeInOut(alpha: number) {
  const value = clamp(alpha, 0, 1);
  return value * value * (3 - 2 * value);
}

function linear(alpha: number) {
  return clamp(alpha, 0, 1);
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function distance(left: { x: number; y: number }, right: { x: number; y: number }) {
  return Math.hypot(left.x - right.x, left.y - right.y);
}

function metresBetween(left: { x: number; y: number }, right: { x: number; y: number }) {
  return Math.hypot(
    ((left.x - right.x) * PITCH_WIDTH_M) / 100,
    ((left.y - right.y) * PITCH_LENGTH_M) / 100,
  );
}

/**
 * Peak height (metres) of the ball's flight in this frame, 0 when it stays on
 * the grass. Presentation only: the engine has no ball height, so the arc is
 * derived from the kind of kick the snapshot reports.
 */
function getBallFlightPeak(snapshot: MatchSnapshot, from: { x: number; y: number }) {
  if (snapshot.ball.ownerPlayerId) return 0;
  const event = snapshot.highlight?.event;
  const flightMetres = metresBetween(from, snapshot.ball);
  if (flightMetres < 4) return 0;

  const passStyle = String(snapshot.highlight?.passStyle ?? '');
  const outcome = String(snapshot.highlight?.outcome ?? '');
  const isClearance = event === PASS_EVENT && /^C\d/.test(outcome);

  if ((event === PASS_EVENT && LOFTED_PASS_STYLES.has(passStyle)) || isClearance) {
    return clamp(flightMetres * 0.2, 3, 13);
  }
  if (event === CORNER_KICK_EVENT || event === GOAL_KICK_EVENT) {
    return clamp(flightMetres * 0.22, 4, 15);
  }
  if (event === FREE_KICK_EVENT && flightMetres > 18) {
    return clamp(flightMetres * 0.16, 2.5, 8);
  }
  if (event === THROW_IN_EVENT) {
    return clamp(flightMetres * 0.12, 1, 3);
  }
  if (event === SHOOT_EVENT || event === GOAL_EVENT || event === GOALKEEPER_SAVE_EVENT) {
    return clamp(flightMetres * 0.05, 0.4, 2.2);
  }
  return 0;
}

/** Parabolic arc: 0 at kick and landing, 1 at the top. */
function arc(progress: number) {
  const value = clamp(progress, 0, 1);
  return 4 * value * (1 - value);
}

/** logic.md 25.40 GK6: height of each kind of shot when it reaches the goal (m). */
const SHOT_HEIGHT_AT_GOAL_M = { low: 0, mid: 1, high: 2.2, over: 3.2, chip: 1.8 };

/** The two goal lines (snapshot y). */
const GOAL_LINE_NEAR_Y = 4.2;
const GOAL_LINE_FAR_Y = 95.8;

/** A shot the keeper catches comes down into his arms from this share of its flight on. */
const CATCH_GATHER_FROM_SHARE = 0.8;

/**
 * logic.md 25.40 GK6: how high a shot of this kind is `share` of its way to
 * the goal (0 at the kick, 1 at the goal); `flightMetres` is that whole way.
 */
function getShotHeightAt(height: MatchShotHeight, share: number, flightMetres: number) {
  if (height === 'low') return 0.35 * arc(share);
  if (height === 'chip') {
    return SHOT_HEIGHT_AT_GOAL_M.chip * share + clamp(flightMetres * 0.2, 4, 6) * arc(share);
  }
  // Climbs early and levels off as it reaches the goal.
  const rise = 1 - (1 - share) * (1 - share);
  return SHOT_HEIGHT_AT_GOAL_M[height] * rise + 0.4 * arc(share);
}

/**
 * logic.md 25.40 GK2 / GK6: a shot the keeper saves or a defender blocks keeps
 * its height too. It climbs as far as it would have by the place where it is
 * stopped, then comes down off him; a catch is pulled down into the keeper's
 * arms over the last part of its flight.
 */
function getStoppedShotHeight(
  snapshot: MatchSnapshot,
  from: { x: number; y: number },
  share: number,
  height: MatchShotHeight,
  contact: ContactTiming,
) {
  const end = { x: snapshot.ball.x, y: snapshot.ball.y };
  const point = contact.point ?? end;
  // How much of its way to the goal line the shot had covered when it was stopped.
  const wayToGoal = Math.abs((point.y >= from.y ? GOAL_LINE_FAR_Y : GOAL_LINE_NEAR_Y) - from.y);
  const reach = wayToGoal > 0.5 ? clamp(Math.abs(point.y - from.y) / wayToGoal, 0.15, 1) : 1;
  const flightMetres = metresBetween(from, point) / reach;
  const contactShare = Math.max(0.05, contact.alpha);
  if (share <= contactShare) {
    const climbing = getShotHeightAt(height, (share / contactShare) * reach, flightMetres);
    const inHands =
      Boolean(snapshot.ball.ownerPlayerId) && snapshot.highlight?.event === GOALKEEPER_SAVE_EVENT;
    if (inHands) {
      // Held: the next frame draws the ball at his feet, so it is down there
      // when it reaches him; until the last stretch it flies at its own height.
      const gather = Math.max(0, (share - CATCH_GATHER_FROM_SHARE) / (1 - CATCH_GATHER_FROM_SHARE));
      return climbing * (1 - gather * gather);
    }
    // Kept at a defender's feet, or a path with no turn in it: down on the grass at its end.
    return contact.point ? climbing : climbing * (1 - share * share * share);
  }
  const after = (share - contactShare) / Math.max(0.01, 1 - contactShare);
  const reboundPeak = clamp(metresBetween(point, end) * 0.1, 0.2, 1.2);
  return getShotHeightAt(height, reach, flightMetres) * (1 - after) + reboundPeak * arc(after);
}

/**
 * logic.md 25.40 GK6: a shot is drawn at the height the engine gives it
 * (`shotHeight`). One that goes in or misses is still that high when it
 * reaches the goal: a ball into the top corner flies over the keeper's hands,
 * a chip drops in behind him. One that is saved or blocked (`touch`: where it
 * is stopped) is that high for as far as it gets. Null: no such shot (or one
 * off the woodwork), drawn as before.
 */
function getShotHeight(
  snapshot: MatchSnapshot,
  from: { x: number; y: number },
  progress: number,
  touch: ContactTiming | null,
) {
  const event = snapshot.highlight?.event;
  const height = snapshot.highlight?.shotHeight;
  if (!height) return null;
  const share = clamp(progress, 0, 1);
  if (event === GOAL_EVENT || event === SHOOT_EVENT) {
    const outcome = String(snapshot.highlight?.outcome ?? '');
    if (snapshot.ball.ownerPlayerId || outcome === 'S18' || outcome === 'S19') return null;
    return getShotHeightAt(height, share, metresBetween(from, snapshot.ball));
  }
  if ((event !== GOALKEEPER_SAVE_EVENT && event !== BLOCK_EVENT) || !touch) return null;
  return getStoppedShotHeight(snapshot, from, share, height, touch);
}

/** The ball comes off a defender, the keeper or the woodwork during this frame. */
function isReboundSnapshot(snapshot: MatchSnapshot) {
  if (!snapshot.ball.trajectory?.length) return false;
  const event = snapshot.highlight?.event;
  if (event === BLOCK_EVENT) return true;
  if (snapshot.ball.ownerPlayerId) return false;
  return (
    event === GOALKEEPER_SAVE_EVENT ||
    event === INTERCEPTION_EVENT ||
    (Boolean(snapshot.highlight?.outcome) &&
      (event === FREE_KICK_EVENT || event === CORNER_KICK_EVENT || event === PENALTY_EVENT))
  );
}

/** TACKLE with an outcome is a race for a loose ball (logic.md 25.2), not a challenge. */
function isScrambleSnapshot(snapshot: MatchSnapshot) {
  return snapshot.highlight?.event === TACKLE_EVENT && Boolean(snapshot.highlight.outcome);
}

function shouldUseBallTrajectory(snapshot: MatchSnapshot) {
  const event = snapshot.highlight?.event;
  return (
    Boolean(snapshot.ball.skillTrajectory) ||
    isReboundSnapshot(snapshot) ||
    event === GOAL_EVENT ||
    event === PASS_EVENT ||
    event === SHOOT_EVENT ||
    event === GOALKEEPER_SAVE_EVENT ||
    event === SLIDE_TACKLE_EVENT ||
    event === 41
  );
}

function isShotSkill(snapshot: MatchSnapshot) {
  const skill = snapshot.ball.skillTrajectory ?? snapshot.highlight?.skill ?? null;
  return (
    skill === EPlayerSkill.SHOOT_THUNDER ||
    skill === EPlayerSkill.KAISER_SHOT ||
    skill === EPlayerSkill.CRESCENT_SHOT
  );
}

function isBallFlightSnapshot(snapshot: MatchSnapshot) {
  const event = snapshot.highlight?.event;
  return (
    Boolean(snapshot.ball.trajectory?.length) &&
    (event === PASS_EVENT ||
      event === GOAL_EVENT ||
      event === SHOOT_EVENT ||
      event === GOALKEEPER_SAVE_EVENT ||
      event === SLIDE_TACKLE_EVENT ||
      isReboundSnapshot(snapshot) ||
      isShotSkill(snapshot) ||
      snapshot.highlight?.skill === EPlayerSkill.EAGLE_EYE)
  );
}

function isLightningDribbleSnapshot(snapshot: MatchSnapshot) {
  const skill = snapshot.ball.skillTrajectory ?? snapshot.highlight?.skill ?? null;
  return Boolean(snapshot.ball.trajectory?.length) && skill === EPlayerSkill.LIGHTNING_DRIBBLE;
}

function getBallAnimationDuration(snapshot: MatchSnapshot, frameDuration: number) {
  const event = snapshot.highlight?.event;
  // OF3, 25.55: the ball runs on the frame's own clock until the whistle.
  if (getWhistleShare(snapshot) > 0) return frameDuration;
  if (snapshot.ball.ownerPlayerId && !isBallFlightSnapshot(snapshot)) return frameDuration;

  const from = {
    x: Number(snapshot.ball.fromX ?? snapshot.ball.x),
    y: Number(snapshot.ball.fromY ?? snapshot.ball.y),
  };
  const travelDistance = distance(from, snapshot.ball);

  if (event === PASS_EVENT || snapshot.highlight?.skill === EPlayerSkill.EAGLE_EYE) {
    return clamp(180 + travelDistance * 4, 220, frameDuration * 0.96);
  }
  if (isShotSkill(snapshot)) {
    return clamp(280 + travelDistance * 4.5, 360, frameDuration * 0.94);
  }
  if (snapshot.ball.skillTrajectory || snapshot.highlight?.skill) return frameDuration;
  if (event === GOAL_EVENT || event === SHOOT_EVENT || event === GOALKEEPER_SAVE_EVENT) {
    return clamp(240 + travelDistance * 4.2, 320, frameDuration * 0.9);
  }
  return frameDuration;
}

function parseClockLabel(clockLabel: string | undefined) {
  const match = /^(\d{1,3}):(\d{2})$/.exec(clockLabel ?? '');
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function getDisplaySecond(snapshot: MatchSnapshot | null) {
  if (!snapshot) return 0;
  const value = Number(snapshot.displaySecond);
  // logic.md 25.43: it runs on past 45:00 and 90:00 in added time.
  if (Number.isFinite(value)) return Math.max(0, value);
  return Math.max(0, parseClockLabel(snapshot.clockLabel) ?? Number(snapshot.minute ?? 0) * 60);
}

function hasStandardMatchClock(snapshot: MatchSnapshot | null) {
  if (!snapshot) return false;
  return (
    Number.isFinite(Number(snapshot.displaySecond)) || parseClockLabel(snapshot.clockLabel) !== null
  );
}

/** The clock stands at 45:00 / 90:00 in added time; the scoreboard counts that beside it. */
function formatClockLabel(displaySecond: number, phase: string | undefined) {
  const value = clamp(Math.floor(displaySecond), 0, regularEndSecond(phase));
  const minute = Math.floor(value / 60);
  const second = value % 60;
  return `${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}`;
}

function frameIdOf(snapshot: MatchSnapshot | null) {
  return Number(snapshot?.frameId ?? snapshot?.tick ?? -1);
}

function isTimelineDiscontinuity(previous: MatchSnapshot | null, next: MatchSnapshot) {
  if (!previous) return false;
  const frameGap = frameIdOf(next) - frameIdOf(previous);
  return frameGap <= 0 || frameGap > MAX_INTERPOLATED_FRAME_GAP;
}

/** After a goal both teams restart from their kickoff shape with the ball on the spot. */
function isKickoffReset(previous: MatchSnapshot | null, next: MatchSnapshot) {
  return previous?.matchStep === 'goal_celebration' && next.matchStep === 'play';
}

function atKickoffSpot(snapshot: MatchSnapshot): MatchSnapshot {
  return {
    ...snapshot,
    ball: {
      ...snapshot.ball,
      x: snapshot.ball.fromX ?? snapshot.ball.x,
      y: snapshot.ball.fromY ?? snapshot.ball.y,
    },
  };
}

/**
 * logic.md 25.23: a ball that runs on into the next frame slows a little at
 * the end of its flight but never stands still before the frame is over.
 */
function runOnFlightAlpha(alpha: number) {
  return 1 - Math.pow(1 - clamp(alpha, 0, 1), RUN_ON_EASE_POWER);
}

const RUN_ON_EASE_POWER = 1.35;
/** A lofted run-on ball is down on the grass over the last part of its path. */
const RUN_ON_LANDING_SHARE = 0.95;

/** logic.md 25.51 CB5: from this share of its flight on, a ball going out of play slows down. */
const OUT_SLOWS_FROM_SHARE = 0.7;

/** The ball ends this frame over a line. */
function endsOutOfPlay(snapshot: MatchSnapshot) {
  const { x, y } = snapshot.ball;
  return x <= 4.2 || x >= 95.8 || y <= 4.2 || y >= 95.8;
}

/** CB5: an even pace, then down to nothing where the ball comes to lie. */
function runOutAlpha(alpha: number) {
  const value = clamp(alpha, 0, 1);
  const slowing = 1 - OUT_SLOWS_FROM_SHARE;
  const pace = 1 / (OUT_SLOWS_FROM_SHARE + slowing / 2);
  if (value <= OUT_SLOWS_FROM_SHARE) return pace * value;
  const since = value - OUT_SLOWS_FROM_SHARE;
  return pace * (OUT_SLOWS_FROM_SHARE + since - (since * since) / (2 * slowing));
}

/** C1–C13: the man on the ball kicks it clear. */
function isKickedClearanceSnapshot(snapshot: MatchSnapshot) {
  return (
    snapshot.highlight?.event === PASS_EVENT &&
    !snapshot.ball.ownerPlayerId &&
    /^C\d/.test(String(snapshot.highlight?.outcome ?? ''))
  );
}

function getBallProgressAlpha(snapshot: MatchSnapshot, alpha: number) {
  const event = snapshot.highlight?.event;
  // CB3, CB5: a clearance keeps its pace to where it lands and rolls on from there.
  if (snapshot.highlight?.contact) return linear(alpha);
  if (isKickedClearanceSnapshot(snapshot)) {
    return endsOutOfPlay(snapshot) ? runOutAlpha(alpha) : linear(alpha);
  }
  if (isRunOnFlightSnapshot(snapshot)) return runOnFlightAlpha(alpha);
  // OF3: the pass runs on to the offside player at the pace it had: no easing.
  // 25.55: and the fouled man takes it with him to where he is caught.
  if (getWhistleShare(snapshot) > 0) return linear(alpha);
  if (isBallFlightSnapshot(snapshot)) return linear(alpha);
  if (snapshot.ball.ownerPlayerId) return linear(alpha);
  if (event === PASS_EVENT || isScrambleSnapshot(snapshot)) return linear(alpha);
  if (isShotSkill(snapshot)) return easeInOut(alpha);
  if (snapshot.ball.skillTrajectory || snapshot.highlight?.skill) return easeInOut(alpha);
  if (event === GOAL_EVENT || event === SHOOT_EVENT || event === GOALKEEPER_SAVE_EVENT) {
    return linear(alpha);
  }
  return easeInOut(alpha);
}

/** The walk to and from the tunnel is compressed on purpose. */
function isTunnelSnapshot(snapshot: MatchSnapshot) {
  const event = snapshot.highlight?.event;
  return (
    event === FIRST_HALF_END_EVENT ||
    event === HALF_TIME_TUNNEL_EVENT ||
    event === SECOND_HALF_START_EVENT
  );
}

function isTackleMotionSnapshot(snapshot: MatchSnapshot) {
  const event = snapshot.highlight?.event;
  const skill = snapshot.ball.skillTrajectory ?? snapshot.highlight?.skill ?? null;
  return (
    (event === TACKLE_EVENT && !isScrambleSnapshot(snapshot)) ||
    event === SLIDE_TACKLE_EVENT ||
    event === FOUL_EVENT ||
    skill === EPlayerSkill.TANK_TACKLE
  );
}

function requiresFullMotionCompletion(snapshot: MatchSnapshot) {
  const event = snapshot.highlight?.event;
  return (
    (event === FREE_KICK_EVENT && Boolean(snapshot.restart)) ||
    event === FIRST_HALF_END_EVENT ||
    event === HALF_TIME_TUNNEL_EVENT ||
    event === SECOND_HALF_START_EVENT ||
    isTackleMotionSnapshot(snapshot)
  );
}

function normalizeBallPath(points: Array<{ x: number; y: number }>) {
  const path: Array<{ x: number; y: number }> = [];

  points.forEach((point) => {
    const last = path[path.length - 1];
    if (!last || distance(last, point) >= 0.05) {
      path.push(point);
    }
  });

  return path;
}

function smoothBallPath(points: Array<{ x: number; y: number }>) {
  let path = normalizeBallPath(points);
  if (path.length <= 2) return path;

  for (let iteration = 0; iteration < 2; iteration += 1) {
    const smoothed = [path[0]];
    for (let index = 0; index < path.length - 1; index += 1) {
      const from = path[index];
      const to = path[index + 1];
      smoothed.push(
        { x: lerp(from.x, to.x, 0.25), y: lerp(from.y, to.y, 0.25) },
        { x: lerp(from.x, to.x, 0.75), y: lerp(from.y, to.y, 0.75) },
      );
    }
    smoothed.push(path[path.length - 1]);
    path = smoothed;
  }

  return path;
}

function interpolatePathByDistance(
  points: Array<{ x: number; y: number }>,
  alpha: number,
  shouldSmooth = true,
) {
  const path = shouldSmooth ? smoothBallPath(points) : normalizeBallPath(points);
  if (path.length <= 1) {
    return path[0] ?? { x: 50, y: 50 };
  }

  const segmentLengths = path.slice(1).map((point, index) => distance(path[index], point));
  const totalLength = segmentLengths.reduce((sum, value) => sum + value, 0);
  if (totalLength <= 0) {
    return path[path.length - 1];
  }

  let traveled = clamp(alpha, 0, 1) * totalLength;
  for (let index = 0; index < segmentLengths.length; index += 1) {
    const segmentLength = segmentLengths[index];
    if (traveled > segmentLength) {
      traveled -= segmentLength;
      continue;
    }

    const from = path[index];
    const to = path[index + 1];
    const localAlpha = segmentLength <= 0 ? 1 : traveled / segmentLength;
    return {
      x: lerp(from.x, to.x, localAlpha),
      y: lerp(from.y, to.y, localAlpha),
    };
  }

  return path[path.length - 1];
}

/**
 * logic.md 25.23 BF4: the server spaces a rebound path's points evenly in
 * time, so walking it by index replays the time of each leg.
 */
function interpolatePathByTime(points: Array<{ x: number; y: number }>, alpha: number) {
  if (points.length <= 1) return points[0] ?? { x: 50, y: 50 };
  const position = clamp(alpha, 0, 1) * (points.length - 1);
  const index = Math.min(points.length - 2, Math.floor(position));
  const local = position - index;
  return {
    x: lerp(points[index].x, points[index + 1].x, local),
    y: lerp(points[index].y, points[index + 1].y, local),
  };
}

/**
 * A ball in flight that somebody takes, or that runs loose, in the next frame
 * (a pass, a clearance, a rebound off a player): it never waits at its end.
 */
function isRunOnFlightSnapshot(snapshot: MatchSnapshot) {
  const event = snapshot.highlight?.event;
  return (
    Boolean(snapshot.ball.trajectory?.length) &&
    !snapshot.ball.ownerPlayerId &&
    (event === PASS_EVENT || isTimedReboundSnapshot(snapshot))
  );
}

/** Engine event of a frame in which somebody takes the ball (EMatchEvent.DRIBBLE). */
const RECEIVE_EVENT = 39;
/** logic.md 25.37 LB4: the taker holds the ball at his feet only once he is this close. */
const COLLECT_ATTACH_GAP_M = 1.3;
/**
 * LB6, 25.40 GK3: the dive reaches full stretch this long after it starts: the
 * 58 % keyframe of the 0.58 s keeperDive* animations (MatchView.css).
 */
const KEEPER_DIVE_LEAD_MS = 336;

/**
 * logic.md 25.37 LB4: somebody takes a ball that was travelling or loose. The
 * engine's path goes to where he meets it, then where his first touch sends it.
 */
function isCollectSnapshot(previous: MatchSnapshot | null, next: MatchSnapshot) {
  const event = next.highlight?.event;
  return (
    previous != null &&
    !previous.ball.ownerPlayerId &&
    Boolean(next.ball.ownerPlayerId) &&
    (event === RECEIVE_EVENT || event === INTERCEPTION_EVENT) &&
    (next.ball.trajectory?.length ?? 0) >= 2
  );
}

/**
 * logic.md 25.37 LB6: in a frame where the ball meets a player and comes off
 * him (a save, a block, a header or touch away), who meets it and at what
 * share of the ball's progress. Null when the frame has no such contact.
 */
type ContactTiming = {
  toucherId: string;
  /** Share of the ball's progress at which it meets him. */
  alpha: number;
  /** Where it meets him; null: at the end of its path (a catch). */
  point: { x: number; y: number } | null;
  /** How far his body is from the ball there (m): hands for a keeper. */
  bodyMeters: number;
};

/**
 * logic.md 25.51 CB6: the engine says where and when the ball meets the player.
 * `frameShare` is that moment on the frame's own clock (the players'), and
 * `ballShare` on the ball's, which starts later when a run-up opens the frame.
 */
type EngineContact = {
  toucherId: string;
  point: { x: number; y: number };
  frameShare: number;
  ballShare: number;
};

function getContactFrameShare(snapshot: MatchSnapshot) {
  const contact = snapshot.highlight?.contact;
  const frameMs = Number(snapshot.durationMs ?? 0);
  return contact && frameMs > 0 ? clamp(contact.atMs / frameMs, 0, 0.98) : 0;
}

function getEngineContact(
  next: MatchSnapshot,
  clock: BallClock | undefined,
  presentationDurationMs: number,
): EngineContact | null {
  const contact = next.highlight?.contact;
  if (!contact || next.highlight?.actorPlayerId == null) return null;
  const frameShare = getContactFrameShare(next);
  const ballShare = clock
    ? clamp(
        (frameShare * presentationDurationMs - (clock.leadMs ?? 0)) / Math.max(1, clock.durationMs),
        0,
        0.98,
      )
    : frameShare;
  return {
    toucherId: String(next.highlight.actorPlayerId),
    point: { x: contact.x, y: contact.y },
    frameShare,
    ballShare,
  };
}

/** CB6: straight to the player, then straight on to where the frame ends it. */
function getEngineContactBall(
  next: MatchSnapshot,
  from: { x: number; y: number },
  contact: EngineContact,
  alpha: number,
) {
  if (alpha < contact.ballShare) {
    const share = alpha / contact.ballShare;
    return { x: lerp(from.x, contact.point.x, share), y: lerp(from.y, contact.point.y, share) };
  }
  const after = (alpha - contact.ballShare) / (1 - contact.ballShare);
  const share = !next.ball.ownerPlayerId && endsOutOfPlay(next) ? runOutAlpha(after) : after;
  return {
    x: lerp(contact.point.x, next.ball.x, share),
    y: lerp(contact.point.y, next.ball.y, share),
  };
}

/** CB10: how high the ball is when it meets him (m); any other outcome is on the grass. */
const CONTACT_HEIGHT_M: Record<string, number> = {
  A3: 2.2,
  A4: 2.2,
  AD5: 2.2,
  AD7: 2.2,
  A6: 2.6,
  C5: 0.4,
};
/** Outcomes that send the ball away in the air, not just down off a head. */
const AIR_CLEARANCES = new Set(['A3', 'A4', 'A6', 'C5']);

/** CB10: down to him, then off him in its own arc. */
function getEngineContactHeight(
  next: MatchSnapshot,
  from: { x: number; y: number },
  contact: EngineContact,
  alpha: number,
  presentationDurationMs: number,
) {
  const outcome = String(next.highlight?.outcome ?? '');
  const meets = next.ball.ownerPlayerId ? 0 : (CONTACT_HEIGHT_M[outcome] ?? 0);
  if (meets === 0) return 0;
  if (alpha < contact.ballShare) {
    const share = alpha / contact.ballShare;
    const metres = metresBetween(from, contact.point);
    // Near him when the frame opens: it stays at that height for him.
    if (metres < 4) return meets;
    // No time to climb when only the end of its flight is left.
    const seconds = (contact.frameShare * presentationDurationMs) / 1000;
    const peak = Math.min(clamp(metres * 0.15, 2.5, 8), 8 * seconds * seconds);
    return peak * arc(share) + meets * share;
  }
  const after = (alpha - contact.ballShare) / (1 - contact.ballShare);
  const share = Math.min(
    1,
    after / (endsOutOfPlay(next) ? OUT_SLOWS_FROM_SHARE : RUN_ON_LANDING_SHARE),
  );
  const metres = metresBetween(contact.point, next.ball);
  const peak = AIR_CLEARANCES.has(outcome)
    ? clamp(metres * 0.2, 1.5, outcome === 'C5' ? 13 : 6)
    : clamp(metres * 0.08, 0.2, 1.2);
  return meets * (1 - share) + peak * arc(share);
}

/** CB7: nobody is drawn faster than this (m/s), also when he was drawn a little behind. */
const CONTACT_RUN_MAX_MPS = 9;

/** CB6–CB7: he runs to the ball, meets it, and goes on to where the engine leaves him. */
function withEngineContact(
  players: MatchPitchPlayer[],
  previousPlayers: MatchPitchPlayer[],
  nextPlayers: MatchPitchPlayer[],
  contact: EngineContact,
  frameAlpha: number,
  presentationDurationMs: number,
) {
  return players.map((player) => {
    if (String(player.id) !== contact.toucherId) return player;
    const from = findPlayerById(previousPlayers, player.id);
    const to = findPlayerById(nextPlayers, player.id);
    if (!from || !to) return player;
    const gap = metresBetween(from, contact.point);
    const body = CONTACT_BODY_METERS.block;
    const place =
      gap > body
        ? {
            x: lerp(contact.point.x, from.x, body / gap),
            y: lerp(contact.point.y, from.y, body / gap),
          }
        : { x: from.x, y: from.y };
    const reachMetres = CONTACT_RUN_MAX_MPS * (Math.max(1, presentationDurationMs) / 1000);
    const thereAt = Math.min(1, Math.max(contact.frameShare, metresBetween(from, place) / reachMetres));
    if (frameAlpha < thereAt) {
      const share = frameAlpha / thereAt;
      return { ...player, x: lerp(from.x, place.x, share), y: lerp(from.y, place.y, share) };
    }
    const onMetres = metresBetween(place, to);
    const onShare = Math.min(
      thereAt < 1 ? (frameAlpha - thereAt) / (1 - thereAt) : 0,
      onMetres > 0 ? ((frameAlpha - thereAt) * reachMetres) / onMetres : 1,
    );
    return { ...player, x: lerp(place.x, to.x, onShare), y: lerp(place.y, to.y, onShare) };
  });
}

/** LB5–LB7: body to ball at the contact: a parry at arm's length, a header or block close. */
const CONTACT_BODY_METERS = { parry: 1, block: 0.5 };

function getContactTiming(
  next: MatchSnapshot,
  ballPath: Array<{ x: number; y: number }> | null,
  timedReboundPath: Array<{ x: number; y: number }> | null,
): ContactTiming | null {
  const event = next.highlight?.event;
  if (timedReboundPath && next.highlight?.actorPlayerId != null) {
    const index = findContactIndex(timedReboundPath);
    if (index <= 0) return null;
    return {
      toucherId: String(next.highlight.actorPlayerId),
      alpha: index / (timedReboundPath.length - 1),
      point: timedReboundPath[index],
      bodyMeters: CONTACT_BODY_METERS.block,
    };
  }
  if (
    ballPath &&
    (event === GOALKEEPER_SAVE_EVENT || event === BLOCK_EVENT) &&
    next.highlight?.secondaryPlayerId != null
  ) {
    // These paths are walked by distance (interpolatePathByDistance, unsmoothed).
    const path = normalizeBallPath(ballPath);
    const index = findContactIndex(path);
    let total = 0;
    let toContact = 0;
    for (let step = 1; step < path.length; step += 1) {
      const length = distance(path[step - 1], path[step]);
      total += length;
      if (index > 0 && step <= index) toContact += length;
    }
    const caught = Boolean(next.ball.ownerPlayerId);
    return {
      toucherId: String(next.highlight.secondaryPlayerId),
      alpha: index > 0 && total > 0 && !caught ? toContact / total : 1,
      // A catch ends in his hands where the engine put him (LB5).
      point: caught || index <= 0 ? null : path[index],
      bodyMeters:
        event === GOALKEEPER_SAVE_EVENT ? CONTACT_BODY_METERS.parry : CONTACT_BODY_METERS.block,
    };
  }
  return null;
}

/**
 * logic.md 25.40 GK3: a shot the keeper dives for and does not touch (a goal,
 * a miss): he gets to where the engine put him as the ball passes his depth,
 * not at the end of the frame, and his dive is timed to that moment.
 */
function getUntouchedDiveTiming(
  next: MatchSnapshot,
  sampleBall: (share: number) => { x: number; y: number },
): ContactTiming | null {
  const event = next.highlight?.event;
  if (event !== GOAL_EVENT && event !== SHOOT_EVENT) return null;
  const keeper = [...next.homePlayers, ...next.awayPlayers].find(
    (player) => player.aiState === 'KEEPER_DIVE',
  );
  if (!keeper) return null;
  const direction = Math.sign(sampleBall(1).y - sampleBall(0).y);
  if (direction === 0) return null;
  const steps = 60;
  let alpha = 1;
  if ((sampleBall(0).y - keeper.y) * direction >= 0) {
    // Shot from level with him or from behind him (a finish from the byline):
    // the ball never passes his depth, so the moment is when it is nearest to him.
    let nearest = Number.POSITIVE_INFINITY;
    for (let step = 1; step <= steps; step += 1) {
      const gap = metresBetween(sampleBall(step / steps), keeper);
      if (gap < nearest) {
        nearest = gap;
        alpha = step / steps;
      }
    }
    return { toucherId: String(keeper.id), alpha, point: null, bodyMeters: 0 };
  }
  for (let step = 1; step <= steps; step += 1) {
    if ((sampleBall(step / steps).y - keeper.y) * direction >= 0) {
      alpha = step / steps;
      break;
    }
  }
  return { toucherId: String(keeper.id), alpha, point: null, bodyMeters: 0 };
}

/** The search above walks the path; a frame's path is fixed, so do it once per frame. */
const untouchedDiveTimingCache = new WeakMap<MatchSnapshot, ContactTiming | null>();

function getCachedUntouchedDiveTiming(
  next: MatchSnapshot,
  sampleBall: (share: number) => { x: number; y: number },
) {
  if (untouchedDiveTimingCache.has(next)) return untouchedDiveTimingCache.get(next) ?? null;
  const timing = getUntouchedDiveTiming(next, sampleBall);
  untouchedDiveTimingCache.set(next, timing);
  return timing;
}

/**
 * logic.md 25.40 GK3: the ball's own clock in a frame. Its progress starts
 * after a skill charge and a set kick's run-up, and the ball often arrives
 * before the frame ends.
 */
type BallClock = {
  startMs: number;
  durationMs: number;
  /** The run-up it waits for, on the frame's clock (no skill charge in it). */
  leadMs?: number;
};

/** Milliseconds into the frame at which the ball is at this share of its progress. */
function getBallTimeMs(
  next: MatchSnapshot,
  progressShare: number,
  clock: BallClock | undefined,
  presentationDurationMs: number,
) {
  if (!clock) return progressShare * presentationDurationMs;
  // getBallProgressAlpha eases the ball's clock; it only ever rises, so invert it.
  let low = 0;
  let high = 1;
  for (let step = 0; step < 24; step += 1) {
    const middle = (low + high) / 2;
    if (getBallProgressAlpha(next, middle) < progressShare) low = middle;
    else high = middle;
  }
  return clock.startMs + high * clock.durationMs;
}

/**
 * LB6: the player who meets the ball gets to the contact exactly when the
 * ball does (by the ball's clock), then stays where the engine put him; his
 * save dive is timed to that moment.
 */
function withContactTiming(
  players: MatchPitchPlayer[],
  previousPlayers: MatchPitchPlayer[],
  nextPlayers: MatchPitchPlayer[],
  contact: ContactTiming,
  ballAlpha: number,
  contactTimeMs: number,
) {
  const progress = Math.min(1, ballAlpha / Math.max(0.05, contact.alpha));
  return players.map((player) => {
    if (String(player.id) !== contact.toucherId) return player;
    const from = findPlayerById(previousPlayers, player.id);
    const to = findPlayerById(nextPlayers, player.id);
    if (!from || !to) return player;
    // Where he stands when the ball meets him: a body's length from it, on his
    // side. A catch ends where the engine put him, ball in hands.
    const point = contact.point;
    const gap = point ? metresBetween(from, point) : 0;
    const place = point
      ? gap > contact.bodyMeters
        ? {
            x: lerp(point.x, from.x, contact.bodyMeters / gap),
            y: lerp(point.y, from.y, contact.bodyMeters / gap),
          }
        : { x: from.x, y: from.y }
      : { x: to.x, y: to.y };
    const sideMetres = ((place.x - from.x) * PITCH_WIDTH_M) / 100;
    return {
      ...player,
      // He stays there until the frame ends; the next frame starts from here.
      x: lerp(from.x, place.x, progress),
      y: lerp(from.y, place.y, progress),
      diveDelayMs: Math.max(0, contactTimeMs - KEEPER_DIVE_LEAD_MS),
      // logic.md 25.40 GK7: a dive leans the way he is drawn to move, so a
      // keeper sent the wrong way dives away from the ball.
      diveLean: Math.abs(sideMetres) >= DIVE_LEAN_MIN_SIDE_M ? Math.sign(sideMetres) : undefined,
    };
  });
}

/**
 * A keeper drawn to move less than this to a side in a frame (m) is not seen
 * to move: which way he leans is then left to the engine's own direction.
 */
const DIVE_LEAN_MIN_SIDE_M = 0.5;

/**
 * Which way a keeper's dive leans on screen. logic.md 25.40 GK7: the way he is
 * drawn to move in the frame (`diveLean`); when that is too little to see, or
 * in a frame that does not time his dive, the way the engine has him moving.
 */
export function getDiveDirection(player: MatchPitchPlayer): 'left' | 'right' | 'center' {
  const lean = Number(player.diveLean ?? player.move?.directionX ?? player.vx ?? 0);
  return lean < -0.08 ? 'left' : lean > 0.08 ? 'right' : 'center';
}

/** A pass that met an opponent and came off him (A3, A4, A6, P2, P4). */
function isTimedReboundSnapshot(snapshot: MatchSnapshot) {
  return (
    snapshot.highlight?.event === INTERCEPTION_EVENT &&
    !snapshot.ball.ownerPlayerId &&
    Boolean(snapshot.highlight?.outcome)
  );
}

/** A3 / A4: a defender heads the ball away. */
function isHeadedClearanceSnapshot(snapshot: MatchSnapshot) {
  const outcome = String(snapshot.highlight?.outcome ?? '');
  return outcome === 'A3' || outcome === 'A4';
}

/** Index of the point where the path turns most (the contact), or -1. */
function findContactIndex(points: Array<{ x: number; y: number }>) {
  let best = 0.15;
  let bestIndex = -1;
  for (let index = 1; index < points.length - 1; index += 1) {
    const inX = points[index].x - points[index - 1].x;
    const inY = points[index].y - points[index - 1].y;
    const outX = points[index + 1].x - points[index].x;
    const outY = points[index + 1].y - points[index].y;
    const inLength = Math.hypot(inX, inY);
    const outLength = Math.hypot(outX, outY);
    if (inLength < 1e-6 || outLength < 1e-6) continue;
    const turn = 1 - (inX * outX + inY * outY) / (inLength * outLength);
    if (turn > best) {
      best = turn;
      bestIndex = index;
    }
  }
  return bestIndex;
}

const HEADER_CONTACT_HEIGHT_M = 2.2;

/**
 * BF4: a ball that drops onto a defender's head and loops away: it climbs
 * from the passer, comes down to head height at the contact, then rises a
 * little again off the header.
 */
function getHeadedClearanceHeight(points: Array<{ x: number; y: number }>, alpha: number) {
  const contactIndex = findContactIndex(points);
  if (contactIndex <= 0) return null;
  const contactAlpha = contactIndex / (points.length - 1);
  const contact = points[contactIndex];
  const incomingPeak = clamp(metresBetween(points[0], contact) * 0.15, 2.5, 8);
  const outgoingPeak = clamp(metresBetween(contact, points[points.length - 1]) * 0.2, 1.5, 6);
  const value = clamp(alpha, 0, 1);
  if (value <= contactAlpha) {
    const progress = value / Math.max(0.01, contactAlpha);
    return incomingPeak * arc(progress) + HEADER_CONTACT_HEIGHT_M * progress;
  }
  const progress = (value - contactAlpha) / Math.max(0.01, 1 - contactAlpha);
  return HEADER_CONTACT_HEIGHT_M * (1 - progress) + outgoingPeak * arc(progress);
}

function findPlayerById(players: MatchPitchPlayer[], playerId: string | null | undefined) {
  if (!playerId) return null;
  return players.find((player) => String(player.id) === String(playerId)) ?? null;
}

/** logic.md 25.9 T12: where the taker plants his foot, half a metre short of the ball. */
const RUN_UP_CONTACT_GAP_M = 0.5;

/**
 * T12: the taker runs from where he waited to the ball during `runUpMs`, then
 * follows through to where the engine puts him at the end of the frame.
 * Presentation only.
 */
function withRestartRunUp(
  frame: RenderedMatchSnapshot,
  previous: MatchSnapshot | null,
  next: MatchSnapshot,
  elapsed: number,
  runUpMs: number,
  frameMs: number,
): RenderedMatchSnapshot {
  if (runUpMs <= 0 || !previous) return frame;
  const takerId = previous.ball.ownerPlayerId ?? previous.highlight?.actorPlayerId;
  const from = findPlayerById(
    [...previous.homePlayers, ...previous.awayPlayers],
    takerId == null ? null : String(takerId),
  );
  const to = findPlayerById([...next.homePlayers, ...next.awayPlayers], from ? String(from.id) : null);
  if (!from || !to) return frame;
  const spot = { x: previous.ball.x, y: previous.ball.y };
  const gap = metresBetween(from, spot);
  const share = gap > RUN_UP_CONTACT_GAP_M ? RUN_UP_CONTACT_GAP_M / gap : 0;
  const contact = { x: lerp(spot.x, from.x, share), y: lerp(spot.y, from.y, share) };
  const position =
    elapsed < runUpMs
      ? {
          x: lerp(from.x, contact.x, elapsed / runUpMs),
          y: lerp(from.y, contact.y, elapsed / runUpMs),
        }
      : {
          x: lerp(contact.x, to.x, clamp((elapsed - runUpMs) / Math.max(1, frameMs - runUpMs), 0, 1)),
          y: lerp(contact.y, to.y, clamp((elapsed - runUpMs) / Math.max(1, frameMs - runUpMs), 0, 1)),
        };
  const place = (players: MatchPitchPlayer[]) =>
    players.map((player) => (String(player.id) === String(from.id) ? { ...player, ...position } : player));
  return { ...frame, homePlayers: place(frame.homePlayers), awayPlayers: place(frame.awayPlayers) };
}

/** logic.md 8.3 DS4: a dribble skill whose ball goes round the defender. */
function isSkillDribbleSnapshot(snapshot: MatchSnapshot) {
  const skill = snapshot.ball.skillTrajectory ?? snapshot.highlight?.skill ?? null;
  return (
    Boolean(snapshot.ball.ownerPlayerId) &&
    Boolean(snapshot.ball.trajectory?.length) &&
    (skill === EPlayerSkill.DRIBBLE_MAGIC || skill === EPlayerSkill.LIGHTNING_DRIBBLE)
  );
}

/** How far (share of the path) the carrier runs behind the ball early in a skill move. */
const SKILL_DRIBBLE_CARRIER_LAG = 0.06;
/** Share of the frame over which he moves from his own spot onto the ball's curve. */
const SKILL_DRIBBLE_BLEND_IN = 0.15;

/**
 * DS4: in a dribble skill the carrier runs the ball's curve round the defender,
 * a step behind the ball, instead of a straight line through him. He ends on
 * the ball, where the engine put him.
 */
function followSkillDribbleBall(
  players: MatchPitchPlayer[],
  next: MatchSnapshot,
  ballPath: Array<{ x: number; y: number }>,
  ballAlpha: number,
) {
  const ownerId = String(next.ball.ownerPlayerId);
  const alpha = clamp(ballAlpha, 0, 1);
  const onCurve = interpolatePathByDistance(
    ballPath,
    Math.max(0, alpha - SKILL_DRIBBLE_CARRIER_LAG * (1 - alpha)),
  );
  const blend = Math.min(1, alpha / SKILL_DRIBBLE_BLEND_IN);
  return players.map((player) =>
    String(player.id) === ownerId
      ? {
          ...player,
          x: lerp(player.x, onCurve.x, blend),
          y: lerp(player.y, onCurve.y, blend),
        }
      : player,
  );
}

function interpolatePlayers(
  previousPlayers: MatchPitchPlayer[],
  nextPlayers: MatchPitchPlayer[],
  alpha: number,
  maximumDistance: number,
) {
  return nextPlayers.map((nextPlayer) => {
    const previousPlayer = findPlayerById(previousPlayers, nextPlayer.id);
    if (!previousPlayer || distance(previousPlayer, nextPlayer) > maximumDistance) {
      return nextPlayer;
    }

    return {
      ...nextPlayer,
      x: lerp(previousPlayer.x, nextPlayer.x, alpha),
      y: lerp(previousPlayer.y, nextPlayer.y, alpha),
    };
  });
}

function getPassBallPosition(input: {
  previous: MatchSnapshot | null;
  next: MatchSnapshot;
  ballFrom: { x: number; y: number };
  playerAlpha: number;
  ballAlpha: number;
}) {
  const actorId = input.next.highlight?.actorPlayerId;
  const previousPlayers = [
    ...(input.previous?.homePlayers ?? []),
    ...(input.previous?.awayPlayers ?? []),
  ];
  const nextPlayers = [...input.next.homePlayers, ...input.next.awayPlayers];
  const previousActor = findPlayerById(previousPlayers, actorId);
  const nextActor = findPlayerById(nextPlayers, actorId);

  if (!previousActor || !nextActor) return null;

  const releaseActorAlpha = Math.min(PASS_RELEASE_SHARE, input.playerAlpha);
  const releasePosition = {
    x: input.ballFrom.x + lerp(previousActor.x, nextActor.x, releaseActorAlpha) - previousActor.x,
    y: input.ballFrom.y + lerp(previousActor.y, nextActor.y, releaseActorAlpha) - previousActor.y,
  };

  if (input.ballAlpha <= PASS_RELEASE_SHARE) {
    const actorAlpha = Math.min(input.playerAlpha, input.ballAlpha);
    return {
      x: input.ballFrom.x + lerp(previousActor.x, nextActor.x, actorAlpha) - previousActor.x,
      y: input.ballFrom.y + lerp(previousActor.y, nextActor.y, actorAlpha) - previousActor.y,
    };
  }

  const target = { x: input.next.ball.x, y: input.next.ball.y };
  const targetVector = { x: target.x - releasePosition.x, y: target.y - releasePosition.y };
  const forwardPath = (input.next.ball.trajectory ?? []).filter((point) => {
    const fromRelease = { x: point.x - releasePosition.x, y: point.y - releasePosition.y };
    return fromRelease.x * targetVector.x + fromRelease.y * targetVector.y > 0;
  });
  const flightAlpha = (input.ballAlpha - PASS_RELEASE_SHARE) / (1 - PASS_RELEASE_SHARE);
  const curvedPath = input.next.highlight?.skill === EPlayerSkill.EAGLE_EYE ? forwardPath : [];

  return interpolatePathByDistance([releasePosition, ...curvedPath, target], linear(flightAlpha));
}

function getTackleBallPosition(input: {
  next: MatchSnapshot;
  ballFrom: { x: number; y: number };
  ballAlpha: number;
}) {
  if (input.ballAlpha <= TACKLE_CONTACT_SHARE) {
    return input.ballFrom;
  }

  const contactAlpha =
    (input.ballAlpha - TACKLE_CONTACT_SHARE) / (1 - TACKLE_CONTACT_SHARE);
  const path =
    input.next.highlight?.event === SLIDE_TACKLE_EVENT
      ? [
          input.ballFrom,
          ...(input.next.ball.trajectory ?? []),
          { x: input.next.ball.x, y: input.next.ball.y },
        ]
      : [input.ballFrom, { x: input.next.ball.x, y: input.next.ball.y }];

  return interpolatePathByDistance(path, linear(contactAlpha));
}

function withoutBall(players: MatchPitchPlayer[]) {
  return players.map((player) => (player.hasBall ? { ...player, hasBall: false } : player));
}

/** A frame may be handed on a little before its end: a contact later than this is shown by then. */
const FOUL_CONTACT_MAX_SHARE = 0.85;
/** No faster than this does the offender go in when play goes on (m/s). */
const FOUL_LUNGE_MAX_MPS = 8.5;

/** logic.md 25.55: the foul a frame shows and whether the two have met; null without one. */
function getFoulContact(
  previous: MatchSnapshot | null,
  next: MatchSnapshot,
  playerAlpha: number,
  presentationDurationMs: number,
): FoulContact | null {
  const contactAtMs = Number(next.highlight?.contactAtMs ?? 0);
  const frameMs = Number(next.durationMs ?? 0);
  if (!(contactAtMs > 0) || !(frameMs > 0)) return null;
  const whistled = next.highlight?.event === FOUL_EVENT;
  const notice = next.highlight?.advantage;
  const playedOn = !whistled && notice?.kind === 'play_on';
  if (!whistled && !playedOn) return null;
  const offenderId = String((whistled ? next.highlight?.secondaryPlayerId : notice?.offenderPlayerId) ?? '');
  const fouledId = String((whistled ? next.highlight?.actorPlayerId : notice?.fouledPlayerId) ?? '');
  const nextPlayers = [...next.homePlayers, ...next.awayPlayers];
  const offender = findPlayerById(nextPlayers, offenderId);
  const fouled = findPlayerById(nextPlayers, fouledId);
  if (!offender || !fouled) return null;

  const offenderFrom = findPlayerById(
    [...(previous?.homePlayers ?? []), ...(previous?.awayPlayers ?? [])],
    offenderId,
  );
  // The way he comes; two who stood together: from the one to the other.
  const start = offenderFrom && metresBetween(offenderFrom, fouled) > 0.3 ? offenderFrom : offender;
  const along = {
    x: ((fouled.x - start.x) * PITCH_WIDTH_M) / 100,
    y: ((fouled.y - start.y) * PITCH_LENGTH_M) / 100,
  };
  const length = Math.hypot(along.x, along.y);
  const share = Math.min(FOUL_CONTACT_MAX_SHARE, contactAtMs / frameMs);
  // Players of a whistled frame are in place at the whistle, so their progress runs on that clock.
  const whistleShare = getWhistleShare(next);
  const contactAlpha = whistleShare > 0 ? Math.min(1, share / whistleShare) : share;
  return {
    offenderId,
    fouledId,
    sliding: next.highlight?.tackleStyle === 'sliding',
    staysUp: playedOn && String(next.highlight?.actorPlayerId ?? '') === fouledId,
    atMs: Math.round(share * presentationDurationMs),
    x: length > 0.01 ? along.x / length : 0,
    y: length > 0.01 ? along.y / length : 0,
    pending: playerAlpha < contactAlpha,
  };
}

/**
 * 25.55: when play goes on the frame runs on after the foul, but the offender
 * is at his man when it happens. In a whistled frame everybody is in place at
 * the whistle already.
 */
function withLungeTiming(
  players: MatchPitchPlayer[],
  previousPlayers: MatchPitchPlayer[] | undefined,
  next: MatchSnapshot,
  contact: FoulContact | null,
  playerAlpha: number,
  presentationDurationMs: number,
) {
  if (!contact || next.highlight?.event === FOUL_EVENT) return players;
  const from = findPlayerById(previousPlayers ?? [], contact.offenderId);
  const to = findPlayerById([...next.homePlayers, ...next.awayPlayers], contact.offenderId);
  if (!from || !to || distance(from, to) > PLAYER_JUMP_DISTANCE) return players;
  const share = Math.max(
    contact.atMs / presentationDurationMs,
    (metresBetween(from, to) / FOUL_LUNGE_MAX_MPS) * (1000 / presentationDurationMs),
  );
  if (share >= 1) return players;
  const alpha = Math.min(1, playerAlpha / share);
  return players.map((player) =>
    String(player.id) === contact.offenderId
      ? { ...player, x: lerp(from.x, to.x, alpha), y: lerp(from.y, to.y, alpha) }
      : player,
  );
}

/** 25.55: a card given for the foul of this frame is not on the shirt before the whistle. */
function withHeldCards(
  players: MatchPitchPlayer[],
  previousPlayers: MatchPitchPlayer[] | undefined,
  pending: boolean,
) {
  if (!pending || !previousPlayers) return players;
  return players.map((player) => {
    const before = findPlayerById(previousPlayers, player.id);
    return before && (before.card ?? null) !== (player.card ?? null)
      ? { ...player, card: before.card ?? null }
      : player;
  });
}

function interpolateSnapshot(
  previous: MatchSnapshot | null,
  next: MatchSnapshot,
  playerAlpha: number,
  ballAlpha: number,
  presentationDurationMs: number,
  ballClock?: BallClock,
): RenderedMatchSnapshot {
  const previousBall = previous?.ball;
  const ballFromX = previousBall?.x ?? next.ball.fromX ?? next.ball.x;
  const ballFromY = previousBall?.y ?? next.ball.fromY ?? next.ball.y;
  const easedPlayerAlpha = linear(playerAlpha);
  const maximumPlayerDistance = isTunnelSnapshot(next)
    ? Number.POSITIVE_INFINITY
    : Math.max(PLAYER_JUMP_DISTANCE, (PLAYER_JUMP_SPEED * Number(next.durationMs ?? 400)) / 1000);
  const ballPath =
    shouldUseBallTrajectory(next) && next.ball.trajectory?.length
      ? [
          { x: ballFromX, y: ballFromY },
          ...next.ball.trajectory,
          { x: next.ball.x, y: next.ball.y },
        ]
      : null;
  const easedBallAlpha = getBallProgressAlpha(next, ballAlpha);
  const passBallPosition =
    next.highlight?.event === PASS_EVENT && !next.ball.ownerPlayerId
      ? getPassBallPosition({
          previous,
          next,
          ballFrom: { x: ballFromX, y: ballFromY },
          playerAlpha: easedPlayerAlpha,
          ballAlpha: easedBallAlpha,
        })
      : null;
  const whistleShare = getWhistleShare(next);
  const tackleBallPosition =
    isTackleMotionSnapshot(next) && whistleShare === 0
      ? getTackleBallPosition({
          next,
          ballFrom: { x: ballFromX, y: ballFromY },
          ballAlpha: easedBallAlpha,
        })
      : null;
  // logic.md 25.23 BF4: a ball that meets a player and comes off him follows
  // the server's timing of each leg, not one even speed over both.
  const engineContact = getEngineContact(next, ballClock, presentationDurationMs);
  const timedReboundPath =
    !engineContact && isTimedReboundSnapshot(next) && next.ball.trajectory?.length
      ? [{ x: ballFromX, y: ballFromY }, ...next.ball.trajectory]
      : null;
  // logic.md 25.37 LB4: taking the ball, it goes on to where he meets it, then
  // where his first touch sends it, on the engine's clock: never back to him.
  const collectPath =
    isCollectSnapshot(previous, next) && next.ball.trajectory?.length
      ? [{ x: ballFromX, y: ballFromY }, ...next.ball.trajectory]
      : null;
  // logic.md 25.39 OF3: the ball runs on to the offside player along the
  // engine's path and is at his feet when the whistle goes; the ball's clock
  // in this frame ends there, and the points after the touch are that spot.
  const offsideShare = next.highlight?.event === OFFSIDE_EVENT ? whistleShare : 0;
  const offsidePath =
    offsideShare > 0 && next.ball.trajectory?.length
      ? [{ x: ballFromX, y: ballFromY }, ...next.ball.trajectory]
      : null;
  const ballPosition =
    (engineContact
      ? getEngineContactBall(next, { x: ballFromX, y: ballFromY }, engineContact, easedBallAlpha)
      : null) ??
    passBallPosition ??
    tackleBallPosition ??
    (timedReboundPath
      ? interpolatePathByTime(timedReboundPath, easedBallAlpha)
      : offsidePath
        ? interpolatePathByTime(
            offsidePath,
            (easedBallAlpha * Math.round(offsideShare * (offsidePath.length - 1))) /
              (offsidePath.length - 1),
          )
      : collectPath
        ? interpolatePathByTime(collectPath, easedBallAlpha)
        : ballPath
        ? interpolatePathByDistance(
            ballPath,
            easedBallAlpha,
            next.highlight?.event !== GOALKEEPER_SAVE_EVENT && !isReboundSnapshot(next),
          )
        : {
            x: lerp(ballFromX, next.ball.x, easedBallAlpha),
            y: lerp(ballFromY, next.ball.y, easedBallAlpha),
          });
  const flightPeak = getBallFlightPeak(next, { x: ballFromX, y: ballFromY });
  const flightProgress =
    passBallPosition !== null
      ? (easedBallAlpha - PASS_RELEASE_SHARE) / (1 - PASS_RELEASE_SHARE)
      : easedBallAlpha;
  const headedClearanceHeight =
    timedReboundPath && isHeadedClearanceSnapshot(next)
      ? getHeadedClearanceHeight(timedReboundPath, easedBallAlpha)
      : null;
  const landingProgress =
    isKickedClearanceSnapshot(next) && endsOutOfPlay(next)
      ? // CB5: down on the grass when it starts to slow.
        Math.min(1, flightProgress / runOutAlpha(OUT_SLOWS_FROM_SHARE))
      : isRunOnFlightSnapshot(next)
        ? Math.min(1, flightProgress / RUN_ON_LANDING_SHARE)
        : flightProgress;
  // logic.md 25.37 LB6: the player the ball meets and comes off in this frame, if any.
  const touch = engineContact ? null : getContactTiming(next, ballPath, timedReboundPath);
  const ballHeight =
    (engineContact
      ? getEngineContactHeight(
          next,
          { x: ballFromX, y: ballFromY },
          engineContact,
          easedBallAlpha,
          presentationDurationMs,
        )
      : null) ??
    headedClearanceHeight ??
    getShotHeight(next, { x: ballFromX, y: ballFromY }, flightProgress, touch) ??
    // logic.md 25.57 TC1, TC5: it is met in the air, so it does not come down to the grass.
    (next.highlight?.aerial && !next.ball.ownerPlayerId
      ? getMetFlightHeight(flightPeak, next.highlight.aerial.height, flightProgress)
      : flightPeak > 0
        ? flightPeak * arc(landingProgress)
        : 0);
  const previousDisplaySecond = getDisplaySecond(previous);
  const nextDisplaySecond = getDisplaySecond(next);
  const shouldInterpolateClock =
    hasStandardMatchClock(next) && (!previous || hasStandardMatchClock(previous));
  const displaySecond = shouldInterpolateClock
    ? lerp(previousDisplaySecond, nextDisplaySecond, easedPlayerAlpha)
    : next.displaySecond;
  const previousSimulationSecond = Number(previous?.second);
  const nextSimulationSecond = Number(next.second);
  const simulationSecond =
    Number.isFinite(previousSimulationSecond) && Number.isFinite(nextSimulationSecond)
      ? lerp(previousSimulationSecond, nextSimulationSecond, easedPlayerAlpha)
      : next.second;
  const linearHomePlayers = interpolatePlayers(
    previous?.homePlayers ?? next.homePlayers,
    next.homePlayers,
    easedPlayerAlpha,
    maximumPlayerDistance,
  );
  const linearAwayPlayers = interpolatePlayers(
    previous?.awayPlayers ?? next.awayPlayers,
    next.awayPlayers,
    easedPlayerAlpha,
    maximumPlayerDistance,
  );
  const skillDribblePath = ballPath && isSkillDribbleSnapshot(next) ? ballPath : null;
  const dribbledHomePlayers = skillDribblePath
    ? followSkillDribbleBall(linearHomePlayers, next, skillDribblePath, easedBallAlpha)
    : linearHomePlayers;
  const dribbledAwayPlayers = skillDribblePath
    ? followSkillDribbleBall(linearAwayPlayers, next, skillDribblePath, easedBallAlpha)
    : linearAwayPlayers;
  // logic.md 25.37 LB6: whoever meets the ball is there when it arrives;
  // 25.40 GK3: a keeper who dives and is beaten too.
  const contact =
    touch ??
    getCachedUntouchedDiveTiming(next, (share) =>
      ballPath
        ? interpolatePathByDistance(ballPath, share, !isReboundSnapshot(next))
        : { x: lerp(ballFromX, next.ball.x, share), y: lerp(ballFromY, next.ball.y, share) },
    );
  const contactTimeMs = contact
    ? getBallTimeMs(next, contact.alpha, ballClock, presentationDurationMs)
    : 0;
  const homePlayers = contact
    ? withContactTiming(
        dribbledHomePlayers,
        previous?.homePlayers ?? next.homePlayers,
        next.homePlayers,
        contact,
        easedBallAlpha,
        contactTimeMs,
      )
    : engineContact
      ? withEngineContact(
          dribbledHomePlayers,
          previous?.homePlayers ?? next.homePlayers,
          next.homePlayers,
          engineContact,
          easedPlayerAlpha,
          presentationDurationMs,
        )
      : dribbledHomePlayers;
  const awayPlayers = contact
    ? withContactTiming(
        dribbledAwayPlayers,
        previous?.awayPlayers ?? next.awayPlayers,
        next.awayPlayers,
        contact,
        easedBallAlpha,
        contactTimeMs,
      )
    : engineContact
      ? withEngineContact(
          dribbledAwayPlayers,
          previous?.awayPlayers ?? next.awayPlayers,
          next.awayPlayers,
          engineContact,
          easedPlayerAlpha,
          presentationDurationMs,
        )
      : dribbledAwayPlayers;
  // CB8: nobody has a pass that is still on its way to the man who cuts it out.
  const notYetHis =
    engineContact !== null && Boolean(next.ball.ownerPlayerId) && easedBallAlpha < engineContact.ballShare;
  // CB10: a clearance in the air shows where it will come down.
  const flying =
    engineContact !== null
      ? easedBallAlpha >= engineContact.ballShare &&
        AIR_CLEARANCES.has(String(next.highlight?.outcome ?? ''))
      : isKickedClearanceSnapshot(next);
  const whistlePending = whistleShare > 0 && playerAlpha < 1;
  const foulContact = getFoulContact(previous, next, playerAlpha, presentationDurationMs);
  const drawnPlayers = (players: MatchPitchPlayer[], previousPlayers: MatchPitchPlayer[] | undefined) =>
    withHeldCards(
      withLungeTiming(
        notYetHis ? withoutBall(players) : players,
        previousPlayers,
        next,
        foulContact,
        easedPlayerAlpha,
        presentationDurationMs,
      ),
      previousPlayers,
      whistlePending && next.highlight?.event === FOUL_EVENT,
    );
  const landing =
    flying && !next.ball.ownerPlayerId && !endsOutOfPlay(next) && ballAlpha < RUN_ON_LANDING_SHARE
      ? { x: next.ball.x, y: next.ball.y }
      : null;

  return {
    ...next,
    durationMs: presentationDurationMs,
    minute: shouldInterpolateClock
      ? Math.floor(Math.min(regularEndSecond(next.phase), Number(displaySecond ?? 0)) / 60)
      : next.minute,
    second: simulationSecond,
    displaySecond,
    clockLabel: shouldInterpolateClock
      ? formatClockLabel(Number(displaySecond ?? 0), next.phase)
      : next.clockLabel,
    ball: {
      ...next.ball,
      x: ballPosition.x,
      y: ballPosition.y,
      height: ballHeight,
      landing,
      ...(notYetHis ? { ownerPlayerId: null } : {}),
    },
    homePlayers: drawnPlayers(homePlayers, previous?.homePlayers),
    awayPlayers: drawnPlayers(awayPlayers, previous?.awayPlayers),
    // OF3, 25.55: until the touch or the contact play looks live.
    whistlePending,
    foulContact,
  };
}

type CarrierBallState = {
  carrierId: string | null;
  /** Direction from the carrier to the ball, in metre space (radians). */
  angle: number;
  /** Distance from the carrier to the ball, in metres. */
  radius: number;
  time: number;
};

function shortestAngleDelta(from: number, to: number) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/** Frames where the engine places the ball itself (set pieces, flights, duels). */
function canKeepBallAtCarrierFeet(snapshot: MatchSnapshot) {
  const event = snapshot.highlight?.event;
  return (
    Boolean(snapshot.ball.ownerPlayerId) &&
    (snapshot.matchStep ?? 'play') === 'play' &&
    !snapshot.restart &&
    !snapshot.ball.skillTrajectory &&
    !isBallFlightSnapshot(snapshot) &&
    !isTackleMotionSnapshot(snapshot) &&
    !isScrambleSnapshot(snapshot) &&
    event !== FREE_KICK_EVENT &&
    event !== CORNER_KICK_EVENT &&
    event !== GOAL_KICK_EVENT &&
    event !== THROW_IN_EVENT &&
    event !== PENALTY_EVENT
  );
}

/**
 * While a player dribbles, the engine snapshots the ball wherever his facing
 * puts it, so between frames it used to swing across his body. Here the ball
 * stays at his feet, in front of where he is running, and turns around him
 * smoothly when he changes direction. Presentation only.
 */
function keepBallAtCarrierFeet(
  frame: RenderedMatchSnapshot,
  previous: MatchSnapshot | null,
  next: MatchSnapshot,
  state: CarrierBallState,
  now: number,
  frameAlpha: number,
): RenderedMatchSnapshot {
  // logic.md 25.51 CB8: the ball is at his feet from the moment he cuts it out, not before.
  if (next.highlight?.contact) {
    const cutter = findPlayerById([...frame.homePlayers, ...frame.awayPlayers], next.ball.ownerPlayerId);
    if (
      frameAlpha < getContactFrameShare(next) ||
      (cutter &&
        state.carrierId !== String(next.ball.ownerPlayerId) &&
        metresBetween(cutter, frame.ball) > COLLECT_ATTACH_GAP_M)
    ) {
      state.carrierId = null;
      return frame;
    }
  }

  const ownerId = next.ball.ownerPlayerId ? String(next.ball.ownerPlayerId) : null;
  const players = [...frame.homePlayers, ...frame.awayPlayers];
  const carrier = ownerId ? findPlayerById(players, ownerId) : null;
  const nextCarrier = ownerId
    ? findPlayerById([...next.homePlayers, ...next.awayPlayers], ownerId)
    : null;
  const ballInHands = String(nextCarrier?.aiState ?? '').startsWith('KEEPER');

  // logic.md 25.37 LB4: while he is still on his way to a ball he is taking, it
  // keeps its own path; it is never pulled back to his feet.
  if (
    carrier &&
    state.carrierId !== ownerId &&
    isCollectSnapshot(previous, next) &&
    metresBetween(carrier, frame.ball) > COLLECT_ATTACH_GAP_M
  ) {
    return frame;
  }

  if (
    !carrier ||
    !nextCarrier ||
    ballInHands ||
    !canKeepBallAtCarrierFeet(next) ||
    metresBetween(nextCarrier, next.ball) > CARRIER_BALL_MAX_GAP_M
  ) {
    state.carrierId = null;
    return frame;
  }

  const toMetres = (point: { x: number; y: number }) => ({
    x: (point.x * PITCH_WIDTH_M) / 100,
    y: (point.y * PITCH_LENGTH_M) / 100,
  });
  const carrierM = toMetres(carrier);
  const ballM = toMetres(frame.ball);
  const elapsed = state.time ? clamp(now - state.time, 0, 64) : 16;
  state.time = now;

  if (state.carrierId !== ownerId) {
    // New carrier: start from where the ball really is, then settle at his feet.
    state.carrierId = ownerId;
    state.angle = Math.atan2(ballM.y - carrierM.y, ballM.x - carrierM.x);
    state.radius = Math.min(Math.hypot(ballM.x - carrierM.x, ballM.y - carrierM.y), CARRIER_BALL_MAX_GAP_M);
  }

  const previousCarrier = findPlayerById(
    [...(previous?.homePlayers ?? []), ...(previous?.awayPlayers ?? [])],
    ownerId,
  );
  const runFrom = toMetres(previousCarrier ?? nextCarrier);
  const runTo = toMetres(nextCarrier);
  const run = { x: runTo.x - runFrom.x, y: runTo.y - runFrom.y };
  // Standing still: keep the ball where it is instead of following his facing.
  const targetAngle = Math.hypot(run.x, run.y) > 0.3 ? Math.atan2(run.y, run.x) : state.angle;
  const follow = 1 - Math.exp(-elapsed / CARRIER_BALL_TURN_MS);
  state.angle += shortestAngleDelta(state.angle, targetAngle) * follow;
  state.radius += (CARRIER_BALL_DISTANCE_M - state.radius) * follow;

  return {
    ...frame,
    ball: {
      ...frame.ball,
      x: clamp(carrier.x + (Math.cos(state.angle) * state.radius * 100) / PITCH_WIDTH_M, 0, 100),
      y: clamp(carrier.y + (Math.sin(state.angle) * state.radius * 100) / PITCH_LENGTH_M, 0, 100),
      height: 0,
    },
  };
}

function skillOf(snapshot: MatchSnapshot | null) {
  return Number(snapshot?.highlight?.skill ?? snapshot?.ball.skillTrajectory ?? 0) || 0;
}

/**
 * The skill that starts with this frame, or 0. A skill the same player kept
 * using from the previous frame does not charge again.
 */
function getChargingSkill(previous: MatchSnapshot | null, next: MatchSnapshot) {
  const skill = skillOf(next);
  if (!skill || !SKILL_CHARGE_MS[skill]) return 0;
  if (
    previous &&
    skillOf(previous) === skill &&
    String(previous.highlight?.actorPlayerId ?? '') === String(next.highlight?.actorPlayerId ?? '')
  ) {
    return 0;
  }
  return skill;
}

type TrailState = { frameKey: number; points: Array<{ x: number; y: number }> };

function withSkillCast(
  frame: RenderedMatchSnapshot,
  next: MatchSnapshot,
  skill: number,
  phase: SkillCast['phase'],
  progress: number,
): RenderedMatchSnapshot {
  return {
    ...frame,
    skillCast: {
      skill,
      // An Iron Grip claim (interception frame) names the keeper as actor.
      actorId: SECONDARY_CASTER_SKILLS.has(skill) && next.highlight?.event !== INTERCEPTION_EVENT
        ? next.highlight?.secondaryPlayerId
          ? String(next.highlight.secondaryPlayerId)
          : null
        : next.highlight?.actorPlayerId
          ? String(next.highlight.actorPlayerId)
          : null,
      phase,
      chargeMs: SKILL_CHARGE_MS[skill] ?? 0,
      progress: clamp(progress, 0, 1),
      target: { x: next.ball.x, y: next.ball.y },
    },
  };
}

/** Keeps the last few ball positions of a skill frame for the ball's stream. */
function withBallTrail(
  frame: RenderedMatchSnapshot,
  next: MatchSnapshot,
  state: TrailState,
  now: number,
): RenderedMatchSnapshot {
  const skill = skillOf(next);
  if (!TRAIL_SKILLS.has(skill) || !next.ball.trajectory?.length) {
    state.frameKey = -1;
    state.points = [];
    return frame;
  }

  const frameKey = frameIdOf(next);
  if (state.frameKey !== frameKey) {
    state.frameKey = frameKey;
    state.points = [];
  }
  const point = { x: frame.ball.x, y: frame.ball.y };
  const last = state.points[state.points.length - 1];
  if (!last || distance(last, point) >= TRAIL_MIN_STEP) {
    state.points = [...state.points, point].slice(-TRAIL_MAX_POINTS);
  }

  return {
    ...frame,
    ball: {
      ...frame.ball,
      trail: {
        points: [...state.points.slice(0, -1), point],
        seed: Math.floor(now / TRAIL_RESEED_MS),
      },
    },
  };
}

/** logic.md 25.51 CB10: how long the ball's height takes to run on from the last frame's. */
const HEIGHT_BLEND_MS = 200;
/** logic.md 25.57 TC5: a ball met in the air drops to the feet, or goes on as a shot, over this long. */
const AERIAL_BLEND_MS = 380;

/** Free fall (m/s²), for how long a bounce lasts. */
const GRAVITY = 9.8;
/** CB3: the second hop is this share of the first. */
const SECOND_HOP_SHARE = 0.35;

/** CB3: a cleared ball that has come down hops twice, lower the second time. */
function getBounceHeight(peak: number, elapsedMs: number) {
  let seconds = Math.max(0, elapsedMs) / 1000;
  for (const hop of [peak, peak * SECOND_HOP_SHARE]) {
    const hopSeconds = 2 * Math.sqrt((2 * hop) / GRAVITY);
    if (seconds < hopSeconds) return hop * arc(seconds / hopSeconds);
    seconds -= hopSeconds;
  }
  return 0;
}

/** How high the first hop goes (m) after this frame's clearance, 0 when it is none. */
function getFirstHopPeak(snapshot: MatchSnapshot) {
  if (snapshot.ball.ownerPlayerId || endsOutOfPlay(snapshot)) return 0;
  const contact = snapshot.highlight?.contact;
  const isAir =
    contact != null && AIR_CLEARANCES.has(String(snapshot.highlight?.outcome ?? ''));
  if (!isAir && !isKickedClearanceSnapshot(snapshot)) return 0;
  const from = contact ?? {
    x: Number(snapshot.ball.fromX ?? snapshot.ball.x),
    y: Number(snapshot.ball.fromY ?? snapshot.ball.y),
  };
  return clamp(metresBetween(from, snapshot.ball) * 0.03, 0.35, 1.1);
}

/** A loose ball nobody has reached yet (logic.md 25.2 B9). */
function isRollingOnSnapshot(snapshot: MatchSnapshot) {
  return isScrambleSnapshot(snapshot) && snapshot.highlight?.outcome === 'B9';
}

type HeightState = {
  /** What the last frame's height has over this frame's opening one (m). */
  offset: number;
  /** CB3: the first hop of a clearance that has landed or is about to, and when it landed. */
  hopPeak: number;
  hopSince: number | null;
};

/** CB10: the wake keeps this many places, taken this often, each seen this long (ms). */
const WAKE_MAX_POINTS = 8;
const WAKE_STEP_MS = 45;
const WAKE_FADE_MS = 380;

type WakeState = Array<{ x: number; y: number; height: number; at: number }>;

/** CB10: a cleared ball, and one on its way to be cut out, leaves a short faint wake. */
function withBallWake(
  frame: RenderedMatchSnapshot,
  next: MatchSnapshot,
  points: WakeState,
  frameAlpha: number,
  now: number,
): RenderedMatchSnapshot {
  while (points.length && now - points[0].at >= WAKE_FADE_MS) points.shift();
  const leavesWake = next.highlight?.contact
    ? !next.ball.ownerPlayerId || frameAlpha < getContactFrameShare(next)
    : isKickedClearanceSnapshot(next);
  const last = points[points.length - 1];
  if (leavesWake && (!last || now - last.at >= WAKE_STEP_MS)) {
    points.push({ x: frame.ball.x, y: frame.ball.y, height: frame.ball.height ?? 0, at: now });
    if (points.length > WAKE_MAX_POINTS) points.shift();
  }
  if (!points.length) return frame;
  return {
    ...frame,
    ball: {
      ...frame.ball,
      wake: points.map(({ x, y, height, at }) => ({ x, y, height, fresh: 1 - (now - at) / WAKE_FADE_MS })),
    },
  };
}

/** logic.md 21.4: where a frame stands, told on every animation frame without a render. */
export type FrameProgress = {
  /** Match time since the frame was opened, a skill's charge included (ms). */
  elapsedMs: number;
  /** How much of its time has been played, 0 to 1; the next frame can come a little before 1. */
  frame: number;
  /** How much of its way the ball has made, 0 to 1. */
  ball: number;
  /** Where the ball is drawn (engine coordinates). */
  ballAt: { x: number; y: number };
};

export function useMatchMotion(
  snapshot: MatchSnapshot | null,
  options: {
    /**
     * logic.md 21.4 TD4: how fast match time runs on this screen: 1 (when it is
     * left out), 2, a little more to catch up, less than 1 in a replay, 0 while
     * the match is held. It can change in the middle of a frame.
     */
    speed?: number;
    /** Called before each drawing of a frame; it must not set state. */
    onProgress?: (snapshot: MatchSnapshot, progress: FrameProgress) => void;
    onTickComplete?: (snapshot: MatchSnapshot) => void;
    /** Hold the pitch while a skill charges (live match only). */
    skillCharge?: boolean;
  } = {},
) {
  const skillChargeEnabled = Boolean(options.skillCharge);
  const speed = Math.max(0, options.speed ?? 1);
  const [rendered, setRendered] = useState<RenderedMatchSnapshot | null>(snapshot);
  const lastRenderedRef = useRef<MatchSnapshot | null>(snapshot);
  const previousRef = useRef<MatchSnapshot | null>(snapshot);
  const nextRef = useRef<MatchSnapshot | null>(snapshot);
  const onTickCompleteRef = useRef(options.onTickComplete);
  const onProgressRef = useRef(options.onProgress);
  /** Every time below is match time, read from this clock. */
  const clockRef = useRef(createMotionClock(0, 1));
  /** Sets the waiting timer and drawing of the frame on screen again, at the speed of now. */
  const retimeRef = useRef<(() => void) | null>(null);
  const startRef = useRef(0);
  const durationRef = useRef(400);
  const ballDurationRef = useRef(400);
  const playerMotionDurationRef = useRef(400);
  const promotionLeadRef = useRef(0);
  const frameRef = useRef<number | null>(null);
  const promotionTimerRef = useRef<number | null>(null);
  const carrierBallRef = useRef<CarrierBallState>({
    carrierId: null,
    angle: 0,
    radius: 0,
    time: 0,
  });
  const trailRef = useRef<TrailState>({ frameKey: -1, points: [] });
  const heightRef = useRef<HeightState>({ offset: 0, hopPeak: 0, hopSince: null });
  const wakeRef = useRef<WakeState>([]);
  /** logic.md 25.57: the jump going on, kept over the change of frame. */
  const jumpRef = useRef<AerialJump | null>(null);
  const skillChargeRef = useRef(skillChargeEnabled);
  /** Charge time not yet won back by playing later frames a little faster. */
  const chargeDebtRef = useRef(0);

  useEffect(() => {
    onTickCompleteRef.current = options.onTickComplete;
  }, [options.onTickComplete]);

  useEffect(() => {
    onProgressRef.current = options.onProgress;
  }, [options.onProgress]);

  useEffect(() => {
    skillChargeRef.current = skillChargeEnabled;
  }, [skillChargeEnabled]);

  // Before the frame's own effect: a frame that comes with a new speed starts at it.
  useEffect(() => {
    setMotionRate(clockRef.current, speed, performance.now());
    retimeRef.current?.();
  }, [speed]);

  useEffect(() => {
    if (!snapshot) {
      if (frameRef.current) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
      if (promotionTimerRef.current !== null) {
        clearTimeout(promotionTimerRef.current);
        promotionTimerRef.current = null;
      }
      previousRef.current = null;
      nextRef.current = null;
      lastRenderedRef.current = null;
      frameRef.current = requestAnimationFrame(() => {
        setRendered(null);
        frameRef.current = null;
      });
      return () => {
        if (frameRef.current) {
          cancelAnimationFrame(frameRef.current);
          frameRef.current = null;
        }
        if (promotionTimerRef.current !== null) {
          clearTimeout(promotionTimerRef.current);
          promotionTimerRef.current = null;
        }
      };
    }

    const previous = lastRenderedRef.current ?? nextRef.current;
    const shouldSnapToTimeline = isTimelineDiscontinuity(previous, snapshot);
    const requestedDuration = Number(snapshot.durationMs ?? 400);
    const serverDuration = clamp(
      Number.isFinite(requestedDuration) ? requestedDuration : 400,
      FRAME_DURATION_MIN_MS,
      FRAME_DURATION_MAX_MS,
    );
    const instantFrame = shouldSnapToTimeline || requestedDuration <= 0;
    const chargingSkill =
      skillChargeRef.current && !instantFrame ? getChargingSkill(previous, snapshot) : 0;
    const chargeMs = chargingSkill ? SKILL_CHARGE_MS[chargingSkill] : 0;
    // Win back earlier charge pauses on ordinary frames, a little at a time.
    const catchUpMs =
      instantFrame || chargingSkill
        ? 0
        : Math.min(chargeDebtRef.current, serverDuration * CHARGE_CATCH_UP_SHARE);
    chargeDebtRef.current = instantFrame
      ? 0
      : Math.max(0, chargeDebtRef.current - catchUpMs) + chargeMs;
    const baseDuration = Math.max(FRAME_DURATION_MIN_MS, serverDuration - catchUpMs);
    const castSkill = skillChargeRef.current && !instantFrame ? skillOf(snapshot) : 0;
    const jitterBuffer = instantFrame
      ? 0
      : // TD4: the network is no faster at x2: the buffer keeps its length on the phone's clock.
        clamp(
          baseDuration * 0.3,
          FRAME_JITTER_BUFFER_MIN_MS * Math.max(1, clockRef.current.rate),
          FRAME_JITTER_BUFFER_MAX_MS * Math.max(1, clockRef.current.rate),
        );
    previousRef.current = shouldSnapToTimeline
      ? snapshot
      : isKickoffReset(previous, snapshot)
        ? atKickoffSpot(snapshot)
        : previous;
    nextRef.current = snapshot;
    durationRef.current = instantFrame ? 16 : baseDuration + jitterBuffer;
    playerMotionDurationRef.current = instantFrame ? 0 : durationRef.current;
    promotionLeadRef.current = requiresFullMotionCompletion(snapshot) ? 0 : jitterBuffer;
    const promotionDuration = Math.max(120, durationRef.current - promotionLeadRef.current);
    ballDurationRef.current = instantFrame
      ? 16
      : isRunOnFlightSnapshot(snapshot) || snapshot.highlight?.contact
        ? // logic.md 25.23: a pass or a rebound flies on into the next frame, so it
          // keeps moving through the jitter buffer instead of waiting at its end.
          durationRef.current
        : isBallFlightSnapshot(snapshot) || isLightningDribbleSnapshot(snapshot)
        ? promotionDuration
        : Math.max(
            120,
            Math.min(durationRef.current, getBallAnimationDuration(snapshot, durationRef.current)),
          );
    startRef.current = readMotionClock(clockRef.current, performance.now());
    // logic.md 21.4 TD11, TD12: the ball waits for the leg, or for the look up.
    const ballFrom = previousRef.current?.ball ?? snapshot.ball;
    const cue = instantFrame || chargingSkill ? null : getPlayCue(snapshot, ballFrom);
    const cueLeadMs = getCueLeadMs(cue, Math.min(promotionDuration, ballDurationRef.current));
    // logic.md 25.51 CB3, CB10: a landed clearance hops on, and the ball's height
    // runs on from where the last frame left it instead of jumping.
    const height = heightRef.current;
    const hopPeak = instantFrame ? 0 : getFirstHopPeak(snapshot);
    if (hopPeak > 0 || instantFrame || !isRollingOnSnapshot(snapshot)) {
      height.hopPeak = hopPeak;
      height.hopSince = null;
    } else if (height.hopSince === null) {
      height.hopSince = startRef.current;
    }
    if (instantFrame) wakeRef.current = [];
    const aerial = snapshot.highlight?.aerial;
    if (instantFrame) {
      jumpRef.current = null;
    } else if (aerial?.playerIds.length && !snapshot.ball.ownerPlayerId) {
      jumpRef.current = {
        playerIds: aerial.playerIds,
        peakAt: startRef.current + chargeMs + promotionDuration + JUMP_PEAK_AFTER_MS,
      };
    }
    const heightBlendMs = previousRef.current?.highlight?.aerial ? AERIAL_BLEND_MS : HEIGHT_BLEND_MS;
    const hopHeight = (at: number) =>
      height.hopSince === null ? 0 : getBounceHeight(height.hopPeak, at - height.hopSince);
    height.offset = instantFrame
      ? 0
      : Number((previousRef.current as RenderedMatchSnapshot | null)?.ball.height ?? 0) -
        Number(interpolateSnapshot(previousRef.current, snapshot, 0, 0, durationRef.current).ball.height ?? 0) -
        hopHeight(startRef.current);
    const withDrawnHeight = (frame: RenderedMatchSnapshot, sinceMs: number, at: number) => {
      const drawn =
        Number(frame.ball.height ?? 0) +
        hopHeight(at) +
        height.offset * Math.max(0, 1 - sinceMs / heightBlendMs);
      const posed = (players: MatchPitchPlayer[]) =>
        withPlayCue(
          withAerialJump(players, jumpRef.current, at),
          snapshot,
          cue,
          ballFrom,
          sinceMs,
          cueLeadMs,
        );
      return {
        ...frame,
        ball: { ...frame.ball, height: Math.max(0, drawn) },
        homePlayers: posed(frame.homePlayers),
        awayPlayers: posed(frame.awayPlayers),
      };
    };
    let didAcknowledgeTick = false;
    const acknowledgeTick = () => {
      if (didAcknowledgeTick) return;
      didAcknowledgeTick = true;
      onTickCompleteRef.current?.(snapshot);
    };
    /** For a screen that is not drawn (a tab in the background): the frame still ends on time. */
    const armPromotionTimer = () => {
      if (promotionTimerRef.current !== null) clearTimeout(promotionTimerRef.current);
      promotionTimerRef.current = null;
      const clock = clockRef.current;
      if (didAcknowledgeTick || clock.rate <= 0) return;
      const played = readMotionClock(clock, performance.now()) - startRef.current;
      promotionTimerRef.current = setTimeout(
        acknowledgeTick,
        Math.max(16, (promotionDuration + chargeMs - played) / clock.rate + 32),
      );
    };
    armPromotionTimer();

    /**
     * The ball's clock in this frame (logic.md 25.9 T10, T12; 25.40 GK3): set-up
     * frames end with a hold, a set kick opens with the run-up, a skill shot
     * with its charge.
     */
    const getFrameBallClock = (next: MatchSnapshot) => {
      const holdMs = Number(next.highlight?.restartHoldMs ?? 0);
      const frameMs = Number(next.durationMs ?? 0);
      // logic.md 25.39 OF3, 25.55: an offside or foul frame is played up to the whistle, then everybody stands.
      const whistleShare = getWhistleShare(next);
      const runShare =
        whistleShare > 0
          ? whistleShare
          : holdMs > 0 && frameMs > holdMs
            ? (frameMs - holdMs) / frameMs
            : 1;
      const runUpMs = Math.min(Number(next.highlight?.runUpMs ?? 0), durationRef.current * 0.6);
      const clock: BallClock =
        runUpMs > 0
          ? {
              startMs: chargeMs + runUpMs,
              leadMs: runUpMs,
              durationMs: Math.max(
                120,
                Math.min(ballDurationRef.current, durationRef.current - runUpMs),
              ),
            }
          : cueLeadMs > 0
            ? {
                startMs: chargeMs + cueLeadMs,
                leadMs: cueLeadMs,
                durationMs: Math.max(120, ballDurationRef.current * runShare - cueLeadMs),
              }
            : { startMs: chargeMs, durationMs: ballDurationRef.current * runShare };
      return { runShare, runUpMs, clock, whistleShare };
    };

    /** Draws again at the next animation frame; not while the match is held (TD4). */
    const drawAgain = () => {
      frameRef.current = clockRef.current.rate > 0 ? requestAnimationFrame(animate) : null;
    };
    let isPlayedOut = false;

    const animate = (wall: number) => {
      const now = readMotionClock(clockRef.current, wall);
      const next = nextRef.current;
      if (!next) {
        return;
      }
      const { runShare, runUpMs, clock: ballClock, whistleShare } = getFrameBallClock(next);

      // rAF time can be a little earlier than the start stamp taken above.
      const sinceStart = Math.max(0, now - startRef.current);
      if (chargingSkill && sinceStart < chargeMs) {
        // Charge: everyone holds where the last frame left them.
        const held = interpolateSnapshot(
          previousRef.current,
          next,
          0,
          0,
          playerMotionDurationRef.current,
          ballClock,
        );
        onProgressRef.current?.(next, { elapsedMs: sinceStart, frame: 0, ball: 0, ballAt: held.ball });
        setRendered(
          withSkillCast(withDrawnHeight(held, 0, now), next, chargingSkill, 'charge', sinceStart / chargeMs),
        );
        drawAgain();
        return;
      }

      const elapsed = sinceStart - chargeMs;
      // Set-up frames end with a pause (restartHoldMs): players get to their
      // places first, then stand still until the whistle (logic.md 25.9 T10).
      const playerProgress = Math.min(1, elapsed / (durationRef.current * runShare));
      // T12: a set kick opens with the taker's run-up; the ball waits on the spot.
      const ballProgress = Math.min(
        1,
        Math.max(0, sinceStart - ballClock.startMs) / ballClock.durationMs,
      );
      const moved = withBallTrail(
        keepBallAtCarrierFeet(
          withRestartRunUp(
            interpolateSnapshot(
              previousRef.current,
              next,
              playerProgress,
              ballProgress,
              playerMotionDurationRef.current,
              ballClock,
            ),
            previousRef.current,
            next,
            elapsed,
            runUpMs,
            durationRef.current,
          ),
          previousRef.current,
          next,
          carrierBallRef.current,
          now,
          playerProgress,
        ),
        next,
        trailRef.current,
        now,
      );
      const drawn = withBallWake(
        withDrawnHeight(moved, elapsed, now),
        next,
        wakeRef.current,
        playerProgress,
        now,
      );
      const frameProgress = Math.min(1, elapsed / durationRef.current);
      const frame: RenderedMatchSnapshot = {
        ...(castSkill && SKILL_CHARGE_MS[castSkill]
          ? withSkillCast(drawn, next, castSkill, 'release', ballProgress)
          : drawn),
        frameProgress,
      };
      lastRenderedRef.current = frame;
      onProgressRef.current?.(next, {
        elapsedMs: sinceStart,
        frame: frameProgress,
        ball: ballProgress,
        ballAt: frame.ball,
      });
      setRendered(frame);

      const promotionTime = Math.max(0, durationRef.current - promotionLeadRef.current);
      if (!didAcknowledgeTick && elapsed >= promotionTime) {
        acknowledgeTick();
      }

      // 25.55: after the whistle the frame is held to its end; the next one does not cut the stop short.
      if (playerProgress < 1 || (whistleShare > 0 && !didAcknowledgeTick)) {
        drawAgain();
      } else {
        frameRef.current = null;
        isPlayedOut = true;
        if (!didAcknowledgeTick) {
          acknowledgeTick();
        }
      }
    };

    if (frameRef.current) {
      cancelAnimationFrame(frameRef.current);
    }
    frameRef.current = requestAnimationFrame(animate);
    retimeRef.current = () => {
      armPromotionTimer();
      if (!isPlayedOut && frameRef.current === null) drawAgain();
    };

    return () => {
      retimeRef.current = null;
      if (frameRef.current) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
      if (promotionTimerRef.current !== null) {
        clearTimeout(promotionTimerRef.current);
        promotionTimerRef.current = null;
      }
    };
  }, [snapshot]);

  return rendered ?? snapshot;
}
