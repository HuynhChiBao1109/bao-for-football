/**
 * logic.md 25.46: the wide attack. A winger (or whoever has the ball on the
 * flank) is not left alone: the full back goes round the outside or through the
 * inside channel, a midfielder covers the room he leaves, and a forward attacks
 * the near post. Each run is a chance from the player's own reading, legs and
 * orders, held for a few frames so that nobody starts and stops.
 */
import { metersBetween, PITCH } from "./match-pitch.util";
import { toMatchRole } from "./match-roles.util";
import type { PlayerAIState } from "./match-movement.util";
import { getPlayOnsideY, getPlayRead, getPlayRoll, type PlayPlayer, type PlayPoint } from "./match-movement-play.util";

export type WideRunKind = "overlap" | "underlap" | "cover" | "near_post";

export type WideRun = {
  kind: WideRunKind;
  playerId: number;
  target: PlayPoint;
  state: PlayerAIState;
};

export type WideAttackPlayer = PlayPlayer & {
  /** 0–1. */
  staminaRatio: number;
};

export const WIDE_ATTACK_BALANCE = Object.freeze({
  /** WA1: the ball this far from the middle (units) and past this depth is a wide attack. */
  wideOffset: 20,
  minDepth: 42,
  /** WA1: chance that the full back goes = base + reading + legs, × his run bias. */
  goBase: 0.46,
  goAwareness: 0.24,
  goStamina: 0.16,
  goRisk: 0.2,
  /** WA1: he does not start from further away than this (metres behind the ball). */
  maxStartMeters: 38,
  /** WA1: a run is decided once for this many frames. */
  holdTicks: 8,
  /** WA2: winger this wide (units from the middle) → always inside him, this narrow → outside. */
  underlapFrom: 40,
  overlapFrom: 26,
  /** WA2: how far past the ball the run goes (units). */
  runPast: 13,
  /** WA1: ball still inside: he goes this far past it, or this close behind his winger. */
  earlyStep: 5,
  earlyBehindWinger: 5,
  /** WA1: a flank the team wants to overload is worth leaving from this depth. */
  earlyMinDepth: 34,
  /** WA3: chance that a midfielder drops into the room behind him. */
  coverBase: 0.6,
  coverAwareness: 0.35,
  coverMaxMeters: 34,
  coverBehind: 15,
  /** WA4: near post run: ball this close to the goal line (units), and its chance. */
  nearPostBallDepth: 36,
  nearPostBase: 0.5,
  nearPostAwareness: 0.4,
  nearPostMaxMeters: 26,
  /** WA5: points for the ball to a full back who is level or past, × the room he has. */
  overlapPassBonus: 12,
  /** WA5: points for the winger to come inside and make room outside him. */
  tuckInBonus: 5,
  /** WA7: points for keeping the ball while he is still on his way, up to this far behind (m). */
  waitBonus: 9,
  waitMeters: 18,
  /** WA7: pressure from which nobody can wait any more. */
  waitMaxPressure: 0.7,
});

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const clamp01 = (value: number) => clamp(value, 0, 1);

/** WA1: chance that the full back joins this attack. */
export function getFullBackRunChance(input: {
  attackAwareness: number;
  staminaRatio: number;
  risk: number;
  runBias?: number | null;
  teamWeight?: number;
}) {
  const balance = WIDE_ATTACK_BALANCE;
  return clamp(
    (balance.goBase +
      balance.goAwareness * getPlayRead(input.attackAwareness) +
      balance.goStamina * clamp01(input.staminaRatio) +
      balance.goRisk * (clamp01(input.risk) - 0.5)) *
      clamp((input.runBias ?? 1) ** 2, 0.2, 1.5) *
      (input.teamWeight ?? 1),
    0.03,
    0.92,
  );
}

/** WA2: chance to go round the outside rather than through the inside channel. */
export function getOverlapShare(offCentre: number) {
  const balance = WIDE_ATTACK_BALANCE;
  return clamp(
    (balance.underlapFrom - offCentre) / (balance.underlapFrom - balance.overlapFrom),
    0.12,
    0.95,
  );
}

export function planWideAttack(input: {
  side: "home" | "away";
  tick: number;
  /** Where the ball is, or will be when the pass arrives. */
  ball: PlayPoint;
  carrier: { id: number; role: string };
  teammates: WideAttackPlayer[];
  opponents: { id: number; role: string; position: PlayPoint }[];
  /** 0–1 team risk. */
  risk: number;
  /** logic.md 25.48: the team wants to outnumber them on this flank (0 = no). */
  overloadFlank?: -1 | 0 | 1;
  /** TR4: idea of the team × players spare behind the ball. */
  teamWeight?: number;
  /** Players with another job that comes first. */
  busyIds: ReadonlySet<number>;
}): WideRun[] {
  const balance = WIDE_ATTACK_BALANCE;
  const forward = input.side === "home" ? -1 : 1;
  const flank = input.overloadFlank || (input.ball.x < 50 ? -1 : 1);
  const offCentre = Math.max(0, (input.ball.x - 50) * flank);
  // WA1: the ball is not out there yet, but the team is going there: he sets off early.
  const isEarly = offCentre < WIDE_ATTACK_BALANCE.wideOffset;
  const goalY = PITCH.attackingGoalLineY[input.side];
  const goalDepth = Math.abs(goalY - input.ball.y);
  if (
    (isEarly && !input.overloadFlank) ||
    92 - goalDepth < (input.overloadFlank ? balance.earlyMinDepth : balance.minDepth) ||
    ["GK", "CB"].includes(toMatchRole(input.carrier.role))
  ) {
    return [];
  }
  const beat = { startedAtTick: Math.floor(input.tick / balance.holdTicks) };
  const onsideY = getPlayOnsideY(input.side, input.opponents, input.ball);
  const onside = (y: number) => clamp(y * forward > onsideY * forward ? onsideY : y, 6, 94);
  const available = input.teammates.filter(
    (player) => player.id !== input.carrier.id && !input.busyIds.has(player.id),
  );
  const runs: WideRun[] = [];

  const fullBack = available
    .filter(
      (player) =>
        toMatchRole(player.role) === "FB" && Math.sign(player.position.x - 50) === flank,
    )
    .sort(
      (left, right) =>
        metersBetween(left.position, input.ball) - metersBetween(right.position, input.ball) ||
        left.id - right.id,
    )[0];
  if (
    fullBack &&
    metersBetween(fullBack.position, input.ball) <= balance.maxStartMeters &&
    getPlayRoll(beat, fullBack.id, 11) <
      getFullBackRunChance({
        attackAwareness: fullBack.attackAwareness,
        staminaRatio: fullBack.staminaRatio,
        risk: input.risk,
        runBias: fullBack.runBias,
        teamWeight: input.teamWeight,
      })
  ) {
    // WA1: the ball is about to go to the winger, so he runs off him, not off the ball.
    const winger = input.teammates
      .filter(
        (player) =>
          toMatchRole(player.role) === "W" && (player.position.x - 50) * flank >= balance.wideOffset,
      )
      .sort((left, right) => (right.position.y - left.position.y) * forward || left.id - right.id)[0];
    const earlyY = Math.max(
      input.ball.y * forward + balance.earlyStep,
      winger ? winger.position.y * forward - balance.earlyBehindWinger : -Infinity,
    );
    const outside = isEarly || getPlayRoll(beat, fullBack.id, 13) < getOverlapShare(offCentre);
    runs.push({
      kind: outside ? "overlap" : "underlap",
      playerId: fullBack.id,
      target: {
        x: outside ? 50 + flank * 44 : 50 + flank * clamp(offCentre - 17, 15, 24),
        y: onside(isEarly ? earlyY * forward : input.ball.y + forward * balance.runPast),
      },
      state: outside ? "OVERLAP" : "UNDERLAP",
    });
    // WA3: somebody looks after the room he leaves; if the nearest man misses it, the next one is asked.
    const room = {
      x: 50 + flank * 27,
      y: clamp(input.ball.y - forward * balance.coverBehind, 6, 94),
    };
    const cover = available
      .filter((player) => ["DM", "CM"].includes(toMatchRole(player.role)))
      .map((player) => ({ player, meters: metersBetween(player.position, room) }))
      .filter((item) => item.meters <= balance.coverMaxMeters)
      .sort((left, right) => left.meters - right.meters || left.player.id - right.player.id)
      .slice(0, 2)
      .find(
        (item) =>
          getPlayRoll(beat, item.player.id, 17) <
          balance.coverBase + balance.coverAwareness * getPlayRead(item.player.attackAwareness),
      );
    if (cover) {
      runs.push({ kind: "cover", playerId: cover.player.id, target: room, state: "COVER_SPACE" });
    }
  }

  // WA4: the near post.
  if (!isEarly && goalDepth <= balance.nearPostBallDepth) {
    const post = { x: 50 + flank * 6.5, y: onside(goalY - forward * 7) };
    const forwardPlayer = available
      .filter((player) => ["ST", "AM"].includes(toMatchRole(player.role)) && !player.isOffside)
      .map((player) => ({
        player,
        meters:
          metersBetween(player.position, post) + (toMatchRole(player.role) === "ST" ? 0 : 6),
      }))
      .filter((item) => item.meters <= balance.nearPostMaxMeters)
      .sort((left, right) => left.meters - right.meters || left.player.id - right.player.id)[0];
    if (
      forwardPlayer &&
      getPlayRoll(beat, forwardPlayer.player.id, 19) <
        balance.nearPostBase +
          balance.nearPostAwareness * getPlayRead(forwardPlayer.player.attackAwareness)
    ) {
      runs.push({
        kind: "near_post",
        playerId: forwardPlayer.player.id,
        target: post,
        state: "ATTACK_SPACE",
      });
    }
  }
  return runs;
}

/** WA7: points for the winger to keep the ball until the full back is there. */
export function getOverlapWaitBonus(input: { metersBehind: number; closePressure: number }) {
  const balance = WIDE_ATTACK_BALANCE;
  if (input.metersBehind <= 1 || input.metersBehind > balance.waitMeters) return 0;
  return balance.waitBonus * clamp01(1 - input.closePressure / balance.waitMaxPressure);
}

/** WA5: points for the pass to a full back who has come level with or past the ball. */
export function getOverlapPassBonus(input: {
  side: "home" | "away";
  ball: PlayPoint;
  fullBack: PlayPoint;
  opponents: { role: string; position: PlayPoint }[];
}) {
  const forward = input.side === "home" ? -1 : 1;
  const ahead = (input.fullBack.y - input.ball.y) * forward;
  const nearest = Math.min(
    99,
    ...input.opponents
      .filter((opponent) => toMatchRole(opponent.role) !== "GK")
      .map((opponent) => metersBetween(opponent.position, input.fullBack)),
  );
  return (
    WIDE_ATTACK_BALANCE.overlapPassBonus * clamp01((ahead + 3) / 5) * clamp01((nearest - 2) / 5)
  );
}
