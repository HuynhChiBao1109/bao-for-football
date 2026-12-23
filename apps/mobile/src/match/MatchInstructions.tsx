/**
 * logic.md 7.8 IU5 / PI9: player instructions during a match. The "Cá nhân"
 * tab of the tactics sheet lists the eleven on the pitch with what each
 * carries; a tap opens the same instruction sheet as the lineup screen, with
 * the opponents on the pitch as marking targets. "Áp dụng ngay" sends one
 * order for that player; it works from the next simulation tick and changes
 * nothing of the team's saved instructions.
 */
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { InstructionSheet } from '@/components/instructions/InstructionSheet';
import { useAuth } from '@/hooks/useAuth';
import { useUpdateMatchInstructions } from '@/hooks/useMatch';
import { useT } from '@/i18n';
import { displayPosition } from '@/lib/formations';
import {
  carriedAfterOrder,
  listMarkingPairs,
  listMarkOpponents,
  normalizeMatchInstructions,
  resolveMarkedOpponentId,
  type MatchMarkOpponent,
} from '@/lib/matchMarking';
import {
  checkInstructionChange,
  cleanPlayerInstructions,
  describeInstructionIssue,
  getInstructionGroup,
  getInstructionOption,
  markTargetKey,
  MATCH_INSTRUCTION_COOLDOWN_TICKS,
  PLAYER_INSTRUCTION_GROUP_KEYS,
  sameInstructions,
  type PlayerInstructions,
  type ResolvedPlayerInstructions,
  type TeamPlayerInstructions,
} from '@/lib/playerInstructions';
import { color, space } from '@/theme';
import type { MatchPitchPlayer, MatchSnapshot, MatchState } from '@/types';
import { Button, hapticSuccess, hapticTap, hapticWarning, Icon, Notice, Txt } from '@/ui';
import type { MatchMarking } from './MarkingLines';

/** An accepted order the match has not answered back yet. */
type AcceptedOrder = {
  instructions: PlayerInstructions | null;
  /** The frame it works from (or a later one); the frame on screen then, plus one, when the server did not say. */
  fromFrameId: number;
  /** The run of the match it was sent in: a restarted match starts without it. */
  runId: string | null;
};

/** After this many frames the match's own answer is taken, whatever it says. */
const SETTLE_FRAMES = 8;

const NO_PLAYERS: MatchPitchPlayer[] = [];

function frameIdOf(snapshot: MatchSnapshot | null | undefined) {
  return Number(snapshot?.frameId ?? snapshot?.tick ?? -1);
}

/**
 * What the coach's side carries in this match, for the list, the sheet and the
 * lines on the pitch. An order the server accepted shows at once; the match is
 * asked again once its frame has been played, and its answer replaces it.
 */
export function useMatchInstructions({
  matchId,
  match,
  snapshot,
  side,
}: {
  matchId: string | undefined;
  match: MatchState | undefined;
  /** The engine frame on screen. */
  snapshot: MatchSnapshot | null;
  /** The side the user coaches; null when he owns neither team. */
  side: 'home' | 'away' | null;
}) {
  const { token } = useAuth();
  const queryClient = useQueryClient();
  const update = useUpdateMatchInstructions(matchId);
  const [accepted, setAccepted] = useState<Record<string, AcceptedOrder>>({});
  const askedAtFrame = useRef(-1);

  const frameId = frameIdOf(snapshot);
  const runId = snapshot?.simulationRunId ?? match?.simulationRunId ?? null;
  const players = side ? ((side === 'home' ? snapshot?.homePlayers : snapshot?.awayPlayers) ?? NO_PLAYERS) : NO_PLAYERS;
  const theirPlayers = side
    ? ((side === 'home' ? snapshot?.awayPlayers : snapshot?.homePlayers) ?? NO_PLAYERS)
    : NO_PLAYERS;
  const theirLineup = side === 'home' ? match?.awayLineup : match?.homeLineup;

  const answered = useMemo(() => normalizeMatchInstructions(match?.instructions), [match?.instructions]);

  // Ten players read from the frame: cheap enough to do again with each engine frame.
  const opponents = listMarkOpponents(theirPlayers, theirLineup);

  const carried = useMemo(() => {
    const merged: Record<string, ResolvedPlayerInstructions> = { ...answered };
    for (const [id, order] of Object.entries(accepted)) {
      if (order.runId !== runId) continue;
      const next = carriedAfterOrder(answered[id], order.instructions);
      if (next) merged[id] = next;
      else delete merged[id];
    }
    return merged;
  }, [accepted, answered, runId]);

  // Once the frame of an order has been played, ask the match what the player carries.
  useEffect(() => {
    const ids = Object.keys(accepted);
    if (!ids.length) return;
    const settled = ids.filter(
      (id) =>
        accepted[id].runId !== runId ||
        (frameId >= accepted[id].fromFrameId &&
          (sameInstructions(answered[id], accepted[id].instructions) ||
            frameId >= accepted[id].fromFrameId + SETTLE_FRAMES)),
    );
    if (settled.length) {
      setAccepted((previous) => {
        const next = { ...previous };
        settled.forEach((id) => delete next[id]);
        return next;
      });
      return;
    }
    const due = ids.some((id) => frameId >= accepted[id].fromFrameId);
    if (due && frameId >= askedAtFrame.current + 2) {
      askedAtFrame.current = frameId;
      void queryClient.invalidateQueries({ queryKey: ['match', token, matchId] });
    }
  }, [accepted, answered, frameId, matchId, queryClient, runId, token]);

  const pendingKey = Object.keys(accepted)
    .filter((id) => frameId < accepted[id].fromFrameId)
    .sort()
    .join(',');
  const pendingIds = useMemo(() => new Set(pendingKey ? pendingKey.split(',') : []), [pendingKey]);

  // The pitch draws on every animation frame: it gets a new value only when a pair changes.
  const pairsKey = listMarkingPairs(carried, players, opponents)
    .map((pair) => `${pair.markerId}>${pair.targetId}`)
    .join(',');
  const marking = useMemo<MatchMarking | null>(() => {
    if (!side || !pairsKey) return null;
    const pairs = pairsKey.split(',').map((entry) => {
      const [markerId, targetId] = entry.split('>');
      return { markerId, targetId };
    });
    return { side, pairs };
  }, [pairsKey, side]);

  /** PI9: sends the order. Resolves when the server accepted it; a refusal is thrown with its reason. */
  async function apply(userPlayerId: number, instructions: PlayerInstructions | null) {
    const receipt = await update.mutateAsync({ userPlayerId, instructions });
    setAccepted((previous) => ({
      ...previous,
      [String(userPlayerId)]: { instructions, fromFrameId: receipt.acceptedFrameId ?? frameId + 1, runId },
    }));
  }

  return { players, opponents, carried, pendingIds, marking, apply, isApplying: update.isPending };
}

export type MatchInstructionsState = ReturnType<typeof useMatchInstructions>;

/** What a player carries, in a few words: the names of his choices, a man order with the opponent it follows. */
function summaryOf(
  carried: ResolvedPlayerInstructions | undefined,
  opponents: readonly MatchMarkOpponent[],
  marks: (name: string) => string,
) {
  if (!carried) return '';
  const parts: string[] = [];
  for (const key of PLAYER_INSTRUCTION_GROUP_KEYS) {
    const group = getInstructionGroup(key);
    const option = group ? getInstructionOption(group, carried[key]) : null;
    if (!option) continue;
    if (key === 'marking' && option.value === 'man') {
      const targetId = resolveMarkedOpponentId(carried, opponents);
      const target = opponents.find((opponent) => opponent.id === targetId);
      parts.push(target ? marks(target.name) : option.label);
    } else {
      parts.push(option.label);
    }
  }
  return parts.join(', ');
}

/** IU5: the eleven on the pitch, each with the instructions he carries now. */
export function MatchInstructionList({
  state,
  onOpen,
}: {
  state: MatchInstructionsState;
  onOpen: (player: MatchPitchPlayer) => void;
}) {
  const t = useT();
  const { players, opponents, carried, pendingIds } = state;

  if (!players.length) {
    return <Txt tone="ash">{t('instructions.matchListEmpty')}</Txt>;
  }

  return (
    <View>
      <Txt variant="small" tone="ash" style={styles.listHint}>
        {t('instructions.matchListHint')}
      </Txt>
      {players.map((player) => {
        const id = String(player.id);
        const position = displayPosition(player.position);
        const summary = summaryOf(carried[id], opponents, (name) => t('instructions.matchMarks', { name }));
        return (
          <Pressable
            key={id}
            accessibilityRole="button"
            accessibilityLabel={t('instructions.matchRowA11y', { name: player.name, position })}
            onPress={() => {
              hapticTap();
              onOpen(player);
            }}
            style={({ pressed }) => [styles.row, pressed ? styles.rowPressed : null]}
          >
            <Txt variant="h3" numberOfLines={1} style={styles.rowPosition}>
              {position}
            </Txt>
            <View style={styles.rowWho}>
              <Txt variant="title" numberOfLines={1}>
                {player.name}
              </Txt>
              <Txt variant="small" tone={summary ? 'ink' : 'ash'} numberOfLines={2}>
                {summary || t('instructions.default')}
              </Txt>
              {pendingIds.has(id) ? (
                <Txt variant="small" tone="cyanInk">
                  {t('instructions.matchPending')}
                </Txt>
              ) : null}
            </View>
            <Icon name="chevron-right" size={20} tone="smoke" />
          </Pressable>
        );
      })}
    </View>
  );
}

type Outcome = { kind: 'applied' } | { kind: 'refused'; status: number | undefined; message: string } | null;

/**
 * IU5: one player's instructions in the match. The choices are a draft until
 * "Áp dụng ngay"; what the server refuses is shown with its own reason.
 */
export function MatchInstructionEditor({
  visible,
  onClose,
  player,
  state,
  disabled,
}: {
  visible: boolean;
  onClose: () => void;
  player: MatchPitchPlayer;
  state: MatchInstructionsState;
  /** The match is over: nothing can be sent. */
  disabled: boolean;
}) {
  const t = useT();
  const id = String(player.id);
  const carriedNow = state.carried[id];
  const current = useMemo(() => cleanPlayerInstructions(carriedNow), [carriedNow]);
  const [draft, setDraft] = useState<PlayerInstructions | null>(current);
  // A fact, not its sentence: the notice is worded when it is shown.
  const [outcome, setOutcome] = useState<Outcome>(null);

  const changed = !sameInstructions(draft, current);
  const draftTarget = draft?.markTarget;
  const currentTarget = current?.markTarget;
  // The opponent the server found stays the answer for as long as the target is the one it was found for.
  const sameTarget =
    draftTarget !== undefined &&
    currentTarget !== undefined &&
    markTargetKey(draftTarget) === markTargetKey(currentTarget);
  const resolvedTargetId = sameTarget ? resolveMarkedOpponentId(carriedNow, state.opponents) : null;

  /** PI10 over the players on the pitch, before the server says it. */
  function check(next: PlayerInstructions | null) {
    const team: TeamPlayerInstructions = {};
    for (const [key, item] of Object.entries(state.carried)) {
      const cleaned = cleanPlayerInstructions(item);
      if (cleaned) team[key] = cleaned;
    }
    const onPitch = state.players.map((mate) => String(mate.id));
    const issue = checkInstructionChange(team, id, next, onPitch);
    return issue ? describeInstructionIssue(issue) : null;
  }

  async function send() {
    setOutcome(null);
    try {
      await state.apply(Number(player.id), draft);
      hapticSuccess();
      setOutcome({ kind: 'applied' });
    } catch (cause) {
      hapticWarning();
      const error = cause as Error & { status?: number };
      setOutcome({ kind: 'refused', status: error?.status, message: error?.message ?? '' });
    }
  }

  return (
    <InstructionSheet
      visible={visible}
      onClose={onClose}
      playerId={id}
      name={player.name}
      position={player.position}
      value={draft}
      onChange={(next) => {
        setDraft(next);
        setOutcome(null);
      }}
      check={check}
      opponents={state.opponents}
      resolvedTargetId={resolvedTargetId}
      disabled={state.isApplying}
      footer={
        <View style={styles.footer}>
          {outcome?.kind === 'applied' ? <Notice tone="ok">{t('instructions.applied')}</Notice> : null}
          {outcome?.kind === 'refused' ? (
            <Notice tone="error">
              {/* The rate limit is the one refusal the server words in English: the app says it itself. */}
              {outcome.status === 429 || !outcome.message
                ? t('instructions.rateLimited', { ticks: MATCH_INSTRUCTION_COOLDOWN_TICKS })
                : outcome.message}
            </Notice>
          ) : null}
          <View style={styles.actions}>
            <Button label={t('common.close')} variant="quiet" full style={styles.action} onPress={onClose} />
            <Button
              label={state.isApplying ? t('instructions.applying') : t('instructions.applyNow')}
              full
              style={styles.action}
              disabled={state.isApplying || disabled || !changed}
              onPress={() => void send()}
            />
          </View>
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  listHint: { paddingBottom: space.md },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 56,
    paddingVertical: space.sm,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  rowPressed: { backgroundColor: color.mist },
  rowPosition: { width: 50 },
  rowWho: { flex: 1, gap: 2 },
  footer: { gap: space.sm },
  actions: { flexDirection: 'row', gap: space.sm },
  action: { flex: 1 },
});
