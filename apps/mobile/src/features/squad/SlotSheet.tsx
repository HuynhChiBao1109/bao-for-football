import { Pressable, StyleSheet, View } from 'react-native';
import { PlayerStyleBadge } from '@/components/PlayerStyleBadge';
import { LINEUP_COORDINATE_MAX, LINEUP_COORDINATE_MIN, type LineupSlot } from '@/lib/formations';
import { lineupPositionScore } from '@/lib/lineupRating';
import { color, radius, space } from '@/theme';
import type { UserPlayerCard } from '@/types';
import { Button, hapticTap, IconButton, Sheet, Txt, type IconName } from '@/ui';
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
}: SlotSheetProps) {
  const score = card ? Math.round(lineupPositionScore(card, slot.role)) : 0;
  const fit = card ? Math.round(positionFit(card, slot.role) * 100) : 0;

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={`Vị trí ${slot.label}`}
      hint={card ? `${card.name}: ${score} điểm ở ${slot.label}, hợp ${fit}%.` : 'Chưa có cầu thủ ở ô này.'}
      footer={
        card ? (
          <View style={styles.footer}>
            <Button label="Bỏ ra dự bị" variant="quiet" onPress={onRemove} />
            <Button
              label="Chi tiết"
              variant="light"
              full
              style={styles.footerMain}
              accessibilityLabel={`Chi tiết ${card.name}`}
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

      <View style={styles.block}>
        <Txt variant="h3" accessibilityRole="header">
          Vai trò
        </Txt>
        <View accessibilityRole="radiogroup" accessibilityLabel="Vai trò" style={styles.chips}>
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
                <Txt variant="figure" tone={active ? 'chalk' : 'ash'}>
                  {role}
                </Txt>
              </Pressable>
            );
          })}
        </View>
        <Txt variant="small" tone="ash">
          {slot.slotId === 'gk'
            ? 'Ô thủ môn luôn là GK.'
            : roleOptions.length > 1
              ? 'Vùng sân này cho phép các vai trò trên. Dời ô sang vùng khác thì vai trò đổi theo.'
              : 'Vùng sân này chỉ có một vai trò. Dời ô sang vùng khác để đổi vai trò.'}
        </Txt>
      </View>

      <View style={styles.block}>
        <Txt variant="h3" accessibilityRole="header">
          Chỗ đứng
        </Txt>
        <Nudge
          label="Ngang (X)"
          value={slot.x}
          lessIcon="chevron-left"
          moreIcon="chevron-right"
          lessLabel="Dời sang trái"
          moreLabel="Dời sang phải"
          onChange={(x) => onPlace({ x })}
        />
        <Nudge
          label="Dọc (Y)"
          value={slot.y}
          lessIcon="chevron-up"
          moreIcon="chevron-down"
          lessLabel="Dời lên phía khung thành đối phương"
          moreLabel="Dời xuống phía khung thành nhà"
          onChange={(y) => onPlace({ y })}
        />
        <Txt variant="small" tone="ash">
          Từ {LINEUP_COORDINATE_MIN} đến {LINEUP_COORDINATE_MAX} trên mỗi chiều. Trên sân, giữ một ô rồi kéo để dời
          nhanh.
        </Txt>
        <Button label="Đặt lại vị trí" variant="quiet" icon="backup-restore" onPress={onReset} />
        <Txt variant="small" tone="ash">
          Đưa ô này về chỗ và vai trò mặc định của sơ đồ.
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
    backgroundColor: color.slate,
    borderRadius: radius.sm,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  chipActive: { backgroundColor: color.redDeep, borderBottomColor: color.red },
  pressed: { opacity: 0.6 },
  nudge: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  nudgeLabel: { flex: 1 },
  nudgeButton: { backgroundColor: color.slate, borderRadius: radius.sm },
  nudgeValue: { width: 56 },
  footer: { flexDirection: 'row', gap: space.md },
  footerMain: { flex: 1 },
});
