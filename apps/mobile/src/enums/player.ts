import { withTexts } from '../i18n';

export const PlayerSeason = {
  Normal: 'normal',
  SpecialYear: 'special year',
  SpecialMatch: 'special match',
  MomentTime: 'moment time',
} as const;

export type PlayerSeason = (typeof PlayerSeason)[keyof typeof PlayerSeason];

/** Each `label` is read from the dictionary on each access (`market.seasonOption.*`). */
export const PLAYER_SEASON_OPTIONS = [
  withTexts({ value: PlayerSeason.Normal }, { label: 'market.seasonOption.normal' }),
  withTexts({ value: PlayerSeason.SpecialYear }, { label: 'market.seasonOption.special_year' }),
  withTexts({ value: PlayerSeason.SpecialMatch }, { label: 'market.seasonOption.special_match' }),
  withTexts({ value: PlayerSeason.MomentTime }, { label: 'market.seasonOption.moment_time' }),
] as const;

export const PlayerPosition = {
  GK: 'GK',
  LB: 'LB',
  CB: 'CB',
  RB: 'RB',
  LWB: 'LWB',
  RWB: 'RWB',
  CDM: 'CDM',
  CM: 'CM',
  CAM: 'CAM',
  LMF: 'LMF',
  RMF: 'RMF',
  DMF: 'DMF',
  CMF: 'CMF',
  AMF: 'AMF',
  CF: 'CF',
  LW: 'LW',
  RW: 'RW',
  SS: 'SS',
} as const;

export type PlayerPosition = (typeof PlayerPosition)[keyof typeof PlayerPosition];

export const PLAYER_POSITION_OPTIONS = Object.values(PlayerPosition);
