import { API_BASE_URL } from './apiClient';
import type { StoryStep } from '../types';

/** logic.md 1.8 S14: "/story-art/…" (served by the API) → a full URL; anything else as is. */
export function storyArtUrl(path?: string | null): string | null {
  const value = String(path ?? '').trim();
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  return `${API_BASE_URL}${value.startsWith('/') ? '' : '/'}${value}`;
}

/** Every portrait and background of the steps, to load them before they are needed. */
export function storyArtUrls(steps: StoryStep[]): string[] {
  const urls = new Set<string>();
  for (const step of steps) {
    const path = step.kind === 'line' ? step.portrait : step.kind === 'scene' ? step.background : null;
    const url = storyArtUrl(path);
    if (url) urls.add(url);
  }
  return [...urls];
}

/**
 * logic.md 1.8 S11: helpers of the story dialogue (fill the user's team name,
 * the speaker badge). The server fills {doi_nha} in the story view; the match
 * result steps are filled here.
 */

const TEAM_PLACEHOLDER = /\{\s*(?:doi_nha|doi_nha_cua_ban|team)\s*\}/gi;
/** logic.md 1.9 OB7: {hlv} = the manager's (player's) name. */
const MANAGER_PLACEHOLDER = /\{\s*(?:hlv|manager)\s*\}/gi;
/** Who {hlv} is when the team has no manager name (older accounts); same as the server. */
export const DEFAULT_MANAGER_NAME = 'Huy';

export function fillStoryText(text: string, teamName?: string | null, managerName?: string | null) {
  const name = teamName?.trim();
  const manager = managerName?.trim() || DEFAULT_MANAGER_NAME;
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

/** "Anh Lực" → "AL", "Huy" → "H": first letter of the first and the last word. */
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
