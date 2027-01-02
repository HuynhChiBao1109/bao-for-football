/** logic.md 21.4 TD15–TD17: a short word beside the player who has just done something good. */
import { memo, useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import type { RenderedMatchSnapshot } from '@/hooks/useMatchMotion';
import { useT } from '@/i18n';
import { color } from '@/theme';
import type { MatchPitchPlayer } from '@/types';
import { Txt } from '@/ui';
import { EASE_OUT, NATIVE } from './motion';
import { tokenPoint } from './pitchLayout';
import {
  canReplaceLabel,
  getPlayLabel,
  placePlayLabel,
  PLAY_LABEL_HEIGHT,
  PLAY_LABEL_TIMING,
  playLabelWidth,
  type PlayLabelKind,
} from './playLabels';

type Shown = { key: string; kind: PlayLabelKind; playerId: string; side: 'left' | 'right' };

const FADE_MS = 140;

/**
 * The label on screen now. The pitch calls it on every animation frame; it
 * only changes when a label comes or goes. One at a time (TD16).
 */
export function usePlayLabel(snapshot: RenderedMatchSnapshot, enabled: boolean): Shown | null {
  const [shown, setShown] = useState<Shown | null>(null);
  const shownRef = useRef<{ label: Shown; at: number } | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(snapshot);
  latest.current = snapshot;

  const call = enabled ? getPlayLabel(snapshot) : null;
  const key = call ? `${snapshot.frameId ?? snapshot.tick ?? 0}:${call.kind}:${call.playerId}` : null;

  useEffect(() => {
    if (!key) return;
    const [, kind, playerId] = key.split(':') as [string, PlayLabelKind, string];
    const now = performance.now();
    const current = shownRef.current;
    if (current?.label.key === key) return;
    if (!canReplaceLabel(current?.label.kind ?? null, kind, now - (current?.at ?? 0))) return;
    const frame = latest.current;
    const player = [...frame.homePlayers, ...frame.awayPlayers].find((item) => String(item.id) === playerId);
    const label: Shown = { key, kind, playerId, side: player && frame.ball.x >= player.x ? 'left' : 'right' };
    shownRef.current = { label, at: now };
    setShown(label);
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      shownRef.current = null;
      setShown(null);
    }, PLAY_LABEL_TIMING.shownMs);
  }, [key]);

  useEffect(
    () => () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
    },
    [],
  );

  return shown;
}

const LabelFace = memo(function LabelFace({ kind }: { kind: PlayLabelKind }) {
  const t = useT();
  const value = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const step = (toValue: number) =>
      Animated.timing(value, { toValue, duration: FADE_MS, easing: EASE_OUT, useNativeDriver: NATIVE });
    const run = Animated.sequence([
      step(1),
      Animated.delay(PLAY_LABEL_TIMING.shownMs - FADE_MS * 2 - 40),
      step(0),
    ]);
    run.start();
    return () => run.stop();
  }, [value]);

  const text = t(`match.playLabel.${kind}`);
  return (
    <Animated.View style={[styles.face, { width: playLabelWidth(text), opacity: value }]}>
      <Txt variant="smallStrong" tone="deep" numberOfLines={1}>
        {text}
      </Txt>
    </Animated.View>
  );
});

/** Follows its player; drawn by the pitch inside its box on every animation frame. */
export function PlayLabel({
  label,
  players,
  width,
  height,
  size,
  mirrorY,
}: {
  label: Shown;
  players: readonly MatchPitchPlayer[];
  width: number;
  height: number;
  /** Diameter of a shirt. */
  size: number;
  mirrorY: boolean;
}) {
  const t = useT();
  const player = players.find((item) => String(item.id) === label.playerId);
  if (!player) return null;
  const centre = tokenPoint({ x: player.x, y: player.y, width, height, size, barCount: 0, mirrorY });
  const labelWidth = playLabelWidth(t(`match.playLabel.${label.kind}`));
  const at = placePlayLabel({ centre, size, labelWidth, width, height, side: label.side });

  return (
    <View style={[styles.slot, { transform: [{ translateX: at.x }, { translateY: at.y }] }]}>
      <LabelFace key={label.key} kind={label.kind} />
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { position: 'absolute', left: 0, top: 0, zIndex: 11, pointerEvents: 'none' },
  // A cyan tag with ink letters, like the badge of a skill in use.
  face: {
    height: PLAY_LABEL_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 2,
    backgroundColor: color.cyan,
  },
});
