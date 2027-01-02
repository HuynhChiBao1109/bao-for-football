/**
 * Aerial duels where a lofted pass comes down (logic.md 25.21, AD1–AD9).
 *
 * Every step is a probability: who gets under the ball in time (AD1), whether
 * a defender contests it (AD2), who wins (AD3), what the winner makes of it
 * (AD4, AD5) and fouls (AD6). The engine samples it with a seeded random; the
 * passing AI prices the same model as an expected loss (AD9).
 */

import { getJumpReach } from "./match-jump-reach.util";
import { getLoftedFlightSeconds } from "./match-ball-flight.util";
import { FOUL_RATE, OWN_BOX_DUEL_EDGE } from "./match-constants";
import { isInPenaltyArea } from "./match-pitch.util";

export type AerialDuelPoint = { x: number; y: number };

export type AerialDuelPlayer = {
  id: number;
  position: AerialDuelPoint;
  velocity: AerialDuelPoint;
  /** 0–100 attributes; heading / jumping fall back when unknown. */
  speed: number;
  acceleration: number;
  heading?: number;
  jumping?: number;
  /** logic.md 25.63 JR1: centimetres. */
  height?: number;
  balance?: number;
  /** Ball control for a clean first touch (attacker only). */
  technique?: number;
  /** AD12: extra seconds before he moves, when he reads the flight late. */
  readDelaySeconds?: number;
};

export type AerialDuelInput = {
  from: AerialDuelPoint;
  landing: AerialDuelPoint;
  passStyle: string;
  receiver: AerialDuelPlayer;
  /** Outfield opponents (the keeper is handled apart, AD8). */
  defenders: AerialDuelPlayer[];
  /** Direction the passing side attacks along y: -1 toward y = 0, 1 toward y = 100. */
  attackDirection: -1 | 1;
  /** logic.md 8.5 AC4: logit added to the attacker's odds (Arc Cross); 0 when absent. */
  attackBonus?: number;
  /** logic.md 25.23 BF13: the pass frame's time in the air, when the engine knows it. */
  flightSeconds?: number;
};

export type AerialDuelOutcome =
  /** AD4: the attacker wins it. */
  | "attack_control"
  | "attack_header"
  | "attack_knock_down"
  /** AD5: the defender wins it. */
  | "defence_clear"
  | "defence_keep"
  | "defence_knock_down"
  /** AD6. */
  | "foul_by_attacker"
  | "foul_by_defender";

export type AerialDuelResolution = {
  defenderId: number;
  outcome: AerialDuelOutcome;
  /** Chance the attacker would win it, for labels and tests. */
  attackWinChance: number;
  /** AD1 seconds to spare; negative: he only just gets a head or a foot to it. */
  defenderSpare: number;
  /** False: the receiver never got there, the defender had it to himself. */
  receiverInTime: boolean;
};

export type AerialDuelEstimate = {
  contestChance: number;
  attackWinChance: number;
  foulChance: number;
  /** Chance the passing side loses the ball because of the duel (AD9). */
  lossChance: number;
  defenderId: number | null;
};

export const AERIAL_DUEL_MODEL = Object.freeze({
  /** Ball speed of a lofted pass, pitch units per second. */
  loftedPassSpeed: 24,
  /** Reading the flight of a lofted ball takes longer than reacting to a ground pass. */
  reactionSeconds: 0.5,
  /** Reach of a jump and a stretch, pitch units. */
  reach: 1.7,
  minRunSpeed: 6,
  runSpeedBySpeedStat: 6,
  /** He has to arrive and jump, so he runs at this share of his top speed. */
  runSpeedShare: 0.7,
  /** AD1: spare seconds that move the in-time chance from 50 % to ~73 %. */
  readinessSeconds: 0.2,
  /** AD3. */
  ratingScale: 18,
  /** Being there in time is already AD1: here timing only tilts the duel. */
  spareScale: 0.6,
  maxSpareTerm: 1.2,
  runUpScale: 8,
  maxRunUpTerm: 0.5,
  attackRunOnBonus: 0.15,
  defenceFacingBias: -0.05,
  /**
   * logic.md 25.63 AD18: a ball played forward comes at the attacker from
   * behind his back and straight at the defender, who sees it all the way and
   * jumps into it: off the attacker's odds (logit) for a ball straight forward,
   * nothing for one from the side (a cross) or back.
   */
  backToBall: 0.75,
  /** AD18: a defender under a ball dropping this far behind him (units) has his back to it too. */
  overHeadUnits: 7,
  /** …and one running this fast toward his own goal (units / s) mostly has. */
  runningBackSpeed: 7,
  runningBackShare: 0.6,
  /** AD6: foul share of contested duels, rising with the rating gap. */
  foulBase: 0.06,
  foulByGap: 0.03,
  foulGapScale: 30,
  /** AD9: share of knock-downs that end with the other side. */
  knockDownLossShare: 0.55,
  /** Distance to the attacking goal (m) under which a header goes for goal. */
  headerGoalMeters: 24,
});

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

function logistic(value: number) {
  return 1 / (1 + Math.exp(-value));
}

function distance(left: AerialDuelPoint, right: AerialDuelPoint) {
  return Math.hypot(left.x - right.x, left.y - right.y);
}

function metres(left: AerialDuelPoint, right: AerialDuelPoint) {
  return Math.hypot((left.x - right.x) * 0.68, (left.y - right.y) * 1.05);
}

function runSpeed(player: AerialDuelPlayer) {
  const model = AERIAL_DUEL_MODEL;
  return (
    (model.minRunSpeed +
      (clamp(player.speed, 0, 100) / 100) * model.runSpeedBySpeedStat * 0.7 +
      (clamp(player.acceleration, 0, 100) / 100) * model.runSpeedBySpeedStat * 0.3) *
    model.runSpeedShare
  );
}

/** Heading·0.4 + jump with the height (25.63 JR1)·0.35 + balance·0.25 (AD3). */
export function getAerialDuelRating(player: AerialDuelPlayer) {
  const heading = player.heading ?? 60;
  const jumping = getJumpReach({ jumping: player.jumping ?? heading, height: player.height });
  const balance = player.balance ?? 60;
  return heading * 0.4 + jumping * 0.35 + balance * 0.25;
}

/**
 * logic.md 25.23 BF13: the same time in the air the pass frame shows (BF10);
 * without the passer's kick (an AI estimate) the average kick.
 */
export function getFlightSeconds(
  input: Pick<AerialDuelInput, "from" | "landing"> &
    Partial<Pick<AerialDuelInput, "passStyle" | "flightSeconds">>,
) {
  if (input.flightSeconds != null) return input.flightSeconds;
  return getLoftedFlightSeconds(
    metres(input.from, input.landing),
    input.passStyle === "cross" ? "cross" : "lofted",
  );
}

/** AD1: seconds to spare when the ball comes down (negative: too late). */
export function getSpareSeconds(player: AerialDuelPlayer, landing: AerialDuelPoint, flight: number) {
  const model = AERIAL_DUEL_MODEL;
  // AD12: a late read keeps him on his old course a little longer.
  const reaction = model.reactionSeconds + Math.max(0, player.readDelaySeconds ?? 0);
  const start = {
    x: player.position.x + player.velocity.x * reaction,
    y: player.position.y + player.velocity.y * reaction,
  };
  const gap = Math.max(0, distance(start, landing) - model.reach);
  return flight - (reaction + gap / runSpeed(player));
}

/** AD12–AD13: who reads the flight, who attacks the ball, who covers. */
export const LOFTED_READ_MODEL = Object.freeze({
  /** Metres from the landing point at which a read stops being easy. */
  easyMeters: 10,
  baseRead: 0.3,
  awarenessRead: 0.6,
  minRead: 0.05,
  maxRead: 0.99,
  /** Late read: delay = lateBase + lateAwareness × (1 − awareness). */
  lateBase: 0.4,
  lateAwareness: 0.4,
  /** The cover stands this far goal-side of the landing point (pitch units). */
  coverDepth: 4,
  /** A defender this close to the receiver is his marker and stays with him. */
  markerUnits: 4,
  /** Nobody attacks a ball he cannot get near (spare seconds below this). */
  minGoerSpare: -1,
});

export type LoftedReadDefender = AerialDuelPlayer & {
  /** 0–100 defenseAwareness. */
  awareness: number;
};

export type LoftedDefencePlan = {
  /** AD12: read delay per defender (0 when he read it at once). */
  delays: Map<number, number>;
  goerId: number | null;
  coverId: number | null;
  coverPoint: AerialDuelPoint | null;
  markerId: number | null;
  /** AD17: how late the receiver reads where his own pass really drops. */
  receiverDelay: number;
};

/** AD12: chance he reads where the ball will come down at once. */
export function getLoftedReadChance(input: {
  distanceMeters: number;
  /** 0–100 defenseAwareness. */
  awareness: number;
}) {
  const model = LOFTED_READ_MODEL;
  const ease = clamp(1 - input.distanceMeters / model.easyMeters, 0, 1);
  return clamp(
    ease + (1 - ease) * (model.baseRead + (model.awarenessRead * clamp(input.awareness, 0, 100)) / 100),
    model.minRead,
    model.maxRead,
  );
}

/** AD12: how late a defender who misreads it starts. */
export function getLateReadSeconds(awareness: number) {
  const model = LOFTED_READ_MODEL;
  return model.lateBase + model.lateAwareness * (1 - clamp(awareness, 0, 100) / 100);
}

/** AD12–AD13: sampled reading of a lofted ball by the defending side. */
export function planLoftedBallDefence(
  input: {
    from: AerialDuelPoint;
    landing: AerialDuelPoint;
    receiver: AerialDuelPlayer;
    defenders: LoftedReadDefender[];
    attackDirection: -1 | 1;
    passStyle?: string;
    flightSeconds?: number;
    /** AD17: the receiver's attackAwareness (0–100); he reads his pass like AD12. */
    receiverAwareness?: number;
  },
  random: () => number,
): LoftedDefencePlan {
  const model = LOFTED_READ_MODEL;
  const flight = getFlightSeconds(input);
  const delays = new Map<number, number>();
  // AD17: a ball dropping on him is read at once; one well off his spot
  // takes awareness to read in time.
  const receiverAwareness = input.receiverAwareness ?? 60;
  const receiverReads =
    random() <
    getLoftedReadChance({
      distanceMeters: metres(input.receiver.position, input.landing),
      awareness: receiverAwareness,
    });
  const receiverDelay = receiverReads ? 0 : getLateReadSeconds(receiverAwareness);
  const ranked = input.defenders
    .map((defender) => {
      const read =
        random() <
        getLoftedReadChance({
          distanceMeters: metres(defender.position, input.landing),
          awareness: defender.awareness,
        });
      const delay = read ? 0 : getLateReadSeconds(defender.awareness);
      delays.set(defender.id, delay);
      return {
        defender,
        spare: getSpareSeconds({ ...defender, readDelaySeconds: delay }, input.landing, flight),
      };
    })
    .sort((left, right) => right.spare - left.spare || left.defender.id - right.defender.id);
  const marker =
    input.defenders
      .map((defender) => ({ defender, gap: distance(defender.position, input.receiver.position) }))
      .filter((item) => item.gap <= model.markerUnits)
      .sort((left, right) => left.gap - right.gap)[0]?.defender ?? null;
  const goer = ranked[0] && ranked[0].spare >= model.minGoerSpare ? ranked[0].defender : null;
  const cover =
    ranked.find(
      (item) =>
        item.defender.id !== goer?.id &&
        item.defender.id !== marker?.id &&
        item.spare >= model.minGoerSpare,
    )?.defender ?? null;
  return {
    delays,
    goerId: goer?.id ?? null,
    coverId: cover?.id ?? null,
    // Goal-side of the landing point: the attack runs toward the defenders' goal.
    coverPoint: cover
      ? {
          x: input.landing.x,
          y: clamp(input.landing.y + input.attackDirection * model.coverDepth, 3, 97),
        }
      : null,
    markerId: marker?.id ?? null,
    receiverDelay,
  };
}

/** AD1: chance he is under the ball in time. */
export function getInTimeChance(spareSeconds: number) {
  return logistic(spareSeconds / AERIAL_DUEL_MODEL.readinessSeconds);
}

/** Speed toward the landing point, pitch units per second. */
function runUp(player: AerialDuelPlayer, landing: AerialDuelPoint) {
  const dx = landing.x - player.position.x;
  const dy = landing.y - player.position.y;
  const length = Math.hypot(dx, dy);
  if (length < 0.5) return Math.hypot(player.velocity.x, player.velocity.y) * 0.5;
  return (player.velocity.x * dx + player.velocity.y * dy) / length;
}

type Contesters = {
  flight: number;
  receiverSpare: number;
  ranked: { defender: AerialDuelPlayer; spare: number; inTime: number }[];
  contestChance: number;
};

function rankContesters(input: AerialDuelInput): Contesters {
  const flight = getFlightSeconds(input);
  const ranked = input.defenders
    .map((defender) => {
      const spare = getSpareSeconds(defender, input.landing, flight);
      return { defender, spare, inTime: getInTimeChance(spare) };
    })
    .sort((left, right) => right.inTime - left.inTime || left.defender.id - right.defender.id);
  const first = ranked[0]?.inTime ?? 0;
  const second = ranked[1]?.inTime ?? 0;
  return {
    flight,
    receiverSpare: getSpareSeconds(input.receiver, input.landing, flight),
    ranked,
    // AD2: the two quickest opponents may each get there.
    contestChance: 1 - (1 - first) * (1 - second),
  };
}

/**
 * AD18: 0–1: how much better the defender sees the ball than the attacker: full
 * for a ball straight forward onto a defender who is behind it.
 */
export function getFacingEdge(input: {
  from?: AerialDuelPoint;
  landing: AerialDuelPoint;
  defender: Pick<AerialDuelPlayer, "position" | "velocity">;
  attackDirection: -1 | 1;
}) {
  if (!input.from) return 0;
  const model = AERIAL_DUEL_MODEL;
  const length = metres(input.from, input.landing);
  if (length < 1) return 0;
  const forward = clamp(
    ((input.landing.y - input.from.y) * 1.05 * input.attackDirection) / length,
    0,
    1,
  );
  const behindHim = (input.landing.y - input.defender.position.y) * input.attackDirection;
  const runningBack = input.defender.velocity.y * input.attackDirection;
  const turned = Math.max(
    clamp(behindHim / model.overHeadUnits, 0, 1),
    clamp(runningBack / model.runningBackSpeed, 0, 1) * model.runningBackShare,
  );
  return forward * (1 - turned);
}

/** AD3: chance the attacker wins the duel against this defender. */
export function getAttackWinChance(input: {
  receiver: AerialDuelPlayer;
  defender: AerialDuelPlayer;
  receiverSpare: number;
  defenderSpare: number;
  landing: AerialDuelPoint;
  /** AD18: where the ball comes from; unknown: nobody has an edge. */
  from?: AerialDuelPoint;
  attackDirection: -1 | 1;
  /** logic.md 8.5 AC4: logit bonus (Arc Cross). */
  bonus?: number;
}) {
  const model = AERIAL_DUEL_MODEL;
  const ratingTerm =
    (getAerialDuelRating(input.receiver) - getAerialDuelRating(input.defender)) /
    model.ratingScale;
  const spareTerm = clamp(
    (input.receiverSpare - input.defenderSpare) / model.spareScale,
    -model.maxSpareTerm,
    model.maxSpareTerm,
  );
  const runUpTerm = clamp(
    (runUp(input.receiver, input.landing) - runUp(input.defender, input.landing)) /
      model.runUpScale,
    -model.maxRunUpTerm,
    model.maxRunUpTerm,
  );
  const facingEdge = getFacingEdge(input);
  // An attacker running on to a ball from the side is not caught flat-footed;
  // a ball from behind him he has to look for over his shoulder (AD18).
  const runOn = clamp((input.receiver.velocity.y * input.attackDirection) / 6, 0, 1);
  const chance = logistic(
    ratingTerm +
      spareTerm +
      runUpTerm +
      runOn * model.attackRunOnBonus * (1 - facingEdge) +
      model.defenceFacingBias -
      model.backToBall * facingEdge +
      (input.bonus ?? 0),
  );
  // logic.md 25.54 VC4: the box he attacks belongs to its defenders.
  return isInPenaltyArea(input.landing, input.attackDirection === -1 ? "home" : "away")
    ? Math.max(chance * 0.5, chance - OWN_BOX_DUEL_EDGE.aerial)
    : chance;
}

/** AD6: chance a contested duel ends in a foul. */
export function getAerialFoulChance(receiver: AerialDuelPlayer, defender: AerialDuelPlayer) {
  const model = AERIAL_DUEL_MODEL;
  const gap = Math.abs(getAerialDuelRating(receiver) - getAerialDuelRating(defender));
  return FOUL_RATE * (model.foulBase + model.foulByGap * clamp(gap / model.foulGapScale, 0, 1));
}

/** 0–1: how close the landing point is to the defenders' own goal. */
function getDefensiveDanger(input: AerialDuelInput) {
  const defendedGoalY = input.attackDirection === -1 ? 4 : 96;
  const depthMeters = Math.abs(input.landing.y - defendedGoalY) * 1.05;
  return clamp((34 - depthMeters) / 22, 0, 1);
}

/** AD4 weights for the attacker who won it (sum normalised by the caller). */
export function getAttackOutcomeWeights(input: AerialDuelInput, attackWinChance: number) {
  const technique = input.receiver.technique ?? 65;
  const heading = input.receiver.heading ?? 60;
  const goal = { x: 50, y: input.attackDirection === -1 ? 4 : 96 };
  const nearGoal = clamp(
    (AERIAL_DUEL_MODEL.headerGoalMeters - metres(input.landing, goal)) / 12,
    0,
    1,
  );
  return {
    attack_control: Math.max(0.05, 0.45 + 0.4 * (attackWinChance - 0.5) + (technique - 65) / 150),
    attack_header: Math.max(
      0.05,
      0.18 + (heading - 65) / 150 + (input.passStyle === "cross" ? 0.25 : 0) + nearGoal * 0.25,
    ),
    attack_knock_down: Math.max(0.05, 0.22 + 0.35 * (1 - attackWinChance)),
  };
}

/** AD5 weights for the defender who won it. */
export function getDefenceOutcomeWeights(
  input: AerialDuelInput,
  defender: AerialDuelPlayer,
  defenceWinChance: number,
) {
  const danger = getDefensiveDanger(input);
  const heading = defender.heading ?? 60;
  return {
    defence_clear: Math.max(0.05, 0.25 + 0.55 * danger + (heading - 65) / 200),
    defence_keep: Math.max(0.05, 0.35 + 0.3 * (1 - danger) + 0.3 * (defenceWinChance - 0.5)),
    defence_knock_down: Math.max(0.05, 0.18 + 0.3 * (1 - defenceWinChance)),
  };
}

function pickWeighted<T extends string>(weights: Record<T, number>, random: () => number): T {
  const entries = Object.entries(weights) as [T, number][];
  const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = random() * total;
  for (const [key, weight] of entries) {
    roll -= weight;
    if (roll <= 0) return key;
  }
  return entries[entries.length - 1][0];
}

function share<T extends string>(weights: Record<T, number>, key: T) {
  const total = Object.values<number>(weights).reduce((sum, weight) => sum + weight, 0);
  return total > 0 ? weights[key] / total : 0;
}

/**
 * AD1–AD7: samples the duel. Null when no opponent gets there: the receiver
 * then controls it as usual (or races for it when he is late himself).
 */
export function resolveAerialDuel(
  input: AerialDuelInput,
  random: () => number,
): AerialDuelResolution | null {
  const contesters = rankContesters(input);
  if (!contesters.ranked.length || random() >= contesters.contestChance) return null;
  // The quicker opponent is more often the one who goes up for it.
  const [first, second] = contesters.ranked;
  const pick =
    second && random() < second.inTime / (first.inTime + second.inTime) ? second : first;
  return settleAerialDuel(
    input,
    pick.defender,
    contesters.receiverSpare,
    pick.spare,
    getInTimeChance(contesters.receiverSpare),
    random,
  );
}

/** AD16: the duel where the ball drops, from where everybody really is. */
export const AERIAL_DROP_MODEL = Object.freeze({
  /** A player this close (pitch units) is under the ball half the time… */
  reach: 2.2,
  /** …and the chance falls off this fast with every unit further. */
  presenceScale: 0.6,
  /** Pitch units per second used to turn a distance into seconds for AD3. */
  closingSpeed: 8,
  /** AD9: what the passer expects a defender to lose reading the ball. */
  predictedReactionSeconds: 0.25,
});

/** AD16: chance a player this far from the drop gets to it, head or foot. */
export function getDropPresenceChance(gapUnits: number) {
  const model = AERIAL_DROP_MODEL;
  return logistic((model.reach - Math.max(0, gapUnits)) / model.presenceScale);
}

/**
 * AD16: the same duel (AD3–AD7) decided where the ball comes down, with every
 * player where the flight frame really left him (`gaps`, pitch units).
 */
export function resolveAerialDuelAtDrop(
  input: AerialDuelInput & {
    receiverGap: number;
    defenderGaps: Map<number, number>;
    /** logic.md 25.57 TC3: he and the receiver are both under it: they go up for it, for certain. */
    jumperId?: number | null;
  },
  random: () => number,
): AerialDuelResolution | null {
  const model = AERIAL_DROP_MODEL;
  const ranked = input.defenders
    .map((defender) => {
      const gap = input.defenderGaps.get(defender.id) ?? 99;
      return { defender, gap, presence: getDropPresenceChance(gap) };
    })
    .sort((left, right) => right.presence - left.presence || left.defender.id - right.defender.id);
  const [first, second] = ranked;
  if (!first) return null;
  const jumper = ranked.find((item) => item.defender.id === input.jumperId) ?? null;
  const contestChance = jumper
    ? 1
    : 1 - (1 - first.presence) * (1 - (second?.presence ?? 0));
  if (random() >= contestChance) return null;
  const pick =
    jumper ??
    (second && random() < second.presence / (first.presence + second.presence) ? second : first);
  // Distance to the drop stands in for seconds to spare: closer is earlier.
  const spare = (gap: number) => (model.reach - gap) / model.closingSpeed;
  return settleAerialDuel(
    input,
    pick.defender,
    spare(input.receiverGap),
    spare(pick.gap),
    jumper ? 1 : getDropPresenceChance(input.receiverGap),
    random,
  );
}

/** AD3–AD7 once it is known who goes up against whom. */
function settleAerialDuel(
  input: AerialDuelInput,
  defender: AerialDuelPlayer,
  receiverSpare: number,
  defenderSpare: number,
  receiverPresence: number,
  random: () => number,
): AerialDuelResolution {
  const attackWinChance = getAttackWinChance({
    receiver: input.receiver,
    defender,
    receiverSpare,
    defenderSpare,
    landing: input.landing,
    from: input.from,
    attackDirection: input.attackDirection,
    bonus: input.attackBonus,
  });
  const base = { defenderId: defender.id, attackWinChance, defenderSpare };
  // AD1 for the receiver too: only a player who gets there can win it.
  if (random() >= receiverPresence) {
    return {
      ...base,
      outcome: pickWeighted(getDefenceOutcomeWeights(input, defender, 1), random),
      receiverInTime: false,
    };
  }
  if (random() < getAerialFoulChance(input.receiver, defender)) {
    // The one losing the duel is the one who holds or pushes.
    const attackerFouls = random() < clamp(1 - attackWinChance, 0.25, 0.75);
    return {
      ...base,
      outcome: attackerFouls ? "foul_by_attacker" : "foul_by_defender",
      receiverInTime: true,
    };
  }
  const outcome =
    random() < attackWinChance
      ? pickWeighted(getAttackOutcomeWeights(input, attackWinChance), random)
      : pickWeighted(getDefenceOutcomeWeights(input, defender, 1 - attackWinChance), random);
  return { ...base, outcome, receiverInTime: true };
}

/**
 * AD9 / AD16: where each player will be when the ball drops, if he reads it
 * and runs for it the whole flight (BF15 movement, AD13 sprint).
 */
export function predictDropGap(
  player: AerialDuelPlayer,
  landing: AerialDuelPoint,
  flightSeconds: number,
) {
  const model = AERIAL_DROP_MODEL;
  const running = Math.max(
    0,
    flightSeconds - model.predictedReactionSeconds - Math.max(0, player.readDelaySeconds ?? 0),
  );
  return Math.max(0, distance(player.position, landing) - running * model.closingSpeed);
}

/** AD9: the same model as an expectation, for the passing AI. */
export function estimateAerialDuel(input: AerialDuelInput): AerialDuelEstimate {
  const model = AERIAL_DROP_MODEL;
  const flight = getFlightSeconds(input);
  const ranked = input.defenders
    .map((defender) => {
      const gap = predictDropGap(defender, input.landing, flight);
      return { defender, gap, presence: getDropPresenceChance(gap) };
    })
    .sort((left, right) => right.presence - left.presence || left.defender.id - right.defender.id);
  const first = ranked[0];
  if (!first) {
    return { contestChance: 0, attackWinChance: 1, foulChance: 0, lossChance: 0, defenderId: null };
  }
  const receiverGap = predictDropGap(input.receiver, input.landing, flight);
  const spare = (gap: number) => (model.reach - gap) / model.closingSpeed;
  const contesters = {
    contestChance: 1 - (1 - first.presence) * (1 - (ranked[1]?.presence ?? 0)),
    receiverSpare: spare(receiverGap),
  };
  const attackWinChance = getAttackWinChance({
    receiver: input.receiver,
    defender: first.defender,
    receiverSpare: contesters.receiverSpare,
    defenderSpare: spare(first.gap),
    landing: input.landing,
    from: input.from,
    attackDirection: input.attackDirection,
    bonus: input.attackBonus,
  });
  const foulChance = getAerialFoulChance(input.receiver, first.defender);
  const attackFoulShare = clamp(1 - attackWinChance, 0.25, 0.75);
  const defenceWeights = getDefenceOutcomeWeights(input, first.defender, 1 - attackWinChance);
  const attackWeights = getAttackOutcomeWeights(input, attackWinChance);
  const knockDownLoss = AERIAL_DUEL_MODEL.knockDownLossShare;
  const defenceLoss =
    1 - share(defenceWeights, "defence_knock_down") * (1 - knockDownLoss);
  const attackLoss = share(attackWeights, "attack_knock_down") * knockDownLoss;
  const receiverInTime = getDropPresenceChance(receiverGap);
  const unopposedDefenceLoss =
    1 -
    share(getDefenceOutcomeWeights(input, first.defender, 1), "defence_knock_down") *
      (1 - knockDownLoss);
  const lossInDuel =
    (1 - receiverInTime) * unopposedDefenceLoss +
    receiverInTime *
      (foulChance * attackFoulShare +
        (1 - foulChance) * ((1 - attackWinChance) * defenceLoss + attackWinChance * attackLoss));
  return {
    contestChance: contesters.contestChance,
    attackWinChance,
    foulChance,
    lossChance: clamp(contesters.contestChance * lossInDuel, 0, 1),
    defenderId: first.defender.id,
  };
}

/** AD19: what the passer makes of a high ball forward that will be fought for. */
export const AERIAL_SENSE_BALANCE = Object.freeze({
  /** A chance of losing it in the air up to this is part of the game. */
  freeLoss: 0.3,
  /** Points a ball he is sure to lose costs a passer who sees it all. */
  points: 30,
  /** Share of it a passer without vision sees; the rest comes with vision. */
  blindShare: 0.35,
  /** A side told to play direct still tries it: this share off at full directness. */
  directShare: 0.45,
});

/** AD19: chance that a defender goes up for it and wins it. */
export function getAerialLossChance(input: AerialDuelInput): number {
  const estimate = estimateAerialDuel(input);
  return estimate.contestChance * (1 - estimate.attackWinChance);
}

/** AD19: points the passer takes off that ball. */
export function getAerialSensePenalty(input: {
  aerialLoss: number;
  /** 0–100. */
  vision: number;
  /** 0–1: the team's directness. */
  directness: number;
}): number {
  const balance = AERIAL_SENSE_BALANCE;
  const risk = clamp((input.aerialLoss - balance.freeLoss) / (1 - balance.freeLoss), 0, 1);
  const seen =
    balance.blindShare + (1 - balance.blindShare) * clamp((input.vision - 40) / 50, 0, 1);
  return balance.points * risk * seen * (1 - balance.directShare * clamp(input.directness, 0, 1));
}
