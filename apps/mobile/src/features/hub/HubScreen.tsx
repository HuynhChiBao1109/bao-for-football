import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { bannerIsOpen } from '@/features/market/marketFormat';
import { useAuth } from '@/hooks/useAuth';
import { useDailyLoginStatus } from '@/hooks/useDailyLogin';
import { useStory, useTour } from '@/hooks/useGameModes';
import { useGachaBanners } from '@/hooks/useGacha';
import { useLeaderboard } from '@/hooks/useLeaderboard';
import { useLeague } from '@/hooks/useLeague';
import { useTeam } from '@/hooks/useTeam';
import { useT } from '@/i18n';
import { BRAND_NAME } from '@/lib/brand';
import { uiArt } from '@/lib/uiArt';
import { color, DOCK_HEIGHT, space } from '@/theme';
import { Tut } from '@/tutorial/targets';
import { useTutorialActive } from '@/tutorial/tutorialContext';
import { Confirm, Enter, Icon, Meter, Screen, TiltCard, Txt, useLively, useLoop } from '@/ui';
import { EASE_IN_OUT } from '@/ui/motion';
import { DailyLoginSheet } from './DailyLoginSheet';
import { BannerPoster, HubBackdrop, HubTopBar, ModeCard, RailButton, TeamPower } from './HubParts';
import {
  currentChapter,
  leagueProgressLabel,
  nextStoryFixture,
  nextTourFixture,
  storyProgressLabel,
  tourProgressLabel,
  type NextFixture,
} from './nextFixture';

/** The heights the picture has to leave room for (points). */
const TOP_BAR = 92;
const CARDS = 284;
const GAP = 8;
/** The side buttons need this much, also on a short phone: the page scrolls then. */
const MIN_PICTURE = 300;

/** The card on the left: the match to play next, or where to go when there is none. */
function NextMatchCard({ fixture, loading, onPlay }: { fixture: NextFixture; loading: boolean; onPlay: () => void }) {
  const t = useT();
  const nudge = useLoop(useLively(), 620, { yoyo: true, easing: EASE_IN_OUT });
  const title = fixture ? fixture.title : loading ? t('hub.fixtureLoading') : t('hub.fixtureNoneTitle');
  // One sentence, whichever of the two facts is known.
  const facts =
    fixture?.opponent && fixture.strength !== null
      ? t('hub.fixtureAgainstStrength', { team: fixture.opponent, strength: fixture.strength })
      : fixture?.opponent
        ? t('hub.fixtureAgainst', { team: fixture.opponent })
        : fixture && fixture.strength !== null
          ? t('hub.fixtureStrength', { strength: fixture.strength })
          : null;

  return (
    <TiltCard
      tint="blue"
      art={uiArt('card-match')}
      icon="soccer"
      shine
      onPress={onPlay}
      accessibilityLabel={[t('hub.nextMatch'), title, facts, fixture?.action].filter(Boolean).join('. ')}
      style={styles.match}
    >
      <Txt variant="h2" tone="white" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7} style={styles.shade}>
        {title}
      </Txt>
      {facts ? (
        <Txt variant="small" tone="white" numberOfLines={2}>
          {facts}
        </Txt>
      ) : null}
      {fixture ? (
        <View style={styles.play}>
          <Txt variant="h3" tone="white" style={styles.shade}>
            {fixture.action}
          </Txt>
          <Animated.View
            style={{ transform: [{ translateX: nudge.interpolate({ inputRange: [0, 1], outputRange: [0, 7] }) }] }}
          >
            <Icon name="chevron-double-right" size={26} tone="white" />
          </Animated.View>
        </View>
      ) : null}
    </TiltCard>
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
  const leaderboard = useLeaderboard();
  const banners = useGachaBanners();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();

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
      void queryClient.invalidateQueries({ queryKey: ['leaderboard'] });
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
  const rewardWaiting = Boolean(dailyLogin.data?.canClaim);
  const banner = banners.data?.find(bannerIsOpen);
  const power = leaderboard.data?.me?.overall ?? null;
  const chapter = currentChapter(story.data);
  const storyStatus = story.isError ? t('common.loadFailed') : storyProgressLabel(story.data) || t('common.loading');
  const tourStatus = tour.isError
    ? t('common.loadFailed')
    : tourProgressLabel(tour.data?.countries) || t('common.loading');
  const leagueStatus = league.isError ? t('common.loadFailed') : leagueProgressLabel(league.data) || t('common.loading');
  // What is left between the top bar and the cards belongs to the picture.
  const picture = Math.max(MIN_PICTURE, height - insets.top - insets.bottom - DOCK_HEIGHT - TOP_BAR - CARDS - space.xl - GAP);

  return (
    <Screen dock bleed backdrop={<HubBackdrop />}>
      <HubTopBar team={team} onSignOut={() => setConfirmLogout(true)} />

      <View style={[styles.picture, { height: picture }]}>
        <View style={styles.rail}>
          <Enter from="left" delay={120}>
            <RailButton
              icon="gift"
              label={t('hub.railDaily')}
              a11y={rewardWaiting ? t('hub.railWaiting', { name: t('hub.modeDaily') }) : t('hub.modeDaily')}
              waiting={rewardWaiting}
              onPress={() => setDailyOpen(true)}
              tut="hub-card-daily-login"
            />
          </Enter>
          {/* logic.md 1.10: the best starting lineups of all players. */}
          <Enter from="left" delay={190}>
            <RailButton
              icon="trophy"
              label={t('hub.railLeaderboard')}
              a11y={t('leaderboard.title')}
              onPress={() => router.push('/leaderboard')}
              tut="hub-card-leaderboard"
            />
          </Enter>
          {/* logic.md 6.6 UI1: the club's home and away shirts. */}
          <Enter from="left" delay={260}>
            <RailButton
              icon="hanger"
              label={t('hub.railKit')}
              a11y={t('hub.modeKit')}
              onPress={() => router.push('/kit')}
              tut="hub-card-kit"
            />
          </Enter>
          <Enter from="left" delay={330}>
            <RailButton
              icon="cart"
              label={t('hub.railShop')}
              a11y={t('hub.railShop')}
              onPress={() => router.push('/market?tab=shop')}
              tut={banner ? 'hub-card-shop' : ['hub-card-shop', 'hub-card-gacha']}
            />
          </Enter>
        </View>
        <View style={styles.side}>
          {banner ? (
            <Enter from="right" delay={260}>
              <Tut id="hub-card-gacha">
                <BannerPoster banner={banner} onPress={() => router.push('/market?tab=gacha')} />
              </Tut>
            </Enter>
          ) : (
            <View />
          )}
          {power !== null ? (
            <Enter from="pop" delay={420}>
              <TeamPower value={power} />
            </Enter>
          ) : null}
        </View>
      </View>

      <View style={styles.cards}>
        <View style={styles.left}>
          <Enter delay={200} style={styles.match}>
            <NextMatchCard
              fixture={fixture}
              loading={fixtureLoading}
              onPlay={() => router.push(fixture?.mode === 'tour' ? '/tour' : '/story')}
            />
          </Enter>
          <Enter delay={380} style={styles.story}>
            <Tut id="hub-card-story" style={styles.fill}>
              <TiltCard
                tint="navy"
                art={uiArt('card-story')}
                icon="book-open-page-variant"
                quiet
                onPress={() => router.push('/story')}
                accessibilityLabel={`Story. ${storyStatus}`}
                style={styles.fill}
              >
                <Txt variant="h3" tone="white" numberOfLines={1}>
                  Story
                </Txt>
                <Txt variant="small" tone="white" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                  {storyStatus}
                </Txt>
                {chapter && chapter.stages.length > 0 ? (
                  <View style={styles.meter}>
                    <Meter value={chapter.clearedCount / chapter.stages.length} tone="gold" track="deepDown" height={5} />
                  </View>
                ) : null}
              </TiltCard>
            </Tut>
          </Enter>
        </View>
        <View style={styles.right}>
          {/* logic.md 1.11: the football league, seven divisions. */}
          <Enter delay={290} style={styles.mode}>
            <Tut id="hub-card-league" style={styles.fill}>
              <ModeCard
                tint="violet"
                slot="card-league"
                icon="trophy"
                name={t('league.title')}
                status={leagueStatus}
                onPress={() => router.push('/league')}
              />
            </Tut>
          </Enter>
          <Enter delay={380} style={styles.mode}>
            <Tut id="hub-card-campaign" style={styles.fill}>
              <ModeCard
                tint="amber"
                slot="card-tour"
                icon="earth"
                name={t('hub.modeTour')}
                status={tourStatus}
                onPress={() => router.push('/tour')}
              />
            </Tut>
          </Enter>
          <Enter delay={470} style={styles.pvp}>
            <Tut id="hub-card-pvp" style={styles.fill}>
              <ModeCard
                tint="navy"
                slot="card-pvp"
                icon="sword-cross"
                name="PvP"
                status={t('hub.comingSoon')}
                quiet
                onPress={() => router.push('/pvp')}
              />
            </Tut>
          </Enter>
        </View>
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
  picture: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: space.md },
  rail: { gap: GAP },
  side: { flex: 1, justifyContent: 'space-between', alignItems: 'flex-end', paddingBottom: space.md },
  cards: { flexDirection: 'row', gap: GAP, paddingHorizontal: space.md, height: CARDS },
  left: { flex: 1.1, gap: GAP },
  right: { flex: 1, gap: GAP },
  match: { flex: 1 },
  story: { height: 92 },
  mode: { flex: 1 },
  pvp: { height: 68 },
  fill: { flex: 1 },
  play: { flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: space.xs },
  // Figures on a picture keep their edge.
  shade: { textShadowColor: color.deep, textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 4 },
  meter: { marginTop: 5, marginRight: space.xl },
});
