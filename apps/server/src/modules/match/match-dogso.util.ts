/**
 * logic.md 16.3 (DG1–DG5): fouls that stop a clear goal chance (DOGSO).
 *
 * How clear the chance is (0–1) comes from the four things the referee looks
 * at: distance to goal, direction of play, how surely the attacker has the
 * ball, and which defenders can still get in the way. The card and how much a
 * defender holds back both follow from that one number, always as a chance.
 */
import { PITCH, distanceToGoalMeters, metersBetween, type PitchPoint, type PitchSide } from "./match-pitch.util";

export const DOGSO_BALANCE = Object.freeze({
  /** DG1: full up to this distance from goal, nothing beyond the second (metres). */
  fullRangeMeters: 25,
  noRangeMeters: 42,
  /**
   * DG1: a covering defender counts within this distance of the run at goal
   * (metres across), plus this much per metre he is nearer to goal (the time
   * he has to get across), up to the maximum.
   */
  coverHalfWidthMeters: 8,
  coverWidthPerDepth: 0.5,
  coverMaxHalfWidthMeters: 18,
  /** DG1: a defender right on the run at goal leaves this share of the chance. */
  coveredShare: 0.2,
  /** DG1: a defender must be this much nearer to goal to be covering (metres). */
  coverMinDepthMeters: 0.5,
  /** DG1: one level with him or a step behind, this close, can still recover and leaves this share. */
  recoverMeters: 5,
  recoverBehindMeters: 3,
  recoverShare: 0.6,
  /** DG1: straight at goal within this distance of the middle (metres); out wide it fades, to `wideShare` at the second. */
  fullLateralMeters: 10,
  wideLateralMeters: 21,
  /** DG1: from this angle off the middle of goal (degrees) the chance fades, to `wideShare` at the second. */
  fullAngleDegrees: 50,
  wideAngleDegrees: 78,
  wideShare: 0.15,
  /** DG1: running away from goal keeps this share; near goal the direction matters less. */
  awayShare: 0.3,
  directionFreeMeters: 12,
  directionFullMeters: 20,
  /** DG1: how surely he has the ball: carrying it, releasing a pass, taking a pass, a 50/50. */
  control: Object.freeze({ carry: 1, release: 0.6, reception: 0.85, looseBall: 0.6 }),
  /** DG2: from here on it is a clear chance; from the second on a promising attack. */
  clearFrom: 0.55,
  promisingFrom: 0.25,
  /** DG3: straight red outside the box, at `clearFrom` and at a chance of 1. */
  redOutsideAtClear: 0.82,
  redOutsideAtFull: 0.98,
  /** DG3: in the box a real attempt at the ball is a penalty and a yellow… */
  redInBoxAttempt: 0.08,
  /** …a pull, a push or a kick at the man after he is beaten is still a red. */
  redInBoxNoAttempt: 0.9,
  /** DG3: a clear chance that does not bring a red is booked this often. */
  yellowClear: 0.97,
  /** DG4: stopping a promising attack is booked this often (nothing extra for a real attempt in the box). */
  yellowPromising: 0.6,
  yellowPromisingNoAttempt: 0.85,
  /** DG5: how much a defender weighs the red: base, per point of awareness and of tackling above 50 (/50). */
  /** …starting at this clarity, in full from `restraintFullAt` on. */
  restraintFrom: 0.1,
  restraintFullAt: 0.5,
  restraintBase: 0.5,
  restraintAwareness: 0.35,
  restraintTackle: 0.15,
  /** DG5: a reckless man thinks less of it (per unit of risk taking above 0.5). */
  restraintRisk: 0.4,
  restraintMin: 0.15,
  restraintMax: 0.95,
  /** DG5: at full restraint he goes in this much less from the front / from behind, slides less… */
  lessGoInFront: 0.2,
  lessGoInBehind: 0.8,
  lessSlide: 0.5,
  /** …fouls less in the challenge, pulls the man down less, and wins the ball a little less. */
  lessFoul: 0.65,
  lessTacticalFoul: 0.85,
  lessSuccess: 0.06,
});

export type BallControlKind = keyof typeof DOGSO_BALANCE.control;

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

function lerp(from: number, to: number, amount: number) {
  return from + (to - from) * clamp(amount, 0, 1);
}

/** DG1: how clear a goal chance the attacker has at `spot` (0–1). */
export function getGoalChanceClarity(input: {
  attackingSide: PitchSide;
  /** Where he is (and would be fouled). */
  spot: PitchPoint;
  /** Where he is taking the ball; missing or on the spot = no direction to read. */
  heading?: PitchPoint | null;
  control: BallControlKind;
  /** Outfield defenders who could still get in the way: not the keeper, not the challenger. */
  coveringDefenders: PitchPoint[];
}): number {
  const balance = DOGSO_BALANCE;
  const goal = { x: PITCH.goalCenterX, y: PITCH.attackingGoalLineY[input.attackingSide] };
  const meters = distanceToGoalMeters(input.spot, input.attackingSide);
  const range = clamp(
    (balance.noRangeMeters - meters) / (balance.noRangeMeters - balance.fullRangeMeters),
    0,
    1,
  );
  if (range <= 0) return 0;
  const across = ((goal.x - input.spot.x) / PITCH.coordinateMax) * PITCH.widthMeters;
  const along = ((goal.y - input.spot.y) / PITCH.coordinateMax) * PITCH.lengthMeters;
  const depth = Math.max(0.1, Math.abs(along));

  const angle = (Math.atan2(Math.abs(across), depth) * 180) / Math.PI;
  const central = lerp(
    1,
    balance.wideShare,
    Math.max(
      (angle - balance.fullAngleDegrees) / (balance.wideAngleDegrees - balance.fullAngleDegrees),
      (Math.abs(across) - balance.fullLateralMeters) /
        (balance.wideLateralMeters - balance.fullLateralMeters),
    ),
  );

  let direction = 1;
  if (input.heading) {
    const headingX = ((input.heading.x - input.spot.x) / PITCH.coordinateMax) * PITCH.widthMeters;
    const headingY = ((input.heading.y - input.spot.y) / PITCH.coordinateMax) * PITCH.lengthMeters;
    const length = Math.hypot(headingX, headingY);
    if (length > 0.5) {
      const towardGoal = (headingX * across + headingY * along) / (length * Math.max(0.1, meters));
      const share = lerp(balance.awayShare, 1, (towardGoal + 0.3) / 0.8);
      // Close in he can turn and shoot whichever way he is moving.
      direction = lerp(
        1,
        share,
        (meters - balance.directionFreeMeters) /
          (balance.directionFullMeters - balance.directionFreeMeters),
      );
    }
  }

  let open = 1;
  for (const defender of input.coveringDefenders) {
    const defenderDepth =
      (Math.abs(goal.y - defender.y) / PITCH.coordinateMax) * PITCH.lengthMeters;
    const nearer = depth - defenderDepth;
    if (nearer < balance.coverMinDepthMeters) {
      if (
        nearer >= -balance.recoverBehindMeters &&
        metersBetween(defender, input.spot) <= balance.recoverMeters
      ) {
        open *= balance.recoverShare;
      }
      continue;
    }
    // The line from him to the middle of goal, at the defender's depth.
    const lineX = input.spot.x + (goal.x - input.spot.x) * (1 - defenderDepth / depth);
    const offMeters = (Math.abs(defender.x - lineX) / PITCH.coordinateMax) * PITCH.widthMeters;
    const halfWidth = Math.min(
      balance.coverMaxHalfWidthMeters,
      balance.coverHalfWidthMeters + balance.coverWidthPerDepth * nearer,
    );
    const onLine = clamp(1 - offMeters / halfWidth, 0, 1);
    open *= lerp(1, balance.coveredShare, onLine * 1.6);
  }
  return range * central * direction * open * balance.control[input.control];
}

export type DogsoCard = "yellow" | "red" | null;

/**
 * DG3 / DG4: the card for a foul on a chance this clear, or undefined when the
 * chance does not decide it (the usual rules apply). One roll, 0–1.
 */
export function getDogsoCard(input: {
  clarity: number;
  /** The foul is a penalty. */
  inBox: boolean;
  /** He went for the ball (a tackle); false for a pull or a foul on a man already past him. */
  attemptsBall: boolean;
  currentCard?: DogsoCard;
  cardRoll: number;
}): DogsoCard | undefined {
  const balance = DOGSO_BALANCE;
  if (input.clarity < balance.promisingFrom) return undefined;
  const booking: DogsoCard =
    input.currentCard === "yellow" || input.currentCard === "red" ? "red" : "yellow";
  if (input.clarity < balance.clearFrom) {
    if (input.inBox && input.attemptsBall) return undefined;
    const yellow = input.attemptsBall ? balance.yellowPromising : balance.yellowPromisingNoAttempt;
    return input.cardRoll < yellow ? booking : null;
  }
  const red = getDogsoRedChance(input);
  if (input.cardRoll < red) return "red";
  // The rest of the roll: a yellow, almost always.
  const rest = red < 1 ? (input.cardRoll - red) / (1 - red) : 1;
  return rest < balance.yellowClear ? booking : null;
}

/** DG3: chance of a straight red for a foul on this chance (0 when it is not a clear one). */
export function getDogsoRedChance(input: {
  clarity: number;
  inBox: boolean;
  attemptsBall: boolean;
}): number {
  const balance = DOGSO_BALANCE;
  if (input.clarity < balance.clearFrom) return 0;
  if (input.inBox) return input.attemptsBall ? balance.redInBoxAttempt : balance.redInBoxNoAttempt;
  return lerp(
    balance.redOutsideAtClear,
    balance.redOutsideAtFull,
    (input.clarity - balance.clearFrom) / (1 - balance.clearFrom),
  );
}

/**
 * DG5: how much a defender holds back because a foul here is a red card or a
 * penalty (0–1): the clearer the chance, the more; one who reads the game and
 * tackles well weighs it better, a reckless one less. Never all the way.
 */
export function getDogsoRestraint(input: {
  clarity: number;
  defenseAwareness: number;
  tackle: number;
  riskTaking: number;
}): number {
  const balance = DOGSO_BALANCE;
  const weight = clamp(
    (input.clarity - balance.restraintFrom) / (balance.restraintFullAt - balance.restraintFrom),
    0,
    1,
  );
  if (weight <= 0) return 0;
  const judgement = clamp(
    balance.restraintBase +
      (balance.restraintAwareness * (input.defenseAwareness - 50)) / 50 +
      (balance.restraintTackle * (input.tackle - 50)) / 50 -
      balance.restraintRisk * (clamp(input.riskTaking, 0, 1) - 0.5),
    balance.restraintMin,
    balance.restraintMax,
  );
  return weight * judgement;
}

/** The covering defenders of DG1: the outfield players still on the pitch, without the challenger. */
export function getCoveringPositions<T extends { userPlayerId: number; role: string; card?: string | null }>(
  defending: T[] | undefined,
  challengerId: number,
  positionOf: (player: T) => PitchPoint,
): PitchPoint[] {
  return (defending ?? [])
    .filter(
      (player) => player.userPlayerId !== challengerId && player.role !== "GK" && player.card !== "red",
    )
    .map(positionOf);
}

