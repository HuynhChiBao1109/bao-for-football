import { withTexts } from '../i18n';
import { tactics as tacticsTexts } from '../i18n/locales/tactics';
import type { CoachPlayStyle, Tactics, TacticsMentality, TacticsPlayStyle } from '../types';

export const DEFAULT_TACTICS: Tactics = {
  formation: '4-3-3',
  passRatio: 50,
  shotRatio: 50,
  pressure: 50,
  mentality: 'balanced',
  defensiveWidth: 5,
  defensiveDepth: 5,
  buildUpPlay: 'balanced',
  chanceCreation: 'balanced',
  attackingWidth: 5,
  playersInBox: 5,
  corners: 3,
  freeKicks: 3,
  playStyle: null,
  mode: 'casual',
  lineup: [],
  gameplay: {
    passSpeedScale: 1.05,
    interceptionRadius: 1.02,
    gkBuildUpBias: 1,
    tempoScale: 1.05,
  },
};

/*
 * The texts of the three catalogues below are in `i18n/locales/tactics.ts` and are
 * read each time they are read, so they follow the language (logic.md 29.2).
 * Copying an entry (`{ ...option }`) copies the texts of that moment.
 */

const MENTALITIES: readonly TacticsMentality[] = [
  'park_the_bus',
  'ultra_defensive',
  'defensive',
  'balanced',
  'attacking',
  'ultra_attacking',
  'high_line',
];

export const MENTALITY_OPTIONS: Array<{ value: TacticsMentality; label: string }> = MENTALITIES.map((value) =>
  withTexts({ value }, { label: `tactics.mentality.${value}` }),
);

const PLAY_STYLES: readonly TacticsPlayStyle[] = ['long_ball', 'short_passing', 'balanced', 'counter_attack'];

export const PLAY_STYLE_OPTIONS: Array<{ value: TacticsPlayStyle; label: string }> = PLAY_STYLES.map((value) =>
  withTexts({ value }, { label: `tactics.playStyle.${value}` }),
);

const COACH_PLAY_STYLES: readonly CoachPlayStyle[] = [
  'possession_game',
  'quick_counter',
  'long_ball_counter',
  'out_wide',
  'long_ball',
  'overload',
];

/**
 * logic.md 7.7: the six coach play styles, as shown on the Tactics page.
 * `label` is the name in the current language; `english` is the English name,
 * a proper name that is the same in every language (in English the two are equal).
 */
export const COACH_PLAY_STYLE_CARDS: Array<{
  value: CoachPlayStyle;
  label: string;
  english: string;
  traits: string;
  strengths: string;
  weaknesses: string;
}> = COACH_PLAY_STYLES.map((value) =>
  withTexts(
    { value, english: tacticsTexts[`coach.name.${value}`].en },
    {
      label: `tactics.coach.name.${value}`,
      traits: `tactics.coach.traits.${value}`,
      strengths: `tactics.coach.strengths.${value}`,
      weaknesses: `tactics.coach.weaknesses.${value}`,
    },
  ),
);

export function normalizeCoachPlayStyle(value: unknown): CoachPlayStyle | null {
  const normalized = String(value ?? '');
  return COACH_PLAY_STYLE_CARDS.some((card) => card.value === normalized)
    ? (normalized as CoachPlayStyle)
    : null;
}

export function normalizeTacticLevel(value: unknown, fallback: number, max: number) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.max(1, Math.min(max, Math.round(numeric)));
}

export function normalizeMentality(value: unknown): TacticsMentality {
  const normalized = String(value ?? '');
  return MENTALITY_OPTIONS.some((option) => option.value === normalized)
    ? (normalized as TacticsMentality)
    : DEFAULT_TACTICS.mentality;
}

export function normalizePlayStyle(value: unknown): TacticsPlayStyle {
  const normalized = String(value ?? '');
  return PLAY_STYLE_OPTIONS.some((option) => option.value === normalized)
    ? (normalized as TacticsPlayStyle)
    : 'balanced';
}
