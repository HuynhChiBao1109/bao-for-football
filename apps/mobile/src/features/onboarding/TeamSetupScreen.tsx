import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  AccessibilityInfo,
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/hooks/useAuth';
import { useCreateStarterTeamMutation } from '@/hooks/useReference';
import {
  MANAGER_NAME_MAX_LENGTH,
  TEAM_NAME_MAX_LENGTH,
  cleanTeamName,
  managerNameError,
  teamNameError,
} from '@/lib/teamName';
import { STARTER_CRESTS } from '@/onboarding/crests';
import { hasSeenOnboarding, markOnboardingSeen } from '@/onboarding/onboardingSeen';
import { color, MAX_WIDTH, space } from '@/theme';
import { startTutorialForNewTeam } from '@/tutorial/tutorialProgress';
import { Button, hapticSuccess, hapticTap, hapticWarning, Notice, Txt } from '@/ui';
import { ClubCard } from './ClubCard';
import { CrestGrid } from './CrestGrid';
import { OnboardingCinematic } from './OnboardingCinematic';

type SetupStep = 'logo' | 'name' | 'manager';

const STEPS: { key: SetupStep; label: string; title: string; copy: string }[] = [
  {
    key: 'logo',
    label: 'Logo',
    title: 'Chọn logo CLB',
    copy: 'Logo hiện ở sảnh CLB và trên các trận của bạn.',
  },
  {
    key: 'name',
    label: 'Tên CLB',
    title: 'Đặt tên câu lạc bộ',
    copy: `3–${TEAM_NAME_MAX_LENGTH} ký tự: chữ, số, khoảng trắng và . ' - &. Tên này hiện trên bảng tỉ số.`,
  },
  {
    key: 'manager',
    label: 'Tên HLV',
    title: 'Tên của bạn, huấn luyện viên trưởng',
    copy: `2–${MANAGER_NAME_MAX_LENGTH} ký tự: chữ, khoảng trắng và . ' -. Câu chuyện sẽ gọi bạn bằng tên này.`,
  },
];

/** Phones this short show the question one size down, so the card stays above the keyboard. */
const SHORT_SCREEN = 740;

function useKeyboardOpen() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const shown = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => setOpen(true));
    const hidden = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setOpen(false));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);

  return open;
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (alive) setReduced(Boolean(value));
      })
      .catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (value) => setReduced(Boolean(value)));
    return () => {
      alive = false;
      subscription.remove();
    };
  }, []);

  return reduced;
}

/** Where the manager is in the three steps. Read as one fact by screen readers. */
function StepTrack({ index }: { index: number }) {
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`Lập câu lạc bộ, bước ${index + 1} trên ${STEPS.length}: ${STEPS[index].label}`}
      accessibilityValue={{ min: 1, max: STEPS.length, now: index + 1 }}
      style={styles.track}
    >
      {STEPS.map((item, at) => (
        <View key={item.key} style={styles.trackItem}>
          <View style={[styles.trackBar, { backgroundColor: at <= index ? color.chalk : color.line }]} />
          <View style={styles.trackLabel}>
            <Txt variant="figureSm" tone={at === index ? 'chalk' : 'smoke'}>
              {at + 1}
            </Txt>
            <Txt
              variant={at === index ? 'smallStrong' : 'small'}
              tone={at === index ? 'chalk' : at < index ? 'ash' : 'smoke'}
              numberOfLines={1}
              style={styles.trackName}
            >
              {item.label}
            </Txt>
          </View>
        </View>
      ))}
    </View>
  );
}

function QuietLink({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      hitSlop={6}
      onPress={() => {
        hapticTap();
        onPress();
      }}
      style={({ pressed }) => [styles.link, pressed ? styles.linkPressed : null]}
    >
      <Txt variant="smallStrong" tone={disabled ? 'smoke' : 'ash'}>
        {label}
      </Txt>
    </Pressable>
  );
}

/**
 * logic.md 1.9 OB7: a new account (after the opening, OB1) builds its club in
 * three steps: crest, club name, manager name. Every new team gets the same
 * starter squad (OB8); the prologue and the guided tour follow on the hub.
 *
 * One question per screen. The route (app/team-setup.tsx) has already checked
 * that there is a session without a team.
 */
export function TeamSetupScreen() {
  const { session, token, setSession } = useAuth();
  const userId = session?.user?.id ?? null;
  const router = useRouter();
  const queryClient = useQueryClient();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const keyboardOpen = useKeyboardOpen();
  const reducedMotion = useReducedMotion();
  // logic.md 1.9 OB1: a new account sees the opening once before the set-up.
  const [showOpening, setShowOpening] = useState(() => !hasSeenOnboarding(userId));
  const [step, setStep] = useState<SetupStep>('logo');
  const [logo, setLogo] = useState<string>(STARTER_CRESTS[0].slug);
  const [clubName, setClubName] = useState('');
  const [managerName, setManagerName] = useState('');
  const [touched, setTouched] = useState<Record<SetupStep, boolean>>({ logo: false, name: false, manager: false });
  const [error, setError] = useState('');
  /** From a created team until the club opens: the button keeps spinning. */
  const [entering, setEntering] = useState(false);
  const createTeam = useCreateStarterTeamMutation();
  const busy = createTeam.isPending || entering;
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const stepIndex = STEPS.findIndex((item) => item.key === step);
  const current = STEPS[stepIndex];
  const clubError = teamNameError(clubName);
  const managerError = managerNameError(managerName);
  const stepError = step === 'name' ? clubError : step === 'manager' ? managerError : null;
  const crest = STARTER_CRESTS.find((item) => item.slug === logo) ?? STARTER_CRESTS[0];
  const showError = touched[step] ? stepError : null;

  function finishOpening() {
    markOnboardingSeen(userId);
    setShowOpening(false);
  }

  function replayOpening() {
    Keyboard.dismiss();
    setShowOpening(true);
  }

  // On a short phone the keyboard leaves less room than the question, the card and the line under it
  // need. The card and what is said under it (the rule, or what is wrong) win; the question scrolls up.
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const viewport = useRef(0);
  const cardBlock = useRef({ y: 0, height: 0 });

  function revealCard() {
    if (viewport.current <= 0 || cardBlock.current.height <= 0) return;
    const hidden = cardBlock.current.y + cardBlock.current.height + space.sm - viewport.current;
    // Never past the top of the card: the line being written stays in view.
    scroll.current?.scrollTo({ y: Math.max(0, Math.min(hidden, cardBlock.current.y)), animated: true });
  }

  function handleViewportLayout(event: LayoutChangeEvent) {
    viewport.current = event.nativeEvent.layout.height;
    if (step !== 'logo') revealCard();
  }

  function handleCardBlockLayout(event: LayoutChangeEvent) {
    const { y, height } = event.nativeEvent.layout;
    cardBlock.current = { y, height };
    revealCard();
  }

  function goTo(next: SetupStep) {
    if (next === 'logo') {
      Keyboard.dismiss();
      cardBlock.current = { y: 0, height: 0 };
      scroll.current?.scrollTo({ y: 0, animated: false });
    }
    setStep(next);
  }

  function goBack() {
    setError('');
    if (stepIndex > 0) goTo(STEPS[stepIndex - 1].key);
  }

  async function goNext() {
    if (busy) return;
    setTouched((value) => ({ ...value, [step]: true }));
    if (stepError) {
      hapticWarning();
      return;
    }
    if (step !== 'manager') {
      goTo(STEPS[stepIndex + 1].key);
      return;
    }
    if (clubError) {
      goTo('name');
      return;
    }
    setError('');
    // The keyboard steps aside: the whole card shows while the club is made, and so does anything that goes wrong.
    Keyboard.dismiss();
    try {
      await createTeam.mutateAsync({
        logo,
        name: cleanTeamName(clubName),
        managerName: cleanTeamName(managerName),
      });
    } catch (cause) {
      hapticWarning();
      setError((cause as Error).message);
      // The answer can get lost on a phone's network after the club was made. If it was, the
      // route sees the team in the fresh session and opens the club.
      void queryClient.invalidateQueries({ queryKey: ['session', token] });
      return;
    }
    setEntering(true);
    hapticSuccess();
    // logic.md 1.9 OB9 / TU1: the prologue and the tour start on the hub.
    startTutorialForNewTeam(userId);
    // The gate at "/" must see the new team, or it would send the manager back here.
    await queryClient.invalidateQueries({ queryKey: ['session', token] });
    // The route leaves by itself once it sees the team; go only if it has not yet.
    if (mounted.current) router.replace('/');
  }

  // The Android back button walks the steps backwards; on the first step it leaves the app as usual.
  // (During the opening, the dialogue and the play listen for it themselves.)
  const back = useRef({ handles: false, busy, goBack });
  useEffect(() => {
    back.current = { handles: !showOpening && stepIndex > 0, busy, goBack };
  });
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!back.current.handles) return false;
      if (!back.current.busy) back.current.goBack();
      return true;
    });
    return () => subscription.remove();
  }, []);

  const firstStep = useRef(true);
  useEffect(() => {
    if (firstStep.current) {
      firstStep.current = false;
      return;
    }
    AccessibilityInfo.announceForAccessibility(`Bước ${stepIndex + 1} trên ${STEPS.length}. ${STEPS[stepIndex].title}`);
  }, [stepIndex]);

  if (showOpening) {
    return <OnboardingCinematic onFinish={finishOpening} />;
  }

  const lastStep = step === 'manager';

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.page}>
      <View style={[styles.column, { paddingTop: insets.top + space.sm }]}>
        <StepTrack index={stepIndex} />

        <ScrollView
          ref={scroll}
          onLayout={handleViewportLayout}
          style={styles.fill}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Txt variant={windowHeight < SHORT_SCREEN ? 'h2' : 'h1'} accessibilityRole="header">
            {current.title}
          </Txt>

          {step === 'logo' ? (
            <>
              <Txt tone="ash">{current.copy}</Txt>
              <View style={styles.picker}>
                <CrestGrid value={logo} onChange={setLogo} />
                <Txt variant="h2" accessibilityLiveRegion="polite">
                  {crest.label}
                </Txt>
              </View>
            </>
          ) : (
            <View onLayout={handleCardBlockLayout} style={styles.cardBlock}>
              <ClubCard
                crestSlug={crest.slug}
                crestLabel={crest.label}
                clubName={clubName}
                managerName={managerName}
                field={step}
                onChangeClubName={setClubName}
                onChangeManagerName={setManagerName}
                onBlur={() => setTouched((value) => ({ ...value, [step]: true }))}
                onSubmit={() => void goNext()}
                still={reducedMotion}
              />
              {showError ? (
                <Txt variant="smallStrong" tone="redInk" accessibilityLiveRegion="assertive">
                  {showError}
                </Txt>
              ) : (
                <Txt variant="small" tone="ash">
                  {current.copy}
                </Txt>
              )}
              {lastStep ? (
                <Txt variant="small" tone="smoke" accessibilityLiveRegion="polite">
                  {busy ? 'Đang tạo đội…' : 'Đội khởi đầu được xếp sẵn, ngôi sao sẽ đến sau.'}
                </Txt>
              ) : null}
              {error ? <Notice tone="error">{error}</Notice> : null}
            </View>
          )}

          <View style={styles.links}>
            <QuietLink label="Xem lại phần mở đầu" onPress={replayOpening} disabled={busy} />
            <QuietLink label="Đăng xuất" onPress={() => setSession(null)} disabled={busy} />
          </View>
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: (keyboardOpen ? 0 : insets.bottom) + space.md }]}>
          {stepIndex > 0 ? <Button label="Quay lại" variant="quiet" size="lg" onPress={goBack} disabled={busy} /> : null}
          <Button
            label={lastStep ? 'Tạo đội' : 'Tiếp'}
            size="lg"
            loading={busy}
            onPress={() => void goNext()}
            style={styles.primary}
          />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', backgroundColor: color.black },
  column: { flex: 1, width: '100%', maxWidth: MAX_WIDTH },
  fill: { flex: 1 },
  track: { flexDirection: 'row', gap: space.xs, paddingHorizontal: space.xl },
  trackItem: { flex: 1, gap: 6 },
  trackBar: { height: 3 },
  trackLabel: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  trackName: { flexShrink: 1 },
  content: { flexGrow: 1, paddingHorizontal: space.xl, paddingTop: space.lg, paddingBottom: space.sm, gap: space.sm },
  picker: { marginTop: space.sm, gap: space.md },
  cardBlock: { marginTop: space.xs, gap: space.sm },
  // Pushed to the bottom of the page: there, and out of the way.
  links: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: space.md,
    marginTop: 'auto',
    paddingTop: space.lg,
  },
  link: { minHeight: 44, justifyContent: 'center' },
  linkPressed: { opacity: 0.55 },
  footer: {
    flexDirection: 'row',
    gap: space.sm,
    paddingHorizontal: space.xl,
    paddingTop: space.md,
    borderTopWidth: 1,
    borderTopColor: color.line,
    backgroundColor: color.black,
  },
  primary: { flex: 1 },
});
