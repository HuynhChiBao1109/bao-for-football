/**
 * Where a notice stands on the pitch (logic.md 21.4 TD18–TD20), in points of
 * the pitch box. Never over a penalty area: that is where a corner or a free
 * kick is played. In the empty band over the pitch when it fits there, else
 * between the two penalty areas, in the half the ball is not in.
 *
 * Plain logic, no React Native: apps/server/test/match-viewing-mobile.test.js reads it.
 */

/** A penalty area ends 16.5 m of 105 from a line drawn 4 % in (PitchSurface): 19.7 % of the box. */
export const PENALTY_AREA_SHARE = 0.2;
/** Free points between two notices, and between a notice and a penalty area. */
const GAP = 6;

/** The lines of a board (theme `type`): its title, a line of detail, the padding of its panel. */
const TITLE_LINE = 28;
const DETAIL_LINE = 18;
const PANEL_PADDING = 16;
/** Icon, its gap and the padding beside the words. */
const PANEL_SIDES = 22 + 8 + 24;
/** The widest letters of the detail line take about this much (points). */
const DETAIL_LETTER = 7;

/** The height of a board before it is drawn: the detail takes two lines when it is long for this pitch. */
export function boardHeight(detail: string, width: number) {
  if (!detail) return TITLE_LINE + PANEL_PADDING;
  const room = Math.max(1, width * 0.86 - PANEL_SIDES);
  const lines = detail.length * DETAIL_LETTER > room ? 2 : 1;
  return TITLE_LINE + DETAIL_LINE * lines + PANEL_PADDING;
}

export type NoticePlace =
  /** In the band over the pitch: its bottom edge, points over the box. */
  | { at: 'above'; lift: number }
  /** On the pitch: its top edge, and whether there is room for the line under the title. */
  | { at: 'pitch'; top: number; detail: boolean };

/** Between the two penalty areas, clear of both. */
export function freeBand(height: number) {
  const edge = Math.ceil(height * PENALTY_AREA_SHARE) + GAP;
  return { top: edge, bottom: height - edge };
}

/**
 * TD18–TD20: the place of the referee's board (and of every notice of its
 * kind), and the top edge of a substitution notice that is up at the same time
 * (null: none on the pitch).
 */
export function placeNotices({
  height,
  roomAbove,
  board,
  titleHeight,
  substitutionHeight = 0,
  ballInTopHalf,
}: {
  /** The height of the pitch box. */
  height: number;
  /** The empty band over it. */
  roomAbove: number;
  /** The height of the board, 0 when there is none. */
  board: number;
  /** The height of the board without its detail. */
  titleHeight: number;
  /** The height of the substitution notice, 0 when there is none. */
  substitutionHeight?: number;
  /** As drawn, after the change of ends. */
  ballInTopHalf: boolean;
}): { board: NoticePlace | null; substitution: NoticePlace | null } {
  const band = freeBand(height);
  const room = band.bottom - band.top;
  // A substitution names people: it has the band over the pitch first.
  const substitutionAbove = substitutionHeight > 0 && roomAbove >= substitutionHeight;
  const substitutionOnPitch = substitutionHeight > 0 && !substitutionAbove;
  const bandTaken = substitutionAbove ? substitutionHeight : 0;
  const boardAbove = board > 0 && roomAbove - bandTaken >= board + GAP;

  const middle = (size: number): NoticePlace => ({ at: 'pitch', top: Math.round((height - size) / 2), detail: true });
  const above = (lift: number): NoticePlace => ({ at: 'above', lift });
  const substitutionAlone = substitutionAbove ? above(0) : substitutionOnPitch ? middle(substitutionHeight) : null;

  if (board <= 0) return { board: null, substitution: substitutionAlone };
  if (boardAbove) return { board: above(bandTaken + GAP), substitution: substitutionAlone };

  if (!substitutionOnPitch) {
    // In the middle of its half, as far as the penalty area lets it.
    const centre = height * (ballInTopHalf ? 0.65 : 0.35);
    const top = Math.min(band.bottom - board, Math.max(band.top, centre - board / 2));
    return { board: { at: 'pitch', top: Math.round(top), detail: true }, substitution: substitutionAlone };
  }

  // Both between the penalty areas: the board on the far side of the ball, the substitution next to it.
  const detail = board + GAP + substitutionHeight <= room;
  const size = detail ? board : titleHeight;
  const both = size + GAP + substitutionHeight;
  const first = Math.round(Math.max(0, (height - both) / 2));
  return ballInTopHalf
    ? {
        board: { at: 'pitch', top: first + substitutionHeight + GAP, detail },
        substitution: { at: 'pitch', top: first, detail: true },
      }
    : {
        board: { at: 'pitch', top: first, detail },
        substitution: { at: 'pitch', top: first + size + GAP, detail: true },
      };
}
