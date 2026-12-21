import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { StoryDialogue } from '../../components/modes/StoryDialogue';
import { useAuth } from '../../hooks/useAuth';
import { useDailyLoginStatus } from '../../hooks/useDailyLogin';
import { usePlayerCards } from '../../hooks/usePlayerCards';
import { useSession } from '../../hooks/useSession';
import { fillStoryText, speakerTone } from '../../lib/story';
import { identityOf } from '../../lib/squadIdentity';
import { ROUTES } from '../../routes';
import type { UserPlayerCard } from '../../types';
import { PROLOGUE_FINAL_LABEL, PROLOGUE_STEPS, PROLOGUE_TITLE } from '../onboardingScript';
import { TutorialContext } from './tutorialContext';
import { settleStep, stepIndex, stepText, type TutorialFacts } from './tutorialMachine';
import {
  loadTutorialProgress,
  saveTutorialProgress,
  type TutorialProgress,
} from './tutorialProgress';
import { listenTutorialSignals, type TutorialSignal } from './tutorialSignals';
import { TUTORIAL_GUIDE, TUTORIAL_STEPS, type TutorialPlace, type TutorialStep } from './tutorialSteps';
import './tutorial.css';

const TICK_MS = 150;
/** A target still missing after this long: show the bubble in the middle instead. */
const MISSING_TARGET_MS = 1600;
const HOLE_PAD = 6;

type Rect = { top: number; left: number; width: number; height: number };

type View = {
  index: number;
  ready: boolean;
  blocked: boolean;
  rect: Rect | null;
  targetMissing: boolean;
  matchLost: boolean;
  viewport: { width: number; height: number };
};

function placeOf(pathname: string): TutorialPlace | null {
  if (pathname === ROUTES.club) return 'hub';
  if (pathname.startsWith('/match/live/')) return 'match';
  return null;
}

function findTarget(name: string): HTMLElement | null {
  const nodes = document.querySelectorAll<HTMLElement>(`[data-tutorial="${name}"]`);
  for (const node of nodes) {
    const rect = node.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return node;
  }
  return null;
}

function sameView(a: View | null, b: View) {
  if (!a) return false;
  const ra = a.rect;
  const rb = b.rect;
  const sameRect =
    ra === rb ||
    (ra !== null &&
      rb !== null &&
      Math.abs(ra.top - rb.top) < 0.5 &&
      Math.abs(ra.left - rb.left) < 0.5 &&
      Math.abs(ra.width - rb.width) < 0.5 &&
      Math.abs(ra.height - rb.height) < 0.5);
  return (
    sameRect &&
    a.index === b.index &&
    a.ready === b.ready &&
    a.blocked === b.blocked &&
    a.targetMissing === b.targetMissing &&
    a.matchLost === b.matchLost &&
    a.viewport.width === b.viewport.width &&
    a.viewport.height === b.viewport.height
  );
}

function isLoki(card: Pick<UserPlayerCard, 'identityKey' | 'name'>) {
  return identityOf(card) === 'loki';
}

/**
 * logic.md 1.9 TU1–TU5: the prologue and the guided tour of a new account.
 * Mounted once around the routes (keyed by user id in App.tsx).
 */
export function TutorialProvider({ children }: { children: ReactNode }) {
  const { session, isAdmin } = useAuth();
  const userId = session?.user?.id ?? null;
  const location = useLocation();
  const place = placeOf(location.pathname);
  const [progress, setProgressState] = useState<TutorialProgress | null>(() =>
    isAdmin ? null : loadTutorialProgress(userId),
  );
  const running = progress?.status === 'running';
  const active = progress?.status === 'prologue' || running;

  const setProgress = useCallback(
    (next: TutorialProgress) => {
      setProgressState(next);
      saveTutorialProgress(userId, next);
    },
    [userId],
  );

  const { data: sessionData } = useSession();
  const teamName = sessionData?.team?.teamName ?? null;
  const managerName = sessionData?.team?.managerName ?? null;
  const daily = useDailyLoginStatus(running && Boolean(sessionData?.team));
  const { data: cards } = usePlayerCards();
  const facts = useMemo<TutorialFacts>(() => {
    const dayOne = daily.data?.rewards.find((reward) => reward.day === 1);
    const lokiClaimed = daily.data ? dayOne?.state === 'claimed' : undefined;
    return {
      lokiClaimed,
      canClaimDaily: daily.data ? daily.data.canClaim : undefined,
      // Day 1 gives Loki, so a claimed day 1 counts before the squad list is refetched.
      lokiOwned: lokiClaimed || (cards ? cards.some(isLoki) : undefined),
    };
  }, [cards, daily.data]);

  const signalsRef = useRef(new Set<TutorialSignal>());
  const [signalCount, setSignalCount] = useState(0);
  useEffect(
    () =>
      listenTutorialSignals((signal) => {
        signalsRef.current.add(signal);
        setSignalCount((count) => count + 1);
      }),
    [],
  );

  const [view, setView] = useState<View | null>(null);
  const missingSinceRef = useRef<{ step: string; since: number } | null>(null);
  const scrolledStepRef = useRef<string | null>(null);
  const storedStep = progress?.step ?? null;

  useEffect(() => {
    if (!running) return undefined;
    const tick = () => {
      const settled = settleStep(TUTORIAL_STEPS, stepIndex(TUTORIAL_STEPS, storedStep), {
        place,
        has: (name) => Boolean(document.querySelector(`[data-tutorial="${name}"]`)),
        signals: signalsRef.current,
        facts,
      });
      if (settled.index >= TUTORIAL_STEPS.length) {
        setProgress({ status: 'done', step: null });
        return;
      }
      const step = TUTORIAL_STEPS[settled.index];
      if (step.id !== storedStep) {
        setProgress({ status: 'running', step: step.id });
        return;
      }
      const target = settled.ready && step.target ? findTarget(step.target) : null;
      const now = performance.now();
      if (!step.target || target) {
        missingSinceRef.current = null;
      } else if (missingSinceRef.current?.step !== step.id) {
        missingSinceRef.current = { step: step.id, since: now };
      }
      if (target && scrolledStepRef.current !== step.id) {
        scrolledStepRef.current = step.id;
        target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
      const box = target?.getBoundingClientRect() ?? null;
      const next: View = {
        index: settled.index,
        ready: settled.ready,
        blocked: Boolean(document.querySelector('[data-tutorial-blocker]')),
        rect: box ? { top: box.top, left: box.left, width: box.width, height: box.height } : null,
        targetMissing:
          Boolean(step.target) &&
          !target &&
          now - (missingSinceRef.current?.since ?? now) > MISSING_TARGET_MS,
        matchLost:
          document.querySelector('[data-tutorial="match-result"]')?.getAttribute('data-result') ===
          'retry',
        viewport: { width: window.innerWidth, height: window.innerHeight },
      };
      setView((previous) => (sameView(previous, next) ? previous : next));
    };
    const first = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, TICK_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [facts, place, running, setProgress, signalCount, storedStep]);

  const currentStep: TutorialStep | null =
    running && storedStep ? TUTORIAL_STEPS[stepIndex(TUTORIAL_STEPS, storedStep)] : null;
  const contextValue = useMemo(
    () => ({ active, holdKickoff: Boolean(running && currentStep?.holdKickoff) }),
    [active, currentStep?.holdKickoff, running],
  );

  const fill = useCallback(
    (text: string) => fillStoryText(text, teamName, managerName),
    [managerName, teamName],
  );

  const finishPrologue = useCallback(
    () => setProgress({ status: 'running', step: TUTORIAL_STEPS[0].id }),
    [setProgress],
  );

  const shownView = running && view && view.index === stepIndex(TUTORIAL_STEPS, storedStep) ? view : null;

  return (
    <TutorialContext.Provider value={contextValue}>
      {children}
      {progress?.status === 'prologue' && place === 'hub' && sessionData?.team ? (
        <StoryDialogue
          steps={PROLOGUE_STEPS}
          title={PROLOGUE_TITLE}
          teamName={teamName}
          managerName={managerName}
          finalLabel={PROLOGUE_FINAL_LABEL}
          onDone={finishPrologue}
        />
      ) : null}
      {shownView && currentStep ? (
        <TutorialOverlay
          step={currentStep}
          view={shownView}
          text={stepText(currentStep, fill, shownView.matchLost)}
          onNext={() => {
            const next = TUTORIAL_STEPS[shownView.index + 1];
            setProgress(next ? { status: 'running', step: next.id } : { status: 'done', step: null });
          }}
          onSkip={() => setProgress({ status: 'done', step: null })}
        />
      ) : null}
    </TutorialContext.Provider>
  );
}

function TutorialOverlay({
  step,
  view,
  text,
  onNext,
  onSkip,
}: {
  step: TutorialStep;
  view: View;
  text: string;
  onNext: () => void;
  onSkip: () => void;
}) {
  const [confirming, setConfirming] = useState<string | null>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const confirmOpen = confirming === step.id;
  const visible =
    view.ready &&
    !view.blocked &&
    step.kind !== 'wait' &&
    (!step.target || Boolean(view.rect) || view.targetMissing);

  // Info steps take the keyboard focus, so Enter / Space go on.
  useEffect(() => {
    if (visible && step.kind === 'info') nextRef.current?.focus({ preventScroll: true });
  }, [step.id, step.kind, visible]);

  // Esc asks to leave the tour (and closes that question again).
  useEffect(() => {
    if (!visible) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      setConfirming((current) => (current === step.id ? null : step.id));
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [step.id, visible]);

  if (!visible) return null;

  const { width, height } = view.viewport;
  const hole = view.rect
    ? {
        top: Math.max(0, view.rect.top - HOLE_PAD),
        left: Math.max(0, view.rect.left - HOLE_PAD),
        right: Math.min(width, view.rect.left + view.rect.width + HOLE_PAD),
        bottom: Math.min(height, view.rect.top + view.rect.height + HOLE_PAD),
      }
    : null;
  const bubbleStyle = placeBubble(hole, width, height);
  const total = TUTORIAL_STEPS.length;

  return createPortal(
    <div className="tutorial" data-kind={step.kind} aria-live="polite">
      {hole ? (
        <>
          <div className="tutorial__shade" style={{ top: 0, left: 0, right: 0, height: hole.top }} />
          <div className="tutorial__shade" style={{ top: hole.bottom, left: 0, right: 0, bottom: 0 }} />
          <div
            className="tutorial__shade"
            style={{ top: hole.top, left: 0, width: hole.left, height: hole.bottom - hole.top }}
          />
          <div
            className="tutorial__shade"
            style={{ top: hole.top, left: hole.right, right: 0, height: hole.bottom - hole.top }}
          />
          <div
            className="tutorial__ring"
            data-kind={step.kind}
            style={{
              top: hole.top,
              left: hole.left,
              width: hole.right - hole.left,
              height: hole.bottom - hole.top,
            }}
          />
          {step.kind === 'info' ? (
            <div
              className="tutorial__hole-block"
              style={{
                top: hole.top,
                left: hole.left,
                width: hole.right - hole.left,
                height: hole.bottom - hole.top,
              }}
            />
          ) : null}
        </>
      ) : step.kind === 'info' ? (
        <div className="tutorial__shade" style={{ inset: 0 }} />
      ) : null}

      <section
        className="tutorial__bubble"
        style={bubbleStyle}
        role="dialog"
        aria-label={`${TUTORIAL_GUIDE.name}: hướng dẫn`}
      >
        <header className="tutorial__head">
          <span className="story-vn__badge" data-tone={speakerTone(TUTORIAL_GUIDE.name)} aria-hidden="true">
            {TUTORIAL_GUIDE.initials}
          </span>
          <strong>{TUTORIAL_GUIDE.name}</strong>
          <span className="tutorial__progress" aria-label={`Bước ${view.index + 1} trên ${total}`}>
            {view.index + 1}/{total}
          </span>
        </header>
        <p className="tutorial__text">{text}</p>
        {step.kind === 'action' && step.target && !view.rect ? (
          <p className="tutorial__hint">Mở đúng màn hình để làm bước này.</p>
        ) : null}
        {confirmOpen ? (
          <div className="tutorial__confirm" role="alertdialog" aria-label="Bỏ qua hướng dẫn?">
            <p>Bỏ qua hướng dẫn? Thầy có thể tự khám phá mọi thứ sau.</p>
            <div className="tutorial__actions">
              <button type="button" className="tutorial__link" onClick={() => setConfirming(null)}>
                Tiếp tục hướng dẫn
              </button>
              <button type="button" className="game-button-secondary tutorial__button" onClick={onSkip}>
                Bỏ qua
              </button>
            </div>
          </div>
        ) : (
          <div className="tutorial__actions">
            <button type="button" className="tutorial__link" onClick={() => setConfirming(step.id)}>
              Bỏ qua hướng dẫn
            </button>
            {step.kind === 'info' ? (
              <button
                ref={nextRef}
                type="button"
                className="game-button-primary tutorial__button"
                onClick={onNext}
              >
                {step.nextLabel ?? 'Tiếp'}
              </button>
            ) : (
              <span className="tutorial__wait">Làm theo hướng dẫn để tiếp tục</span>
            )}
          </div>
        )}
      </section>
    </div>,
    document.body,
  );
}

/** Below the target if there is room, else above, else docked at the bottom of the screen. */
function placeBubble(
  hole: { top: number; left: number; right: number; bottom: number } | null,
  width: number,
  height: number,
): CSSProperties {
  const margin = 12;
  const bubbleWidth = Math.min(380, width - margin * 2);
  const room = 200;
  if (!hole) {
    return { width: bubbleWidth, left: (width - bubbleWidth) / 2, top: '50%', transform: 'translateY(-50%)' };
  }
  const centre = (hole.left + hole.right) / 2;
  const left = Math.min(Math.max(margin, centre - bubbleWidth / 2), width - bubbleWidth - margin);
  if (height - hole.bottom >= room) return { width: bubbleWidth, left, top: hole.bottom + margin };
  if (hole.top >= room) return { width: bubbleWidth, left, bottom: height - hole.top + margin };
  return { width: bubbleWidth, left: (width - bubbleWidth) / 2, bottom: margin };
}
