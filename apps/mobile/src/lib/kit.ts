/**
 * logic.md 6.6: team kits on the client.
 *
 * The colour maths and the rules (KT4, KT5, KT7) are a copy of
 * apps/server/src/modules/team/team-kit.util.ts, so the editor can say what is
 * wrong while the manager chooses; the server checks again when he saves.
 * apps/server/test/kit-shirt-number.test.js keeps the two copies equal.
 *
 * Kit colours are team data, like a crest: they are not UI tokens and never
 * colour anything but a shirt.
 *
 * The texts are in the two languages of the app (i18n/locales/kit.ts) and are
 * read each time they are asked for: the labels and names below are getters,
 * the messages are built when a kit is checked. In Vietnamese they are the
 * server's own words.
 */
import { lazyTexts, t, withTexts } from '@/i18n';
import type { KitDesign, KitPattern, TeamKits } from '../types';

export const KIT_PATTERNS: ReadonlyArray<{ value: KitPattern; label: string }> = [
  withTexts({ value: 'solid' as const }, { label: 'kit.pattern.solid' }),
  withTexts({ value: 'stripes' as const }, { label: 'kit.pattern.stripes' }),
  withTexts({ value: 'hoops' as const }, { label: 'kit.pattern.hoops' }),
  withTexts({ value: 'halves' as const }, { label: 'kit.pattern.halves' }),
  withTexts({ value: 'sash' as const }, { label: 'kit.pattern.sash' }),
];

/** KT1: the 16 colours the editor offers. */
export const KIT_PALETTE: ReadonlyArray<{ hex: string; name: string }> = [
  withTexts({ hex: '#FFFFFF' }, { name: 'kit.colour.white' }),
  withTexts({ hex: '#8FA5B0' }, { name: 'kit.colour.grey' }),
  withTexts({ hex: '#0A2533' }, { name: 'kit.colour.ink' }),
  withTexts({ hex: '#D92D3A' }, { name: 'kit.colour.red' }),
  withTexts({ hex: '#6E1423' }, { name: 'kit.colour.maroon' }),
  withTexts({ hex: '#F2711C' }, { name: 'kit.colour.orange' }),
  withTexts({ hex: '#FFC83D' }, { name: 'kit.colour.gold' }),
  withTexts({ hex: '#9BD636' }, { name: 'kit.colour.lime' }),
  withTexts({ hex: '#1E9E57' }, { name: 'kit.colour.green' }),
  withTexts({ hex: '#0B8FB0' }, { name: 'kit.colour.teal' }),
  withTexts({ hex: '#10C4EE' }, { name: 'kit.colour.cyan' }),
  withTexts({ hex: '#7CC6F2' }, { name: 'kit.colour.sky' }),
  withTexts({ hex: '#1F5FD0' }, { name: 'kit.colour.blue' }),
  withTexts({ hex: '#14285A' }, { name: 'kit.colour.navy' }),
  withTexts({ hex: '#6B3FA0' }, { name: 'kit.colour.purple' }),
  withTexts({ hex: '#E85D9A' }, { name: 'kit.colour.pink' }),
];

const WHITE = '#FFFFFF';
const INK = '#0A2533';

/** KT7: goalkeeper colours, tried in this order. */
export const GOALKEEPER_COLOURS: readonly string[] = [
  '#FFE14D',
  '#F2711C',
  '#9BD636',
  '#E85D9A',
  '#8FA5B0',
  '#111417',
  '#6B3FA0',
];

export const KIT_BALANCE = {
  /** KT5: two kits clash when their closest main colours are nearer than this (ΔE CIE76). */
  clashDistance: 40,
  /**
   * KT5b: two strong colours of about the same hue (red and maroon, blue and
   * navy) read as one team on a small token over grass even when they are a
   * little further apart: they clash up to this distance.
   */
  sameToneDistance: 60,
  /** KT5b: "about the same hue": at most this many degrees apart on the LCh hue circle. */
  sameToneHueDegrees: 20,
  /** KT5b: only a colour at least this saturated (LCh chroma) has a hue the eye goes by. */
  sameToneMinChroma: 25,
  /** KT4: a pattern needs its two colours at least this far apart to be seen. */
  patternDistance: 15,
  /** KT4: contrast ratio the number needs against the primary colour. */
  numberContrast: 3,
} as const;

export const KIT_LABELS: Readonly<Record<'home' | 'away', string>> = lazyTexts({
  home: 'kit.label.home',
  away: 'kit.label.away',
});

/** KT5: what is said when the away kit cannot replace the home kit. A function, so it follows the language. */
export function kitClashMessage(): string {
  return t('kit.errorClash');
}

/** The name of a colour for screen readers; the hex code for a colour outside the palette. */
export function kitColourName(hex: string): string {
  return KIT_PALETTE.find((item) => item.hex === hex.toUpperCase())?.name ?? hex;
}

export function kitPatternLabel(pattern: KitPattern): string {
  return KIT_PATTERNS.find((item) => item.value === pattern)?.label ?? pattern;
}

function toLinearRgb(colour: string): [number, number, number] {
  const value = parseInt(colour.slice(1), 16);
  const channel = (byte: number) => {
    const unit = byte / 255;
    return unit <= 0.04045 ? unit / 12.92 : Math.pow((unit + 0.055) / 1.055, 2.4);
  };
  return [channel((value >> 16) & 255), channel((value >> 8) & 255), channel(value & 255)];
}

function toLab(colour: string): [number, number, number] {
  const [r, g, b] = toLinearRgb(colour);
  const x = (r * 0.4124564 + g * 0.3575761 + b * 0.1804375) / 0.95047;
  const y = r * 0.2126729 + g * 0.7151522 + b * 0.072175;
  const z = (r * 0.0193339 + g * 0.119192 + b * 0.9503041) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

/** KT5: ΔE CIE76 between two "#RRGGBB" colours (0 = the same colour). */
export function colourDistance(first: string, second: string): number {
  const a = toLab(first);
  const b = toLab(second);
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/** KT5b: chroma and hue (degrees, 0–360) of a "#RRGGBB" colour in LCh. */
export function colourChromaHue(colour: string): { chroma: number; hue: number } {
  const [, a, b] = toLab(colour);
  return { chroma: Math.hypot(a, b), hue: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 };
}

/** KT5b: two saturated colours of about the same hue (red and maroon, blue and navy). */
export function coloursShareTone(first: string, second: string): boolean {
  const a = colourChromaHue(first);
  const b = colourChromaHue(second);
  if (Math.min(a.chroma, b.chroma) < KIT_BALANCE.sameToneMinChroma) return false;
  const gap = Math.abs(a.hue - b.hue);
  return Math.min(gap, 360 - gap) <= KIT_BALANCE.sameToneHueDegrees;
}

/** KT5 + KT5b: can two colours be told apart on the pitch? */
export function coloursClash(first: string, second: string): boolean {
  const distance = colourDistance(first, second);
  return (
    distance < KIT_BALANCE.clashDistance ||
    (distance < KIT_BALANCE.sameToneDistance && coloursShareTone(first, second))
  );
}

function luminance(colour: string): number {
  const [r, g, b] = toLinearRgb(colour);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, 1 (same) to 21 (black on white). */
export function colourContrast(first: string, second: string): number {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** White or ink, whichever reads better on the colour. */
export function pickNumberColour(primary: string): string {
  return colourContrast(primary, WHITE) >= colourContrast(primary, INK) ? WHITE : INK;
}

/** KT4: can a number of this colour be read on a shirt of that colour? */
export function numberReadsOn(number: string, primary: string): boolean {
  return colourContrast(number, primary) >= KIT_BALANCE.numberContrast;
}

/** The colours a kit is recognised by: both colours when the pattern shares the shirt. */
export function getKitMainColours(kit: KitDesign): string[] {
  return kit.pattern === 'solid' || kit.pattern === 'sash' ? [kit.primary] : [kit.primary, kit.secondary];
}

function distanceToColours(colours: readonly string[], others: readonly string[]): number {
  let nearest = Infinity;
  for (const colour of colours) {
    for (const other of others) nearest = Math.min(nearest, colourDistance(colour, other));
  }
  return nearest;
}

function anyColoursClash(colours: readonly string[], others: readonly string[]): boolean {
  return colours.some((colour) => others.some((other) => coloursClash(colour, other)));
}

/** KT5 + KT5b: two kits clash when any main colour of one clashes with a main colour of the other. */
export function kitsClash(first: KitDesign, second: KitDesign): boolean {
  return anyColoursClash(getKitMainColours(first), getKitMainColours(second));
}

/** KT4: what is wrong with one shirt, in the server's words; null when it is fine. */
export function checkKitDesign(kit: KitDesign, label: string): string | null {
  if (!numberReadsOn(kit.number, kit.primary)) {
    return t('kit.errorNumberUnreadable', { label });
  }
  if (kit.pattern !== 'solid' && colourDistance(kit.primary, kit.secondary) < KIT_BALANCE.patternDistance) {
    return t('kit.errorPatternHidden', { label });
  }
  return null;
}

/** KT4: the first thing that stops these kits from being saved; null when they can be. */
export function checkTeamKits(kits: TeamKits): string | null {
  return (
    checkKitDesign(kits.home, KIT_LABELS.home) ??
    checkKitDesign(kits.away, KIT_LABELS.away) ??
    (kitsClash(kits.home, kits.away) ? kitClashMessage() : null)
  );
}

/** KT7: a plain goalkeeper shirt that stands apart from the given kits. */
export function getGoalkeeperKit(avoid: readonly KitDesign[], otherColours: readonly string[] = []): KitDesign {
  const colours = [...avoid.flatMap((kit) => getKitMainColours(kit)), ...otherColours];
  const gap = (candidate: string) => distanceToColours([candidate], colours);
  const primary =
    GOALKEEPER_COLOURS.find((candidate) => !anyColoursClash([candidate], colours)) ??
    GOALKEEPER_COLOURS.reduce((best, candidate) => (gap(candidate) > gap(best) ? candidate : best));
  const number = pickNumberColour(primary);
  return { pattern: 'solid', primary, secondary: number, number };
}

export function sameKit(first: KitDesign, second: KitDesign): boolean {
  return (
    first.pattern === second.pattern &&
    first.primary === second.primary &&
    first.secondary === second.secondary &&
    first.number === second.number
  );
}

/** A shirt number as it is shown: "7", or a dash while the player has none. */
export function shirtNumberLabel(number: number | null | undefined): string {
  return typeof number === 'number' && number >= 1 && number <= 99 ? String(number) : '–';
}
