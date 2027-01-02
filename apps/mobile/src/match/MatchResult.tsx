/**
 * The final whistle: who won, what it paid, who grew. Drawn by the match
 * screen as a layer over everything (never a native Modal, so the guided tour
 * can point at it). Same rules and texts as the web client's result panel.
 */
import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getStageModeCopy } from '@/hooks/useGameModes';
import { formatMoney, useT } from '@/i18n';
import {
  FULL_APPEARANCE_MINUTES,
  getSubstituteMinutes,
  listSubstitutions,
  type SubstitutionLine,
} from '@/lib/substitutions';
import { color, MAX_WIDTH, space } from '@/theme';
import { Tut, useTutMark } from '@/tutorial/targets';
import type { CampaignCompletion, GameMode, MatchSnapshot, PlayerProgressAward } from '@/types';
import { Button, Confetti, Enter, Icon, Notice, Slab, Txt } from '@/ui';
import { LeagueResultExtras, useLeagueWhere, type LeagueMatchOutcome } from './LeagueResult';
import { formatEventMinute } from './matchEvents';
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
  league,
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
  /** logic.md 1.11: set for a league match, which is told from the user's side and never replayed. */
  league?: LeagueMatchOutcome | null;
  /** logic.md 1.8 S11: fills {doi_nha}; replays the "Thắng" / "Thua" dialogue. */
  storyTeamName?: string | null;
  onReplayStory?: () => void;
  homeTeamName: string;
  awayTeamName: string;
}) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const reveal = useRef(new Animated.Value(0)).current;
  const won = league
    ? league.result === 'win'
    : (campaignCompletion?.stageCleared ?? snapshot.homeScore > snapshot.awayScore);
  const draw = snapshot.homeScore === snapshot.awayScore;
  const rewardGranted = campaignCompletion?.rewardGranted ?? reward;
  // logic.md 1.7 / 1.8: the tour and the story use their own words.
  const modeCopy = getStageModeCopy(campaignCompletion?.mode ?? mode);
  const leagueWhere = useLeagueWhere(league?.context);

  // logic.md 7.9 GT9: the final frame knows every substitution of the match (TH8).
  const substitutions = useMemo(() => listSubstitutions(snapshot), [snapshot]);
  const substituteMinutes = useMemo(() => getSubstituteMinutes(snapshot), [snapshot]);

  // The tour reads this to pick its "lost" wording.
  useTutMark('match-result-retry', !won && !league);

  useEffect(() => {
    Animated.timing(reveal, {
      toValue: 1,
      duration: 220,
      easing: Easing.out(Easing.quad),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [reveal]);

  const title = league
    ? t(`league.result.title.${league.result}`)
    : won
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
      {won ? <Confetti gold /> : null}
      <Tut id="match-result" style={styles.column}>
        <ScrollView
          style={styles.fill}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.heading}>
            {won ? (
              <Enter from="pop" delay={120}>
                <Slab shape="skew" glow fill={color.blue} style={styles.titleSlab}>
                  <Txt variant="h1" tone="ink" accessibilityRole="header">
                    {title}
                  </Txt>
                </Slab>
              </Enter>
            ) : (
              <Txt variant="h1" accessibilityRole="header">
                {title}
              </Txt>
            )}
            <Txt variant="small" tone="ash">
              {leagueWhere ?? modeCopy?.eyebrow ?? t('match.result.eyebrow')}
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
              <Enter delay={220}>
                <Txt variant="hero">{snapshot.homeScore}</Txt>
              </Enter>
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
              <Enter delay={340}>
                <Txt variant="hero">{snapshot.awayScore}</Txt>
              </Enter>
              <View style={styles.scoreTeam}>
                <Txt variant="small" tone="ash" numberOfLines={1} style={styles.shrink}>
                  {awayTeamName}
                </Txt>
                <View style={[styles.marker, styles.markerAway]} />
              </View>
            </View>
          </View>

          {league?.completion ? (
            <LeagueResultExtras completion={league.completion} />
          ) : (
            <Txt variant="body" tone="ash">
              {league ? t('league.result.pending') : message}
            </Txt>
          )}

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

          <SubstitutionList lines={substitutions} homeTeamName={homeTeamName} awayTeamName={awayTeamName} />

          <PlayerProgressList
            awards={playerProgress}
            minutes={substituteMinutes}
            substitutes={substitutions.length}
          />

          {retryError ? <Notice tone="error">{retryError}</Notice> : null}
        </ScrollView>

        <View style={styles.actions}>
          {won || league ? (
            <Tut id="match-result-continue">
              <Button
                size="lg"
                full
                label={league ? t('league.result.continue') : (modeCopy?.continueLabel ?? t('match.result.continue'))}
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

/** logic.md 7.9 GT9: every substitution of the match with its minute, both teams, in the order they were made. */
function SubstitutionList({
  lines,
  homeTeamName,
  awayTeamName,
}: {
  lines: SubstitutionLine[];
  homeTeamName: string;
  awayTeamName: string;
}) {
  const t = useT();
  if (!lines.length) return null;

  return (
    <View>
      <View style={styles.progressHead}>
        <Txt variant="title" style={styles.fill}>
          {t('substitutions.resultTitle')}
        </Txt>
      </View>
      {lines.map((line) => (
        <View
          key={line.key}
          accessible
          accessibilityLabel={t('substitutions.resultRowA11y', {
            minute: Math.floor(line.minute),
            team: line.side === 'home' ? homeTeamName : awayTeamName,
            on: line.onName,
            off: line.offName,
          })}
          style={styles.progressRow}
        >
          <Txt variant="figureSm" tone="ash" style={styles.subMinute}>
            {formatEventMinute(line.minute)}
          </Txt>
          <View style={[styles.marker, line.side === 'home' ? styles.markerHome : styles.markerAway]} />
          <View style={styles.fill}>
            <View style={styles.subName}>
              <Icon name="arrow-up-bold" size={14} tone="ok" />
              <Txt variant="body" numberOfLines={1} style={styles.shrink}>
                {line.onName}
              </Txt>
            </View>
            <View style={styles.subName}>
              <Icon name="arrow-down-bold" size={14} tone="danger" />
              <Txt variant="small" tone="ash" numberOfLines={1} style={styles.shrink}>
                {line.offName}
              </Txt>
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

/**
 * logic.md 5.8: EXP each player got, level-ups first. `minutes` (logic.md 7.9
 * NR5): minutes on the pitch of those who came on or went off; under 45 the
 * row says its EXP was counted by the minute. `substitutes`: how many came on,
 * so the list has room for them beside the eleven.
 */
function PlayerProgressList({
  awards,
  minutes,
  substitutes,
}: {
  awards: PlayerProgressAward[];
  minutes: Map<string, number>;
  substitutes: number;
}) {
  const t = useT();
  if (!awards.length) return null;
  const rows = [...awards]
    .filter((award) => award.expGained > 0 || award.levelAfter > award.levelBefore)
    .sort(
      (left, right) =>
        right.levelAfter - right.levelBefore - (left.levelAfter - left.levelBefore) ||
        right.expGained - left.expGained,
    )
    .slice(0, 11 + substitutes);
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
        const played = minutes.get(String(award.userPlayerId));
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
                  {Number(award.pointsGained ?? 0) > 0 ? (
                    <Txt variant="small" tone="ash">
                      {t('match.result.pointsGained', { count: Number(award.pointsGained) })}
                    </Txt>
                  ) : null}
                </View>
              ) : null}
              {played !== undefined && played < FULL_APPEARANCE_MINUTES ? (
                <Txt variant="small" tone="ash">
                  {t('substitutions.expByMinutes', { count: Math.floor(played) })}
                </Txt>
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
  subMinute: { width: 30 },
  subName: { flexDirection: 'row', alignItems: 'center', gap: space.xs },

  actions: {
    paddingHorizontal: space.xl,
    paddingTop: space.md,
    paddingBottom: space.md,
    gap: space.sm,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
});
