import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useAllocateStats } from '@/hooks/usePlayerCards';
import { useT } from '@/i18n';
import { ENGINE_STAT_LABELS } from '@/lib/playerProgress';
import { color, radius, space } from '@/theme';
import { Tut, useTutMark } from '@/tutorial/targets';
import type { UpgradeStat, UserPlayerCard } from '@/types';
import { Button, hapticSuccess, hapticTap, Icon, Notice, Sheet, Txt, type IconName } from '@/ui';
import { positionLabels } from './playerDisplay';

/** Points the manager is about to spend, per engine stat. */
type Draft = Record<string, number>;

type StepButtonProps = {
  icon: IconName;
  label: string;
  disabled: boolean;
  onStep: () => void;
};

/** One point per press; keep holding to run through the values. */
function StepButton({ icon, label, disabled, onStep }: StepButtonProps) {
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const stepRef = useRef(onStep);

  useEffect(() => {
    stepRef.current = onStep;
  }, [onStep]);

  useEffect(
    () => () => {
      if (timer.current) clearInterval(timer.current);
    },
    [],
  );

  useEffect(() => {
    if (disabled && timer.current) {
      clearInterval(timer.current);
      timer.current = null;
    }
  }, [disabled]);

  function stop() {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      delayLongPress={320}
      onPress={() => {
        hapticTap();
        onStep();
      }}
      onLongPress={() => {
        stop();
        hapticTap();
        timer.current = setInterval(() => stepRef.current(), 70);
      }}
      onPressOut={stop}
      style={({ pressed }) => [styles.step, pressed ? styles.stepPressed : null]}
    >
      <Icon name={icon} size={20} tone={disabled ? 'smoke' : 'ink'} />
    </Pressable>
  );
}

type AllocateSheetProps = {
  card: UserPlayerCard;
  visible: boolean;
  onClose: () => void;
  /** Called with the result line after the server accepted the change. */
  onApplied: (message: string) => void;
};

/** Tells the guided tour that some points are placed and can be applied. */
function ReadyMark() {
  useTutMark('allocate-ready');
  return null;
}

/**
 * logic.md 5.8 G7–G9: spending free points on stats, by hand or with "Tự động".
 * Mount it with a new `key` each time it opens: the draft starts empty.
 */
export function AllocateSheet({ card, visible, onClose, onApplied }: AllocateSheetProps) {
  const t = useT();
  const allocate = useAllocateStats();
  const [draft, setDraft] = useState<Draft>({});
  const [error, setError] = useState('');

  const stats = card.upgradeStats ?? [];
  const freePoints = Number(card.currentPoints ?? 0);
  const spent = Object.values(draft).reduce((sum, value) => sum + value, 0);
  const left = freePoints - spent;
  const canSubmit = spent > 0 && left >= 0;
  const groups = [
    {
      title: t('players.allocate.groupMain', { position: positionLabels(card)[0] ?? '' }),
      items: stats.filter((stat) => stat.main),
    },
    { title: t('players.allocate.groupOther'), items: stats.filter((stat) => !stat.main) },
  ].filter((group) => group.items.length > 0);

  function step(stat: UpgradeStat, by: number) {
    setDraft((prev) => {
      const now = prev[stat.key] ?? 0;
      const used = Object.values(prev).reduce((sum, value) => sum + value, 0);
      const next = Math.max(0, Math.min(stat.room, now + freePoints - used, now + by));
      return { ...prev, [stat.key]: next };
    });
  }

  async function submit() {
    if (!canSubmit) return;
    setError('');
    try {
      await allocate.mutateAsync({ playerId: card.userPlayerId, spend: draft });
      hapticSuccess();
      onApplied(t('players.allocate.appliedUsed', { count: spent }));
      onClose();
    } catch (err) {
      setError(t('players.allocate.errorFailed', { message: (err as Error).message }));
    }
  }

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      tall
      tutMarks={['allocate-sheet']}
      title={t('players.allocate.title')}
      hint={
        freePoints > 0
          ? t('players.allocate.hint', { name: card.name, count: freePoints })
          : t('players.allocate.noPoints')
      }
      footer={
        <View style={styles.footer}>
          {canSubmit ? <ReadyMark /> : null}
          <View style={styles.sums}>
            <View style={styles.sum}>
              <Txt variant="small" tone="ash">
                {t('players.allocate.pointsToUse')}
              </Txt>
              <Txt variant="figure" tone={spent > 0 ? 'ok' : 'ash'}>
                {spent}
              </Txt>
            </View>
            <View style={[styles.sum, styles.sumRight]}>
              <Txt variant="small" tone="ash">
                {t('players.allocate.pointsLeftAfter')}
              </Txt>
              <Txt variant="figure">{left}</Txt>
            </View>
          </View>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <View style={styles.actions}>
            <Tut id="allocate-auto">
              <Button
                label={t('players.allocate.auto')}
                variant="quiet"
                size="lg"
                accessibilityLabel={t('players.allocate.autoA11y')}
                disabled={freePoints <= 0 || allocate.isPending}
                onPress={() => {
                  setDraft({ ...(card.autoSpread ?? {}) });
                  setError('');
                }}
              />
            </Tut>
            <Tut id="allocate-apply" style={styles.grow}>
              <Button
                label={t('players.allocate.apply')}
                size="lg"
                full
                disabled={!canSubmit}
                loading={allocate.isPending}
                onPress={submit}
              />
            </Tut>
          </View>
        </View>
      }
    >
      {spent > 0 ? (
        <Button
          label={t('players.allocate.undo')}
          variant="quiet"
          size="sm"
          disabled={allocate.isPending}
          onPress={() => {
            setDraft({});
            setError('');
          }}
          style={styles.undo}
        />
      ) : null}

      {groups.map((group) => (
        <View key={group.title}>
          <Txt variant="h3" style={styles.groupTitle}>
            {group.title}
          </Txt>
          {group.items.map((stat) => {
            const change = draft[stat.key] ?? 0;
            const value = stat.value + change;
            const label = ENGINE_STAT_LABELS[stat.key] ?? stat.key;
            return (
              <View key={stat.key} style={styles.row}>
                <View style={styles.rowText}>
                  <Txt variant="smallStrong" numberOfLines={2}>
                    {label}
                  </Txt>
                  <Txt variant="micro" tone="smoke" numberOfLines={1}>
                    {stat.room > change
                      ? t('players.allocate.addedAndRoom', { added: stat.added + change, room: stat.room - change })
                      : t('players.allocate.full', { added: stat.added + change })}
                  </Txt>
                </View>
                <StepButton
                  icon="minus"
                  label={t('players.allocate.decreaseA11y', { label })}
                  disabled={change <= 0}
                  onStep={() => step(stat, -1)}
                />
                <View
                  accessible
                  accessibilityLabel={
                    change > 0 ? t('players.allocate.valueChangedA11y', { label, value, change }) : `${label} ${value}`
                  }
                  style={styles.value}
                >
                  <Txt variant="figure">{value}</Txt>
                  <Txt variant="micro" tone="ok">
                    {change > 0 ? `+${change}` : ' '}
                  </Txt>
                </View>
                <StepButton
                  icon="plus"
                  label={t('players.allocate.increaseA11y', { label })}
                  disabled={left <= 0 || change >= stat.room}
                  onStep={() => step(stat, 1)}
                />
              </View>
            );
          })}
        </View>
      ))}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  groupTitle: { paddingTop: space.sm, paddingBottom: space.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 56,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  rowText: { flex: 1, gap: 1 },
  value: { width: 44, alignItems: 'center' },
  step: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
    backgroundColor: color.fog,
  },
  stepPressed: { backgroundColor: color.line },
  footer: { gap: space.md },
  sums: { flexDirection: 'row' },
  sum: { flex: 1, gap: 2 },
  sumRight: { borderLeftWidth: 1, borderLeftColor: color.line, paddingLeft: space.lg },
  actions: { flexDirection: 'row', gap: space.md },
  grow: { flex: 1 },
  undo: { alignSelf: 'flex-start' },
});
