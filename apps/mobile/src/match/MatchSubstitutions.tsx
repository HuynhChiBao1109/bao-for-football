/**
 * logic.md 7.9 GT1–GT3, GT6–GT8: substitutions during a match. The "Thay
 * người" tab of the in-match sheet shows what is used and what is left, the
 * assistant switch, the orders with their state, the eleven on the pitch and
 * the bench. A pair is a draft until the button under the list sends it; the
 * server makes it at the next dead ball (or at half-time) and says so in the
 * frames, which is where the list reads what happened.
 */
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { NumberedName } from '@/components/ShirtNumber';
import { positionFit } from '@/features/squad/lineupRules';
import { useAuth } from '@/hooks/useAuth';
import { useCancelMatchCommand, useMatch, useSubmitMatchSubstitution } from '@/hooks/useMatch';
import { useMatchCommandFeed } from '@/hooks/useMatchCommandFeed';
import { useT } from '@/i18n';
import { displayPosition, normalizePositionCode } from '@/lib/formations';
import {
  addAcceptedOrder,
  addWaitingOrders,
  benchFitNote,
  canTakeSlot,
  checkSubstitutionOrder,
  describeRefusal,
  getSubstitutionBudget,
  isKeeperCard,
  isKeeperSlot,
  normalizePendingSubstitutions,
  normalizeSubstitutions,
  refusalCodeOf,
  settleSubstitutionOrders,
  sharesPlayer,
  slotFitNote,
  type SubstitutionOrderState,
  type SubstitutionRefusal,
} from '@/lib/substitutions';
import { color, radius, space } from '@/theme';
import type {
  MatchBenchPlayer,
  MatchPitchPlayer,
  MatchSnapshot,
  MatchState,
  MatchSubstitutionRecord,
} from '@/types';
import { Button, hapticSuccess, hapticTap, hapticWarning, Icon, IconButton, Notice, Txt } from '@/ui';

/** After this many frames the frame's own word on the assistant is taken, whatever it says. */
const SETTLE_FRAMES = 8;
/** RV5 / GT8: under this fit the coach is told the player is out of position (the lineup page's limit). */
const GOOD_FIT = 88;

const NO_PLAYERS: MatchPitchPlayer[] = [];
const NO_BENCH: MatchBenchPlayer[] = [];
const NO_RECORDS: MatchSubstitutionRecord[] = [];
const NO_ORDERS: readonly SubstitutionOrderState[] = [];

type Draft = { offId: string | null; onId: string | null };
const EMPTY_DRAFT: Draft = { offId: null, onId: null };

/** A fact, not its sentence: the notice is worded when it is shown. */
type Outcome =
  | { kind: 'sent'; commandId: string; off: string; on: string; halfTime: boolean }
  | { kind: 'cancelled' }
  | { kind: 'refused'; refusal: SubstitutionRefusal }
  | null;

function frameIdOf(snapshot: MatchSnapshot | null | undefined) {
  return Number(snapshot?.frameId ?? snapshot?.tick ?? -1);
}

function refusalOf(cause: unknown): SubstitutionRefusal {
  const error = cause as (Error & { status?: number }) | null;
  return { message: error?.message ?? '', status: error?.status };
}

/** RV5: how well a bench player fits a slot, in percent, by the lineup page's own rule. */
export function substitutionFit(incoming: Pick<MatchBenchPlayer, 'positions'>, slotPosition: string) {
  const role = normalizePositionCode(String(slotPosition ?? '').trim().toUpperCase());
  return Math.round(positionFit(incoming, role) * 100);
}

/**
 * The substitutions of the coach's side: what the frame on screen says, the
 * orders he sent and what became of them, the pair he is preparing.
 */
export function useMatchSubstitutions({
  matchId,
  match,
  snapshot,
  side,
  ended,
  isConnected,
}: {
  matchId: string | undefined;
  match: MatchState | undefined;
  /** The engine frame on screen. */
  snapshot: MatchSnapshot | null;
  /** The side the user coaches; null when he owns neither team. */
  side: 'home' | 'away' | null;
  /** The final whistle is on screen. */
  ended: boolean;
  isConnected: boolean;
}) {
  const { token } = useAuth();
  const queryClient = useQueryClient();
  // The same query the match screen reads: asked here only for the time of its last answer.
  const { dataUpdatedAt } = useMatch(matchId);
  const submitOrder = useSubmitMatchSubstitution(matchId);
  const submitAssistant = useSubmitMatchSubstitution(matchId);
  const cancelOrder = useCancelMatchCommand(matchId);

  const [orders, setOrders] = useState<readonly SubstitutionOrderState[]>(NO_ORDERS);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  /** GT6: the switch as the coach last set it, until the frames say the same. */
  const [wanted, setWanted] = useState<{ value: boolean; sinceFrame: number } | null>(null);
  /** Orders the app has seen end: an older answer of the server may still list them as waiting. */
  const closedIds = useRef(new Set<string>());

  const frameId = frameIdOf(snapshot);
  const phase = snapshot?.phase ?? null;
  const runId = snapshot?.simulationRunId ?? match?.simulationRunId ?? null;
  // GET /matches/:id answers for one run of the match: after a restart the old answer says nothing.
  const answerIsCurrent = Boolean(match) && (!match?.simulationRunId || match.simulationRunId === runId);

  const answered = useMemo(() => normalizeSubstitutions(match?.substitutions), [match?.substitutions]);
  const sideState = side ? ((snapshot?.substitutions ?? answered)?.[side] ?? null) : null;
  const players = side ? ((side === 'home' ? snapshot?.homePlayers : snapshot?.awayPlayers) ?? NO_PLAYERS) : NO_PLAYERS;
  const bench = sideState?.bench ?? NO_BENCH;
  const made = sideState?.made ?? NO_RECORDS;
  const hasBench = Boolean(sideState && (sideState.bench.length || sideState.off.length));

  const serverWaiting = useMemo(
    () => normalizePendingSubstitutions(match?.pendingSubstitutions),
    [match?.pendingSubstitutions],
  );
  const serverMade = side ? (answered?.[side]?.made ?? NO_RECORDS) : NO_RECORDS;

  const invalidateMatch = () => void queryClient.invalidateQueries({ queryKey: ['match', token, matchId] });
  const invalidateRef = useRef(invalidateMatch);
  invalidateRef.current = invalidateMatch;

  // A restarted match starts without the orders of the run before.
  const runRef = useRef(runId);
  useEffect(() => {
    if (runRef.current === runId) return;
    const first = runRef.current === null;
    runRef.current = runId;
    if (first) return;
    closedIds.current.clear();
    setOrders(NO_ORDERS);
    setDraft(EMPTY_DRAFT);
    setOutcome(null);
    setWanted(null);
  }, [runId]);

  // TH7: orders the server holds and the app does not know (the app was opened again).
  useEffect(() => {
    if (!answerIsCurrent || !serverWaiting.length) return;
    setOrders((previous) => addWaitingOrders(previous, serverWaiting, closedIds.current, Date.now()));
  }, [answerIsCurrent, serverWaiting]);

  // GT3: what became of the waiting orders, from the frame on screen and the server's last answer.
  useEffect(() => {
    if (!orders.length) return;
    const next = settleSubstitutionOrders(orders, {
      made,
      ended,
      server: answerIsCurrent ? { pending: serverWaiting, made: serverMade, readAt: dataUpdatedAt } : null,
    });
    if (next === orders) return;
    const waiting = new Set(next.filter((order) => order.status === 'waiting').map((order) => order.commandId));
    orders.forEach((order) => {
      if (!waiting.has(order.commandId)) closedIds.current.add(order.commandId);
    });
    setOrders(next);
  }, [answerIsCurrent, dataUpdatedAt, ended, made, orders, serverMade, serverWaiting]);

  // KH7: once a substitution is on screen, ask the match what the new player carries.
  const madeCount = made.length;
  const madeCountRef = useRef(madeCount);
  useEffect(() => {
    if (madeCountRef.current === madeCount) return;
    madeCountRef.current = madeCount;
    invalidateRef.current();
  }, [madeCount]);

  // A socket that came back may have missed what the server said meanwhile.
  const connectedRef = useRef(isConnected);
  useEffect(() => {
    if (connectedRef.current === isConnected) return;
    connectedRef.current = isConnected;
    if (isConnected) invalidateRef.current();
  }, [isConnected]);

  // GT6: the frames have the switch as the coach set it, or enough of them have passed.
  const auto = Boolean(sideState?.auto);
  useEffect(() => {
    if (!wanted) return;
    if (auto === wanted.value || frameId >= wanted.sinceFrame + SETTLE_FRAMES) setWanted(null);
  }, [auto, frameId, wanted]);

  useMatchCommandFeed(side ? matchId : undefined, (notice) => {
    if (notice.kind === 'substitution') {
      // TH5: the frame that shows it comes next; the instruction list needs the new player (KH7).
      invalidateMatch();
      return;
    }
    if (notice.type && notice.type !== 'substitution') return;
    if (notice.kind === 'accepted') {
      // An order of this coach from another device: the one sent here is already in the list.
      const payload = (notice.payload ?? {}) as { offUserPlayerId?: unknown; onUserPlayerId?: unknown };
      const [queued] = normalizePendingSubstitutions([{ commandId: notice.commandId, ...payload }]);
      if (!queued) return;
      notice.replacedCommandIds.forEach((id) => closedIds.current.add(id));
      setOrders((previous) =>
        addAcceptedOrder(previous, { ...queued, replacedCommandIds: notice.replacedCommandIds }, Date.now()),
      );
      return;
    }
    const commandId = notice.commandId;
    if (!commandId) return;
    if (notice.kind === 'applied') {
      // Made by the server; the frame that shows it is still to be played. No taking it back now.
      setOrders((previous) =>
        previous.some((order) => order.commandId === commandId && !order.made)
          ? previous.map((order) => (order.commandId === commandId ? { ...order, made: true } : order))
          : previous,
      );
      return;
    }
    if (notice.kind === 'rejected') {
      closedIds.current.add(commandId);
      setOrders((previous) =>
        previous.map((order) =>
          order.commandId === commandId && order.status === 'waiting'
            ? { ...order, status: 'refused', refusal: { reason: notice.reason, message: notice.message } }
            : order,
        ),
      );
      return;
    }
    // Cancelled, here or on another device.
    closedIds.current.add(commandId);
    setOrders((previous) => previous.filter((order) => order.commandId !== commandId));
  });

  const names = useMemo(() => {
    const map = new Map<string, string>();
    sideState?.bench.forEach((player) => map.set(player.id, player.name));
    sideState?.off.forEach((player) => map.set(player.id, player.name));
    players.forEach((player) => map.set(String(player.id), player.name));
    return map;
  }, [players, sideState]);

  const waiting = orders.filter((order) => order.status === 'waiting');
  const budget = getSubstitutionBudget(sideState, waiting.length, phase, frameId);

  // A player who has left the pitch or the bench since he was picked is no longer picked.
  const offPlayer = draft.offId ? (players.find((player) => String(player.id) === draft.offId) ?? null) : null;
  const onPlayer = draft.onId ? (bench.find((player) => player.id === draft.onId) ?? null) : null;
  const pair = offPlayer && onPlayer ? { offId: String(offPlayer.id), onId: onPlayer.id } : null;

  /** The server's own check of the pair, made here first (LA): null = it should be accepted. */
  const issue = pair
    ? checkSubstitutionOrder({ players, side: sideState, ...pair, waiting, phase, frameId })
    : null;
  const replaces = pair ? waiting.some((order) => sharesPlayer(order, pair)) : false;
  const isBusy = submitOrder.isPending;
  /** GT7: nothing more can be ordered (no substitution left, no stoppage left, the match is over): no pair is picked. */
  const canPick = Boolean(side) && hasBench && !ended && !budget.closed && budget.subsLeft > 0;
  const canSend = Boolean(canPick && pair && !issue && !isBusy);

  // A pair picked before the last substitution was spent is no longer a pair to send.
  const hasDraft = Boolean(draft.offId || draft.onId);
  useEffect(() => {
    if (!canPick && hasDraft) setDraft(EMPTY_DRAFT);
  }, [canPick, hasDraft]);

  // GT2: "order queued" is true for as long as that order waits. Once it is made,
  // refused or cancelled, the list of orders says what became of it.
  useEffect(() => {
    if (outcome?.kind !== 'sent') return;
    const waits = orders.some(
      (order) => order.commandId === outcome.commandId && order.status === 'waiting' && !order.made,
    );
    if (!waits) setOutcome(null);
  }, [orders, outcome]);

  function pickOff(id: string) {
    setOutcome(null);
    setDraft((previous) => ({ ...previous, offId: previous.offId === id ? null : id }));
  }

  function pickOn(id: string) {
    setOutcome(null);
    setDraft((previous) => ({ ...previous, onId: previous.onId === id ? null : id }));
  }

  /** LA1: sends the pair. What the server refuses is kept with its reason. */
  async function send() {
    if (!pair || !offPlayer || !onPlayer) return;
    setOutcome(null);
    try {
      const receipt = await submitOrder.mutateAsync({
        offUserPlayerId: Number(pair.offId),
        onUserPlayerId: Number(pair.onId),
      });
      receipt.replacedCommandIds.forEach((id) => closedIds.current.add(id));
      setOrders((previous) => addAcceptedOrder(previous, { ...pair, ...receipt }, Date.now()));
      setDraft(EMPTY_DRAFT);
      setOutcome({
        kind: 'sent',
        commandId: receipt.commandId,
        off: offPlayer.name,
        on: onPlayer.name,
        halfTime: budget.waitsForHalfTime,
      });
      hapticSuccess();
    } catch (cause) {
      hapticWarning();
      setOutcome({ kind: 'refused', refusal: refusalOf(cause) });
    }
    // Either way the server's answer is newer than what the app holds.
    invalidateMatch();
  }

  /** LA3: takes back an order that still waits. */
  async function cancel(commandId: string) {
    setOutcome(null);
    setCancellingId(commandId);
    try {
      await cancelOrder.mutateAsync(commandId);
      closedIds.current.add(commandId);
      setOrders((previous) => previous.filter((order) => order.commandId !== commandId));
      setOutcome({ kind: 'cancelled' });
    } catch (cause) {
      hapticWarning();
      const refusal = refusalOf(cause);
      // Already made (or dropped): the frames, or the server's next answer, say which.
      if (refusalCodeOf(refusal) === 'command_not_found') {
        setOrders((previous) =>
          previous.map((order) => (order.commandId === commandId ? { ...order, made: true } : order)),
        );
      }
      setOutcome({ kind: 'refused', refusal });
      invalidateMatch();
    } finally {
      setCancellingId(null);
    }
  }

  /** A refused order the coach has read. */
  function dismiss(commandId: string) {
    setOrders((previous) => previous.filter((order) => order.commandId !== commandId));
  }

  /** The sheet is opened again: what the footer said about the last action has been read. */
  function acknowledge() {
    setOutcome(null);
  }

  /** LA5: hands substitutions to the assistant, or takes them back. */
  async function setAssistant(value: boolean) {
    setOutcome(null);
    setWanted({ value, sinceFrame: frameId });
    try {
      await submitAssistant.mutateAsync({ assistant: value });
      hapticSuccess();
    } catch (cause) {
      hapticWarning();
      setWanted(null);
      setOutcome({ kind: 'refused', refusal: refusalOf(cause) });
    }
  }

  return {
    side,
    ended,
    hasBench,
    players,
    bench,
    departed: sideState?.off ?? [],
    made,
    orders,
    names,
    budget,
    /** The orders that wait are made at half-time, where no stoppage is used. */
    halfTimeOrders: budget.waitsForHalfTime || phase === 'half_time',
    offPlayer,
    onPlayer,
    issue,
    replaces,
    canPick,
    canSend,
    isSending: isBusy,
    pickOff,
    pickOn,
    send,
    cancel,
    cancellingId,
    dismiss,
    acknowledge,
    assistant: {
      on: wanted ? wanted.value : auto,
      /** The server has not made the frames say it yet. */
      changing: Boolean(wanted),
      busy: submitAssistant.isPending,
      set: setAssistant,
    },
    outcome,
  };
}

export type MatchSubstitutionsState = ReturnType<typeof useMatchSubstitutions>;

function Card({ card }: { card: 'yellow' | 'red' }) {
  return <View style={[styles.card, { backgroundColor: card === 'red' ? color.danger : color.gold }]} />;
}

function PickMark({ picked, blocked }: { picked: boolean; blocked?: boolean }) {
  if (blocked) return <View style={styles.mark} />;
  return (
    <View style={styles.mark}>
      <Icon name={picked ? 'radiobox-marked' : 'radiobox-blank'} size={22} tone={picked ? 'cyanInk' : 'smoke'} />
    </View>
  );
}

/** GT6: a flat switch. The kit has none; the track is ink when on, so the sheet keeps its one cyan plane. */
function AssistantSwitch({
  state,
  disabled,
  paused,
}: {
  state: MatchSubstitutionsState;
  disabled: boolean;
  /** The match is stopped: no frame comes to say the switch has changed. */
  paused: boolean;
}) {
  const t = useT();
  const { on, changing, busy, set } = state.assistant;
  const blocked = disabled || busy;
  // While the match is paused the server holds the change: it is queued, not in progress.
  const queued = changing && paused && !busy;
  const status = queued
    ? t(on ? 'substitutions.assistantQueuedOn' : 'substitutions.assistantQueuedOff')
    : changing
      ? t(on ? 'substitutions.assistantTurningOn' : 'substitutions.assistantTurningOff')
      : t(on ? 'substitutions.assistantOn' : 'substitutions.assistantOff');
  const working = changing && !queued;
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={t('substitutions.assistantTitle')}
      accessibilityState={{ checked: on, disabled: blocked, busy: working }}
      // react-native-web reads the aria props, not accessibilityState.
      aria-checked={on}
      aria-disabled={blocked}
      aria-busy={working}
      accessibilityValue={{ text: status }}
      disabled={blocked}
      onPress={() => {
        hapticTap();
        void set(!on);
      }}
      style={({ pressed }) => [styles.switchRow, pressed ? styles.rowPressed : null]}
    >
      <View style={styles.who}>
        <Txt variant="title" tone={blocked ? 'smoke' : 'ink'}>
          {t('substitutions.assistantTitle')}
        </Txt>
        <Txt variant="small" tone="ash">
          {status}
        </Txt>
      </View>
      <View style={[styles.track, on ? styles.trackOn : null, on ? styles.trackEnd : null]}>
        <View style={styles.thumb} />
      </View>
    </Pressable>
  );
}

function SectionTitle({ title, hint }: { title: string; hint?: string }) {
  return (
    <View style={styles.sectionTitle}>
      <Txt variant="h3" accessibilityRole="header">
        {title}
      </Txt>
      {hint ? (
        <Txt variant="small" tone="ash">
          {hint}
        </Txt>
      ) : null}
    </View>
  );
}

/** GT3: what was made, what waits (with its cancel) and what was not made. */
function Orders({ state }: { state: MatchSubstitutionsState }) {
  const t = useT();
  // The substitutions already made are history: one folded row, so the orders that wait and the two lists stay in view.
  const [showMade, setShowMade] = useState(false);
  const { made, orders, names, budget, cancellingId } = state;
  if (!made.length && !orders.length) return null;
  const nameOf = (id: string) => names.get(id) ?? '';
  const waitingCount = orders.filter((order) => order.status === 'waiting').length;

  return (
    <View>
      {orders.length ? <SectionTitle title={t('substitutions.ordersTitle')} /> : null}
      {orders.map((order) => {
        const pairNames = { off: nameOf(order.offId), on: nameOf(order.onId) };
        const cancelling = cancellingId === order.commandId;
        return (
          <View key={order.commandId} style={styles.orderRow}>
            <View style={styles.who}>
              <Txt variant="title">{t('substitutions.orderPair', pairNames)}</Txt>
              {order.status === 'waiting' ? (
                <Txt variant="small" tone="cyanInk">
                  {t(budget.waitsForHalfTime ? 'substitutions.orderWaitingHalfTime' : 'substitutions.orderWaiting')}
                </Txt>
              ) : (
                <Txt variant="small" tone="danger">
                  {t('substitutions.orderRefused', { reason: describeRefusal(order.refusal) })}
                </Txt>
              )}
            </View>
            {order.status === 'refused' ? (
              <IconButton
                icon="close"
                size={22}
                tone="ash"
                label={t('substitutions.orderDismissA11y', pairNames)}
                onPress={() => state.dismiss(order.commandId)}
              />
            ) : order.made ? null : (
              <Button
                label={cancelling ? t('substitutions.orderCancelling') : t('common.cancel')}
                accessibilityLabel={t('substitutions.orderCancelA11y', pairNames)}
                variant="quiet"
                disabled={cancelling || state.ended}
                onPress={() => void state.cancel(order.commandId)}
              />
            )}
          </View>
        );
      })}
      {waitingCount > 1 && !state.halfTimeOrders ? (
        <Txt variant="small" tone="ash" style={styles.note}>
          {t('substitutions.sameWindowNote')}
        </Txt>
      ) : null}
      {made.length ? (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: showMade }}
            aria-expanded={showMade}
            onPress={() => {
              hapticTap();
              setShowMade((shown) => !shown);
            }}
            style={({ pressed }) => [
              styles.madeToggle,
              orders.length ? null : styles.madeToggleFirst,
              pressed ? styles.rowPressed : null,
            ]}
          >
            <Txt variant="bodyStrong" style={styles.who}>
              {t('substitutions.madeTitle', { count: made.length })}
            </Txt>
            <Icon name={showMade ? 'chevron-up' : 'chevron-down'} size={22} tone="ash" />
          </Pressable>
          {showMade
            ? made.map((record) => {
                const pairNames = { off: nameOf(record.offId), on: nameOf(record.onId) };
                const minute = Math.floor(record.minute);
                return (
                  <View
                    key={`${record.frameId}:${record.offId}:${record.onId}`}
                    accessible
                    accessibilityLabel={t('substitutions.madeRowA11y', { ...pairNames, minute })}
                    style={styles.madeRow}
                  >
                    <Txt variant="figureSm" tone="ash" style={styles.madeMinute}>{`${minute}'`}</Txt>
                    <View style={styles.who}>
                      <Txt variant="small">{t('substitutions.orderPair', pairNames)}</Txt>
                      {record.by === 'assistant' || record.by === 'keeper' ? (
                        <Txt variant="micro" tone="ash">
                          {t(`substitutions.by.${record.by}`)}
                        </Txt>
                      ) : null}
                    </View>
                  </View>
                );
              })
            : null}
        </>
      ) : null}
    </View>
  );
}

/** GT1 / GT2: the "Thay người" tab. */
export function MatchSubstitutionPanel({
  state,
  shirtNumbers,
  paused = false,
}: {
  state: MatchSubstitutionsState;
  /** logic.md 6.6: the shirt numbers of the coach's side, bench included, as given at kick-off. */
  shirtNumbers: Record<string, number> | null | undefined;
  /** The coach has stopped the match: what he sets now takes effect when play resumes. */
  paused?: boolean;
}) {
  const t = useT();
  const { players, bench, departed, made, orders, budget, offPlayer, onPlayer } = state;

  if (!state.side) return <Txt tone="ash">{t('substitutions.notCoaching')}</Txt>;
  if (!state.hasBench) return <Notice>{t('substitutions.noBench')}</Notice>;

  const waiting = orders.filter((order) => order.status === 'waiting');
  const cameOn = new Map(made.map((record) => [record.onId, record]));
  const wentOff = new Map(made.map((record) => [record.offId, record]));
  // GT7: with nothing left to order, no row can be picked.
  const locked = !state.canPick || state.isSending;

  // GT7: why nothing more can be ordered, or when an order sent now is made.
  const limit = state.ended
    ? t('substitutions.ended')
    : budget.closed
      ? t('substitutions.windowsClosed', { count: budget.windowsAllowed })
      : budget.subsLeft <= 0
        ? waiting.length
          ? t('substitutions.noSubsLeftWaiting', { used: budget.subsUsed, waiting: waiting.length })
          : t('substitutions.noSubsLeft', { count: budget.subsAllowed })
        : budget.waitsForHalfTime
          ? t('substitutions.windowsWaitHalfTime', { count: budget.windowsAllowed })
          : null;

  return (
    <View>
      <View
        accessible
        accessibilityLabel={t('substitutions.countsA11y', {
          subs: budget.subsUsed,
          subsAllowed: budget.subsAllowed,
          windows: budget.windowsUsed,
          windowsAllowed: budget.windowsAllowed,
        })}
        style={styles.counts}
      >
        <View style={styles.count}>
          <Txt variant="h2">{`${budget.subsUsed}/${budget.subsAllowed}`}</Txt>
          <Txt variant="small" tone="ash">
            {t('substitutions.usedSubs')}
          </Txt>
        </View>
        <View style={styles.count}>
          <Txt variant="h2">{`${budget.windowsUsed}/${budget.windowsAllowed}`}</Txt>
          <Txt variant="small" tone="ash">
            {t('substitutions.usedWindows')}
          </Txt>
        </View>
      </View>
      {limit ? <Notice>{limit}</Notice> : null}

      <AssistantSwitch state={state} disabled={state.ended} paused={paused} />

      <Orders state={state} />

      <SectionTitle
        title={t('substitutions.onPitchTitle')}
        hint={state.canPick ? t('substitutions.onPitchHint') : undefined}
      />
      {players.map((player) => {
        const id = String(player.id);
        const position = displayPosition(player.position);
        const picked = offPlayer ? String(offPlayer.id) === id : false;
        const sentOff = player.card === 'red';
        const blocked = sentOff || locked;
        const arrival = cameOn.get(id);
        const queued = waiting.some((order) => order.offId === id);
        const number = shirtNumbers?.[id];
        const stamina =
          player.stamina === null || player.stamina === undefined
            ? ''
            : t('substitutions.factsStamina', { stamina: Math.round(Number(player.stamina)) });
        // With a substitute picked first, each slot says how well he fits it.
        const fit = onPlayer && !sentOff && !isKeeperSlot(player) && !isKeeperCard(onPlayer)
          ? substitutionFit(onPlayer, player.position)
          : null;
        const notes = [
          sentOff ? t('substitutions.sentOffNote') : player.card === 'yellow' ? t('substitutions.yellowNote') : '',
          arrival ? t('substitutions.cameOnNote', { minute: Math.floor(arrival.minute) }) : '',
          queued ? t('substitutions.queuedOffNote') : '',
        ].filter(Boolean);
        // GT8: the figure is the picked substitute's, so the line names him.
        const fitNote = fit !== null && onPlayer ? slotFitNote(onPlayer.name, fit) : '';
        const facts = [stamina, fitNote, ...notes].filter(Boolean).join(', ');
        return (
          <Pressable
            key={id}
            accessibilityRole="radio"
            accessibilityLabel={
              number
                ? t('substitutions.rowNumberedA11y', { name: player.name, number, position, facts })
                : t('substitutions.rowA11y', { name: player.name, position, facts })
            }
            accessibilityHint={blocked ? undefined : t('substitutions.pickOffHintA11y')}
            accessibilityState={{ checked: picked, disabled: blocked }}
            aria-checked={picked}
            aria-disabled={blocked}
            disabled={blocked}
            onPress={() => {
              hapticTap();
              state.pickOff(id);
            }}
            style={({ pressed }) => [styles.row, picked || pressed ? styles.rowPressed : null]}
          >
            <PickMark picked={picked} blocked={sentOff || !state.canPick} />
            <Txt variant="figure" tone={sentOff ? 'smoke' : 'ink'} numberOfLines={1} style={styles.position}>
              {position}
            </Txt>
            <View style={styles.who}>
              <View style={styles.nameLine}>
                {arrival ? (
                  <View accessibilityLabel={t('substitutions.comesOnA11y')}>
                    <Icon name="arrow-up-bold" size={16} tone="ok" />
                  </View>
                ) : null}
                <View style={styles.name}>
                  <NumberedName number={number} name={player.name} tone={sentOff ? 'smoke' : 'ink'} />
                </View>
                {player.card ? <Card card={player.card} /> : null}
              </View>
              {stamina ? (
                <Txt variant="small" tone="ash">
                  {stamina}
                </Txt>
              ) : null}
              {fitNote ? (
                <Txt variant="small" tone={fit !== null && fit >= GOOD_FIT ? 'ash' : 'smoke'}>
                  {fitNote}
                </Txt>
              ) : null}
              {notes.length ? (
                <Txt variant="small" tone={sentOff ? 'danger' : queued ? 'cyanInk' : 'ash'}>
                  {notes.join(', ')}
                </Txt>
              ) : null}
            </View>
          </Pressable>
        );
      })}

      <SectionTitle
        title={t('substitutions.benchTitle')}
        hint={bench.length && state.canPick ? t('substitutions.benchHint') : undefined}
      />
      {bench.length ? null : <Txt tone="ash">{t('substitutions.benchEmpty')}</Txt>}
      {bench.map((player) => {
        const position = displayPosition(player.position);
        const picked = onPlayer?.id === player.id;
        // RV4: with a slot picked, a substitute who may not take it says why and cannot be picked.
        const slot = offPlayer ? canTakeSlot(bench, player, offPlayer) : 'ok';
        const blocked = slot !== 'ok' || locked;
        const queued = waiting.some((order) => order.onId === player.id);
        const number = shirtNumbers?.[player.id];
        const fit = offPlayer && slot === 'ok' && !isKeeperSlot(offPlayer) ? substitutionFit(player, offPlayer.position) : null;
        const overall = player.ovr === null ? null : Math.round(player.ovr);
        const stamina = player.stamina === null ? null : Math.round(player.stamina);
        const figures =
          overall !== null && stamina !== null
            ? t('substitutions.factsOverallStamina', { overall, stamina })
            : overall !== null
              ? t('substitutions.factsOverall', { overall })
              : stamina !== null
                ? t('substitutions.factsStamina', { stamina })
                : '';
        const notes = [
          slot === 'keeper_only_in_goal' ? t('substitutions.keeperOnlyNote') : '',
          slot === 'keeper_required' ? t('substitutions.keeperNeededNote') : '',
          queued ? t('substitutions.queuedOnNote') : '',
        ].filter(Boolean);
        // GT8: his own fit, at the slot of the player picked to go off.
        const fitNote = fit !== null && offPlayer ? benchFitNote(displayPosition(offPlayer.position), fit) : '';
        const facts = [figures, fitNote, ...notes].filter(Boolean).join(', ');
        return (
          <Pressable
            key={player.id}
            accessibilityRole="radio"
            accessibilityLabel={
              number
                ? t('substitutions.rowNumberedA11y', { name: player.name, number, position, facts })
                : t('substitutions.rowA11y', { name: player.name, position, facts })
            }
            accessibilityHint={blocked ? undefined : t('substitutions.pickOnHintA11y')}
            accessibilityState={{ checked: picked, disabled: blocked }}
            aria-checked={picked}
            aria-disabled={blocked}
            disabled={blocked}
            onPress={() => {
              hapticTap();
              state.pickOn(player.id);
            }}
            style={({ pressed }) => [styles.row, picked || pressed ? styles.rowPressed : null]}
          >
            <PickMark picked={picked} blocked={slot !== 'ok' || !state.canPick} />
            <Txt variant="figure" tone={slot === 'ok' ? 'ink' : 'smoke'} numberOfLines={1} style={styles.position}>
              {position}
            </Txt>
            <View style={styles.who}>
              <NumberedName number={number} name={player.name} tone={slot === 'ok' ? 'ink' : 'smoke'} />
              {figures ? (
                <Txt variant="small" tone="ash">
                  {figures}
                </Txt>
              ) : null}
              {fitNote ? (
                <Txt variant="small" tone={fit !== null && fit >= GOOD_FIT ? 'ash' : 'smoke'}>
                  {fitNote}
                </Txt>
              ) : null}
              {notes.length ? (
                <Txt variant="small" tone={slot === 'ok' ? 'cyanInk' : 'ash'}>
                  {notes.join(', ')}
                </Txt>
              ) : null}
            </View>
          </Pressable>
        );
      })}

      {departed.length ? (
        <>
          <SectionTitle title={t('substitutions.departedTitle')} />
          {departed.map((player) => {
            const record = wentOff.get(player.id);
            const number = shirtNumbers?.[player.id];
            return (
              <View key={player.id} style={styles.row}>
                <View style={styles.mark} accessibilityLabel={t('substitutions.goesOffA11y')}>
                  <Icon name="arrow-down-bold" size={16} tone="danger" />
                </View>
                <Txt variant="figure" tone="smoke" numberOfLines={1} style={styles.position}>
                  {/* RV6: the slot he left is on the pitch still, with the position the frames give it. */}
                  {displayPosition(players.find((mate) => mate.role === player.role)?.position ?? player.role)}
                </Txt>
                <View style={styles.who}>
                  <View style={styles.nameLine}>
                    <View style={styles.name}>
                      <NumberedName number={number} name={player.name} tone="ash" />
                    </View>
                    {player.card ? <Card card={player.card} /> : null}
                  </View>
                  <Txt variant="small" tone="ash">
                    {t('substitutions.wentOffNote', {
                      minute: Math.floor(record?.minute ?? player.offSecond / 60),
                    })}
                  </Txt>
                </View>
              </View>
            );
          })}
        </>
      ) : null}

      <Txt variant="small" tone="ash" style={styles.note}>
        {t('substitutions.rulesNote', { subs: budget.subsAllowed, windows: budget.windowsAllowed })}
      </Txt>
    </View>
  );
}

/** GT2 / GT7 / GT8: the pair in words, what the coach should know before he sends it, and the button. */
export function MatchSubstitutionFooter({ state, onClose }: { state: MatchSubstitutionsState; onClose: () => void }) {
  const t = useT();
  const { offPlayer, onPlayer, issue, budget, outcome } = state;

  // Nothing to send in this match: the footer only closes the sheet.
  if (!state.side || !state.hasBench) {
    return <Button label={t('common.close')} variant="quiet" full onPress={onClose} />;
  }

  const pairNames = offPlayer && onPlayer ? { off: offPlayer.name, on: onPlayer.name } : null;
  const prompt = pairNames
    ? t('substitutions.orderPair', pairNames)
    : offPlayer
      ? t('substitutions.pickOn', { off: offPlayer.name })
      : onPlayer
        ? t('substitutions.pickOff', { on: onPlayer.name })
        : t('substitutions.pickBoth');

  const warnings: string[] = [];
  if (offPlayer && onPlayer && !issue) {
    const inGoal = isKeeperSlot(offPlayer);
    if (inGoal && !isKeeperCard(onPlayer)) {
      warnings.push(t('substitutions.warnOutfieldInGoal', { name: onPlayer.name }));
    } else if (!inGoal) {
      const fit = substitutionFit(onPlayer, offPlayer.position);
      if (fit < GOOD_FIT) {
        warnings.push(
          t('substitutions.warnOutOfPosition', {
            name: onPlayer.name,
            position: displayPosition(offPlayer.position),
            fit,
          }),
        );
      }
    }
    if (offPlayer.card === 'yellow') warnings.push(t('substitutions.warnYellow', { name: offPlayer.name }));
    if (state.replaces) warnings.push(t('substitutions.warnReplaces'));
  }

  const halfTime = budget.waitsForHalfTime;
  const said = (
    <>
      {outcome?.kind === 'sent' ? (
        <Notice tone="ok">
          {t(outcome.halfTime ? 'substitutions.sentHalfTime' : 'substitutions.sent', {
            off: outcome.off,
            on: outcome.on,
          })}
        </Notice>
      ) : null}
      {outcome?.kind === 'cancelled' ? <Notice tone="ok">{t('substitutions.orderCancelled')}</Notice> : null}
      {outcome?.kind === 'refused' ? <Notice tone="error">{describeRefusal(outcome.refusal)}</Notice> : null}
    </>
  );

  // GT7: nothing more can be ordered. The notice at the top of the tab says why; the footer asks for no pair.
  if (!state.canPick) {
    return (
      <View style={styles.footer}>
        {said}
        <Button label={t('common.close')} variant="quiet" full onPress={onClose} />
      </View>
    );
  }

  return (
    <View style={styles.footer}>
      {said}
      <Txt variant={pairNames ? 'bodyStrong' : 'small'} tone={pairNames ? 'ink' : 'ash'}>
        {prompt}
      </Txt>
      {issue ? <Notice tone="error">{describeRefusal({ reason: issue })}</Notice> : null}
      {warnings.map((warning) => (
        <Notice key={warning} tone="gold">
          {warning}
        </Notice>
      ))}
      <Button
        label={
          state.isSending
            ? t('substitutions.sending')
            : t(halfTime ? 'substitutions.sendHalfTime' : 'substitutions.send')
        }
        full
        disabled={!state.canSend}
        onPress={() => void state.send()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  counts: { flexDirection: 'row', gap: space.lg, paddingTop: space.md, paddingBottom: space.sm },
  count: { flex: 1 },
  sectionTitle: { paddingTop: space.xl, paddingBottom: space.sm, gap: 2 },
  note: { paddingTop: space.md },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 56,
    paddingVertical: space.sm,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  rowPressed: { backgroundColor: color.mist },
  orderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 56,
    paddingVertical: space.sm,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  madeToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 48,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  // Nothing waits: the row stands by itself under the switch.
  madeToggleFirst: { marginTop: space.md, borderTopWidth: 0 },
  madeRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 32, paddingVertical: space.xs },
  madeMinute: { width: 28 },
  mark: { width: 28, alignItems: 'center' },
  position: { width: 40 },
  who: { flex: 1, gap: 2 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  name: { flex: 1 },
  card: { width: 9, height: 13, borderRadius: 2 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 56,
    marginTop: space.md,
    paddingVertical: space.sm,
    borderTopWidth: 1,
    borderTopColor: color.line,
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  track: {
    width: 46,
    height: 26,
    padding: 3,
    borderRadius: radius.sm,
    backgroundColor: color.line,
    flexDirection: 'row',
    justifyContent: 'flex-start',
  },
  trackOn: { backgroundColor: color.ink },
  trackEnd: { justifyContent: 'flex-end' },
  thumb: { width: 20, height: 20, borderRadius: 2, backgroundColor: color.white },
  footer: { gap: space.sm },
});
