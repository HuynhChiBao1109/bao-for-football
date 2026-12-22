import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRightIcon, CloseIcon } from '../icons';
import { useSession } from '../../hooks/useSession';
import { fillStorySteps, speakerInitials, speakerTone, storyArtUrl, storyArtUrls } from '../../lib/story';
import type { StoryStep } from '../../types';
import './modes.css';

/**
 * logic.md 1.8 S14: the speaker's face in the round badge (the portrait,
 * zoomed on the head), or the initials when there is no portrait.
 */
function SpeakerBadge({ speaker, portrait }: { speaker: string; portrait?: string | null }) {
  const url = storyArtUrl(portrait);
  if (url) {
    return (
      <span
        className="story-vn__badge story-vn__badge--face"
        data-tone={speakerTone(speaker)}
        style={{ backgroundImage: `url("${url}")` }}
        aria-hidden="true"
      />
    );
  }
  return (
    <span className="story-vn__badge" data-tone={speakerTone(speaker)} aria-hidden="true">
      {speakerInitials(speaker)}
    </span>
  );
}

/** Typewriter speed: 2 characters every 40 ms (~50 characters a second). */
const CHARS_PER_TICK = 2;
const TICK_MS = 40;

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
  );
}

/**
 * logic.md 1.8 S11: the visual-novel layer. One step per click: the first
 * click finishes the typewriter, the next one moves on. Space / Enter work as
 * clicks (the stage is a focused button); Escape closes (or skips).
 */
export function StoryDialogue({
  steps,
  title,
  teamName,
  managerName,
  finalLabel = 'Tiếp tục',
  onDone,
  onSkip,
  onClose,
}: {
  steps: StoryStep[];
  title?: string;
  teamName?: string | null;
  /** logic.md 1.9 OB7: {hlv}; missing = the session's manager name ("Huy" when unset). */
  managerName?: string | null;
  /** Label of the last click, e.g. "Vào trận". */
  finalLabel?: string;
  /** After the last step, or "Bỏ qua" when onSkip is missing. */
  onDone: () => void;
  /** "Bỏ qua", when skipping should do more than finishing (the opening skips the whole flow). */
  onSkip?: () => void;
  /** Closes without finishing (Escape, the close button). Missing: Escape = onDone. */
  onClose?: () => void;
}) {
  const { data: session } = useSession();
  const team = teamName ?? session?.team?.teamName ?? null;
  const manager = managerName ?? session?.team?.managerName ?? null;
  const items = useMemo(
    () =>
      fillStorySteps(steps, team, manager).filter((step) => step.text.trim() || step.kind === 'line'),
    [steps, team, manager],
  );
  const [index, setIndex] = useState(0);
  const [count, setCount] = useState(0);
  const [reducedMotion] = useState(prefersReducedMotion);
  const stageRef = useRef<HTMLButtonElement>(null);

  const step = items[Math.min(index, items.length - 1)] ?? null;
  const chars = useMemo(() => Array.from((step?.text ?? '').normalize('NFC')), [step]);
  const instant = reducedMotion || step?.kind === 'scene';
  const shown = instant ? chars.length : Math.min(count, chars.length);
  const complete = shown >= chars.length;
  const isLast = index >= items.length - 1;
  const scene = useMemo(() => {
    for (let at = Math.min(index, items.length - 1); at >= 0; at -= 1) {
      const item = items[at];
      if (item.kind === 'scene') return { text: item.text, background: storyArtUrl(item.background) };
    }
    return null;
  }, [index, items]);
  const background = scene?.background ?? null;
  const portrait = step?.kind === 'line' ? storyArtUrl(step.portrait) : null;

  useEffect(() => {
    stageRef.current?.focus({ preventScroll: true });
  }, []);

  // S14: load every portrait and background up front, so a click never waits for one.
  useEffect(() => {
    for (const url of storyArtUrls(items)) {
      const image = new Image();
      image.decoding = 'async';
      image.src = url;
    }
  }, [items]);

  useEffect(() => {
    if (complete) return undefined;
    const timer = window.setTimeout(() => setCount((value) => value + CHARS_PER_TICK), TICK_MS);
    return () => window.clearTimeout(timer);
  }, [complete, count]);

  if (!step) return null;

  const advance = () => {
    if (!complete) {
      setCount(chars.length);
      return;
    }
    if (!isLast) {
      setIndex((value) => value + 1);
      setCount(0);
      return;
    }
    onDone();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    (onClose ?? onSkip ?? onDone)();
  };

  const nextLabel = !complete ? 'Hiện hết đoạn này' : isLast ? finalLabel : 'Tiếp tục';
  const announce =
    step.kind === 'line' ? `${step.speaker}: ${step.text}` : step.kind === 'scene' ? `Cảnh: ${step.text}` : step.text;

  return createPortal(
    <div
      className="story-vn"
      data-tutorial-blocker="story-dialogue"
      data-art={background ? 'on' : 'off'}
      data-step={step.kind}
      role="dialog"
      aria-modal="true"
      aria-label={title ?? 'Câu chuyện'}
      onKeyDown={onKeyDown}
    >
      {background ? (
        <span className="story-vn__backdrop" aria-hidden="true">
          <img key={background} className="story-vn__backdrop-image" src={background} alt="" decoding="async" />
        </span>
      ) : null}
      <div className="story-vn__top">
        {title ? <strong className="story-vn__title">{title}</strong> : <span />}
        <span className="story-vn__progress" aria-label={`Đoạn ${index + 1} trên ${items.length}`}>
          {index + 1}/{items.length}
        </span>
        <button type="button" className="story-vn__skip" onClick={onSkip ?? onDone}>
          Bỏ qua
        </button>
        {onClose ? (
          <button type="button" className="story-vn__close" onClick={onClose} aria-label="Đóng câu chuyện">
            <CloseIcon size={18} />
          </button>
        ) : null}
      </div>

      <button
        ref={stageRef}
        type="button"
        className="story-vn__stage"
        data-kind={step.kind}
        onClick={advance}
        aria-label={nextLabel}
      >
        {step.kind === 'scene' ? (
          <span className="story-vn__scene" key={index} aria-hidden="true">
            <span className="story-vn__scene-label">Cảnh</span>
            <span className="story-vn__scene-text">{step.text}</span>
          </span>
        ) : (
          <>
            {portrait ? (
              <span className="story-vn__cast" aria-hidden="true">
                <img
                  key={step.kind === 'line' ? step.speaker : portrait}
                  className="story-vn__portrait"
                  src={portrait}
                  alt=""
                  decoding="async"
                />
              </span>
            ) : null}
            {scene ? (
              <span className="story-vn__place" aria-hidden="true">
                {scene.text}
              </span>
            ) : null}
            <span className="story-vn__box" data-kind={step.kind} key={index} aria-hidden="true">
              {step.kind === 'line' ? (
                <span className="story-vn__speaker">
                  <SpeakerBadge speaker={step.speaker} portrait={step.portrait} />
                  <span className="story-vn__name">{step.speaker}</span>
                </span>
              ) : null}
              <span className="story-vn__text">
                {chars.slice(0, shown).join('')}
                <span className="story-vn__ghost">{chars.slice(shown).join('')}</span>
              </span>
            </span>
          </>
        )}
        <span className="story-vn__next" data-ready={complete} aria-hidden="true">
          {isLast ? finalLabel : 'Tiếp tục'}
          <ChevronRightIcon size={16} />
        </span>
      </button>

      <p className="story-vn__sr" aria-live="polite">
        {announce}
      </p>
    </div>,
    document.body,
  );
}

/** The steps as a short read-only transcript (stage detail, match result). */
export function StoryTranscript({
  steps,
  teamName,
  managerName,
  label,
}: {
  steps: StoryStep[];
  teamName?: string | null;
  managerName?: string | null;
  label?: string;
}) {
  const { data: session } = useSession();
  const team = teamName ?? session?.team?.teamName ?? null;
  const manager = managerName ?? session?.team?.managerName ?? null;
  const items = useMemo(() => fillStorySteps(steps, team, manager), [steps, team, manager]);
  if (!items.length) return null;

  return (
    <ol className="story-transcript" aria-label={label}>
      {items.map((step, index) =>
        step.kind === 'scene' ? (
          <li key={index} className="story-transcript__scene">
            {step.text}
          </li>
        ) : step.kind === 'line' ? (
          <li key={index} className="story-transcript__line">
            <SpeakerBadge speaker={step.speaker} portrait={step.portrait} />
            <span>
              <strong>{step.speaker}</strong> {step.text}
            </span>
          </li>
        ) : (
          <li key={index} className="story-transcript__narration">
            {step.text}
          </li>
        ),
      )}
    </ol>
  );
}
