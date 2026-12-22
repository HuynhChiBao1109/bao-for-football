import { Pressable, StyleSheet, View } from 'react-native';
import { color } from '@/theme';
import { Tut } from '@/tutorial/targets';
import { hapticTap, Icon, Txt, type IconName } from '@/ui';

export type MatchControl = {
  icon: IconName;
  label: string;
  disabled?: boolean;
  onPress: () => void;
};

function ControlButton({
  icon,
  label,
  disabled,
  onPress,
  accessibilityLabel,
  narrow,
}: MatchControl & { accessibilityLabel?: string; narrow?: boolean }) {
  const tone = disabled ? 'smoke' : 'chalk';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={() => {
        hapticTap();
        onPress();
      }}
      style={({ pressed }) => [styles.control, narrow ? styles.narrow : styles.wide, pressed ? styles.pressed : null]}
    >
      <Icon name={icon} size={22} tone={tone} />
      <Txt variant="smallStrong" tone={tone} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
        {label}
      </Txt>
    </Pressable>
  );
}

/**
 * The bar under the match: tactics, stop or resume, reset, and the way out.
 * The three match controls are one target of the guided tour; closing is not.
 */
export function MatchControls({
  tactics,
  flow,
  reset,
  onClose,
  bottomInset,
}: {
  tactics: MatchControl;
  /** Stops the match while it plays, resumes it after a stop. */
  flow: MatchControl;
  reset: MatchControl;
  onClose: () => void;
  bottomInset: number;
}) {
  return (
    <View
      accessibilityRole="toolbar"
      accessibilityLabel="Điều khiển trận đấu"
      style={[styles.bar, { paddingBottom: bottomInset }]}
    >
      <Tut id="match-controls" style={styles.group}>
        <ControlButton {...tactics} />
        <View style={styles.rule} />
        <ControlButton {...flow} />
        <View style={styles.rule} />
        <ControlButton {...reset} />
      </Tut>
      <View style={styles.rule} />
      <ControlButton icon="close" label="Đóng" accessibilityLabel="Đóng trận đấu" narrow onPress={onClose} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.line,
    backgroundColor: color.black,
  },
  group: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  control: { height: 56, alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 4 },
  wide: { flex: 1 },
  narrow: { width: 68 },
  pressed: { backgroundColor: color.slate },
  rule: { width: StyleSheet.hairlineWidth, height: 28, backgroundColor: color.line },
});
