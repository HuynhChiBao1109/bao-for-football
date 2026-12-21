import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRightIcon } from '../icons';
import { skillImage, skillName } from '../../enums/skill';
import { storyPositionLabel } from '../../lib/story';
import type { StoryStarCard } from '../../types';
import './modes.css';

/**
 * logic.md 1.8 S12: at kickoff of a story match, one card per opponent star.
 * Click (or Space / Enter) shows the next one; after the last the match plays.
 */
export function StarIntro({
  stars,
  opponentName,
  onDone,
}: {
  stars: StoryStarCard[];
  opponentName: string;
  onDone: () => void;
}) {
  const [index, setIndex] = useState(0);
  const cardRef = useRef<HTMLButtonElement>(null);
  const star = stars[Math.min(index, stars.length - 1)] ?? null;
  const isLast = index >= stars.length - 1;

  // The card is keyed by index (entry animation), so focus each new one.
  useEffect(() => {
    cardRef.current?.focus({ preventScroll: true });
  }, [index]);

  if (!star) return null;

  const position = storyPositionLabel(star.position);
  const skill = star.skill ? skillName(star.skill) : null;
  const intro =
    star.intro.trim() ||
    `Cầu thủ nguy hiểm nhất của ${opponentName}. Đừng để cầu thủ này có khoảng trống.`;

  return createPortal(
    <div className="star-intro" data-tutorial-blocker="star-intro" role="dialog" aria-modal="true" aria-label={`Ngôi sao của ${opponentName}`}>
      <button
        ref={cardRef}
        type="button"
        className="star-intro__card"
        key={index}
        onClick={() => (isLast ? onDone() : setIndex((value) => value + 1))}
      >
        <span className="star-intro__kicker">
          Ngôi sao của {opponentName}
          {stars.length > 1 ? ` · ${index + 1}/${stars.length}` : ''}
        </span>
        <span className="star-intro__head">
          <span className="star-intro__name">{star.name}</span>
          {star.rating ? (
            <span className="star-intro__rating" aria-label={`Chỉ số ${star.rating}`}>
              {star.rating}
            </span>
          ) : null}
        </span>
        <span className="star-intro__meta">
          {position ? <span className="star-intro__position">{position}</span> : null}
          {skill ? (
            <span className="star-intro__skill">
              <img src={skillImage(star.skill)} alt="" width={28} height={28} />
              <span>
                <small>Skill</small>
                <strong>{skill}</strong>
              </span>
            </span>
          ) : (
            <span className="star-intro__skill star-intro__skill--none">Không có skill</span>
          )}
        </span>
        <span className="star-intro__intro">{intro}</span>
        <span className="star-intro__next">
          {isLast ? 'Vào trận' : 'Ngôi sao tiếp theo'}
          <ChevronRightIcon size={16} />
        </span>
      </button>
    </div>,
    document.body,
  );
}
