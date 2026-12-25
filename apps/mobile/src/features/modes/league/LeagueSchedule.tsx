import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useLeagueRound } from '@/hooks/useLeague';
import { useT, type TFunction } from '@/i18n';
import { color, space } from '@/theme';
import type { LeagueFixture, LeagueGoal, LeagueSeason } from '@/types';
import { Button, EmptyState, hapticTap, Icon, IconButton, Loading, Notice, Sheet, Txt } from '@/ui';
import { opponentOf, ownResultOf, RESULT_TONE, scoreOf } from './leagueText';

function goalLine(t: TFunction, goal: LeagueGoal) {
  return goal.assistName
    ? t('league.goalAssisted', { minute: goal.minute, name: goal.name, assist: goal.assistName })
    : t('league.goal', { minute: goal.minute, name: goal.name });
}

/** One club of a match: its marker, its name and its goals; under them, who scored and who set them up. */
function FixtureSide({ fixture, side }: { fixture: LeagueFixture; side: 'home' | 'away' }) {
  const t = useT();
  const club = fixture[side];
  const own = Number((side === 'home' ? fixture.homeScore : fixture.awayScore) ?? 0);
  const other = Number((side === 'home' ? fixture.awayScore : fixture.homeScore) ?? 0);
  const finished = fixture.status === 'finished';
  const goals = finished ? (fixture.goals ?? []).filter((goal) => goal.side === side) : [];

  return (
    <View>
      <View style={styles.side}>
        <View style={[styles.marker, side === 'home' ? styles.markerHome : styles.markerAway]} />
        <Txt
          variant={finished && own > other ? 'bodyStrong' : 'body'}
          tone={finished && own < other ? 'ash' : 'ink'}
          numberOfLines={1}
          style={styles.fill}
        >
          {club.name}
        </Txt>
        {finished ? (
          <Txt variant="figure" tone={own < other ? 'ash' : 'ink'}>
            {own}
          </Txt>
        ) : null}
      </View>
      {goals.map((goal, index) => (
        <Txt key={index} variant="small" tone="ash" style={styles.goal}>
          {goalLine(t, goal)}
        </Txt>
      ))}
    </View>
  );
}

function FixtureRow({ fixture }: { fixture: LeagueFixture }) {
  const t = useT();
  const own = fixture.home.isUser || fixture.away.isUser;
  const names = { home: fixture.home.name, away: fixture.away.name };
  const said =
    fixture.status === 'finished'
      ? [
          t('league.fixtureFinishedA11y', {
            ...names,
            homeScore: fixture.homeScore ?? 0,
            awayScore: fixture.awayScore ?? 0,
          }),
          ...(fixture.goals ?? []).map((goal) => goalLine(t, goal)),
        ].join('. ')
      : t(fixture.status === 'live' ? 'league.fixtureLiveA11y' : 'league.fixtureScheduledA11y', names);

  return (
    <View
      accessible
      accessibilityLabel={own ? `${t('league.yours')}. ${said}` : said}
      style={[styles.fixture, own ? styles.fixtureOwn : null]}
    >
      <FixtureSide fixture={fixture} side="home" />
      <FixtureSide fixture={fixture} side="away" />
      {fixture.status === 'live' ? (
        <Txt variant="smallStrong" style={styles.goal}>
          {t('league.live')}
        </Txt>
      ) : null}
    </View>
  );
}

/** The user's 38 matches; pressing one shows its round. */
function OwnSchedule({
  season,
  shown,
  onPick,
}: {
  season: LeagueSeason;
  shown: number;
  onPick: (round: number) => void;
}) {
  const t = useT();
  return (
    <View>
      {season.fixtures.map((fixture) => {
        const opponent = opponentOf(fixture);
        const venue = t(fixture.home.isUser ? 'league.home' : 'league.away');
        const score = scoreOf(fixture);
        const result = ownResultOf(fixture);
        const status = score ?? (fixture.status === 'live' ? t('league.live') : t('league.scheduled'));
        return (
          <Pressable
            key={fixture.id}
            accessibilityRole="button"
            accessibilityState={{ selected: fixture.round === shown }}
            accessibilityLabel={t('league.ownFixtureA11y', {
              round: fixture.round,
              team: opponent.name,
              venue,
              status: result ? `${status}, ${t(`league.resultName.${result}`)}` : status,
            })}
            onPress={() => {
              hapticTap();
              onPick(fixture.round);
            }}
            style={({ pressed }) => [
              styles.ownRow,
              fixture.round === shown ? styles.ownRowShown : null,
              pressed ? styles.ownRowPressed : null,
            ]}
          >
            <Txt variant="figure" tone="ash" style={styles.ownRound}>
              {fixture.round}
            </Txt>
            <View style={styles.fill}>
              <Txt variant="bodyStrong" numberOfLines={1}>
                {opponent.name}
              </Txt>
              <Txt variant="small" tone="ash">
                {venue}
              </Txt>
            </View>
            {score && result ? (
              <Txt variant="figure" tone={RESULT_TONE[result]}>
                {score}
              </Txt>
            ) : fixture.status === 'live' ? (
              <Txt variant="smallStrong">{t('league.live')}</Txt>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** logic.md 1.11 LG5: one round at a time, all ten matches; it opens on the round to play next. */
export function LeagueSchedule({ season }: { season: LeagueSeason }) {
  const t = useT();
  // null: the round the season is at, also after it has moved on.
  const [picked, setPicked] = useState<number | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const round = picked ?? season.currentRound;
  const { data, error, refetch, isRefetching } = useLeagueRound(season.id, round);
  const label = t('league.round', { round, rounds: season.rounds });

  return (
    <View>
      <View style={styles.pager}>
        <IconButton
          icon="chevron-left"
          size={30}
          label={t('league.previousRoundA11y')}
          disabled={round <= 1}
          onPress={() => setPicked(round - 1)}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint={t('league.pickRoundA11y')}
          onPress={() => {
            hapticTap();
            setListOpen(true);
          }}
          style={({ pressed }) => [styles.pagerRound, pressed ? styles.pressed : null]}
        >
          <Txt variant="h3" numberOfLines={1}>
            {label}
          </Txt>
          <Icon name="chevron-down" size={20} tone="ash" />
        </Pressable>
        <IconButton
          icon="chevron-right"
          size={30}
          label={t('league.nextRoundA11y')}
          disabled={round >= season.rounds}
          onPress={() => setPicked(round + 1)}
        />
      </View>

      {!data ? (
        error ? (
          <View style={styles.padded}>
            <EmptyState
              title={t('league.roundLoadFailed')}
              hint={t('common.errorThenReload', { message: error.message })}
              actionLabel={isRefetching ? t('common.reloading') : t('common.reload')}
              onAction={() => void refetch()}
            />
          </View>
        ) : (
          <View style={styles.waiting}>
            <Loading label={t('league.roundLoading')} />
          </View>
        )
      ) : !data.fixtures.length ? (
        <View style={styles.padded}>
          <EmptyState
            title={t('league.roundEmpty')}
            hint={t('league.roundEmptyHint')}
            actionLabel={isRefetching ? t('common.reloading') : t('common.reload')}
            onAction={() => void refetch()}
          />
        </View>
      ) : (
        <>
          {error ? (
            <View style={styles.stale}>
              <Notice tone="error">{t('league.refreshFailed', { message: error.message })}</Notice>
              <Button label={t('common.reload')} variant="quiet" loading={isRefetching} onPress={() => void refetch()} />
            </View>
          ) : null}
          <Txt variant="small" tone="ash" style={styles.note}>
            {t('league.scheduleNote')}
          </Txt>
          {data.fixtures.map((fixture) => (
            <FixtureRow key={fixture.id} fixture={fixture} />
          ))}
        </>
      )}

      <Sheet
        visible={listOpen}
        onClose={() => setListOpen(false)}
        title={t('league.ownScheduleTitle')}
        hint={t('league.ownScheduleHint')}
        tall
      >
        <OwnSchedule
          season={season}
          shown={round}
          onPick={(next) => {
            setPicked(next);
            setListOpen(false);
          }}
        />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  padded: { paddingHorizontal: space.xl },
  waiting: { height: 260 },
  stale: { paddingHorizontal: space.xl, paddingBottom: space.md, gap: space.sm },
  note: { paddingHorizontal: space.xl, paddingBottom: space.sm },
  pressed: { opacity: 0.55 },

  pager: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.sm, paddingVertical: space.sm },
  pagerRound: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
  },

  fixture: {
    paddingHorizontal: space.xl,
    paddingVertical: space.md,
    gap: space.xs,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  fixtureOwn: { backgroundColor: color.cyanWash },
  side: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 24 },
  marker: { width: 10, height: 10 },
  markerHome: { backgroundColor: color.cyan },
  markerAway: { backgroundColor: color.ink },
  // Under the name of the club, not under its marker.
  goal: { paddingLeft: 10 + space.sm },

  ownRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.sm,
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  ownRowShown: { backgroundColor: color.cyanWash },
  ownRowPressed: { backgroundColor: color.fog },
  ownRound: { width: 30, textAlign: 'right' },
});
