import type { ComponentRef, RefObject } from 'react';
import { StyleSheet, View } from 'react-native';
import { formatMoney, STATUS_LABEL, trainingCardName } from '@/hooks/useGameModes';
import { useT } from '@/i18n';
import { space } from '@/theme';
import { Tut } from '@/tutorial/targets';
import type { StageStatus, StoryChapterView, StoryStageView } from '@/types';
import { Button, Icon, Notice, Txt } from '@/ui';
import { Bullets, lastScore, RunRow, Ticket, TicketFigure, TicketRule } from '../parts';
import { playLabel } from './StageSheet';

/** The stage to play now in a chapter; null when it is locked or finished. */
export function stageToPlay(chapter: StoryChapterView): StoryStageView | null {
  if (!chapter.unlocked) return null;
  return chapter.stages.find((item) => item.status === 'open' || item.status === 'retry') ?? null;
}

/** Every stage of a chapter that is not open yet reads as locked. */
export function stageStatus(chapter: StoryChapterView, stage: StoryStageView): StageStatus {
  return chapter.unlocked ? stage.status : 'locked';
}

type StageRunProps = {
  chapter: StoryChapterView;
  /** The play button is waiting for the server. */
  busy: boolean;
  /** Why the last start did not work; shown where the button is. */
  error: string;
  onPlay: (stage: StoryStageView) => void;
  onDetail: (stage: StoryStageView) => void;
  /** The cyan ticket, so the screen can bring it into view. */
  ticketRef: RefObject<ComponentRef<typeof View> | null>;
  onTicketLayout: () => void;
};

/**
 * The stages of a chapter as a run of fixtures: cleared ones read like
 * results, the one to play now is the cyan ticket, the rest wait below.
 */
export function StageRun({ chapter, busy, error, onPlay, onDetail, ticketRef, onTicketLayout }: StageRunProps) {
  const t = useT();
  const current = stageToPlay(chapter);

  return (
    <>
      {chapter.stages.map((stage, at) => {
        const status = stageStatus(chapter, stage);
        const number = stage.index + 1;
        const score = lastScore(stage.match);

        if (current && stage.stageKey === current.stageKey) {
          // What comes with the money: a training card, a special player, or both.
          const card = stage.card ? trainingCardName(stage.card) : '';
          const player = stage.rewardPlayer?.name ?? '';
          const gift =
            card && player
              ? t('modes.stageGiftCardAndPlayer', { card, player })
              : card
                ? t('modes.stageGiftCard', { card })
                : player
                  ? t('modes.stageGiftPlayer', { player })
                  : '';

          return (
            <View key={stage.stageKey} ref={ticketRef} collapsable={false} onLayout={onTicketLayout}>
              <Ticket
                number={number}
                title={stage.title}
                facts={[
                  stage.opponent.strength
                    ? t('modes.againstWithStrength', { team: stage.opponent.name, strength: stage.opponent.strength })
                    : t('modes.against', { team: stage.opponent.name }),
                  ...(status === 'retry'
                    ? [score ? t('modes.retryWithScore', { score }) : t('modes.retryNeeded')]
                    : []),
                ]}
                action={
                  <Tut id="story-play">
                    <Button
                      label={playLabel(status)}
                      variant="dark"
                      size="lg"
                      full
                      icon="soccer"
                      loading={busy}
                      onPress={() => onPlay(stage)}
                    />
                  </Tut>
                }
                detailLabel={t('modes.stageViewDetails')}
                onDetail={() => onDetail(stage)}
              >
                <TicketRule />
                {stage.objective.length ? (
                  <View style={styles.block}>
                    <Txt variant="smallStrong" tone="ink">
                      {t('modes.objectives')}
                    </Txt>
                    <Bullets items={stage.objective} tone="ink" />
                  </View>
                ) : null}
                <View>
                  <TicketFigure label={t('modes.firstClearReward')} value={`+${formatMoney(stage.reward)}`} />
                  {gift ? (
                    <Txt variant="small" tone="ink">
                      {gift}
                    </Txt>
                  ) : null}
                </View>
              </Ticket>
              {/* Next to the button that failed, not at the top of a long run. */}
              {error ? (
                <View style={styles.error}>
                  <Notice tone="error">{error}</Notice>
                </View>
              ) : null}
            </View>
          );
        }

        return (
          <RunRow
            key={stage.stageKey}
            number={number}
            title={stage.title}
            dim={status === 'locked'}
            first={at === 0}
            last={at === chapter.stages.length - 1}
            flush={Boolean(current) && chapter.stages[at + 1]?.stageKey === current?.stageKey}
            onPress={() => onDetail(stage)}
            accessibilityLabel={
              score
                ? t('modes.stageRowScoreA11y', { number, title: stage.title, status: STATUS_LABEL[status], score })
                : t('modes.stageRowA11y', { number, title: stage.title, status: STATUS_LABEL[status] })
            }
            sub={
              <>
                <Txt variant="small" tone={status === 'locked' ? 'smoke' : 'ash'} numberOfLines={1}>
                  {t('modes.against', { team: stage.opponent.name })}
                </Txt>
                {stage.rewardPlayer ? (
                  <Txt variant="small" tone={status === 'locked' ? 'smoke' : 'goldInk'} numberOfLines={1}>
                    {t('modes.stageRewardPlayer', { player: stage.rewardPlayer.name })}
                  </Txt>
                ) : null}
              </>
            }
            right={
              status === 'locked' ? (
                <Icon name="lock-outline" size={18} tone="smoke" />
              ) : (
                <>
                  {score ? <Txt variant="figure">{score}</Txt> : null}
                  <Txt variant="micro" tone={status === 'cleared' ? 'ok' : status === 'retry' ? 'danger' : 'cyanInk'}>
                    {STATUS_LABEL[status]}
                  </Txt>
                </>
              )
            }
          />
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  block: { gap: space.xs },
  error: { paddingHorizontal: space.xl, paddingTop: space.md },
});
