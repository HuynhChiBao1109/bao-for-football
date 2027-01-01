import { EMatchEvent } from "../enums";
import { toMatchRole } from "../match-roles.util";
import { MatchRenderPlayer, MatchSnapshot } from "../match-simulation.util";

/**
 * logic.md 25.59: how a team defends, computed only from the snapshot timeline
 * (like sim-metrics.ts). Reading it changes no match.
 *
 * The table of logic.md 25.50 gives numbers without definitions. The ones
 * below were rebuilt to read close to it on the engine before Phase 64 (press
 * after a loss 50–54 %, two men on the flank 10 %, covered pass 29 %, cover man
 * 57 %); the cover man reads a little higher here, 58–60 %.
 *
 * Everything is measured in metres at the end of a frame, in open play (match
 * step "play", no restart event), goalkeepers not counted as defenders.
 */
export const DEFENCE_METRIC_DEFINITIONS = Object.freeze({
  /** E29: this near to the ball at the feet of the side that won it. */
  lossPressMeters: 5,
  /** E30: the ball this far off the centre line and this near to the defended goal (units, DM1). */
  flankOffsetUnits: 21,
  flankMaxDepthUnits: 62,
  /** E30: two men this near to the carrier. */
  doubleMeters: 5,
  /** E31 and the cover man: the named presser counts as pressing from this near. */
  presserMeters: 8,
  /** E31: a pass worth covering: this long, and not played back further than this (units). */
  laneMinMeters: 8,
  laneMaxMeters: 25,
  laneMaxBackUnits: 2,
  /** E31: the presser stands this near to the line of that pass. */
  laneMeters: 1,
  /** Cover: a team-mate this near to the presser and this much nearer to the own goal. */
  coverMeters: 11,
  coverGoalSideMeters: 1.5,
  /** Guard: this many men of the defending side within `doubleMeters` is a crowd round one ball. */
  crowdCount: 3,
  /** Guard: high intensity of logic.md 25.36, and this many men of one side at it together. */
  hardRunMetersPerSecond: 5.5,
  hardRunTogether: 3,
});

const RESTART_EVENTS = new Set<EMatchEvent | null>([
  EMatchEvent.GOAL,
  EMatchEvent.FREE_KICK,
  EMatchEvent.OFFSIDE,
  EMatchEvent.GOAL_RESET,
  EMatchEvent.FOUL,
  EMatchEvent.THROW_IN,
  EMatchEvent.CORNER_KICK,
  EMatchEvent.GOAL_KICK,
  EMatchEvent.PENALTY,
]);

type Side = "home" | "away";
type Point = { x: number; y: number };

/** Each pair is [times it was so, times it was looked at], so a batch adds up. */
export type SimDefenceMetrics = {
  /**
   * E29: an open-play loss (possession changes outside a restart). Looked at in
   * the first later frame in which the side that won it has the ball at a man's
   * feet: is an outfield player of the side that lost it within 5 m of the ball?
   * Losses without such a frame (won straight back, out of play) do not count.
   */
  lossPressed: [number, number];
  /** E29 without the balls that end in the keeper's hands. */
  lossPressedOutfield: [number, number];
  /** E29: metres from where that man takes the ball to the nearest opponent just before the loss, summed, and the losses. */
  lossStartMeters: [number, number];
  /** E30: a carrier on the flank in the last 62 units: are two defenders within 5 m of him? */
  flankDoubled: [number, number];
  /** E31: the presser within 8 m of the carrier: does he stand on the line of a pass (8–25 m, not back)? */
  laneCovered: [number, number];
  /** The same frames: is there a team-mate within 11 m of the presser, goal-side of him? */
  presserCovered: [number, number];
  /** Guard: carrier frames with three or more defenders within 5 m of him. */
  crowded: [number, number];
  /** Guard: outfield player frames without the ball at 5.5 m/s or more: side without / with the ball. */
  hardRunsDefending: [number, number];
  hardRunsAttacking: [number, number];
  /** Guard: team frames with three or more such men together. */
  hardRunsTogether: [number, number];
  /** Guard: metres run by an outfield player without the ball per second of open play. */
  offBallSpeed: [number, number];
};

const KEYS = [
  "lossPressed",
  "lossPressedOutfield",
  "lossStartMeters",
  "flankDoubled",
  "laneCovered",
  "presserCovered",
  "crowded",
  "hardRunsDefending",
  "hardRunsAttacking",
  "hardRunsTogether",
  "offBallSpeed",
] as const satisfies readonly (keyof SimDefenceMetrics)[];

function emptyMetrics(): SimDefenceMetrics {
  return Object.fromEntries(KEYS.map((key) => [key, [0, 0]])) as unknown as SimDefenceMetrics;
}

function count(pair: [number, number], isSo: boolean) {
  pair[0] += isSo ? 1 : 0;
  pair[1] += 1;
}

function meters(from: Point, to: Point) {
  return Math.hypot((from.x - to.x) * 0.68, (from.y - to.y) * 1.05);
}

const playersOf = (snapshot: MatchSnapshot, side: Side): MatchRenderPlayer[] =>
  side === "home" ? snapshot.homePlayers : snapshot.awayPlayers;
const isKeeper = (player: MatchRenderPlayer) => toMatchRole(player.role) === "GK";
const outfieldOf = (snapshot: MatchSnapshot, side: Side) =>
  playersOf(snapshot, side).filter((player) => !isKeeper(player));
const nearestMeters = (players: Point[], point: Point) =>
  Math.min(...players.map((player) => meters(player, point)));
const isOpenPlay = (snapshot: MatchSnapshot | undefined): snapshot is MatchSnapshot =>
  snapshot?.matchStep === "play" && !RESTART_EVENTS.has(snapshot.highlight?.event ?? null);

/** Metres from `point` to the line of the pass `from` → `to`; Infinity when he is not between them. */
function metersToPass(point: Point, from: Point, to: Point) {
  const pass = { x: (to.x - from.x) * 0.68, y: (to.y - from.y) * 1.05 };
  const man = { x: (point.x - from.x) * 0.68, y: (point.y - from.y) * 1.05 };
  const length = Math.hypot(pass.x, pass.y);
  const along = (man.x * pass.x + man.y * pass.y) / Math.max(0.01, length);
  if (along <= 0 || along >= length) return Infinity;
  return Math.abs(man.x * pass.y - man.y * pass.x) / Math.max(0.01, length);
}

export function computeDefenceMetrics(timeline: MatchSnapshot[]): SimDefenceMetrics {
  const rules = DEFENCE_METRIC_DEFINITIONS;
  const result = emptyMetrics();

  timeline.forEach((snapshot, index) => {
    const previous = timeline[index - 1];
    if (!previous || !isOpenPlay(snapshot)) return;
    const attacking = snapshot.possession as Side;
    const defending: Side = attacking === "home" ? "away" : "home";

    if (isOpenPlay(previous)) {
      if (previous.possession !== attacking) {
        measureLoss(timeline, index, defending, result);
      }
      measureRunning(previous, snapshot, attacking, result);
    }

    const carrier = outfieldOf(snapshot, attacking).find(
      (player) => player.userPlayerId === snapshot.ball.ownerPlayerId,
    );
    if (!carrier) return;
    const defenders = outfieldOf(snapshot, defending);
    const ownGoal = { x: 50, y: defending === "home" ? 96 : 4 };
    const near = defenders.filter((player) => meters(player, carrier) <= rules.doubleMeters).length;
    count(result.crowded, near >= rules.crowdCount);
    if (
      Math.abs(carrier.x - 50) >= rules.flankOffsetUnits &&
      Math.abs(carrier.y - ownGoal.y) <= rules.flankMaxDepthUnits
    ) {
      count(result.flankDoubled, near >= 2);
    }

    const presserId = snapshot.tactical?.defensiveDecision?.primaryPresserId;
    const presser = defenders.find((player) => player.userPlayerId === presserId);
    if (!presser || meters(presser, carrier) > rules.presserMeters) return;
    const goalward = ownGoal.y > carrier.y ? 1 : -1;
    count(
      result.laneCovered,
      outfieldOf(snapshot, attacking).some((mate) => {
        if (mate.userPlayerId === carrier.userPlayerId) return false;
        const length = meters(mate, carrier);
        return (
          length >= rules.laneMinMeters &&
          length <= rules.laneMaxMeters &&
          (mate.y - carrier.y) * goalward >= -rules.laneMaxBackUnits &&
          metersToPass(presser, carrier, mate) <= rules.laneMeters
        );
      }),
    );
    count(
      result.presserCovered,
      defenders.some(
        (player) =>
          player.userPlayerId !== presser.userPlayerId &&
          meters(player, presser) <= rules.coverMeters &&
          meters(player, ownGoal) <= meters(presser, ownGoal) - rules.coverGoalSideMeters,
      ),
    );
  });
  return result;
}

function measureLoss(
  timeline: MatchSnapshot[],
  index: number,
  loser: Side,
  result: SimDefenceMetrics,
) {
  const winner = timeline[index].possession as Side;
  for (let next = index + 1; next < timeline.length; next += 1) {
    const frame = timeline[next];
    if (!isOpenPlay(frame) || frame.possession !== winner) return;
    const holder = playersOf(frame, winner).find(
      (player) => player.userPlayerId === frame.ball.ownerPlayerId,
    );
    if (!holder) continue;
    const isPressed =
      nearestMeters(outfieldOf(frame, loser), frame.ball) <= DEFENCE_METRIC_DEFINITIONS.lossPressMeters;
    count(result.lossPressed, isPressed);
    if (isKeeper(holder)) return;
    count(result.lossPressedOutfield, isPressed);
    result.lossStartMeters[0] += nearestMeters(outfieldOf(timeline[index - 1], loser), holder);
    result.lossStartMeters[1] += 1;
    return;
  }
}

function measureRunning(
  previous: MatchSnapshot,
  snapshot: MatchSnapshot,
  attacking: Side,
  result: SimDefenceMetrics,
) {
  const seconds = Math.max(0.05, Number(snapshot.durationMs ?? 0) / 1000);
  (["home", "away"] as Side[]).forEach((side) => {
    const before = new Map(
      playersOf(previous, side).map((player) => [player.userPlayerId, player] as const),
    );
    let together = 0;
    outfieldOf(snapshot, side).forEach((player) => {
      const from = before.get(player.userPlayerId);
      if (!from || player.userPlayerId === snapshot.ball.ownerPlayerId) return;
      const distance = meters(from, player);
      const isHard = distance / seconds >= DEFENCE_METRIC_DEFINITIONS.hardRunMetersPerSecond;
      result.offBallSpeed[0] += distance;
      result.offBallSpeed[1] += seconds;
      if (isHard) together += 1;
      count(side === attacking ? result.hardRunsAttacking : result.hardRunsDefending, isHard);
    });
    count(result.hardRunsTogether, together >= DEFENCE_METRIC_DEFINITIONS.hardRunTogether);
  });
}

/** What the targets of suggest.md E29–E31 ask for; null = a guard, nothing to reach. */
const REPORT_ROWS: Array<{ key: (typeof KEYS)[number]; label: string; target: number | null }> = [
  { key: "lossPressed", label: "E29 Mất bóng: có người áp sát trong 5 m", target: 0.6 },
  { key: "lossPressedOutfield", label: "E29 … không tính bóng vào tay thủ môn", target: null },
  { key: "lossStartMeters", label: "E29 … đứng cách bao nhiêu mét ngay trước đó", target: null },
  { key: "flankDoubled", label: "E30 Vây hai người ở biên", target: 0.15 },
  { key: "laneCovered", label: "E31 Người áp sát che một đường chuyền", target: 0.35 },
  { key: "presserCovered", label: "Có người bọc sau người áp sát", target: 0.57 },
  { key: "crowded", label: "Ba người trở lên quanh một bóng", target: null },
  { key: "hardRunsDefending", label: "Chạy ≥ 5,5 m/s khi không có bóng: phòng ngự", target: null },
  { key: "hardRunsAttacking", label: "… tấn công", target: null },
  { key: "hardRunsTogether", label: "… từ ba người một đội cùng lúc", target: null },
  { key: "offBallSpeed", label: "Quãng đường không bóng (m mỗi giây, mỗi cầu thủ)", target: null },
];

export type SimDefenceReport = Record<
  (typeof KEYS)[number],
  { label: string; value: number; samples: number; target: number | null }
>;

/** The batch: shares over all matches together (not the average of each match's share). */
export function buildDefenceReport(list: Array<SimDefenceMetrics | undefined>): SimDefenceReport {
  return Object.fromEntries(
    REPORT_ROWS.map(({ key, label, target }) => {
      const sum = (at: 0 | 1) => list.reduce((total, item) => total + (item?.[key][at] ?? 0), 0);
      const value = Math.round((sum(0) / Math.max(1, sum(1))) * 1000) / 1000;
      return [key, { label, value, samples: sum(1), target }];
    }),
  ) as SimDefenceReport;
}

export function printDefenceReport(report: SimDefenceReport) {
  console.log("\n-- Phòng ngự theo nhóm (logic.md 25.59) --");
  console.table(
    Object.values(report).map((row) => ({
      "Chỉ số": row.label,
      "Giá trị": row.value.toFixed(3),
      Mốc: row.target ?? "-",
      n: row.samples,
    })),
  );
}
