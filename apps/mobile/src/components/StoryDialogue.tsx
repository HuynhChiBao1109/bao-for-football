import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  BackHandler,
  Easing,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Wordmark } from '@/components/Brand';
import { useSession } from '@/hooks/useSession';
import { useManagerName } from '@/hooks/useTeam';
import { useT } from '@/i18n';
import { resolveMedia, type ImageSource } from '@/lib/referenceImage';
import { fillStorySteps, speakerInitials, speakerTone } from '@/lib/story';
import { color, MAX_WIDTH, radius, space, type ColorName } from '@/theme';
import { useTutMark } from '@/tutorial/targets';
import type { StoryStep } from '@/types';
import { Button, hapticTap, IconButton, Portal, Slab, Txt } from '@/ui';

/** Typewriter speed: 2 characters every 40 ms (~50 characters a second). */
const CHARS_PER_TICK = 2;
const TICK_MS = 40;

/** Scene cards longer than this drop one size so they stay a card, not a page. */
const LONG_SCENE = 48;

type StoryDialogueProps = {
  steps: StoryStep[];
  title?: string | null;
  teamName?: string | null;
  /** logic.md 1.9 OB7: {hlv}; missing = the session's coach (`useManagerName`). */
  managerName?: string | null;
  /** Label of the last tap, e.g. "Vào trận". */
  finalLabel?: string;
  /** After the last step, or "Bỏ qua" when onSkip is missing. */
  onDone: () => void;
  /** "Bỏ qua", when skipping should do more than finishing (the opening skips the whole flow). */
  onSkip?: () => void;
  /** Closes without finishing (the close button, the Android back button). Missing: back = skip. */
  onClose?: () => void;
};

/**
 * One stable look per speaker (lib/story.ts speakerTone), made from the kit
 * colours only: the badge reads like a shirt, not like a coloured avatar.
 */
const BADGE_TONES: { fill: string; edge: string; ink: ColorName }[] = [
  { fill: color.blue, edge: color.cyanInk, ink: 'ink' },
  { fill: color.deep, edge: color.line, ink: 'white' },
  { fill: color.blueWash, edge: color.cyanInk, ink: 'ink' },
  { fill: color.fog, edge: color.smoke, ink: 'ink' },
  { fill: color.paper, edge: color.ink, ink: 'ink' },
  { fill: color.line, edge: color.smoke, ink: 'white' },
];

function SpeakerBadge({
  name,
  size,
  lean,
  style,
}: {
  name: string;
  size: number;
  /** The large badge of the dialogue leans like the club mark. */
  lean?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const tone = BADGE_TONES[speakerTone(name) % BADGE_TONES.length];
  const initials = speakerInitials(name);

  if (lean) {
    return (
      <Slab shape="skew" fill={tone.fill} stroke={tone.edge} style={[styles.badge, { width: size, height: size }, style]}>
        <Txt variant="h2" tone={tone.ink}>
          {initials}
        </Txt>
      </Slab>
    );
  }

  return (
    <View
      style={[
        styles.badge,
        styles.badgeFlat,
        { width: size, height: size, backgroundColor: tone.fill, borderColor: tone.edge },
        style,
      ]}
    >
      <Txt variant="micro" tone={tone.ink}>
        {initials}
      </Txt>
    </View>
  );
}

/**
 * logic.md 1.8 S14: the speaker's face in the badge: the portrait (600 × 800,
 * thigh-up, head centre x = 300, eyes at y ≈ 170) zoomed on the head and
 * clipped to the badge.
 */
function FaceBadge({ name, source, size }: { name: string; source: ImageSource; size: number }) {
  const tone = BADGE_TONES[speakerTone(name) % BADGE_TONES.length];
  const width = size * 3.5;
  const height = (width * 4) / 3;
  return (
    <View
      style={[styles.badge, styles.badgeFlat, styles.faceBadge, { width: size, height: size, borderColor: tone.edge }]}
    >
      <Image
        source={source}
        contentFit="contain"
        style={{ position: 'absolute', width, height, left: (size - width) / 2, top: (size - height) * 0.14 }}
      />
    </View>
  );
}

/** null until the system has answered: nothing types before we know. */
function useReducedMotion() {
  const [reduced, setReduced] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (alive) setReduced(Boolean(value));
      })
      .catch(() => {
        if (alive) setReduced(false);
      });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (value) => setReduced(Boolean(value)));
    return () => {
      alive = false;
      subscription.remove();
    };
  }, []);

  return reduced;
}

function useStoryNames(teamName?: string | null, managerName?: string | null) {
  const { data: session } = useSession();
  // logic.md 1.9 OB7: the session's coach (team's coach name, else the account's name), never a name made up here.
  const coach = useManagerName();
  return {
    team: teamName ?? session?.team?.teamName ?? null,
    manager: managerName?.trim() || coach,
  };
}

function DialogueLayer({
  steps,
  title,
  teamName,
  managerName,
  finalLabel,
  onDone,
  onSkip,
  onClose,
}: StoryDialogueProps) {
  const t = useT();
  // Without a label of its own, the last tap reads like every other one.
  const lastLabel = finalLabel ?? t('common.continue');
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const { team, manager } = useStoryNames(teamName, managerName);
  // The guided tour steps aside while a dialogue plays (web: data-tutorial-blocker).
  useTutMark('tutorial-blocker');

  const items = useMemo(
    () => fillStorySteps(steps, team, manager).filter((step) => step.text.trim() || step.kind === 'line'),
    [steps, team, manager],
  );
  const [index, setIndex] = useState(0);
  const [count, setCount] = useState(0);
  const fade = useRef(new Animated.Value(0)).current;

  const step = items[Math.min(index, items.length - 1)] ?? null;
  const chars = useMemo(() => Array.from((step?.text ?? '').normalize('NFC')), [step]);
  const instant = reducedMotion === true || step?.kind === 'scene';
  const shown = instant ? chars.length : Math.min(count, chars.length);
  const complete = shown >= chars.length;
  const isLast = index >= items.length - 1;
  const scene = useMemo(() => {
    for (let at = Math.min(index, items.length - 1); at >= 0; at -= 1) {
      const item = items[at];
      if (item.kind === 'scene') return { text: item.text, background: resolveMedia(item.background) };
    }
    return null;
  }, [index, items]);
  // S14: the scene's background behind everything, the speaker's portrait above the panel.
  const background = scene?.background ?? null;
  const portrait = step?.kind === 'line' ? resolveMedia(step.portrait) : null;

  // S14: load every picture up front, so a tap never waits for one.
  useEffect(() => {
    const urls = new Set<string>();
    for (const item of items) {
      const source = resolveMedia(item.kind === 'line' ? item.portrait : item.kind === 'scene' ? item.background : null);
      if (source && typeof source === 'object') urls.add(source.uri);
    }
    if (urls.size) Image.prefetch([...urls]).catch(() => undefined);
  }, [items]);

  useEffect(() => {
    Animated.timing(fade, {
      toValue: 1,
      duration: 180,
      easing: Easing.out(Easing.quad),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [fade]);

  useEffect(() => {
    if (complete || reducedMotion !== false) return undefined;
    const timer = setTimeout(() => setCount((value) => value + CHARS_PER_TICK), TICK_MS);
    return () => clearTimeout(timer);
  }, [complete, count, reducedMotion]);

  // The Android back button does what Escape does on the web.
  const leave = useRef(onClose ?? onSkip ?? onDone);
  useEffect(() => {
    leave.current = onClose ?? onSkip ?? onDone;
  }, [onClose, onSkip, onDone]);
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      leave.current();
      return true;
    });
    return () => subscription.remove();
  }, []);

  const announce = !step
    ? ''
    : step.kind === 'line'
      ? `${step.speaker}: ${step.text}`
      : step.kind === 'scene'
        ? t('modes.dialogueSceneA11y', { text: step.text })
        : step.text;

  useEffect(() => {
    if (announce) AccessibilityInfo.announceForAccessibility(announce);
  }, [announce]);

  // Nothing to read (every step was empty): carry on instead of leaving a blank layer.
  const finish = useRef(onDone);
  useEffect(() => {
    finish.current = onDone;
  }, [onDone]);
  const empty = items.length === 0;
  const finished = useRef(false);
  useEffect(() => {
    if (!empty || finished.current) return;
    finished.current = true;
    finish.current();
  }, [empty]);

  if (!step) return null;

  // About six lines on a tall phone, five on a short one.
  const speechHeight = Math.round(Math.min(176, Math.max(128, height * 0.24)));

  const advance = () => {
    if (!complete) {
      setCount(chars.length);
      return;
    }
    hapticTap();
    if (!isLast) {
      setIndex((value) => value + 1);
      setCount(0);
      return;
    }
    onDone();
  };

  const nextLabel = !complete ? t('modes.dialogueShowAllA11y') : isLast ? lastLabel : t('common.continue');
  // The row lets touches through to the stage's tap target under it; only the button takes its own.
  const next = (
    <View style={[styles.next, styles.through]}>
      {!complete ? null : isLast ? (
        <Button label={lastLabel} onPress={onDone} style={styles.nextButton} />
      ) : (
        <View aria-hidden style={styles.untouched}>
          {/* Under a scene card the picture is veiled; without a picture the line stands on the white page. */}
          <Txt variant="smallStrong" tone={step.kind === 'scene' && background ? 'white' : 'cyanInk'}>
            {t('common.continue')}
          </Txt>
        </View>
      )}
    </View>
  );

  return (
    <Animated.View accessibilityViewIsModal style={[StyleSheet.absoluteFill, styles.layer, { opacity: fade }]}>
      {background ? (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.art}>
          <Image source={background} contentFit="cover" transition={reducedMotion ? 0 : 400} style={StyleSheet.absoluteFill} />
          {/* The scene card and the line under it stand on a veil. During the lines the picture shows as
              it is: nothing is written on it, the bar, the scene title and the panel are planes of their own. */}
          {step.kind === 'scene' ? <View style={[StyleSheet.absoluteFill, styles.veil]} /> : null}
        </View>
      ) : null}
      <View style={styles.column}>
        {background ? null : (
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.watermark}>
            <Wordmark size={Math.round(Math.min(340, height * 0.42) * 0.6)} letters="mist" four="fog" />
          </View>
        )}

        {/* A white plane up to the top edge: the status bar's dark figures stay readable over any picture. */}
        <View style={[styles.top, { paddingTop: insets.top, minHeight: TOP_BAR + insets.top }]}>
          <View style={styles.topTitle}>
            {title ? (
              <Txt variant="h3" numberOfLines={1} accessibilityRole="header">
                {title}
              </Txt>
            ) : null}
          </View>
          <Txt
            variant="figureSm"
            tone="ash"
            accessibilityLabel={t('modes.dialogueProgressA11y', { index: index + 1, total: items.length })}
          >
            {index + 1}/{items.length}
          </Txt>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('modes.dialogueSkipA11y')}
            hitSlop={6}
            onPress={() => {
              hapticTap();
              (onSkip ?? onDone)();
            }}
            style={({ pressed }) => [styles.skip, pressed ? styles.pressed : null]}
          >
            <Txt variant="smallStrong" tone="ash">
              {t('common.skip')}
            </Txt>
          </Pressable>
          {onClose ? (
            <IconButton icon="close" size={22} tone="ash" label={t('modes.dialogueCloseA11y')} onPress={onClose} />
          ) : null}
        </View>

        {/* Everything under the bar is one target: tap anywhere to go on. The target lies under what
            is drawn on the stage and takes the touches that fall through it, so the last line's
            button is its neighbour and not its child (on the web a button may not hold a button).
            A screen reader reads the target's own label; what is drawn is hidden from it. */}
        <View style={styles.stage}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={announce}
            accessibilityHint={nextLabel}
            onPress={advance}
            style={StyleSheet.absoluteFill}
          />
          {step.kind === 'scene' ? (
            <View style={[styles.sceneStage, styles.through, { paddingBottom: insets.bottom + space.lg }]}>
              <View aria-hidden style={styles.untouched}>
                <Slab shape="drop" drop={SCENE_DROP} fill={color.blue} style={styles.sceneCard}>
                  <Txt variant={chars.length > LONG_SCENE ? 'h2' : 'h1'} tone="ink">
                    {step.text}
                  </Txt>
                </Slab>
              </View>
              <View style={[styles.sceneNext, styles.through]}>{next}</View>
            </View>
          ) : (
            <>
              <View aria-hidden style={[styles.backdrop, styles.untouched]}>
                {portrait ? (
                  <Image
                    key={step.kind === 'line' ? step.speaker : undefined}
                    source={portrait}
                    contentFit="contain"
                    contentPosition="bottom"
                    transition={reducedMotion ? 0 : 160}
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                    style={styles.portraitArt}
                  />
                ) : null}
                {scene ? (
                  <View style={[styles.sceneTitle, background ? styles.sceneTitleOnArt : null]}>
                    <Slab shape="skew" fill={color.cyan} style={styles.marker} />
                    <Txt
                      variant={portrait ? 'smallStrong' : 'h2'}
                      tone={background ? 'frost' : 'ash'}
                      numberOfLines={portrait ? 1 : 4}
                    >
                      {scene.text}
                    </Txt>
                  </View>
                ) : null}
              </View>

              <View
                style={[
                  styles.panel,
                  styles.through,
                  step.kind === 'narration' ? styles.panelNarration : null,
                  { paddingBottom: insets.bottom + space.sm },
                ]}
              >
                {step.kind === 'line' ? (
                  <>
                    <View aria-hidden style={[styles.portrait, styles.untouched]}>
                      {portrait ? (
                        <FaceBadge name={step.speaker} source={portrait} size={PORTRAIT} />
                      ) : (
                        <SpeakerBadge name={step.speaker} size={PORTRAIT} lean />
                      )}
                    </View>
                    <View aria-hidden style={[styles.speaker, styles.untouched]}>
                      <Txt variant="h2" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
                        {step.speaker}
                      </Txt>
                    </View>
                  </>
                ) : null}
                {/* The box keeps one height for every step, so nothing jumps between taps;
                    narration takes the room of the speaker's name. A longer text scrolls. */}
                <ScrollView
                  key={index}
                  style={{ height: step.kind === 'line' ? speechHeight : speechHeight + SPEAKER_ROW }}
                  contentContainerStyle={styles.speechBox}
                >
                  {/* The scrolling box keeps its own touches (a long text is dragged), so a tap on it
                      goes on from here. It fills the box and is no second button for a screen reader. */}
                  <Pressable aria-hidden accessible={false} tabIndex={-1} onPress={advance} style={styles.speechTap}>
                    <Txt tone={step.kind === 'narration' ? 'ash' : 'ink'} style={styles.speech}>
                      {chars.slice(0, shown).join('')}
                      {/* Not typed yet: holds the lines so words do not reflow while typing. */}
                      <Txt style={[styles.speech, styles.ghost]}>{chars.slice(shown).join('')}</Txt>
                    </Txt>
                  </Pressable>
                </ScrollView>
                {next}
              </View>
            </>
          )}
        </View>
      </View>
    </Animated.View>
  );
}

/**
 * logic.md 1.8 S11: the visual-novel layer. One step per tap: the first tap
 * finishes the typewriter, the next one moves on. It covers the whole screen
 * through the portal, so it also works over a sheet or the live match.
 */
export function StoryDialogue(props: StoryDialogueProps) {
  return (
    <Portal>
      <DialogueLayer {...props} />
    </Portal>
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
  const { team, manager } = useStoryNames(teamName, managerName);
  const items = useMemo(() => fillStorySteps(steps, team, manager), [steps, team, manager]);
  if (!items.length) return null;

  return (
    <View accessibilityLabel={label} style={styles.transcript}>
      {items.map((step, index) =>
        step.kind === 'scene' ? (
          <View key={index} style={styles.transcriptScene}>
            <Txt variant="smallStrong">{step.text}</Txt>
          </View>
        ) : step.kind === 'line' ? (
          <View key={index} style={styles.transcriptLine}>
            {step.portrait && resolveMedia(step.portrait) ? (
              <FaceBadge name={step.speaker} source={resolveMedia(step.portrait)!} size={26} />
            ) : (
              <SpeakerBadge name={step.speaker} size={26} />
            )}
            <Txt variant="small" style={styles.transcriptText}>
              <Txt variant="smallStrong">{step.speaker}</Txt> {step.text}
            </Txt>
          </View>
        ) : (
          <Txt key={index} variant="small" tone="ash">
            {step.text}
          </Txt>
        ),
      )}
    </View>
  );
}

const PORTRAIT = 64;
const SPEAKER_ROW = 40;
const SCENE_DROP = 26;
const TOP_BAR = 52;

const styles = StyleSheet.create({
  layer: { backgroundColor: color.paper, alignItems: 'center' },
  art: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, pointerEvents: 'none' },
  veil: { backgroundColor: color.scrim },
  column: { flex: 1, width: '100%', maxWidth: MAX_WIDTH },
  watermark: { position: 'absolute', right: space.xl, top: '16%', pointerEvents: 'none' },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingLeft: space.xl,
    paddingRight: space.sm,
    borderBottomWidth: 1,
    borderBottomColor: color.line,
    backgroundColor: color.paper,
  },
  topTitle: { flex: 1 },
  skip: { minHeight: 44, minWidth: 44, paddingHorizontal: space.sm, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.55 },
  stage: { flex: 1 },
  // What is drawn on the stage lies over its tap target. `untouched`: touches fall through it to
  // the target. `through`: the same for the box itself, while a child (the button, the text
  // that scrolls) still takes its own.
  untouched: { pointerEvents: 'none' },
  through: { pointerEvents: 'box-none' },
  // A scene is the cyan card: where and when the next lines happen.
  sceneStage: { flex: 1, justifyContent: 'center', gap: space.sm },
  sceneCard: {
    paddingHorizontal: space.xl,
    paddingTop: space.xxl,
    paddingBottom: space.xxl + SCENE_DROP,
  },
  sceneNext: { paddingHorizontal: space.xl },
  // After its card, the scene stays as a quiet title above the lines.
  backdrop: { flex: 1, paddingHorizontal: space.xl, paddingTop: space.xl },
  sceneTitle: { alignSelf: 'flex-start', gap: space.sm },
  // Over a picture (of any brightness) the title stands on an ink band under the bar, above the speaker's head.
  sceneTitleOnArt: {
    alignSelf: 'stretch',
    marginHorizontal: -space.xl,
    marginTop: -space.xl,
    paddingHorizontal: space.xl,
    paddingVertical: space.sm,
    backgroundColor: color.deep,
  },
  marker: { width: 34, height: 5 },
  // S14: the portraits are thigh-up; the panel covers them from about the hips down, so hands at the waist still show.
  portraitArt: { position: 'absolute', left: 0, right: 0, bottom: '-18%', height: '118%' },
  panel: {
    backgroundColor: color.paper,
    borderTopWidth: 3,
    borderTopColor: color.cyan,
    paddingHorizontal: space.xl,
    paddingTop: space.md,
  },
  panelNarration: { borderTopColor: color.line },
  portrait: { position: 'absolute', left: space.xl, top: -PORTRAIT / 2 },
  speaker: { height: SPEAKER_ROW, paddingLeft: PORTRAIT + space.md, justifyContent: 'center' },
  speechBox: { flexGrow: 1 },
  speechTap: { flexGrow: 1, paddingTop: space.sm },
  // The one reading size of the app: larger than body so a line reads at arm's length.
  speech: { fontSize: 18, lineHeight: 28 },
  ghost: { color: 'transparent' },
  next: { height: 44, alignItems: 'flex-end', justifyContent: 'center' },
  nextButton: { alignSelf: 'flex-end' },
  badge: { alignItems: 'center', justifyContent: 'center' },
  badgeFlat: { borderWidth: 1, borderRadius: radius.sm },
  faceBadge: { overflow: 'hidden', backgroundColor: color.mist },
  transcript: { gap: space.sm },
  transcriptScene: { borderLeftWidth: 3, borderLeftColor: color.cyan, paddingLeft: space.sm },
  transcriptLine: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  transcriptText: { flex: 1, paddingTop: 3 },
});
