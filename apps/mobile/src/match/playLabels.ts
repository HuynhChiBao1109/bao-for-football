/**
 * Short words for a good moment (logic.md 21.4 TD15–TD17): "Cứa lòng", "Một
 * chạm", "Cắt bóng", beside the player who did it, then gone.
 *
 * Plain logic, no React Native: apps/server/test/match-viewing-mobile.test.js reads it.
 */
import type { MatchSnapshot } from '@/types';
import { MATCH_EVENT } from './matchEvents';
import { isDrivenShot, isShotFrame } from './playCues';

/**
 * TD16: from the rarest to the most common. Two at once: the rarer one is
 * shown. An ordinary pass, shot or tackle has none, and a skill is announced
 * by its own panel.
 */
export const PLAY_LABELS = ['chip', 'header', 'slide', 'one_touch', 'driven', 'curl', 'interception'] as const;

export type PlayLabelKind = (typeof PLAY_LABELS)[number];

export type PlayLabelCall = { kind: PlayLabelKind; playerId: string };

export const PLAY_LABEL_TIMING = Object.freeze({
  /** How long a label stays (ms of the phone's clock, at any speed: it has to be read). */
  shownMs: 1100,
  /** After this long a more common one may take its place. */
  keepMs: 650,
});

/** The ball has left the foot by then (share of the frame): a label never tells what is about to come. */
const STRUCK_SHARE = 0.25;
/** The slide has reached the ball by then. */
const SLIDE_SHARE = 0.35;

type LabelledFrame = Pick<MatchSnapshot, 'highlight' | 'ball'> & {
  homePlayers?: MatchSnapshot['homePlayers'];
  awayPlayers?: MatchSnapshot['awayPlayers'];
  /** How much of the frame has been played, 0 to 1 (useMatchMotion). */
  frameProgress?: number;
  whistlePending?: boolean;
};

function shotLabel(frame: LabelledFrame): PlayLabelKind | null {
  const { shotStyle, shotHeight } = frame.highlight;
  if (shotHeight === 'chip') return 'chip';
  if (shotStyle === 'header') return 'header';
  if (shotStyle === 'first_time') return 'one_touch';
  if (isDrivenShot(frame as MatchSnapshot)) return 'driven';
  return shotStyle === 'placed' ? 'curl' : null;
}

/** TD15: the label this frame deserves at this moment of it, or null. */
export function getPlayLabel(frame: LabelledFrame): PlayLabelCall | null {
  const highlight = frame.highlight;
  const progress = Number(frame.frameProgress ?? 0);
  if (!highlight?.actorPlayerId || highlight.skill) return null;
  const playerId = String(highlight.actorPlayerId);
  const call = (kind: PlayLabelKind | null, from: number) =>
    kind && progress >= from ? { kind, playerId } : null;

  if (isShotFrame(frame as MatchSnapshot)) return call(shotLabel(frame), STRUCK_SHARE);
  if (highlight.event === MATCH_EVENT.PASS) {
    return call(highlight.passStyle === 'one_touch' && !highlight.outcome ? 'one_touch' : null, STRUCK_SHARE);
  }
  if (highlight.event === MATCH_EVENT.INTERCEPTION) {
    // logic.md 25.51 CB8: drawn without an owner until he meets it.
    const isHis = String(frame.ball.ownerPlayerId ?? '') === playerId;
    return call(!highlight.outcome && isHis ? 'interception' : null, STRUCK_SHARE);
  }
  if (highlight.event === MATCH_EVENT.SLIDE_TACKLE) return call(highlight.outcome ? null : 'slide', SLIDE_SHARE);
  return null;
}

/** TD16: may `next` take the place of the label that has been up for `ageMs`? */
export function canReplaceLabel(current: PlayLabelKind | null, next: PlayLabelKind, ageMs: number) {
  if (!current || ageMs >= PLAY_LABEL_TIMING.keepMs) return true;
  return PLAY_LABELS.indexOf(next) < PLAY_LABELS.indexOf(current);
}

export const PLAY_LABEL_HEIGHT = 20;

/** The width of a label before it is drawn: its letters at the type it is set in, and its padding. */
export function playLabelWidth(text: string) {
  return Math.ceil(text.length * 7.4 + 12);
}

/**
 * TD17: where the label is drawn (its top left corner): beside the shirt, on
 * the side away from the ball, whole inside the pitch box. `side` is kept for
 * the life of a label unless there is no room there.
 */
export function placePlayLabel({
  centre,
  size,
  labelWidth,
  width,
  height,
  side,
}: {
  /** The centre of his shirt (tokenPoint). */
  centre: { x: number; y: number };
  size: number;
  labelWidth: number;
  width: number;
  height: number;
  side: 'left' | 'right';
}) {
  // Clear of the ring round the man on the ball.
  const reach = size / 2 + 8;
  const fitsLeft = centre.x - reach - labelWidth >= 1;
  const fitsRight = centre.x + reach + labelWidth <= width - 1;
  const left = side === 'left' ? fitsLeft || !fitsRight : !fitsRight && fitsLeft;
  const x = left ? centre.x - reach - labelWidth : centre.x + reach;
  const y = centre.y - PLAY_LABEL_HEIGHT / 2;
  return {
    x: Math.min(Math.max(1, width - labelWidth - 1), Math.max(1, x)),
    y: Math.min(height - PLAY_LABEL_HEIGHT - 1, Math.max(1, y)),
  };
}
