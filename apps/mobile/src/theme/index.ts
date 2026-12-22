/**
 * REDLOCK mobile design tokens.
 *
 * The idea: the red card. Red is a surface, not an outline. Emphasis is a solid
 * red plane with black type on it, cut at the 9 degree lean of the club mark.
 * Everything that is not emphasis stays black, flat and quiet.
 */
import type { TextStyle } from 'react-native';

export const color = {
  /** App background. True black: the stadium at night. */
  black: '#000000',
  /** Resting surface one step above the background. */
  coal: '#131313',
  /** Raised surface: pressed rows, inputs, chips. */
  slate: '#1E1E1E',
  /** Hairlines and inactive tracks. */
  line: '#2C2C2C',
  /** The red card. */
  red: '#E8112D',
  /** Red while pressed. */
  redDown: '#B50D23',
  /** Red-tinted dark plane, behind red content. */
  redDeep: '#3D0710',
  /** Red that stays readable as small text on black. */
  redInk: '#FF5566',
  /** Primary text and pitch lines. */
  chalk: '#F4F2EE',
  /** Secondary text. */
  ash: '#A3A3A3',
  /** Tertiary text and disabled. */
  smoke: '#6E6E6E',
  /** Money, rewards and rarity only. */
  gold: '#F3C24F',
  /** Gains and success. */
  ok: '#3DDC84',
  /** The pitch, nowhere else. */
  grass: '#0F3F27',
  grassDark: '#0B3320',
  /** Scrims over content. */
  scrim: 'rgba(0,0,0,0.72)',
} as const;

export type ColorName = keyof typeof color;

export const font = {
  /** Scores, screen titles, big numbers. */
  display: 'BarlowCondensed_800ExtraBold_Italic',
  /** Smaller display lines. */
  displayBold: 'BarlowCondensed_700Bold_Italic',
  /** Upright condensed figures: stats, timers, shirt numbers. */
  figure: 'BarlowCondensed_600SemiBold',
  body: 'BeVietnamPro_400Regular',
  bodyMedium: 'BeVietnamPro_500Medium',
  bodySemi: 'BeVietnamPro_600SemiBold',
  bodyBold: 'BeVietnamPro_700Bold',
} as const;

/** Vietnamese stacks marks above and below a letter (ợ, ễ), so display lines get about 1.25 of height. */
export const type = {
  hero: { fontFamily: font.display, fontSize: 56, lineHeight: 66 },
  h1: { fontFamily: font.display, fontSize: 40, lineHeight: 50 },
  h2: { fontFamily: font.display, fontSize: 30, lineHeight: 38 },
  h3: { fontFamily: font.displayBold, fontSize: 22, lineHeight: 28 },
  figure: { fontFamily: font.figure, fontSize: 20, lineHeight: 24 },
  figureSm: { fontFamily: font.figure, fontSize: 15, lineHeight: 18 },
  title: { fontFamily: font.bodySemi, fontSize: 16, lineHeight: 22 },
  body: { fontFamily: font.body, fontSize: 15, lineHeight: 22 },
  bodyStrong: { fontFamily: font.bodySemi, fontSize: 15, lineHeight: 22 },
  small: { fontFamily: font.body, fontSize: 13, lineHeight: 18 },
  smallStrong: { fontFamily: font.bodySemi, fontSize: 13, lineHeight: 18 },
  micro: { fontFamily: font.bodyMedium, fontSize: 11, lineHeight: 14 },
} satisfies Record<string, TextStyle>;

export type TypeName = keyof typeof type;

export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
  xxxl: 40,
} as const;

export const radius = {
  /** Controls and rows. */
  sm: 4,
  /** Panels. */
  md: 8,
  /** Sheet tops. */
  lg: 18,
} as const;

/** The lean of the club mark. tan(9deg): horizontal offset per unit of height. */
export const LEAN = 0.158;

/** Height of the bottom dock, without the safe-area inset. */
export const DOCK_HEIGHT = 62;

/** Screens never grow wider than a phone, also on tablet and web. */
export const MAX_WIDTH = 520;
