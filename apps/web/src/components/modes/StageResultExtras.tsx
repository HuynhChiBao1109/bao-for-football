import { CheckIcon, CloseIcon } from '../icons';
import { formatMoney, trainingCardName } from '../../hooks/useGameModes';
import type { CampaignCompletion } from '../../types';
import './modes.css';

/**
 * Extra lines of the match result panel for the tour (country bonus, card)
 * and the story (stage text, objective checks, card): logic.md 1.7 T6, 1.8 S5–S8.
 */
export function StageResultExtras({ completion }: { completion?: CampaignCompletion | null }) {
  if (!completion) return null;
  const checks = completion.objectiveChecks ?? [];
  const bonus = Number(completion.bonusGranted ?? 0);
  const item = completion.itemGranted ?? null;
  if (!checks.length && !completion.storyText && !bonus && !item) return null;

  return (
    <div className="mode-result">
      {completion.storyText ? (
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
