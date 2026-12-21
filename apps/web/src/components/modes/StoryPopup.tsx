import { useMemo, useState } from 'react';
import { Banner } from '../feedback';
import { BookIcon, CheckIcon, LockIcon } from '../icons';
import {
  STATUS_LABEL,
  formatMoney,
  trainingCardName,
  useReplayStage,
  useStartStoryChapter,
  useStory,
} from '../../hooks/useGameModes';
import { TacticsPopup } from '../../pages/TacticsPage';
import { PlayerStyleBadge } from '../PlayerStyleBadge';
import { skillImage, skillName } from '../../enums/skill';
import { storyPositionLabel } from '../../lib/story';
import type { StageStatus, StoryChapterView, StoryRewardPlayer, StoryStageView } from '../../types';
import { ModeStat } from './ModeParts';
import { StoryDialogue, StoryTranscript } from './StoryDialogue';
import './modes.css';

/**
 * logic.md 1.8: story chapters and stages from story.md. "Mở đầu" plays as a
 * click-through dialogue (S11) before the match, "Thắng" / "Thua" after it.
 */
export function StoryPopup({ teamId }: { teamId: number }) {
  const { data, isLoading, error } = useStory(teamId);
  const startChapter = useStartStoryChapter(teamId);
  const replayStage = useReplayStage();
  const [pickedChapter, setPickedChapter] = useState<string | null>(null);
  const [pickedStage, setPickedStage] = useState<string | null>(null);
  const [campaignMatchId, setCampaignMatchId] = useState('');
  const [startError, setStartError] = useState('');
  // S11: the dialogue on screen; `play` starts the match after the last step.
  const [dialogue, setDialogue] = useState<{
    chapter: StoryChapterView;
    stage: StoryStageView;
    play: boolean;
  } | null>(null);

  const chapters = useMemo(() => data?.chapters ?? [], [data]);
  const issues = data?.issues ?? [];
  const chapter =
    chapters.find((item) => item.key === pickedChapter) ??
    chapters.find((item) => item.unlocked && !item.finished) ??
    [...chapters].reverse().find((item) => item.unlocked) ??
    chapters[0] ??
    null;
  const stage =
    chapter?.stages.find((item) => item.stageKey === pickedStage) ??
    chapter?.stages.find((item) => item.status === 'open' || item.status === 'retry') ??
    chapter?.stages[0] ??
    null;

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
      if (campaignMatch) setCampaignMatchId(String(campaignMatch));
    } catch (cause) {
      setStartError((cause as Error).message);
    }
  }

  const busy = startChapter.isPending || replayStage.isPending;

  function openStage(target: StoryChapterView, item: StoryStageView) {
    if (item.introSteps?.length) setDialogue({ chapter: target, stage: item, play: true });
    else void play(target, item);
  }

  function finishDialogue() {
    const current = dialogue;
    setDialogue(null);
    if (current?.play) void play(current.chapter, current.stage);
  }

  return (
    <div className="club-popup mode-popup" data-tutorial="story-popup">
      <div className="club-popup__stats">
        <ModeStat label="Chương đã xong" value={`${totals.chaptersDone}/${chapters.length}`} />
        <ModeStat label="Màn đã qua" value={`${totals.stagesCleared}/${totals.stagesTotal}`} />
        <ModeStat label="Thưởng đã nhận" value={formatMoney(totals.earned)} tone="gold" />
      </div>

      {data?.sample ? (
        <p className="mode-note">
          story.md chưa có chương nào, nên đang hiện chương mẫu trong story.sample.md. Viết chương
          vào story.md theo hướng dẫn ở đầu file mẫu.
        </p>
      ) : null}
      {error ? <Banner text={(error as Error).message} tone="error" /> : null}
      {startError ? <Banner text={startError} tone="error" /> : null}
      {issues.length ? (
        <details className="mode-issues">
          <summary>
            story.md có {issues.filter((item) => item.level === 'error').length} lỗi,{' '}
            {issues.filter((item) => item.level === 'warning').length} cảnh báo. Màn bị lỗi được bỏ
            qua; màn chỉ có cảnh báo vẫn chơi được.
          </summary>
          <ul>
            {issues.map((item, index) => (
              <li key={`${item.line}-${index}`} data-level={item.level}>
                Dòng {item.line}
                {item.stage ? ` (${item.stage})` : item.chapter ? ` (${item.chapter})` : ''}:{' '}
                {item.message}
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      {isLoading ? (
        <div className="club-popup__loading" role="status">Đang tải Story...</div>
      ) : !chapter ? (
        <div className="club-popup__loading">
          Chưa có chương nào. Viết chương đầu tiên vào story.md để bắt đầu.
        </div>
      ) : (
        <div className="mode-layout">
          <nav className="mode-rail" aria-label="Các chương">
            {chapters.map((item) => (
              <button
                key={item.key}
                type="button"
                className="mode-rail__item"
                data-active={item.key === chapter.key}
                data-locked={!item.unlocked}
                data-done={item.finished}
                aria-pressed={item.key === chapter.key}
                onClick={() => {
                  setPickedChapter(item.key);
                  setPickedStage(null);
                }}
              >
                <span className="mode-rail__index" aria-hidden="true">
                  {item.index + 1}
                </span>
                <span className="mode-rail__text">
                  <strong>{item.title}</strong>
                  <small>
                    {item.finished
                      ? 'Đã xong'
                      : item.unlocked
                        ? `${item.clearedCount}/${item.stages.length} màn`
                        : 'Chưa mở'}
                  </small>
                </span>
                {item.finished ? (
                  <CheckIcon size={16} className="mode-rail__mark" />
                ) : !item.unlocked ? (
                  <LockIcon size={16} className="mode-rail__mark" />
                ) : null}
              </button>
            ))}
          </nav>

          <section className="mode-detail" aria-label={chapter.title}>
            <header className="mode-detail__head">
              <span className="mode-detail__icon" aria-hidden="true">
                <BookIcon size={22} />
              </span>
              <div>
                <p className="mode-detail__kicker">Chương {chapter.index + 1}</p>
                <h3>{chapter.title}</h3>
                <p className="mode-detail__copy">
                  {chapter.unlocked
                    ? 'Đạt mục tiêu của màn để mở màn kế tiếp. Chưa đạt thì đá lại.'
                    : 'Hoàn thành chương trước để mở chương này.'}
                </p>
              </div>
            </header>

            <ol className="mode-steps" aria-label="Các màn">
              {chapter.stages.map((item) => {
                const status: StageStatus = chapter.unlocked ? item.status : 'locked';
                return (
                  <li key={item.stageKey}>
                    <button
                      type="button"
                      className="mode-step"
                      data-status={status}
                      data-active={item.stageKey === stage?.stageKey}
                      aria-pressed={item.stageKey === stage?.stageKey}
                      onClick={() => setPickedStage(item.stageKey)}
                    >
                      <span className="mode-step__index">Màn {item.index + 1}</span>
                      <strong>{item.title}</strong>
                      <small>{STATUS_LABEL[status]}</small>
                      {item.rewardPlayer ? (
                        <span className="mode-step__player" title={`Phần thưởng: ${item.rewardPlayer.name}`}>
                          + {item.rewardPlayer.name}
                        </span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ol>

            {stage ? (
              <StoryStageDetail
                stage={stage}
                status={chapter.unlocked ? stage.status : 'locked'}
                busy={busy}
                onPlay={() => openStage(chapter, stage)}
                onViewIntro={() => setDialogue({ chapter, stage, play: false })}
              />
            ) : null}
          </section>
        </div>
      )}

      {dialogue?.stage.introSteps?.length ? (
        <StoryDialogue
          steps={dialogue.stage.introSteps}
          title={dialogue.stage.title}
          finalLabel={dialogue.play ? 'Vào trận' : 'Đóng'}
          onDone={finishDialogue}
          onClose={() => setDialogue(null)}
        />
      ) : null}

      {campaignMatchId ? (
        <TacticsPopup campaignMatchId={campaignMatchId} onClose={() => setCampaignMatchId('')} />
      ) : null}
    </div>
  );
}

function StoryStageDetail({
  stage,
  status,
  busy,
  onPlay,
  onViewIntro,
}: {
  stage: StoryStageView;
  status: StageStatus;
  busy: boolean;
  onPlay: () => void;
  onViewIntro: () => void;
}) {
  const played = stage.match?.status === 'finished';
  const afterText = status === 'cleared' ? stage.winText : status === 'retry' ? stage.loseText : '';
  const afterSteps =
    (status === 'cleared' ? stage.winSteps : status === 'retry' ? stage.loseSteps : null) ?? [];
  const introSteps = stage.introSteps ?? [];
  // The first scene (or line) as a teaser; the whole "Mở đầu" plays as a dialogue.
  const teaser = introSteps.find((step) => step.kind === 'scene') ?? introSteps[0] ?? null;
  const afterTitle = status === 'cleared' ? 'Sau trận: đạt mục tiêu' : 'Sau trận: chưa đạt';
  const starCards = stage.opponent.starCards ?? [];

  return (
    <article className="mode-story" data-status={status}>
      <div className="mode-story__main">
        <p className="mode-detail__kicker">Màn {stage.index + 1}</p>
        <h4>{stage.title}</h4>
        {introSteps.length ? (
          <section className="mode-story__text">
            <span>Mở đầu · {introSteps.length} đoạn hội thoại</span>
            {teaser ? (
              <StoryTranscript steps={[teaser]} />
            ) : null}
            <div className="mode-story__actions">
              <button type="button" className="mode-story__replay" onClick={onViewIntro}>
                <BookIcon size={16} />
                Xem mở đầu
              </button>
            </div>
          </section>
        ) : stage.intro ? (
          <StoryText title="Mở đầu" text={stage.intro} />
        ) : null}
        {played && afterSteps.length ? (
          <section className="mode-story__text">
            <span>{afterTitle}</span>
            <StoryTranscript steps={afterSteps} label={afterTitle} />
          </section>
        ) : played && afterText ? (
          <StoryText title={afterTitle} text={afterText} />
        ) : null}
      </div>

      <aside className="mode-story__side">
        <div className="mode-story__block">
          <span>Đối thủ</span>
          <strong>{stage.opponent.name}</strong>
          {stage.opponent.strength ? <small>Sức mạnh {stage.opponent.strength}</small> : null}
          {starCards.length ? (
            <ul className="mode-stars" aria-label="Ngôi sao của đối thủ">
              {starCards.map((card) => {
                const position = storyPositionLabel(card.position);
                return (
                  <li key={card.name}>
                    <img src={skillImage(card.skill)} alt={skillName(card.skill) ?? ''} />
                    <span>
                      {card.name}
                      {position ? ` · ${position}` : ''}
                    </span>
                    {card.rating ? <small>{card.rating}</small> : <small />}
                  </li>
                );
              })}
            </ul>
          ) : stage.opponent.stars.length ? (
            <small>Ngôi sao: {stage.opponent.stars.join(', ')}</small>
          ) : null}
        </div>
        <div className="mode-story__block">
          <span>Mục tiêu (đạt tất cả)</span>
          <ul className="mode-objectives">
            {stage.objective.map((label) => (
              <li key={label}>{label}</li>
            ))}
          </ul>
        </div>
        <div className="mode-story__block">
          <span>Thưởng lần đầu</span>
          <strong data-tone="gold">+{formatMoney(stage.reward)}</strong>
          {stage.card ? <small>{trainingCardName(stage.card)}</small> : null}
        </div>
        {stage.rewardPlayer ? <StoryRewardPlayerBlock player={stage.rewardPlayer} status={status} /> : null}
        {played ? (
          <p className="mode-stage__score">
            Trận gần nhất {stage.match?.homeScore ?? 0} : {stage.match?.awayScore ?? 0}
          </p>
        ) : null}
        <button
          type="button"
          className="mode-stage__button"
          data-tutorial="story-play"
          data-status={status}
          disabled={status === 'locked' || busy}
          onClick={onPlay}
        >
          {status === 'locked' ? <LockIcon size={16} /> : null}
          {status === 'locked'
            ? 'Chưa mở'
            : status === 'cleared'
              ? 'Đá lại'
              : status === 'retry'
                ? 'Đá lại'
                : 'Bắt đầu trận'}
        </button>
        {status === 'cleared' ? (
          <small className="mode-story__hint">Đá lại không nhận thưởng lần nữa.</small>
        ) : null}
      </aside>
    </article>
  );
}

/** logic.md 1.8 S13: the special player who joins on the first clear. */
function StoryRewardPlayerBlock({ player, status }: { player: StoryRewardPlayer; status: StageStatus }) {
  const position = storyPositionLabel(player.position);
  const skill = skillName(player.skill);
  return (
    <div className="mode-story__block mode-story__player" data-available={player.available}>
      <span>Phần thưởng: cầu thủ đặc biệt</span>
      <div className="mode-story__player-row">
        <img src={skillImage(player.skill)} alt={skill ?? ''} />
        <strong>{player.name}</strong>
        {player.rating ? <small>{player.rating}</small> : null}
      </div>
      <small>
        {[position, skill].filter(Boolean).join(' · ') || 'Cầu thủ đặc biệt'}
      </small>
      <PlayerStyleBadge style={player.playStyle} />
      <small>
        {!player.available
          ? 'Chưa có cầu thủ này trong dữ liệu game.'
          : status === 'cleared'
            ? 'Đã gia nhập đội.'
            : 'Gia nhập đội khi đạt mục tiêu lần đầu.'}
      </small>
    </div>
  );
}

function StoryText({ title, text }: { title: string; text: string }) {
  return (
    <section className="mode-story__text">
      <span>{title}</span>
      {text.split(/\n{2,}/).map((paragraph, index) => (
        <p key={index}>{paragraph}</p>
      ))}
    </section>
  );
}
