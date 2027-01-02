/** logic.md 21.4 TD1, TD3: x1 or x2, in the strip under the score. */
import { memo } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { useT } from '@/i18n';
import { color, radius } from '@/theme';
import { hapticTap, Txt } from '@/ui';
import type { PlaybackSpeed } from './frameTiming';

export const SpeedToggle = memo(function SpeedToggle({
  speed,
  disabled,
  onChange,
}: {
  speed: PlaybackSpeed;
  disabled: boolean;
  onChange: (speed: PlaybackSpeed) => void;
}) {
  const t = useT();
  const other: PlaybackSpeed = speed === 2 ? 1 : 2;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('match.speed.a11y', { speed, other })}
      accessibilityState={{ disabled }}
      disabled={disabled}
      // 24 points high in a strip of 30: 44 to touch.
      hitSlop={10}
      onPress={() => {
        hapticTap();
        onChange(other);
      }}
      style={({ pressed }) => [
        styles.toggle,
        { backgroundColor: speed === 2 ? color.blue : pressed ? color.line : color.fog },
      ]}
    >
      <Txt variant="figureSm" tone={speed === 2 ? 'white' : 'ink'}>
        {t('match.speed.value', { speed })}
      </Txt>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  toggle: {
    minWidth: 44,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
  },
});
