/**
 * Where the name plate of each lineup token goes, so that no plate lies under a
 * neighbour's disc or over a neighbour's plate.
 *
 * The slots are not moved: their coordinates are the team's shape and go to
 * the server. Only the drawing of a token changes. Plain geometry in points,
 * no React Native, so the rules can be run and measured in Node.
 */

export const TOKEN_WIDTH = 68;
export const DISC = 34;
export const PLATE_HEIGHT = 15;
/** Between a disc and its own plate. */
export const PLATE_GAP = 2;
export const TOKEN_HEIGHT = DISC + PLATE_GAP + PLATE_HEIGHT;
/** How far the selection ring reaches outside its disc. */
export const RING_REACH = 5;

/**
 * logic.md 7.8 IU3: an instruction mark of a token, the round space its shape is drawn in.
 * It stands on a round ink pad, one on each side of the shirt number, where the ink band at
 * the foot of the disc is widest; the pad rises a little over the band into the cyan.
 *
 * The marks lie inside their disc, so they add nothing to the footprint of a token and the
 * plates need no rule for them: a plate that clears a disc clears its marks.
 */
export const MARK_SIZE = 8;
export const MARK_PAD = 10;
/** From the centre of the disc to the centre of a mark: to the side, and down. */
export const MARK_OFFSET_X = 10.5;
export const MARK_OFFSET_Y = 6;

/**
 * What is written on a disc, measured from its centre in the figure face of the app: the
 * role over the middle (RWB, the widest, at 14 points) and the shirt number under it (44,
 * the widest pair, at 12 points). LineupPitch draws them; a mark stays clear of both.
 */
export const DISC_ROLE = { halfWidth: 11.5, bottom: 0.5 };
export const DISC_NUMBER = { halfWidth: 5.5, top: 4.5 };

const HALF = TOKEN_WIDTH / 2;
/** A plate pushed aside still lies along the whole of its own disc. */
const MAX_REACH = TOKEN_WIDTH - DISC / 2;
/** Kept free between a plate and another token's disc. */
const DISC_CLEAR = 1;
/** Kept free between two plates side by side. */
const PLATE_CLEAR = 2;
/** Two plates are in one row when their bands come closer than this. */
const ROW_CLEAR = 0.5;
/** Kept free between a plate and the edge of the pitch. */
const EDGE_CLEAR = 2;
/** A plate never reaches less far: slots dragged onto each other overlap, whatever is drawn. */
const MIN_REACH = 12;

export type TokenPoint = {
  slotId: string;
  /** The centre of the disc, in points. */
  x: number;
  y: number;
};

export type PlatePlace = {
  /** Under the disc, the usual place, or over it when the usual place is taken. */
  side: 'below' | 'above';
  /** How far the plate may reach to each side of the centre of its disc. */
  left: number;
  right: number;
};

type Band = { top: number; bottom: number };
type Reach = { left: number; right: number };

/** Left of the number: who he marks, or that he has other instructions. Right: he stays forward. */
export type MarkSide = 'left' | 'right';

/** The pad of a mark of the token at `point`: a circle, in points. */
export function markPad(point: Pick<TokenPoint, 'x' | 'y'>, side: MarkSide): { x: number; y: number; radius: number } {
  return {
    x: point.x + (side === 'left' ? 0 - MARK_OFFSET_X : MARK_OFFSET_X),
    y: point.y + MARK_OFFSET_Y,
    radius: MARK_PAD / 2,
  };
}

/** The strip a plate of `point` fills, top to bottom. */
export function plateBand(point: Pick<TokenPoint, 'y'>, side: PlatePlace['side']): Band {
  const top =
    side === 'below' ? point.y + DISC / 2 + PLATE_GAP : point.y - DISC / 2 - PLATE_GAP - PLATE_HEIGHT;
  return { top, bottom: top + PLATE_HEIGHT };
}

/**
 * Where a plate `width` wide lies, left to right: centred on its disc while it
 * fits on both sides, otherwise against the side that is short of room.
 */
export function plateSpan(point: Pick<TokenPoint, 'x'>, place: Reach, width: number): Reach {
  const size = Math.min(width, TOKEN_WIDTH, place.left + place.right);
  if (size / 2 <= Math.min(place.left, place.right)) return { left: point.x - size / 2, right: point.x + size / 2 };
  if (place.left < place.right) return { left: point.x - place.left, right: point.x - place.left + size };
  return { left: point.x + place.right - size, right: point.x + place.right };
}

/** Half the width a disc takes of a band: 0 when it does not reach into it. */
function discReach(disc: TokenPoint, band: Band): number {
  const radius = DISC / 2;
  const away = disc.y < band.top ? band.top - disc.y : disc.y > band.bottom ? disc.y - band.bottom : 0;
  return away >= radius ? 0 : Math.sqrt(radius * radius - away * away);
}

/** How far a plate of `point` may reach before the edge of the pitch or another disc. */
function reachBetweenDiscs(
  point: TokenPoint,
  side: PlatePlace['side'],
  others: TokenPoint[],
  pitchWidth: number,
): Reach {
  const band = plateBand(point, side);
  const reach = {
    left: Math.min(MAX_REACH, point.x - EDGE_CLEAR),
    right: Math.min(MAX_REACH, pitchWidth - point.x - EDGE_CLEAR),
  };
  for (const other of others) {
    const taken = discReach(other, band);
    if (taken <= 0) continue;
    const room = Math.abs(other.x - point.x) - taken - DISC_CLEAR;
    // A disc over the centre line leaves no room on either side.
    if (other.x >= point.x || room < 0) reach.right = Math.min(reach.right, room);
    if (other.x <= point.x || room < 0) reach.left = Math.min(reach.left, room);
  }
  return reach;
}

/**
 * The plate of every token.
 *
 * 1. A plate sits under its disc. When another disc stands in that place (the
 *    goalkeeper behind a centre-back) it sits over its disc instead, if it has
 *    more room there once rules 2 to 4 are applied.
 * 2. It reaches no further than the discs beside it allow.
 * 3. Two plates in one row share the distance between their slots: each has
 *    half, and half of what the two leave unused.
 * 4. A plate short of room on one side may reach further on the other (a pair
 *    of strikers: the two names move apart instead of being cut).
 */
export function placeLineupPlates(points: TokenPoint[], pitchWidth: number): Record<string, PlatePlace> {
  const sides = points.map((): PlatePlace['side'] => 'below');
  let reaches = reachOfPlates(points, sides, pitchWidth);
  const tightest = (reach: Reach) => Math.min(reach.left, reach.right);
  points.forEach((point, index) => {
    const others = points.filter((other) => other !== point);
    const below = reachBetweenDiscs(point, 'below', others, pitchWidth);
    if (tightest(below) >= DISC / 2 || plateBand(point, 'above').top < 0) return;
    const trial = sides.map((side, at) => (at === index ? 'above' : side));
    const moved = reachOfPlates(points, trial, pitchWidth);
    if (tightest(moved[index]) > tightest(reaches[index])) {
      sides[index] = 'above';
      reaches = moved;
    }
  });

  const places: Record<string, PlatePlace> = {};
  points.forEach((point, index) => {
    places[point.slotId] = {
      side: sides[index],
      left: Math.max(MIN_REACH, reaches[index].left),
      right: Math.max(MIN_REACH, reaches[index].right),
    };
  });
  return places;
}

/** Rules 2 to 4: how far each plate reaches, with every plate on the given side of its disc. */
function reachOfPlates(points: TokenPoint[], sides: PlatePlace['side'][], pitchWidth: number): Reach[] {
  const placed = points.map((point, index) => ({
    point,
    room: reachBetweenDiscs(point, sides[index], points.filter((other) => other !== point), pitchWidth),
    band: plateBand(point, sides[index]),
    own: { left: 0, right: 0 },
  }));

  type Placed = (typeof placed)[number];
  const sameRow = (a: Placed, b: Placed) =>
    a !== b && a.band.top < b.band.bottom + ROW_CLEAR && b.band.top < a.band.bottom + ROW_CLEAR;
  /** What lies between the centres of two plates in one row. */
  const between = (a: Placed, b: Placed) => Math.abs(a.point.x - b.point.x) - PLATE_CLEAR;

  // What each plate has for itself: half the way to a neighbour in its row.
  for (const item of placed) {
    item.own = { left: Math.min(HALF, item.room.left), right: Math.min(HALF, item.room.right) };
    for (const other of placed) {
      if (!sameRow(item, other)) continue;
      const half = between(item, other) / 2;
      if (other.point.x >= item.point.x) item.own.right = Math.min(item.own.right, half);
      if (other.point.x <= item.point.x) item.own.left = Math.min(item.own.left, half);
    }
  }

  return placed.map((item) => {
    const reach = { ...item.room };
    for (const other of placed) {
      if (!sameRow(item, other)) continue;
      if (other.point.x >= item.point.x) {
        const spare = Math.max(0, between(item, other) - item.own.right - other.own.left);
        reach.right = Math.min(reach.right, item.own.right + spare / 2);
      }
      if (other.point.x <= item.point.x) {
        const spare = Math.max(0, between(item, other) - item.own.left - other.own.right);
        reach.left = Math.min(reach.left, item.own.left + spare / 2);
      }
    }
    // Never wider than a token: the side with room takes what the other cannot use.
    return {
      left: Math.min(reach.left, TOKEN_WIDTH - Math.min(HALF, Math.max(MIN_REACH, reach.right))),
      right: Math.min(reach.right, TOKEN_WIDTH - Math.min(HALF, Math.max(MIN_REACH, reach.left))),
    };
  });
}
