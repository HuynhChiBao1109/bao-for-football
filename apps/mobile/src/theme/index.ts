/**
 * B4F mobile design tokens.
 *
 * The idea: the home shirt. White is the ground, cyan is the shirt and the
 * figures on it are ink. Emphasis is one solid cyan plane with ink type on it,
 * cut at the lean of the letters in the mark. Everything that is not emphasis
 * stays white, flat and quiet.
 */
import type { TextStyle } from 'react-native';

export const color = {
  /** App background. True white: the chalk of the touchline. */
  paper: '#FFFFFF',
  /** Resting surface one step above the background. */
  mist: '#EEF5F8',
  /** Raised surface: pressed rows, inputs, chips. */
  fog: '#DDE9EE',
  /** Hairlines and inactive tracks. */
  line: '#C8D7DE',
  /** The home shirt: a filled plane. Takes ink figures, never white text. */
  cyan: '#10C4EE',
  /** Cyan while pressed. */
  cyanDown: '#0BA6CC',
  /** Cyan-tinted light plane, behind cyan content. */
  cyanWash: '#D7F4FC',
  /** Cyan that stays readable as small text, icons and thin lines on white. */
  cyanInk: '#007A99',
  /** Primary text, the figures on a cyan plane, and the dark plane. */
  ink: '#0A2533',
  /** Ink while pressed. */
  inkDown: '#1C3D4D',
  /** Secondary text. */
  ash: '#4C6370',
  /** Tertiary text and disabled. */
  smoke: '#667B86',
  /** Figures on an ink plane, on the pitch or over artwork. Also the pitch lines. */
  white: '#FFFFFF',
  /** Secondary text on an ink plane. */
  frost: '#B9CDD6',
  /** Money, rewards and rarity as a filled shape. Takes ink figures. */
  gold: '#FFC83D',
  /** Gold as text or an icon on white. */
  goldInk: '#8F5F00',
  /** Gains and success. */
  ok: '#0B8043',
  /** Errors, losses and the referee's red card. */
  danger: '#D92D3A',
  /** The pitch, nowhere else. */
  grass: '#1F8049',
  grassDark: '#1A7341',
  /** Scrims over content. */
  scrim: 'rgba(10,37,51,0.6)',

  // Names of the red-and-black theme, kept only until every screen has moved to the names above.
  /** @deprecated use paper (background) or ink (figures on a plane) */
  black: '#FFFFFF',
  /** @deprecated use mist */
  coal: '#EEF5F8',
  /** @deprecated use fog */
  slate: '#DDE9EE',
  /** @deprecated use cyan, cyanInk or danger */
  red: '#10C4EE',
  /** @deprecated use cyanDown */
  redDown: '#0BA6CC',
  /** @deprecated use cyanWash */
  redDeep: '#D7F4FC',
  /** @deprecated use cyanInk or danger */
  redInk: '#007A99',
  /** @deprecated use ink (on white) or white (on a plane) */
  chalk: '#0A2533',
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

/**
 * The lean of the mark: the italic angle of the display face, so the edge of a
 * plane runs parallel to the letters on it. tan(7deg): horizontal offset per unit of height.
 */
export const LEAN = 0.123;

/** Height of the bottom dock, without the safe-area inset. */
export const DOCK_HEIGHT = 62;

/** Screens never grow wider than a phone, also on tablet and web. */
export const MAX_WIDTH = 520;
