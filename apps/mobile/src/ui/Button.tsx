import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { color, font, space, type ColorName } from '@/theme';
import { hapticTap } from './haptics';
import { Icon, type IconName } from './Icon';
import { Shine } from './Moving';
import { Slab } from './Slab';
import { Txt } from './Txt';

export type ButtonVariant = 'primary' | 'light' | 'dark' | 'quiet';
export type ButtonSize = 'lg' | 'md' | 'sm';

type ButtonProps = {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  /** A band of light crosses it now and then: only for the action the whole screen is about. */
  shine?: boolean;
  /** Stretch to the width of the parent. */
  full?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
};

/**
 * primary  the blue plane with a lit edge: the one main action of a screen
 * dark     a deep plane with a lit edge: the main action when it sits on a blue plane
 * light    a white plane: only on a blue or deep plane, or on the pitch
 * quiet    a raised plane without light: everything else
 */
const FILL: Record<ButtonVariant, { rest: string; down: string; ink: 'ink' | 'white' | 'deep'; glow?: boolean }> = {
  primary: { rest: color.blue, down: color.blueDown, ink: 'white', glow: true },
  light: { rest: color.white, down: color.frost, ink: 'deep' },
  dark: { rest: color.deep, down: color.deepDown, ink: 'white', glow: true },
  quiet: { rest: color.fog, down: color.line, ink: 'ink' },
};

const HEIGHT: Record<ButtonSize, number> = { lg: 54, md: 44, sm: 34 };
const LABEL: Record<ButtonSize, number> = { lg: 24, md: 20, sm: 16 };

/** The primary action leans like a raised card. Labels say what happens. */
export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  disabled,
  loading,
  shine,
  full,
  style,
  accessibilityLabel,
}: ButtonProps) {
  const palette = FILL[variant];
  const blocked = disabled || loading;
  const ink = blocked ? 'smoke' : palette.ink;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: Boolean(blocked), busy: Boolean(loading) }}
      disabled={blocked}
      onPress={() => {
        hapticTap();
        onPress?.();
      }}
      style={[full ? styles.full : styles.hug, style]}
    >
      {({ pressed }) => (
        <Slab
          shape="skew"
          glow={palette.glow && !blocked}
          fill={blocked ? color.fog : pressed ? palette.down : palette.rest}
          style={[styles.face, { height: HEIGHT[size] }, pressed ? styles.pressed : null]}
        >
          {shine && !blocked ? <Shine inset={2} /> : null}
          {loading ? (
            <ActivityIndicator color={color.ash} />
          ) : (
            <View style={styles.row}>
              {icon ? <Icon name={icon} size={LABEL[size]} tone={ink} /> : null}
              <Txt
                tone={ink}
                numberOfLines={1}
                style={{ fontFamily: font.displayBold, fontSize: LABEL[size], lineHeight: LABEL[size] + 6 }}
              >
                {label}
              </Txt>
            </View>
          )}
        </Slab>
      )}
    </Pressable>
  );
}

type IconButtonProps = {
  icon: IconName;
  label: string;
  onPress?: () => void;
  tone?: ColorName;
  size?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** A bare icon with a 44 point touch area. `label` is read by screen readers. */
export function IconButton({ icon, label, onPress, tone = 'ink', size = 26, disabled, style }: IconButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      hitSlop={6}
      onPress={() => {
        hapticTap();
        onPress?.();
      }}
      style={({ pressed }) => [styles.iconButton, pressed ? styles.iconPressed : null, style]}
    >
      <Icon name={icon} size={size} tone={disabled ? 'smoke' : tone} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  full: { alignSelf: 'stretch' },
  hug: { alignSelf: 'flex-start' },
  face: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xl },
  pressed: { transform: [{ scale: 0.97 }] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  iconPressed: { opacity: 0.55 },
});
