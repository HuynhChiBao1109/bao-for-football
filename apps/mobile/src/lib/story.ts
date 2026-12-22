import { t } from '../i18n';
import type { StoryStep } from '../types';

/**
 * logic.md 1.8 S11: helpers of the story dialogue (fill the user's team name
 * and the coach's name, the speaker badge). The server fills {doi_nha} and
 * {hlv} in the story view; the match result steps, the prologue and the guided
 * tour are filled here.
 */

const TEAM_PLACEHOLDER = /\{\s*(?:doi_nha|doi_nha_cua_ban|team)\s*\}/gi;
/** logic.md 1.9 OB7: {hlv} = the manager's (player's) name. */
const MANAGER_PLACEHOLDER = /\{\s*(?:hlv|manager)\s*\}/gi;

/**
 * logic.md 1.9 OB7: the coach's own name, or null when the account has none.
 * The coach name of the team (typed at the set-up); a team made before the
 * set-up asked for it has none, and the account's own name stands in.
 */
export function ownManagerName(managerName?: string | null, userName?: string | null): string | null {
  return managerName?.trim() || userName?.trim() || null;
}

/**
 * logic.md 1.9 OB7: the name to write wherever the coach is named. The one
 * place in the app that decides it: the coach's own name (above), else the
 * plain word for a coach in the current language. Never a made-up name. Same
 * order as the server (team-name.util.ts resolveManagerName).
 *
 * Screens do not call this with session data themselves: `useManagerName()`
 * (hooks/useTeam.ts) does, and follows the language.
 */
export function resolveManagerName(managerName?: string | null, userName?: string | null): string {
  return ownManagerName(managerName, userName) ?? t('modes.coachNameFallback');
}

/** `managerName` is the name to write for {hlv}: `useManagerName()`, or a name the caller owns. */
export function fillStoryText(text: string, teamName?: string | null, managerName?: string | null) {
  const name = teamName?.trim();
  const manager = resolveManagerName(managerName);
  const withTeam = name ? text.replace(TEAM_PLACEHOLDER, () => name) : text;
  return withTeam.replace(MANAGER_PLACEHOLDER, () => manager);
}

export function fillStorySteps(
  steps: StoryStep[],
  teamName?: string | null,
  managerName?: string | null,
): StoryStep[] {
  return steps.map((step) =>
    step.kind === 'line'
      ? {
          ...step,
          speaker: fillStoryText(step.speaker, teamName, managerName),
          text: fillStoryText(step.text, teamName, managerName),
        }
      : { ...step, text: fillStoryText(step.text, teamName, managerName) },
  );
}

/** "Anh Luke" → "AL", "Kenny" → "K": first letter of the first and the last word. */
export function speakerInitials(name: string) {
  const words = name.normalize('NFC').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  const first = Array.from(words[0])[0] ?? '';
  const last = words.length > 1 ? (Array.from(words[words.length - 1])[0] ?? '') : '';
  return `${first}${last}`.toLocaleUpperCase('vi');
}

export const SPEAKER_TONES = 6;

/** The same name always gets the same badge colour (0..SPEAKER_TONES-1). */
export function speakerTone(name: string) {
  let hash = 0;
  for (const char of name.normalize('NFC').trim().toLocaleLowerCase('vi')) {
    hash = (Math.imul(hash, 31) + (char.codePointAt(0) ?? 0)) >>> 0;
  }
  return hash % SPEAKER_TONES;
}

/** Stored "AM" / "DM" are written CAM / CDM on screen. */
export function storyPositionLabel(position?: string | null) {
  const value = String(position ?? '').trim().toUpperCase();
  if (value === 'AM') return 'CAM';
  if (value === 'DM') return 'CDM';
  return value;
}
