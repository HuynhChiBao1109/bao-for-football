import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useAuth } from '@/hooks/useAuth';
import { useDailyLoginStatus } from '@/hooks/useDailyLogin';
import { useStory, useTour } from '@/hooks/useGameModes';
import { useLeague } from '@/hooks/useLeague';
import { useTeam } from '@/hooks/useTeam';
import { formatMoney, useT } from '@/i18n';
import { BRAND_NAME } from '@/lib/brand';
import { DEFAULT_CLUB_SOURCE, resolveMedia } from '@/lib/referenceImage';
import { color, space } from '@/theme';
import { Tut } from '@/tutorial/targets';
import { useTutorialActive } from '@/tutorial/tutorialContext';
import { Button, Confirm, GameImage, hapticTap, Icon, IconButton, Screen, Slab, Txt } from '@/ui';
import { DailyLoginSheet } from './DailyLoginSheet';
import {
  leagueProgressLabel,
  nextStoryFixture,
  nextTourFixture,
  storyProgressLabel,
  tourProgressLabel,
  type NextFixture,
} from './nextFixture';

type ModeRowProps = {
  name: string;
  status: string;
  statusTone?: 'ash' | 'goldInk' | 'smoke';
  onPress: () => void;
  tut: string;
};

function ModeRow({ name, status, statusTone = 'ash', onPress, tut }: ModeRowProps) {
  return (
    <Tut id={tut}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name}. ${status}`}
        onPress={() => {
          hapticTap();
          onPress();
        }}
        style={({ pressed }) => [styles.modeRow, pressed ? styles.modeRowPressed : null]}
      >
        <Txt variant="h2" numberOfLines={1}>
          {name}
        </Txt>
        <View style={styles.modeStatus}>
          <Txt variant="small" tone={statusTone} numberOfLines={1} style={styles.modeStatusText}>
            {status}
          </Txt>
          <Icon name="chevron-right" size={22} tone="smoke" />
        </View>
      </Pressable>
    </Tut>
  );
}

function FixturePanel({ fixture, loading, onPlay }: { fixture: NextFixture; loading: boolean; onPlay: () => void }) {
  const t = useT();

  if (loading && !fixture) {
    return (
      <Slab shape="drop" fill={color.cyanWash} style={styles.fixture}>
        <Txt variant="h3" tone="ash">
          {t('hub.fixtureLoading')}
        </Txt>
      </Slab>
    );
  }

  if (!fixture) {
    return (
      <Slab shape="drop" fill={color.cyan} style={styles.fixture}>
        <Txt variant="h1" tone="ink">
          {t('hub.fixtureNoneTitle')}
        </Txt>
        <Txt variant="bodyStrong" tone="ink">
          {t('hub.fixtureNoneBody')}
        </Txt>
      </Slab>
    );
  }

  // One sentence, whichever of the two facts is known.
  const facts =
    fixture.opponent && fixture.strength !== null
      ? t('hub.fixtureAgainstStrength', { team: fixture.opponent, strength: fixture.strength })
      : fixture.opponent
        ? t('hub.fixtureAgainst', { team: fixture.opponent })
        : fixture.strength !== null
          ? t('hub.fixtureStrength', { strength: fixture.strength })
          : null;

  return (
    <Slab shape="drop" fill={color.cyan} style={styles.fixture}>
      <Txt variant="bodyStrong" tone="ink">
        {fixture.context}
      </Txt>
      <Txt variant="h1" tone="ink" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7}>
        {fixture.title}
      </Txt>
      {facts ? (
        <Txt variant="body" tone="ink">
          {facts}
        </Txt>
      ) : null}
      <Button label={fixture.action} variant="dark" size="lg" icon="soccer" onPress={onPlay} style={styles.fixtureAction} />
    </Slab>
  );
}

export function HubScreen() {
  const router = useRouter();
  const t = useT();
  const queryClient = useQueryClient();
  const { setSession } = useAuth();
  const team = useTeam();
  const story = useStory(team.teamId);
  const tour = useTour(team.teamId);
  const league = useLeague(team.teamId);
  const dailyLogin = useDailyLoginStatus(team.teamId > 0);
  const tutorialActive = useTutorialActive();
  const [dailyOpen, setDailyOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const dailyAutoOpened = useRef(false);
  const firstFocus = useRef(true);

  // Money, rank and progress change in matches: refresh when coming back.
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      void queryClient.invalidateQueries({ queryKey: ['session'] });
      void queryClient.invalidateQueries({ queryKey: ['gameModes'] });
      void queryClient.invalidateQueries({ queryKey: ['playerCards'] });
      void queryClient.invalidateQueries({ queryKey: ['daily-login'] });
    }, [queryClient]),
  );

  // A waiting reward opens by itself once, unless the guided tour is leading.
  useEffect(() => {
    if (!team.teamId || tutorialActive || !dailyLogin.data?.canClaim || dailyAutoOpened.current) return;
    dailyAutoOpened.current = true;
    setDailyOpen(true);
  }, [dailyLogin.data?.canClaim, team.teamId, tutorialActive]);

  const fixture = nextStoryFixture(story.data) ?? nextTourFixture(tour.data?.countries);
  const fixtureLoading = story.isPending || tour.isPending;
  const daily = dailyLogin.data;
  const dailyStatus = !daily
    ? dailyLogin.isError
      ? t('common.loadFailed')
      : t('common.loading')
    : daily.completed
      ? t('hub.dailyAllClaimed')
      : daily.canClaim
        ? t('hub.dailyRewardWaiting', { day: daily.nextDay ?? '' })
        : t('hub.dailyClaimedDays', { claimed: daily.claimedDays });

  return (
    <Screen dock bleed>
      <Tut id="hub-status" style={styles.status}>
        <View style={styles.identity}>
          <GameImage
            source={resolveMedia(team.imgUrl)}
            fallback={DEFAULT_CLUB_SOURCE}
            size={56}
            label={t('hub.crestA11y', { team: team.teamName })}
          />
          <View style={styles.identityText}>
            <Txt variant="h2" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} accessibilityRole="header">
              {team.teamName}
            </Txt>
            {/* logic.md 1.9 OB7: the coach's own name; an account with no name at all gets the plain word alone. */}
            <Txt variant="small" tone="ash" numberOfLines={1}>
              {team.hasManagerName ? t('hub.coachLine', { name: team.managerName }) : team.managerName}
            </Txt>
          </View>
          {/* logic.md 29.3 SE1: the way into Settings. */}
          <IconButton icon="cog-outline" label={t('hub.openSettings')} tone="ash" size={22} onPress={() => router.push('/settings')} />
          <IconButton icon="logout" label={t('common.signOut')} tone="ash" size={22} onPress={() => setConfirmLogout(true)} />
        </View>
        <View style={styles.figures}>
          <View style={styles.figure}>
            <Txt variant="small" tone="ash">
              {t('hub.budget')}
            </Txt>
            <Txt variant="figure" tone="goldInk" numberOfLines={1} adjustsFontSizeToFit>
              {formatMoney(team.budget)}
            </Txt>
          </View>
          <View style={[styles.figure, styles.figureRight]}>
            <Txt variant="small" tone="ash">
              {t('hub.rankPoints')}
            </Txt>
            <Txt variant="figure" numberOfLines={1}>
              {formatMoney(team.rankPoint)}
            </Txt>
          </View>
        </View>
      </Tut>

      <FixturePanel
        fixture={fixture}
        loading={fixtureLoading}
        onPlay={() => router.push(fixture?.mode === 'tour' ? '/tour' : '/story')}
      />

      <View style={styles.modes}>
        <ModeRow
          name={t('hub.modeDaily')}
          status={dailyStatus}
          statusTone={daily?.canClaim ? 'goldInk' : 'ash'}
          onPress={() => setDailyOpen(true)}
          tut="hub-card-daily-login"
        />
        <ModeRow
          name="Story"
          status={story.isError ? t('common.loadFailed') : storyProgressLabel(story.data) || t('common.loading')}
          onPress={() => router.push('/story')}
          tut="hub-card-story"
        />
        <ModeRow
          name={t('hub.modeTour')}
          status={tour.isError ? t('common.loadFailed') : tourProgressLabel(tour.data?.countries) || t('common.loading')}
          onPress={() => router.push('/tour')}
          tut="hub-card-campaign"
        />
        {/* logic.md 1.11: the football league, seven divisions. */}
        <ModeRow
          name={t('league.title')}
          status={league.isError ? t('common.loadFailed') : leagueProgressLabel(league.data) || t('common.loading')}
          onPress={() => router.push('/league')}
          tut="hub-card-league"
        />
        <ModeRow
          name="PvP"
          status={t('hub.comingSoon')}
          statusTone="smoke"
          onPress={() => router.push('/pvp')}
          tut="hub-card-pvp"
        />
        {/* logic.md 1.10: the best starting lineups of all players. */}
        <ModeRow
          name={t('leaderboard.title')}
          status={t('hub.modeLeaderboardStatus')}
          onPress={() => router.push('/leaderboard')}
          tut="hub-card-leaderboard"
        />
        {/* logic.md 6.6 UI1: the club's home and away shirts. */}
        <ModeRow
          name={t('hub.modeKit')}
          status={t('hub.modeKitStatus')}
          onPress={() => router.push('/kit')}
          tut="hub-card-kit"
        />
      </View>

      <DailyLoginSheet
        visible={dailyOpen}
        onClose={() => setDailyOpen(false)}
        status={dailyLogin.data}
        isLoading={dailyLogin.isLoading}
        error={dailyLogin.error}
      />
      <Confirm
        visible={confirmLogout}
        title={t('hub.signOutTitle', { brand: BRAND_NAME })}
        message={t('hub.signOutMessage')}
        confirmLabel={t('common.signOut')}
        cancelLabel={t('hub.signOutStay')}
        onCancel={() => setConfirmLogout(false)}
        onConfirm={() => {
          setConfirmLogout(false);
          setSession(null);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  status: { paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: space.lg, gap: space.lg },
  identity: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  identityText: { flex: 1 },
  figures: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: color.line, paddingTop: space.md },
  figure: { flex: 1, gap: 2 },
  figureRight: { borderLeftWidth: 1, borderLeftColor: color.line, paddingLeft: space.lg },
  fixture: { paddingHorizontal: space.xl, paddingTop: space.xl, paddingBottom: 54, gap: space.xs },
  fixtureAction: { marginTop: space.md },
  modes: { paddingHorizontal: space.xl, paddingTop: space.sm },
  modeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 68,
    gap: space.md,
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  modeRowPressed: { backgroundColor: color.mist },
  modeStatus: { flexDirection: 'row', alignItems: 'center', gap: space.xs, flexShrink: 1 },
  modeStatusText: { flexShrink: 1, textAlign: 'right' },
});
