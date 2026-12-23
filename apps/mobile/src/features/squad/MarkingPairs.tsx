/**
 * logic.md 7.8 IU4: before a match, who marks whom. One row per man-marking
 * order of the saved XI, in lineup order, with its target as it is written
 * (their star, one of their positions) and whether the limits of PI10 leave
 * it on. A tap changes the target and saves it at once.
 *
 * The opponent's lineup is not known before kick-off, so a target cannot be a
 * named player here: that is done in the match (IU5).
 */
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { MarkTargetPicker } from '@/components/instructions/InstructionControls';
import { useSaveInstructions } from '@/hooks/useTactics';
import { useT } from '@/i18n';
import { displayPosition } from '@/lib/formations';
import {
  checkInstructionChange,
  describeInstructionIssue,
  describeMarkTarget,
  listManOrders,
  PLAYER_INSTRUCTION_LIMITS,
  withInstruction,
  type ManOrder,
  type MarkTarget,
  type TeamPlayerInstructions,
} from '@/lib/playerInstructions';
import { color, space } from '@/theme';
import { hapticSuccess, hapticTap, hapticWarning, Icon, Notice, Sheet, Txt } from '@/ui';

export type MarkingStarter = { userPlayerId: number; position: string; name: string };

type MarkingPairsProps = {
  /** "team-<id>", as the tactics are saved. */
  teamId: string;
  /** The saved formation: it goes back with the save, which would reset it otherwise. */
  formation: string;
  /** The saved XI in lineup order, each with the position of his slot. */
  starters: readonly MarkingStarter[];
  instructions: TeamPlayerInstructions | undefined;
};

export function MarkingPairs({ teamId, formation, starters, instructions }: MarkingPairsProps) {
  const t = useT();
  const save = useSaveInstructions();
  const [editingId, setEditingId] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const orders = useMemo(() => listManOrders(starters, instructions), [instructions, starters]);
  const nameOf = (userPlayerId: number) =>
    starters.find((starter) => starter.userPlayerId === userPlayerId)?.name ?? '';
  const editing = orders.find((order) => order.userPlayerId === editingId) ?? null;

  if (!orders.length) return null;

  function offNote(order: ManOrder) {
    if (order.state === 'notApplied') {
      return t('instructions.inactiveTitle', { position: displayPosition(order.position) });
    }
    if (order.state === 'overLimit') {
      return t('instructions.pairOffLimit', { max: PLAYER_INSTRUCTION_LIMITS.maxManOrders });
    }
    if (order.state === 'targetFull') {
      return t('instructions.pairOffTargetFull', { max: PLAYER_INSTRUCTION_LIMITS.maxMarkersPerTarget });
    }
    return '';
  }

  async function pick(order: ManOrder, target: MarkTarget) {
    const next = withInstruction(instructions?.[String(order.userPlayerId)], 'marking', 'man', target);
    // PI10: said here before the server would refuse the save for it.
    const issue = checkInstructionChange(
      instructions,
      order.userPlayerId,
      next,
      starters.map((starter) => starter.userPlayerId),
    );
    if (issue) {
      hapticWarning();
      setResult({ tone: 'error', text: describeInstructionIssue(issue) });
      return;
    }
    hapticTap();
    setResult(null);
    try {
      await save.mutateAsync({ teamId, formation, instructions: { [String(order.userPlayerId)]: next } });
      hapticSuccess();
      setResult({ tone: 'ok', text: t('instructions.pairSaved') });
    } catch (cause) {
      // The server's reason, as it comes.
      hapticWarning();
      setResult({ tone: 'error', text: (cause as Error)?.message || t('squad.errorSaveFailed') });
    }
  }

  return (
    <View style={styles.root}>
      <View style={styles.head}>
        <Txt variant="h3" accessibilityRole="header">
          {t('instructions.pairsTitle')}
        </Txt>
        <Txt variant="small" tone="ash">
          {t('instructions.pairsHint')}
        </Txt>
      </View>
      {orders.map((order) => {
        const name = nameOf(order.userPlayerId);
        const off = offNote(order);
        return (
          <Pressable
            key={order.userPlayerId}
            accessibilityRole="button"
            accessibilityLabel={t('instructions.pairChangeA11y', { name })}
            onPress={() => {
              hapticTap();
              setResult(null);
              setEditingId(order.userPlayerId);
              setOpen(true);
            }}
            style={({ pressed }) => [styles.row, pressed ? styles.rowPressed : null]}
          >
            <Txt variant="h3" numberOfLines={1} style={styles.rowPosition}>
              {displayPosition(order.position)}
            </Txt>
            <View style={styles.rowWho}>
              <Txt variant="title" numberOfLines={1}>
                {name}
              </Txt>
              <Txt variant="small" tone="ash">
                {t('instructions.pairTarget', { target: describeMarkTarget(order.target) })}
              </Txt>
              {off ? (
                <Txt variant="small" tone="danger">
                  {off}
                </Txt>
              ) : null}
            </View>
            <Icon name="chevron-right" size={20} tone="smoke" />
          </Pressable>
        );
      })}

      {editing ? (
        <Sheet
          visible={open}
          onClose={() => setOpen(false)}
          title={t('instructions.pairSheetTitle', { name: nameOf(editing.userPlayerId) })}
          hint={t('instructions.pairSheetHint', { position: displayPosition(editing.position) })}
        >
          <MarkTargetPicker
            position={editing.position}
            current={editing.target}
            disabled={save.isPending}
            onPick={(target) => void pick(editing, target)}
          />
          {save.isPending ? (
            <Notice>{t('instructions.pairSaving')}</Notice>
          ) : result ? (
            <Notice tone={result.tone}>{result.text}</Notice>
          ) : null}
        </Sheet>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { paddingTop: space.lg },
  head: {
    gap: 2,
    paddingHorizontal: space.xl,
    paddingBottom: space.sm,
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 56,
    paddingHorizontal: space.xl,
    paddingVertical: space.sm,
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  rowPressed: { backgroundColor: color.mist },
  rowPosition: { width: 50 },
  rowWho: { flex: 1, gap: 2 },
});
