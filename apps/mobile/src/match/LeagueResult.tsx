/** What a league match adds to the result panel: points, the place in the table, the end of a season (logic.md 1.11). */
import { StyleSheet, View } from 'react-native';
import { divisionName, outcomeTitle, OUTCOME_TONE } from '@/features/modes/league/leagueText';
import { useT } from '@/i18n';
import { color, space } from '@/theme';
import type { LeagueCompletion, LeagueMatchContext, LeagueResult } from '@/types';
import { Txt } from '@/ui';

/** A league match as the result panel tells it. */
export type LeagueMatchOutcome = {
  /** From the user's side, which may be the away one. */
  result: LeagueResult;
  context: LeagueMatchContext;
  /** null until the server has settled the round. */
  completion: LeagueCompletion | null;
};

export function LeagueResultExtras({ completion }: { completion: LeagueCompletion }) {
  const t = useT();
  const { pointsGained, points, rank, previousRank, seasonFinished, outcome } = completion;
  // Up the table is a smaller number.
  const climbed = previousRank === null ? null : previousRank - rank;

  return (
    <View>
      <View accessible style={styles.row}>
        <Txt variant="body" style={styles.fill}>
          {t('league.result.pointsGained')}
        </Txt>
        <Txt variant="figure" tone={pointsGained > 0 ? 'ok' : 'ash'}>
          {pointsGained > 0 ? `+${pointsGained}` : '0'}
        </Txt>
      </View>
      <View accessible style={styles.row}>
        <Txt variant="body" style={styles.fill}>
          {t('league.result.points')}
        </Txt>
        <Txt variant="figure">{points}</Txt>
      </View>
      <View accessible style={styles.row}>
        <Txt variant="body" style={styles.fill}>
          {t('league.result.rank')}
        </Txt>
        {climbed !== null ? (
          <Txt variant="smallStrong" tone={climbed > 0 ? 'ok' : climbed < 0 ? 'danger' : 'ash'}>
            {climbed > 0
              ? t('league.result.rankUp', { count: climbed })
              : climbed < 0
                ? t('league.result.rankDown', { count: -climbed })
                : t('league.result.rankSame')}
          </Txt>
        ) : null}
        <Txt variant="figure">{rank}</Txt>
      </View>
      {seasonFinished ? (
        <View style={styles.season}>
          {outcome ? (
            <Txt variant="h2" tone={OUTCOME_TONE[outcome] === 'ash' ? 'ink' : OUTCOME_TONE[outcome]}>
              {outcomeTitle(t, outcome, completion.division, completion.nextDivision)}
            </Txt>
          ) : null}
          <Txt variant="body" tone="ash">
            {t('league.result.seasonOver', { number: completion.seasonNumber })}
          </Txt>
        </View>
      ) : null}
    </View>
  );
}

/** "Đấu giải Hạng 5, vòng 12/38": where the match belongs. */
export function useLeagueWhere(context: LeagueMatchContext | null | undefined): string | null {
  const t = useT();
  if (!context) return null;
  return t('league.result.where', {
    division: divisionName(t, context.division),
    round: context.round,
    rounds: context.rounds,
  });
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.sm,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  season: { gap: space.xs, paddingTop: space.md, borderTopWidth: 1, borderTopColor: color.line },
});
