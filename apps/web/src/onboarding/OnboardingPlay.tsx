import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { MatchPitch, Scoreboard } from '../MatchView';
import { useMatchMotion, type RenderedMatchSnapshot } from '../hooks/useMatchMotion';
import type { MatchSnapshot } from '../types';
import { IronGripArms, type GripPhase } from './IronGripArms';
import { ONBOARDING_MATCH, ONBOARDING_TITLE } from './onboardingScript';
import {
  GRIP_IMPACT_Y,
  ONBOARDING_BEATS,
  buildOnboardingFrames,
  type OnboardingBeat,
} from './onboardingTimeline';
import './onboarding.css';

const GRIP_BEAT = ONBOARDING_BEATS.indexOf('grip');

/**
 * Iron Grip arms: hidden before Oren casts, up until the Thunder Shot reaches
 * them, then shattered (the shards play once, then nothing is left).
 */
function gripPhaseOf(beat: OnboardingBeat, ballY: number): GripPhase | null {
  if (ONBOARDING_BEATS.indexOf(beat) < GRIP_BEAT) return null;
  if (beat === 'grip') return 'up';
  if (beat === 'shot' && ballY > GRIP_IMPACT_Y) return 'up';
  return 'shatter';
}

/**
 * logic.md 1.9 OB3: the scripted last attack (90:00, 2–2), played frame by
 * frame on the real match pitch. Each frame is handed to useMatchMotion once
 * the previous one has been shown, exactly like a live match.
 */
export function OnboardingPlay({ onDone, onSkip }: { onDone: () => void; onSkip: () => void }) {
  const frames = useMemo(() => buildOnboardingFrames(), []);
  const lastFrameId = frames[frames.length - 1].frameId;
  const [index, setIndex] = useState(0);
  const [finished, setFinished] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const frame = frames[index];

  const onTickComplete = useCallback(
    (shown: MatchSnapshot) => {
      if (shown.frameId === lastFrameId) {
        setFinished(true);
        return;
      }
      setIndex((current) =>
        frames[current].frameId === shown.frameId ? Math.min(current + 1, frames.length - 1) : current,
      );
    },
    [frames, lastFrameId],
  );

  const rendered = useMatchMotion(frame, { onTickComplete, skillCharge: true }) as
    | RenderedMatchSnapshot
    | null;
  const pitchSnapshot = rendered ?? frame;
  const gripPhase = gripPhaseOf(frame.beat, Number(pitchSnapshot.ball.y));
  // The scoreboard reads "Hiệp 2"; the pitch itself is not mirrored.
  const scoreboardSnapshot = useMemo(
    () => ({ ...pitchSnapshot, phase: 'second_half' }),
    [pitchSnapshot],
  );

  useEffect(() => {
    rootRef.current?.focus({ preventScroll: true });
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onSkip();
      return;
    }
    if (finished && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      onDone();
    }
  };

  return createPortal(
    <div
      ref={rootRef}
      className="onb-play"
      role="dialog"
      aria-modal="true"
      aria-label={`${ONBOARDING_TITLE}: phút 90`}
      tabIndex={-1}
      onKeyDown={onKeyDown}
    >
      <div className="onb-play__top">
        <strong className="onb-play__title">{ONBOARDING_TITLE}</strong>
        <button type="button" className="onb-play__skip" onClick={onSkip}>
          {ONBOARDING_MATCH.skipLabel}
        </button>
      </div>

      <Scoreboard
        snapshot={scoreboardSnapshot}
        status="live"
        homeTeamName={ONBOARDING_MATCH.homeTeam}
        awayTeamName={ONBOARDING_MATCH.awayTeam}
      />

      <p className="onb-play__caption" aria-live="polite">
        {frame.caption}
      </p>

      <div
        className={`onb-play__stage ${gripPhase === 'shatter' ? 'onb-play__stage--impact' : ''}`}
        onClick={finished ? onDone : undefined}
      >
        <MatchPitch snapshot={pitchSnapshot}>
          {gripPhase ? <IronGripArms phase={gripPhase} /> : null}
        </MatchPitch>

        {finished ? (
          <div className="onb-play__end">
            <button
              type="button"
              className="game-button-primary onb-play__continue"
              onClick={(event) => {
                event.stopPropagation();
                onDone();
              }}
              autoFocus
            >
              {ONBOARDING_MATCH.continueLabel}
            </button>
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
