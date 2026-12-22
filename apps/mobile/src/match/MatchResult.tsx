/**
 * The final whistle: who won, what it paid, who grew. Drawn by the match
 * screen as a layer over everything (never a native Modal, so the guided tour
 * can point at it). Same rules and texts as the web client's result panel.
 */
import { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatMoney, getStageModeCopy } from '@/hooks/useGameModes';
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

  const title = won ? (modeCopy?.wonTitle ?? 'Chiến thắng') : (modeCopy?.lostTitle ?? 'Chưa qua màn');
  const message = won
    ? campaignCompletion?.campaignCompleted
      ? (modeCopy?.completed ?? 'Đã qua màn. Bạn đã hoàn thành chuỗi Campaign này.')
      : campaignCompletion?.nextStageUnlocked
        ? (modeCopy?.next ??
          `Đã qua màn ${campaignCompletion.completedLevel}. Màn ${campaignCompletion.unlockedLevel} đã được mở khoá.`)
        : 'Đã qua màn. Trận Campaign tiếp theo đã được mở khoá.'
    : modeCopy
      ? modeCopy.notCleared
      : draw
        ? 'Trận đấu hoà. Bạn cần thắng để qua màn này.'
        : 'Màn này vẫn bị khoá. Điều chỉnh đội hình rồi đá lại.';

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
              {modeCopy?.eyebrow ?? 'Kết quả Campaign'}
            </Txt>
          </View>

          <View
            accessible
            accessibilityLabel={`Tỉ số chung cuộc: ${homeTeamName} ${snapshot.homeScore}, ${awayTeamName} ${snapshot.awayScore}`}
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
                Phần thưởng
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
              <Button size="lg" full label={modeCopy?.continueLabel ?? 'Tiếp tục Campaign'} onPress={onContinue} />
            </Tut>
          ) : (
            <>
              <Button
                size="lg"
                full
                label={isRetrying ? 'Đang đặt lại…' : 'Đá lại trận'}
                disabled={isRetrying}
                onPress={onRetry}
              />
              <Tut id="match-result-continue">
                <Button
                  variant="quiet"
                  size="lg"
                  full
                  label={modeCopy?.backLabel ?? 'Về Campaign'}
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
          Kinh nghiệm
        </Txt>
        {levelUps > 0 ? (
          <Txt variant="smallStrong" tone="ok">
            {levelUps} cầu thủ lên cấp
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
                    Cấp {award.levelBefore} → {award.levelAfter}
                  </Txt>
                  {gained > 0 ? (
                    <Txt variant="small" tone="ash">
                      +{gained} chỉ số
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
  // Nearly solid: on white the match behind would smudge the page and thin the contrast of small text.
  veil: { backgroundColor: color.paper, opacity: 0.97 },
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
