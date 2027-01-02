import { memo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SquadCard } from '@/components/SquadCard';
import { useT } from '@/i18n';
import { BENCH_LIMIT } from '@/lib/squadGroups';
import { color, space } from '@/theme';
import { hapticTap, Slab, Txt } from '@/ui';
import { primaryPosition, shortName } from './lineupRules';
import type { RosterRow } from './useLineupEditor';

const CARD_WIDTH = 58;

/** The bench under the board: one tap puts a substitute into the selected slot. */
export const BenchStrip = memo(function BenchStrip({
  bench,
  role,
  disabled,
  onPick,
}: {
  bench: RosterRow[];
  /** The role of the selected slot. */
  role: string;
  disabled?: boolean;
  onPick: (userPlayerId: number) => void;
}) {
  const t = useT();
  return (
    <View>
      <View style={styles.head}>
        <Slab shape="leanRight" fill={color.blueWash} style={styles.title}>
          <Txt variant="h3" accessibilityRole="header">
            {t('squad.bench')}
          </Txt>
          <Txt variant="figureSm" tone="frost">
            {t('squad.countOf', { count: bench.length, limit: BENCH_LIMIT })}
          </Txt>
        </Slab>
        <Txt variant="small" tone="ash" numberOfLines={1} style={styles.hint}>
          {t('squad.tapIntoSlot', { role })}
        </Txt>
      </View>
      {bench.length === 0 ? (
        <Txt variant="small" tone="ash" style={styles.empty}>
          {t('squad.benchEmpty')}
        </Txt>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cards}>
          {bench.map(({ card, blocked, overall }) => (
            <Pressable
              key={card.userPlayerId}
              accessibilityRole="button"
              accessibilityState={{ disabled: Boolean(disabled) }}
              accessibilityLabel={t('squad.benchCardA11y', {
                name: card.name,
                position: primaryPosition(card),
                overall: Math.round(overall),
              })}
              accessibilityHint={t('squad.moveToRoleA11y', { role })}
              disabled={disabled}
              onPress={() => {
                hapticTap();
                onPick(card.userPlayerId);
              }}
              style={({ pressed }) => (pressed ? styles.pressed : null)}
            >
              <SquadCard
                width={CARD_WIDTH}
                position={primaryPosition(card)}
                card={card}
                name={shortName(card.name)}
                dimmed={blocked}
              />
            </Pressable>
          ))}
        </ScrollView>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingRight: space.lg, paddingTop: space.sm },
  title: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm, paddingLeft: space.lg, paddingRight: space.xl, paddingVertical: 2 },
  hint: { flex: 1, textAlign: 'right' },
  cards: { gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md },
  empty: { paddingHorizontal: space.lg, paddingVertical: space.lg },
  pressed: { transform: [{ scale: 0.95 }] },
});
