import { usePathname } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StoryDialogue } from '@/components/StoryDialogue';
import { useAuth } from '@/hooks/useAuth';
import { useDailyLoginStatus } from '@/hooks/useDailyLogin';
import { useStory } from '@/hooks/useGameModes';
import { usePlayerCards } from '@/hooks/usePlayerCards';
import { useSession } from '@/hooks/useSession';
import { useManagerName } from '@/hooks/useTeam';
import { useT } from '@/i18n';
import { isDayOnePlayer } from '@/lib/squadIdentity';
import { fillStoryText } from '@/lib/story';
import { PROLOGUE_FINAL_LABEL, PROLOGUE_STEPS, PROLOGUE_TITLE } from '@/onboarding/onboardingScript';
import { color, radius, space } from '@/theme';
import { Button, Slab, Txt } from '@/ui';
import { MOBILE_TUTORIAL_STEPS } from './mobileSteps';
import { hasTarget, measureTarget, revealTarget, type TargetRect } from './targets';
import { TutorialContext } from './tutorialContext';
import { settleStep, stepIndex, stepText, type TutorialFacts } from './tutorialMachine';
import {
  isUpgradeTourDone,
  loadTutorialProgress,
  saveTutorialProgress,
  saveUpgradeTourDone,
  type TutorialProgress,
} from './tutorialProgress';
import { listenTutorialSignals, type TutorialSignal } from './tutorialSignals';
import { TUTORIAL_GUIDE, type TutorialPlace, type TutorialStep } from './tutorialSteps';
import { awaitsFirstUpgrade, isUpgradeStageNext, UPGRADE_TUTORIAL_STEPS } from './upgradeSteps';

const TICK_MS = 150;
/** A target still missing after this long: show the bubble on its own instead. */
const MISSING_TARGET_MS = 1600;
const HOLE_PAD = 6;
/** Facts other screens state for the tour (see targets.tsx). */
const BLOCKER_MARK = 'tutorial-blocker';
const MATCH_LOST_MARK = 'match-result-retry';

type TourView = {
  index: number;
  ready: boolean;
  blocked: boolean;
  rect: TargetRect | null;
  /** The target exists but is scrolled out of sight. */
  offscreen: boolean;
  targetMissing: boolean;
  matchLost: boolean;
};

function placeOf(pathname: string): TutorialPlace | null {
  if (pathname.startsWith('/match/')) return 'match';
  if (pathname === '/' || pathname === '/login' || pathname === '/team-setup' || pathname === '/admin') return null;
  return 'hub';
}

function sameView(a: TourView | null, b: TourView) {
  if (!a) return false;
  const ra = a.rect;
  const rb = b.rect;
  const sameRect =
    ra === rb ||
    (ra !== null &&
      rb !== null &&
      Math.abs(ra.x - rb.x) < 0.5 &&
      Math.abs(ra.y - rb.y) < 0.5 &&
      Math.abs(ra.width - rb.width) < 0.5 &&
      Math.abs(ra.height - rb.height) < 0.5);
  return (
    sameRect &&
    a.index === b.index &&
    a.ready === b.ready &&
    a.blocked === b.blocked &&
    a.offscreen === b.offscreen &&
    a.targetMissing === b.targetMissing &&
    a.matchLost === b.matchLost
  );
}

/**
 * logic.md 1.9 TU1–TU6: the prologue and the guided tour of a new account, and
 * the short tour about raising attributes before the stage that asks for it.
 * Mounted once around the screens (keyed by user id in the root layout).
 */
export function TutorialProvider({ children }: { children: ReactNode }) {
  const t = useT();
  const { session, isAdmin } = useAuth();
  const userId = session?.user?.id ?? null;
  const pathname = usePathname();
  const place = placeOf(pathname);
  const window = useWindowDimensions();
  const [progress, setProgressState] = useState<TutorialProgress | null>(() =>
    isAdmin ? null : loadTutorialProgress(userId),
  );
  const firstRunning = progress?.status === 'running';
  const firstActive = progress?.status === 'prologue' || firstRunning;
  // TU6: only its end is stored; a reload starts it again, and done steps skip themselves.
  const [upgrade, setUpgrade] = useState<TutorialProgress | null>(() =>
    isAdmin || isUpgradeTourDone(userId) ? { status: 'done', step: null } : null,
  );
  const upgradeRunning = !firstActive && upgrade?.status === 'running';
  const running = firstRunning || upgradeRunning;
  const active = firstActive || upgradeRunning;
  const STEPS = upgradeRunning ? UPGRADE_TUTORIAL_STEPS : MOBILE_TUTORIAL_STEPS;

  const setProgress = useCallback(
    (next: TutorialProgress) => {
      if (upgradeRunning) {
        setUpgrade(next);
        if (next.status === 'done') saveUpgradeTourDone(userId);
        return;
      }
      setProgressState(next);
      saveTutorialProgress(userId, next);
    },
    [upgradeRunning, userId],
  );

  const { data: sessionData } = useSession();
  const hasTeam = Boolean(sessionData?.team);
  // The web reloads the page after team set-up; here the provider is already
  // mounted when the new team's progress is written, so read it again then.
  useEffect(() => {
    if (!hasTeam || isAdmin || progress !== null) return;
    const stored = loadTutorialProgress(userId);
    if (stored) setProgressState(stored);
  }, [hasTeam, isAdmin, progress, userId]);
  const teamName = sessionData?.team?.teamName ?? null;
  // logic.md 1.9 OB7: {hlv} in the prologue and in the tour's lines.
  const managerName = useManagerName();
  const daily = useDailyLoginStatus(firstRunning && Boolean(sessionData?.team));
  const { data: cards } = usePlayerCards();
  // TU6: the story is only asked for while the squad still waits for its first upgrade.
  const mayUpgrade = !firstActive && upgrade === null && awaitsFirstUpgrade(cards);
  const story = useStory(mayUpgrade ? Number(sessionData?.team?.id ?? 0) : 0);
  const upgradeDue = mayUpgrade && place === 'hub' && isUpgradeStageNext(story.data);
  useEffect(() => {
    if (upgradeDue) setUpgrade({ status: 'running', step: UPGRADE_TUTORIAL_STEPS[0].id });
  }, [upgradeDue]);
  const facts = useMemo<TutorialFacts>(() => {
    const dayOne = daily.data?.rewards.find((reward) => reward.day === 1);
    const dayOneClaimed = daily.data ? dayOne?.state === 'claimed' : undefined;
    return {
      dayOneClaimed,
      canClaimDaily: daily.data ? daily.data.canClaim : undefined,
      // Day 1 gives Hao Steven, so a claimed day 1 counts before the squad list is refetched.
      dayOneOwned: dayOneClaimed || (cards ? cards.some(isDayOnePlayer) : undefined),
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

  const [view, setView] = useState<TourView | null>(null);
  const missingSinceRef = useRef<{ step: string; since: number } | null>(null);
  const revealedStepRef = useRef<string | null>(null);
  const storedStep = (upgradeRunning ? upgrade?.step : progress?.step) ?? null;

  useEffect(() => {
    if (!running) return undefined;
    let cancelled = false;
    let busy = false;

    const tick = async () => {
      if (busy || cancelled) return;
      busy = true;
      try {
        const settled = settleStep(STEPS, stepIndex(STEPS, storedStep), {
          place,
          has: hasTarget,
          signals: signalsRef.current,
          facts,
        });
        if (settled.index >= STEPS.length) {
          setProgress({ status: 'done', step: null });
          return;
        }
        const step = STEPS[settled.index];
        if (step.id !== storedStep) {
          setProgress({ status: 'running', step: step.id });
          return;
        }

        const wanted = settled.ready && step.target ? step.target : null;
        const exists = wanted ? hasTarget(wanted) : false;
        if (wanted && exists && revealedStepRef.current !== step.id) {
          revealedStepRef.current = step.id;
          revealTarget(wanted);
        }
        const measured = wanted && exists ? await measureTarget(wanted) : null;
        if (cancelled) return;

        const onScreen =
          measured !== null &&
          measured.y + measured.height > 8 &&
          measured.y < window.height - 8 &&
          measured.x + measured.width > 8 &&
          measured.x < window.width - 8;
        const rect = onScreen ? measured : null;

        const now = Date.now();
        if (!step.target || measured) {
          missingSinceRef.current = null;
        } else if (missingSinceRef.current?.step !== step.id) {
          missingSinceRef.current = { step: step.id, since: now };
        }

        const next: TourView = {
          index: settled.index,
          ready: settled.ready,
          blocked: hasTarget(BLOCKER_MARK),
          rect,
          offscreen: measured !== null && !onScreen,
          targetMissing:
            Boolean(step.target) && !measured && now - (missingSinceRef.current?.since ?? now) > MISSING_TARGET_MS,
          matchLost: hasTarget(MATCH_LOST_MARK),
        };
        setView((previous) => (sameView(previous, next) ? previous : next));
      } finally {
        busy = false;
      }
    };

    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, TICK_MS);
    return () => {
      cancelled = true;
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [STEPS, facts, place, running, setProgress, signalCount, storedStep, window.height, window.width]);

  const currentStep: TutorialStep | null = running && storedStep ? STEPS[stepIndex(STEPS, storedStep)] : null;
  const contextValue = useMemo(
    () => ({ active, holdKickoff: Boolean(running && currentStep?.holdKickoff) }),
    [active, currentStep?.holdKickoff, running],
  );

  const fill = useCallback((text: string) => fillStoryText(text, teamName, managerName), [managerName, teamName]);

  const finishPrologue = useCallback(
    () => setProgress({ status: 'running', step: MOBILE_TUTORIAL_STEPS[0].id }),
    [setProgress],
  );

  const shownView = running && view && view.index === stepIndex(STEPS, storedStep) ? view : null;

  return (
    <TutorialContext.Provider value={contextValue}>
      {children}
      {progress?.status === 'prologue' && place === 'hub' && sessionData?.team ? (
        <StoryDialogue
          steps={PROLOGUE_STEPS}
          title={t(PROLOGUE_TITLE)}
          teamName={teamName}
          managerName={managerName}
          finalLabel={t(PROLOGUE_FINAL_LABEL)}
          onDone={finishPrologue}
        />
      ) : null}
      {shownView && currentStep ? (
        <TutorialOverlay
          step={currentStep}
          view={shownView}
          total={STEPS.length}
          text={stepText(currentStep, fill, shownView.matchLost)}
          onNext={() => {
            const next = STEPS[shownView.index + 1];
            setProgress(next ? { status: 'running', step: next.id } : { status: 'done', step: null });
          }}
          onSkip={() => setProgress({ status: 'done', step: null })}
        />
      ) : null}
    </TutorialContext.Provider>
  );
}

type Hole = { top: number; left: number; right: number; bottom: number };

function TutorialOverlay({
  step,
  view,
  total,
  text,
  onNext,
  onSkip,
}: {
  step: TutorialStep;
  view: TourView;
  total: number;
  text: string;
  onNext: () => void;
  onSkip: () => void;
}) {
  const t = useT();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [confirming, setConfirming] = useState<string | null>(null);
  const confirmOpen = confirming === step.id;
  const visible =
    view.ready &&
    !view.blocked &&
    step.kind !== 'wait' &&
    (!step.target || Boolean(view.rect) || view.targetMissing || view.offscreen);

  if (!visible) return null;

  const hole: Hole | null = view.rect
    ? {
        top: Math.max(0, view.rect.y - HOLE_PAD),
        left: Math.max(0, view.rect.x - HOLE_PAD),
        right: Math.min(width, view.rect.x + view.rect.width + HOLE_PAD),
        bottom: Math.min(height, view.rect.y + view.rect.height + HOLE_PAD),
      }
    : null;
  const isInfo = step.kind === 'info';

  return (
    <View style={styles.layer} accessibilityLiveRegion="polite">
      {hole ? (
        <>
          <Shade style={{ top: 0, left: 0, right: 0, height: hole.top }} />
          <Shade style={{ top: hole.bottom, left: 0, right: 0, bottom: 0 }} />
          <Shade style={{ top: hole.top, left: 0, width: hole.left, height: hole.bottom - hole.top }} />
          <Shade style={{ top: hole.top, left: hole.right, right: 0, height: hole.bottom - hole.top }} />
          <View
            testID="tutorial-ring"
            style={[
              styles.ring,
              {
                top: hole.top,
                left: hole.left,
                width: hole.right - hole.left,
                height: hole.bottom - hole.top,
                // Cyan asks for a press. An info step only lights the thing up: its edge is white.
                borderColor: isInfo ? color.white : color.cyan,
              },
            ]}
          />
          {isInfo ? (
            // Info steps only explain: the highlighted thing is not pressable yet.
            <Shade
              clear
              style={{ top: hole.top, left: hole.left, width: hole.right - hole.left, height: hole.bottom - hole.top }}
            />
          ) : null}
        </>
      ) : isInfo ? (
        <Shade style={{ top: 0, left: 0, right: 0, bottom: 0 }} />
      ) : null}

      <View
        testID="tutorial-bubble"
        accessibilityRole="alert"
        accessibilityLabel={t('tutorial.bubbleA11y', { guide: TUTORIAL_GUIDE.name })}
        style={[styles.bubble, placeBubble(hole, width, height, insets.top, insets.bottom)]}
      >
        <View style={styles.head}>
          <Slab shape="skew" fill={color.blue} style={styles.badge}>
            <Txt variant="figureSm" tone="ink">
              {TUTORIAL_GUIDE.initials}
            </Txt>
          </Slab>
          <Txt variant="smallStrong" tone="white" style={styles.guide} numberOfLines={1}>
            {TUTORIAL_GUIDE.name}
          </Txt>
          <Txt
            variant="figureSm"
            tone="frost"
            accessibilityLabel={t('tutorial.stepOfA11y', { step: view.index + 1, total })}
          >
            {view.index + 1}/{total}
          </Txt>
        </View>

        <Txt variant="body" tone="white">{text}</Txt>

        {step.kind === 'action' && step.target && !view.rect ? (
          <Txt variant="small" tone="gold">
            {view.offscreen ? t('tutorial.targetOffscreen') : t('tutorial.targetMissing')}
          </Txt>
        ) : null}

        {confirmOpen ? (
          <View style={styles.confirm}>
            <Txt variant="small" tone="frost">
              {t('tutorial.skipConfirm')}
            </Txt>
            <View style={styles.actions}>
              <Pressable accessibilityRole="button" hitSlop={10} onPress={() => setConfirming(null)}>
                <Txt variant="smallStrong" tone="white" style={styles.link}>
                  {t('tutorial.continueTutorial')}
                </Txt>
              </Pressable>
              <Button label={t('common.skip')} variant="quiet" size="sm" onPress={onSkip} />
            </View>
          </View>
        ) : (
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" hitSlop={10} onPress={() => setConfirming(step.id)}>
              <Txt variant="small" tone="frost" style={styles.link}>
                {t('tutorial.skipTutorial')}
              </Txt>
            </Pressable>
            {isInfo ? (
              <Button label={step.nextLabel ?? t('common.next')} size="sm" onPress={onNext} />
            ) : (
              <Txt variant="small" tone="frost" style={styles.wait}>
                {t('tutorial.followInstruction')}
              </Txt>
            )}
          </View>
        )}
      </View>
    </View>
  );
}

/** Dims and swallows touches. `clear` swallows without dimming. */
function Shade({ style, clear }: { style: ViewStyle; clear?: boolean }) {
  return (
    <Pressable
      accessible={false}
      style={[styles.shade, clear ? null : { backgroundColor: color.scrim }, style]}
    />
  );
}

/** Below the target if there is room, else above, else docked at the bottom of the screen. */
function placeBubble(hole: Hole | null, width: number, height: number, topInset: number, bottomInset: number): ViewStyle {
  const margin = 12;
  const bubbleWidth = Math.min(380, width - margin * 2);
  const room = 210;
  const centred = (width - bubbleWidth) / 2;
  if (!hole) {
    return { width: bubbleWidth, left: centred, bottom: bottomInset + margin + 72 };
  }
  const centre = (hole.left + hole.right) / 2;
  const left = Math.min(Math.max(margin, centre - bubbleWidth / 2), width - bubbleWidth - margin);
  if (height - bottomInset - hole.bottom >= room) return { width: bubbleWidth, left, top: hole.bottom + margin };
  if (hole.top - topInset >= room) return { width: bubbleWidth, left, bottom: height - hole.top + margin };
  return { width: bubbleWidth, left: centred, bottom: bottomInset + margin };
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, pointerEvents: 'box-none' },
  shade: { position: 'absolute' },
  // 3 points: a cyan line thinner than that does not hold against the white page.
  ring: { position: 'absolute', borderWidth: 3, borderRadius: radius.sm, pointerEvents: 'none' },
  // An ink plane: it reads over the white page, over the veil and over the pitch alike.
  bubble: {
    position: 'absolute',
    backgroundColor: color.deep,
    borderRadius: radius.md,
    borderLeftWidth: 4,
    borderLeftColor: color.cyan,
    borderTopWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderTopColor: color.line,
    borderRightColor: color.line,
    borderBottomColor: color.line,
    padding: space.lg,
    gap: space.sm,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  badge: { width: 38, height: 26, alignItems: 'center', justifyContent: 'center' },
  guide: { flex: 1 },
  confirm: { gap: space.sm },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, minHeight: 36 },
  link: { textDecorationLine: 'underline' },
  wait: { flexShrink: 1, textAlign: 'right' },
});
