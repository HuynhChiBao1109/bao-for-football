import { Pressable, StyleSheet, View } from 'react-native';
import { useT } from '@/i18n';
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
  const tone = disabled ? 'smoke' : 'ink';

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
 * A league match has no reset: it is played once (logic.md 1.11 LG6).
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
  reset?: MatchControl;
  onClose: () => void;
  bottomInset: number;
}) {
  const t = useT();
  return (
    <View
      accessibilityRole="toolbar"
      accessibilityLabel={t('match.control.barA11y')}
      style={[styles.bar, { paddingBottom: bottomInset }]}
    >
      <Tut id="match-controls" style={styles.group}>
        <ControlButton {...tactics} />
        <View style={styles.rule} />
        <ControlButton {...flow} />
        {reset ? (
          <>
            <View style={styles.rule} />
            <ControlButton {...reset} />
          </>
        ) : null}
      </Tut>
      <View style={styles.rule} />
      <ControlButton
        icon="close"
        label={t('common.close')}
        accessibilityLabel={t('match.closeMatch')}
        narrow
        onPress={onClose}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.line,
    backgroundColor: color.paper,
  },
  group: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  control: { height: 56, alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 4 },
  // As wide as its own label needs, plus an even share of what is left: three equal thirds
  // of a 360-point bar (88 points of text each) cut "Restart match" and "Đang tiếp tục…".
  // On the web a label does not shrink to fit, so it must be given its width.
  wide: { flexGrow: 1, flexShrink: 1 },
  narrow: { width: 68 },
  pressed: { backgroundColor: color.fog },
  rule: { width: StyleSheet.hairlineWidth, height: 28, backgroundColor: color.line },
});
