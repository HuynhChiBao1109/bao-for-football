import { EMatchEvent } from "../enums";
import { distanceToGoalMeters, isInPenaltyArea, metersBetween, PITCH } from "../match-pitch.util";
import { MatchRenderPlayer, MatchSnapshot } from "../match-simulation.util";
import { toMatchRole } from "../match-roles.util";

/**
 * logic.md 25.58: how a match is attacked, from the public snapshot stream only
 * (both sides together). A frame's decision belongs to the carrier as he stood
 * in the previous snapshot; "metres" are pitch metres, "units" the 0-100 pitch.
 *
 * Definitions:
 * - possession (28.1 "lượt cầm bóng"): an unbroken run of carrier decisions of
 *   one side. The other side deciding or being the one in possession, or play
 *   being stopped (foul, offside, goal, ball out, half), ends it.
 * - wide frame (25.34 "tiền đạo có bóng ở biên"): a W, AM or ST has the ball at
 *   the end of the frame, 20 units or more off the centre line, in the other
 *   half. `cmNear`: a CM or DM team mate within 15 m of him.
 * - wide final third (25.50 "cánh có bóng ở 1/3 cuối"): a W has it there, 31
 *   units or less from the goal line. `nearPost`: an ST (an AM without one on
 *   the pitch) within 8 m of the near post area (4.4 m to the ball's side of
 *   the middle, 7.4 m out).
 * - box split (25.58): of every cross played, which of the four places are taken
 *   when it arrives: near post and far post (up to 11 m out, from 2 m to 12 m to
 *   that side), penalty spot (middle 8 m, 6 to 14 m out), edge (14 to 23 m out,
 *   middle 24 m). One man fills one place. The same is counted on every frame
 *   in which a W or FB has the ball wide within 25 units of the goal line.
 * - cut-back (25.33): a pass played in the style `cut_back`.
 * - one-touch pass: a pass in the style `one_touch`, or any pass by a man whose
 *   team mate's pass reached him in the previous frame (`firstTouchPasses`).
 * - keeping it: a `hold` or `wait` decision, or a carry that gains less than
 *   1 m towards goal.
 */

const WIDE_OFFSET_UNITS = 20;
const SUPPORT_METERS = 15;
const FINAL_THIRD_UNITS = 31;
const NEAR_POST_METERS = 8;
const LONG_BALL_METERS = 28;
const X_METERS = PITCH.widthMeters / PITCH.coordinateMax;
const Y_METERS = PITCH.lengthMeters / PITCH.coordinateMax;

type Side = "home" | "away";

const STOPPED_EVENTS = new Set<EMatchEvent | null>([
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

export type SimAttackMetrics = {
  possessions: number;
  possessionDecisions: number;
  possessionPasses: number;
  /** Possessions that start in the own half, and how far they get. */
  ownHalfPossessions: number;
  ownHalfToFinalThird: number;
  possessionsInBox: number;
  possessionsWithShot: number;
  /**
   * Decisions inside the real penalty area (16.5 m from the goal line, 40.3 m
   * wide). `decisionsInBox` of sim-metrics measures from y = 0 / 100, 4.2 m
   * behind the goal line: it stops about 12 m out.
   */
  penaltyAreaDecisions: number;
  passDecisions: number;
  carryDecisions: number;
  keepDecisions: number;
  /** Carrier decisions under close pressure (an opponent within 4 m) and the passes among them. */
  pressedDecisions: number;
  pressedKeeps: number;
  wideFrames: number;
  wideFramesCmNear: number;
  /** The same for sides with two or more central midfielders on the pitch. */
  wideFramesTwoCms: number;
  wideFramesTwoCmsNear: number;
  wideReceptions: number;
  wideReceptionsCmNear: number;
  wingerFinalThirdFrames: number;
  nearPostFrames: number;
  boxFrames: number;
  boxFramesPlaces: number;
  crosses: number;
  crossPlaces: number;
  crossNearPost: number;
  crossFarPost: number;
  crossSpot: number;
  crossEdge: number;
  crossThreePlaces: number;
  bylineEntries: number;
  cutBacks: number;
  cutBacksCompleted: number;
  cutBackShots: number;
  oneTouchPasses: number;
  oneTouchCompleted: number;
  firstTouchPasses: number;
  /** Guards for what the user complained about (issue.md). */
  ownHalfLongBalls: number;
  ownHalfPasses: number;
  openAheadDecisions: number;
  openAheadPasses: number;
  openAheadSidePasses: number;
  closeDecisions: number;
  closeShots: number;
  closePasses: number;
  outfieldFrames: number;
  fastRunners: number;
  /** Open-play shots chosen by the carrier. */
  openPlayShots: number;
  openPlayShotsOutside: number;
  strikerShots: number;
  strikerShotMeters: number;
  strikerShotsInBox: number;
};

function emptyMetrics(): SimAttackMetrics {
  return {
    possessions: 0,
    possessionDecisions: 0,
    possessionPasses: 0,
    ownHalfPossessions: 0,
    ownHalfToFinalThird: 0,
    possessionsInBox: 0,
    possessionsWithShot: 0,
    penaltyAreaDecisions: 0,
    passDecisions: 0,
    carryDecisions: 0,
    keepDecisions: 0,
    pressedDecisions: 0,
    pressedKeeps: 0,
    wideFrames: 0,
    wideFramesCmNear: 0,
    wideFramesTwoCms: 0,
    wideFramesTwoCmsNear: 0,
    wideReceptions: 0,
    wideReceptionsCmNear: 0,
    wingerFinalThirdFrames: 0,
    nearPostFrames: 0,
    boxFrames: 0,
    boxFramesPlaces: 0,
    crosses: 0,
    crossPlaces: 0,
    crossNearPost: 0,
    crossFarPost: 0,
    crossSpot: 0,
    crossEdge: 0,
    crossThreePlaces: 0,
    bylineEntries: 0,
    cutBacks: 0,
    cutBacksCompleted: 0,
    cutBackShots: 0,
    oneTouchPasses: 0,
    oneTouchCompleted: 0,
    firstTouchPasses: 0,
    ownHalfLongBalls: 0,
    ownHalfPasses: 0,
    openAheadDecisions: 0,
    openAheadPasses: 0,
    openAheadSidePasses: 0,
    closeDecisions: 0,
    closeShots: 0,
    closePasses: 0,
    outfieldFrames: 0,
    fastRunners: 0,
    openPlayShots: 0,
    openPlayShotsOutside: 0,
    strikerShots: 0,
    strikerShotMeters: 0,
    strikerShotsInBox: 0,
  };
}

function playersOf(snapshot: MatchSnapshot, side: Side): MatchRenderPlayer[] {
  return (side === "home" ? snapshot.homePlayers : snapshot.awayPlayers) ?? [];
}

function findPlayer(snapshot: MatchSnapshot, id: number | null | undefined) {
  if (id == null) return undefined;
  return (
    playersOf(snapshot, "home").find((player) => player.userPlayerId === id) ??
    playersOf(snapshot, "away").find((player) => player.userPlayerId === id)
  );
}

/** Units from the goal line `side` attacks. */
function depthUnits(point: { y: number }, side: Side) {
  return Math.abs(point.y - PITCH.attackingGoalLineY[side]);
}

export type BoxPlace = "nearPost" | "farPost" | "spot" | "edge";

/** Which of the four places are taken; each man takes the one place he is in (they do not overlap). */
export function getBoxPlacesTaken(
  attackers: { x: number; y: number }[],
  side: Side,
  ballFlank: -1 | 1,
): Set<BoxPlace> {
  const taken = new Set<BoxPlace>();
  attackers.forEach((player) => {
    const out = depthUnits(player, side) * Y_METERS;
    const across = (player.x - 50) * ballFlank * X_METERS;
    if (out <= 11 && across >= 2 && across <= 12) taken.add("nearPost");
    else if (out <= 11 && across <= -2 && across >= -12) taken.add("farPost");
    else if (out >= 6 && out < 14 && Math.abs(across) <= 8) taken.add("spot");
    else if (out >= 14 && out <= 23 && Math.abs(across) <= 12) taken.add("edge");
  });
  return taken;
}

/** The first man on the ball after the pass of this frame is a team mate. */
function isPassKept(timeline: MatchSnapshot[], index: number, side: Side) {
  for (let next = index; next <= index + 3; next += 1) {
    const frame = timeline[next];
    if (!frame || frame.possession !== side) return false;
    if (findPlayer(frame, frame.ball.ownerPlayerId)?.side === side) return true;
    if (next > index && frame.tactical?.attackingDecision) return true;
  }
  return false;
}

/** The same side shoots within three frames of this one. */
function isShotNext(timeline: MatchSnapshot[], index: number) {
  return [1, 2, 3].some(
    (step) => timeline[index + step]?.tactical?.attackingDecision?.kind === "shoot",
  );
}

export function computeAttackMetrics(timeline: MatchSnapshot[]): SimAttackMetrics {
  const result = emptyMetrics();
  let current: {
    side: Side;
    inBox: boolean;
    shot: boolean;
    ownHalf: boolean;
    finalThird: boolean;
  } | null = null;
  const close = () => {
    if (!current) return;
    if (current.inBox) result.possessionsInBox += 1;
    if (current.shot) result.possessionsWithShot += 1;
    if (current.ownHalf && current.finalThird) result.ownHalfToFinalThird += 1;
    current = null;
  };

  timeline.forEach((snapshot, index) => {
    const previous = index > 0 ? timeline[index - 1] : null;
    if (!previous) return;
    const event = snapshot.highlight?.event ?? null;
    if (snapshot.matchStep !== "play" || STOPPED_EVENTS.has(previous.highlight?.event ?? null)) close();

    const decision = snapshot.tactical?.attackingDecision;
    const actor = decision ? findPlayer(previous, decision.actorPlayerId) : undefined;
    if (decision && actor) {
      const side = actor.side as Side;
      if (current && current.side !== side) close();
      const depth = depthUnits(actor, side);
      if (!current) {
        current = {
          side,
          inBox: false,
          shot: false,
          ownHalf: depth > 46,
          finalThird: false,
        };
        result.possessions += 1;
        if (depth > 46) result.ownHalfPossessions += 1;
      }
      result.possessionDecisions += 1;
      if (isInPenaltyArea(actor, side)) {
        current.inBox = true;
        result.penaltyAreaDecisions += 1;
      }
      if (depth <= FINAL_THIRD_UNITS) current.finalThird = true;
      if (decision.kind === "shoot") current.shot = true;

      const opponents = playersOf(previous, side === "home" ? "away" : "home").filter(
        (player) => toMatchRole(player.role) !== "GK",
      );
      const after = findPlayer(snapshot, actor.userPlayerId);
      const forward = side === "home" ? -1 : 1;
      const isPass = decision.kind === "pass";
      const gained = after ? (after.y - actor.y) * forward * Y_METERS : 0;
      const isKeep =
        decision.kind === "hold" ||
        decision.kind === "wait" ||
        (decision.kind === "carry_ball" && gained < 1);
      if (isPass) result.passDecisions += 1;
      if (isPass) result.possessionPasses += 1;
      if (decision.kind === "carry_ball" || decision.kind === "dribble") result.carryDecisions += 1;
      if (isKeep) result.keepDecisions += 1;
      if (opponents.some((opponent) => metersBetween(opponent, actor) <= 4)) {
        result.pressedDecisions += 1;
        if (isKeep) result.pressedKeeps += 1;
      }

      const meters = distanceToGoalMeters(actor, side);
      if (meters <= 16.5) {
        result.closeDecisions += 1;
        if (decision.kind === "shoot") result.closeShots += 1;
        if (isPass) result.closePasses += 1;
      }
      // 25.35: nobody within 12 m ahead, 6 m to each side; not in the own third.
      const isOpenAhead =
        toMatchRole(actor.role) !== "GK" &&
        depth <= 61 &&
        depth > 8 &&
        !opponents.some((opponent) => {
          const ahead = (opponent.y - actor.y) * forward * Y_METERS;
          return ahead > 0 && ahead <= 12 && Math.abs(opponent.x - actor.x) * X_METERS <= 6;
        });
      const receiver = isPass ? findPlayer(previous, decision.receiverId) : undefined;
      if (isOpenAhead) {
        result.openAheadDecisions += 1;
        if (isPass) {
          result.openAheadPasses += 1;
          if (receiver && (receiver.y - actor.y) * forward * Y_METERS < 3) result.openAheadSidePasses += 1;
        }
      }
      if (isPass && depth > 46) {
        result.ownHalfPasses += 1;
        const from = { x: snapshot.ball.fromX ?? actor.x, y: snapshot.ball.fromY ?? actor.y };
        if (metersBetween(from, snapshot.ball) >= LONG_BALL_METERS) result.ownHalfLongBalls += 1;
      }
      if (isPass) {
        const kept = isPassKept(timeline, index, side);
        if (decision.passStyle === "cut_back") {
          result.cutBacks += 1;
          if (kept) result.cutBacksCompleted += 1;
          if (kept && isShotNext(timeline, index)) result.cutBackShots += 1;
        }
        if (decision.passStyle === "one_touch") {
          result.oneTouchPasses += 1;
          if (kept) result.oneTouchCompleted += 1;
        }
        if (
          previous.highlight?.event === EMatchEvent.PASS &&
          previous.highlight.teamSide === side &&
          previous.highlight.actorPlayerId !== actor.userPlayerId
        ) {
          result.firstTouchPasses += 1;
        }
        if (decision.passStyle === "cross") {
          result.crosses += 1;
          const taken = getBoxPlacesTaken(
            playersOf(snapshot, side).filter(
              (player) =>
                player.userPlayerId !== actor.userPlayerId && toMatchRole(player.role) !== "GK",
            ),
            side,
            actor.x < 50 ? -1 : 1,
          );
          result.crossPlaces += taken.size;
          if (taken.size >= 3) result.crossThreePlaces += 1;
          if (taken.has("nearPost")) result.crossNearPost += 1;
          if (taken.has("farPost")) result.crossFarPost += 1;
          if (taken.has("spot")) result.crossSpot += 1;
          if (taken.has("edge")) result.crossEdge += 1;
        }
      }
      if (decision.kind === "shoot") {
        result.openPlayShots += 1;
        if (!isInPenaltyArea(actor, side)) result.openPlayShotsOutside += 1;
        if (toMatchRole(actor.role) === "ST") {
          result.strikerShots += 1;
          result.strikerShotMeters += meters;
          if (isInPenaltyArea(actor, side)) result.strikerShotsInBox += 1;
        }
      }
    } else if (current && snapshot.possession !== (current as { side: Side }).side) {
      close();
    }

    if (snapshot.matchStep !== "play" || STOPPED_EVENTS.has(event)) return;
    const owner = findPlayer(snapshot, snapshot.ball.ownerPlayerId);
    const outfield = [...playersOf(snapshot, "home"), ...playersOf(snapshot, "away")].filter(
      (player) => toMatchRole(player.role) !== "GK",
    );
    result.outfieldFrames += outfield.length;
    result.fastRunners += outfield.filter((player) => player.fastRun).length;
    if (!owner) return;
    const side = owner.side as Side;
    const role = toMatchRole(owner.role);
    const mates = playersOf(snapshot, side).filter(
      (player) => player.userPlayerId !== owner.userPlayerId && toMatchRole(player.role) !== "GK",
    );
    const offCentre = Math.abs(owner.x - 50);
    const flank: -1 | 1 = owner.x < 50 ? -1 : 1;
    const ownerDepth = depthUnits(owner, side);
    const isNew = previous.ball.ownerPlayerId !== owner.userPlayerId;
    if (["W", "AM", "ST"].includes(role) && offCentre >= WIDE_OFFSET_UNITS && ownerDepth <= 46) {
      const near = mates.some(
        (player) =>
          ["CM", "DM"].includes(toMatchRole(player.role)) && metersBetween(player, owner) <= SUPPORT_METERS,
      );
      result.wideFrames += 1;
      if (near) result.wideFramesCmNear += 1;
      const centralMidfielders = mates.filter((player) =>
        ["CM", "DM"].includes(toMatchRole(player.role)),
      ).length;
      if (centralMidfielders >= 2) {
        result.wideFramesTwoCms += 1;
        if (near) result.wideFramesTwoCmsNear += 1;
      }
      if (isNew) {
        result.wideReceptions += 1;
        if (near) result.wideReceptionsCmNear += 1;
      }
    }
    if (offCentre >= WIDE_OFFSET_UNITS && role === "W" && ownerDepth <= FINAL_THIRD_UNITS) {
      result.wingerFinalThirdFrames += 1;
      const strikers = mates.filter((player) => toMatchRole(player.role) === "ST");
      const posts = strikers.length
        ? strikers
        : mates.filter((player) => toMatchRole(player.role) === "AM");
      const post = {
        x: 50 + flank * 6.5,
        y: PITCH.attackingGoalLineY[side] + (side === "home" ? 7 : -7),
      };
      if (posts.some((player) => metersBetween(player, post) <= NEAR_POST_METERS)) {
        result.nearPostFrames += 1;
      }
    }
    if (offCentre >= WIDE_OFFSET_UNITS && ["W", "FB"].includes(role) && ownerDepth <= 25) {
      result.boxFrames += 1;
      result.boxFramesPlaces += getBoxPlacesTaken(mates, side, flank).size;
    }
    // 25.33: down to the byline out wide (12 units or less from it).
    const before = findPlayer(previous, owner.userPlayerId);
    if (
      offCentre >= 14 &&
      ownerDepth <= 12 &&
      !(before && previous.ball.ownerPlayerId === owner.userPlayerId && depthUnits(before, side) <= 12)
    ) {
      result.bylineEntries += 1;
    }
  });
  close();
  return result;
}

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

function share(part: number, whole: number) {
  return whole > 0 ? part / whole : 0;
}

/** Rows of the report: totals over the batch turned into per-match numbers and rates. */
export function buildAttackReport(list: SimAttackMetrics[]): Record<string, number> {
  const count = Math.max(1, list.length);
  const total = emptyMetrics();
  list.forEach((item) =>
    (Object.keys(total) as (keyof SimAttackMetrics)[]).forEach((key) => {
      total[key] += item[key] ?? 0;
    }),
  );
  const perMatch = (value: number) => value / count;
  const rows: Record<string, number> = {
    possessions: perMatch(total.possessions),
    decisionsPerPossession: share(total.possessionDecisions, total.possessions),
    passesPerPossession: share(total.possessionPasses, total.possessions),
    possessionsInBoxShare: share(total.possessionsInBox, total.possessions),
    possessionsWithShotShare: share(total.possessionsWithShot, total.possessions),
    ownHalfToFinalThirdShare: share(total.ownHalfToFinalThird, total.ownHalfPossessions),
    penaltyAreaDecisions: perMatch(total.penaltyAreaDecisions),
    passDecisions: perMatch(total.passDecisions),
    carryDecisions: perMatch(total.carryDecisions),
    keepDecisions: perMatch(total.keepDecisions),
    pressedKeepShare: share(total.pressedKeeps, total.pressedDecisions),
    wideCmWithin15m: share(total.wideFramesCmNear, total.wideFrames),
    wideCmWithin15mTwoCms: share(total.wideFramesTwoCmsNear, total.wideFramesTwoCms),
    wideReceptionCmWithin15m: share(total.wideReceptionsCmNear, total.wideReceptions),
    nearPostStriker: share(total.nearPostFrames, total.wingerFinalThirdFrames),
    wideFinalPlacesTaken: share(total.boxFramesPlaces, total.boxFrames),
    crosses: perMatch(total.crosses),
    crossPlacesTaken: share(total.crossPlaces, total.crosses),
    crossThreePlaces: share(total.crossThreePlaces, total.crosses),
    crossNearPost: share(total.crossNearPost, total.crosses),
    crossSpot: share(total.crossSpot, total.crosses),
    crossFarPost: share(total.crossFarPost, total.crosses),
    crossEdge: share(total.crossEdge, total.crosses),
    bylineEntries: perMatch(total.bylineEntries),
    cutBacks: perMatch(total.cutBacks),
    cutBackCompletion: share(total.cutBacksCompleted, total.cutBacks),
    cutBackShotShare: share(total.cutBackShots, total.cutBacks),
    oneTouchPasses: perMatch(total.oneTouchPasses),
    oneTouchCompletion: share(total.oneTouchCompleted, total.oneTouchPasses),
    firstTouchPasses: perMatch(total.firstTouchPasses),
    ownHalfLongBallShare: share(total.ownHalfLongBalls, total.ownHalfPasses),
    openAheadPassShare: share(total.openAheadPasses, total.openAheadDecisions),
    openAheadSidePassShare: share(total.openAheadSidePasses, total.openAheadDecisions),
    closeShotShare: share(total.closeShots, total.closeDecisions),
    closePassShare: share(total.closePasses, total.closeDecisions),
    fastRunnerShare: share(total.fastRunners, total.outfieldFrames),
    openPlayShots: perMatch(total.openPlayShots),
    openPlayShotsOutsideShare: share(total.openPlayShotsOutside, total.openPlayShots),
    strikerOpenPlayShots: perMatch(total.strikerShots),
    strikerOpenPlayMeters: share(total.strikerShotMeters, total.strikerShots),
    strikerShotsInBoxShare: share(total.strikerShotsInBox, total.strikerShots),
  };
  return Object.fromEntries(
    Object.entries(rows).map(([key, value]) => [key, Math.round(value * 1000) / 1000]),
  );
}
