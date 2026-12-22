/**
 * The final whistle: who won, what it paid, who grew. Drawn by the match
 * screen as a layer over everything (never a native Modal, so the guided tour
 * can point at it). Same rules and texts as the web client's result panel.
 */
import { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getStageModeCopy } from '@/hooks/useGameModes';
import { formatMoney, useT } from '@/i18n';
import { color, MAX_WIDTH, space } from '@/theme';
import { Tut, useTutMark } from '@/tutorial/targets';
import type { CampaignCompletion, GameMode, MatchSnapshot, PlayerProgressAward } from '@/types';
import { Button, Notice, Slab, Txt } from '@/ui';
import { StageResultExtras } from './StageResultExtras';

export function MatchResultOverlay({
  snapshot,
  reward,
  isRetrying,
  retryError,
  onRetry,
  onContinue,
  campaignCompletion,
  playerProgress = [],
  mode,
  storyTeamName,
  onReplayStory,
  homeTeamName,
  awayTeamName,
}: {
  snapshot: MatchSnapshot;
  reward: number;
  isRetrying: boolean;
  retryError?: string;
  onRetry: () => void;
  onContinue: () => void;
  campaignCompletion?: CampaignCompletion | null;
  playerProgress?: PlayerProgressAward[];
  mode?: GameMode;
  /** logic.md 1.8 S11: fills {doi_nha}; replays the "Thắng" / "Thua" dialogue. */
  storyTeamName?: string | null;
  onReplayStory?: () => void;
  homeTeamName: string;
  awayTeamName: string;
}) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const reveal = useRef(new Animated.Value(0)).current;
  const won = campaignCompletion?.stageCleared ?? snapshot.homeScore > snapshot.awayScore;
  const draw = snapshot.homeScore === snapshot.awayScore;
  const rewardGranted = campaignCompletion?.rewardGranted ?? reward;
  // logic.md 1.7 / 1.8: the tour and the story use their own words.
  const modeCopy = getStageModeCopy(campaignCompletion?.mode ?? mode);

  // The tour reads this to pick its "lost" wording.
  useTutMark('match-result-retry', !won);

  useEffect(() => {
    Animated.timing(reveal, {
      toValue: 1,
      duration: 220,
      easing: Easing.out(Easing.quad),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [reveal]);

  const title = won
    ? (modeCopy?.wonTitle ?? t('match.result.wonTitle'))
    : (modeCopy?.lostTitle ?? t('match.result.lostTitle'));
  const message = won
    ? campaignCompletion?.campaignCompleted
      ? (modeCopy?.completed ?? t('match.result.campaignCompleted'))
      : campaignCompletion?.nextStageUnlocked
        ? (modeCopy?.next ??
          t('match.result.nextStageUnlocked', {
            completed: campaignCompletion.completedLevel,
            unlocked: String(campaignCompletion.unlockedLevel),
          }))
        : t('match.result.nextMatchUnlocked')
    : modeCopy
      ? modeCopy.notCleared
      : draw
        ? t('match.result.draw')
        : t('match.result.lost');

  return (
    <Animated.View
      accessibilityViewIsModal
      // Nothing under the result can be pressed.
      onStartShouldSetResponder={() => true}
      style={[StyleSheet.absoluteFill, { opacity: reveal, paddingTop: insets.top, paddingBottom: insets.bottom }]}
    >
      <View style={[StyleSheet.absoluteFill, styles.veil]} />
      <Tut id="match-result" style={styles.column}>
        <ScrollView
          style={styles.fill}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.heading}>
            {won ? (
              <Slab shape="skew" fill={color.cyan} style={styles.titleSlab}>
                <Txt variant="h1" tone="ink" accessibilityRole="header">
                  {title}
                </Txt>
              </Slab>
            ) : (
              <Txt variant="h1" accessibilityRole="header">
                {title}
              </Txt>
            )}
            <Txt variant="small" tone="ash">
              {modeCopy?.eyebrow ?? t('match.result.eyebrow')}
            </Txt>
          </View>

          <View
            accessible
            accessibilityLabel={t('match.result.finalScoreA11y', {
              home: homeTeamName,
              homeScore: snapshot.homeScore,
              away: awayTeamName,
              awayScore: snapshot.awayScore,
            })}
            style={styles.score}
          >
            <View style={styles.scoreSide}>
              <Txt variant="hero">{snapshot.homeScore}</Txt>
              <View style={styles.scoreTeam}>
                <View style={[styles.marker, styles.markerHome]} />
                <Txt variant="small" tone="ash" numberOfLines={1} style={styles.shrink}>
                  {homeTeamName}
                </Txt>
              </View>
            </View>
            <Txt variant="hero" tone="smoke">
              :
            </Txt>
            <View style={[styles.scoreSide, styles.scoreSideAway]}>
              <Txt variant="hero">{snapshot.awayScore}</Txt>
              <View style={styles.scoreTeam}>
                <Txt variant="small" tone="ash" numberOfLines={1} style={styles.shrink}>
                  {awayTeamName}
                </Txt>
                <View style={[styles.marker, styles.markerAway]} />
              </View>
            </View>
          </View>

          <Txt variant="body" tone="ash">
            {message}
          </Txt>

          <StageResultExtras completion={campaignCompletion} teamName={storyTeamName} onReplayStory={onReplayStory} />

          {won && rewardGranted > 0 ? (
            <View style={styles.reward}>
              <Txt variant="body" style={styles.fill}>
                {t('match.result.reward')}
              </Txt>
              <Txt variant="figure" tone="goldInk">
                +{formatMoney(rewardGranted)}
              </Txt>
            </View>
          ) : null}

          <PlayerProgressList awards={playerProgress} />

          {retryError ? <Notice tone="error">{retryError}</Notice> : null}
        </ScrollView>

        <View style={styles.actions}>
          {won ? (
            <Tut id="match-result-continue">
              <Button
                size="lg"
                full
                label={modeCopy?.continueLabel ?? t('match.result.continue')}
                onPress={onContinue}
              />
            </Tut>
          ) : (
            <>
              <Button
                size="lg"
                full
                label={isRetrying ? t('match.result.replaying') : t('match.result.replay')}
                disabled={isRetrying}
                onPress={onRetry}
              />
              <Tut id="match-result-continue">
                <Button
                  variant="quiet"
                  size="lg"
                  full
                  label={modeCopy?.backLabel ?? t('match.result.back')}
                  onPress={onContinue}
                />
              </Tut>
            </>
          )}
        </View>
      </Tut>
    </Animated.View>
  );
}

/** logic.md 5.8: EXP each player got, level-ups first. */
function PlayerProgressList({ awards }: { awards: PlayerProgressAward[] }) {
  const t = useT();
  if (!awards.length) return null;
  const rows = [...awards]
    .filter((award) => award.expGained > 0 || award.levelAfter > award.levelBefore)
    .sort(
      (left, right) =>
        right.levelAfter - right.levelBefore - (left.levelAfter - left.levelBefore) ||
        right.expGained - left.expGained,
    )
    .slice(0, 11);
  const levelUps = awards.filter((award) => award.levelAfter > award.levelBefore).length;
  if (!rows.length) return null;

  return (
    <View>
      <View style={styles.progressHead}>
        <Txt variant="title" style={styles.fill}>
          {t('match.result.experience')}
        </Txt>
        {levelUps > 0 ? (
          <Txt variant="smallStrong" tone="ok">
            {t('match.result.levelUps', { count: levelUps })}
          </Txt>
        ) : null}
      </View>
      {rows.map((award) => {
        const levelled = award.levelAfter > award.levelBefore;
        const gained = Object.values(award.statGains ?? {}).reduce((sum, value) => sum + Number(value), 0);
        return (
          <View key={award.userPlayerId} style={styles.progressRow}>
            <View style={styles.fill}>
              <Txt variant={levelled ? 'bodyStrong' : 'body'} numberOfLines={1}>
                {award.name}
              </Txt>
              {levelled ? (
                <View style={styles.progressFacts}>
                  <Txt variant="small" tone="ok">
                    {t('match.result.levelChange', { before: award.levelBefore, after: award.levelAfter })}
                  </Txt>
                  {gained > 0 ? (
                    <Txt variant="small" tone="ash">
                      {t('match.result.attributesGained', { count: gained })}
                    </Txt>
                  ) : null}
                </View>
              ) : null}
            </View>
            <Txt variant="figureSm" tone={levelled ? 'ink' : 'ash'}>
              +{formatMoney(award.expGained)} EXP
            </Txt>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  shrink: { flexShrink: 1 },
  // Solid: on white, anything of the match showing through reads as a smudge.
  veil: { backgroundColor: color.paper },
  column: { flex: 1, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' },
  content: { paddingHorizontal: space.xl, paddingTop: space.xxl, paddingBottom: space.xl, gap: space.lg },

  heading: { gap: space.sm, alignItems: 'flex-start' },
  titleSlab: { paddingHorizontal: space.xl, paddingVertical: space.sm },

  score: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  scoreSide: { flex: 1, alignItems: 'flex-start' },
  scoreSideAway: { alignItems: 'flex-end' },
  scoreTeam: { flexDirection: 'row', alignItems: 'center', gap: space.sm, maxWidth: '100%' },
  marker: { width: 10, height: 10 },
  markerHome: { backgroundColor: color.cyan },
  markerAway: { backgroundColor: color.ink },

  reward: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderTopWidth: 1,
    borderTopColor: color.line,
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },

  progressHead: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingBottom: space.sm },
  progressRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.sm,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  progressFacts: { flexDirection: 'row', alignItems: 'center', gap: space.md },

  actions: {
    paddingHorizontal: space.xl,
    paddingTop: space.md,
    paddingBottom: space.md,
    gap: space.sm,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
});
