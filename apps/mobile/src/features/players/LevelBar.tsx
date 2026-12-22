import { StyleSheet, View } from 'react-native';
import { space } from '@/theme';
import type { UserPlayerCard } from '@/types';
import { Meter, Txt } from '@/ui';
import { levelProgress } from './playerDisplay';

/** logic.md 5.8: the level and the EXP inside it. */
export function LevelBar({ card }: { card: UserPlayerCard }) {
  const progress = levelProgress(card);
  const detail = progress.isMax ? 'Đã đạt cấp tối đa' : `${progress.exp} / ${progress.need} EXP`;

  return (
    <View
      accessible
      accessibilityLabel={`Cấp ${progress.level}. ${
        progress.isMax ? 'Đã đạt cấp tối đa' : `${progress.exp} trên ${progress.need} EXP`
      }`}
      style={styles.wrap}
    >
      <View style={styles.head}>
        <Txt variant="h3">Cấp {progress.level}</Txt>
        <Txt variant="figureSm" tone="ash">
          {detail}
        </Txt>
      </View>
      <Meter value={progress.share} height={8} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space.md },
});
