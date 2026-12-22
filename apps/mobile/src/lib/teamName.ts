import { t } from '@/i18n';

/**
 * logic.md 1.9 OB6: the FC name chosen with the starter club. Same rule as the
 * server (apps/server/src/modules/team/team-name.util.ts): 3–30 characters
 * after trimming; letters (Vietnamese included), digits, spaces and . ' - &.
 */
export const TEAM_NAME_MIN_LENGTH = 3;
export const TEAM_NAME_MAX_LENGTH = 30;

const ALLOWED = /^[\p{L}\p{M}\p{N} .'&-]+$/u;
const NOT_ALLOWED = /[^\p{L}\p{M}\p{N} .'&-]/gu;
const HAS_LETTER = /\p{L}/u;

export function cleanTeamName(value: string) {
  return value.normalize('NFC').replace(/\s+/g, ' ').trim();
}

/** What is wrong, in the language of the moment it is called, or null when the name is fine. */
export function teamNameError(value: string): string | null {
  const name = cleanTeamName(value);
  const length = Array.from(name).length;
  if (!length) return t('onboarding.teamName.empty');
  if (length < TEAM_NAME_MIN_LENGTH) return t('onboarding.teamName.tooShort', { min: TEAM_NAME_MIN_LENGTH });
  if (length > TEAM_NAME_MAX_LENGTH) return t('onboarding.teamName.tooLong', { max: TEAM_NAME_MAX_LENGTH });
  if (!ALLOWED.test(name)) return t('onboarding.teamName.invalid');
  if (!HAS_LETTER.test(name)) return t('onboarding.teamName.noLetter');
  return null;
}

/**
 * logic.md 1.9 OB7: the manager's (player's) name, the story's {hlv}. Same rule
 * as the server's normalizeManagerName: 2–24 characters; letters, spaces and
 * . ' - only; at least one letter.
 */
export const MANAGER_NAME_MIN_LENGTH = 2;
export const MANAGER_NAME_MAX_LENGTH = 24;
const MANAGER_ALLOWED = /^[\p{L}\p{M} .'-]+$/u;

export function managerNameError(value: string): string | null {
  const name = cleanTeamName(value);
  const length = Array.from(name).length;
  if (!length) return t('onboarding.managerName.empty');
  if (length < MANAGER_NAME_MIN_LENGTH) return t('onboarding.managerName.tooShort', { min: MANAGER_NAME_MIN_LENGTH });
  if (length > MANAGER_NAME_MAX_LENGTH) return t('onboarding.managerName.tooLong', { max: MANAGER_NAME_MAX_LENGTH });
  if (!MANAGER_ALLOWED.test(name)) return t('onboarding.managerName.invalid');
  if (!HAS_LETTER.test(name)) return t('onboarding.managerName.noLetter');
  return null;
}

/** The suggested name: the club's own name, cut to the rule at a whole word. */
export function defaultTeamName(clubName: string) {
  const chars = Array.from(cleanTeamName(clubName.replace(NOT_ALLOWED, ' ')));
  let name = chars.slice(0, TEAM_NAME_MAX_LENGTH).join('');
  if (chars.length > TEAM_NAME_MAX_LENGTH && chars[TEAM_NAME_MAX_LENGTH] !== ' ') {
    const lastSpace = name.lastIndexOf(' ');
    if (lastSpace > 0) name = name.slice(0, lastSpace);
  }
  name = name.trim();
  return teamNameError(name) ? 'B4F FC' : name;
}
