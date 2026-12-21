import { BookIcon, CheckIcon, CloseIcon } from '../icons';
import { formatMoney, trainingCardName } from '../../hooks/useGameModes';
import type { CampaignCompletion } from '../../types';
import { StoryTranscript } from './StoryDialogue';
import './modes.css';

/**
 * Extra lines of the match result panel for the tour (country bonus, card)
 * and the story (stage text, objective checks, card): logic.md 1.7 T6, 1.8 S5–S8.
 */
export function StageResultExtras({
  completion,
  teamName,
  onReplayStory,
}: {
  completion?: CampaignCompletion | null;
  /** Fills {doi_nha} in the story steps (S11). */
  teamName?: string | null;
  /** Plays the "Thắng" / "Thua" dialogue again. */
  onReplayStory?: () => void;
}) {
  if (!completion) return null;
  const checks = completion.objectiveChecks ?? [];
  const bonus = Number(completion.bonusGranted ?? 0);
  const item = completion.itemGranted ?? null;
  const storySteps = completion.storySteps ?? [];
  if (!checks.length && !completion.storyText && !storySteps.length && !bonus && !item) return null;

  return (
    <div className="mode-result">
      {storySteps.length ? (
        <section className="mode-result__story">
          {completion.stageTitle ? <span>{completion.stageTitle}</span> : null}
          <StoryTranscript steps={storySteps} teamName={teamName} label={completion.stageTitle ?? undefined} />
          {onReplayStory ? (
            <div className="mode-story__actions">
              <button type="button" className="mode-story__replay" onClick={onReplayStory}>
                <BookIcon size={16} />
                Xem lại hội thoại
              </button>
            </div>
          ) : null}
        </section>
      ) : completion.storyText ? (
        <section className="mode-result__story">
          {completion.stageTitle ? <span>{completion.stageTitle}</span> : null}
          {completion.storyText.split(/\n{2,}/).map((paragraph, index) => (
            <p key={index}>{paragraph}</p>
          ))}
        </section>
      ) : null}
      {checks.length ? (
        <ul className="mode-result__checks" aria-label="Mục tiêu của màn">
          {checks.map((check) => (
            <li key={check.code} data-met={check.met}>
              {check.met ? <CheckIcon size={16} /> : <CloseIcon size={16} />}
              <span>{check.label}</span>
              <small>{check.met ? 'Đạt' : 'Chưa đạt'}</small>
            </li>
          ))}
        </ul>
      ) : null}
      {bonus > 0 ? (
        <div className="match-result-panel__reward">
          <span>Thưởng xong quốc gia</span>
          <strong>+{formatMoney(bonus)}</strong>
        </div>
      ) : null}
      {item ? (
        <div className="match-result-panel__reward">
          <span>Nhận vào túi đồ</span>
          <strong className="mode-result__item">{trainingCardName(item)}</strong>
        </div>
      ) : null}
    </div>
  );
}
