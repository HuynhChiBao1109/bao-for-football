/**
 * Where things are drawn in the pitch box, in points. The engine's positions
 * run 0..100 both ways over the box (the lines sit 4 units in), so a player on
 * the touchline or a ball that has gone out would hang half outside the
 * drawing with whatever is attached to them. Everything here keeps them whole
 * inside it: nothing of the match is drawn outside the pitch drawing.
 *
 * Plain logic, no React Native: apps/server/test/mobile-display.test.js reads it.
 */

type Box = { width: number; height: number };
type Point = { x: number; y: number };

function clamp(value: number, low: number, high: number) {
  return high < low ? (low + high) / 2 : Math.min(high, Math.max(low, value));
}

function percent(value: number) {
  return clamp(Number(value) || 0, 0, 100);
}

/** The engine keeps its own ends; the drawing changes them at half-time. */
function drawnY(y: number, mirrorY: boolean) {
  return percent(mirrorY ? 100 - y : y);
}

// ───────────────────────────────────────────────────────────── a shirt

/** The widest ring a shirt wears (the man on the ball), in points outside the disc. */
const RING_OUTSET = 5;
/** The caret over the man the frame is about: 5 points high, 2 above the gauge. */
export const TOKEN_CARET = 7;
/** The name tag: 3 points under the disc, one line of the smallest type with its padding. */
export const NAME_TAG_GAP = 3;
export const NAME_TAG_HEIGHT = 16;
/** The widest a name tag can be: twelve letters of the smallest type. */
export const NAME_TAG_MAX_WIDTH = 132;

/** The gauge over a shirt (stamina, then one bar a skill): its sizes for a disc of `size` points. */
export function tokenGauge(size: number, barCount: number) {
  const barHeight = Math.max(2.5, size * 0.11);
  return {
    barHeight,
    /** 0 when the player shows no bar. */
    barsHeight: barCount > 0 ? barCount * (barHeight + 1) + 1 : 0,
    barsWidth: size * 1.18,
    /** The gap between the disc and the gauge. */
    barsLift: Math.max(2, size * 0.12),
  };
}

/**
 * The centre of a shirt, moved in from the edges just enough for the disc, its
 * ring, its gauge (and its caret, when `marked`) to lie inside the box. In open
 * play nobody stands that close to an edge; a substitute on the touchline does.
 */
export function tokenPoint({
  x,
  y,
  width,
  height,
  size,
  barCount,
  marked = false,
  mirrorY,
}: Box & {
  /** The engine's position, 0..100. */
  x: number;
  y: number;
  /** Diameter of the disc. */
  size: number;
  barCount: number;
  /** He wears the caret (he has the ball, or the frame is about him). */
  marked?: boolean;
  mirrorY: boolean;
}): Point {
  const half = size / 2;
  const gauge = tokenGauge(size, barCount);
  const side = Math.max(gauge.barsWidth / 2, half + RING_OUTSET) + 1;
  const above = Math.max(
    half + RING_OUTSET,
    half + (gauge.barsHeight > 0 ? gauge.barsLift + gauge.barsHeight : 0) + (marked ? TOKEN_CARET : 0),
  );
  return {
    x: clamp((percent(x) / 100) * width, side, width - side),
    y: clamp((drawnY(y, mirrorY) / 100) * height, above + 1, height - half - RING_OUTSET - 1),
  };
}

/**
 * Where a name tag goes: under the disc and centred on it, unless that would
 * run past an edge of the box or under the ball.
 *  - `shift` moves it sideways (points, negative = left) to keep it in the box;
 *  - `above` puts it over the gauge instead: the tag would cross the bottom
 *    edge, or the ball lies on it (a kick-off: the ball on the spot, right
 *    under the kicker). `wasAbove` keeps it there until the ball is well clear,
 *    so a ball rolling along the edge of the tag does not make it jump.
 */
export function nameTagPlace({
  centre,
  width,
  height,
  size,
  tagWidth,
  barCount,
  ball,
  ballSize = 0,
  wasAbove = false,
}: Box & {
  /** The centre of the disc, from tokenPoint. */
  centre: Point;
  size: number;
  tagWidth: number;
  barCount: number;
  /** The centre of the ball, from ballPoint; null when it does not matter. */
  ball?: Point | null;
  ballSize?: number;
  wasAbove?: boolean;
}): { shift: number; above: boolean; aside: boolean } {
  const half = size / 2;
  const tagHalf = Math.min(tagWidth, NAME_TAG_MAX_WIDTH, width) / 2;
  let shift = clamp(centre.x, tagHalf + 1, width - tagHalf - 1) - centre.x;

  const overGauge = half + nameTagLift(size, barCount);
  const roomAbove = centre.y - overGauge - NAME_TAG_HEIGHT >= 1;
  const top = centre.y + half + NAME_TAG_GAP;
  const crossesBottom = top + NAME_TAG_HEIGHT > height - 1;

  let underBall = false;
  if (ball) {
    // A little wider than the tag itself; wider still once it has moved, so it does not flicker back.
    const margin = ballSize / 2 + (wasAbove ? 6 : 1);
    underBall =
      Math.abs(ball.x - (centre.x + shift)) <= tagHalf + margin &&
      ball.y >= top - margin &&
      ball.y <= top + NAME_TAG_HEIGHT + margin;
  }
  // No room over the disc (a keeper on the top goal line with the ball at his feet): the tag
  // steps to the side of the ball, the side that moves it least, and stays in the box.
  let aside = false;
  if (ball && underBall && !roomAbove) {
    const reach = tagHalf + ballSize / 2 + 3;
    const left = ball.x - reach - tagHalf >= 1 ? ball.x - reach : null;
    const right = ball.x + reach + tagHalf <= width - 1 ? ball.x + reach : null;
    const place = ball.x >= centre.x + shift ? (left ?? right) : (right ?? left);
    if (place !== null) {
      shift = place - centre.x;
      aside = true;
    }
  }
  return { shift, above: roomAbove && (crossesBottom || underBall), aside };
}

/** How far over the disc's top edge a tag drawn above starts (its bottom edge), in points: clear of the gauge and the caret. */
export function nameTagLift(size: number, barCount: number) {
  const gauge = tokenGauge(size, barCount);
  return (gauge.barsHeight > 0 ? gauge.barsLift + gauge.barsHeight : 0) + TOKEN_CARET + 2;
}

// ─────────────────────────────────────────────────────────────── the ball

/** The centre of the ball on the grass, kept whole inside the box (a ball out of play lies in the margin). */
export function ballPoint({
  x,
  y,
  width,
  height,
  size,
  mirrorY,
}: Box & { x: number; y: number; /** Diameter of the ball as drawn. */ size: number; mirrorY: boolean }): Point {
  const pad = size / 2 + 1;
  return {
    x: clamp((percent(x) / 100) * width, pad, width - pad),
    y: clamp((drawnY(y, mirrorY) / 100) * height, pad, height - pad),
  };
}

/**
 * A ball in the air is drawn above its place on the grass and a little
 * larger. `rise` is how far up (points) and `scale` how much larger, both cut
 * so that the sphere stays inside the box: a shot over the bar does not fly
 * out of the drawing.
 */
export function ballFlight({
  centreY,
  centreX,
  width,
  size,
  metres,
}: {
  /** The ball's centre on the grass, from ballPoint. */
  centreY: number;
  centreX: number;
  width: number;
  size: number;
  /** Height above the grass. */
  metres: number;
}): { rise: number; scale: number } {
  const up = Math.max(0, Number(metres) || 0);
  const half = size / 2;
  // No larger than the room to the nearer side, the top or its resting size allow.
  const room = Math.max(half, Math.min(centreX, width - centreX, centreY) - 1);
  const scale = clamp(1 + up * 0.05, 1, room / half);
  const rise = clamp(up * size * 0.55, 0, Math.max(0, centreY - half * scale - 1));
  return { rise, scale };
}

// ─────────────────────────────────────────────── a goalkeeper who comes on

type PlacedPlayer = { id: string | number; x: number; y: number };

type KeeperArrival = {
  /** The substitution's frame. */
  frameId: number;
  onId: string | number;
  role: string;
  by?: string | null;
  /** null: made at half-time, when both teams line up again. */
  window: number | null;
  /** Where the engine starts the player coming on. */
  entry: Point;
};

/** A keeper the engine starts within this many units of the middle of his line is already in goal. */
const KEEPER_ENTRY_NEAR = 6;
/** After this many frames he is drawn where the engine has him, wherever that is. */
const KEEPER_ARRIVAL_FRAMES = 60;

/**
 * logic.md 7.9 TH3: a goalkeeper who replaces the goalkeeper.
 *
 * The engine starts every player who comes on at the touchline, level with
 * his slot: for a keeper that is beside the corner flag, with nobody in goal
 * until he has run across. On screen he takes his place as the old keeper
 * leaves it: he is drawn on his line, in the middle of the goal, and as the
 * engine brings him there the drawing follows the engine again. The shift is
 * his distance still to run, as a share of the whole run, so it is whole at
 * the touchline, nothing in goal, and never jumps.
 *
 * Returns the same array when nobody is moved (every frame but those few).
 */
export function placeArrivingKeepers<Player extends PlacedPlayer>(
  players: Player[],
  arrivals: readonly KeeperArrival[] | null | undefined,
  frameId: number,
): Player[] {
  if (!arrivals?.length) return players;
  let placed = players;
  for (const arrival of arrivals) {
    // The bench keeper who comes on for a keeper sent off (RV7) already starts on his line.
    if (arrival.window === null || String(arrival.role).toUpperCase() !== 'GK') continue;
    const age = frameId - arrival.frameId;
    if (!(age >= 0 && age <= KEEPER_ARRIVAL_FRAMES)) continue;
    const goal = { x: 50, y: arrival.entry.y };
    const run = Math.hypot(arrival.entry.x - goal.x, arrival.entry.y - goal.y);
    if (run <= KEEPER_ENTRY_NEAR) continue;
    const index = placed.findIndex((player) => String(player.id) === String(arrival.onId));
    if (index < 0) continue;
    const keeper = placed[index];
    const left = Math.hypot(keeper.x - goal.x, keeper.y - goal.y);
    const share = clamp(left / run, 0, 1);
    if (share <= 0.001) continue;
    if (placed === players) placed = players.slice();
    placed[index] = {
      ...keeper,
      x: keeper.x + (goal.x - arrival.entry.x) * share,
      y: keeper.y + (goal.y - arrival.entry.y) * share,
    };
  }
  return placed;
}
