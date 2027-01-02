import { Pressable, StyleSheet, View } from 'react-native';
import { color, font, space } from '@/theme';
import { hapticTap } from './haptics';
import { Slab } from './Slab';
import { Txt } from './Txt';

type Option<T extends string> = { value: T; label: string };

/** Two to five views of the same place. The chosen one is the blue plane. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  compact,
}: {
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Smaller words, for a narrow column or five views. */
  compact?: boolean;
}) {
  return (
    <View accessibilityRole="tablist" style={styles.row}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            // react-native-web reads the aria prop, not accessibilityState.
            aria-selected={selected}
            onPress={() => {
              if (selected) return;
              hapticTap();
              onChange(option.value);
            }}
            style={styles.item}
          >
            <Slab
              shape="skew"
              fill={selected ? color.blue : color.mist}
              style={[styles.face, options.length > 3 ? styles.faceTight : null, compact ? styles.faceCompact : null]}
            >
              <Txt tone={selected ? 'ink' : 'ash'} numberOfLines={1} style={[styles.label, compact ? styles.labelCompact : null]}>
                {option.label}
              </Txt>
            </Slab>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 2 },
  item: { flex: 1 },
  // A touch target is at least 44 points high.
  face: { height: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.md },
  // Four views on a 320 point phone: the label needs what the padding would take.
  faceTight: { paddingHorizontal: space.sm },
  faceCompact: { paddingHorizontal: 2 },
  labelCompact: { fontSize: 15, lineHeight: 20 },
  label: { fontFamily: font.displayBold, fontSize: 19, lineHeight: 24 },
});
