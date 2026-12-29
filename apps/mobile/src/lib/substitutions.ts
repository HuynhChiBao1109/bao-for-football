/**
 * logic.md 7.9: substitutions as the app reads and checks them.
 *
 * - Reading: `snapshot.substitutions` (TH6) as the server sends it, turned into
 *   the app's types. Players are known by the id the frames use (userPlayerId
 *   as a string).
 * - Rules: the checks the server makes when it receives an order (TN2, RV1–RV4,
 *   TN6), so the app can say why a pair cannot be sent before it is sent. The
 *   server decides; these are its rules copied by hand from
 *   apps/server/src/modules/match/match-substitution.util.ts and
 *   match-commands.util.ts. The server test substitution-mobile.test.js fails
 *   when the two differ.
 * - Refusals: the server's reason as a text of the dictionary.
 */
import { t } from '@/i18n';
import { SERVER_REFUSAL_MESSAGES } from '@/i18n/serverRefusals';
import type {
  MatchBenchPlayer,
  MatchDepartedPlayer,
  MatchPitchPlayer,
  MatchSnapshot,
  MatchSubstitutionRecord,
  MatchSubstitutionSide,
  MatchSubstitutions,
  PendingSubstitution,
} from '@/types';

type Raw = Record<string, unknown>;
type Side = 'home' | 'away';

/** TN2: what a side gets when the server sends no number. */
export const SUBSTITUTION_LIMITS = { subsAllowed: 5, subWindowsAllowed: 3 } as const;

/** TH4: how long the app takes to walk a player off the pitch (ms). */
export const SUBSTITUTION_WALK_OFF_MS = 2500;

/** NR5: a player who played at least this long gets the whole appearance EXP. */
export const FULL_APPEARANCE_MINUTES = 45;

// ─── Reading (TH6) ───────────────────────────────────────────────────────────

function isRecord(value: unknown): value is Raw {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toNumber(value: unknown, fallback: number) {
  const numeric = value === null || value === undefined || value === '' ? NaN : Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

function toCount(value: unknown, fallback: number) {
  return Math.max(0, Math.round(toNumber(value, fallback)));
}

function toNullableNumber(value: unknown) {
  const numeric = toNumber(value, NaN);
  return Number.isFinite(numeric) ? numeric : null;
}

function toPercent(value: unknown, fallback: number) {
  return Math.min(100, Math.max(0, toNumber(value, fallback)));
}

/** The id of a player as the frames write it, or null when the server sent none. */
function toPlayerId(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value === 'string' && value.trim()) return value.trim();
  return null;
}

function toCard(value: unknown): 'yellow' | 'red' | null {
  return value === 'yellow' || value === 'red' ? value : null;
}

/** Upper case, and a stored AM read as CAM (the same position). */
function toPositionCode(value: unknown) {
  const code = String(value ?? '')
    .trim()
    .toUpperCase();
  return code === 'AM' ? 'CAM' : code;
}

function toPositions(value: unknown): MatchBenchPlayer['positions'] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!isRecord(item)) return [];
    const position = String(item.position ?? '')
      .trim()
      .toUpperCase();
    return position ? [{ position, effect: toNumber(item.effect, 1) }] : [];
  });
}

/** The position a card plays best (the server's getPrimaryPosition). */
function primaryPositionOf(positions: MatchBenchPlayer['positions']) {
  const best = [...positions].sort((left, right) => right.effect - left.effect)[0];
  return toPositionCode(best?.position) || 'CM';
}

function toBenchPlayer(value: unknown): MatchBenchPlayer | null {
  if (!isRecord(value)) return null;
  const id = toPlayerId(value.userPlayerId ?? value.id);
  if (!id) return null;
  const positions = toPositions(value.positions);
  const name = String(value.name ?? value.shortName ?? '');
  // A full bench player (a debug snapshot) carries his stamina in his attributes.
  const stats = isRecord(value.stats) ? value.stats : null;
  return {
    id,
    playerId: toNullableNumber(value.playerId),
    name,
    shortName: String(value.shortName ?? name),
    slug: typeof value.slug === 'string' && value.slug ? value.slug : null,
    position: toPositionCode(value.position) || primaryPositionOf(positions),
    positions,
    ovr: toNullableNumber(value.ovr),
    stamina: toNullableNumber(value.stamina ?? stats?.stamina),
  };
}

function toDepartedPlayer(value: unknown): MatchDepartedPlayer | null {
  if (!isRecord(value)) return null;
  const id = toPlayerId(value.userPlayerId ?? value.id);
  if (!id) return null;
  const name = String(value.name ?? value.shortName ?? '');
  return {
    id,
    name,
    shortName: String(value.shortName ?? name),
    role: String(value.role ?? ''),
    card: toCard(value.card),
    stamina: toNullableNumber(value.stamina),
    frameId: toNumber(value.frameId, -1),
    offSecond: toNumber(value.offSecond, 0),
  };
}

const RECORD_SOURCES: ReadonlySet<string> = new Set(['coach', 'assistant', 'ai', 'keeper']);

function toRecord(value: unknown): MatchSubstitutionRecord | null {
  if (!isRecord(value)) return null;
  const offId = toPlayerId(value.offId);
  const onId = toPlayerId(value.onId);
  if (!offId || !onId) return null;
  const exit = isRecord(value.exit) ? value.exit : {};
  const entry = isRecord(value.entry) ? value.entry : {};
  const fromX = toPercent(exit.fromX, 50);
  const fromY = toPercent(exit.fromY, 50);
  return {
    frameId: toNumber(value.frameId, -1),
    minute: toNumber(value.minute, 0),
    second: toNumber(value.second, 0),
    offId,
    onId,
    ...(value.onName ? { onName: String(value.onName) } : {}),
    role: String(value.role ?? ''),
    window: value.window === null || value.window === undefined ? null : toNumber(value.window, 0),
    by: RECORD_SOURCES.has(String(value.by)) ? (value.by as MatchSubstitutionRecord['by']) : 'coach',
    exit: { fromX, fromY, toX: toPercent(exit.toX, fromX < 50 ? 0 : 100), toY: toPercent(exit.toY, fromY) },
    entry: { x: toPercent(entry.x, fromX), y: toPercent(entry.y, fromY) },
  };
}

function toList<T>(value: unknown, read: (item: unknown) => T | null): T[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const read1 = read(item);
    return read1 ? [read1] : [];
  });
}

function toSide(value: unknown): MatchSubstitutionSide | null {
  if (!isRecord(value)) return null;
  return {
    auto: Boolean(value.auto),
    ...(typeof value.assistant === 'boolean' ? { assistant: value.assistant } : {}),
    subsUsed: toCount(value.subsUsed, 0),
    subsAllowed: toCount(value.subsAllowed, SUBSTITUTION_LIMITS.subsAllowed),
    subWindowsUsed: toCount(value.subWindowsUsed, 0),
    subWindowsAllowed: toCount(value.subWindowsAllowed, SUBSTITUTION_LIMITS.subWindowsAllowed),
    lastWindowFrameId: toNullableNumber(value.lastWindowFrameId),
    bench: toList(value.bench, toBenchPlayer),
    off: toList(value.off, toDepartedPlayer),
    made: toList(value.made, toRecord),
  };
}

/**
 * TH6: the substitution state of a frame (or of GET /matches/:id), or null for
 * a match without a bench (TN1) and for anything the app cannot read.
 */
export function normalizeSubstitutions(value: unknown): MatchSubstitutions | null {
  if (!isRecord(value)) return null;
  const home = toSide(value.home);
  const away = toSide(value.away);
  return home && away ? { home, away } : null;
}

// ─── Rules (TN2, TN6, RV1–RV4) ───────────────────────────────────────────────

/** The reasons the server gives for a refused substitution command (logic.md 7.9 LA). */
export const SUBSTITUTION_REFUSAL_CODES = [
  'no_bench',
  'player_not_on_pitch',
  'player_sent_off',
  'player_not_on_bench',
  'no_substitutions_left',
  'no_windows_left',
  'keeper_required',
  'keeper_only_in_goal',
  'command_not_found',
  'match_ended',
  'match_not_found',
  'not_in_progress',
  'not_your_match',
  'invalid_payload',
  'rate_limited',
] as const;

export type SubstitutionRefusalCode = (typeof SUBSTITUTION_REFUSAL_CODES)[number];

/** A pair of an order: who goes off, who comes on (frame ids). */
export type SubstitutionPair = { offId: string; onId: string };

type PitchPlayer = Pick<MatchPitchPlayer, 'id' | 'position' | 'role' | 'card'>;

/** RV4: the goalkeeper's slot. Only GK is the goal; every other code is an outfield slot. */
export function isKeeperSlot(player: Pick<MatchPitchPlayer, 'position' | 'role'> | null | undefined) {
  const role = String(player?.role ?? player?.position ?? '')
    .trim()
    .toUpperCase();
  return role === 'GK';
}

/** RV4: a goalkeeper card (his best position is GK). */
export function isKeeperCard(player: Pick<MatchBenchPlayer, 'position'>) {
  return toPositionCode(player.position) === 'GK';
}

/** RV4: may this bench player take that slot, with the bench as it is now? */
export function canTakeSlot(
  bench: readonly Pick<MatchBenchPlayer, 'position'>[],
  incoming: Pick<MatchBenchPlayer, 'position'>,
  slot: Pick<MatchPitchPlayer, 'position' | 'role'>,
): 'ok' | 'keeper_required' | 'keeper_only_in_goal' {
  const isGoal = isKeeperSlot(slot);
  const isKeeper = isKeeperCard(incoming);
  if (isGoal && !isKeeper && bench.some(isKeeperCard)) return 'keeper_required';
  if (!isGoal && isKeeper) return 'keeper_only_in_goal';
  return 'ok';
}

/** TN4: the frame `frameId` is still the stoppage in which the side last substituted. */
function isSameWindow(side: MatchSubstitutionSide, frameId: number) {
  return side.lastWindowFrameId != null && frameId - side.lastWindowFrameId <= 1;
}

/**
 * TN6: after half-time a side that has used its stoppages cannot substitute
 * again. `frameId` is the frame the engine makes next.
 */
export function isOutOfWindows(
  side: MatchSubstitutionSide | null | undefined,
  phase: string | null | undefined,
  frameId: number,
) {
  if (!side) return false;
  return (
    (phase === 'second_half' || phase === 'full_time') &&
    side.subWindowsUsed >= side.subWindowsAllowed &&
    !isSameWindow(side, frameId)
  );
}

/** TN7: two orders of a side that name the same outgoing or the same incoming player. */
export function sharesPlayer(left: SubstitutionPair, right: SubstitutionPair) {
  return left.offId === right.offId || left.onId === right.onId;
}

/**
 * RV1–RV4 and TN2 for one pair, as the server checks it. `pending`: orders of
 * the side that already wait, which count toward the five.
 */
export function checkSubstitutionPair(input: {
  players: readonly PitchPlayer[];
  side: MatchSubstitutionSide | null | undefined;
  offId: string;
  onId: string;
  pending?: number;
}): SubstitutionRefusalCode | null {
  const { side } = input;
  if (!side || (!side.bench.length && !side.off.length)) return 'no_bench';
  const off = input.players.find((player) => String(player.id) === String(input.offId));
  if (!off) return 'player_not_on_pitch';
  if (off.card === 'red') return 'player_sent_off';
  const incoming = side.bench.find((player) => player.id === String(input.onId));
  if (!incoming) return 'player_not_on_bench';
  if (side.subsUsed + Number(input.pending ?? 0) >= side.subsAllowed) return 'no_substitutions_left';
  const slot = canTakeSlot(side.bench, incoming, off);
  return slot === 'ok' ? null : slot;
}

/**
 * The whole check of an order at the moment it is sent (the server's
 * checkSubstitutionCommand): the pair, the five substitutions with the waiting
 * orders counted (an order this one replaces is not), and the stoppages.
 * null = the server should accept it.
 */
export function checkSubstitutionOrder(input: {
  players: readonly PitchPlayer[];
  side: MatchSubstitutionSide | null | undefined;
  offId: string;
  onId: string;
  /** The side's orders that wait for a stoppage. */
  waiting: readonly SubstitutionPair[];
  phase: string | null | undefined;
  /** The frame on screen. */
  frameId: number;
}): SubstitutionRefusalCode | null {
  if (!input.side) return 'no_bench';
  const order = { offId: String(input.offId), onId: String(input.onId) };
  const pending = input.waiting.filter((queued) => !sharesPlayer(queued, order)).length;
  const refusal = checkSubstitutionPair({ ...input, pending });
  if (refusal) return refusal;
  return isOutOfWindows(input.side, input.phase, input.frameId + 1) ? 'no_windows_left' : null;
}

/** TH7: the waiting orders of GET /matches/:id as pairs of frame ids. */
export function normalizePendingSubstitutions(
  value: unknown,
): Array<SubstitutionPair & { commandId: string }> {
  if (!Array.isArray(value)) return [];
  return (value as Partial<PendingSubstitution>[]).flatMap((item) => {
    const commandId = typeof item?.commandId === 'string' ? item.commandId : '';
    const offId = toPlayerId(item?.offUserPlayerId);
    const onId = toPlayerId(item?.onUserPlayerId);
    return commandId && offId && onId ? [{ commandId, offId, onId }] : [];
  });
}

/** What a side has left, with the orders that wait counted as used (LA2). */
export function getSubstitutionBudget(
  side: MatchSubstitutionSide | null | undefined,
  waiting: number,
  phase: string | null | undefined,
  frameId: number,
) {
  const subsAllowed = side?.subsAllowed ?? SUBSTITUTION_LIMITS.subsAllowed;
  const windowsAllowed = side?.subWindowsAllowed ?? SUBSTITUTION_LIMITS.subWindowsAllowed;
  const subsUsed = side?.subsUsed ?? 0;
  const windowsUsed = side?.subWindowsUsed ?? 0;
  const windowsSpent = Boolean(side) && windowsUsed >= windowsAllowed && !isSameWindow(side!, frameId + 1);
  const afterHalfTime = phase === 'second_half' || phase === 'full_time';
  return {
    subsUsed,
    subsAllowed,
    windowsUsed,
    windowsAllowed,
    /** Substitutions that can still be ordered. */
    subsLeft: Math.max(0, subsAllowed - subsUsed - waiting),
    /** TN6: no stoppage left, but half-time is still to come: an order waits for it. */
    waitsForHalfTime: windowsSpent && !afterHalfTime,
    /** TN6: no stoppage left and half-time is over: nothing more in this match. */
    closed: windowsSpent && afterHalfTime,
  };
}

// ─── Refusals (LA) ───────────────────────────────────────────────────────────

/** The server's own words for each reason: an HTTP refusal carries only these, so the code is found by them. */
export { SERVER_REFUSAL_MESSAGES };

const KNOWN_CODES: ReadonlySet<string> = new Set(SUBSTITUTION_REFUSAL_CODES);

/** What the app got back from a refused order: any of the three may be missing. */
export type SubstitutionRefusal = {
  reason?: unknown;
  message?: unknown;
  /** HTTP status of the refusal, when it came as one. */
  status?: unknown;
};

/** The reason code of a refusal, or null when the app does not know it. */
export function refusalCodeOf(refusal: SubstitutionRefusal | null | undefined): SubstitutionRefusalCode | null {
  if (!refusal) return null;
  if (typeof refusal.reason === 'string' && KNOWN_CODES.has(refusal.reason)) {
    return refusal.reason as SubstitutionRefusalCode;
  }
  if (Number(refusal.status) === 429) return 'rate_limited';
  const message = typeof refusal.message === 'string' ? refusal.message.trim() : '';
  if (!message) return null;
  for (const code of SUBSTITUTION_REFUSAL_CODES) {
    if (SERVER_REFUSAL_MESSAGES[code]?.includes(message)) return code;
  }
  return null;
}

/**
 * Why an order was refused, for the coach: the dictionary's text for a reason
 * the app knows, else the server's own text, else a plain "could not be done".
 */
export function describeRefusal(refusal: SubstitutionRefusal | null | undefined): string {
  const code = refusalCodeOf(refusal);
  if (code) return t(`substitutions.refusal.${code}`);
  const message = typeof refusal?.message === 'string' ? refusal.message.trim() : '';
  return message || t('substitutions.refusal.unknown');
}

// ─── Fit (GT8) ───────────────────────────────────────────────────────────────

/**
 * GT8: how well a substitute fits a slot, on the row of the player who holds
 * that slot now. It names the substitute, so the figure is not read as the
 * fit of the player the row is about.
 */
export function slotFitNote(incomingName: string, fit: number) {
  return t('substitutions.fitOfIncoming', { name: incomingName, fit: Math.round(fit) });
}

/** GT8: the same figure on the substitute's own row: it names the slot (a position code). */
export function benchFitNote(slotPosition: string, fit: number) {
  return t('substitutions.fitAtSlot', { position: slotPosition, fit: Math.round(fit) });
}

// ─── What happened (TH2, NR3, GT4, GT9) ──────────────────────────────────────

type SubstitutionFrame = Pick<MatchSnapshot, 'substitutions' | 'homePlayers' | 'awayPlayers'>;

/** One substitution with the names of its two players, for a notice or a list. */
export type SubstitutionLine = MatchSubstitutionRecord & {
  key: string;
  side: Side;
  /** '' when the frame no longer knows the player. */
  offName: string;
  onName: string;
};

function namesOf(side: MatchSubstitutionSide, players: readonly Pick<MatchPitchPlayer, 'id' | 'name'>[]) {
  const names = new Map<string, string>();
  side.bench.forEach((player) => names.set(player.id, player.name));
  side.off.forEach((player) => names.set(player.id, player.name));
  players.forEach((player) => names.set(String(player.id), player.name));
  return names;
}

/**
 * Every substitution of a frame's state, both sides, in the order they were
 * made (TH8: any frame knows all of them). `frameId`: only those of that frame.
 */
export function listSubstitutions(snapshot: SubstitutionFrame | null | undefined, frameId?: number): SubstitutionLine[] {
  const state = snapshot?.substitutions;
  if (!state) return [];
  const lines: SubstitutionLine[] = [];
  (['home', 'away'] as const).forEach((side) => {
    const sideState = state[side];
    if (!sideState.made.length) return;
    const names = namesOf(sideState, side === 'home' ? snapshot.homePlayers : snapshot.awayPlayers);
    sideState.made.forEach((record) => {
      if (frameId !== undefined && record.frameId !== frameId) return;
      lines.push({
        ...record,
        key: `${side}:${record.frameId}:${record.offId}:${record.onId}`,
        side,
        offName: names.get(record.offId) ?? '',
        onName: names.get(record.onId) ?? record.onName ?? '',
      });
    });
  });
  // Stable: two changes of one frame keep the order the server made them in.
  return lines.sort((left, right) => left.frameId - right.frameId);
}

/**
 * NR3: minutes on the pitch of everybody who came on or went off, on the
 * match's own clock (the minute shown when the change was made). A player who
 * played the whole match is not in the map, nor one who came on and was sent
 * off: the frames do not say when (the server's getSecondsPlayed leaves him out too).
 */
export function getSubstituteMinutes(snapshot: SubstitutionFrame & Pick<MatchSnapshot, 'minute'>): Map<string, number> {
  const minutes = new Map<string, number>();
  const state = snapshot.substitutions;
  if (!state) return minutes;
  const end = Math.min(90, Math.max(0, Number(snapshot.minute) || 0));
  (['home', 'away'] as const).forEach((side) => {
    const cameOn = new Map<string, number>();
    const wentOff = new Map<string, number>();
    state[side].made.forEach((record) => {
      cameOn.set(record.onId, record.minute);
      wentOff.set(record.offId, record.minute);
    });
    const onPitch = new Set((side === 'home' ? snapshot.homePlayers : snapshot.awayPlayers).map((player) => String(player.id)));
    new Set([...cameOn.keys(), ...wentOff.keys()]).forEach((id) => {
      if (!wentOff.has(id) && !onPitch.has(id)) return;
      const from = cameOn.get(id) ?? 0;
      const to = wentOff.get(id) ?? Math.max(end, from);
      minutes.set(id, Math.max(0, to - from));
    });
  });
  return minutes;
}

// ─── The coach's orders (GT3) ────────────────────────────────────────────────

/** An order the server accepted, as the app follows it until it is made, refused or cancelled. */
export type SubstitutionOrderState = SubstitutionPair & {
  commandId: string;
  status: 'waiting' | 'refused';
  /** A refused order: what the server said, worded when it is shown. */
  refusal?: SubstitutionRefusal;
  /** The server has made it; the frame that shows it has not been played yet. It cannot be cancelled any more. */
  made?: boolean;
  /** When the app learnt of it (ms): an answer of the server read before that knows nothing of it. */
  knownAt: number;
};

function samePair(record: Pick<MatchSubstitutionRecord, 'offId' | 'onId'>, order: SubstitutionPair) {
  return record.offId === order.offId && record.onId === order.onId;
}

/**
 * GT3: what became of the orders, from what the app can see. A waiting order
 * - leaves the list when the frame on screen shows its substitution (it is in `made` from then on);
 * - is "not made: the match ended" when the final whistle goes first (TC10);
 * - is "not made" when a later answer of GET /matches/:id neither has it waiting nor made
 *   (the socket message that said why was missed).
 * The same array comes back when nothing changed.
 */
export function settleSubstitutionOrders(
  orders: readonly SubstitutionOrderState[],
  input: {
    /** The side's substitutions in the frame on screen. */
    made: readonly Pick<MatchSubstitutionRecord, 'offId' | 'onId'>[];
    /** The frame on screen is the final whistle. */
    ended: boolean;
    /** The last answer of GET /matches/:id: what waited and what had been made then, and when it was read (ms). */
    server?: {
      pending: readonly { commandId: string }[];
      made: readonly Pick<MatchSubstitutionRecord, 'offId' | 'onId'>[];
      readAt: number;
    } | null;
  },
): readonly SubstitutionOrderState[] {
  let changed = false;
  const next: SubstitutionOrderState[] = [];
  for (const order of orders) {
    if (order.status !== 'waiting') {
      next.push(order);
      continue;
    }
    if (input.made.some((record) => samePair(record, order))) {
      changed = true;
      continue;
    }
    if (input.ended) {
      changed = true;
      next.push({ ...order, status: 'refused', refusal: { reason: 'match_ended' } });
      continue;
    }
    const server = input.server;
    if (
      server &&
      server.readAt > order.knownAt &&
      !server.pending.some((queued) => queued.commandId === order.commandId) &&
      !server.made.some((record) => samePair(record, order))
    ) {
      changed = true;
      next.push({ ...order, status: 'refused', refusal: {} });
      continue;
    }
    next.push(order);
  }
  return changed ? next : orders;
}

/**
 * TH7: the orders with those the server says are waiting and the app does not
 * know (the app was opened again, or the order came from another device).
 * `closed`: ids of orders the app has seen end, which an older answer may still list.
 */
export function addWaitingOrders(
  orders: readonly SubstitutionOrderState[],
  waiting: readonly (SubstitutionPair & { commandId: string })[],
  closed: ReadonlySet<string>,
  now: number,
): readonly SubstitutionOrderState[] {
  const known = new Set(orders.map((order) => order.commandId));
  const added = waiting.filter((item) => !known.has(item.commandId) && !closed.has(item.commandId));
  if (!added.length) return orders;
  return [
    ...orders,
    ...added.map((item) => ({
      commandId: item.commandId,
      offId: item.offId,
      onId: item.onId,
      status: 'waiting' as const,
      knownAt: now,
    })),
  ];
}

/**
 * LA3 / TN7: the orders after the server accepted a new one: it joins the end
 * of the list and the orders it replaced leave it.
 */
export function addAcceptedOrder(
  orders: readonly SubstitutionOrderState[],
  accepted: SubstitutionPair & { commandId: string; replacedCommandIds?: readonly string[] },
  now: number,
): readonly SubstitutionOrderState[] {
  if (!accepted.commandId || orders.some((order) => order.commandId === accepted.commandId)) return orders;
  const replaced = new Set(accepted.replacedCommandIds ?? []);
  return [
    ...orders.filter((order) => !replaced.has(order.commandId)),
    { commandId: accepted.commandId, offId: accepted.offId, onId: accepted.onId, status: 'waiting', knownAt: now },
  ];
}
