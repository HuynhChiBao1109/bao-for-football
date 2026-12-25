import { StyleSheet, View } from 'react-native';
import { useT } from '@/i18n';
import { color, space } from '@/theme';
import type { LeaguePlayerRow } from '@/types';
import { EmptyState, Txt } from '@/ui';

/** logic.md 1.11 LG14: the ten players with the most goals or the most assists of the season. */
export function LeaguePlayers({ rows, by }: { rows: LeaguePlayerRow[]; by: 'goals' | 'assists' }) {
  const t = useT();
  const goals = by === 'goals';

  if (!rows.length) {
    return (
      <View style={styles.empty}>
        <EmptyState title={t(goals ? 'league.goalsEmpty' : 'league.assistsEmpty')} hint={t('league.playersEmptyHint')} />
      </View>
    );
  }

  return (
    <View>
      <Txt variant="h3" accessibilityRole="header" style={styles.title}>
        {t(goals ? 'league.goalsTitle' : 'league.assistsTitle')}
      </Txt>
      {rows.map((row) => {
        const figure = goals
          ? t('league.goalsCount', { count: row.goals })
          : t('league.assistsCount', { count: row.assists });
        const club = row.isUser ? t('league.yours') : row.clubName;
        return (
          <View
            key={`${row.clubId}:${row.playerId}`}
            accessible
            accessibilityLabel={t('league.playerRowA11y', { rank: row.rank, name: row.name, club, figure })}
            style={[styles.row, row.isUser ? styles.rowOwn : null]}
          >
            <Txt variant="figure" tone={row.rank <= 3 ? 'ink' : 'ash'} style={styles.rank}>
              {row.rank}
            </Txt>
            <View style={styles.who}>
              <Txt variant="title" numberOfLines={1}>
                {row.name}
              </Txt>
              <Txt variant={row.isUser ? 'smallStrong' : 'small'} tone={row.isUser ? 'ink' : 'ash'} numberOfLines={1}>
                {club}
              </Txt>
            </View>
            <Txt variant="figure">{goals ? row.goals : row.assists}</Txt>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { paddingHorizontal: space.xl },
  title: { paddingHorizontal: space.xl, paddingTop: space.lg, paddingBottom: space.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 60,
    paddingHorizontal: space.xl,
    paddingVertical: space.sm,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  rowOwn: { backgroundColor: color.cyanWash },
  rank: { width: 26 },
  who: { flex: 1, gap: 2 },
});
