/**
 * The replay of a goal, over the live pitch (logic.md 21.4 TD8–TD10): the same
 * frames on a second pitch, slower, with the camera on the goal, and a way out.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { useMatchMotion, type FrameProgress } from '@/hooks/useMatchMotion';
import { useT } from '@/i18n';
import { color, radius, space } from '@/theme';
import type { MatchAppearance, MatchSnapshot } from '@/types';
import { Button, Icon, Txt } from '@/ui';
import type { PlaybackSpeed } from './frameTiming';
import {
  cameraOffset,
  followCamera,
  getReplayCamera,
  getReplayRate,
  GOAL_REPLAY,
  WHOLE_PITCH,
} from './replayFrames';
import { MatchPitch, PITCH_ASPECT } from './MatchPitch';

/** True until the system has said no: a camera that starts to move and stops is worse than one that stays. */
function useStillCamera() {
  const [still, setStill] = useState(true);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (alive) setStill(Boolean(value));
      })
      .catch(() => {
        if (alive) setStill(false);
      });
    return () => {
      alive = false;
    };
  }, []);
  return still;
}

export function GoalReplay({
  frames,
  speed,
  appearance,
  width,
  onDone,
}: {
  /** From getReplayFrames: the first one only says where everybody stood. */
  frames: MatchSnapshot[];
  /** The speed the match is watched at. */
  speed: PlaybackSpeed;
  appearance: MatchAppearance | null;
  /** The width of the pitch under it. */
  width: number;
  /** The goal has been shown, or skipped. */
  onDone: () => void;
}) {
  const t = useT();
  const height = width / PITCH_ASPECT;
  const still = useStillCamera();
  const [index, setIndex] = useState(0);
  const [ended, setEnded] = useState(false);
  const frame = frames[index];
  const goal = frames[frames.length - 1];
  const mirrorY = goal.phase === 'second_half';
  const goalAtTop = (mirrorY ? 100 - goal.ball.y : goal.ball.y) < 50;
  const rate = getReplayRate(frame, speed);

  const showNext = useCallback(() => {
    if (index + 1 < frames.length) setIndex(index + 1);
    else setEnded(true);
  }, [frames.length, index]);

  useEffect(() => {
    if (!ended) return undefined;
    const timer = setTimeout(onDone, GOAL_REPLAY.holdMs);
    return () => clearTimeout(timer);
  }, [ended, onDone]);

  const cameraRef = useRef({ view: WHOLE_PITCH, at: 0 });
  const followBall = useCallback(
    (_snapshot: MatchSnapshot, { ballAt }: FrameProgress) => {
      const now = performance.now();
      const camera = cameraRef.current;
      const wanted = getReplayCamera({ x: ballAt.x, y: mirrorY ? 100 - ballAt.y : ballAt.y }, goalAtTop);
      cameraRef.current = { view: followCamera(camera.view, wanted, camera.at ? now - camera.at : 0), at: now };
    },
    [goalAtTop, mirrorY],
  );

  const rendered = useMatchMotion(frame, { onTickComplete: showNext, onProgress: followBall, speed: rate });
  const view = still ? WHOLE_PITCH : cameraRef.current.view;
  const offset = cameraOffset(view, width, height);

  return (
    <View style={styles.cover}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{
          width,
          height,
          transform: [{ translateX: offset.x }, { translateY: offset.y }, { scale: view.scale }],
        }}
      >
        {rendered ? <MatchPitch snapshot={rendered} appearance={appearance} speed={rate} replay /> : null}
      </View>
      {/* At the end of the pitch away from the goal: it covers nothing that counts. */}
      <View style={[styles.strip, goalAtTop ? styles.stripBottom : styles.stripTop]}>
        <Icon name="replay" size={20} tone="white" />
        <Txt variant="h3" tone="white" numberOfLines={1} accessibilityLiveRegion="polite" style={styles.title}>
          {t('match.goalReplay')}
        </Txt>
        <Button label={t('common.skip')} variant="light" onPress={onDone} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cover: {
    position: 'absolute',
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
    borderRadius: radius.sm,
    backgroundColor: color.grass,
  },
  strip: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.xs,
    paddingHorizontal: space.md,
    backgroundColor: color.ink,
  },
  stripTop: { top: 0 },
  stripBottom: { bottom: 0 },
  title: { flex: 1 },
});
