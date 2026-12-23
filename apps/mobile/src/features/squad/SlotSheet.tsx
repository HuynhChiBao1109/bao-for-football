import { Pressable, StyleSheet, View } from 'react-native';
import { PlayerStyleBadge } from '@/components/PlayerStyleBadge';
import { useT } from '@/i18n';
import { displayPosition, LINEUP_COORDINATE_MAX, LINEUP_COORDINATE_MIN, type LineupSlot } from '@/lib/formations';
import { lineupPositionScore } from '@/lib/lineupRating';
import {
  countInstructions,
  getActiveInstructions,
  getInactiveInstructions,
  type PlayerInstructions,
} from '@/lib/playerInstructions';
import { color, radius, space } from '@/theme';
import type { UserPlayerCard } from '@/types';
import { Button, hapticTap, Icon, IconButton, Sheet, Txt, type IconName } from '@/ui';
import { positionFit } from './lineupRules';

type SlotSheetProps = {
  visible: boolean;
  onClose: () => void;
  slot: LineupSlot;
  card: UserPlayerCard | null;
  /** The roles this zone of the pitch allows. */
  roleOptions: readonly string[];
  onRole: (role: string) => void;
  onPlace: (place: { x?: number; y?: number }) => void;
  onReset: () => void;
  onRemove: () => void;
  onOpenDetail: (userPlayerId: number) => void;
  /** logic.md 7.8 IU1: what the coach told this player, whatever his slot. */
  instructions: PlayerInstructions | null;
  onOpenInstructions: () => void;
};

const NUDGE = 1;

function formatCoordinate(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function Nudge({
  label,
  value,
  lessIcon,
  moreIcon,
  lessLabel,
  moreLabel,
  onChange,
}: {
  label: string;
  value: number;
  lessIcon: IconName;
  moreIcon: IconName;
  lessLabel: string;
  moreLabel: string;
  onChange: (value: number) => void;
}) {
  return (
    <View style={styles.nudge}>
      <Txt variant="smallStrong" tone="ash" style={styles.nudgeLabel}>
        {label}
      </Txt>
      <IconButton
        icon={lessIcon}
        label={lessLabel}
        disabled={value <= LINEUP_COORDINATE_MIN}
        onPress={() => onChange(value - NUDGE)}
        style={styles.nudgeButton}
      />
      <Txt variant="figure" center style={styles.nudgeValue}>
        {formatCoordinate(value)}
      </Txt>
      <IconButton
        icon={moreIcon}
        label={moreLabel}
        disabled={value >= LINEUP_COORDINATE_MAX}
        onPress={() => onChange(value + NUDGE)}
        style={styles.nudgeButton}
      />
    </View>
  );
}

/** Everything about one slot: its role, where it stands, and who is in it. */
export function SlotSheet({
  visible,
  onClose,
  slot,
  card,
  roleOptions,
  onRole,
  onPlace,
  onReset,
  onRemove,
  onOpenDetail,
  instructions,
  onOpenInstructions,
}: SlotSheetProps) {
  const t = useT();
  // PI7: only the groups this slot's position has are counted as working.
  const activeCount = countInstructions(getActiveInstructions(instructions, slot.role));
  const inactiveCount = getInactiveInstructions(instructions, slot.role).length;
  const score = card ? Math.round(lineupPositionScore(card, slot.role)) : 0;
  const fit = card ? Math.round(positionFit(card, slot.role) * 100) : 0;

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('squad.slotTitle', { position: slot.label })}
      hint={
        card
          ? t('squad.slotPlayerHint', { name: card.name, score, position: slot.label, fit })
          : t('squad.slotEmptyHint')
      }
      footer={
        card ? (
          <View style={styles.footer}>
            <Button label={t('squad.moveToBench')} variant="quiet" onPress={onRemove} />
            <Button
              label={t('squad.details')}
              variant="dark"
              full
              style={styles.footerMain}
              accessibilityLabel={t('squad.detailsOfA11y', { name: card.name })}
              onPress={() => onOpenDetail(card.userPlayerId)}
            />
          </View>
        ) : undefined
      }
    >
      {card ? (
        // logic.md 5.10 ST3: greyed out when this slot's position has not his style.
        <PlayerStyleBadge style={card.playStyle} position={slot.role} showEmpty />
      ) : null}

      {card ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('instructions.openA11y', { name: card.name })}
          onPress={() => {
            hapticTap();
            onOpenInstructions();
          }}
          style={({ pressed }) => [styles.block, styles.instructions, pressed ? styles.pressed : null]}
        >
          <View style={styles.instructionsText}>
            <Txt variant="h3">{t('instructions.title')}</Txt>
            <Txt variant="small" tone="ash">
              {activeCount > 0 ? t('instructions.activeCount', { count: activeCount }) : t('instructions.noneSet')}
            </Txt>
            {inactiveCount > 0 ? (
              <Txt variant="small" tone="ash">
                {t('instructions.inactiveCount', { count: inactiveCount, position: displayPosition(slot.role) })}
              </Txt>
            ) : null}
          </View>
          <Icon name="chevron-right" size={22} tone="smoke" />
        </Pressable>
      ) : null}

      <View style={styles.block}>
        <Txt variant="h3" accessibilityRole="header">
          {t('squad.role')}
        </Txt>
        <View accessibilityRole="radiogroup" accessibilityLabel={t('squad.role')} style={styles.chips}>
          {roleOptions.map((role) => {
            const active = role === slot.role;
            return (
              <Pressable
                key={role}
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
                onPress={() => {
                  if (active) return;
                  hapticTap();
                  onRole(role);
                }}
                style={({ pressed }) => [
                  styles.chip,
                  active ? styles.chipActive : null,
                  pressed && !active ? styles.pressed : null,
                ]}
              >
                <Txt variant="figure" tone={active ? 'ink' : 'ash'}>
                  {role}
                </Txt>
              </Pressable>
            );
          })}
        </View>
        <Txt variant="small" tone="ash">
          {slot.slotId === 'gk'
            ? t('squad.roleGoalkeeperNote')
            : roleOptions.length > 1
              ? t('squad.roleZoneManyNote')
              : t('squad.roleZoneOneNote')}
        </Txt>
      </View>

      <View style={styles.block}>
        <Txt variant="h3" accessibilityRole="header">
          {t('squad.spot')}
        </Txt>
        <Nudge
          label={t('squad.spotAcross')}
          value={slot.x}
          lessIcon="chevron-left"
          moreIcon="chevron-right"
          lessLabel={t('squad.moveLeftA11y')}
          moreLabel={t('squad.moveRightA11y')}
          onChange={(x) => onPlace({ x })}
        />
        <Nudge
          label={t('squad.spotAlong')}
          value={slot.y}
          lessIcon="chevron-up"
          moreIcon="chevron-down"
          lessLabel={t('squad.moveUpA11y')}
          moreLabel={t('squad.moveDownA11y')}
          onChange={(y) => onPlace({ y })}
        />
        <Txt variant="small" tone="ash">
          {t('squad.spotRangeNote', { min: LINEUP_COORDINATE_MIN, max: LINEUP_COORDINATE_MAX })}
        </Txt>
        <Button label={t('squad.resetSlot')} variant="quiet" icon="backup-restore" onPress={onReset} />
        <Txt variant="small" tone="ash">
          {t('squad.resetSlotHint')}
        </Txt>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  block: { gap: space.sm, borderTopWidth: 1, borderTopColor: color.line, paddingTop: space.lg, marginTop: space.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    minWidth: 64,
    height: 44,
    paddingHorizontal: space.lg,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.fog,
    borderRadius: radius.sm,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  chipActive: { backgroundColor: color.cyanWash, borderBottomColor: color.cyanInk },
  pressed: { opacity: 0.6 },
  instructions: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56 },
  instructionsText: { flex: 1, gap: 2 },
  nudge: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  nudgeLabel: { flex: 1 },
  nudgeButton: { backgroundColor: color.fog, borderRadius: radius.sm },
  nudgeValue: { width: 56 },
  footer: { flexDirection: 'row', gap: space.md },
  footerMain: { flex: 1 },
});
