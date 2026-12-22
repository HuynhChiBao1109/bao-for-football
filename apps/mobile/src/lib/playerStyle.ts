/**
 * logic.md 5.10: player styles ("style cầu thủ"), one fixed style per card.
 *
 * Same table and labels as apps/server/src/modules/player/player-style.util.ts
 * (test/player-style.test.js on the server compares the two). Not the coach's
 * team play style (logic.md 7.7).
 *
 * The names and descriptions are in `i18n/locales/styles.ts` (logic.md 29.2).
 */
import { t, withTexts } from '@/i18n';
import { styles as styleTexts } from '@/i18n/locales/styles';

export const PLAYER_STYLE_KEYS = [
  'goal_poacher',
  'target_man',
  'fox_in_the_box',
  'dummy_runner',
  'deep_lying_forward',
  'hole_player',
  'creative_playmaker',
  'box_to_box',
  'orchestrator',
  'destroyer',
  'anchor_man',
  'prolific_winger',
  'roaming_flank',
  'cross_specialist',
  'offensive_fullback',
  'defensive_fullback',
  'fullback_finisher',
  'build_up',
  'offensive_goalkeeper',
  'defensive_goalkeeper',
] as const;

export type PlayerStyleKey = (typeof PLAYER_STYLE_KEYS)[number];

export type PlayerStyleGroup = 'GK' | 'CB' | 'FB' | 'DM' | 'CM' | 'AM' | 'W' | 'WM' | 'ST' | 'SS';

/** ST2: styles of each position group. */
export const PLAYER_STYLES_BY_GROUP: Readonly<Record<PlayerStyleGroup, readonly PlayerStyleKey[]>> = {
  GK: ['offensive_goalkeeper', 'defensive_goalkeeper'],
  CB: ['build_up', 'destroyer'],
  FB: ['offensive_fullback', 'defensive_fullback', 'fullback_finisher'],
  DM: ['destroyer', 'anchor_man', 'orchestrator'],
  CM: ['box_to_box', 'orchestrator'],
  AM: ['hole_player', 'creative_playmaker'],
  W: ['prolific_winger', 'roaming_flank', 'creative_playmaker', 'cross_specialist'],
  WM: ['roaming_flank', 'cross_specialist', 'creative_playmaker', 'hole_player'],
  ST: ['goal_poacher', 'target_man', 'fox_in_the_box', 'dummy_runner', 'deep_lying_forward'],
  SS: ['hole_player', 'creative_playmaker', 'dummy_runner', 'deep_lying_forward'],
};

/** ST2: position code → group (5.7 plus the legacy codes still stored). */
export const PLAYER_STYLE_POSITION_GROUPS: Readonly<Record<string, PlayerStyleGroup>> = {
  GK: 'GK',
  CB: 'CB',
  LCB: 'CB',
  RCB: 'CB',
  SW: 'CB',
  LB: 'FB',
  RB: 'FB',
  LWB: 'FB',
  RWB: 'FB',
  WB: 'FB',
  FB: 'FB',
  CDM: 'DM',
  DM: 'DM',
  LDM: 'DM',
  RDM: 'DM',
  DMF: 'DM',
  CM: 'CM',
  LCM: 'CM',
  RCM: 'CM',
  CMF: 'CM',
  CAM: 'AM',
  AM: 'AM',
  LAM: 'AM',
  RAM: 'AM',
  AMF: 'AM',
  LW: 'W',
  RW: 'W',
  W: 'W',
  LWF: 'W',
  RWF: 'W',
  LM: 'WM',
  RM: 'WM',
  LMF: 'WM',
  RMF: 'WM',
  ST: 'ST',
  CF: 'ST',
  LST: 'ST',
  RST: 'ST',
  FW: 'ST',
  LF: 'ST',
  RF: 'ST',
  ST2: 'ST',
  SS: 'SS',
};

/** The positions shown as "hoạt động ở" for each group (the lineup's codes). */
const GROUP_POSITIONS: Readonly<Record<PlayerStyleGroup, readonly string[]>> = {
  GK: ['GK'],
  CB: ['CB'],
  FB: ['LB', 'RB'],
  DM: ['CDM'],
  CM: ['CM'],
  AM: ['CAM'],
  W: ['LW', 'RW'],
  WM: ['LM', 'RM'],
  ST: ['ST'],
  SS: ['SS'],
};

export function isPlayerStyleKey(value: unknown): value is PlayerStyleKey {
  return (PLAYER_STYLE_KEYS as readonly string[]).includes(String(value));
}

export function toPlayerStyleGroup(position: string | null | undefined): PlayerStyleGroup | null {
  return PLAYER_STYLE_POSITION_GROUPS[String(position ?? '').trim().toUpperCase()] ?? null;
}

/** ST3: a style works only at the positions whose list has it. */
export function isPlayerStyleActive(
  style: string | null | undefined,
  position: string | null | undefined,
): boolean {
  const group = toPlayerStyleGroup(position);
  return Boolean(group && isPlayerStyleKey(style) && PLAYER_STYLES_BY_GROUP[group].includes(style));
}

/** ST8: the lineup positions where a style works, e.g. Hole Player → CAM, LM, RM, SS. */
export function getPlayerStylePositions(style: PlayerStyleKey): string[] {
  return (Object.keys(PLAYER_STYLES_BY_GROUP) as PlayerStyleGroup[])
    .filter((group) => PLAYER_STYLES_BY_GROUP[group].includes(style))
    .flatMap((group) => GROUP_POSITIONS[group]);
}

export type PlayerStyleInfo = {
  /** The Vietnamese name. Data: the same whatever the language of the app. */
  vi: string;
  /** The English name, a proper name. Data as well. */
  en: string;
  /** Đặc trưng. In the current language, like the three texts below. */
  traits: string;
  strengths: string;
  weaknesses: string;
  /** Hợp với. */
  pairsWith: string;
};

/**
 * One style: its two names, which are data, and its four descriptions, which
 * are read from the dictionary each time they are read (so in the language of
 * that moment). Copying the object copies the descriptions of that moment.
 */
function styleInfo(key: PlayerStyleKey): PlayerStyleInfo {
  const name = styleTexts[`name.${key}`];
  return withTexts(
    { vi: name.vi, en: name.en },
    {
      traits: `styles.traits.${key}`,
      strengths: `styles.strengths.${key}`,
      weaknesses: `styles.weaknesses.${key}`,
      pairsWith: `styles.pairsWith.${key}`,
    },
  );
}

/** ST8: labels and the spec text (logic.md 5.10). */
export const PLAYER_STYLE_INFO: Readonly<Record<PlayerStyleKey, PlayerStyleInfo>> = Object.fromEntries(
  PLAYER_STYLE_KEYS.map((key) => [key, styleInfo(key)]),
) as Record<PlayerStyleKey, PlayerStyleInfo>;

/**
 * The name a style is shown by, or null for no style: the name in the current
 * language, then the English name when that is another one. "Tiền đạo cắm ·
 * Goal Poacher" in Vietnamese, "Goal Poacher" in English.
 */
export function playerStyleName(style: string | null | undefined): string | null {
  if (!isPlayerStyleKey(style)) return null;
  const name = t(`styles.name.${style}`);
  const english = PLAYER_STYLE_INFO[style].en;
  return name === english ? english : `${name} · ${english}`;
}
