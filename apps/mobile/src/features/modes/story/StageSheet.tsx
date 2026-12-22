import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { PlayerStyleBadge } from '@/components/PlayerStyleBadge';
import { StoryTranscript } from '@/components/StoryDialogue';
import { skillName } from '@/enums/skill';
import { formatMoney, STATUS_LABEL, trainingCardName } from '@/hooks/useGameModes';
import { BRAND_MARK_SOURCE } from '@/lib/referenceImage';
import { storyPositionLabel } from '@/lib/story';
import { color, space } from '@/theme';
import type { StageStatus, StoryRewardPlayer, StoryStageView } from '@/types';
import { Button, GameImage, Notice, Sheet, Txt } from '@/ui';
import { Bullets, lastScore, skillSource } from '../parts';

export function playLabel(status: StageStatus) {
  if (status === 'locked') return 'Chưa mở';
  if (status === 'open') return 'Bắt đầu trận';
  return 'Đá lại';
}

/** A label on the left, what it says on the right. */
function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.fact}>
      <Txt variant="small" tone="ash" style={styles.factLabel}>
        {label}
      </Txt>
      <View style={styles.factValue}>{children}</View>
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Txt variant="title">{title}</Txt>
      {children}
    </View>
  );
}

function Paragraphs({ text }: { text: string }) {
  return (
    <>
      {text.split(/\n{2,}/).map((paragraph, index) => (
        <Txt key={index} variant="body" tone="ash">
          {paragraph}
        </Txt>
      ))}
    </>
  );
}

/** logic.md 1.8 S13: the special player who joins on the first clear. */
function RewardPlayer({ player, status }: { player: StoryRewardPlayer; status: StageStatus }) {
  const position = storyPositionLabel(player.position);
  const skill = skillName(player.skill);
  return (
    <View style={styles.rewardPlayer}>
      <View style={styles.playerRow}>
        <GameImage source={skillSource(player.skill)} fallback={BRAND_MARK_SOURCE} size={36} label={skill ?? undefined} />
        <View style={styles.playerText}>
          <Txt variant="h3" numberOfLines={1}>
            {player.name}
          </Txt>
          <Txt variant="small" tone="ash">
            {[position, skill].filter(Boolean).join(', ') || 'Cầu thủ đặc biệt'}
          </Txt>
        </View>
        {player.rating ? <Txt variant="figure">{player.rating}</Txt> : null}
      </View>
      <PlayerStyleBadge style={player.playStyle} />
      <Txt variant="small" tone="ash">
        {!player.available
          ? 'Chưa có cầu thủ này trong dữ liệu game.'
          : status === 'cleared'
            ? 'Đã gia nhập đội.'
            : 'Gia nhập đội khi đạt mục tiêu lần đầu.'}
      </Txt>
    </View>
  );
}

type StageSheetProps = {
  visible: boolean;
  stage: StoryStageView | null;
  /** 'locked' for every stage of a chapter that is not open yet. */
  status: StageStatus;
  busy: boolean;
  error: string;
  onClose: () => void;
  onPlay: () => void;
  onViewIntro: () => void;
};

/** Everything about one stage: who, what for, what it pays, and its story. */
export function StageSheet({ visible, stage, status, busy, error, onClose, onPlay, onViewIntro }: StageSheetProps) {
  if (!stage) return null;

  const score = lastScore(stage.match);
  const played = score !== null;
  const afterText = status === 'cleared' ? stage.winText : status === 'retry' ? stage.loseText : '';
  const afterSteps = (status === 'cleared' ? stage.winSteps : status === 'retry' ? stage.loseSteps : null) ?? [];
  const afterTitle = status === 'cleared' ? 'Sau trận: đạt mục tiêu' : 'Sau trận: chưa đạt';
  const introSteps = stage.introSteps ?? [];
  // The first scene (or line) as a teaser; the whole "Mở đầu" plays as a dialogue.
  const teaser = introSteps.find((step) => step.kind === 'scene') ?? introSteps[0] ?? null;
  const starCards = stage.opponent.starCards ?? [];

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={stage.title}
      hint={`Màn ${stage.index + 1}, ${STATUS_LABEL[status].toLocaleLowerCase('vi')}`}
      footer={
        <View style={styles.footer}>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <Button
            label={playLabel(status)}
            variant={status === 'cleared' ? 'quiet' : 'primary'}
            size="lg"
            full
            icon={status === 'locked' ? 'lock-outline' : 'soccer'}
            disabled={status === 'locked'}
            loading={busy}
            onPress={onPlay}
          />
          {status === 'cleared' ? (
            <Txt variant="small" tone="ash">
              Đá lại không nhận thưởng lần nữa.
            </Txt>
          ) : null}
        </View>
      }
    >
      <View>
        <Fact label="Đối thủ">
          <Txt variant="bodyStrong">{stage.opponent.name}</Txt>
          {stage.opponent.strength ? (
            <Txt variant="small" tone="ash">
              Sức mạnh {stage.opponent.strength}
            </Txt>
          ) : null}
          {!starCards.length && stage.opponent.stars.length ? (
            <Txt variant="small" tone="ash">
              Ngôi sao: {stage.opponent.stars.join(', ')}
            </Txt>
          ) : null}
        </Fact>
        <Fact label="Mục tiêu (đạt tất cả)">
          <Bullets items={stage.objective} />
        </Fact>
        <Fact label="Thưởng lần đầu">
          <Txt variant="figure" tone="goldInk">
            +{formatMoney(stage.reward)}
          </Txt>
          {stage.card ? (
            <Txt variant="small" tone="ash">
              {trainingCardName(stage.card)}
            </Txt>
          ) : null}
        </Fact>
        {score ? (
          <Fact label="Trận gần nhất">
            <Txt variant="figure">{score}</Txt>
          </Fact>
        ) : null}
      </View>

      {stage.rewardPlayer ? (
        <Section title="Phần thưởng: cầu thủ đặc biệt">
          <RewardPlayer player={stage.rewardPlayer} status={status} />
        </Section>
      ) : null}

      {starCards.length ? (
        <Section title="Ngôi sao của đối thủ">
          <View>
            {starCards.map((card) => {
              const position = storyPositionLabel(card.position);
              return (
                <View key={card.name} style={styles.star}>
                  <GameImage
                    source={skillSource(card.skill)}
                    fallback={BRAND_MARK_SOURCE}
                    size={28}
                    label={skillName(card.skill) ?? undefined}
                  />
                  <Txt variant="bodyStrong" numberOfLines={1} style={styles.starName}>
                    {card.name}
                  </Txt>
                  {position ? (
                    <Txt variant="smallStrong" tone="ash">
                      {position}
                    </Txt>
                  ) : null}
                  {card.rating ? (
                    <Txt variant="figure" style={styles.starRating}>
                      {card.rating}
                    </Txt>
                  ) : null}
                </View>
              );
            })}
          </View>
        </Section>
      ) : null}

      {played && afterSteps.length ? (
        <Section title={afterTitle}>
          <StoryTranscript steps={afterSteps} label={afterTitle} />
        </Section>
      ) : played && afterText ? (
        <Section title={afterTitle}>
          <Paragraphs text={afterText} />
        </Section>
      ) : null}

      {introSteps.length ? (
        <Section title={`Mở đầu, ${introSteps.length} đoạn hội thoại`}>
          {teaser ? <StoryTranscript steps={[teaser]} /> : null}
          <Button label="Xem mở đầu" variant="quiet" icon="book-open-variant" onPress={onViewIntro} />
        </Section>
      ) : stage.intro ? (
        <Section title="Mở đầu">
          <Paragraphs text={stage.intro} />
        </Section>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  fact: {
    flexDirection: 'row',
    gap: space.md,
    paddingVertical: space.md,
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  factLabel: { width: 104, paddingTop: 2 },
  factValue: { flex: 1, gap: 2 },
  section: { gap: space.sm, paddingTop: space.sm },
  // Paper, so the style badge (a fog chip) still reads on it.
  rewardPlayer: {
    gap: space.sm,
    padding: space.lg,
    backgroundColor: color.paper,
    borderLeftWidth: 3,
    borderLeftColor: color.gold,
  },
  playerRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  playerText: { flex: 1 },
  star: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 48,
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  starName: { flex: 1 },
  starRating: { minWidth: 28, textAlign: 'right' },
  footer: { gap: space.sm },
});
