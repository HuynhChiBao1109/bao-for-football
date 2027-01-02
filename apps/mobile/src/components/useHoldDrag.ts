import { useEffect, useMemo, useRef } from 'react';
import { PanResponder } from 'react-native';
import { hapticImpact, hapticTap } from '@/ui';

const HOLD_MS = 190;
const TAP_SLOP = 8;

type HoldDrag = {
  onPress?: () => void;
  /** Hold, then drag. `dx` and `dy` are points from where the drag began. Left out: it can only be pressed. */
  onStart?: () => void;
  onDrag?: (dx: number, dy: number) => void;
  onEnd?: () => void;
};

/** A press, or a hold that turns into a drag. Until the hold is complete the page may scroll under the finger. */
export function useHoldDrag(handlers: HoldDrag, enabled = true) {
  const latest = useRef({ handlers, enabled });
  latest.current = { handlers, enabled };

  const gesture = useRef({
    timer: null as ReturnType<typeof setTimeout> | null,
    dragging: false,
    cancelled: false,
    dx: 0,
    dy: 0,
    baseDx: 0,
    baseDy: 0,
  }).current;

  const panHandlers = useMemo(() => {
    function clearTimer() {
      if (gesture.timer) clearTimeout(gesture.timer);
      gesture.timer = null;
    }

    function startDrag() {
      gesture.timer = null;
      if (gesture.cancelled) return;
      gesture.dragging = true;
      gesture.baseDx = gesture.dx;
      gesture.baseDy = gesture.dy;
      hapticImpact();
      latest.current.handlers.onStart?.();
    }

    function endDrag() {
      if (!gesture.dragging) return;
      gesture.dragging = false;
      latest.current.handlers.onEnd?.();
    }

    return PanResponder.create({
      onStartShouldSetPanResponder: () => latest.current.enabled,
      onShouldBlockNativeResponder: () => false,
      onPanResponderTerminationRequest: () => !gesture.dragging,
      onPanResponderGrant: () => {
        clearTimer();
        gesture.dragging = false;
        gesture.cancelled = false;
        gesture.dx = 0;
        gesture.dy = 0;
        if (latest.current.handlers.onDrag) gesture.timer = setTimeout(startDrag, HOLD_MS);
      },
      onPanResponderMove: (_event, state) => {
        gesture.dx = state.dx;
        gesture.dy = state.dy;
        if (gesture.dragging) {
          latest.current.handlers.onDrag?.(state.dx - gesture.baseDx, state.dy - gesture.baseDy);
          return;
        }
        if (!gesture.cancelled && (Math.abs(state.dx) > TAP_SLOP || Math.abs(state.dy) > TAP_SLOP)) {
          gesture.cancelled = true;
          clearTimer();
        }
      },
      onPanResponderRelease: () => {
        clearTimer();
        if (gesture.dragging) {
          endDrag();
          return;
        }
        if (gesture.cancelled || !latest.current.handlers.onPress) return;
        hapticTap();
        latest.current.handlers.onPress();
      },
      onPanResponderTerminate: () => {
        clearTimer();
        gesture.cancelled = true;
        endDrag();
      },
    }).panHandlers;
  }, [gesture]);

  useEffect(
    () => () => {
      if (gesture.timer) clearTimeout(gesture.timer);
    },
    [gesture],
  );

  return panHandlers;
}
