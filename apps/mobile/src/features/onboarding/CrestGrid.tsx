import { Pressable, StyleSheet, View } from 'react-native';
import { crestSource, DEFAULT_CLUB_SOURCE } from '@/lib/referenceImage';
import { STARTER_CRESTS } from '@/onboarding/crests';
import { color, space } from '@/theme';
import { GameImage, hapticTap, Slab } from '@/ui';

const COLUMNS = 4;

type Crest = (typeof STARTER_CRESTS)[number];

const ROWS: Crest[][] = [];
for (let at = 0; at < STARTER_CRESTS.length; at += COLUMNS) {
  ROWS.push(STARTER_CRESTS.slice(at, at + COLUMNS));
}

/**
 * logic.md 1.9 OB7: the twelve starter crests. They stand on the black page;
 * the chosen one sits on the red card.
 */
export function CrestGrid({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (slug: string) => void;
  disabled?: boolean;
}) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Logo CLB" style={styles.grid}>
      {ROWS.map((row) => (
        <View key={row[0].slug} style={styles.row}>
          {row.map((item) => {
            const selected = item.slug === value;
            return (
              <Pressable
                key={item.slug}
                accessibilityRole="radio"
                accessibilityLabel={item.label}
                accessibilityState={{ checked: selected, disabled: Boolean(disabled) }}
                disabled={disabled}
                onPress={() => {
                  if (selected) return;
                  hapticTap();
                  onChange(item.slug);
                }}
                style={({ pressed }) => [styles.cell, pressed && !selected ? styles.pressed : null]}
              >
                <Slab shape="skew" fill={selected ? color.red : color.black} style={styles.face}>
                  <GameImage
                    source={crestSource(item.slug)}
                    fallback={DEFAULT_CLUB_SOURCE}
                    size={64}
                    style={styles.crest}
                  />
                </Slab>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { gap: space.sm },
  row: { flexDirection: 'row', gap: space.sm },
  cell: { flex: 1, aspectRatio: 1 },
  face: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  // Inside the leaning edges of the card.
  crest: { width: '72%', height: '72%' },
  pressed: { opacity: 0.6 },
});
