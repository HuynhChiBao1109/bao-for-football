import { StyleSheet, View } from 'react-native';
import { useT } from '@/i18n';
import { shirtNumberLabel } from '@/lib/kit';
import { space, type ColorName } from '@/theme';
import { Txt } from '@/ui';

/**
 * A player's name with his shirt number in front of it (logic.md 6.6 UI4),
 * for the rows of the squad, tactics and pre-match lists.
 */
export function NumberedName({
  number,
  name,
  tone = 'ink',
  lines = 1,
}: {
  number: number | null | undefined;
  name: string;
  tone?: ColorName;
  lines?: number;
}) {
  const t = useT();
  return (
    <View style={styles.row}>
      {number ? (
        <Txt
          variant="figure"
          tone="ash"
          numberOfLines={1}
          accessibilityLabel={t('players.shirt.numberA11y', { number })}
          style={styles.number}
        >
          {shirtNumberLabel(number)}
        </Txt>
      ) : null}
      <Txt variant="title" tone={tone} numberOfLines={lines} style={styles.name}>
        {name}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  // Wide enough for two condensed figures, so the names of a list line up.
  number: { minWidth: 18, lineHeight: 22 },
  name: { flex: 1 },
});
