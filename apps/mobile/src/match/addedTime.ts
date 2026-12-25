import { t } from '@/i18n';
import type { MatchSnapshot } from '@/types';

/*
 * logic.md 25.43 BG4: in added time the clock stands at 45:00 or 90:00 and what
 * is played past it is counted beside it. `displaySecond` runs on through it.
 */

type ClockFrame = Pick<MatchSnapshot, 'phase' | 'displaySecond' | 'addedTime'>;

/** The board is shown over the pitch for this many match seconds (about two real ones). */
const BOARD_SECONDS = 55;

/** 45:00 or 90:00 in match seconds, for the half this frame belongs to. */
export function regularEndSecond(phase: string | undefined) {
  return (phase === 'first_half' || phase === 'half_time' ? 45 : 90) * 60;
}

/** Match seconds played past 45:00 / 90:00; 0 before that and at half-time. */
export function getAddedSeconds(snapshot: ClockFrame | null) {
  if (!snapshot || snapshot.phase === 'half_time') return 0;
  const second = Number(snapshot.displaySecond);
  return Number.isFinite(second) ? Math.max(0, second - regularEndSecond(snapshot.phase)) : 0;
}

/** The minute of added time being played (1 for the first), or null: the 2 of "90+2'". */
export function getAddedMinute(snapshot: ClockFrame | null) {
  const seconds = getAddedSeconds(snapshot);
  return seconds > 0 ? Math.floor(seconds / 60) + 1 : null;
}

/** "+1:24", or '' outside added time. */
export function formatAddedClock(snapshot: ClockFrame | null) {
  const seconds = Math.floor(getAddedSeconds(snapshot));
  return seconds > 0 ? `+${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` : '';
}

/** The minutes on the board while the time is being played, else null. */
export function getBoardMinutes(snapshot: ClockFrame | null) {
  if (snapshot?.phase !== 'first_half' && snapshot?.phase !== 'second_half') return null;
  return getAddedSeconds(snapshot) > 0 ? (snapshot.addedTime?.minutes ?? null) : null;
}

/** What the board says as it goes up, for its first moments; '' after that. */
export function getBoardTitle(snapshot: ClockFrame) {
  const minutes = getBoardMinutes(snapshot);
  if (minutes === null || getAddedSeconds(snapshot) > BOARD_SECONDS) return '';
  return t('match.addedTime.board', { minutes });
}
