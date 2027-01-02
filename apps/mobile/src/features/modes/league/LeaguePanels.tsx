/** The cyan plane at the top of the league, one of three (join, the next match, the end of the season), and the past seasons. */
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { formatNumber, useT } from '@/i18n';
import { color, space } from '@/theme';
import type { LeagueDivision, LeagueFixture, LeagueSeason, LeagueView } from '@/types';
import { Button, Notice, Slab, Txt } from '@/ui';
import { Bullets, Ticket } from '../parts';
import { divisionName, opponentOf, outcomeTitle, OUTCOME_TONE } from './leagueText';

const PANEL_DROP = 20;

type StartProps = {
  starting: boolean;
  /** Why the season or the match could not be started; shown where the button is. */
  error: string;
  onStart: () => void;
};

/** The plane, and under it why its button did not work. */
function WithError({ error, children }: { error: string; children: ReactNode }) {
  return (
    <View style={styles.block}>
      {children}
      {error ? (
        <View style={styles.error}>
          <Notice tone="error">{error}</Notice>
        </View>
      ) : null}
    </View>
  );
}

function Panel({ title, error, children }: { title: string; error: string; children: ReactNode }) {
  return (
    <WithError error={error}>
      <Slab shape="drop" drop={PANEL_DROP} speed fill={color.blue} style={styles.panel}>
        <Txt variant="h1" tone="ink" accessibilityRole="header">
          {title}
        </Txt>
        {children}
      </Slab>
    </WithError>
  );
}

/** Before the first season: what the league is, and the way in. */
export function JoinPanel({ division, starting, error, onStart }: StartProps & { division: LeagueDivision }) {
  const t = useT();
  return (
    <Panel title={t('league.introTitle', { division: divisionName(t, division) })} error={error}>
      <Bullets
        items={[t('league.introRounds'), t('league.introPoints'), t('league.introPromotion'), t('league.introOnce')]}
      />
      <Button label={t('league.join')} variant="dark" size="lg" full loading={starting} onPress={onStart} style={styles.action} />
    </Panel>
  );
}

/** LG5 / LG6: the match of the current round; one that was left before its end is resumed. */
export function NextMatchPanel({
  season,
  fixture,
  starting,
  error,
  onStart,
}: StartProps & { season: LeagueSeason; fixture: LeagueFixture }) {
  const t = useT();
  const opponent = opponentOf(fixture);
  const live = fixture.status === 'live';
  const place = season.table.find((row) => row.clubId === opponent.clubId);
  // Before the first match everyone stands level: a place says nothing yet.
  const rank = place && place.played > 0 ? place.rank : null;
  const overall = opponent.rating === null ? null : formatNumber(opponent.rating);
  const about =
    overall !== null && rank !== null
      ? t('league.opponentOverallAndRank', { overall, rank })
      : overall !== null
        ? t('league.opponentOverall', { overall })
        : rank !== null
          ? t('league.opponentRank', { rank })
          : null;

  return (
    <WithError error={error}>
      <Ticket
        number={fixture.round}
        title={t('league.against', { team: opponent.name })}
        facts={[
          t(fixture.home.isUser ? 'league.roundHome' : 'league.roundAway', {
            round: fixture.round,
            rounds: season.rounds,
          }),
          ...(about ? [about] : []),
          ...(live ? [t('league.matchLeftOpen')] : []),
        ]}
        action={
          <Button
            label={live ? t('league.resumeMatch') : t('league.startMatch')}
            variant="dark"
            size="lg"
            full
            icon={live ? 'play' : 'soccer'}
            loading={starting}
            onPress={onStart}
          />
        }
      />
    </WithError>
  );
}

/** LG10: how the season ended, and the way into the next one. */
export function SeasonOverPanel({
  season,
  next,
  starting,
  error,
  onStart,
}: StartProps & { season: LeagueSeason; next: LeagueView['nextSeason'] }) {
  const t = useT();
  const own = season.table.find((row) => row.isUser);
  return (
    <Panel title={outcomeTitle(t, season.outcome ?? 'stayed', season.division, next?.division)} error={error}>
      <Txt variant="bodyStrong" tone="ink">
        {t('league.seasonOver', {
          number: season.number,
          rank: season.finalRank ?? own?.rank ?? 0,
          points: own?.points ?? 0,
        })}
      </Txt>
      {next ? (
        <Button
          label={t('league.startSeason', { number: next.number })}
          variant="dark"
          size="lg"
          full
          loading={starting}
          onPress={onStart}
          style={styles.action}
        />
      ) : null}
    </Panel>
  );
}

/** The finished seasons, newest first. */
export function PastSeasons({ seasons }: { seasons: LeagueView['history'] }) {
  const t = useT();
  if (!seasons.length) return null;
  return (
    <View>
      <Txt variant="h3" accessibilityRole="header" style={styles.pastTitle}>
        {t('league.historyTitle')}
      </Txt>
      {seasons.map((past) => (
        <View key={past.number} accessible style={styles.pastRow}>
          <View style={styles.fill}>
            <Txt variant="bodyStrong" numberOfLines={1}>
              {t('league.seasonLine', { division: divisionName(t, past.division), number: past.number })}
            </Txt>
            <Txt variant="small" tone="ash">
              {t('league.historyLine', { rank: past.rank, points: past.points })}
            </Txt>
          </View>
          <Txt variant="smallStrong" tone={OUTCOME_TONE[past.outcome]}>
            {t(`league.outcome.${past.outcome}`)}
          </Txt>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  block: { gap: space.md },
  panel: {
    paddingHorizontal: space.xl,
    paddingTop: space.lg,
    // The button clears the cut on the right.
    paddingBottom: PANEL_DROP + space.md,
    gap: space.sm,
  },
  action: { marginTop: space.sm },
  error: { paddingHorizontal: space.xl },
  pastTitle: { paddingHorizontal: space.xl, paddingBottom: space.sm },
  pastRow: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.xl,
    paddingVertical: space.sm,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
});
