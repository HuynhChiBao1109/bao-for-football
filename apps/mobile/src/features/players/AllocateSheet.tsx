import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useAllocateStats } from '@/hooks/usePlayerCards';
import { useT, type TFunction } from '@/i18n';
import type { ApiError } from '@/lib/apiClient';
import { DEFAULT_STATS, STAT_KEYS, type StatKey } from '@/lib/constants';
import { color, radius, space } from '@/theme';
import type { UserPlayerCard } from '@/types';
import { Button, hapticSuccess, hapticTap, Icon, Notice, Sheet, Txt, type IconName } from '@/ui';
import { ALLOCATE_GROUPS, STAT_LABELS } from './playerDisplay';

type Stats = Record<StatKey, number>;

function buildTargetStats(card: UserPlayerCard): Stats {
  if (!card.totalStats) return { ...DEFAULT_STATS };
  return STAT_KEYS.reduce((acc, key) => ({ ...acc, [key]: Number(card.totalStats[key] ?? 0) }), {} as Stats);
}

/** What the server receives: target minus the current total, per stat. */
function buildDelta(card: UserPlayerCard, target: Stats): Stats {
  return STAT_KEYS.reduce(
    (acc, key) => ({ ...acc, [key]: Number(target[key] ?? 0) - Number(card.totalStats[key] ?? 0) }),
    {} as Stats,
  );
}

/**
 * The web rule (PlayersPage.clampValue): a stat never goes below its base
 * value, and never higher than the free points left by the other stats allow.
 */
function clampValue(card: UserPlayerCard, target: Stats, key: StatKey, next: number): number {
  const intVal = Math.trunc(Number(next) || 0);
  const deltaWithoutKey = STAT_KEYS.reduce((sum, other) => {
    if (other === key) return sum;
    return sum + (Number(target[other] ?? 0) - Number(card.totalStats[other] ?? 0));
  }, 0);
  const minVal = Number(card.baseStats[key] ?? 0);
  const maxVal = Number(card.totalStats[key] ?? 0) + Number(card.currentPoints ?? 0) - deltaWithoutKey;
  return Math.min(maxVal, Math.max(minVal, intVal));
}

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

function failureText(error: ApiError, t: TFunction) {
  if (error.status === 404) return t('players.allocate.errorNotSupported');
  return t('players.allocate.errorFailed', { message: error.message });
}

type AllocateSheetProps = {
  card: UserPlayerCard;
  visible: boolean;
  onClose: () => void;
  /** Called with the result line after the server accepted the change. */
  onApplied: (message: string) => void;
};

/**
 * Spending free points on stats. Mount it with a new `key` each time it opens:
 * the draft starts from the card as it is at that moment.
 */
export function AllocateSheet({ card, visible, onClose, onApplied }: AllocateSheetProps) {
  const t = useT();
  const allocate = useAllocateStats();
  const [target, setTarget] = useState<Stats>(() => buildTargetStats(card));
  const [error, setError] = useState('');

  const delta = useMemo(() => buildDelta(card, target), [card, target]);
  const spendPoints = STAT_KEYS.reduce((sum, key) => sum + Number(delta[key] ?? 0), 0);
  const freePoints = Number(card.currentPoints ?? 0);
  const projectedPoints = freePoints - spendPoints;
  const hasNegativeBonus = STAT_KEYS.some(
    (key) => Number(card.bonusStats[key] ?? 0) + Number(delta[key] ?? 0) < 0,
  );
  const changed = STAT_KEYS.some((key) => delta[key] !== 0);
  const canSubmit = spendPoints !== 0 && !hasNegativeBonus && projectedPoints >= 0;
  const nothingToMove =
    freePoints <= 0 && STAT_KEYS.every((key) => Number(card.totalStats[key] ?? 0) <= Number(card.baseStats[key] ?? 0));

  function step(key: StatKey, by: number) {
    setTarget((prev) => ({ ...prev, [key]: clampValue(card, prev, key, Number(prev[key] ?? 0) + by) }));
  }

  async function submit() {
    if (!canSubmit) return;
    setError('');
    try {
      await allocate.mutateAsync({ playerId: card.userPlayerId, delta });
      hapticSuccess();
      onApplied(
        spendPoints >= 0
          ? t('players.allocate.appliedUsed', { count: spendPoints })
          : t('players.allocate.appliedRefunded', { count: Math.abs(spendPoints) }),
      );
      onClose();
    } catch (err) {
      setError(failureText(err as ApiError, t));
    }
  }

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      tall
      title={t('players.allocate.title')}
      hint={t('players.allocate.hint', { name: card.name, count: freePoints })}
      footer={
        <View style={styles.footer}>
          <View style={styles.sums}>
            <View style={styles.sum}>
              <Txt variant="small" tone="ash">
                {t('players.allocate.pointsToUse')}
              </Txt>
              <Txt variant="figure" tone={spendPoints < 0 ? 'ok' : spendPoints > 0 ? 'ink' : 'ash'}>
                {spendPoints}
              </Txt>
            </View>
            <View style={[styles.sum, styles.sumRight]}>
              <Txt variant="small" tone="ash">
                {t('players.allocate.pointsLeftAfter')}
              </Txt>
              <Txt variant="figure" tone={projectedPoints < 0 ? 'danger' : 'ink'}>
                {projectedPoints}
              </Txt>
            </View>
          </View>
          {hasNegativeBonus ? <Notice tone="error">{t('players.allocate.errorBelowBase')}</Notice> : null}
          {changed && spendPoints === 0 && !hasNegativeBonus ? (
            <Txt variant="small" tone="ash">
              {t('players.allocate.balanced')}
            </Txt>
          ) : null}
          {error ? <Notice tone="error">{error}</Notice> : null}
          <View style={styles.actions}>
            <Button
              label={t('players.allocate.undo')}
              variant="quiet"
              size="lg"
              disabled={!changed || allocate.isPending}
              onPress={() => {
                setTarget(buildTargetStats(card));
                setError('');
              }}
            />
            <Button
              label={t('players.allocate.apply')}
              size="lg"
              disabled={!canSubmit}
              loading={allocate.isPending}
              onPress={submit}
              style={styles.grow}
            />
          </View>
        </View>
      }
    >
      {nothingToMove ? <Notice>{t('players.allocate.noPoints')}</Notice> : null}

      {ALLOCATE_GROUPS.map((group) => (
        <View key={group.title}>
          <Txt variant="h3" style={styles.groupTitle}>
            {group.title}
          </Txt>
          {group.items.map((key) => {
            const value = Number(target[key] ?? 0);
            const change = Number(delta[key] ?? 0);
            const label = STAT_LABELS[key];
            const canIncrease = clampValue(card, target, key, value + 1) > value;
            const canDecrease = clampValue(card, target, key, value - 1) < value;
            return (
              <View key={key} style={styles.row}>
                <View style={styles.rowText}>
                  <Txt variant="smallStrong" numberOfLines={2}>
                    {label}
                  </Txt>
                  <Txt variant="micro" tone="smoke" numberOfLines={1}>
                    {t('players.allocate.baseAndAdded', {
                      base: Number(card.baseStats[key] ?? 0),
                      added: Number(card.bonusStats[key] ?? 0),
                    })}
                  </Txt>
                </View>
                <StepButton
                  icon="minus"
                  label={t('players.allocate.decreaseA11y', { label })}
                  disabled={!canDecrease}
                  onStep={() => step(key, -1)}
                />
                <View
                  accessible
                  accessibilityLabel={
                    change !== 0 ? t('players.allocate.valueChangedA11y', { label, value, change }) : `${label} ${value}`
                  }
                  style={styles.value}
                >
                  <Txt variant="figure">{value}</Txt>
                  <Txt variant="micro" tone={change > 0 ? 'ok' : 'danger'}>
                    {change === 0 ? ' ' : change > 0 ? `+${change}` : change}
                  </Txt>
                </View>
                <StepButton
                  icon="plus"
                  label={t('players.allocate.increaseA11y', { label })}
                  disabled={!canIncrease}
                  onStep={() => step(key, 1)}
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
});
