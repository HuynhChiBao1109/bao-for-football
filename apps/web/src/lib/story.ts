import type { StoryStep } from '../types';

/**
 * logic.md 1.8 S11: helpers of the story dialogue (fill the user's team name,
 * the speaker badge). The server fills {doi_nha} in the story view; the match
 * result steps are filled here.
 */

const TEAM_PLACEHOLDER = /\{\s*(?:doi_nha|doi_nha_cua_ban|team)\s*\}/gi;

export function fillStoryText(text: string, teamName?: string | null) {
  const name = teamName?.trim();
  return name ? text.replace(TEAM_PLACEHOLDER, name) : text;
}

export function fillStorySteps(steps: StoryStep[], teamName?: string | null): StoryStep[] {
  return steps.map((step) =>
    step.kind === 'line'
      ? { ...step, speaker: fillStoryText(step.speaker, teamName), text: fillStoryText(step.text, teamName) }
      : { ...step, text: fillStoryText(step.text, teamName) },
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
