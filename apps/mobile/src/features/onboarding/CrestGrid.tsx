import { Pressable, StyleSheet, View } from 'react-native';
import { useT } from '@/i18n';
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
 * logic.md 1.9 OB7: the twelve starter crests. They stand on the white page;
 * the chosen one sits on a pale cyan card with a cyan-ink edge of 2 points.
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
  // Also draws the grid again after a change of language: a crest's label is read from the dictionary.
  const t = useT();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t('onboarding.crestGridA11y')} style={styles.grid}>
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
                <Slab shape="skew" fill={selected ? color.cyanInk : color.paper} style={styles.face}>
                  <Slab shape="skew" fill={selected ? color.cyanWash : color.paper} style={styles.ground} />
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
  // Laid inside the face: what shows of the face around it is the edge of the chosen card.
  // Every crest has one, so choosing a crest only changes colours (a plane is drawn after it is measured).
  ground: { position: 'absolute', left: 2, right: 2, top: 2, bottom: 2 },
  // Inside the leaning edges of the card.
  crest: { width: '72%', height: '72%' },
  pressed: { opacity: 0.6 },
});
