import type { ComponentRef, RefObject } from 'react';
import { StyleSheet, View } from 'react-native';
import { formatMoney, STATUS_LABEL, trainingCardName } from '@/hooks/useGameModes';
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
  const current = stageToPlay(chapter);

  return (
    <>
      {chapter.stages.map((stage, at) => {
        const status = stageStatus(chapter, stage);
        const number = stage.index + 1;
        const score = lastScore(stage.match);

        if (current && stage.stageKey === current.stageKey) {
          const gift = [
            stage.card ? trainingCardName(stage.card) : '',
            stage.rewardPlayer ? `cầu thủ đặc biệt ${stage.rewardPlayer.name}` : '',
          ].filter(Boolean);

          return (
            <View key={stage.stageKey} ref={ticketRef} collapsable={false} onLayout={onTicketLayout}>
              <Ticket
                number={number}
                title={stage.title}
                facts={[
                  stage.opponent.strength
                    ? `Gặp ${stage.opponent.name}, sức mạnh ${stage.opponent.strength}`
                    : `Gặp ${stage.opponent.name}`,
                  ...(status === 'retry' ? [score ? `Cần đá lại. Trận gần nhất ${score}.` : 'Cần đá lại.'] : []),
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
                detailLabel="Xem chi tiết màn"
                onDetail={() => onDetail(stage)}
              >
                <TicketRule />
                {stage.objective.length ? (
                  <View style={styles.block}>
                    <Txt variant="smallStrong" tone="ink">
                      Mục tiêu (đạt tất cả)
                    </Txt>
                    <Bullets items={stage.objective} tone="ink" />
                  </View>
                ) : null}
                <View>
                  <TicketFigure label="Thưởng lần đầu" value={`+${formatMoney(stage.reward)}`} />
                  {gift.length ? (
                    <Txt variant="small" tone="ink">
                      Kèm {gift.join(' và ')}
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
            accessibilityLabel={`Màn ${number}: ${stage.title}. ${STATUS_LABEL[status]}${
              score ? `, trận gần nhất ${score}` : ''
            }. Mở chi tiết màn.`}
            sub={
              <>
                <Txt variant="small" tone={status === 'locked' ? 'smoke' : 'ash'} numberOfLines={1}>
                  Gặp {stage.opponent.name}
                </Txt>
                {stage.rewardPlayer ? (
                  <Txt variant="small" tone={status === 'locked' ? 'smoke' : 'goldInk'} numberOfLines={1}>
                    Thưởng cầu thủ {stage.rewardPlayer.name}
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
