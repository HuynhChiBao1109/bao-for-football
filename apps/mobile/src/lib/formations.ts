/**
 * The lineup board: formation tables and the zone rules that decide which
 * role a slot can have where it stands. Extracted from the web's
 * pages/ClubPage.tsx (LineupPopup); keep the values identical.
 *
 * Coordinates: x 0-100 across the pitch, y 0-100 goal to goal with the home
 * goalkeeper near y = 92 (left = x%, top = y%).
 */

export type LineupSlot = {
  slotId: string;
  role: string;
  label: string;
  x: number;
  y: number;
};

export type LineupSlotOverride = Pick<LineupSlot, 'role' | 'x' | 'y'>;

export const DEFAULT_FORMATION = '4-3-3';

export const FORMATION_SLOTS: Record<string, LineupSlot[]> = {
  '4-3-3': [
    { slotId: 'gk', role: 'GK', label: 'GK', x: 50, y: 92 },
    { slotId: 'lb', role: 'LB', label: 'LB', x: 17, y: 76 },
    { slotId: 'lcb', role: 'CB', label: 'CB', x: 38, y: 78 },
    { slotId: 'rcb', role: 'CB', label: 'CB', x: 62, y: 78 },
    { slotId: 'rb', role: 'RB', label: 'RB', x: 83, y: 76 },
    { slotId: 'lcm', role: 'CM', label: 'CM', x: 30, y: 57 },
    { slotId: 'cm', role: 'CM', label: 'CM', x: 50, y: 55 },
    { slotId: 'rcm', role: 'CM', label: 'CM', x: 70, y: 57 },
    { slotId: 'lw', role: 'LW', label: 'LW', x: 20, y: 30 },
    { slotId: 'st', role: 'ST', label: 'ST', x: 50, y: 24 },
    { slotId: 'rw', role: 'RW', label: 'RW', x: 80, y: 30 },
  ],
  '4-4-2': [
    { slotId: 'gk', role: 'GK', label: 'GK', x: 50, y: 92 },
    { slotId: 'lb', role: 'LB', label: 'LB', x: 17, y: 76 },
    { slotId: 'lcb', role: 'CB', label: 'CB', x: 38, y: 78 },
    { slotId: 'rcb', role: 'CB', label: 'CB', x: 62, y: 78 },
    { slotId: 'rb', role: 'RB', label: 'RB', x: 83, y: 76 },
    { slotId: 'lm', role: 'LM', label: 'LM', x: 18, y: 55 },
    { slotId: 'lcm', role: 'CM', label: 'CM', x: 40, y: 56 },
    { slotId: 'rcm', role: 'CM', label: 'CM', x: 60, y: 56 },
    { slotId: 'rm', role: 'RM', label: 'RM', x: 82, y: 55 },
    { slotId: 'st', role: 'ST', label: 'ST', x: 42, y: 26 },
    { slotId: 'st2', role: 'ST', label: 'ST', x: 58, y: 26 },
  ],
  '3-5-2': [
    { slotId: 'gk', role: 'GK', label: 'GK', x: 50, y: 92 },
    { slotId: 'lcb', role: 'CB', label: 'CB', x: 28, y: 78 },
    { slotId: 'cb', role: 'CB', label: 'CB', x: 50, y: 80 },
    { slotId: 'rcb', role: 'CB', label: 'CB', x: 72, y: 78 },
    { slotId: 'lm', role: 'LM', label: 'LM', x: 14, y: 56 },
    { slotId: 'lcm', role: 'CM', label: 'CM', x: 34, y: 58 },
    { slotId: 'cm', role: 'CM', label: 'CM', x: 50, y: 53 },
    { slotId: 'rcm', role: 'CM', label: 'CM', x: 66, y: 58 },
    { slotId: 'rm', role: 'RM', label: 'RM', x: 86, y: 56 },
    { slotId: 'st', role: 'ST', label: 'ST', x: 42, y: 24 },
    { slotId: 'st2', role: 'ST', label: 'ST', x: 58, y: 24 },
  ],
  '3-4-3': [
    { slotId: 'gk', role: 'GK', label: 'GK', x: 50, y: 92 },
    { slotId: 'lcb', role: 'CB', label: 'CB', x: 28, y: 78 },
    { slotId: 'cb', role: 'CB', label: 'CB', x: 50, y: 80 },
    { slotId: 'rcb', role: 'CB', label: 'CB', x: 72, y: 78 },
    { slotId: 'lm', role: 'LM', label: 'LM', x: 17, y: 56 },
    { slotId: 'lcm', role: 'CM', label: 'CM', x: 40, y: 58 },
    { slotId: 'rcm', role: 'CM', label: 'CM', x: 60, y: 58 },
    { slotId: 'rm', role: 'RM', label: 'RM', x: 83, y: 56 },
    { slotId: 'lw', role: 'LW', label: 'LW', x: 20, y: 28 },
    { slotId: 'st', role: 'ST', label: 'ST', x: 50, y: 22 },
    { slotId: 'rw', role: 'RW', label: 'RW', x: 80, y: 28 },
  ],
  '4-5-1': [
    { slotId: 'gk', role: 'GK', label: 'GK', x: 50, y: 92 },
    { slotId: 'lb', role: 'LB', label: 'LB', x: 17, y: 76 },
    { slotId: 'lcb', role: 'CB', label: 'CB', x: 38, y: 78 },
    { slotId: 'rcb', role: 'CB', label: 'CB', x: 62, y: 78 },
    { slotId: 'rb', role: 'RB', label: 'RB', x: 83, y: 76 },
    { slotId: 'lm', role: 'LM', label: 'LM', x: 15, y: 48 },
    { slotId: 'lcm', role: 'CM', label: 'CM', x: 33, y: 57 },
    { slotId: 'cm', role: 'CM', label: 'CM', x: 50, y: 53 },
    { slotId: 'rcm', role: 'CM', label: 'CM', x: 67, y: 57 },
    { slotId: 'rm', role: 'RM', label: 'RM', x: 85, y: 48 },
    { slotId: 'st', role: 'ST', label: 'ST', x: 50, y: 23 },
  ],
  '5-4-1': [
    { slotId: 'gk', role: 'GK', label: 'GK', x: 50, y: 92 },
    { slotId: 'lb', role: 'LB', label: 'LB', x: 10, y: 69 },
    { slotId: 'lcb', role: 'CB', label: 'CB', x: 30, y: 79 },
    { slotId: 'cb', role: 'CB', label: 'CB', x: 50, y: 81 },
    { slotId: 'rcb', role: 'CB', label: 'CB', x: 70, y: 79 },
    { slotId: 'rb', role: 'RB', label: 'RB', x: 90, y: 69 },
    { slotId: 'lm', role: 'LM', label: 'LM', x: 17, y: 50 },
    { slotId: 'lcm', role: 'CM', label: 'CM', x: 40, y: 57 },
    { slotId: 'rcm', role: 'CM', label: 'CM', x: 60, y: 57 },
    { slotId: 'rm', role: 'RM', label: 'RM', x: 83, y: 50 },
    { slotId: 'st', role: 'ST', label: 'ST', x: 50, y: 22 },
  ],
};

export const FORMATION_NAMES = Object.keys(FORMATION_SLOTS);

/** The slots of a formation; an unknown name falls back to 4-3-3. */
export function formationSlotsOf(formation: string | null | undefined): LineupSlot[] {
  return FORMATION_SLOTS[String(formation ?? '')] ?? FORMATION_SLOTS[DEFAULT_FORMATION];
}

export const LINEUP_POSITION_OPTIONS = [
  'LB',
  'CB',
  'RB',
  'CDM',
  'CM',
  'CAM',
  'LM',
  'RM',
  'LW',
  'RW',
  'SS',
  'ST',
] as const;

export type EditableLineupRole = (typeof LINEUP_POSITION_OPTIONS)[number];

/** A slot never leaves this band of the pitch, on either axis. */
export const LINEUP_COORDINATE_MIN = 5;
export const LINEUP_COORDINATE_MAX = 95;

export function clampNumber(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/** Clamped to 5-95 and rounded to one decimal, as the lineup editor stores it. */
export function normalizeLineupCoordinate(value: unknown, fallback: number) {
  const coordinate = Number(value);
  if (!Number.isFinite(coordinate)) return fallback;
  return Math.round(clampNumber(coordinate, LINEUP_COORDINATE_MIN, LINEUP_COORDINATE_MAX) * 10) / 10;
}

/** Clamped to 5-95 without rounding, as the pre-match view reads a saved lineup. */
export function normalizeFieldCoordinate(value: unknown, fallback: number): number {
  const coordinate = Number(value);
  if (!Number.isFinite(coordinate)) return fallback;
  return Math.max(LINEUP_COORDINATE_MIN, Math.min(LINEUP_COORDINATE_MAX, coordinate));
}

/** The roles a slot may take at a point of the pitch. The goalkeeper slot is always GK. */
export function allowedRolesAtCoordinates(
  slotId: string,
  xValue: number,
  yValue: number,
): readonly (EditableLineupRole | 'GK')[] {
  if (slotId === 'gk') return ['GK'];

  const x = normalizeLineupCoordinate(xValue, 50);
  const y = normalizeLineupCoordinate(yValue, 50);

  if (y >= 67) {
    if (x < 30) return ['LB'];
    if (x > 70) return ['RB'];
    return ['CB'];
  }

  if (y >= 43) {
    if (x < 28) return ['LM'];
    if (x > 72) return ['RM'];
    if (y >= 58) return ['CDM', 'CM'];
    if (y <= 48) return ['CAM', 'CM'];
    return ['CM', 'CDM', 'CAM'];
  }

  if (x < 32) return ['LW'];
  if (x > 68) return ['RW'];
  if (y >= 34) return ['CAM', 'SS'];
  return ['ST', 'SS'];
}

/** Keeps the preferred role when the zone allows it, otherwise the zone's first role. */
export function roleAtCoordinates(slotId: string, x: number, y: number, preferredRole: string): string {
  const allowedRoles = allowedRolesAtCoordinates(slotId, x, y);
  const normalizedRole = String(preferredRole || '').toUpperCase();
  return allowedRoles.includes(normalizedRole as EditableLineupRole | 'GK')
    ? normalizedRole
    : allowedRoles[0];
}

/** The position code sent to the server for a slot role. */
export function roleToPosition(role: string) {
  if (role === 'CB') return 'CB';
  if (role === 'CM') return 'CM';
  if (role === 'ST') return 'ST';
  return role;
}

/** AM is the same position as CAM; older data still says AM. */
export function normalizePositionCode(position: string) {
  return position === 'AM' ? 'CAM' : position;
}

/** Stored codes that are written another way (i18n/GLOSSARY.md): the attacking midfielder is CAM, the defensive one CDM. */
const DISPLAY_POSITION_CODES: Record<string, string> = { AM: 'CAM', DM: 'CDM' };

/**
 * A position code as shown on screen, the one way for every screen: upper
 * case, a stored AM written CAM and a stored DM written CDM. For display
 * only: what is stored, what is sent to the server and the role groups of the
 * fit rules keep their own codes.
 */
export function displayPosition(position: string | null | undefined) {
  const code = String(position ?? '').trim().toUpperCase();
  return DISPLAY_POSITION_CODES[code] ?? code;
}

/**
 * The zone map behind allowedRolesAtCoordinates, for drawing: the lines
 * between zones and one label per zone (x, y = where the label sits).
 */
export const LINEUP_ZONE_LINES: readonly { x1: number; y1: number; x2: number; y2: number }[] = [
  { x1: 0, y1: 67, x2: 100, y2: 67 },
  { x1: 0, y1: 43, x2: 100, y2: 43 },
  { x1: 30, y1: 67, x2: 30, y2: 100 },
  { x1: 70, y1: 67, x2: 70, y2: 100 },
  { x1: 28, y1: 43, x2: 28, y2: 67 },
  { x1: 72, y1: 43, x2: 72, y2: 67 },
  { x1: 28, y1: 58, x2: 72, y2: 58 },
  { x1: 28, y1: 48, x2: 72, y2: 48 },
  { x1: 32, y1: 0, x2: 32, y2: 43 },
  { x1: 68, y1: 0, x2: 68, y2: 43 },
  { x1: 32, y1: 34, x2: 68, y2: 34 },
];

export const LINEUP_ZONE_LABELS: readonly { x: number; y: number; label: string }[] = [
  { x: 15, y: 83.5, label: 'LB' },
  { x: 50, y: 83.5, label: 'CB' },
  { x: 85, y: 83.5, label: 'RB' },
  { x: 14, y: 55, label: 'LM' },
  { x: 86, y: 55, label: 'RM' },
  { x: 50, y: 62.5, label: 'CDM, CM' },
  { x: 50, y: 53, label: 'CM, CDM, CAM' },
  { x: 50, y: 45.5, label: 'CAM, CM' },
  { x: 16, y: 21.5, label: 'LW' },
  { x: 84, y: 21.5, label: 'RW' },
  { x: 50, y: 38.5, label: 'CAM, SS' },
  { x: 50, y: 17, label: 'ST, SS' },
];
