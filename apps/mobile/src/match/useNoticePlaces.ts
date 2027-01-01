/** Keeps the notices of the pitch in their places while they are up (logic.md 21.4 TD18–TD20). */
import { useRef } from 'react';
import { boardHeight, placeNotices } from './noticePlace';
import { SKILL_PANEL_HEIGHT } from './PitchOverlays';
import { substitutionNoticeHeight } from './SubstitutionLayer';

type Places = ReturnType<typeof placeNotices>;

/**
 * Called on every animation frame. A notice stays where it came up, whatever
 * the ball does: the places are worked out again only when one more comes, or
 * when the pitch changes its size.
 */
export function useNoticePlaces({
  width,
  height,
  roomAbove,
  board,
  substitution,
  ballInTopHalf,
}: {
  width: number;
  height: number;
  roomAbove: number;
  board: { key: string; detail: string } | null;
  substitution: { key: string; lines: Parameters<typeof substitutionNoticeHeight>[0] } | null;
  ballInTopHalf: boolean;
}): Places {
  const placedRef = useRef<{ board: string; substitution: string; box: string; places: Places } | null>(null);
  const boardKey = board?.key ?? '';
  const substitutionKey = substitution?.key ?? '';
  const box = `${width}x${height}:${Math.round(roomAbove)}`;
  const placed = placedRef.current;
  const stays =
    placed !== null &&
    placed.box === box &&
    (!boardKey || placed.board === boardKey) &&
    (!substitutionKey || placed.substitution === substitutionKey);
  const places = stays
    ? placed.places
    : placeNotices({
        height,
        roomAbove,
        board: board ? boardHeight(board.detail, width) : 0,
        titleHeight: boardHeight('', width),
        substitutionHeight: substitution ? substitutionNoticeHeight(substitution.lines) : 0,
        ballInTopHalf,
      });
  placedRef.current = { board: boardKey, substitution: substitutionKey, box, places };
  return places;
}

/** The top edge of the panel that names a skill: the same rule, chosen when the skill starts. */
export function useSkillPanelTop(skill: number, height: number, ballInTopHalf: boolean) {
  const placedRef = useRef({ skill: 0, top: 0 });
  if (!skill) {
    placedRef.current = { skill: 0, top: 0 };
  } else if (placedRef.current.skill !== skill) {
    const { board } = placeNotices({
      height,
      roomAbove: 0,
      board: SKILL_PANEL_HEIGHT,
      titleHeight: SKILL_PANEL_HEIGHT,
      ballInTopHalf,
    });
    placedRef.current = { skill, top: board?.at === 'pitch' ? board.top : 0 };
  }
  return placedRef.current.top;
}
