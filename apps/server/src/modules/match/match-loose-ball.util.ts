/**
 * Loose-ball and aerial-drop contests, receive touch and first-touch play.
 * Split out of match-simulation.util.ts (plan.md Phase 4.2); that file re-exports the public names.
 */
import { EPlayerSkill } from "src/modules/player/enum/player-skill.enum";
import {
  resolveAttackAwareness,
  resolveDefenseAwareness,
} from "src/modules/player/player-stats.util";
import { EMatchEvent } from "./enums";
import { isLoftedPassStyle } from "./match-pass-interception.util";
import { evaluateShotAngle } from "./match-shot.util";
import { resolveAerialDuelAtDrop, type AerialDuelPlayer } from "./match-aerial-duel.util";
import {
  HEADER_INTENT_BALANCE,
  findHeaderMate,
  getHeaderPassChance,
  getJumpGap,
} from "./match-aerial-meet.util";
import { metersBetween } from "./match-ball-flight.util";
import { getDroppingBallTouchFailChance } from "./match-lofted-pass.util";
import {
  getTankReceiveStealChance,
  TANK_RECEIVE_BALANCE,
  getSkillLabel,
  TrajectoryPoint,
} from "./match-skills.util";
import {
  BALL_RACE_BALANCE,
  getDepthFromOwnGoal,
  isInGoalZone,
  type RaceArrival,
  type RaceOutcome,
  rankArrivals,
  resolveBallRace,
} from "./match-ball-race.util";
import {
  CHALLENGE_BALANCE,
  findReceptionChallenger,
  getLooseBallFoulChance,
  isInOwnPenaltyArea,
} from "./match-challenge.util";
import {
  getOneTouchChanceBonus,
  getOneTouchGoalShare,
  getOneTouchMateShare,
  getOneTouchSkill,
  hasOpenRun,
} from "./match-one-touch.util";
import { createIdleTackleState } from "./match-tackle.util";
import {
  DOGSO_BALANCE,
  getCoveringPositions,
  getDogsoCard,
  getDogsoRestraint,
  getGoalChanceClarity,
} from "./match-dogso.util";
import {
  type MatchOutcomeCode,
  resolveClearanceTarget,
  resolveHeavyTouch,
} from "./match-rebound.util";
import type {
  Side,
  PassStyle,
  BallTouch,
  LooseBallState,
  AerialDrop,
  PassCredit,
  PendingOffside,
  MatchSnapshot,
  InternalLineupPlayer,
  PositionState,
} from "./match-types";
import { createDeterministicSkillRandom } from "./match-random.util";
import {
  oppositeSide,
  getPlayerPosition,
  distance,
  pitchDistanceMeters,
  distanceToAttackingGoal,
  normalizeRole,
  attackDirection,
  lerp,
  clamp,
} from "./match-geometry.util";
import { TANK_CHARGE_BALANCE } from "./match-tank-charge.util";
import { consumeSkillCharge, getChargedSkill } from "./match-player.util";
import type { FoulSituation } from "./match-advantage.util";
import { LOOSE_BALL_BALANCE, advanceLooseBallWithSpeed, toRacePlayers } from "./match-ball.util";
import { planAwayAtDrop, planKnockDown } from "./match-clearance-flight.util";
import { getCornerDefensiveAerialRating } from "./match-setpiece-setup.util";
import {
  AERIAL_LANDING_BALANCE,
  LOFTED_SHORT_OF_BALL_METERS,
  getAlongFlightMeters,
  getKnockDownSpot,
} from "./match-pass-flight.util";
import { EAGLE_EYE_BALANCE } from "./match-pass.util";

type LooseBallContest = {
  sourceEvent: EMatchEvent;
  loose: LooseBallState;
  ball: TrajectoryPoint;
  /** logic.md 25.37 LB3: the first touch (25.25), applied where he meets the ball. */
  touchOffset?: TrajectoryPoint;
  winner: InternalLineupPlayer | null;
  /** Nearest opponent of the winner, or the earliest player when nobody is there yet. */
  rival: InternalLineupPlayer | null;
  outcome: Extract<
    MatchOutcomeCode,
    "B7" | "B8" | "B9" | "P10" | "AD4" | "AD5" | "AD7" | "A3" | "A4"
  >;
  lastTouchSide: Side;
  /** In front of goal there is no time to control it: shoot or clear at once. */
  playsFirstTime: boolean;
  /** logic.md 25.57 TC7: he won it in the air in front of goal and heads it at goal. */
  headsAtGoal?: boolean;
  /** logic.md 25.21: an aerial duel names both players. */
  label?: string;
  /** AD6: the duel ended in a foul (logic.md 30 BL5: so can a 50/50 on the ground, with a card). */
  foul?: {
    offender: InternalLineupPlayer;
    fouled: InternalLineupPlayer;
    card?: "yellow" | "red" | null;
    /** logic.md 25.52: what the offender had before, how the man was fouled and what it stopped. */
    previousCard: "yellow" | "red" | null;
    situation: FoulSituation;
    clarity?: number;
  };
  /** AD16: a header away or on travels for longer than a scramble. */
  durationMs?: number;
  /** logic.md 25.51 CB6: who heads it, where and when. */
  ballTouch?: BallTouch;
  /** AD16: the pass was played as completed, the defender won it in the air. */
  passCredit?: PassCredit;
  /** logic.md 8.5 TT3: the receiver a Tank Tackle hits, and where it knocks the ball (units). */
  tankVictim?: InternalLineupPlayer;
  tankKnock?: TrajectoryPoint;
  /** logic.md 8.5 TT2: the contest was a Tank Tackle on the receiver. */
  skill?: EPlayerSkill | null;
  /**
   * logic.md 25.39 OF3: the player a pending offside waits for is the first to
   * play this ball. The whistle goes at his touch; nothing else of the contest
   * (Tank Tackle, heavy touch, first-time play) happens.
   */
  offside?: { offender: InternalLineupPlayer; pending: PendingOffside };
};

/**
 * logic.md 25.21 AD16: the aerial duel where a lofted ball drops, decided from
 * where the flight frame really left everybody (after AD13's runs), so the
 * player who wins it is at the ball on screen.
 */
function resolveAerialDropContest(input: {
  latestTick: MatchSnapshot;
  event: EMatchEvent;
  drop: AerialDrop;
  /** The passing side. */
  side: Side;
  findPlayer: (id: number) => InternalLineupPlayer | null;
  players: InternalLineupPlayer[];
  random: () => number;
  /** Where everybody is now that the ball comes down. */
  positions: PositionState;
}): LooseBallContest | null {
  const receiver = input.findPlayer(Number(input.latestTick.highlight?.secondaryPlayerId));
  if (!receiver || receiver.side !== input.side) return null;
  const landing = { x: input.latestTick.ball.x, y: input.latestTick.ball.y };
  const toDuelPlayer = (player: InternalLineupPlayer): AerialDuelPlayer => {
    const state = input.positions.players.get(player.userPlayerId);
    const stats = player.raw.stats;
    return {
      id: player.userPlayerId,
      position: getPlayerPosition(input.positions, player),
      velocity: { x: Number(state?.vx ?? 0), y: Number(state?.vy ?? 0) },
      speed: stats.speed,
      acceleration: stats.acceleration,
      heading: stats.heading,
      jumping: stats.jumping,
      height: stats.height,
      balance: stats.balance,
      technique: stats.dribbling * 0.6 + stats.lowPass * 0.4,
    };
  };
  const opponents = input.players.filter(
    (player) => player.side !== receiver.side && normalizeRole(player.role) !== "GK",
  );
  const receiverDuel = toDuelPlayer(receiver);
  // logic.md 25.57 TC3: those who went up for it are judged by where they came from.
  const gapOf = (player: InternalLineupPlayer) =>
    getJumpGap(input.latestTick, player.userPlayerId) ??
    distance(getPlayerPosition(input.positions, player), landing);
  const receiverGap = gapOf(receiver);
  const jumper = opponents.find(
    (player) => getJumpGap(input.latestTick, player.userPlayerId) != null,
  );
  const duel = resolveAerialDuelAtDrop(
    {
      from: {
        x: Number(input.latestTick.ball.fromX ?? landing.x),
        y: Number(input.latestTick.ball.fromY ?? landing.y),
      },
      landing,
      passStyle: input.latestTick.highlight?.passStyle ?? "long",
      receiver: receiverDuel,
      defenders: opponents.map(toDuelPlayer),
      attackDirection: attackDirection(receiver.side),
      attackBonus: input.drop.attackBonus,
      receiverGap,
      defenderGaps: new Map(
        opponents.map((player) => [player.userPlayerId, gapOf(player)]),
      ),
      jumperId: jumper?.userPlayerId ?? null,
    },
    input.random,
  );
  // AD2: nobody gets to it with him: he brings it down as usual (P10, P11).
  if (!duel) return null;
  const defender = input.findPlayer(duel.defenderId);
  if (!defender) return null;
  const defenderGap = gapOf(defender);
  const reach = AERIAL_LANDING_BALANCE.winReach;
  const outcome = duel.outcome;
  // AD11: only a player at the ball can win it; otherwise the race decides.
  if ((outcome === "attack_control" || outcome === "attack_header") && receiverGap > reach) {
    return null;
  }
  if (
    (outcome === "foul_by_attacker" || outcome === "foul_by_defender") &&
    (receiverGap > reach || defenderGap > AERIAL_LANDING_BALANCE.foulReach)
  ) {
    return null;
  }
  const base = {
    sourceEvent: input.event,
    loose: { source: "pass", side: input.side } as LooseBallState,
    ball: landing,
    lastTouchSide: receiver.side,
    playsFirstTime: false,
  };
  const lost: PassCredit = { side: input.side, attempted: 0, completed: -1 };
  const playHeader = (by: InternalLineupPlayer, target: TrajectoryPoint) =>
    planAwayAtDrop({ by, ball: landing, target, positions: input.positions, isUnderIt: jumper != null });
  // logic.md 25.51 CB6: off two heads it only drops; he goes on after it.
  const dropOff = (by: InternalLineupPlayer, target: TrajectoryPoint) => ({
    ball: target,
    ...planKnockDown({
      by,
      ball: landing,
      target,
      positions: input.positions,
      isUnderIt: jumper != null,
    }),
  });
  const duelLabel = `${defender.shortName} tranh chap bong bong voi ${receiver.shortName}`;
  if (outcome === "defence_clear") {
    // A3 / A4: under a challenge the header goes away, not down.
    const clearance = resolveClearanceTarget({
      from: landing,
      ownGoalY: receiver.side === "home" ? 4 : 96,
      kind: "header",
      quality: clamp(getCornerDefensiveAerialRating(defender) / 115, 0, 1),
      pressure: 0.7,
      random: input.random,
    });
    const away = playHeader(defender, clearance.target);
    return {
      ...base,
      loose: { source: "clearance", side: defender.side, rollSpeed: away.rollSpeed },
      ball: clearance.target,
      winner: null,
      rival: defender,
      outcome: clearance.result === "C13" ? "A4" : "A3",
      lastTouchSide: defender.side,
      label: `${duelLabel}, danh dau pha bong ${clearance.result === "C13" ? "qua vach" : "ra xa"}`,
      durationMs: away.durationMs,
      ballTouch: away.ballTouch,
      passCredit: lost,
    };
  }
  const knockDown = (by: InternalLineupPlayer): LooseBallContest => ({
    ...base,
    loose: { source: "touch", side: by.side },
    ...dropOff(by, getKnockDownSpot(landing, input.random)),
    winner: null,
    rival: by,
    outcome: "AD7",
    lastTouchSide: by.side,
    label: `${receiver.shortName} va ${defender.shortName} tranh chap tren khong, bong roi ra`,
    ...(by.side !== input.side ? { passCredit: lost } : {}),
  });
  if (outcome === "defence_knock_down") return knockDown(defender);
  if (outcome === "defence_keep") {
    // Headed to a team-mate when one is near, else brought down; one who only
    // just gets there can head it, nothing more.
    const balance = AERIAL_LANDING_BALANCE;
    const isLate = duel.defenderSpare < 0 || defenderGap > reach;
    const mate = input.players
      .filter(
        (player) =>
          player.side === defender.side && player.userPlayerId !== defender.userPlayerId,
      )
      .map((player) => {
        const at = getPlayerPosition(input.positions, player);
        // logic.md 25.57 TC7: he looks for a man nobody is on.
        const isFree = input.players.every(
          (other) =>
            other.side === defender.side ||
            metersBetween(getPlayerPosition(input.positions, other), at) >=
              HEADER_INTENT_BALANCE.mateFreeMeters,
        );
        return { player, at, isFree };
      })
      .filter((item) => distance(item.at, landing) <= balance.headerToMateRange)
      .sort(
        (left, right) =>
          Number(right.isFree) - Number(left.isFree) ||
          distance(left.at, landing) - distance(right.at, landing),
      )[0];
    if (isLate && !mate) return knockDown(defender);
    if (mate && (isLate || input.random() < balance.headerToMateShare)) {
      const error = balance.headerToMateError;
      const target = {
        x: clamp(mate.at.x + (input.random() - 0.5) * 2 * error, 3, 97),
        y: clamp(mate.at.y + (input.random() - 0.5) * 2 * error, 3, 97),
      };
      const nod = playHeader(defender, target);
      return {
        ...base,
        loose: { source: "touch", side: defender.side },
        ball: target,
        winner: null,
        rival: defender,
        outcome: "AD5",
        lastTouchSide: defender.side,
        label: `${duelLabel}, danh dau cho ${mate.player.shortName}`,
        durationMs: nod.durationMs,
        ballTouch: nod.ballTouch,
        passCredit: lost,
      };
    }
    return {
      ...base,
      winner: defender,
      rival: receiver,
      outcome: "AD5",
      lastTouchSide: defender.side,
      label: `${defender.shortName} thang tranh chap bong bong voi ${receiver.shortName}, khong che bong`,
    };
  }
  const won = `${receiver.shortName} thang tranh chap tren khong voi ${defender.shortName}`;
  switch (outcome) {
    case "attack_control":
      return { ...base, winner: receiver, rival: defender, outcome: "AD4", label: `${won}, khong che bong` };
    case "attack_header": {
      // logic.md 25.57 TC7: at goal, on to a free team-mate, or brought down.
      const at = (player: InternalLineupPlayer) => getPlayerPosition(input.positions, player);
      const goal = { x: 50, y: receiver.side === "home" ? 4 : 96 };
      const goalMeters = metersBetween(landing, goal);
      const isInRange = goalMeters <= HEADER_INTENT_BALANCE.shotMaxMeters;
      const passes =
        !isInRange ||
        input.random() <
          getHeaderPassChance({
            goalMeters,
            angleScore: evaluateShotAngle(landing, receiver.side),
            attackAwareness: resolveAttackAwareness(receiver.raw.stats),
          });
      const mate = passes
        ? findHeaderMate({
            from: landing,
            mates: input.players
              .filter(
                (player) =>
                  player.side === receiver.side &&
                  player.userPlayerId !== receiver.userPlayerId &&
                  normalizeRole(player.role) !== "GK",
              )
              .map((player) => ({ id: player.userPlayerId, position: at(player), player })),
            opponents: opponents.map(at),
            offsideFrom: input.players.filter((player) => player.side !== receiver.side).map(at),
            goal,
          })
        : null;
      if (mate) {
        const error = AERIAL_LANDING_BALANCE.headerToMateError;
        const target = {
          x: clamp(mate.position.x + (input.random() - 0.5) * 2 * error, 3, 97),
          y: clamp(mate.position.y + (input.random() - 0.5) * 2 * error, 3, 97),
        };
        const nod = playHeader(receiver, target);
        return {
          ...base,
          loose: { source: "touch", side: receiver.side },
          ball: target,
          winner: null,
          rival: receiver,
          outcome: "AD5",
          label: `${won}, danh dau chuyen cho ${mate.player.shortName}`,
          durationMs: nod.durationMs,
          ballTouch: nod.ballTouch,
        };
      }
      if (!isInRange) {
        return { ...base, winner: receiver, rival: defender, outcome: "AD4", label: `${won}, khong che bong` };
      }
      return {
        ...base,
        winner: receiver,
        rival: defender,
        outcome: "AD4",
        playsFirstTime: true,
        headsAtGoal: true,
        label: won,
      };
    }
    case "attack_knock_down":
      return {
        ...base,
        loose: { source: "touch", side: receiver.side },
        ...dropOff(receiver, getKnockDownSpot(landing, input.random)),
        winner: null,
        rival: receiver,
        outcome: "AD7",
        label: `${receiver.shortName} va ${defender.shortName} tranh chap tren khong, bong roi ra`,
      };
    case "foul_by_attacker":
      return {
        ...base,
        winner: null,
        rival: defender,
        outcome: "AD4",
        foul: {
          offender: receiver,
          fouled: defender,
          previousCard: receiver.card ?? null,
          situation: "aerial",
        },
        label: `${receiver.shortName} day nguoi khi tranh chap tren khong voi ${defender.shortName}`,
      };
    case "foul_by_defender":
      return {
        ...base,
        winner: null,
        rival: receiver,
        outcome: "AD4",
        foul: {
          offender: defender,
          fouled: receiver,
          previousCard: defender.card ?? null,
          situation: "aerial",
        },
        label: `${defender.shortName} pham loi khi tranh chap tren khong voi ${receiver.shortName}`,
      };
  }
}

/**
 * logic.md 30 BL5: two opponents get to a loose ball together. Sometimes one
 * of them catches the man instead of the ball: more often the one who loses
 * the 50/50, more often a poor tackler. Its own random source, so the race
 * itself is drawn exactly as before.
 */
function resolveFiftyFiftyFoul(input: {
  race: RaceOutcome;
  arrivals: RaceArrival[];
  ball: TrajectoryPoint;
  nextTick: number;
  findPlayer: (id: number) => InternalLineupPlayer | null;
  /** logic.md 16.3 DG1: both teams, to see who could still cover. */
  players: InternalLineupPlayer[];
  positionState: PositionState;
}): NonNullable<LooseBallContest["foul"]> | null {
  const { race } = input;
  const pair = race.kind === "spill" ? race.contesters : [race.winner, race.loser];
  const [first, second] = pair;
  if (!first || !second) return null;
  const seconds = (id: number) =>
    input.arrivals.find((item) => item.player.id === id)?.seconds ?? 0;
  const random = createDeterministicSkillRandom(
    input.nextTick * 61 + 29,
    first.id * 7 + second.id,
  );
  const loser =
    race.kind === "duel" ? second : seconds(first.id) <= seconds(second.id) ? second : first;
  const other = loser.id === first.id ? second : first;
  const offenderRacer = random() < CHALLENGE_BALANCE.looseBallLoserShare ? loser : other;
  const offender = input.findPlayer(offenderRacer.id);
  const fouled = input.findPlayer(offenderRacer.id === first.id ? second.id : first.id);
  if (!offender || !fouled || offender.card === "red") return null;
  const inOwnBox = isInOwnPenaltyArea(offender.side, input.ball);
  // logic.md 16.3 DG1 / DG5: through on goal but for this 50/50.
  const chanceClarity = getGoalChanceClarity({
    attackingSide: fouled.side,
    spot: input.ball,
    control: "looseBall",
    coveringDefenders: getCoveringPositions(
      input.players.filter((player) => player.side === offender.side),
      offender.userPlayerId,
      (player) => getPlayerPosition(input.positionState, player),
    ),
  });
  const restraint = getDogsoRestraint({
    clarity: chanceClarity,
    defenseAwareness: resolveDefenseAwareness(offender.raw.stats),
    tackle: offenderRacer.tackle,
    riskTaking: 0.5,
  });
  const chance =
    getLooseBallFoulChance({
      secondsApart: seconds(first.id) - seconds(second.id),
      duelSeconds: BALL_RACE_BALANCE.duelSeconds,
      offender: { tackle: offenderRacer.tackle, balance: offenderRacer.balance },
      isBooked: offender.card === "yellow",
      inOwnBox,
    }) *
    (1 - restraint * DOGSO_BALANCE.lessFoul);
  if (random() >= chance) return null;
  const cardRoll = random();
  const card = resolveContactFoulCard({
    clarity: chanceClarity,
    inBox: inOwnBox,
    yellowChance: CHALLENGE_BALANCE.looseBallYellow,
    currentCard: offender.card ?? null,
    cardRoll,
  });
  const previousCard = offender.card ?? null;
  if (card) offender.card = card;
  return {
    offender,
    fouled,
    card,
    previousCard,
    situation: "fifty_fifty",
    clarity: chanceClarity,
  };
}

/**
 * The card of a foul away from the tackle model (first touch, 50/50): the
 * usual booking chance, or the one for the goal chance it stops (logic.md 16.3
 * DG3–DG4) when that is heavier. He was going for the ball.
 */
function resolveContactFoulCard(input: {
  clarity: number;
  inBox: boolean;
  yellowChance: number;
  currentCard: "yellow" | "red" | null;
  cardRoll: number;
}): "yellow" | "red" | null {
  const usual =
    input.cardRoll < input.yellowChance ? (input.currentCard === "yellow" ? "red" : "yellow") : null;
  const dogso = getDogsoCard({
    clarity: input.clarity,
    inBox: input.inBox,
    attemptsBall: true,
    currentCard: input.currentCard,
    cardRoll: input.cardRoll,
  });
  return usual === "red" || dogso === "red" ? "red" : (usual ?? dogso ?? null);
}

const LOOSE_BALL_EVENTS: ReadonlySet<EMatchEvent> = new Set([
  EMatchEvent.PASS,
  EMatchEvent.FREE_KICK,
  EMatchEvent.THROW_IN,
  EMatchEvent.CORNER_KICK,
  EMatchEvent.GOAL_KICK,
  EMatchEvent.GOALKEEPER_SAVE,
  EMatchEvent.BLOCK,
  EMatchEvent.SHOOT,
  EMatchEvent.INTERCEPTION,
  EMatchEvent.SKILL_USED,
  EMatchEvent.TACKLE,
  EMatchEvent.SLIDE_TACKLE,
]);

function getLooseBallState(snapshot: MatchSnapshot): LooseBallState {
  if (snapshot.ball.loose) return snapshot.ball.loose;
  const event = snapshot.highlight?.event;
  const side = snapshot.highlight?.teamSide ?? snapshot.possession ?? "home";
  if (
    event === EMatchEvent.BLOCK ||
    event === EMatchEvent.GOALKEEPER_SAVE ||
    event === EMatchEvent.SHOOT
  ) {
    return { source: "shot", side };
  }
  return {
    source:
      event === EMatchEvent.TACKLE ||
      event === EMatchEvent.SLIDE_TACKLE ||
      event === EMatchEvent.SKILL_USED
        ? "tackle"
        : "pass",
    side,
  };
}

/** P10: how likely the receiver lets the ball run away from his foot. */
export function getHeavyTouchChance(input: {
  /** 0–100 ball control. */
  technique: number;
  opponentDistance: number;
  passLength: number;
  lofted: boolean;
}) {
  const balance = LOOSE_BALL_BALANCE;
  return clamp(
    balance.heavyTouchBase +
      clamp((4 - input.opponentDistance) / 4, 0, 1) * balance.heavyTouchPressure +
      clamp((input.passLength - 25) / 40, 0, 1) * balance.heavyTouchLength +
      (input.lofted ? balance.heavyTouchLofted : 0) +
      ((75 - input.technique) / 100) * balance.heavyTouchTechnique,
    0.003,
    0.16,
  );
}

/** B7–B10 and P10 (logic.md 25.2, 25.4): who gets to a ball without an owner. */
export function resolveLooseBallContest(input: {
  latestTick: MatchSnapshot;
  homeLineup: InternalLineupPlayer[];
  awayLineup: InternalLineupPlayer[];
  previousPositionState: PositionState;
  nextTick: number;
}): LooseBallContest | null {
  const { latestTick } = input;
  const event = latestTick.highlight?.event;
  if (event == null || !LOOSE_BALL_EVENTS.has(event)) return null;
  if (latestTick.ball.ownerPlayerId != null) return null;

  const allPlayers = [...input.homeLineup, ...input.awayLineup];
  const findPlayer = (id: number) =>
    allPlayers.find((player) => player.userPlayerId === id) ?? null;
  const loose = getLooseBallState(latestTick);
  const racers = toRacePlayers(
    [input.homeLineup, input.awayLineup],
    input.previousPositionState,
    // logic.md 25.66 DE6.
    loose.source === "pass" ? loose.side : null,
  );
  const lastTouchSide = latestTick.ball.lastTouchSide ?? loose.side;
  const random = createDeterministicSkillRandom(
    input.nextTick * 37 + 11,
    Math.round(latestTick.ball.x * 10) + 3,
  );
  // logic.md 25.39 OF3: an offside decided at the pass is called when that
  // player is the first to play the ball. OF5: a defender or another team-mate
  // who gets there first plays on, and the pending offside is gone.
  const pendingOffside = loose.source === "pass" ? (loose.offside ?? null) : null;
  const offsideTouch = (
    rival: InternalLineupPlayer | null,
    at: TrajectoryPoint,
  ): LooseBallContest | null => {
    const offender = pendingOffside ? findPlayer(pendingOffside.playerId) : null;
    if (!pendingOffside || !offender || offender.side !== loose.side) return null;
    return {
      sourceEvent: event,
      loose,
      ball: at,
      winner: null,
      rival,
      outcome: "B9",
      lastTouchSide,
      playsFirstTime: false,
      offside: { offender, pending: pendingOffside },
    };
  };
  // logic.md 25.21 AD16: the aerial duel of a lofted ball is played where it drops.
  if (loose.aerialDrop) {
    const aerialContest = resolveAerialDropContest({
      latestTick,
      event,
      drop: loose.aerialDrop,
      side: loose.side,
      findPlayer,
      players: allPlayers,
      random,
      positions: input.previousPositionState,
    });
    if (aerialContest) {
      // He wins the ball in the air, nods it down, or is fouled while going
      // for it (Law 11: challenging for the ball is taking part): offside.
      // The defender heading it first (A3, A4, AD5) or his own foul is not.
      const offsideId = pendingOffside?.playerId ?? null;
      const atDrop = { x: latestTick.ball.x, y: latestTick.ball.y };
      const playsIt =
        offsideId != null &&
        (aerialContest.winner?.userPlayerId === offsideId ||
          aerialContest.foul?.fouled.userPlayerId === offsideId ||
          // TC7: or heads it on to a team-mate.
          ((aerialContest.outcome === "AD7" || aerialContest.outcome === "AD5") &&
            aerialContest.loose.side === loose.side &&
            aerialContest.rival?.userPlayerId === offsideId &&
            // Only when he really is at the ball: the touch has to be seen.
            distance(
              getPlayerPosition(input.previousPositionState, aerialContest.rival),
              atDrop,
            ) <= AERIAL_LANDING_BALANCE.winReach));
      const opponent = aerialContest.foul?.offender ?? aerialContest.rival;
      return (
        (playsIt
          ? offsideTouch(opponent?.userPlayerId === offsideId ? null : (opponent ?? null), atDrop)
          : null) ?? aerialContest
      );
    }
  }

  // A pass that is not misplaced belongs to its receiver: he expects it and
  // steps to it, so an opponent must be clearly earlier to nick it.
  const receiverId = Number(latestTick.highlight?.secondaryPlayerId) || null;
  const isDeliveredPass =
    loose.source === "pass" && !loose.passPending && event !== EMatchEvent.TACKLE;
  const favouriteId = isDeliveredPass ? receiverId : null;
  const landing = { x: latestTick.ball.x, y: latestTick.ball.y };
  const landingArrivals = rankArrivals(racers, landing);
  const favourite = landingArrivals.find((item) => item.player.id === favouriteId) ?? null;
  // logic.md 25.21 AD11: a lofted ball that comes down beyond him bounces on;
  // he chases it instead of having it pulled back to his feet.
  const droppingStyle = latestTick.highlight?.passStyle;
  const isShortOfDroppingBall =
    favourite != null &&
    loose.source === "pass" &&
    droppingStyle != null &&
    isLoftedPassStyle(droppingStyle) &&
    getAlongFlightMeters(latestTick, favourite.player.position) < -LOFTED_SHORT_OF_BALL_METERS;
  // logic.md 8.3 EE9: an Eagle Eye ball drops onto the forward's run.
  const isEagleEyeBall =
    isDeliveredPass && latestTick.highlight?.skill === EPlayerSkill.EAGLE_EYE;
  const favouriteWindowSeconds = isEagleEyeBall
    ? EAGLE_EYE_BALANCE.receiverWindowSeconds
    : LOOSE_BALL_BALANCE.controlWindowSeconds;
  const favouriteIsThere =
    favourite != null &&
    favourite.seconds <= favouriteWindowSeconds &&
    !isShortOfDroppingBall;
  // logic.md 25.23 BF7: a ball nobody reaches rolls on and keeps its remaining pace.
  const advanced = favouriteIsThere ? null : advanceLooseBallWithSpeed(latestTick);
  const ball = advanced?.point ?? landing;
  const arrivals = favouriteIsThere ? landingArrivals : rankArrivals(racers, ball);
  const race: RaceOutcome = resolveBallRace({
    arrivals,
    point: ball,
    windowSeconds: favouriteIsThere ? favouriteWindowSeconds : LOOSE_BALL_BALANCE.controlWindowSeconds,
    favouriteId,
    favouriteSeconds: isEagleEyeBall
      ? EAGLE_EYE_BALANCE.receiverPrioritySeconds
      : LOOSE_BALL_BALANCE.receiverPrioritySeconds,
    random,
  });

  // logic.md 30 BL5: a 50/50 may end in a foul. Not while an offside is pending
  // on this ball (OF3 decides that touch first).
  const fiftyFiftyFoul =
    !pendingOffside && (race.kind === "duel" || race.kind === "spill")
      ? resolveFiftyFiftyFoul({
          race,
          arrivals,
          ball,
          nextTick: input.nextTick,
          findPlayer,
          players: allPlayers,
          positionState: input.previousPositionState,
        })
      : null;
  if (fiftyFiftyFoul) {
    const { offender, fouled, card } = fiftyFiftyFoul;
    return {
      sourceEvent: event,
      loose: { source: "tackle", side: offender.side },
      ball,
      winner: null,
      rival: fouled,
      outcome: "B8",
      lastTouchSide,
      playsFirstTime: false,
      foul: fiftyFiftyFoul,
      label: `${offender.shortName} pham loi voi ${fouled.shortName} khi tranh bong${
        card ? `, nhan the ${card}` : ""
      }`,
    };
  }

  if (race.kind === "none" || race.kind === "spill") {
    const spill = race.kind === "spill";
    const nearest = spill ? race.contesters[0] : arrivals[0]?.player;
    if (!nearest) return null;
    // OF3: both got a foot to it; one of them is the offside player.
    if (spill && pendingOffside) {
      const isIn = race.contesters.some((item) => item.id === pendingOffside.playerId);
      const other = race.contesters.find((item) => item.id !== pendingOffside.playerId);
      const called = isIn ? offsideTouch(other ? findPlayer(other.id) : null, ball) : null;
      if (called) return called;
    }
    const angle = random() * Math.PI * 2;
    const spillDistance = 2 + random() * 3;
    return {
      sourceEvent: event,
      loose: spill
        ? { source: "touch", side: nearest.side }
        : advanced?.rollSpeed != null
          ? { ...loose, rollSpeed: advanced.rollSpeed }
          : loose,
      ball: spill
        ? {
            x: clamp(ball.x + Math.cos(angle) * spillDistance, 2, 98),
            y: clamp(ball.y + Math.sin(angle) * spillDistance, 2, 98),
          }
        : ball,
      winner: null,
      rival: findPlayer(nearest.id),
      outcome: spill ? "B8" : "B9",
      lastTouchSide: spill ? race.contesters[random() < 0.5 ? 0 : 1].side : lastTouchSide,
      playsFirstTime: false,
    };
  }

  const winner = findPlayer(race.winner.id);
  if (!winner) return null;
  const rival = race.loser ? findPlayer(race.loser.id) : null;
  // OF3: he is first to the ball. Decided before anything is drawn for the
  // touch itself, so no Tank Tackle charge is spent on a ball that is dead.
  if (pendingOffside && winner.userPlayerId === pendingOffside.playerId) {
    const called = offsideTouch(rival, favouriteIsThere ? landing : ball);
    if (called) return called;
  }
  const winnerArrival = arrivals.find((item) => item.player.id === race.winner.id);
  const rivalArrival =
    arrivals.find((item) => item.player.side !== winner.side && !item.player.isGoalkeeper) ?? null;

  // logic.md 8.5 TT2: a charged tank steps through the receiver's first touch.
  const tank =
    loose.source === "pass" &&
    favouriteId === winner.userPlayerId &&
    normalizeRole(winner.role) !== "GK" &&
    rivalArrival != null &&
    rivalArrival.seconds <= TANK_RECEIVE_BALANCE.maxSeconds &&
    // TT3: seen to run in, not from half the pitch away.
    pitchDistanceMeters(rivalArrival.player.position, landing) <=
      TANK_CHARGE_BALANCE.maxReceiverMeters
      ? findPlayer(rivalArrival.player.id)
      : null;
  if (
    tank &&
    getChargedSkill(tank, "tackle") === EPlayerSkill.TANK_TACKLE &&
    random() < TANK_RECEIVE_BALANCE.attemptChance
  ) {
    consumeSkillCharge(tank, EPlayerSkill.TANK_TACKLE);
    const steals =
      random() <
      getTankReceiveStealChance({
        tackle: tank.raw.stats.tackle,
        receiverControl: (winner.raw.stats.dribbling + winner.raw.stats.balance) / 2,
      });
    const tankLabel = `${tank.shortName} dung ${getSkillLabel(EPlayerSkill.TANK_TACKLE)}`;
    if (steals) {
      return {
        sourceEvent: event,
        // The pass state stays, so the pass is counted as not completed.
        loose,
        ball: landing,
        winner: tank,
        rival: winner,
        outcome: "B7",
        lastTouchSide: tank.side,
        playsFirstTime: false,
        label: `${tankLabel} cuop bong cua ${winner.shortName}`,
        skill: EPlayerSkill.TANK_TACKLE,
        tankVictim: winner,
      };
    }
    const angle = random() * Math.PI * 2;
    const knock = 2 + random() * 3;
    return {
      sourceEvent: event,
      loose: { source: "tackle", side: tank.side },
      ball: {
        x: clamp(landing.x + Math.cos(angle) * knock, 2, 98),
        y: clamp(landing.y + Math.sin(angle) * knock, 2, 98),
      },
      winner: null,
      rival: tank,
      outcome: "B8",
      lastTouchSide: tank.side,
      playsFirstTime: false,
      label: `${tankLabel} huc ${winner.shortName}, bong bat ra`,
      skill: EPlayerSkill.TANK_TACKLE,
      tankVictim: winner,
      tankKnock: { x: Math.cos(angle) * knock, y: Math.sin(angle) * knock },
    };
  }

  // logic.md 30 BL2 (first touch): a tight marker may go for the ball as the
  // receiver takes it. A chance from both players' attributes with its own
  // random source, so the rest of the touch is drawn exactly as before.
  if (
    loose.source === "pass" &&
    race.kind === "clear" &&
    favouriteIsThere &&
    favouriteId === winner.userPlayerId &&
    normalizeRole(winner.role) !== "GK" &&
    !isEagleEyeBall
  ) {
    const challenger = findReceptionChallenger({
      receiver: winner,
      defending: winner.side === "home" ? input.awayLineup : input.homeLineup,
      landing,
      from: {
        x: Number(latestTick.ball.fromX ?? landing.x),
        y: Number(latestTick.ball.fromY ?? landing.y),
      },
      positionState: input.previousPositionState,
      tick: input.nextTick,
    });
    const touchRandom = challenger
      ? createDeterministicSkillRandom(
          input.nextTick * 67 + 31,
          winner.userPlayerId * 5 + challenger.defender.userPlayerId,
        )
      : null;
    if (challenger && touchRandom && touchRandom() < challenger.chance) {
      const { defender, odds } = challenger;
      const [foulRoll, winRoll, cleanRoll, cardRoll] = [
        touchRandom(),
        touchRandom(),
        touchRandom(),
        touchRandom(),
      ];
      const result =
        foulRoll < odds.foul
          ? "foul"
          : winRoll < odds.win
            ? cleanRoll < odds.clean
              ? "won"
              : "loose_ball"
            : "beaten";
      // He has gone in: he needs a moment before the next challenge.
      defender.tackleState = {
        ...(defender.tackleState ?? createIdleTackleState()),
        phase: "commit",
        style: "standing",
        targetPlayerId: winner.userPlayerId,
        phaseStartedTick: input.nextTick,
        recoveryUntilTick: input.nextTick + CHALLENGE_BALANCE.receptionRecoveryTicks,
        cooldownUntilTick: input.nextTick + CHALLENGE_BALANCE.receptionCooldownTicks,
        approachTarget: null,
        lastOutcome: result,
      };
      if (result === "foul") {
        const card = resolveContactFoulCard({
          clarity: challenger.chanceClarity,
          inBox: isInOwnPenaltyArea(defender.side, landing),
          yellowChance: odds.yellow,
          currentCard: defender.card ?? null,
          cardRoll,
        });
        const previousCard = defender.card ?? null;
        if (card) defender.card = card;
        return {
          sourceEvent: event,
          loose: { source: "tackle", side: defender.side },
          ball: landing,
          winner: null,
          rival: winner,
          outcome: "B8",
          lastTouchSide,
          playsFirstTime: false,
          foul: {
            offender: defender,
            fouled: winner,
            card,
            previousCard,
            situation: "first_touch",
            clarity: challenger.chanceClarity,
          },
          label: `${defender.shortName} pham loi voi ${winner.shortName} o cham bong dau tien${
            card ? `, nhan the ${card}` : ""
          }`,
        };
      }
      if (result === "won") {
        return {
          sourceEvent: event,
          // The pass state stays, so the pass is counted as not completed.
          loose,
          ball: landing,
          winner: defender,
          rival: winner,
          outcome: "B7",
          lastTouchSide: defender.side,
          playsFirstTime: false,
          label: `${defender.shortName} doat bong ngay cham dau tien cua ${winner.shortName}`,
        };
      }
      if (result === "loose_ball") {
        const angle = touchRandom() * Math.PI * 2;
        const knock = 2 + touchRandom() * 3;
        return {
          sourceEvent: event,
          loose: { source: "tackle", side: defender.side },
          ball: {
            x: clamp(landing.x + Math.cos(angle) * knock, 2, 98),
            y: clamp(landing.y + Math.sin(angle) * knock, 2, 98),
          },
          winner: null,
          rival: defender,
          outcome: "B8",
          lastTouchSide: defender.side,
          playsFirstTime: false,
          label: `${defender.shortName} choc bong khoi chan ${winner.shortName}`,
        };
      }
      // Beaten: the receiver takes the ball as he would have.
    }
  }

  const landingStyle = latestTick.highlight?.passStyle;
  // logic.md 25.21 LP3: whoever brings down a dropping lofted ball needs a good touch.
  const isDroppingBall =
    loose.source === "pass" && landingStyle != null && isLoftedPassStyle(landingStyle);
  // logic.md 8.3 EE9: the Eagle Eye ball near goal is struck first time: the
  // strike is his touch (its error is the shot's), there is no control to fail.
  const strikesEagleEyeBall =
    isEagleEyeBall &&
    favouriteId === winner.userPlayerId &&
    distanceToAttackingGoal(winner.side, landing) <= EAGLE_EYE_BALANCE.maxGoalMeters;
  if (
    (favouriteId === winner.userPlayerId || isDroppingBall) &&
    normalizeRole(winner.role) !== "GK" &&
    !strikesEagleEyeBall
  ) {
    const from = {
      x: Number(latestTick.ball.fromX ?? landing.x),
      y: Number(latestTick.ball.fromY ?? landing.y),
    };
    const style = landingStyle;
    const chance = isDroppingBall
      ? getDroppingBallTouchFailChance({
          passLengthMeters: pitchDistanceMeters(from, landing),
          pressure: clamp((6 - (rivalArrival?.distance ?? 99)) / 6, 0, 1),
          dribbling: winner.raw.stats.dribbling,
          lowPass: winner.raw.stats.lowPass,
          balance: winner.raw.stats.balance,
          heading: winner.raw.stats.heading,
        })
      : getHeavyTouchChance({
          technique: winner.raw.stats.dribbling * 0.6 + winner.raw.stats.lowPass * 0.4,
          opponentDistance: rivalArrival?.distance ?? 99,
          passLength: distance(from, landing),
          lofted: style != null && isLoftedPassStyle(style),
        });
    if (random() < chance) {
      return {
        sourceEvent: event,
        loose: { source: "touch", side: winner.side },
        ball: resolveHeavyTouch({
          at: landing,
          heading: { x: landing.x - from.x, y: landing.y - from.y },
          random,
        }),
        winner: null,
        rival: winner,
        outcome: "P10",
        lastTouchSide: winner.side,
        playsFirstTime: false,
      };
    }
  }

  const opponentIsClose =
    (rivalArrival?.seconds ?? 9) <= LOOSE_BALL_BALANCE.firstTimePressureSeconds;
  const isKeeper = normalizeRole(winner.role) === "GK";
  const reachesItNow =
    (winnerArrival?.distance ?? 99) <= LOOSE_BALL_BALANCE.firstTimeReach && !isKeeper;
  const attackingGoalSide = oppositeSide(winner.side);
  const canFinish =
    distanceToAttackingGoal(winner.side, ball) <= LOOSE_BALL_BALANCE.firstTimeShotMeters &&
    isInGoalZone(attackingGoalSide, ball);
  const mustClear =
    opponentIsClose &&
    loose.source !== "pass" &&
    isInGoalZone(winner.side, ball) &&
    getDepthFromOwnGoal(winner.side, ball) <= LOOSE_BALL_BALANCE.firstTimeClearDepth;

  const playsFirstTime =
      (reachesItNow && loose.source !== "pass" && (canFinish || mustClear)) ||
      // EE3: an Eagle Eye pass near goal is hit first time (EE6 passes further
      // out are played normally).
      (favouriteIsThere &&
        favouriteId === winner.userPlayerId &&
        !isKeeper &&
        latestTick.highlight?.skill === EPlayerSkill.EAGLE_EYE &&
        distanceToAttackingGoal(winner.side, landing) <= EAGLE_EYE_BALANCE.maxGoalMeters) ||
      (favouriteIsThere &&
        favouriteId === winner.userPlayerId &&
        !isKeeper &&
        random() <
          getFirstTouchPlayChance({
            passStyle: latestTick.highlight?.passStyle,
            isCombination: latestTick.highlight?.combination != null,
            isOpponentClose: opponentIsClose,
            goalMeters: distanceToAttackingGoal(winner.side, landing),
            technique: (winner.raw.stats.dribbling * 0.5 + winner.raw.stats.lowPass * 0.5) / 100,
            heading: winner.raw.stats.heading,
            oneTouchBonus: getOneTouchBonusAt({
              receiver: winner,
              landing,
              homeLineup: input.homeLineup,
              awayLineup: input.awayLineup,
              positionState: input.previousPositionState,
            }),
          }));
  // logic.md 25.25 F1–F6: a clean receive is a directional first touch, so the
  // receiver and the ball keep moving instead of standing still for a frame.
  const takesDirectionalTouch =
    loose.source === "pass" &&
    race.kind !== "duel" &&
    favouriteIsThere &&
    favouriteId === winner.userPlayerId &&
    !isKeeper &&
    !playsFirstTime;
  const receiverState = input.previousPositionState.players.get(winner.userPlayerId);
  const touchedBall =
    takesDirectionalTouch && receiverState
      ? resolveReceiveTouch({
          landing,
          from: {
            x: Number(latestTick.ball.fromX ?? landing.x),
            y: Number(latestTick.ball.fromY ?? landing.y),
          },
          receiver: receiverState,
          nearestOpponent: findNearestOpponentPoint(
            winner.side === "home" ? input.awayLineup : input.homeLineup,
            input.previousPositionState,
            landing,
          ),
          attackDirection: attackDirection(winner.side),
          technique:
            winner.raw.stats.dribbling * 0.5 +
            winner.raw.stats.balance * 0.28 +
            winner.raw.stats.lowPass * 0.22,
          random: createDeterministicSkillRandom(input.nextTick * 59 + 23, winner.userPlayerId),
        })
      : ball;

  return {
    sourceEvent: event,
    loose,
    ball: touchedBall,
    ...(touchedBall !== ball
      ? { touchOffset: { x: touchedBall.x - ball.x, y: touchedBall.y - ball.y } }
      : {}),
    winner,
    rival,
    outcome: race.kind === "duel" ? "B8" : "B7",
    lastTouchSide: winner.side,
    playsFirstTime,
  };
}

/** logic.md 25.58 AF4: a free team-mate near the landing point invites the one-touch pass. */
function getOneTouchBonusAt(input: {
  receiver: InternalLineupPlayer;
  landing: TrajectoryPoint;
  homeLineup: InternalLineupPlayer[];
  awayLineup: InternalLineupPlayer[];
  positionState: PositionState;
}) {
  const isHome = input.receiver.side === "home";
  const placesOf = (lineup: InternalLineupPlayer[], exceptId?: number) =>
    lineup
      .filter(
        (player) => player.userPlayerId !== exceptId && normalizeRole(player.role) !== "GK",
      )
      .map((player) => input.positionState.players.get(player.userPlayerId))
      .filter((point) => point != null);
  const opponents = placesOf(isHome ? input.awayLineup : input.homeLineup);
  const mates = placesOf(
    isHome ? input.homeLineup : input.awayLineup,
    input.receiver.userPlayerId,
  );
  const stats = input.receiver.raw.stats;
  const goalShare = getOneTouchGoalShare(
    distanceToAttackingGoal(input.receiver.side, input.landing),
  );
  return getOneTouchChanceBonus({
    mateShare:
      goalShare *
      Math.max(
        0,
        ...mates.map((mate) => getOneTouchMateShare({ from: input.landing, mate, opponents })),
      ),
    skill: getOneTouchSkill(stats),
    hasOpenRun: hasOpenRun(input.landing, opponents, attackDirection(input.receiver.side)),
  });
}

/** logic.md 25.25: how a clean receive moves the ball on with the first touch. */
export const RECEIVE_TOUCH_BALANCE = Object.freeze({
  /** F4: chance of a directional touch, poor and pressed … good and free. */
  minDirectionalChance: 0.72,
  maxDirectionalChance: 0.95,
  /** F3: touch length (metres) when pressed … with space. */
  shortTouchMeters: 0.6,
  longTouchMeters: 2.2,
  /** An opponent this close (metres) presses the touch fully… */
  pressMeters: 2.5,
  /** …from this far the receiver has all the space he wants. */
  spaceMeters: 9,
  /** F4: direction error (degrees): always, plus up to this for poor technique under pressure. */
  baseErrorDegrees: 8,
  extraErrorDegrees: 30,
  /** F4: the touch length varies by up to this share. */
  lengthJitter: 0.15,
  /** A dead stop still moves the ball this little (metres). */
  deadStopMeters: 0.25,
  /** F2 weights: ball momentum, attacking direction, own run, away from the opponent. */
  passWeight: 0.6,
  forwardWeight: 0.5,
  runWeight: 0.6,
  awayWeight: 1.4,
  /** F6: the ball stays this far inside the lines (pitch units). */
  edgeUnits: 3,
  /** F1: he aims this far (pitch units, at most) beyond the touched ball. */
  strideLeadUnits: 3,
});

function findNearestOpponentPoint(
  opponents: InternalLineupPlayer[],
  positionState: PositionState,
  point: TrajectoryPoint,
): TrajectoryPoint | null {
  let nearest: TrajectoryPoint | null = null;
  let nearestMeters = Number.POSITIVE_INFINITY;
  for (const opponent of opponents) {
    const position = positionState.players.get(opponent.userPlayerId);
    if (!position) continue;
    const meters = Math.hypot((position.x - point.x) * 0.68, (position.y - point.y) * 1.05);
    if (meters < nearestMeters) {
      nearestMeters = meters;
      nearest = { x: position.x, y: position.y };
    }
  }
  return nearest;
}

/**
 * logic.md 25.25 F1–F6: where the receiver's first touch puts the ball. The
 * direction weighs the ball's momentum, the attacking direction, his own run
 * and the way away from the nearest opponent; space makes the touch longer,
 * technique and space make it more often clean and closer to the intended line.
 */
export function resolveReceiveTouch(input: {
  landing: TrajectoryPoint;
  from: TrajectoryPoint;
  receiver: { x: number; y: number; vx: number; vy: number };
  nearestOpponent: TrajectoryPoint | null;
  attackDirection: number;
  /** 0–100 ball control. */
  technique: number;
  random: () => number;
}): TrajectoryPoint {
  const balance = RECEIVE_TOUCH_BALANCE;
  const toMeters = (vector: { x: number; y: number }) => ({ x: vector.x * 0.68, y: vector.y * 1.05 });
  const unit = (vector: { x: number; y: number }) => {
    const length = Math.hypot(vector.x, vector.y);
    return length > 1e-6 ? { x: vector.x / length, y: vector.y / length } : { x: 0, y: 0 };
  };
  const passDirection = unit(
    toMeters({ x: input.landing.x - input.from.x, y: input.landing.y - input.from.y }),
  );
  const forward = { x: 0, y: Math.sign(input.attackDirection) || 1 };
  const run = toMeters({ x: input.receiver.vx, y: input.receiver.vy });
  const runShare = clamp(Math.hypot(run.x, run.y) / 6, 0, 1);
  const runDirection = unit(run);
  const opponentMeters = input.nearestOpponent
    ? Math.hypot(
        (input.nearestOpponent.x - input.landing.x) * 0.68,
        (input.nearestOpponent.y - input.landing.y) * 1.05,
      )
    : Number.POSITIVE_INFINITY;
  const space = clamp(
    (opponentMeters - balance.pressMeters) / (balance.spaceMeters - balance.pressMeters),
    0,
    1,
  );
  const away = input.nearestOpponent
    ? unit(
        toMeters({
          x: input.landing.x - input.nearestOpponent.x,
          y: input.landing.y - input.nearestOpponent.y,
        }),
      )
    : { x: 0, y: 0 };
  const awayWeight = balance.awayWeight * (1 - space);
  let direction = unit({
    x:
      passDirection.x * balance.passWeight +
      forward.x * balance.forwardWeight +
      runDirection.x * balance.runWeight * runShare +
      away.x * awayWeight,
    y:
      passDirection.y * balance.passWeight +
      forward.y * balance.forwardWeight +
      runDirection.y * balance.runWeight * runShare +
      away.y * awayWeight,
  });
  if (direction.x === 0 && direction.y === 0) direction = forward;

  const skill = clamp(input.technique / 100, 0, 1);
  const directionalChance = lerp(
    balance.minDirectionalChance,
    balance.maxDirectionalChance,
    0.5 * skill + 0.5 * space,
  );
  let meters: number;
  if (input.random() < directionalChance) {
    const errorDegrees =
      balance.baseErrorDegrees + balance.extraErrorDegrees * (1 - skill) * (0.5 + 0.5 * (1 - space));
    const angle = ((input.random() * 2 - 1) * errorDegrees * Math.PI) / 180;
    direction = {
      x: direction.x * Math.cos(angle) - direction.y * Math.sin(angle),
      y: direction.x * Math.sin(angle) + direction.y * Math.cos(angle),
    };
    meters =
      lerp(balance.shortTouchMeters, balance.longTouchMeters, space) *
      (1 + (input.random() * 2 - 1) * balance.lengthJitter);
  } else {
    meters = balance.deadStopMeters;
  }

  return {
    x: clamp(input.landing.x + (direction.x * meters) / 0.68, balance.edgeUnits, 100 - balance.edgeUnits),
    y: clamp(input.landing.y + (direction.y * meters) / 1.05, balance.edgeUnits, 100 - balance.edgeUnits),
  };
}

export const FIRST_TOUCH_BALANCE = Object.freeze({
  finishMeters: 17,
  finishChance: 0.85,
  combinationChance: 0.42,
  pressedBase: 0.1,
  pressedTechnique: 0.4,
  freeChance: 0.04,
  /** LP4: up to +15 % (heading 85+) to head or chest a pressed lofted ball on. */
  loftedLayOffHeading: 0.5,
});

/** N40–N42: does the receiver skip the controlling touch? */
export function getFirstTouchPlayChance(input: {
  passStyle?: PassStyle;
  isCombination: boolean;
  isOpponentClose: boolean;
  goalMeters: number;
  technique: number;
  /** 0–100; logic.md 25.21 LP4: a lofted ball can be headed or chested on at once. */
  heading?: number;
  /** logic.md 25.58 AF4: a free team-mate nearby (0 = none). */
  oneTouchBonus?: number;
}) {
  const balance = FIRST_TOUCH_BALANCE;
  const isDelivery = input.passStyle === "cross" || input.passStyle === "cut_back";
  if (isDelivery && input.goalMeters <= balance.finishMeters) return balance.finishChance;
  const oneTouch = input.oneTouchBonus ?? 0;
  if (input.isCombination) return balance.combinationChance + oneTouch * 0.5;
  const loftedLayOff =
    input.isOpponentClose &&
    input.heading != null &&
    input.passStyle != null &&
    isLoftedPassStyle(input.passStyle)
      ? clamp((input.heading - 55) / 100, 0, 0.3) * balance.loftedLayOffHeading
      : 0;
  return input.isOpponentClose
    ? balance.pressedBase +
        clamp(input.technique - 0.5, 0, 0.5) * balance.pressedTechnique +
        loftedLayOff +
        oneTouch
    : balance.freeChance + oneTouch;
}
