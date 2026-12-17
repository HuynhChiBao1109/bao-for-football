/**
 * Aerial duels where a lofted pass comes down (logic.md 25.21, AD1–AD9).
 *
 * Every step is a probability: who gets under the ball in time (AD1), whether
 * a defender contests it (AD2), who wins (AD3), what the winner makes of it
 * (AD4, AD5) and fouls (AD6). The engine samples it with a seeded random; the
 * passing AI prices the same model as an expected loss (AD9).
 */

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
  balance?: number;
  /** Ball control for a clean first touch (attacker only). */
  technique?: number;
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
  defenceFacingBias: -0.3,
  /** AD6: foul share of contested duels, rising with the rating gap. */
  foulBase: 0.05,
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

/** Heading·0.4 + jumping·0.35 + balance·0.25 (AD3). */
export function getAerialDuelRating(player: AerialDuelPlayer) {
  const heading = player.heading ?? 60;
  const jumping = player.jumping ?? heading;
  const balance = player.balance ?? 60;
  return heading * 0.4 + jumping * 0.35 + balance * 0.25;
}

export function getFlightSeconds(input: Pick<AerialDuelInput, "from" | "landing">) {
  return distance(input.from, input.landing) / AERIAL_DUEL_MODEL.loftedPassSpeed;
}

/** AD1: seconds to spare when the ball comes down (negative: too late). */
export function getSpareSeconds(player: AerialDuelPlayer, landing: AerialDuelPoint, flight: number) {
  const model = AERIAL_DUEL_MODEL;
  const start = {
    x: player.position.x + player.velocity.x * model.reactionSeconds,
    y: player.position.y + player.velocity.y * model.reactionSeconds,
  };
  const gap = Math.max(0, distance(start, landing) - model.reach);
  return flight - (model.reactionSeconds + gap / runSpeed(player));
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

/** AD3: chance the attacker wins the duel against this defender. */
export function getAttackWinChance(input: {
  receiver: AerialDuelPlayer;
  defender: AerialDuelPlayer;
  receiverSpare: number;
  defenderSpare: number;
  landing: AerialDuelPoint;
  attackDirection: -1 | 1;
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
  // The defender usually faces the ball; an attacker running on to it is not
  // caught with his back to the play.
  const runOn = clamp((input.receiver.velocity.y * input.attackDirection) / 6, 0, 1);
  return logistic(
    ratingTerm +
      spareTerm +
      runUpTerm +
      runOn * model.attackRunOnBonus +
      model.defenceFacingBias,
  );
}

/** AD6: chance a contested duel ends in a foul. */
export function getAerialFoulChance(receiver: AerialDuelPlayer, defender: AerialDuelPlayer) {
  const model = AERIAL_DUEL_MODEL;
  const gap = Math.abs(getAerialDuelRating(receiver) - getAerialDuelRating(defender));
  return model.foulBase + model.foulByGap * clamp(gap / model.foulGapScale, 0, 1);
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
  const defender = pick.defender;
  const attackWinChance = getAttackWinChance({
    receiver: input.receiver,
    defender,
    receiverSpare: contesters.receiverSpare,
    defenderSpare: pick.spare,
    landing: input.landing,
    attackDirection: input.attackDirection,
  });
  const base = { defenderId: defender.id, attackWinChance, defenderSpare: pick.spare };
  // AD1 for the receiver too: only a player who gets there can win it.
  if (random() >= getInTimeChance(contesters.receiverSpare)) {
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

/** AD9: the same model as an expectation, for the passing AI. */
export function estimateAerialDuel(input: AerialDuelInput): AerialDuelEstimate {
  const contesters = rankContesters(input);
  const first = contesters.ranked[0];
  if (!first) {
    return { contestChance: 0, attackWinChance: 1, foulChance: 0, lossChance: 0, defenderId: null };
  }
  const attackWinChance = getAttackWinChance({
    receiver: input.receiver,
    defender: first.defender,
    receiverSpare: contesters.receiverSpare,
    defenderSpare: first.spare,
    landing: input.landing,
    attackDirection: input.attackDirection,
  });
  const foulChance = getAerialFoulChance(input.receiver, first.defender);
  const attackFoulShare = clamp(1 - attackWinChance, 0.25, 0.75);
  const defenceWeights = getDefenceOutcomeWeights(input, first.defender, 1 - attackWinChance);
  const attackWeights = getAttackOutcomeWeights(input, attackWinChance);
  const knockDownLoss = AERIAL_DUEL_MODEL.knockDownLossShare;
  const defenceLoss =
    1 - share(defenceWeights, "defence_knock_down") * (1 - knockDownLoss);
  const attackLoss = share(attackWeights, "attack_knock_down") * knockDownLoss;
  const receiverInTime = getInTimeChance(contesters.receiverSpare);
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
