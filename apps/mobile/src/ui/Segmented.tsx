import { Pressable, StyleSheet, View } from 'react-native';
import { color, font, space } from '@/theme';
import { hapticTap } from './haptics';
import { Slab } from './Slab';
import { Txt } from './Txt';

type Option<T extends string> = { value: T; label: string };

/** Two to four views of the same place. The chosen one is the cyan plane. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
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
              fill={selected ? color.cyan : color.mist}
              style={[styles.face, options.length > 3 ? styles.faceTight : null]}
            >
              <Txt tone={selected ? 'ink' : 'ash'} numberOfLines={1} style={styles.label}>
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
  label: { fontFamily: font.displayBold, fontSize: 19, lineHeight: 24 },
});
