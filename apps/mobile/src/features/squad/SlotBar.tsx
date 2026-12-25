import { Pressable, StyleSheet, View } from 'react-native';
import { NumberedName } from '@/components/ShirtNumber';
import { useT } from '@/i18n';
import { isDayOnePlayer } from '@/lib/squadIdentity';
import type { LineupSlot } from '@/lib/formations';
import { lineupPositionScore } from '@/lib/lineupRating';
import { color, radius, space } from '@/theme';
import { Tut } from '@/tutorial/targets';
import type { UserPlayerCard } from '@/types';
import { Button, hapticTap, Icon, Txt } from '@/ui';
import { positionFit } from './lineupRules';

/**
 * The selected slot, right under the pitch: its role (tap to adjust the
 * slot), who plays there and how well, and the way to his player sheet.
 */
export function SlotBar({
  slot,
  card,
  onOpenOptions,
  onOpenDetail,
}: {
  slot: LineupSlot;
  card: UserPlayerCard | null;
  onOpenOptions: () => void;
  onOpenDetail: (userPlayerId: number) => void;
}) {
  const t = useT();
  const score = card ? Math.round(lineupPositionScore(card, slot.role)) : 0;
  const fit = card ? Math.round(positionFit(card, slot.role) * 100) : 0;
  const isDayOne = card ? isDayOnePlayer(card) : false;

  return (
    <View style={styles.bar}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('squad.slotOptionsA11y', { position: slot.label })}
        onPress={() => {
          hapticTap();
          onOpenOptions();
        }}
        style={({ pressed }) => [styles.role, pressed ? styles.rolePressed : null]}
      >
        <Txt variant="figure" numberOfLines={1}>
          {slot.label}
        </Txt>
        <Icon name="tune-variant" size={16} tone="ash" />
      </Pressable>

      <View style={styles.who}>
        <NumberedName
          number={card?.shirtNumber}
          name={card?.name ?? t('squad.slotNoPlayer')}
          tone={card ? 'ink' : 'ash'}
        />
        <Txt variant="small" tone="ash" numberOfLines={1}>
          {card ? t('squad.ratingAndFit', { score, fit }) : t('squad.pickBelow')}
        </Txt>
      </View>

      {card ? (
        // logic.md 1.9 TU2: the tour sends the manager to Hao Steven's player sheet from here.
        <Tut id={isDayOne ? 'lineup-day-one-detail' : undefined}>
          <Button
            label={t('squad.details')}
            variant="quiet"
            accessibilityLabel={t('squad.detailsOfA11y', { name: card.name })}
            onPress={() => onOpenDetail(card.userPlayerId)}
          />
        </Tut>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 64,
    paddingHorizontal: space.xl,
    paddingVertical: space.sm,
    backgroundColor: color.mist,
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  role: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
    minWidth: 68,
    height: 44,
    paddingHorizontal: space.sm,
    backgroundColor: color.fog,
    borderRadius: radius.sm,
  },
  rolePressed: { backgroundColor: color.line },
  who: { flex: 1, gap: 1 },
});
