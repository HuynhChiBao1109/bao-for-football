/**
 * logic.md 7.9 GT4 / TH4: a substitution on the pitch, either side's.
 *
 * - A notice at the foot of the pitch names who comes on and who goes off
 *   (the referee's stoppage is announced at the top in the same frame).
 * - The player who went off is no longer in the frames: the app walks his
 *   shirt from where he stood to the touchline, then lets it fade (TH4).
 * - The player who came on is a player of the frame like any other: the
 *   engine puts him on the touchline and he runs in. He carries a mark for
 *   as long as the other walks off.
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
import { clampPercent, getPlayerInitials } from './matchEvents';
import { EASE_OUT, NATIVE, useOnce } from './motion';
import { kitShirt, plainShirt, ShirtPattern, type TokenShirt } from './PlayerToken';

/** How long the notice stays, between sliding in and fading out. */
const NOTICE_MS = 3500;
const NOTICE_IN_MS = 250;
const NOTICE_OUT_MS = 300;
/** How long the shirt of the player who went off takes to fade at the touchline. */
const FADE_MS = 400;

type Shown = { key: string; lines: SubstitutionLine[] };

function frameIdOf(snapshot: RenderedMatchSnapshot) {
  return Number(snapshot.frameId ?? snapshot.tick ?? -1);
}

/** The notice: one team after the other, each change with who comes on and who goes off. */
const SubstitutionNotice = memo(function SubstitutionNotice({
  noticeKey,
  lines,
  height,
  homeTeamName,
  awayTeamName,
  onDone,
}: {
  noticeKey: string;
  lines: SubstitutionLine[];
  height: number;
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
        {
          paddingBottom: height * 0.06,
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
 * Drawn by the pitch on every animation frame, like the players: the notice
 * and the walking shirts inside it only draw when a substitution starts or ends.
 */
export function SubstitutionLayer({
  snapshot,
  appearance,
  width,
  height,
  tokenSize,
  mirrorY,
  homeTeamName,
  awayTeamName,
}: {
  snapshot: RenderedMatchSnapshot;
  appearance?: MatchAppearance | null;
  /** Size of the pitch box, in points. */
  width: number;
  height: number;
  /** Diameter of a shirt. */
  tokenSize: number;
  mirrorY: boolean;
  homeTeamName: string;
  awayTeamName: string;
}) {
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

  if (!notice && !moving) return null;

  const half = tokenSize / 2;
  const toX = (x: number) => (clampPercent(x) / 100) * width;
  const toY = (y: number) => (clampPercent(mirrorY ? 100 - y : y) / 100) * height;

  return (
    <>
      {moving?.lines.map((line) => {
        const kit = appearance?.kit[line.side];
        // RV7: the man who makes way for the bench keeper is an outfield player, whatever slot the keeper takes.
        const keeper = line.role.toUpperCase() === 'GK' && line.by !== 'keeper';
        const shirt = kit ? kitShirt(kit, keeper) : plainShirt(line.side === 'away', keeper);
        const number = appearance?.shirtNumbers[line.side]?.[line.offId];
        const arrived = findPlayer(line.side === 'home' ? snapshot.homePlayers : snapshot.awayPlayers, line.onId);
        return (
          <View key={`${moving.key}:${line.key}`} style={styles.cover}>
            <WalkOff
              fromX={toX(line.exit.fromX)}
              fromY={toY(line.exit.fromY)}
              toX={toX(line.exit.toX)}
              toY={toY(line.exit.toY)}
              size={tokenSize}
              label={number ? String(number) : getPlayerInitials(line.offName)}
              pattern={shirt.pattern}
              fill={shirt.fill}
              trim={shirt.trim}
              figure={shirt.figure}
              outline={shirt.outline}
            />
            {arrived ? (
              <View
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={[
                  styles.slot,
                  styles.badge,
                  { transform: [{ translateX: toX(arrived.x) - 8 }, { translateY: toY(arrived.y) - half - 18 }] },
                ]}
              >
                <Icon name="arrow-up-bold" size={14} tone="ok" />
              </View>
            ) : null}
          </View>
        );
      })}
      {notice ? (
        <SubstitutionNotice
          key={notice.key}
          noticeKey={notice.key}
          lines={notice.lines}
          height={height}
          homeTeamName={homeTeamName}
          awayTeamName={awayTeamName}
          onDone={closeNotice}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  cover: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, zIndex: 3, pointerEvents: 'none' },
  slot: { position: 'absolute', left: 0, top: 0 },
  walker: { pointerEvents: 'none' },
  // The pattern is cut by the round shirt.
  shirt: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  badge: {
    position: 'absolute',
    width: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 2,
    backgroundColor: color.white,
  },
  banner: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 12,
    alignItems: 'center',
    pointerEvents: 'none',
  },
  panel: {
    maxWidth: '86%',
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
