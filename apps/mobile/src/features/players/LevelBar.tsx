import { StyleSheet, View } from 'react-native';
import { useT } from '@/i18n';
import { space } from '@/theme';
import type { UserPlayerCard } from '@/types';
import { Meter, Txt } from '@/ui';
import { levelProgress } from './playerDisplay';

/** logic.md 5.8: the level and the EXP inside it. */
export function LevelBar({ card }: { card: UserPlayerCard }) {
  const t = useT();
  const progress = levelProgress(card);
  const detail = progress.isMax ? t('players.level.max') : `${progress.exp} / ${progress.need} EXP`;

  return (
    <View
      accessible
      accessibilityLabel={
        progress.isMax
          ? t('players.level.maxA11y', { level: progress.level })
          : t('players.level.progressA11y', { level: progress.level, exp: progress.exp, need: progress.need })
      }
      style={styles.wrap}
    >
      <View style={styles.head}>
        <Txt variant="h3">{t('players.level.label', { level: progress.level })}</Txt>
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
