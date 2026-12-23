/**
 * logic.md 7.9 GT4 / TH4: a substitution on the pitch, either side's.
 *
 * - A notice names who comes on and who goes off. It stands in the empty band
 *   over the pitch when the screen has one tall enough, else across the middle
 *   of the pitch: never over a goal or a penalty area, where the restart is
 *   played and the keepers stand (the referee's stoppage is announced at the
 *   top of the pitch in the same frame).
 * - The player who went off is no longer in the frames: the app walks his
 *   shirt from where he stood to the touchline, then lets it fade (TH4).
 * - The player who came on is a player of the frame like any other: the
 *   engine puts him on the touchline and he runs in. He carries a mark, on
 *   the side of his shirt that faces the pitch, for as long as the other
 *   walks off. A goalkeeper who replaces the goalkeeper is drawn in goal from
 *   the start (pitchLayout.ts, placeArrivingKeepers).
 *
 * It reads the frame's own list of substitutions (TH6), so what it shows is in
 * step with the frame on screen; a substitution made at half-time has nobody
 * walking (the engine lines both teams up again).
 */
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import type { RenderedMatchSnapshot } from '@/hooks/useMatchMotion';
import { useT } from '@/i18n';
import { listSubstitutions, SUBSTITUTION_WALK_OFF_MS, type SubstitutionLine } from '@/lib/substitutions';
import { color, radius, space } from '@/theme';
import type { MatchAppearance, MatchPitchPlayer } from '@/types';
import { Icon, Txt } from '@/ui';
import { getPlayerInitials } from './matchEvents';
import { EASE_OUT, NATIVE, useOnce } from './motion';
import { tokenPoint } from './pitchLayout';
import { kitShirt, plainShirt, ShirtPattern, type TokenShirt } from './PlayerToken';

/** How long the notice stays, between sliding in and fading out. */
const NOTICE_MS = 3500;
const NOTICE_IN_MS = 250;
const NOTICE_OUT_MS = 300;
/** How long the shirt of the player who went off takes to fade at the touchline. */
const FADE_MS = 400;

type Shown = { key: string; lines: SubstitutionLine[] };

/** Where the notice stands: in the band over the pitch box, or across the middle of the pitch. */
export type SubstitutionNoticePlace = 'above' | 'middle';

/** Free points the notice leaves between itself and the pitch box when it stands over it. */
const NOTICE_GAP = 6;

/**
 * The height of the notice for these changes, before it is drawn: every text
 * in it is one line. The pitch asks, to know whether the band over it is tall enough.
 */
export function substitutionNoticeHeight(lines: readonly Pick<SubstitutionLine, 'side' | 'by'>[]) {
  const sides = new Set(lines.map((line) => line.side)).size;
  if (!sides) return 0;
  const changes = lines.reduce(
    (sum, line) => sum + 2 + 18 + (line.by === 'assistant' || line.by === 'keeper' ? 14 : 0),
    0,
  );
  return space.sm * 2 + sides * 18 + changes + (sides - 1) * space.sm + NOTICE_GAP;
}

function frameIdOf(snapshot: RenderedMatchSnapshot) {
  return Number(snapshot.frameId ?? snapshot.tick ?? -1);
}

/** The notice: one team after the other, each change with who comes on and who goes off. */
export const SubstitutionNotice = memo(function SubstitutionNotice({
  noticeKey,
  lines,
  place,
  homeTeamName,
  awayTeamName,
  onDone,
}: {
  noticeKey: string;
  lines: SubstitutionLine[];
  place: SubstitutionNoticePlace;
  homeTeamName: string;
  awayTeamName: string;
  onDone: (key: string) => void;
}) {
  const t = useT();
  const value = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const run = Animated.sequence([
      Animated.timing(value, { toValue: 1, duration: NOTICE_IN_MS, easing: EASE_OUT, useNativeDriver: NATIVE }),
      Animated.delay(NOTICE_MS),
      Animated.timing(value, { toValue: 0, duration: NOTICE_OUT_MS, easing: EASE_OUT, useNativeDriver: NATIVE }),
    ]);
    run.start(({ finished }) => {
      if (finished) onDone(noticeKey);
    });
    return () => run.stop();
  }, [noticeKey, onDone, value]);

  const sides = (['home', 'away'] as const)
    .map((side) => ({
      side,
      team: side === 'home' ? homeTeamName : awayTeamName,
      lines: lines.filter((line) => line.side === side),
    }))
    .filter((group) => group.lines.length);
  const spoken = sides
    .flatMap((group) =>
      group.lines.map((line) => t('substitutions.noticeA11y', { team: group.team, on: line.onName, off: line.offName })),
    )
    .join('. ');

  return (
    <Animated.View
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={spoken}
      style={[
        styles.banner,
        place === 'above' ? styles.bannerAbove : styles.bannerMiddle,
        {
          opacity: value,
          transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
        },
      ]}
    >
      <View style={styles.panel}>
        {sides.map((group) => (
          <View key={group.side} style={styles.group}>
            <Txt variant="smallStrong" numberOfLines={1}>
              {t('substitutions.noticeTitle', { team: group.team })}
            </Txt>
            {group.lines.map((line) => (
              <View key={line.key}>
                <View style={styles.change}>
                  <Icon name="arrow-up-bold" size={14} tone="ok" />
                  <Txt variant="small" numberOfLines={1} style={styles.changeName}>
                    {line.onName}
                  </Txt>
                  <Icon name="arrow-down-bold" size={14} tone="danger" />
                  <Txt variant="small" tone="ash" numberOfLines={1} style={styles.changeName}>
                    {line.offName}
                  </Txt>
                </View>
                {line.by === 'assistant' || line.by === 'keeper' ? (
                  <Txt variant="micro" tone="ash" numberOfLines={1}>
                    {t(`substitutions.by.${line.by}`)}
                  </Txt>
                ) : null}
              </View>
            ))}
          </View>
        ))}
      </View>
    </Animated.View>
  );
});

/** TH4: the shirt of the player who went off, walked to the touchline and faded there. */
const WalkOff = memo(function WalkOff({
  fromX,
  fromY,
  toX,
  toY,
  size,
  label,
  pattern,
  fill,
  trim,
  figure,
  outline,
}: TokenShirt & {
  /** Points inside the pitch box. */
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  size: number;
  label: string;
}) {
  const walk = useOnce(SUBSTITUTION_WALK_OFF_MS, { easing: Easing.linear });
  const fade = useOnce(FADE_MS, { delay: SUBSTITUTION_WALK_OFF_MS, easing: Easing.linear });
  const half = size / 2;

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.slot,
        styles.walker,
        {
          width: size,
          height: size,
          opacity: fade.interpolate({ inputRange: [0, 1], outputRange: [0.9, 0] }),
          transform: [
            { translateX: walk.interpolate({ inputRange: [0, 1], outputRange: [fromX - half, toX - half] }) },
            { translateY: walk.interpolate({ inputRange: [0, 1], outputRange: [fromY - half, toY - half] }) },
          ],
        },
      ]}
    >
      <View
        style={[
          styles.shirt,
          { width: size, height: size, borderRadius: half, backgroundColor: fill, borderWidth: 1, borderColor: outline },
        ]}
      >
        <ShirtPattern pattern={pattern} fill={fill} trim={trim} box={size - 2} />
        <Txt variant="figureSm" numberOfLines={1} style={{ color: figure, fontSize: size * 0.56, lineHeight: size * 0.68 }}>
          {label}
        </Txt>
      </View>
      <View style={[styles.badge, { left: half - 8, top: -18 }]}>
        <Icon name="arrow-down-bold" size={14} tone="danger" />
      </View>
    </Animated.View>
  );
});

function findPlayer(players: MatchPitchPlayer[], id: string) {
  return players.find((player) => String(player.id) === id) ?? null;
}

/**
 * What a substitution shows and for how long: the notice, and who is walking.
 * The pitch calls it on every animation frame; it only changes when a
 * substitution starts or ends.
 */
export function useSubstitutionShow(snapshot: RenderedMatchSnapshot) {
  const frameId = frameIdOf(snapshot);
  const runId = snapshot.simulationRunId ?? null;
  const latest = useRef(snapshot);
  latest.current = snapshot;
  const [notice, setNotice] = useState<Shown | null>(null);
  const [moving, setMoving] = useState<Shown | null>(null);

  // A new engine frame: the substitutions it made, if any (TH6: the frame lists its own).
  useEffect(() => {
    const lines = listSubstitutions(latest.current, frameId);
    if (!lines.length) return;
    const shown = { key: `${runId ?? ''}:${frameId}`, lines };
    setNotice(shown);
    // Half-time: both teams are lined up again, nobody walks or runs in.
    const walking = lines.filter((line) => line.window !== null);
    setMoving(walking.length ? { key: shown.key, lines: walking } : null);
  }, [frameId, runId]);

  const movingKey = moving?.key ?? null;
  useEffect(() => {
    if (!movingKey) return undefined;
    const timer = setTimeout(
      () => setMoving((current) => (current?.key === movingKey ? null : current)),
      SUBSTITUTION_WALK_OFF_MS + FADE_MS + 60,
    );
    return () => clearTimeout(timer);
  }, [movingKey]);

  const closeNotice = useCallback((key: string) => {
    setNotice((current) => (current?.key === key ? null : current));
  }, []);

  return { notice, moving, closeNotice };
}

/**
 * The shirts walking off and the marks of the players who came on. Drawn by
 * the pitch inside its box, on every animation frame, like the players.
 */
export function SubstitutionWalkers({
  moving,
  snapshot,
  appearance,
  width,
  height,
  tokenSize,
  mirrorY,
}: {
  moving: Shown;
  /** The frame as the pitch draws it. */
  snapshot: Pick<RenderedMatchSnapshot, 'homePlayers' | 'awayPlayers'>;
  appearance?: MatchAppearance | null;
  /** Size of the pitch box, in points. */
  width: number;
  height: number;
  /** Diameter of a shirt. */
  tokenSize: number;
  mirrorY: boolean;
}) {
  const half = tokenSize / 2;
  // The same place a shirt of the frame is drawn at: whole inside the pitch box.
  const place = (x: number, y: number, barCount: number) =>
    tokenPoint({ x, y, width, height, size: tokenSize, barCount, mirrorY });

  return (
    <>
      {moving.lines.map((line) => {
        const kit = appearance?.kit[line.side];
        // RV7: the man who makes way for the bench keeper is an outfield player, whatever slot the keeper takes.
        const keeper = line.role.toUpperCase() === 'GK' && line.by !== 'keeper';
        const shirt = kit ? kitShirt(kit, keeper) : plainShirt(line.side === 'away', keeper);
        const number = appearance?.shirtNumbers[line.side]?.[line.offId];
        const arrived = findPlayer(line.side === 'home' ? snapshot.homePlayers : snapshot.awayPlayers, line.onId);
        const from = place(line.exit.fromX, line.exit.fromY, 0);
        const to = place(line.exit.toX, line.exit.toY, 0);
        const at = arrived
          ? place(
              arrived.x,
              arrived.y,
              (arrived.stamina === null || arrived.stamina === undefined ? 0 : 1) + (arrived.skillCharges?.length ?? 0),
            )
          : null;
        return (
          <View key={`${moving.key}:${line.key}`} style={styles.cover}>
            <WalkOff
              fromX={from.x}
              fromY={from.y}
              toX={to.x}
              toY={to.y}
              size={tokenSize}
              label={number ? String(number) : getPlayerInitials(line.offName)}
              pattern={shirt.pattern}
              fill={shirt.fill}
              trim={shirt.trim}
              figure={shirt.figure}
              outline={shirt.outline}
            />
            {at ? (
              <View
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={[
                  styles.slot,
                  styles.badge,
                  {
                    transform: [
                      // Beside the shirt, on the side that faces the pitch: clear of his gauge and inside the box.
                      { translateX: at.x < width / 2 ? at.x + half + 4 : at.x - half - 4 - BADGE },
                      { translateY: at.y - BADGE / 2 },
                    ],
                  },
                ]}
              >
                <Icon name="arrow-up-bold" size={14} tone="ok" />
              </View>
            ) : null}
          </View>
        );
      })}
    </>
  );
}

/** The side of the white square behind an arrow. */
const BADGE = 16;

const styles = StyleSheet.create({
  cover: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, zIndex: 3, pointerEvents: 'none' },
  slot: { position: 'absolute', left: 0, top: 0 },
  walker: { pointerEvents: 'none' },
  // The pattern is cut by the round shirt.
  shirt: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  badge: {
    position: 'absolute',
    width: BADGE,
    height: BADGE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 2,
    backgroundColor: color.white,
  },
  banner: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 12,
    alignItems: 'center',
    pointerEvents: 'none',
  },
  // In the empty band over the pitch box.
  bannerAbove: { bottom: '100%', paddingBottom: NOTICE_GAP },
  // Across the middle of the pitch: clear of both penalty areas.
  bannerMiddle: { top: 0, bottom: 0, justifyContent: 'center' },
  panel: {
    maxWidth: '92%',
    gap: space.sm,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.line,
    backgroundColor: color.paper,
  },
  group: { gap: 2 },
  change: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  changeName: { flexShrink: 1, marginRight: space.xs },
});
