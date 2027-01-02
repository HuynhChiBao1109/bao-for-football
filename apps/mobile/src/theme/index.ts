/**
 * B4F mobile design tokens.
 *
 * The idea: the night match. The ground is a saturated cobalt sky, a plane that
 * matters is electric blue with white figures, and its edge is lit by a cyan
 * tube. Light is a signal: only the thing to look at glows. Gold is for what is rare.
 */
import type { TextStyle } from 'react-native';

export const color = {
  /** App background: the sky over the stadium. Blue, never black. */
  paper: '#08123F',
  /** Resting surface one step above the background. */
  mist: '#0F1D5E',
  /** Raised surface: pressed rows, inputs, chips, quiet buttons. */
  fog: '#1A2C80',
  /** Hairlines and inactive tracks. */
  line: '#2C42A8',
  /** The filled plane. Takes light figures (`ink`, `white`). */
  blue: '#1F5BFF',
  /** Blue while pressed. */
  blueDown: '#1748D6',
  /** Blue-tinted plane, behind content that belongs to a blue thing. */
  blueWash: '#14308F',
  /** The neon tube: glows, edges, markers, meters and skill effects. Figures on it are `deep`. */
  cyan: '#35DCFF',
  /** Neon that is switched low: a skill that is still charging. */
  cyanDown: '#1C93C9',
  /** Neon as small text and icons. */
  cyanInk: '#6BE6FF',
  /** Primary text, on the ground and on a blue plane. */
  ink: '#F0F5FF',
  /** The deepest plane: stages, wells behind artwork, the away side. Also figures on cyan, gold and white. */
  deep: '#040925',
  /** Deep while pressed, and tracks on it. */
  deepDown: '#1B2A66',
  /** Secondary text. Not on a blue plane. */
  ash: '#B4C3F0',
  /** Tertiary text and disabled. */
  smoke: '#98A7DC',
  /** Figures on a deep plane, on the pitch or over artwork. Also the pitch lines. */
  white: '#FFFFFF',
  /** Secondary text on a deep plane. */
  frost: '#C6D3F7',
  /** Money, rewards and rarity as a filled shape. Takes `deep` figures. */
  gold: '#FFCB3D',
  /** The lowest of the three metals of a card. */
  bronze: '#E39A5F',
  /** Gold as text or an icon. */
  goldInk: '#FFD768',
  /** Gains and success. */
  ok: '#4BE8A4',
  /** Errors and losses as text or a line. */
  danger: '#FF8095',
  /** The referee's red card, a filled shape. */
  red: '#E5263F',
  /** The pitch, nowhere else. */
  grass: '#1F8049',
  grassDark: '#1A7341',
  /** Small panels that lie on the picture: counters, side buttons. */
  panel: 'rgba(8,18,63,0.84)',
  /** The dock: lists run under it, so almost nothing shows through. */
  dock: 'rgba(8,18,63,0.97)',
  /** Something is waiting: the mark on a button. */
  alert: '#E5263F',
  /** Scrims over content. */
  scrim: 'rgba(4,9,37,0.72)',
} as const;

export type ColorName = keyof typeof color;

/**
 * One tint for each door of the hub, so a mode is known by its colour before its name is read.
 * `dark` is the side the words lie on, `edge` the lit rim.
 */
export const cardTint = {
  blue: { dark: '#0B2C8F', base: '#1F5BFF', bright: '#4FB4FF', edge: '#BFE6FF' },
  violet: { dark: '#32128A', base: '#6530E0', bright: '#A46BFF', edge: '#DCC8FF' },
  amber: { dark: '#7A3A02', base: '#C46A08', bright: '#FFC04A', edge: '#FFE3A3' },
  navy: { dark: '#060E36', base: '#10205F', bright: '#24409C', edge: '#8FB4FF' },
} as const;

export type CardTint = keyof typeof cardTint;

/**
 * The metal of a player card, by the grade of his overall (rankOf). `dark` lies under the figures,
 * `edge` is the lit rim.
 */
export const gradeTint = {
  gold: { dark: '#5E3A00', base: '#E0A21C', edge: '#FFE08A' },
  violet: { dark: '#32128A', base: '#7A3FF0', edge: '#D3B8FF' },
  blue: { dark: '#0B2C8F', base: '#2C78FF', edge: '#8FD0FF' },
  green: { dark: '#06402E', base: '#1FA56B', edge: '#8FF5C4' },
  steel: { dark: '#141F57', base: '#4A5FA8', edge: '#B4C3F0' },
} as const;

export type GradeTint = keyof typeof gradeTint;

/** The light around a neon edge, as a `boxShadow`. For the one thing on the screen that should be seen first. */
export const glow = {
  cyan: '0px 0px 14px rgba(53,220,255,0.55)',
  gold: '0px 0px 22px rgba(255,203,61,0.65)',
} as const;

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
