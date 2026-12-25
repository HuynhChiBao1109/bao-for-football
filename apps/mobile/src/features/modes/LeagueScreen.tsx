import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLeague, useStartLeagueMatch, useStartLeagueSeason } from '@/hooks/useLeague';
import { useTeam } from '@/hooks/useTeam';
import { useT } from '@/i18n';
import { space } from '@/theme';
import type { LeagueSeason } from '@/types';
import { Button, EmptyState, hapticWarning, Loading, Notice, Screen, ScreenHeader, Segmented } from '@/ui';
import { JoinPanel, NextMatchPanel, PastSeasons, SeasonOverPanel } from './league/LeaguePanels';
import { LeaguePlayers } from './league/LeaguePlayers';
import { LeagueSchedule } from './league/LeagueSchedule';
import { LeagueTable } from './league/LeagueTable';
import { divisionName } from './league/leagueText';

type LeagueTab = 'table' | 'schedule' | 'goals' | 'assists';

/** The four views of a season, running or over. */
function SeasonViews({ season }: { season: LeagueSeason }) {
  const t = useT();
  const [tab, setTab] = useState<LeagueTab>('table');
  const tabs = useMemo(
    () => [
      { value: 'table' as const, label: t('league.tabTable') },
      { value: 'schedule' as const, label: t('league.tabSchedule') },
      { value: 'goals' as const, label: t('league.tabGoals') },
      { value: 'assists' as const, label: t('league.tabAssists') },
    ],
    [t],
  );

  return (
    <View>
      <View style={styles.tabs}>
        <Segmented options={tabs} value={tab} onChange={setTab} />
      </View>
      {tab === 'table' ? (
        <LeagueTable season={season} />
      ) : tab === 'schedule' ? (
        <LeagueSchedule season={season} />
      ) : (
        <LeaguePlayers rows={tab === 'goals' ? season.topScorers : season.topAssists} by={tab} />
      )}
    </View>
  );
}

/**
 * logic.md 1.11: the football league. On top the one thing to do now (join,
 * play the match of the round, enter the next season), under it the table, the
 * fixtures and the best players of the season, then the past seasons.
 */
export function LeagueScreen() {
  const t = useT();
  const router = useRouter();
  const queryClient = useQueryClient();
  const team = useTeam();
  const { data, error, refetch, isRefetching } = useLeague(team.teamId);
  const startSeason = useStartLeagueSeason(team.teamId);
  const resumeMatch = useStartLeagueMatch();
  const firstFocus = useRef(true);

  // A match moves the whole round: refresh when coming back from one.
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      void queryClient.invalidateQueries({ queryKey: ['gameModes'] });
    }, [queryClient]),
  );

  const season = data?.season ?? null;
  const hint = season
    ? t('league.seasonLine', { division: divisionName(t, season.division), number: season.number })
    : t('league.introHint');
  const header = <ScreenHeader title={t('league.title')} hint={hint} />;

  if (!data) {
    return (
      <Screen header={header}>
        {error ? (
          <EmptyState
            title={t('league.loadFailed')}
            hint={t('common.errorThenReload', { message: error.message })}
            actionLabel={isRefetching ? t('common.reloading') : t('common.reload')}
            onAction={() => void refetch()}
          />
        ) : (
          <Loading label={t('league.loading')} />
        )}
      </Screen>
    );
  }

  const enter = {
    starting: startSeason.isPending,
    error: startSeason.error?.message ?? '',
    onStart: () => startSeason.mutate(undefined, { onError: () => hapticWarning() }),
  };
  const next = season?.status === 'active' ? season.next : null;

  async function play() {
    if (!next) return;
    if (next.status !== 'live') {
      router.push({ pathname: '/pre-match', params: { leagueFixtureId: String(next.id) } });
      return;
    }
    try {
      // LG6: the lineup is on the pitch already, so straight back to the match. The start
      // call answers with the same match, ready to run again also after the server restarted.
      const match = await resumeMatch.mutateAsync({ fixtureId: next.id });
      router.push({ pathname: '/match/[id]', params: { id: String(match.matchId) } });
    } catch {
      // The reason is shown from resumeMatch.error.
      hapticWarning();
    }
  }

  return (
    <Screen bleed header={header} contentStyle={styles.content}>
      {error ? (
        <View style={styles.notices}>
          <Notice tone="error">{t('league.refreshFailed', { message: error.message })}</Notice>
          <Button label={t('common.reload')} variant="quiet" loading={isRefetching} onPress={() => void refetch()} />
        </View>
      ) : null}

      {!season ? (
        <JoinPanel division={data.nextSeason?.division ?? 5} {...enter} />
      ) : season.status === 'finished' ? (
        <SeasonOverPanel season={season} next={data.nextSeason} {...enter} />
      ) : next ? (
        <NextMatchPanel
          season={season}
          fixture={next}
          starting={resumeMatch.isPending}
          error={resumeMatch.error?.message ?? ''}
          onStart={() => void play()}
        />
      ) : null}

      {/* A new season starts on its table and on its own current round. */}
      {season ? <SeasonViews key={season.id} season={season} /> : null}

      {/* The season that has just ended is told by the plane on top. */}
      <PastSeasons seasons={data.history.filter((past) => past.number !== season?.number)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.lg },
  notices: { paddingHorizontal: space.xl, gap: space.sm },
  // Four views need the width: the labels stay whole on a 320 point phone.
  tabs: { paddingHorizontal: space.md },
});
