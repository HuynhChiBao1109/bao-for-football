import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { EPlayerSkill, skillName } from '@/enums/skill';
import { getDiveDirection, type FoulContact } from '@/hooks/useMatchMotion';
import { useT } from '@/i18n';
import { displayPosition } from '@/lib/formations';
import { pickNumberColour } from '@/lib/kit';
import { color } from '@/theme';
import type { KitDesign, KitPattern, MatchPitchPlayer, MatchSideKit } from '@/types';
import { Txt } from '@/ui';
import { clampPercent, getPlayerDisplayName, getPlayerInitials } from './matchEvents';
import { NATIVE, turn, useLoop, useOnce } from './motion';
import { PlayCueMark } from './PlayCueMark';
import { NAME_TAG_GAP, NAME_TAG_MAX_WIDTH, nameTagLift, nameTagPlace, tokenGauge, tokenPoint } from './pitchLayout';
import { skillCode, type SkillTone } from './skills';

/*
 * One player on the pitch. Two parts, so that a frame costs almost nothing:
 * the slot (a bare view that only moves) is drawn on every animation frame,
 * the body inside it (shirt, bars, name, rings) only when the player's state
 * changes: he gets the ball, tires, charges a skill, is booked.
 */

type KeeperAction = 'dive' | 'catch' | 'hold';
type DiveDirection = 'left' | 'right' | 'center';
type Pose = 'none' | 'celebrate' | 'slide' | 'dive-left' | 'dive-right' | 'dive-center';

/** Skills whose user wears a ring while it lasts: white for finesse, cyan for power. */
const RING_TONE: Partial<Record<number, SkillTone>> = {
  [EPlayerSkill.DRIBBLE_MAGIC]: 'white',
  [EPlayerSkill.LIGHTNING_DRIBBLE]: 'white',
  [EPlayerSkill.EAGLE_EYE]: 'white',
  [EPlayerSkill.TANK_TACKLE]: 'cyan',
  [EPlayerSkill.KAISER_SHOT]: 'cyan',
};

/** A full rage bar wraps the player in the skill's colour: white for finesse, cyan for the rest. */
const READY_WHITE: ReadonlySet<number> = new Set([
  EPlayerSkill.DRIBBLE_MAGIC,
  EPlayerSkill.LIGHTNING_DRIBBLE,
  EPlayerSkill.EAGLE_EYE,
]);

/** logic.md 25.57: at the top of his jump he is this far up (share of the shirt) and this much larger. */
const JUMP_RISE = 0.42;
const JUMP_GROWTH = 0.16;
/** logic.md 21.4 TD13: how much smaller he is at the deepest of the bend before it, seen from above. */
const CROUCH_SHRINK = 0.14;

const DIVE_EASE = Easing.bezier(0.18, 0.78, 0.2, 1);
const SLIDE_EASE = Easing.bezier(0.2, 0.72, 0.24, 1);
const CELEBRATE_EASE = Easing.inOut(Easing.quad);

/** The turning ring round a player whose skill is ready. */
const ReadyAura = memo(function ReadyAura({ size, tone }: { size: number; tone: SkillTone }) {
  const spin = useLoop(true, 1400);
  const box = size * 1.68;
  const radius = box / 2 - 2;
  const around = 2 * Math.PI * radius;
  const tint = color[tone];

  return (
    <View style={[styles.centered, { width: box, height: box, left: (size - box) / 2, top: (size - box) / 2 }]}>
      <View style={[styles.auraGlow, { borderRadius: box / 2, backgroundColor: tint }]} />
      <Animated.View style={{ transform: [{ rotate: turn(spin) }] }}>
        <Svg width={box} height={box}>
          <Circle
            cx={box / 2}
            cy={box / 2}
            r={radius}
            fill="none"
            stroke={tint}
            strokeWidth={2}
            strokeLinecap="round"
            strokeDasharray={[around * 0.28, around * 0.22]}
          />
        </Svg>
      </Animated.View>
    </View>
  );
});

/** Grass thrown up by a slide tackle: a skid under the player and a ring round him, once. */
const SlideDust = memo(function SlideDust({ size, delay = 0 }: { size: number; delay?: number }) {
  const run = useOnce(500, { delay });
  const skidWidth = size * 1.9;
  const skidHeight = size * 0.34;

  return (
    <>
      <Animated.View
        style={[
          styles.dust,
          {
            width: skidWidth,
            height: skidHeight,
            left: (size - skidWidth) / 2,
            top: size * 0.66 - skidHeight / 2,
            borderRadius: skidHeight / 2,
            opacity: run.interpolate({ inputRange: [0, 0.45, 1], outputRange: [0, 0.5, 0] }),
            transform: [{ scaleX: run.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1.15] }) }],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.ring,
          {
            left: -5,
            top: -5,
            width: size + 10,
            height: size + 10,
            borderRadius: size / 2 + 5,
            borderWidth: 1,
            borderColor: color.white,
            opacity: run.interpolate({ inputRange: [0, 0.42, 1], outputRange: [0, 0.9, 0] }),
            transform: [{ scale: run.interpolate({ inputRange: [0, 1], outputRange: [0.78, 1.45] }) }],
          },
        ]}
      />
    </>
  );
});

/** The keeper has it: one ring closes round him. */
const CatchPulse = memo(function CatchPulse({ size }: { size: number }) {
  const run = useOnce(1050);

  return (
    <Animated.View
      style={[
        styles.ring,
        {
          left: -6,
          top: -6,
          width: size + 12,
          height: size + 12,
          borderRadius: size / 2 + 6,
          borderWidth: 2,
          borderColor: color.white,
          opacity: run.interpolate({ inputRange: [0, 0.32, 1], outputRange: [0, 1, 0.28] }),
          transform: [{ scale: run.interpolate({ inputRange: [0, 0.32, 1], outputRange: [0.75, 1.08, 1.18] }) }],
        },
      ]}
    />
  );
});

/** What a shirt on the pitch is drawn with: plain values, so the body is only drawn again when one changes. */
export type TokenShirt = {
  pattern: KitPattern;
  /** The shirt's colour. */
  fill: string;
  /** The colour of the pattern. */
  trim: string;
  /** The colour of the number. */
  figure: string;
  /** The line round the shirt. */
  outline: string;
};

/**
 * Without kits (the scripted opening, or a match whose kits have not arrived):
 * the home side is cyan with ink figures, the away side ink with white figures,
 * and a keeper wears white ringed in his team's colour.
 */
export function plainShirt(away: boolean, keeper: boolean): TokenShirt {
  const team = away ? color.deep : color.cyan;
  if (keeper) {
    return { pattern: 'solid', fill: color.white, trim: team, figure: away ? color.deep : color.cyanInk, outline: team };
  }
  // Cyan sits close to the grass and ink sinks into it: each shirt is outlined in the colour of its figures.
  const figure = away ? color.white : color.deep;
  return { pattern: 'solid', fill: team, trim: figure, figure, outline: figure };
}

/**
 * logic.md 6.6 KT8: the shirt of a kit. The outline is white or ink, whichever
 * stands out from the shirt, so a green shirt does not sink into the grass. A
 * keeper wears his own shirt, ringed in the colour of his team's shirt.
 */
export function kitShirt(kit: MatchSideKit, keeper: boolean): TokenShirt {
  const worn: KitDesign = keeper ? kit.goalkeeper : kit.shirt;
  return {
    pattern: worn.pattern,
    fill: worn.primary,
    trim: worn.secondary,
    figure: worn.number,
    outline: keeper ? kit.shirt.primary : pickNumberColour(worn.primary),
  };
}

/**
 * The pattern of a shirt inside its disc: two bars, a half or a sash in the
 * pattern colour, then a plain patch in the middle so the number is read
 * against the shirt's own colour.
 */
export const ShirtPattern = memo(function ShirtPattern({
  pattern,
  fill,
  trim,
  box,
}: {
  pattern: KitPattern;
  fill: string;
  trim: string;
  /** Inner width of the disc. */
  box: number;
}) {
  if (pattern === 'solid') return null;
  const bar = box * 0.2;
  const patch = box * 0.7;

  return (
    <>
      {pattern === 'stripes' ? (
        <>
          <View style={[styles.patternPart, { left: bar, top: 0, width: bar, height: box, backgroundColor: trim }]} />
          <View style={[styles.patternPart, { left: bar * 3, top: 0, width: bar, height: box, backgroundColor: trim }]} />
        </>
      ) : pattern === 'hoops' ? (
        <>
          <View style={[styles.patternPart, { left: 0, top: bar, width: box, height: bar, backgroundColor: trim }]} />
          <View style={[styles.patternPart, { left: 0, top: bar * 3, width: box, height: bar, backgroundColor: trim }]} />
        </>
      ) : pattern === 'halves' ? (
        <View style={[styles.patternPart, { left: box / 2, top: 0, width: box / 2, height: box, backgroundColor: trim }]} />
      ) : (
        <View
          style={[
            styles.patternPart,
            {
              left: -box * 0.25,
              top: box * 0.35,
              width: box * 1.5,
              height: box * 0.3,
              backgroundColor: trim,
              transform: [{ rotate: '45deg' }],
            },
          ]}
        />
      )}
      <View
        style={[
          styles.patternPart,
          {
            left: (box - patch) / 2,
            top: (box - patch) / 2,
            width: patch,
            height: patch,
            borderRadius: patch / 2,
            backgroundColor: fill,
          },
        ]}
      />
    </>
  );
});

/** logic.md 25.55: he goes in standing, slides in, or is the man who is knocked over, or only off his stride (play goes on). */
type FoulPart = 'lunge' | 'slide' | 'fall' | 'stumble';

/** He gathers himself, then the last stride into the man, then back on his feet (ms). */
const LUNGE_WIND_MS = 170;
const LUNGE_IN_MS = 130;
const LUNGE_BACK_MS = 420;
/** How far back he leans before he goes in (share of the lunge). */
const LUNGE_WIND = -0.5;
/** Knocked over: down within this time of the contact, on the grass, up again (ms). */
const FALL_DOWN_MS = 130;
const FALL_STAY_MS = 230;
const FALL_UP_MS = 290;

type FoulMotion = { key: number; part: FoulPart; x: number; y: number; dustDelayMs: number };

/**
 * logic.md 25.55: the shirt's own movement in a foul, timed to the contact. It
 * plays to its end even when the next frame is on by then (play that goes on).
 * `drive` runs 0 (standing) to 1 (at full stretch, or down) and back; the
 * offender first leans back (LUNGE_WIND), so that the lunge is seen coming.
 */
function useFoulMotion(key: number, part: FoulPart | null, atMs: number, x: number, y: number, speed: number) {
  const drive = useRef(new Animated.Value(0)).current;
  const [motion, setMotion] = useState<FoulMotion | null>(null);
  const runRef = useRef<Animated.CompositeAnimation | null>(null);
  const timingRef = useRef({ atMs, x, y, speed });
  timingRef.current = { atMs, x, y, speed };

  useEffect(() => {
    // The frame without a foul that follows does not end the movement.
    if (!part) return;
    const { atMs: contactMs, x: wayX, y: wayY, speed: pace } = timingRef.current;
    runRef.current?.stop();
    drive.setValue(0);
    const step = (toValue: number, duration: number, easing: (value: number) => number) =>
      Animated.timing(drive, { toValue, duration: duration / pace, easing, useNativeDriver: NATIVE });
    const inMs = Math.max(1, Math.min(LUNGE_IN_MS, contactMs));
    const windMs = Math.max(1, Math.min(LUNGE_WIND_MS, contactMs - inMs));
    const run =
      part === 'fall' || part === 'stumble'
        ? Animated.sequence([
            Animated.delay(Math.max(0, contactMs) / pace),
            step(1, FALL_DOWN_MS, Easing.out(Easing.quad)),
            Animated.delay((part === 'fall' ? FALL_STAY_MS : 0) / pace),
            step(0, FALL_UP_MS, Easing.inOut(Easing.quad)),
          ])
        : Animated.sequence([
            Animated.delay(Math.max(0, contactMs - inMs - windMs) / pace),
            step(LUNGE_WIND, windMs, Easing.out(Easing.quad)),
            step(1, inMs, Easing.in(Easing.quad)),
            step(0, LUNGE_BACK_MS, Easing.out(Easing.quad)),
          ]);
    runRef.current = run;
    setMotion({ key, part, x: wayX, y: wayY, dustDelayMs: Math.max(0, contactMs - inMs) / pace });
    run.start(({ finished }) => {
      if (finished) setMotion(null);
    });
  }, [drive, key, part]);

  useEffect(() => () => runRef.current?.stop(), []);

  return { drive, motion };
}

type TokenBodyProps = TokenShirt & {
  size: number;
  side: 'home' | 'away';
  keeper: boolean;
  /** Shirt number, or initials when there is none. */
  label: string;
  fullName: string;
  position: string;
  hasBall: boolean;
  highlight: boolean;
  celebrating: boolean;
  slide: boolean;
  /** logic.md 25.55: his part in the foul of this frame, null without one. */
  foulPart: FoulPart | null;
  /** The frame of that foul; when the two meet (ms into it); the way the offender goes in (as drawn). */
  foulKey: number;
  foulAtMs: number;
  foulX: number;
  foulY: number;
  /** Charging a skill: lit above the frozen pitch. */
  casting: boolean;
  castTone: SkillTone;
  /** 0 when no skill is ready. */
  readySkill: number;
  /** 0 when no skill is in use. */
  activeSkill: number;
  card: 'yellow' | 'red' | null;
  /** 0..100 in steps, -1 when the engine sent none. */
  stamina: number;
  /** "skill:charge,skill:charge" in steps, '' for a player without skills. */
  charges: string;
  keeperAction: KeeperAction | null;
  dive: DiveDirection;
  diveDelayMs: number;
  /** logic.md 25.40 GK7: the keeper was sent the wrong way: his dive is drawn long, so it is seen to go away from the ball. */
  longDive: boolean;
  /** The name tag moved sideways to stay in the pitch box (points), and put over the gauge instead of under the disc. */
  tagShift: number;
  tagAbove: boolean;
  /** logic.md 21.4 TD4: how fast the match is played: a pose lasts as long as its frame. */
  speed: number;
};

const TokenBody = memo(function TokenBody({
  size,
  side,
  keeper,
  label,
  pattern,
  fill,
  trim,
  figure,
  outline,
  fullName,
  position,
  hasBall,
  highlight,
  celebrating,
  slide,
  foulPart,
  foulKey,
  foulAtMs,
  foulX,
  foulY,
  casting,
  castTone,
  readySkill,
  activeSkill,
  card,
  stamina,
  charges,
  keeperAction,
  dive,
  diveDelayMs,
  longDive,
  tagShift,
  tagAbove,
  speed,
}: TokenBodyProps) {
  // The body is memoised and draws only when the player's state changes, so it reads the language itself.
  const t = useT();
  const away = side === 'away';
  const bars = useMemo(
    () =>
      charges
        ? charges.split(',').map((item) => {
            const [skill, charge] = item.split(':').map(Number);
            return { skill, charge };
          })
        : [],
    [charges],
  );

  // One pose at a time moves the shirt: a goal dance, a slide, a keeper's dive.
  const pose: Pose = celebrating
    ? 'celebrate'
    : slide
      ? 'slide'
      : keeperAction === 'dive' || keeperAction === 'catch'
        ? `dive-${dive}`
        : 'none';
  const drive = useRef(new Animated.Value(0)).current;
  const diveDelayRef = useRef(diveDelayMs);
  diveDelayRef.current = diveDelayMs;
  // Read when a pose starts: a change of speed does not start it again.
  const speedRef = useRef(speed);
  speedRef.current = speed;

  useEffect(() => {
    drive.setValue(0);
    if (pose === 'none') return undefined;
    const pace = speedRef.current;
    const motion =
      pose === 'celebrate'
        ? Animated.loop(
            Animated.sequence([
              Animated.timing(drive, { toValue: 1, duration: 680, easing: CELEBRATE_EASE, useNativeDriver: NATIVE }),
              Animated.timing(drive, { toValue: 0, duration: 680, easing: CELEBRATE_EASE, useNativeDriver: NATIVE }),
            ]),
          )
        : pose === 'slide'
          ? Animated.timing(drive, { toValue: 1, duration: 500 / pace, easing: SLIDE_EASE, useNativeDriver: NATIVE })
          : // logic.md 25.37 LB6: the save dive is timed to the ball's arrival.
            Animated.timing(drive, {
              toValue: 1,
              duration: 580 / pace,
              delay: Math.max(0, diveDelayRef.current) / pace,
              easing: DIVE_EASE,
              useNativeDriver: NATIVE,
            });
    motion.start();
    return () => motion.stop();
  }, [drive, pose]);

  const { drive: foulDrive, motion: foulMotion } = useFoulMotion(
    foulKey,
    foulPart,
    foulAtMs,
    foulX,
    foulY,
    speed,
  );

  const poseTransform = useMemo(() => {
    const reach = size / 24;
    const steps = [0, 0.58, 1];
    switch (pose) {
      case 'celebrate':
        return [
          { translateY: drive.interpolate({ inputRange: [0, 1], outputRange: [0, -7 * reach] }) },
          { scale: drive.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) },
        ];
      case 'slide':
        return [
          { translateY: drive.interpolate({ inputRange: [0, 0.48, 1], outputRange: [0, 3 * reach, 0] }) },
          { scale: drive.interpolate({ inputRange: [0, 0.48, 1], outputRange: [1, 0.9, 1] }) },
        ];
      case 'dive-left':
      case 'dive-right': {
        const way = pose === 'dive-left' ? -1 : 1;
        // An ordinary dive is under half a shirt; one the wrong way is a whole shirt and more, towards the far post.
        const stretch = longDive ? 30 : 10;
        const rest = longDive ? 26 : 7;
        const lean = longDive ? 38 : 22;
        return [
          { translateX: drive.interpolate({ inputRange: steps, outputRange: [0, way * stretch * reach, way * rest * reach] }) },
          { translateY: drive.interpolate({ inputRange: steps, outputRange: [0, -2 * reach, 0] }) },
          {
            rotate: drive.interpolate({
              inputRange: steps,
              outputRange: ['0deg', `${way * lean}deg`, `${way * (lean - 8)}deg`],
            }),
          },
          { scale: drive.interpolate({ inputRange: steps, outputRange: [1, 1.08, 1.02] }) },
        ];
      }
      case 'dive-center':
        return [
          { translateY: drive.interpolate({ inputRange: steps, outputRange: [0, -6 * reach, -2 * reach] }) },
          { scale: drive.interpolate({ inputRange: steps, outputRange: [1, 1.12, 1.04] }) },
        ];
      default:
        if (foulMotion) {
          const { part, x, y } = foulMotion;
          const between = (value: number) => foulDrive.interpolate({ inputRange: [0, 1], outputRange: [0, value * reach] });
          if (part === 'fall') {
            // Knocked the way the challenge came: he tips over and sinks.
            const tip = x < 0 ? -62 : 62;
            return [
              { translateX: between(x * 7) },
              { translateY: between(y * 7 + 2) },
              { rotate: foulDrive.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${tip}deg`] }) },
              { scale: foulDrive.interpolate({ inputRange: [0, 1], outputRange: [1, 0.84] }) },
            ];
          }
          if (part === 'stumble') {
            return [
              { translateX: between(x * 4) },
              { translateY: between(y * 4) },
              { rotate: foulDrive.interpolate({ inputRange: [0, 1], outputRange: ['0deg', x < 0 ? '-20deg' : '20deg'] }) },
            ];
          }
          // logic.md 25.62 KF4: on his feet he leans into the man; only a slide goes to ground.
          const stretch = part === 'slide' ? 15 : 5;
          return [
            { translateX: between(x * stretch) },
            { translateY: between(y * stretch) },
            { scale: foulDrive.interpolate({ inputRange: [0, 1], outputRange: [1, part === 'slide' ? 0.9 : 1.04] }) },
          ];
        }
        return casting ? [{ scale: 1.12 }] : undefined;
    }
  }, [casting, drive, foulDrive, foulMotion, longDive, pose, size]);

  const hasStamina = stamina >= 0;
  const barCount = (hasStamina ? 1 : 0) + bars.length;
  const { barHeight, barsHeight, barsWidth, barsLift } = tokenGauge(size, barCount);
  const ringTone = RING_TONE[activeSkill];
  const holding = keeperAction === 'catch' || keeperAction === 'hold';
  const named = hasBall || highlight || casting;
  // A keeper's ring, a skill's ring and a charge are two points wide; a shirt's own outline is one.
  const shirtBorder = casting || ringTone || keeper ? 2 : 1;

  // What a screen reader says: who he is, then each fact that holds, in this order.
  const spoken = useMemo(() => {
    const readyName = readySkill ? skillName(readySkill) : null;
    return [
      t(away ? 'match.token.awayA11y' : 'match.token.homeA11y', { name: fullName, number: label, position }),
      hasBall ? t('match.token.hasBallA11y') : '',
      hasStamina ? t('match.token.staminaA11y', { percent: Math.round(stamina) }) : '',
      ...bars.map((item) => {
        const skill = skillName(item.skill);
        const percent = Math.round(item.charge);
        return skill ? t('match.token.rageA11y', { skill, percent }) : t('match.token.rageUnnamedA11y', { percent });
      }),
      !readySkill
        ? ''
        : readyName
          ? t('match.token.readyA11y', { skill: readyName })
          : t('match.token.readyUnnamedA11y'),
    ]
      .filter(Boolean)
      .join(', ');
  }, [away, bars, fullName, hasBall, hasStamina, label, position, readySkill, stamina, t]);

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={spoken} style={{ width: size, height: size }}>
      {readySkill ? <ReadyAura size={size} tone={READY_WHITE.has(readySkill) ? 'white' : 'cyan'} /> : null}
      {slide ? <SlideDust size={size} /> : null}
      {foulMotion?.part === 'slide' ? (
        <SlideDust key={foulMotion.key} size={size} delay={foulMotion.dustDelayMs} />
      ) : null}

      {hasBall ? (
        <View
          style={[
            styles.ring,
            {
              left: -5,
              top: -5,
              width: size + 10,
              height: size + 10,
              borderRadius: size / 2 + 5,
              borderWidth: 1.5,
              borderColor: color.white,
            },
          ]}
        />
      ) : highlight || holding ? (
        <View
          style={[
            styles.ring,
            styles.ringQuiet,
            {
              left: -4,
              top: -4,
              width: size + 8,
              height: size + 8,
              borderRadius: size / 2 + 4,
              borderWidth: holding ? 2 : 1,
              borderColor: color.white,
            },
          ]}
        />
      ) : null}
      {keeperAction === 'catch' ? <CatchPulse size={size} /> : null}

      <Animated.View
        style={[
          styles.shirt,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: fill,
            borderWidth: shirtBorder,
            borderColor: casting ? color[castTone] : ringTone ? color[ringTone] : outline,
          },
          poseTransform ? { transform: poseTransform } : null,
        ]}
      >
        <ShirtPattern pattern={pattern} fill={fill} trim={trim} box={size - shirtBorder * 2} />
        <Txt
          variant="figureSm"
          numberOfLines={1}
          style={{ color: figure, fontSize: size * 0.56, lineHeight: size * 0.68 }}
        >
          {label}
        </Txt>
      </Animated.View>

      {activeSkill ? (
        <View
          accessibilityLabel={skillName(activeSkill) ?? t('match.skill')}
          style={[styles.skillBadge, { right: -size * 0.3, top: -size * 0.24, minWidth: size * 0.66, height: size * 0.5 }]}
        >
          <Txt variant="micro" tone="deep" style={{ fontSize: size * 0.36, lineHeight: size * 0.46 }}>
            {skillCode(activeSkill)}
          </Txt>
        </View>
      ) : null}
      {card ? (
        <View
          accessibilityLabel={card === 'red' ? t('match.redCard') : t('match.yellowCard')}
          style={[
            styles.card,
            {
              left: -size * 0.18,
              top: -size * 0.16,
              width: size * 0.3,
              height: size * 0.44,
              backgroundColor: card === 'red' ? color.red : color.gold,
              // The red card is as light as the grass, so its edge is white; the yellow one takes ink.
              borderColor: card === 'red' ? color.white : color.deep,
            },
          ]}
        />
      ) : null}

      {barsHeight > 0 ? (
        <View style={[styles.bars, { left: (size - barsWidth) / 2, bottom: size + barsLift, width: barsWidth }]}>
          {hasStamina ? (
            <View style={[styles.barTrack, { height: barHeight }]}>
              <View
                style={{
                  width: `${stamina}%`,
                  height: barHeight,
                  // Fresh, tiring, spent: the light drains with the legs.
                  backgroundColor: stamina < 40 ? color.smoke : stamina < 60 ? color.frost : color.white,
                }}
              />
            </View>
          ) : null}
          {bars.map((item) => (
            <View key={item.skill} style={[styles.barTrack, { height: barHeight }]}>
              <View
                style={{
                  width: `${item.charge}%`,
                  height: barHeight,
                  backgroundColor: item.charge >= 100 ? color.cyan : color.cyanDown,
                }}
              />
            </View>
          ))}
        </View>
      ) : null}

      {hasBall || highlight ? (
        <View
          style={[
            styles.caret,
            {
              left: size / 2 - 4,
              bottom: size + barsLift + barsHeight + 2,
              borderTopColor: hasBall ? color.white : color.frost,
            },
          ]}
        />
      ) : null}

      {named ? (
        <View
          style={[
            styles.nameRow,
            tagAbove ? { bottom: size + nameTagLift(size, barCount) } : { top: size + NAME_TAG_GAP },
            { left: size / 2 - NAME_WIDTH / 2 + tagShift },
          ]}
        >
          <View style={[styles.nameTag, hasBall ? styles.nameTagBall : null]}>
            <Txt variant="micro" tone={hasBall ? 'deep' : 'white'} numberOfLines={1}>
              {getPlayerDisplayName(fullName)}
            </Txt>
          </View>
        </View>
      ) : null}
    </View>
  );
});

type PlayerTokensProps = {
  players: MatchPitchPlayer[];
  /** The team these players belong to. */
  side: 'home' | 'away';
  /** Size of the pitch box, in points. */
  width: number;
  height: number;
  /** Diameter of a shirt. */
  size: number;
  mirrorY: boolean;
  highlightedPlayerId?: string | null;
  celebratingSide?: 'home' | 'away' | null;
  slideTackleActorId?: string | null;
  /** logic.md 25.55: the foul of this frame and the frame's number: the offender goes in, his man goes down. */
  foul?: FoulContact | null;
  foulKey?: number;
  castingPlayerId?: string | null;
  castTone: SkillTone;
  /** logic.md 6.6 KT8: what this side wears in this match; without it the plain side colours are used. */
  kit?: MatchSideKit | null;
  /** logic.md 6.6 SN7: shirt number by player id. */
  numbers?: Record<string, number> | null;
  /** The centre of the ball as drawn (points in the pitch box): a name tag does not lie under it. */
  ball?: { x: number; y: number } | null;
  ballSize?: number;
  /** logic.md 25.40 GK7: this frame's goal sent the keeper the wrong way. */
  wrongWayGoal?: boolean;
  /** logic.md 21.4 TD4: how fast the match is played (a replay: less than 1). */
  speed?: number;
};

/** The width of a name tag before it is drawn: the letters of the smallest type, and its padding. */
function nameTagWidth(name: string) {
  return Math.min(NAME_TAG_MAX_WIDTH, getPlayerDisplayName(name).length * 6.8 + 12);
}

function quantise(value: number, step: number) {
  return Math.round(clampPercent(value) / step) * step;
}

/**
 * One team as direct children of the pitch box (a fragment, no wrapper), so
 * the players' stacking order works against the other pitch layers.
 */
export function PlayerTokens({
  players,
  side,
  width,
  height,
  size,
  mirrorY,
  highlightedPlayerId,
  celebratingSide,
  slideTackleActorId,
  foul = null,
  foulKey = 0,
  castingPlayerId,
  castTone,
  kit,
  numbers,
  ball = null,
  ballSize = 0,
  wrongWayGoal = false,
  speed = 1,
}: PlayerTokensProps) {
  const half = size / 2;
  const away = side === 'away';
  // Whose name tag is over his gauge: it stays there until the ball is well clear of it.
  const tagsAbove = useRef(new Set<string>()).current;
  const outfieldShirt = useMemo(() => (kit ? kitShirt(kit, false) : plainShirt(away, false)), [away, kit]);
  const keeperShirt = useMemo(() => (kit ? kitShirt(kit, true) : plainShirt(away, true)), [away, kit]);

  return (
    <>
      {players.map((player) => {
        const id = String(player.id);
        const casting = Boolean(castingPlayerId && id === castingPlayerId);
        const slide = Boolean(slideTackleActorId && id === String(slideTackleActorId));
        const foulPart: FoulPart | null = !foul
          ? null
          : id === foul.offenderId
            ? foul.sliding
              ? 'slide'
              : 'lunge'
            : id === foul.fouledId
              ? foul.staysUp
                ? 'stumble'
                : 'fall'
              : null;
        const skillCharges = player.skillCharges ?? [];
        // A full bar wraps the player in the skill's colour until he uses it.
        const readySkill = player.activeSkill ? 0 : (skillCharges.find((item) => item.charge >= 100)?.skill ?? 0);
        const stamina = player.stamina === null || player.stamina === undefined ? -1 : quantise(Number(player.stamina), 2);
        const charges = skillCharges.length
          ? skillCharges.map((item) => `${item.skill}:${item.charge >= 100 ? 100 : Math.min(96, quantise(item.charge, 4))}`).join(',')
          : '';
        const keeperAction: KeeperAction | null =
          player.aiState === 'KEEPER_DIVE'
            ? 'dive'
            : player.aiState === 'KEEPER_CATCH'
              ? 'catch'
              : player.aiState === 'KEEPER_HOLD'
                ? 'hold'
                : null;
        // The number of his shirt (asked once per match); the engine's own number until it arrives.
        const number = numbers?.[id] ?? player.jerseyNumber;
        const keeper = player.position === 'GK';
        const jump = player.jump ?? 0;
        const crouch = player.crouch ?? 0;
        const shirt = keeper ? keeperShirt : outfieldShirt;
        // The man the frame is about (he has just shot, passed or tackled) wears a name tag.
        const highlighted = Boolean(highlightedPlayerId && id === String(highlightedPlayerId));
        const barCount = (stamina >= 0 ? 1 : 0) + skillCharges.length;
        // Whole inside the pitch box, with everything he carries (a substitute stands on the touchline).
        const centre = tokenPoint({
          x: player.x,
          y: player.y,
          width,
          height,
          size,
          barCount,
          marked: player.hasBall || highlighted,
          mirrorY,
        });
        let tagShift = 0;
        let tagAbove = false;
        if (player.hasBall || highlighted || casting) {
          const tag = nameTagPlace({
            centre,
            width,
            height,
            size,
            tagWidth: nameTagWidth(player.name),
            barCount,
            ball,
            ballSize,
            wasAbove: tagsAbove.has(id),
          });
          tagShift = Math.round(tag.shift);
          tagAbove = tag.above;
          if (tagAbove || tag.aside) tagsAbove.add(id);
          else tagsAbove.delete(id);
        } else if (tagsAbove.size) {
          tagsAbove.delete(id);
        }

        return (
          <View
            key={`${side}-${id}`}
            style={[
              styles.slot,
              {
                width: size,
                height: size,
                // Whoever wears a name tag stands over his neighbours, of either side, so the tag stays readable.
                zIndex: casting ? 11 : foulPart === 'lunge' || foulPart === 'slide' ? 10 : player.hasBall ? 9 : highlighted ? 8 : slide || foulPart || jump > 0 ? 7 : 4,
                transform: [
                  { translateX: centre.x - half },
                  { translateY: centre.y - half - Math.min(jump * size * JUMP_RISE, Math.max(0, centre.y - half)) },
                  { scale: (1 + jump * JUMP_GROWTH) * (1 - crouch * CROUCH_SHRINK) },
                ],
              },
            ]}
          >
            {jump > 0 ? (
              <View
                style={[
                  styles.jumpShadow,
                  {
                    width: size * 0.9,
                    height: size * 0.42,
                    left: size * 0.05,
                    top: size * (0.72 + jump * JUMP_RISE),
                    borderRadius: size * 0.21,
                  },
                ]}
              />
            ) : null}
            {player.cue ? <PlayCueMark cue={player.cue} size={size} mirrorY={mirrorY} /> : null}
            <TokenBody
              size={size}
              side={side}
              keeper={keeper}
              label={number === undefined || number === null || number === '' ? getPlayerInitials(player.name) : String(number)}
              pattern={shirt.pattern}
              fill={shirt.fill}
              trim={shirt.trim}
              figure={shirt.figure}
              outline={shirt.outline}
              fullName={player.name}
              position={displayPosition(player.position)}
              hasBall={player.hasBall}
              highlight={highlighted}
              celebrating={Boolean(celebratingSide && side === celebratingSide)}
              slide={slide}
              foulPart={foulPart}
              foulKey={foulPart ? foulKey : 0}
              foulAtMs={foulPart && foul ? foul.atMs : 0}
              foulX={foulPart && foul ? foul.x : 0}
              foulY={foulPart && foul ? (mirrorY ? -foul.y : foul.y) : 0}
              casting={casting}
              castTone={castTone}
              readySkill={readySkill}
              activeSkill={Number(player.activeSkill ?? 0) || 0}
              card={player.card ?? null}
              stamina={stamina}
              charges={charges}
              keeperAction={keeperAction}
              dive={getDiveDirection(player)}
              diveDelayMs={Math.round(player.diveDelayMs ?? 0)}
              longDive={wrongWayGoal && keeperAction === 'dive'}
              tagShift={tagShift}
              tagAbove={tagAbove}
              speed={speed}
            />
          </View>
        );
      })}
    </>
  );
}

const NAME_WIDTH = NAME_TAG_MAX_WIDTH;

const styles = StyleSheet.create({
  slot: { position: 'absolute', left: 0, top: 0 },
  centered: { position: 'absolute', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' },
  auraGlow: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, opacity: 0.22 },
  ring: { position: 'absolute', pointerEvents: 'none' },
  ringQuiet: { opacity: 0.7 },
  /** His shadow stays on the grass while he is in the air. */
  jumpShadow: { position: 'absolute', backgroundColor: color.deep, opacity: 0.32, pointerEvents: 'none' },
  dust: { position: 'absolute', backgroundColor: color.white, pointerEvents: 'none' },
  // The pattern is cut by the round shirt.
  shirt: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  patternPart: { position: 'absolute' },
  skillBadge: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
    borderRadius: 2,
    backgroundColor: color.cyan,
    borderWidth: 1,
    borderColor: color.deep,
  },
  card: { position: 'absolute', borderRadius: 1, borderWidth: 1 },
  // A dark gauge with light fills: green and grey fills would sink into the grass.
  bars: { position: 'absolute', padding: 1, gap: 1, backgroundColor: color.deep },
  barTrack: { backgroundColor: color.deepDown, overflow: 'hidden' },
  caret: {
    position: 'absolute',
    width: 0,
    height: 0,
    borderLeftWidth: 4,
    borderRightWidth: 4,
    borderTopWidth: 5,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  nameRow: { position: 'absolute', width: NAME_WIDTH, alignItems: 'center', pointerEvents: 'none' },
  nameTag: { paddingHorizontal: 5, paddingVertical: 1, borderRadius: 2, backgroundColor: color.deep },
  nameTagBall: { backgroundColor: color.white },
});
