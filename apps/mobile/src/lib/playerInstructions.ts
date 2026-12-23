/**
 * logic.md 7.8: individual player instructions ("chỉ đạo cá nhân"), the coach's
 * orders for each player of the starting XI.
 *
 * The client's copy of the catalogue in
 * apps/server/src/modules/team/player-instructions.ts: the groups and their two
 * choices, the positions that have each group (IG), the limits checked on save
 * (PI10) and the filter by lineup slot (PI7). The server test
 * test/player-instructions-mobile.test.js compares the two files: change them
 * together.
 *
 * The names and the effect / cost lines are in `i18n/locales/instructions.ts`
 * (logic.md 29.2) and are read from the dictionary each time they are read.
 * The server's refusal reasons are not copied: the app shows them as they come.
 */
import { t, withTexts, type TKey } from '@/i18n';

// ─── Types (IA) ──────────────────────────────────────────────────────────────

export type DefensiveSupportInstruction = 'stay_forward' | 'come_back';
export type MarkingInstruction = 'tight' | 'man';
export type PressingInstruction = 'press_more' | 'hold_shape';
export type TacklingInstruction = 'hard' | 'careful';
export type ForwardRunsInstruction = 'stay_back' | 'get_forward';
export type BoxRunsInstruction = 'into_box' | 'edge';
export type RunTypeInstruction = 'in_behind' | 'come_short';
export type WidthInstruction = 'stay_wide' | 'cut_inside';
export type MoreLessInstruction = 'more' | 'less';
export type PassingInstruction = 'safe' | 'risky';

/**
 * MM: who a man-marking order points at. By player: `playerId` is the
 * opponent's card id; in a match the server also takes the id the match knows
 * him by.
 */
export type MarkTarget =
  | { by: 'position'; position: string }
  | { by: 'star' }
  | { by: 'player'; playerId: number; position?: string };

/** One player's instructions. A missing group is the default (he plays as before, PI1). */
export type PlayerInstructions = {
  defensiveSupport?: DefensiveSupportInstruction;
  marking?: MarkingInstruction;
  /** Only together with `marking: 'man'`. */
  markTarget?: MarkTarget;
  pressing?: PressingInstruction;
  tackling?: TacklingInstruction;
  forwardRuns?: ForwardRunsInstruction;
  boxRuns?: BoxRunsInstruction;
  runType?: RunTypeInstruction;
  width?: WidthInstruction;
  shooting?: MoreLessInstruction;
  dribbling?: MoreLessInstruction;
  passing?: PassingInstruction;
  crossing?: MoreLessInstruction;
};

/** PI8: the team's stored set, keyed by userPlayerId (not by lineup slot). */
export type TeamPlayerInstructions = { [userPlayerId: string]: PlayerInstructions };

/** IA `POST /api/v1/tactics`: each player sent is replaced as a whole; null removes his instructions. */
export type TeamInstructionsPatch = { [userPlayerId: string]: PlayerInstructions | null };

/**
 * IA `GET /api/v1/matches/:id`: what a player carries in a match. A man order
 * has `markTargetId`, the opponent it was turned into (MM1); null = no target.
 */
export type ResolvedPlayerInstructions = PlayerInstructions & { markTargetId?: number | null };

export const PLAYER_INSTRUCTION_GROUP_KEYS = [
  'defensiveSupport',
  'marking',
  'pressing',
  'tackling',
  'forwardRuns',
  'boxRuns',
  'runType',
  'width',
  'shooting',
  'dribbling',
  'passing',
  'crossing',
] as const;

export type PlayerInstructionGroupKey = (typeof PLAYER_INSTRUCTION_GROUP_KEYS)[number];

/** IG: the position groups of the table. */
export type InstructionPositionGroup = 'GK' | 'CB' | 'FB' | 'CDM' | 'CM' | 'CAM' | 'W' | 'ST';

/** MM1: the groups a "by position" order falls back to. Unlike the instruction groups they keep the side. */
export type MarkTargetGroup =
  | 'GK'
  | 'CB'
  | 'LB'
  | 'RB'
  | 'FB'
  | 'CDM'
  | 'CM'
  | 'CAM'
  | 'LW'
  | 'RW'
  | 'W'
  | 'ST';

export type PlayerInstructionOptionInfo = {
  value: string;
  /** The three texts are in the language of the moment they are read. */
  label: string;
  /** IT: what it does, one line. */
  effect: string;
  /** IT: what it costs, one line (PI4). */
  cost: string;
};

export type PlayerInstructionGroupInfo = {
  key: PlayerInstructionGroupKey;
  label: string;
  /** The left and the right choice; the middle one is the default (no key is stored). */
  options: readonly [PlayerInstructionOptionInfo, PlayerInstructionOptionInfo];
  /** PI7: the position groups that have this group. */
  positions: readonly InstructionPositionGroup[];
};

// ─── Positions (IG header, 5.7, MM1) ─────────────────────────────────────────

/** Position code → [instruction group, mark-target group]. */
const POSITION_CODES: Readonly<Record<string, readonly [InstructionPositionGroup, MarkTargetGroup]>> = {
  GK: ['GK', 'GK'],
  CB: ['CB', 'CB'],
  LCB: ['CB', 'CB'],
  RCB: ['CB', 'CB'],
  SW: ['CB', 'CB'],
  LB: ['FB', 'LB'],
  LWB: ['FB', 'LB'],
  RB: ['FB', 'RB'],
  RWB: ['FB', 'RB'],
  WB: ['FB', 'FB'],
  FB: ['FB', 'FB'],
  CDM: ['CDM', 'CDM'],
  LDM: ['CDM', 'CDM'],
  RDM: ['CDM', 'CDM'],
  CM: ['CM', 'CM'],
  LCM: ['CM', 'CM'],
  RCM: ['CM', 'CM'],
  CAM: ['CAM', 'CAM'],
  LAM: ['CAM', 'CAM'],
  RAM: ['CAM', 'CAM'],
  LW: ['W', 'LW'],
  LM: ['W', 'LW'],
  RW: ['W', 'RW'],
  RM: ['W', 'RW'],
  W: ['W', 'W'],
  ST: ['ST', 'ST'],
  LST: ['ST', 'ST'],
  RST: ['ST', 'ST'],
  CF: ['ST', 'ST'],
  SS: ['ST', 'ST'],
  FW: ['ST', 'ST'],
  LF: ['ST', 'ST'],
  RF: ['ST', 'ST'],
};

/** Legacy codes still stored: the attacking midfielder is always written CAM, the holder CDM. */
const LEGACY_POSITION_CODES: Readonly<Record<string, string>> = { AM: 'CAM', DM: 'CDM' };

function hasOwn(table: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(table, key);
}

function cleanPositionCode(position: unknown): string {
  const code = String(position ?? '')
    .trim()
    .toUpperCase();
  return hasOwn(LEGACY_POSITION_CODES, code) ? LEGACY_POSITION_CODES[code] : code;
}

/** The code as it is written here (upper case, AM → CAM, DM → CDM), or null for an unknown code. */
export function normalizeInstructionPosition(position: unknown): string | null {
  const code = cleanPositionCode(position);
  return hasOwn(POSITION_CODES, code) ? code : null;
}

/** PI7: the position group of a lineup slot. Unknown codes count as CM, as in the engine (5.7). */
export function toInstructionPositionGroup(position: unknown): InstructionPositionGroup {
  const code = cleanPositionCode(position);
  return hasOwn(POSITION_CODES, code) ? POSITION_CODES[code][0] : 'CM';
}

/** MM1: the mark-target group of an opponent's slot. Unknown codes count as CM (5.7). */
export function toMarkTargetGroup(position: unknown): MarkTargetGroup {
  const code = cleanPositionCode(position);
  return hasOwn(POSITION_CODES, code) ? POSITION_CODES[code][1] : 'CM';
}

// ─── Catalogue (IG / IT) ─────────────────────────────────────────────────────

const OUTFIELD: readonly InstructionPositionGroup[] = ['CB', 'FB', 'CDM', 'CM', 'CAM', 'W', 'ST'];

/** PI10 / MM2. */
export const PLAYER_INSTRUCTION_LIMITS = Object.freeze({
  /** Man-marking orders in one starting XI. */
  maxManOrders: 4,
  /** Markers on one opponent (double marking, MM12). */
  maxMarkersPerTarget: 2,
});

/** IU2: the opposing positions offered as a target on the lineup screen, next to "their star". */
export const MARK_TARGET_POSITIONS = [
  'ST',
  'SS',
  'CAM',
  'LW',
  'RW',
  'LM',
  'RM',
  'CM',
  'CDM',
  'LB',
  'RB',
  'CB',
] as const;

/** PI9: the server takes one in-match instructions order per side every this many simulation ticks. */
export const MATCH_INSTRUCTION_COOLDOWN_TICKS = 5;

type GroupShape = {
  key: PlayerInstructionGroupKey;
  options: readonly [string, string];
  positions: readonly InstructionPositionGroup[];
};

/** IG in the order of the table. */
const GROUPS: readonly GroupShape[] = [
  { key: 'defensiveSupport', options: ['stay_forward', 'come_back'], positions: ['CAM', 'W', 'ST'] },
  { key: 'marking', options: ['tight', 'man'], positions: OUTFIELD },
  { key: 'pressing', options: ['press_more', 'hold_shape'], positions: OUTFIELD },
  { key: 'tackling', options: ['hard', 'careful'], positions: OUTFIELD },
  { key: 'forwardRuns', options: ['stay_back', 'get_forward'], positions: ['FB', 'CDM', 'CM', 'CAM'] },
  { key: 'boxRuns', options: ['into_box', 'edge'], positions: ['FB', 'CDM', 'CM', 'CAM', 'W'] },
  { key: 'runType', options: ['in_behind', 'come_short'], positions: ['W', 'ST'] },
  { key: 'width', options: ['stay_wide', 'cut_inside'], positions: ['FB', 'W'] },
  { key: 'shooting', options: ['more', 'less'], positions: OUTFIELD },
  { key: 'dribbling', options: ['more', 'less'], positions: OUTFIELD },
  { key: 'passing', options: ['safe', 'risky'], positions: ['GK', ...OUTFIELD] },
  { key: 'crossing', options: ['more', 'less'], positions: ['FB', 'W'] },
];

/**
 * The keys are built from the codes above; the parity test reads every text
 * in both languages, so a code without its entry fails there.
 */
function optionInfo(group: PlayerInstructionGroupKey, value: string): PlayerInstructionOptionInfo {
  return withTexts(
    { value },
    {
      label: `instructions.option.${group}.${value}` as TKey,
      effect: `instructions.effect.${group}.${value}` as TKey,
      cost: `instructions.cost.${group}.${value}` as TKey,
    },
  );
}

/**
 * IG and IT. The texts follow the language: read them when they are shown and
 * pass the entry itself around, a copy keeps the texts of the moment it was made.
 */
export const PLAYER_INSTRUCTION_CATALOG: readonly PlayerInstructionGroupInfo[] = GROUPS.map((group) =>
  withTexts(
    {
      key: group.key,
      options: [optionInfo(group.key, group.options[0]), optionInfo(group.key, group.options[1])] as const,
      positions: group.positions,
    },
    { label: `instructions.group.${group.key}` },
  ),
);

/** The catalogue entry of a group, or null for an unknown key. */
export function getInstructionGroup(key: unknown): PlayerInstructionGroupInfo | null {
  return typeof key === 'string' ? (PLAYER_INSTRUCTION_CATALOG.find((group) => group.key === key) ?? null) : null;
}

/** The entry of one choice of a group, or null when the group has no such choice. */
export function getInstructionOption(
  group: PlayerInstructionGroupInfo,
  value: unknown,
): PlayerInstructionOptionInfo | null {
  return typeof value === 'string' ? (group.options.find((option) => option.value === value) ?? null) : null;
}

/** PI7: whether a group exists at a lineup slot position. */
export function isInstructionAvailable(group: unknown, position: unknown): boolean {
  const info = getInstructionGroup(group);
  return info !== null && info.positions.includes(toInstructionPositionGroup(position));
}

/** PI7 / IU1: the groups a lineup slot position offers, in catalogue order. */
export function getInstructionGroupsForPosition(position: unknown): PlayerInstructionGroupInfo[] {
  const group = toInstructionPositionGroup(position);
  return PLAYER_INSTRUCTION_CATALOG.filter((info) => info.positions.includes(group));
}

// ─── One player's instructions ───────────────────────────────────────────────

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toPositiveInteger(value: unknown): number | null {
  if (typeof value === 'string') {
    if (!/^\d{1,15}$/.test(value.trim())) return null;
  } else if (typeof value !== 'number') {
    return null;
  }
  const numeric = Number(value);
  return Number.isSafeInteger(numeric) && numeric > 0 ? numeric : null;
}

/** A target position as it is stored, or null: unknown codes and the goalkeeper are no target. */
function cleanTargetPosition(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const position = normalizeInstructionPosition(value);
  return position && toMarkTargetGroup(position) !== 'GK' ? position : null;
}

/** MM: a target as it is stored, or null when the server would refuse it. */
export function cleanMarkTarget(value: unknown): MarkTarget | null {
  if (!isRecord(value)) return null;
  if (value.by === 'star') return { by: 'star' };
  if (value.by === 'position') {
    const position = cleanTargetPosition(value.position);
    return position ? { by: 'position', position } : null;
  }
  if (value.by === 'player') {
    const playerId = toPositiveInteger(value.playerId);
    if (playerId === null) return null;
    if (value.position === undefined || value.position === null) return { by: 'player', playerId };
    const position = cleanTargetPosition(value.position);
    return position ? { by: 'player', playerId, position } : null;
  }
  return null;
}

/**
 * One player's instructions as the app keeps them: the groups in catalogue
 * order with their known choices, and the target only next to a man order.
 * A man order without a usable target is left out. null = no instructions.
 */
export function cleanPlayerInstructions(input: unknown): PlayerInstructions | null {
  if (!isRecord(input)) return null;
  const cleaned: Record<string, unknown> = {};
  for (const group of PLAYER_INSTRUCTION_CATALOG) {
    const value = input[group.key];
    if (!getInstructionOption(group, value)) continue;
    if (group.key === 'marking' && value === 'man') {
      const target = cleanMarkTarget(input.markTarget);
      if (!target) continue;
      cleaned.marking = 'man';
      cleaned.markTarget = target;
      continue;
    }
    cleaned[group.key] = value;
  }
  return Object.keys(cleaned).length ? (cleaned as PlayerInstructions) : null;
}

/** The stored set as the server sends it, cleaned: an entry the app cannot read is left out. */
export function normalizeTeamInstructions(value: unknown): TeamPlayerInstructions {
  const result: TeamPlayerInstructions = {};
  if (!isRecord(value)) return result;
  for (const key of Object.keys(value)) {
    const id = toPositiveInteger(key);
    const instructions = cleanPlayerInstructions(value[key]);
    if (id !== null && instructions) result[String(id)] = instructions;
  }
  return result;
}

/** How many groups are set. The target of a man order is part of that order. */
export function countInstructions(instructions: PlayerInstructions | null | undefined): number {
  if (!instructions) return 0;
  return PLAYER_INSTRUCTION_GROUP_KEYS.filter((key) => instructions[key] !== undefined).length;
}

/** Two sets are the same when they store the same thing, whatever the order of their keys. */
export function sameInstructions(
  left: PlayerInstructions | null | undefined,
  right: PlayerInstructions | null | undefined,
): boolean {
  return JSON.stringify(cleanPlayerInstructions(left)) === JSON.stringify(cleanPlayerInstructions(right));
}

/**
 * The instructions with one group changed (null = back to the default). A man
 * order takes its target with it: `markTarget` is kept only next to
 * `marking: 'man'`. null when nothing is left.
 */
export function withInstruction(
  current: PlayerInstructions | null | undefined,
  group: PlayerInstructionGroupKey,
  value: string | null,
  markTarget?: MarkTarget | null,
): PlayerInstructions | null {
  const next: Record<string, unknown> = { ...(current ?? {}) };
  if (value === null) delete next[group];
  else next[group] = value;
  if (group === 'marking') {
    if (value === 'man' && markTarget) next.markTarget = markTarget;
    else delete next.markTarget;
  }
  return cleanPlayerInstructions(next);
}

/**
 * PI7: the instructions that work at a lineup slot: only the groups table IG
 * has at that position, and the target only when the man order survives. null
 * when nothing is left. What does not apply stays in the stored object.
 */
export function getActiveInstructions(
  instructions: PlayerInstructions | null | undefined,
  slotPosition: unknown,
): PlayerInstructions | null {
  if (!isRecord(instructions)) return null;
  const position = toInstructionPositionGroup(slotPosition);
  const active: Record<string, unknown> = {};
  for (const group of PLAYER_INSTRUCTION_CATALOG) {
    const value = instructions[group.key];
    if (!group.positions.includes(position) || !getInstructionOption(group, value)) continue;
    if (group.key === 'marking' && value === 'man') {
      // A man order without a usable target does nothing.
      const target = cleanMarkTarget(instructions.markTarget);
      if (!target) continue;
      active.marking = 'man';
      active.markTarget = target;
      continue;
    }
    active[group.key] = value;
  }
  return Object.keys(active).length ? (active as PlayerInstructions) : null;
}

/** PI7 / IU1: the stored choices whose group his slot's position does not have (shown dimmed). */
export function getInactiveInstructions(
  instructions: PlayerInstructions | null | undefined,
  slotPosition: unknown,
): { group: PlayerInstructionGroupInfo; option: PlayerInstructionOptionInfo }[] {
  if (!instructions) return [];
  const position = toInstructionPositionGroup(slotPosition);
  const inactive: { group: PlayerInstructionGroupInfo; option: PlayerInstructionOptionInfo }[] = [];
  for (const group of PLAYER_INSTRUCTION_CATALOG) {
    const option = getInstructionOption(group, instructions[group.key]);
    if (option && !group.positions.includes(position)) inactive.push({ group, option });
  }
  return inactive;
}

/** IU3: what a token of the lineup pitch shows for a player's instructions. */
export type InstructionMarks = {
  /** He marks one opponent man to man. */
  man: boolean;
  /** He stays forward when the team defends. */
  forward: boolean;
  /** He has instructions, and neither of the two marks above says so. */
  other: boolean;
  /** How many instructions work at his slot. */
  count: number;
};

/**
 * IU3 / PI7: the marks of a player at a lineup slot, from the instructions
 * that work there (not from everything stored). null: nothing works there.
 */
export function instructionMarksOf(
  instructions: PlayerInstructions | null | undefined,
  slotPosition: unknown,
): InstructionMarks | null {
  const active = getActiveInstructions(instructions, slotPosition);
  if (!active) return null;
  const man = active.marking === 'man';
  const forward = active.defensiveSupport === 'stay_forward';
  return { man, forward, other: !man && !forward, count: countInstructions(active) };
}

// ─── Checks before the server's (PI10) ───────────────────────────────────────

/** The pair of PI10 that one player cannot hold together. */
export function hasContradictoryRuns(instructions: PlayerInstructions | null | undefined): boolean {
  return instructions?.forwardRuns === 'stay_back' && instructions?.boxRuns === 'into_box';
}

/** What the server would refuse in one player's instructions, or null. */
export function checkPlayerInstructions(
  instructions: PlayerInstructions | null | undefined,
): 'manNeedsTarget' | 'contradictoryRuns' | null {
  if (!instructions) return null;
  if (instructions.marking === 'man' && !cleanMarkTarget(instructions.markTarget)) return 'manNeedsTarget';
  return hasContradictoryRuns(instructions) ? 'contradictoryRuns' : null;
}

/** Two orders have the same target when they are written the same way. */
export function markTargetKey(target: MarkTarget): string {
  if (target.by === 'star') return 'star';
  if (target.by === 'position') return `position:${cleanPositionCode(target.position)}`;
  return `player:${target.playerId}`;
}

export type TeamInstructionIssue =
  | { code: 'contradictoryRuns'; userPlayerId: number }
  | { code: 'tooManyManOrders'; count: number }
  | { code: 'tooManyMarkers'; count: number; target: MarkTarget };

/**
 * PI10, the rules over the whole team, in the order the server checks them:
 * no player with both `stay_back` and `into_box`, at most 4 man-marking orders
 * in the starting XI and at most 2 of them with the same target. Returns the
 * first rule broken, or null. Without `startingUserPlayerIds` every order counts.
 */
export function checkTeamInstructions(
  instructions: TeamPlayerInstructions | null | undefined,
  startingUserPlayerIds?: Iterable<number | string> | null,
): TeamInstructionIssue | null {
  const map: TeamPlayerInstructions = isRecord(instructions) ? instructions : {};
  const entries = Object.keys(map)
    .map((key) => ({ id: Number(key), item: map[key] }))
    .filter((entry) => isRecord(entry.item))
    .sort((left, right) => left.id - right.id);
  for (const entry of entries) {
    if (hasContradictoryRuns(entry.item)) return { code: 'contradictoryRuns', userPlayerId: entry.id };
  }

  const starters = startingUserPlayerIds ? new Set(Array.from(startingUserPlayerIds, (id) => Number(id))) : null;
  const orders = entries.filter(
    (entry) => entry.item.marking === 'man' && (!starters || starters.has(entry.id)),
  );
  if (orders.length > PLAYER_INSTRUCTION_LIMITS.maxManOrders) {
    return { code: 'tooManyManOrders', count: orders.length };
  }
  const perTarget = new Map<string, { count: number; target: MarkTarget }>();
  for (const entry of orders) {
    const target = entry.item.markTarget;
    if (!target) continue;
    const key = markTargetKey(target);
    const seen = perTarget.get(key);
    if (seen) seen.count += 1;
    else perTarget.set(key, { count: 1, target });
  }
  for (const seen of perTarget.values()) {
    if (seen.count > PLAYER_INSTRUCTION_LIMITS.maxMarkersPerTarget) {
      return { code: 'tooManyMarkers', count: seen.count, target: seen.target };
    }
  }
  return null;
}

/** The team's set with one player's instructions replaced (null takes him out). */
export function withPlayerInstructions(
  instructions: TeamPlayerInstructions | null | undefined,
  userPlayerId: number | string,
  next: PlayerInstructions | null | undefined,
): TeamPlayerInstructions {
  const result: TeamPlayerInstructions = { ...(isRecord(instructions) ? instructions : {}) };
  const cleaned = cleanPlayerInstructions(next);
  if (cleaned) result[String(userPlayerId)] = cleaned;
  else delete result[String(userPlayerId)];
  return result;
}

/**
 * IU2: what a change to one player's instructions would break (PI10), or null.
 * Only a rule this change itself breaks is returned: a set that is already
 * over a limit (a marker brought into the XI) can still be put right, one
 * change at a time.
 */
export function checkInstructionChange(
  instructions: TeamPlayerInstructions | null | undefined,
  userPlayerId: number | string,
  next: PlayerInstructions | null | undefined,
  startingUserPlayerIds?: Iterable<number | string> | null,
): TeamInstructionIssue | null {
  const id = Number(userPlayerId);
  const before = isRecord(instructions) ? (instructions[String(userPlayerId)] ?? null) : null;
  const after = cleanPlayerInstructions(next);
  if (hasContradictoryRuns(after)) return { code: 'contradictoryRuns', userPlayerId: id };
  if (after?.marking !== 'man' || !after.markTarget) return null;

  const starters = startingUserPlayerIds ? Array.from(startingUserPlayerIds, (item) => Number(item)) : null;
  // The limits count the starting XI: an order of a player outside it adds to none of them.
  if (starters && !starters.includes(id)) return null;
  const issue = checkTeamInstructions(withPlayerInstructions(instructions, userPlayerId, after), starters);
  if (!issue || issue.code === 'contradictoryRuns') return null;
  const wasMan = before?.marking === 'man' && Boolean(before.markTarget);
  if (issue.code === 'tooManyManOrders') return wasMan ? null : issue;
  const sameTarget = markTargetKey(issue.target) === markTargetKey(after.markTarget);
  const hadTarget = wasMan && before?.markTarget && markTargetKey(before.markTarget) === markTargetKey(after.markTarget);
  return sameTarget && !hadTarget ? issue : null;
}

/** A refusal of `checkInstructionChange` in the app's own words, in the current language. */
export function describeInstructionIssue(issue: TeamInstructionIssue): string {
  if (issue.code === 'contradictoryRuns') {
    const stayBack = getInstructionGroup('forwardRuns')?.options[0].label ?? '';
    const intoBox = getInstructionGroup('boxRuns')?.options[0].label ?? '';
    return t('instructions.errorContradictory', { first: stayBack, second: intoBox });
  }
  if (issue.code === 'tooManyManOrders') {
    return t('instructions.errorTooManyManOrders', { max: PLAYER_INSTRUCTION_LIMITS.maxManOrders });
  }
  return t('instructions.errorTooManyMarkers', { max: PLAYER_INSTRUCTION_LIMITS.maxMarkersPerTarget });
}

// ─── Man-marking targets (MM1, IU2, IU4) ─────────────────────────────────────

/** A target in words, in the current language. */
export function describeMarkTarget(target: MarkTarget | null | undefined): string {
  if (!target) return t('instructions.target.none');
  if (target.by === 'star') return t('instructions.target.star');
  if (target.by === 'position') {
    return t('instructions.target.position', { position: cleanPositionCode(target.position) });
  }
  return t('instructions.target.player');
}

export type Flank = 'left' | 'right';

const FLANK_BY_TARGET_GROUP: Partial<Record<MarkTargetGroup, Flank>> = {
  LB: 'left',
  LW: 'left',
  RB: 'right',
  RW: 'right',
};

/**
 * IU2: the flank a position code stands on, or null for a central one. The
 * away side keeps the x axis of its formation (6.1), so codes of the same
 * flank face each other: our LB stands opposite their LW.
 */
export function flankOfPosition(position: unknown): Flank | null {
  return FLANK_BY_TARGET_GROUP[toMarkTargetGroup(position)] ?? null;
}

/** IU2: the target positions on a flank, in the order of MARK_TARGET_POSITIONS. */
export function markTargetPositionsOnFlank(flank: Flank): string[] {
  return MARK_TARGET_POSITIONS.filter((position) => flankOfPosition(position) === flank);
}

export type ManOrderState =
  /** It goes into the match. */
  | 'on'
  /** PI7: his slot's position has no marking group (the goalkeeper). */
  | 'notApplied'
  /** MM1: four orders before it in the lineup already take the places. */
  | 'overLimit'
  /** MM1: two markers before it already have this target. */
  | 'targetFull';

export type ManOrder = {
  userPlayerId: number;
  /** His lineup slot position. */
  position: string;
  target: MarkTarget;
  state: ManOrderState;
};

/**
 * IU4: the man-marking orders of a starting XI, in lineup order, with what is
 * known of each before the opponent's lineup is: the limits of PI10 are
 * applied again at kick-off in this order (MM1), so the fifth order and the
 * third marker of one target stay off. Which opponent each target becomes is
 * only settled at kick-off.
 */
export function listManOrders(
  starters: readonly { userPlayerId: number; position: string }[],
  instructions: TeamPlayerInstructions | null | undefined,
): ManOrder[] {
  const limits = PLAYER_INSTRUCTION_LIMITS;
  const markersOn = new Map<string, number>();
  let orders = 0;
  const list: ManOrder[] = [];
  for (const starter of starters) {
    const stored = instructions?.[String(starter.userPlayerId)];
    const target = stored?.marking === 'man' ? cleanMarkTarget(stored.markTarget) : null;
    if (!target) continue;
    const order: ManOrder = { userPlayerId: starter.userPlayerId, position: starter.position, target, state: 'on' };
    list.push(order);
    if (getActiveInstructions(stored, starter.position)?.marking !== 'man') {
      order.state = 'notApplied';
      continue;
    }
    if (orders >= limits.maxManOrders) {
      order.state = 'overLimit';
      continue;
    }
    const key = markTargetKey(target);
    const already = markersOn.get(key) ?? 0;
    if (already >= limits.maxMarkersPerTarget) {
      order.state = 'targetFull';
      continue;
    }
    markersOn.set(key, already + 1);
    orders += 1;
  }
  return list;
}

/**
 * IA `POST /api/v1/tactics`: what to send so that the stored set becomes
 * `next`: every player whose instructions changed, null for one who has none
 * left. An empty object when nothing changed.
 */
export function diffTeamInstructions(
  saved: TeamPlayerInstructions | null | undefined,
  next: TeamPlayerInstructions | null | undefined,
): TeamInstructionsPatch {
  const patch: TeamInstructionsPatch = {};
  const ids = new Set([...Object.keys(saved ?? {}), ...Object.keys(next ?? {})]);
  for (const id of ids) {
    const before = saved?.[id] ?? null;
    const after = next?.[id] ?? null;
    if (!sameInstructions(before, after)) patch[id] = cleanPlayerInstructions(after);
  }
  return patch;
}
