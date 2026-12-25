import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StoryDialogue } from '@/components/StoryDialogue';
import { formatMoney, useReplayStage, useStartStoryChapter, useStory } from '@/hooks/useGameModes';
import { useTeam } from '@/hooks/useTeam';
import { useT } from '@/i18n';
import { space } from '@/theme';
import type { StoryChapterView, StoryStageView } from '@/types';
import { Button, EmptyState, hapticWarning, Loading, Notice, Screen, ScreenHeader, Txt } from '@/ui';
import { ScreenMark, SummaryStrip } from './parts';
import { AuthorNotes } from './story/AuthorNotes';
import { ChapterStrip } from './story/ChapterStrip';
import { StageRun, stageStatus, stageToPlay } from './story/StageRun';
import { StageSheet } from './story/StageSheet';
import { useRunScroll } from './useRunScroll';

/** S11: the dialogue on screen; `play` starts the match after the last step. */
type DialogueState = { chapter: StoryChapterView; stage: StoryStageView; play: boolean };

/**
 * logic.md 1.8: story chapters and stages from story.md, laid out as a season:
 * the chapters across the top, the stages of the chosen one as a run of
 * fixtures, and the stage to play now as the cyan ticket. "Mở đầu" plays as a
 * dialogue (S11) before the match.
 */
export function StoryScreen() {
  const t = useT();
  const router = useRouter();
  const queryClient = useQueryClient();
  const insets = useSafeAreaInsets();
  const team = useTeam();
  const { data, isPending, error, refetch, isRefetching } = useStory(team.teamId);
  const startChapter = useStartStoryChapter(team.teamId);
  const replayStage = useReplayStage();
  const [pickedChapter, setPickedChapter] = useState<string | null>(null);
  // The key stays while the sheet closes, so its content does not vanish mid-slide.
  const [sheet, setSheet] = useState<{ key: string | null; open: boolean }>({ key: null, open: false });
  const [startError, setStartError] = useState('');
  const [dialogue, setDialogue] = useState<DialogueState | null>(null);
  const firstFocus = useRef(true);

  // A match changes the stages: refresh when coming back from one.
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      void queryClient.invalidateQueries({ queryKey: ['gameModes'] });
      // Levels and points move in matches (logic.md 1.9 TU6 reads them here).
      void queryClient.invalidateQueries({ queryKey: ['playerCards'] });
    }, [queryClient]),
  );

  const chapters = useMemo(() => data?.chapters ?? [], [data]);
  const issues = data?.issues ?? [];
  const chapter =
    chapters.find((item) => item.key === pickedChapter) ??
    chapters.find((item) => item.unlocked && !item.finished) ??
    [...chapters].reverse().find((item) => item.unlocked) ??
    chapters[0] ??
    null;
  const current = chapter ? stageToPlay(chapter) : null;
  const sheetStage = chapter?.stages.find((item) => item.stageKey === sheet.key) ?? null;
  const nextChapter = chapter ? (chapters.find((item) => item.index === chapter.index + 1) ?? null) : null;

  const totals = useMemo(() => {
    const stages = chapters.flatMap((item) => item.stages);
    const cleared = stages.filter((item) => item.status === 'cleared');
    return {
      chaptersDone: chapters.filter((item) => item.finished).length,
      stagesCleared: cleared.length,
      stagesTotal: stages.length,
      earned: cleared.reduce((sum, item) => sum + item.reward, 0),
    };
  }, [chapters]);

  // The ticket comes into view by itself, for every chapter and each new stage.
  const run = useRunScroll(chapter ? `${chapter.key}:${current?.stageKey ?? ''}` : '', { target: Boolean(current) });
  const busy = startChapter.isPending || replayStage.isPending;
  const closeSheet = useCallback(() => {
    setSheet((value) => ({ ...value, open: false }));
    setStartError('');
  }, []);

  async function play(target: StoryChapterView, item: StoryStageView) {
    setStartError('');
    try {
      let campaignMatch = item.campaignMatchId;
      if (!campaignMatch) {
        // The first match of a chapter also creates its stages (logic.md 1.8 S9).
        const next = await startChapter.mutateAsync({ chapterKey: target.key });
        campaignMatch =
          next.chapters
            .find((entry) => entry.key === target.key)
            ?.stages.find((entry) => entry.stageKey === item.stageKey)?.campaignMatchId ?? null;
      } else if (item.status === 'cleared' && item.match?.id) {
        // S6: replaying a cleared stage starts its match over; no second reward.
        await replayStage.mutateAsync({ matchId: item.match.id });
      }
      if (!campaignMatch) {
        hapticWarning();
        setStartError(t('modes.storyStartFailed'));
        return;
      }
      // The sheet lives above every screen: put it away before leaving.
      setSheet((value) => ({ ...value, open: false }));
      router.push({ pathname: '/pre-match', params: { campaignMatchId: String(campaignMatch) } });
    } catch (cause) {
      hapticWarning();
      setStartError((cause as Error).message);
    }
  }

  function openStage(target: StoryChapterView, item: StoryStageView) {
    if (item.introSteps?.length) setDialogue({ chapter: target, stage: item, play: true });
    else void play(target, item);
  }

  function finishDialogue() {
    const shown = dialogue;
    setDialogue(null);
    if (shown?.play) void play(shown.chapter, shown.stage);
  }

  function pickChapter(key: string) {
    setPickedChapter(key);
    setSheet({ key: null, open: false });
    setStartError('');
  }

  return (
    <Screen
      scroll={false}
      bleed
      contentStyle={styles.page}
      header={<ScreenHeader title="Story" tutBack="club-modal-close" />}
    >
      <ScreenMark id={['story-popup', 'club-modal']} />

      {isPending ? (
        <Loading label={t('modes.storyLoading')} />
      ) : !chapter ? (
        <ScrollView contentContainerStyle={[styles.blank, { paddingBottom: insets.bottom + space.xl }]}>
          {error ? (
            <EmptyState
              title={t('modes.storyLoadFailed')}
              hint={error.message}
              actionLabel={isRefetching ? t('common.reloading') : t('common.reload')}
              onAction={() => void refetch()}
            />
          ) : (
            <EmptyState
              title={t('modes.storyEmptyTitle')}
              hint={t('modes.storyEmptyHint')}
              actionLabel={t('modes.openTour')}
              onAction={() => router.replace('/tour')}
            />
          )}
          <View style={styles.blankNotes}>
            <AuthorNotes sample={Boolean(data?.sample)} issues={issues} />
          </View>
        </ScrollView>
      ) : (
        <>
          <ChapterStrip chapters={chapters} activeKey={chapter.key} onPick={pickChapter} />

          <ScrollView
            ref={run.scroll}
            onLayout={run.onViewport}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xxl }]}
          >
            {error || !chapter.unlocked ? (
              <View style={styles.notices}>
                {error ? (
                  <>
                    <Notice tone="error">{t('modes.storyRefreshFailed', { message: error.message })}</Notice>
                    <Button
                      label={t('common.reload')}
                      variant="quiet"
                      loading={isRefetching}
                      onPress={() => void refetch()}
                    />
                  </>
                ) : null}
                {!chapter.unlocked ? <Notice>{t('modes.chapterLockedNotice')}</Notice> : null}
              </View>
            ) : null}

            {/* A new list for each chapter: every row and the ticket lay out afresh. */}
            <View key={chapter.key} ref={run.list} collapsable={false} onLayout={run.onList}>
              <StageRun
                chapter={chapter}
                busy={busy}
                error={sheet.open ? '' : startError}
                onPlay={(item) => openStage(chapter, item)}
                onDetail={(item) => setSheet({ key: item.stageKey, open: true })}
                ticketRef={run.target}
                onTicketLayout={run.onTarget}
              />
            </View>

            {chapter.finished && nextChapter?.unlocked ? (
              <View style={styles.after}>
                <Txt variant="body" tone="ash">
                  {t('modes.chapterDoneNextOpen', { number: nextChapter.index + 1 })}
                </Txt>
                <Button
                  label={t('modes.goToChapter', { number: nextChapter.index + 1 })}
                  variant="quiet"
                  onPress={() => pickChapter(nextChapter.key)}
                />
              </View>
            ) : chapter.unlocked && !chapter.finished ? (
              <Txt variant="small" tone="smoke" style={styles.rule}>
                {t('modes.storyRule')}
              </Txt>
            ) : null}

            <SummaryStrip
              stats={[
                { label: t('modes.summaryChaptersDone'), value: `${totals.chaptersDone}/${chapters.length}` },
                { label: t('modes.summaryStagesCleared'), value: `${totals.stagesCleared}/${totals.stagesTotal}` },
                { label: t('modes.summaryRewardsClaimed'), value: formatMoney(totals.earned), tone: 'gold' },
              ]}
            />

            <AuthorNotes sample={Boolean(data?.sample)} issues={issues} />
          </ScrollView>
        </>
      )}

      <StageSheet
        visible={sheet.open}
        stage={sheetStage}
        status={chapter && sheetStage ? stageStatus(chapter, sheetStage) : 'locked'}
        busy={busy}
        error={startError}
        onClose={closeSheet}
        onPlay={() => {
          if (chapter && sheetStage) openStage(chapter, sheetStage);
        }}
        onViewIntro={() => {
          if (chapter && sheetStage) setDialogue({ chapter, stage: sheetStage, play: false });
        }}
      />

      {dialogue?.stage.introSteps?.length ? (
        <StoryDialogue
          steps={dialogue.stage.introSteps}
          title={dialogue.stage.title}
          finalLabel={dialogue.play ? t('modes.dialogueStartMatch') : t('common.close')}
          onDone={finishDialogue}
          onClose={() => setDialogue(null)}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  // The run scrolls under the chapters and ends under the home indicator.
  page: { paddingBottom: 0 },
  blank: { paddingHorizontal: space.xl },
  blankNotes: { marginHorizontal: -space.xl },
  content: { paddingTop: space.md, gap: space.lg },
  notices: { paddingHorizontal: space.xl, gap: space.sm },
  after: { paddingHorizontal: space.xl, gap: space.md },
  rule: { paddingHorizontal: space.xl },
});
