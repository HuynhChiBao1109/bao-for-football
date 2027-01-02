/**
 * logic.md 30 BL11: "he sees the goal and has a go". The utility AI alone only
 * shoots the best chances (measured: mean xG 0.188 a shot, 5.7 shots a team).
 * Here every decision with a shot on draws one chance to take it at once; the
 * chance grows with the quality of the shot and the player's own tendencies.
 * Pure numbers in, a probability out.
 */

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

/**
 * Set against the 200-match batch (seed 20261216) and the shot probe of
 * logic.md 30.1: decisions with a shot on by xG band and how often they
 * became a shot (2 % under 0.008, 5 % to 0.025, 32 % to 0.05, 42–58 % above).
 */
export const SHOT_SELECTION_BALANCE = Object.freeze({
  /** Chance to shoot at once by the shot's xG: [xG, chance], linear in between. */
  haveAGoCurve: [
    [0.008, 0.09],
    // logic.md 25.61 SB9: fewer balls lost, more of the attacks end in a shot (was 0.24, 0.34, 0.46).
    // logic.md 25.64: and again with the turns back (was 0.44, 0.56, 0.62, 0.66, 0.86).
    [0.025, 0.62],
    [0.05, 0.69],
    // logic.md 25.58 AF11: and so is a good one (0.1 was 0.36, 0.2 was 0.55, 0.35 was 0.82).
    [0.1, 0.74],
    // logic.md 25.42 CC4: a clear chance is hit at once far more often (was 0.38 / 0.4).
    [0.2, 0.79],
    [0.35, 0.9],
  ] as ReadonlyArray<readonly [number, number]>,
  /** Per unit of the player's shootBias above 1 (a shooter has a go more often). */
  shootBiasWeight: 0.6,
  shootBiasMin: 0.6,
  shootBiasMax: 1.5,
  /** Per unit of the team's shootingPriority above 0.5. */
  shootingPriorityWeight: 0.5,
  /** A poor finisher … a great one: × finishMin … finishMin + finishGain. */
  finishMin: 0.85,
  finishGain: 0.3,
  /** Beyond this distance the long-shot quality (0–1) decides: × longShotMin … + longShotGain. */
  longShotMeters: 20,
  longShotMin: 0.45,
  longShotGain: 0.8,
  /** A defender closing in makes it now or never: per unit of close pressure. */
  pressureWeight: 0.25,
  /** A team-mate in a clearly better spot: up to this share less, full at this xG advantage. */
  betterPassWeight: 0.7,
  betterPassXgScale: 0.12,
  /**
   * An open run to a better shot (S1): up to this share less. 0.75 measured
   * the same number of shots at a lower xG each (0.157 against 0.188): the
   * early shot replaced the better one he was running to.
   */
  carryOnWeight: 0.95,
  minChance: 0.01,
  maxChance: 0.9,
  /** A shot he decided to take wins the decision by this much. */
  winMargin: 6,
});

/**
 * logic.md 25.58 AF9: from range only a man who is really free has a go.
 * Measured before: half of the open-play shots came from outside the box,
 * strikers shot from 18.4 m on average.
 */
export const FREE_LONG_SHOT_BALANCE = Object.freeze({
  /** AF9: from this distance (m) it counts, fully from there. */
  fromMeters: 17,
  fullMeters: 22,
  /** AF9: an opponent this near (m) leaves him no room, this far all of it. */
  tightMeters: 2.5,
  freeMeters: 7,
  /** AF9: share of the chance to have a go that a man without room loses... */
  haveAGoShare: 0.15,
  /** ...less for a striker of the ball from range (× 1 − this × long-shot quality). */
  qualityShare: 0.4,
  /** AF9: points the shot loses in the comparison with the other options. */
  points: 1.5,
});

/** AF9: 0–1, how much a shot from here is one he should not hurry. */
export function getCrowdedLongShotShare(input: {
  distanceMeters: number;
  /** Nearest outfield opponent ahead of him (m). */
  roomMeters: number;
  /** 0–1. */
  longShotQuality: number;
}) {
  const balance = FREE_LONG_SHOT_BALANCE;
  const range = clamp(
    (input.distanceMeters - balance.fromMeters) / (balance.fullMeters - balance.fromMeters),
    0,
    1,
  );
  const tight = clamp(
    (balance.freeMeters - input.roomMeters) / (balance.freeMeters - balance.tightMeters),
    0,
    1,
  );
  return range * tight * (1 - balance.qualityShare * clamp(input.longShotQuality, 0, 1));
}

/**
 * logic.md 25.42 (CC1–CC4): with a clear chance he shoots. Measured over 200
 * matches before: one clear chance in six ended in a pass, and 84 % of those
 * passes led to a worse chance than the shot. Past 0.08 xG every shot scores
 * about the same on the 0–100 scale while a pass kept earning points for the
 * team-mate's (smaller) chance, so the pass won by a few points.
 */
export const CLEAR_SHOT_BALANCE = Object.freeze({
  /** CC1: a shot starts to be a clear chance here and is one here (xG), smooth in between. */
  fromXg: 0.12,
  fullXg: 0.26,
  /** CC2: chance that he sees the shot is the better choice: base, plus per point of finish / attack awareness above 50 (/50). */
  readBase: 0.86,
  readFinish: 0.06,
  readAwareness: 0.06,
  /** CC2: closed down he sees it a little less; one who likes to set others up looks for them more. */
  readPressure: 0.06,
  readAssistBias: 0.12,
  readMin: 0.6,
  readMax: 0.98,
  /** CC3: points a pass loses when it gives up a clear chance for a worse one. */
  passUpPenalty: 40,
  /** CC3: a pass is worth it from this much better (its completion × the receiver's xG − his own xG)… */
  worthItXg: 0.03,
  /** …and loses the full points when it falls this far short of that. */
  fullPenaltyXg: 0.1,
});

/** CC1: 0 for an ordinary shot … 1 for a clear chance. */
export function getClearShotShare(expectedGoal: number): number {
  const { fromXg, fullXg } = CLEAR_SHOT_BALANCE;
  const share = clamp((expectedGoal - fromXg) / (fullXg - fromXg), 0, 1);
  return share * share * (3 - 2 * share);
}

/** CC2: chance that the carrier sees that the shot, not the pass, is the chance. */
export function getClearShotReadChance(input: {
  finish: number;
  attackAwareness: number;
  closePressure?: number;
  /** Personality: 1 is neutral. */
  assistBias?: number;
}): number {
  const balance = CLEAR_SHOT_BALANCE;
  return clamp(
    balance.readBase +
      (balance.readFinish * (input.finish - 50)) / 50 +
      (balance.readAwareness * (input.attackAwareness - 50)) / 50 -
      balance.readPressure * clamp(input.closePressure ?? 0, 0, 1) -
      balance.readAssistBias * ((input.assistBias ?? 1) - 1),
    balance.readMin,
    balance.readMax,
  );
}

/**
 * CC3: points a pass loses for giving up a clear chance: none when it clearly
 * makes a better one (a square ball to a man with the goal open), all of them
 * when the team-mate's chance is well short of his own.
 */
export function getPassedUpChancePenalty(input: {
  /** xG of the best shot he has now. */
  shotXg: number;
  /** Completion × xG of the team-mate's shot. */
  passChanceXg: number;
}): number {
  const balance = CLEAR_SHOT_BALANCE;
  const short = input.shotXg + balance.worthItXg - input.passChanceXg;
  return (
    balance.passUpPenalty *
    getClearShotShare(input.shotXg) *
    clamp(short / balance.fullPenaltyXg, 0, 1)
  );
}

/**
 * logic.md 30 BL13: a defender close in front of the shooter throws himself at
 * the shot. Measured before: 7.5 % of shots were blocked, all by defenders
 * already standing in the lane (real football: about a quarter of shots).
 */
export const SHOT_BLOCK_BALANCE = Object.freeze({
  /** A defender within this distance of the ball may get in the way (metres)… */
  // 4.5 m / 1.2 m / base 0.42 measured 11.8 % of shots blocked, 6.5 m / 1.5 m /
  // 0.5 left 45 % of shots on target; a frame is a whole action, so a man a
  // few metres off has time to get across.
  closeDownMeters: 8,
  /** …fully at this distance or nearer… */
  closeDownTightMeters: 2,
  /** …when he stands within this angle of the shot's line (cosine; 1 = on the line). */
  closeDownMinCosine: 0.35,
  /** Chance at average ratings, tight and right on the line. */
  closeDownBase: 0.62,
  /** Per (tackle − 70) / 100 and per (defenseAwareness − 70) / 100. */
  closeDownTackle: 0.3,
  closeDownAwareness: 0.3,
  /** Per unit the shooter's release quality is above 0.7 (finish, dribbling, balance). */
  closeDownRelease: 0.5,
  /** A first-time shot or a chip gives him less time; a wind-up more. */
  closeDownFirstTime: 0.7,
  closeDownChip: 0.6,
  closeDownPower: 1.15,
  closeDownMax: 0.7,
});

/**
 * BL13: chance that this defender blocks the shot by closing the shooter
 * down. Nearer and more on the line he blocks more; a good tackler who reads
 * the game more; a shooter who gets his shot away quickly less.
 */
export function getCloseDownBlockChance(input: {
  distanceMeters: number;
  /** Cosine of the angle between the shot's line and the line to the defender. */
  lineCosine: number;
  defender: { tackle: number; defenseAwareness: number };
  shooter: { finish: number; dribbling: number; balance: number };
  shotType?: string | null;
}): number {
  const balance = SHOT_BLOCK_BALANCE;
  if (input.distanceMeters > balance.closeDownMeters) return 0;
  const closeness = clamp(
    1 -
      (input.distanceMeters - balance.closeDownTightMeters) /
        (balance.closeDownMeters - balance.closeDownTightMeters),
    0,
    1,
  );
  const onLine = clamp(
    (input.lineCosine - balance.closeDownMinCosine) / (1 - balance.closeDownMinCosine),
    0,
    1,
  );
  if (closeness <= 0 || onLine <= 0) return 0;
  const reading =
    1 +
    (balance.closeDownTackle * (input.defender.tackle - 70)) / 100 +
    (balance.closeDownAwareness * (input.defender.defenseAwareness - 70)) / 100;
  const release = clamp(
    (input.shooter.finish * 0.5 + input.shooter.dribbling * 0.3 + input.shooter.balance * 0.2) / 100,
    0,
    1,
  );
  const typeFactor =
    input.shotType === "FIRST_TIME_SHOT" || input.shotType === "HEADER_SHOT"
      ? balance.closeDownFirstTime
      : input.shotType === "CHIP_SHOT"
        ? balance.closeDownChip
        : input.shotType === "POWER_SHOT"
          ? balance.closeDownPower
          : 1;
  return clamp(
    balance.closeDownBase *
      closeness *
      onLine *
      Math.max(0.3, reading) *
      clamp(1 - balance.closeDownRelease * (release - 0.7), 0.5, 1.5) *
      typeFactor,
    0,
    balance.closeDownMax,
  );
}

function readCurve(points: ReadonlyArray<readonly [number, number]>, value: number) {
  const first = points[0];
  const last = points[points.length - 1];
  if (value <= first[0]) return first[1] * clamp(value / first[0], 0, 1);
  if (value >= last[0]) return last[1];
  for (let index = 1; index < points.length; index += 1) {
    const [x1, y1] = points[index];
    if (value <= x1) {
      const [x0, y0] = points[index - 1];
      return y0 + ((y1 - y0) * (value - x0)) / (x1 - x0);
    }
  }
  return last[1];
}

/**
 * BL11: chance that a carrier with this shot on takes it now. Anyone hits a
 * good chance; from further out the shooters and the long-range strikers do it
 * more often. A better-placed team-mate or an open run at goal holds it back.
 */
export function getHaveAGoChance(input: {
  expectedGoal: number;
  distanceMeters: number;
  /** 0–1: finish, kicking power and lofted pass, as the shot option rates it. */
  longShotQuality: number;
  /** 0–100. */
  finish: number;
  /** Personality: 1 is neutral. */
  shootBias?: number;
  /** Tactics: 0–1, 0.5 is neutral. */
  shootingPriority?: number;
  /** 0–1: opponents closing the carrier down. */
  closePressure?: number;
  /** The best chance a pass would give a team-mate (completion × his xG). */
  bestPassChanceXg?: number;
  /** S1: 0–1, how much better "carry on, then shoot" looks. */
  carryToShoot?: number;
  /** logic.md 25.58 AF9: `getCrowdedLongShotShare` (0 = a shot with room, or from near). */
  crowdedLongShot?: number;
}): number {
  const balance = SHOT_SELECTION_BALANCE;
  const xg = Math.max(0, input.expectedGoal);
  if (xg <= 0) return 0;
  const base = readCurve(balance.haveAGoCurve, xg);
  const bias =
    1 +
    balance.shootBiasWeight *
      (clamp(input.shootBias ?? 1, balance.shootBiasMin, balance.shootBiasMax) - 1);
  const priority =
    1 + balance.shootingPriorityWeight * (clamp(input.shootingPriority ?? 0.5, 0, 1) - 0.5);
  const finishing = balance.finishMin + balance.finishGain * clamp((input.finish - 55) / 40, 0, 1);
  const range =
    input.distanceMeters > balance.longShotMeters
      ? balance.longShotMin + balance.longShotGain * clamp(input.longShotQuality, 0, 1)
      : 1;
  const urgency = 1 + balance.pressureWeight * clamp(input.closePressure ?? 0, 0, 1);
  const betterPass =
    1 -
    balance.betterPassWeight *
      clamp(((input.bestPassChanceXg ?? 0) - xg) / balance.betterPassXgScale, 0, 1);
  const carryOn = 1 - balance.carryOnWeight * clamp((input.carryToShoot ?? 0) * 1.6, 0, 1);
  return clamp(
    base *
      bias *
      priority *
      finishing *
      range *
      urgency *
      betterPass *
      carryOn *
      (1 - FREE_LONG_SHOT_BALANCE.haveAGoShare * (input.crowdedLongShot ?? 0)),
    balance.minChance,
    balance.maxChance,
  );
}
