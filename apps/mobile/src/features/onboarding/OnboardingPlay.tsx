import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, BackHandler, Easing, Platform, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMatchMotion, type RenderedMatchSnapshot } from '@/hooks/useMatchMotion';
import { useT } from '@/i18n';
import { MatchPitch, PITCH_ASPECT } from '@/match/MatchPitch';
import { Scoreboard } from '@/match/Scoreboard';
import { ONBOARDING_MATCH, ONBOARDING_TITLE } from '@/onboarding/onboardingScript';
import {
  GRIP_IMPACT_Y,
  ONBOARDING_BEATS,
  buildOnboardingFrames,
  type OnboardingBeat,
} from '@/onboarding/onboardingTimeline';
import { color, MAX_WIDTH, space } from '@/theme';
import type { MatchSnapshot } from '@/types';
import { Button, hapticTap, Txt } from '@/ui';
import { IronGripArms, type GripPhase } from './IronGripArms';

const NATIVE = Platform.OS !== 'web';
const EASE_OUT = Easing.bezier(0.2, 0.7, 0.2, 1);
const GRIP_BEAT = ONBOARDING_BEATS.indexOf('grip');
const STAGE_SIDE = space.sm;
/** onbImpactJolt: 300 ms, the pitch knocked to these offsets in turn. */
const JOLT_STEPS_MS = [60, 75, 75, 90];
const JOLT_AT = [0, 1, 2, 3, 4];
const JOLT_X = [0, -5, 4, -2, 0];
const JOLT_Y = [0, 3, -3, 1, 0];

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
 *
 * Fills its parent (a white full-screen stage). The Android back button skips.
 */
export function OnboardingPlay({ onDone, onSkip }: { onDone: () => void; onSkip: () => void }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const frames = useMemo(() => buildOnboardingFrames(), []);
  const lastFrameId = frames[frames.length - 1].frameId;
  const [index, setIndex] = useState(0);
  const [finished, setFinished] = useState(false);
  const [stage, setStage] = useState({ width: 0, height: 0 });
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

  const rendered = useMatchMotion(frame, { onTickComplete, skillCharge: true }) as RenderedMatchSnapshot | null;
  const pitchSnapshot = rendered ?? frame;
  const gripPhase = gripPhaseOf(frame.beat, Number(pitchSnapshot.ball.y));
  const shattered = gripPhase === 'shatter';
  // The scoreboard reads "Hiệp 2"; the pitch itself is not mirrored.
  const scoreboardSnapshot = useMemo(() => ({ ...pitchSnapshot, phase: 'second_half' }), [pitchSnapshot]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onSkip();
      return true;
    });
    return () => subscription.remove();
  }, [onSkip]);

  // The ball breaks the arms: one short jolt of the whole pitch. (The knock in the hand comes
  // with the goal, a moment later, from the pitch itself.)
  const jolt = useRef(new Animated.Value(0)).current;
  // Built once: this component draws again on every frame of the play.
  const joltStyle = useMemo(
    () => ({
      transform: [
        { translateX: jolt.interpolate({ inputRange: JOLT_AT, outputRange: JOLT_X }) },
        { translateY: jolt.interpolate({ inputRange: JOLT_AT, outputRange: JOLT_Y }) },
      ],
    }),
    [jolt],
  );
  useEffect(() => {
    if (!shattered) return undefined;
    const knock = Animated.sequence(
      JOLT_STEPS_MS.map((duration, at) =>
        Animated.timing(jolt, { toValue: at + 1, duration, easing: EASE_OUT, useNativeDriver: NATIVE }),
      ),
    );
    knock.start();
    return () => knock.stop();
  }, [jolt, shattered]);

  const endFade = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!finished) return undefined;
    const reveal = Animated.timing(endFade, { toValue: 1, duration: 520, easing: EASE_OUT, useNativeDriver: NATIVE });
    reveal.start();
    return () => reveal.stop();
  }, [endFade, finished]);

  function handleStageLayout(event: LayoutChangeEvent) {
    const { width, height } = event.nativeEvent.layout;
    setStage((current) =>
      Math.abs(current.width - width) < 0.5 && Math.abs(current.height - height) < 0.5 ? current : { width, height },
    );
  }

  // As large as the space left under the caption allows, in the pitch's own proportion.
  const pitchWidth = Math.max(
    0,
    Math.floor(Math.min(stage.width - STAGE_SIDE * 2, stage.height * PITCH_ASPECT)),
  );

  return (
    <View
      accessibilityViewIsModal
      accessibilityLabel={t('onboarding.playA11y', { title: t(ONBOARDING_TITLE) })}
      style={[styles.page, { paddingTop: insets.top, paddingBottom: insets.bottom + space.sm }]}
    >
      <View style={styles.column}>
        <View style={styles.top}>
          <Txt variant="h3" numberOfLines={1} accessibilityRole="header" style={styles.title}>
            {t(ONBOARDING_TITLE)}
          </Txt>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('onboarding.skipOpeningA11y')}
            hitSlop={6}
            onPress={() => {
              hapticTap();
              onSkip();
            }}
            style={({ pressed }) => [styles.skip, pressed ? styles.pressed : null]}
          >
            <Txt variant="smallStrong" tone="ash">
              {ONBOARDING_MATCH.skipLabel}
            </Txt>
          </Pressable>
        </View>

        <Scoreboard
          snapshot={scoreboardSnapshot}
          status="live"
          homeTeamName={ONBOARDING_MATCH.homeTeam}
          awayTeamName={ONBOARDING_MATCH.awayTeam}
        />

        <View style={styles.caption}>
          <Txt
            variant="bodyStrong"
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            accessibilityLiveRegion="polite"
          >
            {ONBOARDING_MATCH.captions[frame.beat]}
          </Txt>
        </View>

        <Pressable
          accessible={false}
          disabled={!finished}
          onPress={onDone}
          onLayout={handleStageLayout}
          style={styles.stage}
        >
          {pitchWidth > 0 ? (
            <Animated.View style={[{ width: pitchWidth }, joltStyle]}>
              <MatchPitch snapshot={pitchSnapshot}>{gripPhase ? <IronGripArms phase={gripPhase} /> : null}</MatchPitch>
            </Animated.View>
          ) : null}

          {finished ? (
            <Animated.View style={[styles.end, { opacity: endFade }]}>
              <Button label={ONBOARDING_MATCH.continueLabel} size="lg" full onPress={onDone} />
            </Animated.View>
          ) : null}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', backgroundColor: color.paper },
  column: { flex: 1, width: '100%', maxWidth: MAX_WIDTH },
  // The same bar as the dialogue before and after (components/StoryDialogue).
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 52,
    paddingLeft: space.xl,
    paddingRight: space.sm,
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  title: { flex: 1 },
  skip: { minHeight: 44, minWidth: 44, paddingHorizontal: space.sm, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.55 },
  caption: { height: 60, justifyContent: 'center', paddingHorizontal: space.xl },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  end: { position: 'absolute', left: space.xl, right: space.xl, bottom: space.lg },
});
