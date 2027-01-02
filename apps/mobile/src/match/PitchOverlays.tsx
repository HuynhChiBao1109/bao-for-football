import { memo, useEffect, useRef, useState, type ComponentProps } from 'react';
import { Animated, Easing, StyleSheet, View, type ViewStyle } from 'react-native';
import { EPlayerSkill, skillName } from '@/enums/skill';
import { useT } from '@/i18n';
import { BRAND_MARK_SOURCE } from '@/lib/referenceImage';
import { color, radius, space, type ColorName } from '@/theme';
import type { MatchGoalReason } from '@/types';
import { Burst, GameImage, hapticImpact, Icon, Slab, Txt } from '@/ui';
import { EASE_IN_OUT, EASE_OUT, NATIVE, turn, useLoop, useOnce, usePresence } from './motion';
import type { NoticePlace } from './noticePlace';
import { skillAnnounceTone, skillIcon } from './skills';

/*
 * What is announced over the pitch: a skill, a goal, the kickoff whistle and
 * what the referee has given. All of them sit above the players and never take
 * touches. Sizes are in points of the pitch box they are drawn in.
 */

type Box = { width: number; height: number };

// ---------------------------------------------------------------- skill

function PulseRing({ width, height, tint, double }: Box & { tint: string; double?: boolean }) {
  const beat = useLoop(true, 1100, { easing: EASE_OUT });
  const box = Math.min(width, height) * 0.86;

  return (
    <Animated.View
      style={[
        styles.part,
        {
          left: (width - box) / 2,
          top: (height - box) / 2,
          width: box,
          height: box,
          borderRadius: box / 2,
          borderWidth: double ? 1 : 2,
          borderColor: tint,
          padding: 2,
          opacity: beat.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }),
          transform: [{ scale: beat.interpolate({ inputRange: [0, 1], outputRange: [0.68, 1.18] }) }],
        },
      ]}
    >
      {double ? <View style={[styles.innerRing, { borderRadius: box / 2, borderColor: tint }]} /> : null}
    </Animated.View>
  );
}

/** Magic Dribble: a dashed ring that keeps turning. */
function SpinRing({ width, height, tint }: Box & { tint: string }) {
  const spin = useLoop(true, 2400);
  const box = Math.min(width, height) * 0.86;

  return (
    <Animated.View
      style={[
        styles.part,
        styles.dashed,
        {
          left: (width - box) / 2,
          top: (height - box) / 2,
          width: box,
          height: box,
          borderRadius: box / 2,
          borderColor: tint,
          transform: [{ rotate: turn(spin) }],
        },
      ]}
    />
  );
}

const IMPACT = Easing.bezier(0.16, 0.78, 0.2, 1);

/** Tank Tackle: the whole pitch takes the hit. */
function ImpactFrame({ width, height, tint }: Box & { tint: string }) {
  const hit = useLoop(true, 500, { easing: IMPACT });

  return (
    <Animated.View
      style={[
        styles.part,
        {
          left: width * 0.07,
          top: height * 0.07,
          width: width * 0.86,
          height: height * 0.86,
          borderRadius: width * 0.86 * 0.18,
          borderWidth: 2,
          borderColor: tint,
          opacity: hit.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.5, 0, 0] }),
          transform: [{ scale: hit.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.5, 1.12, 1.12] }) }],
        },
      ]}
    />
  );
}

/** Kaiser Shot: two lines of sight cross on the pitch and tighten. */
function FocusStreaks({ width, height }: Box) {
  const focus = useLoop(true, 580, { yoyo: true, easing: EASE_IN_OUT });
  const length = Math.hypot(width, height);
  const streak = { left: width / 2 - 2, top: height / 2 - length / 2, height: length };

  return (
    <Animated.View
      style={[
        styles.cover,
        {
          opacity: focus.interpolate({ inputRange: [0, 1], outputRange: [0.48, 1] }),
          transform: [{ scaleX: focus.interpolate({ inputRange: [0, 1], outputRange: [0.72, 1.08] }) }],
        },
      ]}
    >
      <View style={[styles.streak, streak, styles.streakCyan]} />
      <View style={[styles.streak, streak, styles.streakWhite]} />
    </Animated.View>
  );
}

/**
 * The pitch takes the colour of the skill and its name is announced. The name
 * steps aside once the skill plays out, so the ball's path stays in view.
 */
export const SkillOverlay = memo(function SkillOverlay({
  skill,
  released,
  panelTop,
  width,
  height,
}: Box & {
  skill: number;
  /** logic.md 21.4 TD18: the top edge of the panel with its name, clear of both penalty areas. */
  panelTop: number;
  /** The charge is over and the skill is playing out. */
  released: boolean;
}) {
  const t = useT();
  const power = skillAnnounceTone(skill) === 'cyan';
  const tint = power ? color.cyan : color.white;
  const arrive = useOnce(900, { easing: Easing.linear });
  const label = useRef(new Animated.Value(released ? 0 : 1)).current;

  useEffect(() => {
    const run = Animated.timing(label, {
      toValue: released ? 0 : 1,
      duration: 220,
      easing: EASE_OUT,
      useNativeDriver: NATIVE,
    });
    run.start();
    return () => run.stop();
  }, [label, released]);

  return (
    <Animated.View
      style={[
        styles.cover,
        styles.skill,
        { opacity: arrive.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, 1, 0.92] }) },
      ]}
    >
      <View style={[styles.cover, styles.frame, { borderColor: tint }]} />
      {skill === EPlayerSkill.KAISER_SHOT ? <FocusStreaks width={width} height={height} /> : null}
      {skill === EPlayerSkill.DRIBBLE_MAGIC ? (
        <SpinRing width={width} height={height} tint={tint} />
      ) : skill === EPlayerSkill.TANK_TACKLE ? (
        <ImpactFrame width={width} height={height} tint={tint} />
      ) : (
        <PulseRing width={width} height={height} tint={tint} double={skill === EPlayerSkill.EAGLE_EYE} />
      )}
      <Animated.View style={[styles.banner, { top: panelTop, opacity: label }]}>
        <View style={styles.skillPanel}>
          {/* The panel is light, so its accent takes the readable form of the skill's colour. */}
          <View style={[styles.skillAccent, { backgroundColor: power ? color.cyanInk : color.ink }]} />
          <View style={styles.skillRow}>
            <GameImage source={skillIcon(skill)} fallback={BRAND_MARK_SOURCE} size={40} style={styles.skillIcon} />
            <View style={styles.bannerText}>
              <Txt variant="h3" numberOfLines={1}>
                {skillName(skill) ?? t('match.skill')}
              </Txt>
              <Txt variant="micro" tone="ash" numberOfLines={1}>
                {t('match.skillActivated')}
              </Txt>
            </View>
          </View>
        </View>
      </Animated.View>
    </Animated.View>
  );
});

// ----------------------------------------------------------------- goal

const FALL_MS = 2400;

/** One piece of paper: where it falls, how far into its fall it starts, its colour. */
const CONFETTI: { left: number; start: number; tone: ColorName }[] = [
  { left: 8, start: 0, tone: 'cyan' },
  { left: 16, start: 1100, tone: 'white' },
  { left: 24, start: 450, tone: 'gold' },
  { left: 32, start: 1700, tone: 'white' },
  { left: 40, start: 800, tone: 'cyan' },
  { left: 48, start: 2000, tone: 'frost' },
  { left: 56, start: 250, tone: 'white' },
  { left: 64, start: 1400, tone: 'gold' },
  { left: 72, start: 650, tone: 'white' },
  { left: 80, start: 1850, tone: 'cyan' },
  { left: 88, start: 950, tone: 'frost' },
  { left: 94, start: 1250, tone: 'white' },
];

const FADE_IN = 0.12;
const WRAP = 0.0001;

/**
 * One clock drives every piece. A piece that starts `offset` of the way down
 * reads the clock shifted: this gives the clock times and the matching points
 * of its own fall (0 = above the pitch, 1 = below it).
 */
function fallTrack(offset: number) {
  if (offset <= 0) return { times: [0, FADE_IN, 1], falls: [0, FADE_IN, 1] };
  const wrap = 1 - offset;
  if (offset < FADE_IN) {
    return { times: [0, FADE_IN - offset, wrap, wrap + WRAP, 1], falls: [offset, FADE_IN, 1, 0, offset] };
  }
  return { times: [0, wrap, wrap + WRAP, wrap + FADE_IN, 1], falls: [offset, 1, 0, FADE_IN, offset] };
}

const CONFETTI_TRACKS = CONFETTI.map((piece) => fallTrack(piece.start / FALL_MS));

function paperOpacity(fall: number) {
  return fall <= FADE_IN ? fall / FADE_IN : 1 - ((fall - FADE_IN) / (1 - FADE_IN)) * 0.8;
}

const Confetti = memo(function Confetti({ width, height }: Box) {
  const clock = useLoop(true, FALL_MS);
  const from = -height * 0.12 - 16;
  const distance = height * 1.37 + 16;

  return (
    <View style={styles.cover}>
      {CONFETTI.map((piece, index) => {
        const { times, falls } = CONFETTI_TRACKS[index];
        return (
          <Animated.View
            key={piece.left}
            style={[
              styles.paper,
              {
                left: (piece.left / 100) * width,
                backgroundColor: color[piece.tone],
                opacity: clock.interpolate({ inputRange: times, outputRange: falls.map(paperOpacity) }),
                transform: [
                  {
                    translateY: clock.interpolate({
                      inputRange: times,
                      outputRange: falls.map((fall) => from + fall * distance),
                    }),
                  },
                  {
                    rotate: clock.interpolate({
                      inputRange: times,
                      outputRange: falls.map((fall) => `${Math.round(fall * 520)}deg`),
                    }),
                  },
                ],
              },
            ]}
          />
        );
      })}
    </View>
  );
});

const SLAM = Easing.out(Easing.back(1.8));

/** What the goal card says under its slab. */
type GoalWords = {
  /** The scorer's name, when the engine gave no reason; '' for no line. */
  label: string;
  /** logic.md 25.40: how the goal beat the keeper, or null when the engine did not say. */
  reason: MatchGoalReason | null;
  /** The scorer's name, shown with the reason. */
  scorer: string;
};

/**
 * The goal card slams down: the one big cyan moment of the match.
 * A goal with a reason says who scored and how it beat the keeper, in the
 * app's own words; any other goal names the scorer. The words stand on an ink
 * panel, so the players under the card do not show through them.
 */
function GoalCard({ label, reason, scorer, width }: GoalWords & { width: number }) {
  const t = useT();
  const slam = useOnce(460, { easing: SLAM });
  const note = useOnce(260, { delay: 240 });
  const variant = width >= 300 ? 'hero' : width >= 210 ? 'h1' : 'h2';

  return (
    <View style={styles.goalStack}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { opacity: note, transform: [{ scale: slam.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] },
        ]}
      >
        <Burst size={width * 1.5} tone="gold" />
      </Animated.View>
      <Animated.View
        style={{
          opacity: slam.interpolate({ inputRange: [0, 0.3], outputRange: [0, 1], extrapolate: 'clamp' }),
          transform: [
            { scale: slam.interpolate({ inputRange: [0, 1], outputRange: [1.9, 1] }) },
            { rotate: slam.interpolate({ inputRange: [0, 1], outputRange: ['-11deg', '-4deg'] }) },
          ],
        }}
      >
        <Slab shape="skew" fill={color.blue} style={styles.goalSlab}>
          <Txt variant={variant} tone="ink">
            {t('match.goalBanner')}
          </Txt>
        </Slab>
      </Animated.View>
      {reason || label ? (
        <Animated.View
          style={[
            styles.goalNote,
            { opacity: note, transform: [{ translateY: note.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] },
          ]}
        >
          {reason ? (
            <>
              {scorer ? (
                <Txt variant="bodyStrong" tone="white" center numberOfLines={1}>
                  {scorer}
                </Txt>
              ) : null}
              <Txt variant="body" tone="white" center numberOfLines={2}>
                {t(`match.goalReason.${reason}`)}
              </Txt>
            </>
          ) : (
            <Txt variant="bodyStrong" tone="white" center numberOfLines={2}>
              {label}
            </Txt>
          )}
        </Animated.View>
      ) : null}
    </View>
  );
}

/** The banner leaves by itself when a frame outstays it. */
const GOAL_HOLD_MS = 1800;
const CELEBRATION_HOLD_MS = 5000;

export const GoalOverlay = memo(function GoalOverlay({
  show,
  celebrating,
  cut = false,
  label,
  reason = null,
  scorer = '',
  frameKey,
  goalKey,
  width,
  height,
}: Box & {
  /** The ball is in the net. */
  show: boolean;
  celebrating: boolean;
  /** Another announcement takes the pitch (the kick-off stamp): the card goes at once instead of fading under it. */
  cut?: boolean;
  /** The line under the slab when the engine gave no reason: the scorer's name, or '' for none. */
  label: string;
  /** logic.md 25.40: how this frame's goal beat the keeper; only the goal's own frame says. */
  reason?: MatchGoalReason | null;
  /** The scorer's name, on the same frame. */
  scorer?: string;
  /** Changes with every engine frame. */
  frameKey: string | number;
  /** Changes with every goal (the score), so the phone knocks once a goal. */
  goalKey: string;
}) {
  const [expiredFor, setExpiredFor] = useState<string | number | null>(null);

  useEffect(() => {
    if (!show) return undefined;
    const timer = setTimeout(() => setExpiredFor(frameKey), celebrating ? CELEBRATION_HOLD_MS : GOAL_HOLD_MS);
    return () => clearTimeout(timer);
  }, [celebrating, frameKey, show]);

  const visible = show && expiredFor !== frameKey;
  const { mounted, value } = usePresence(visible, 160, 360);

  // The reason is said on the goal's frame and kept through that goal's
  // celebration, whose own frame carries none; any other frame forgets it.
  const call = useRef<{ goalKey: string; reason: MatchGoalReason; scorer: string } | null>(null);
  if (reason) call.current = { goalKey, reason, scorer };
  else if (!celebrating || call.current?.goalKey !== goalKey) call.current = null;

  // What it said last, so the words do not change while it leaves.
  const shown = useRef<GoalWords & { celebrating: boolean }>({ label, celebrating, reason: null, scorer: '' });
  if (visible) {
    shown.current = {
      label,
      celebrating,
      reason: call.current?.reason ?? null,
      scorer: call.current?.scorer ?? '',
    };
  }

  const knockedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!visible || knockedFor.current === goalKey) return;
    knockedFor.current = goalKey;
    hapticImpact();
  }, [goalKey, visible]);

  if (!mounted || (cut && !visible)) return null;

  return (
    <Animated.View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.cover, styles.goal, { opacity: value }]}
    >
      <View style={[styles.cover, styles.goalShade]} />
      {shown.current.celebrating ? <Confetti width={width} height={height} /> : null}
      <GoalCard
        label={shown.current.label}
        reason={shown.current.reason}
        scorer={shown.current.scorer}
        width={width}
      />
    </Animated.View>
  );
});

// -------------------------------------------------------------- whistle

const RING = 86;

function WhistleRing({ width, height, lift, delay }: Box & { lift: number; delay: number }) {
  const ring = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const run = Animated.sequence([
      Animated.delay(delay),
      Animated.loop(Animated.timing(ring, { toValue: 1, duration: 1000, easing: EASE_OUT, useNativeDriver: NATIVE })),
    ]);
    run.start();
    return () => run.stop();
  }, [delay, ring]);

  return (
    <Animated.View
      style={[
        styles.part,
        styles.whistleRing,
        {
          left: (width - RING) / 2,
          top: (height - RING) / 2 - lift,
          opacity: ring.interpolate({ inputRange: [0, 1], outputRange: [0.82, 0] }),
          transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [0.42, 2.3] }) }],
        },
      ]}
    />
  );
}

/** The stamp's column: the whistle (40), the title (38) and the line under it (18), 4 points apart. */
const KICKOFF_STACK = 40 + 4 + 38 + 4 + 18;

function KickoffStamp({ width, height, tokenSize }: Box & { tokenSize: number }) {
  const t = useT();
  const run = useOnce(2000, { easing: Easing.linear });
  const disc = Math.min(width * 0.7, 240);
  // The kicker and the partner he passes to stand within 4% of the pitch's length of the centre
  // spot, each with his name under his shirt. The stamp is printed above them, clear of their
  // shirts and the bars over them, so it never covers a name.
  const lift = KICKOFF_STACK / 2 + height * 0.04 + tokenSize * 1.6 + 2;

  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      style={[
        styles.cover,
        styles.kickoff,
        {
          // Centres the column `lift` above the centre spot; the disc and the rings follow it.
          paddingBottom: lift * 2,
          opacity: run.interpolate({ inputRange: [0, 0.12, 0.76, 1], outputRange: [0, 1, 1, 0] }),
          transform: [{ scale: run.interpolate({ inputRange: [0, 0.12, 0.76, 1], outputRange: [0.88, 1, 1, 1.04] }) }],
        },
      ]}
    >
      <View
        style={[
          styles.part,
          styles.kickoffDisc,
          {
            left: (width - disc) / 2,
            top: (height - disc) / 2 - lift,
            width: disc,
            height: disc,
            borderRadius: disc / 2,
          },
        ]}
      />
      <WhistleRing width={width} height={height} lift={lift} delay={0} />
      <WhistleRing width={width} height={height} lift={lift} delay={420} />
      <Icon name="whistle" size={40} tone="white" />
      <Txt variant="h2" tone="white" center>
        {t('match.kickoff')}
      </Txt>
      <Txt variant="small" tone="white" center>
        {t('match.kickoffWhistle')}
      </Txt>
    </Animated.View>
  );
}

/** The referee blows for the kickoff: shown for two seconds, then gone. */
export const KickoffWhistleOverlay = memo(function KickoffWhistleOverlay({
  show,
  width,
  height,
  tokenSize,
}: Box & { show: boolean; /** Diameter of a shirt on this pitch. */ tokenSize: number }) {
  if (!show) return null;
  return <KickoffStamp width={width} height={height} tokenSize={tokenSize} />;
});

/** The height of the panel with a skill's name: its icon, the padding round it and the accent over it. */
export const SKILL_PANEL_HEIGHT = 40 + space.sm * 2 + 2;

/**
 * logic.md 25.9 T9: what the referee has given (foul, offside, corner...).
 * Give it a key that changes with the engine frame, so it slides in once a frame.
 */
export const StoppageOverlay = memo(function StoppageOverlay({
  title,
  detail,
  place,
  icon = 'whistle',
}: {
  title: string;
  detail: string;
  /** logic.md 21.4 TD18: never over a penalty area (noticePlace.ts). */
  place: NoticePlace;
  icon?: ComponentProps<typeof Icon>['name'];
}) {
  const enter = useOnce(250);

  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      style={[
        styles.banner,
        styles.stoppage,
        noticeEdge(place),
        {
          opacity: enter,
          transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) }],
        },
      ]}
    >
      <View style={styles.stoppagePanel}>
        <Icon name={icon} size={22} />
        <View style={styles.bannerText}>
          <Txt variant="h3" numberOfLines={1}>
            {title}
          </Txt>
          {detail && (place.at === 'above' || place.detail) ? (
            <Txt variant="small" tone="ash" numberOfLines={2}>
              {detail}
            </Txt>
          ) : null}
        </View>
      </View>
    </Animated.View>
  );
});

/** The style that puts a notice in its place: a top edge on the pitch, or a bottom edge in the band over it. */
export function noticeEdge(place: NoticePlace): ViewStyle {
  return place.at === 'above' ? { bottom: '100%', paddingBottom: place.lift } : { top: place.top };
}

const styles = StyleSheet.create({
  cover: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, pointerEvents: 'none' },
  part: { position: 'absolute', pointerEvents: 'none' },
  banner: { position: 'absolute', left: 0, right: 0, alignItems: 'center', pointerEvents: 'none' },
  bannerText: { flexShrink: 1 },

  skill: { zIndex: 10, overflow: 'hidden' },
  frame: { borderWidth: 3, opacity: 0.45 },
  innerRing: { flex: 1, borderWidth: 1 },
  dashed: { borderWidth: 2, borderStyle: 'dashed', opacity: 0.55 },
  streak: { position: 'absolute', width: 4 },
  streakCyan: { backgroundColor: color.cyan, opacity: 0.3, transform: [{ rotate: '12deg' }] },
  streakWhite: { backgroundColor: color.white, opacity: 0.22, transform: [{ rotate: '-12deg' }] },
  skillPanel: {
    maxWidth: '86%',
    overflow: 'hidden',
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.line,
    backgroundColor: color.mist,
  },
  skillAccent: { height: 2 },
  skillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.sm,
    paddingLeft: space.sm,
    paddingRight: space.md,
  },
  skillIcon: { borderRadius: radius.sm },

  goal: { zIndex: 10, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  goalShade: { backgroundColor: color.deep, opacity: 0.5 },
  goalStack: { alignItems: 'center', gap: space.md, maxWidth: '92%' },
  goalSlab: { paddingLeft: space.xl, paddingRight: space.xl + 4, paddingTop: 6, paddingBottom: 2 },
  goalNote: {
    maxWidth: '86%',
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.sm,
    backgroundColor: color.deep,
  },
  paper: { position: 'absolute', top: 0, width: 7, height: 16, borderRadius: 1 },

  kickoff: { zIndex: 12, alignItems: 'center', justifyContent: 'center', gap: 4 },
  kickoffDisc: { backgroundColor: color.deep, opacity: 0.55 },
  whistleRing: { width: RING, height: RING, borderRadius: RING / 2, borderWidth: 1, borderColor: color.white },

  stoppage: { zIndex: 12 },
  stoppagePanel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    maxWidth: '86%',
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.line,
    backgroundColor: color.paper,
  },
});
