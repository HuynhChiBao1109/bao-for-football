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
 */
import type { KitDesign, KitPattern, TeamKits } from '../types';

export const KIT_PATTERNS: ReadonlyArray<{ value: KitPattern; label: string }> = [
  { value: 'solid', label: 'Trơn' },
  { value: 'stripes', label: 'Sọc dọc' },
  { value: 'hoops', label: 'Sọc ngang' },
  { value: 'halves', label: 'Hai nửa' },
  { value: 'sash', label: 'Dải chéo' },
];

/** KT1: the 16 colours the editor offers. */
export const KIT_PALETTE: ReadonlyArray<{ hex: string; name: string }> = [
  { hex: '#FFFFFF', name: 'Trắng' },
  { hex: '#8FA5B0', name: 'Xám' },
  { hex: '#0A2533', name: 'Xanh đen' },
  { hex: '#D92D3A', name: 'Đỏ' },
  { hex: '#6E1423', name: 'Đỏ đô' },
  { hex: '#F2711C', name: 'Cam' },
  { hex: '#FFC83D', name: 'Vàng' },
  { hex: '#9BD636', name: 'Xanh chanh' },
  { hex: '#1E9E57', name: 'Xanh lá' },
  { hex: '#0B8FB0', name: 'Xanh cổ vịt' },
  { hex: '#10C4EE', name: 'Xanh ngọc' },
  { hex: '#7CC6F2', name: 'Xanh da trời' },
  { hex: '#1F5FD0', name: 'Xanh dương' },
  { hex: '#14285A', name: 'Xanh than' },
  { hex: '#6B3FA0', name: 'Tím' },
  { hex: '#E85D9A', name: 'Hồng' },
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
  /** KT4: a pattern needs its two colours at least this far apart to be seen. */
  patternDistance: 15,
  /** KT4: contrast ratio the number needs against the primary colour. */
  numberContrast: 3,
} as const;

export const KIT_LABELS = { home: 'Áo sân nhà', away: 'Áo sân khách' } as const;

export const KIT_CLASH_MESSAGE =
  'Áo sân khách quá giống áo sân nhà. Hãy chọn màu khác để đổi áo được khi trùng màu với đối thủ.';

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

/** KT5. */
export function kitsClash(first: KitDesign, second: KitDesign): boolean {
  return (
    distanceToColours(getKitMainColours(first), getKitMainColours(second)) < KIT_BALANCE.clashDistance
  );
}

/** KT4: what is wrong with one shirt, in the server's words; null when it is fine. */
export function checkKitDesign(kit: KitDesign, label: string): string | null {
  if (!numberReadsOn(kit.number, kit.primary)) {
    return `${label}: màu số quá gần màu chính nên khó đọc. Hãy chọn màu số khác.`;
  }
  if (kit.pattern !== 'solid' && colourDistance(kit.primary, kit.secondary) < KIT_BALANCE.patternDistance) {
    return `${label}: màu phụ quá gần màu chính nên không thấy hoa văn. Hãy chọn màu phụ khác hoặc kiểu trơn.`;
  }
  return null;
}

/** KT4: the first thing that stops these kits from being saved; null when they can be. */
export function checkTeamKits(kits: TeamKits): string | null {
  return (
    checkKitDesign(kits.home, KIT_LABELS.home) ??
    checkKitDesign(kits.away, KIT_LABELS.away) ??
    (kitsClash(kits.home, kits.away) ? KIT_CLASH_MESSAGE : null)
  );
}

/** KT7: a plain goalkeeper shirt that stands apart from the given kits. */
export function getGoalkeeperKit(avoid: readonly KitDesign[], otherColours: readonly string[] = []): KitDesign {
  const colours = [...avoid.flatMap((kit) => getKitMainColours(kit)), ...otherColours];
  const gap = (candidate: string) => distanceToColours([candidate], colours);
  const primary =
    GOALKEEPER_COLOURS.find((candidate) => gap(candidate) >= KIT_BALANCE.clashDistance) ??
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
