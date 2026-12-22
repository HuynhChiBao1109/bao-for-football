/** Small Animated helpers shared by the match layers. */
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, type EasingFunction } from 'react-native';

export const NATIVE = Platform.OS !== 'web';

export const EASE_OUT = Easing.out(Easing.cubic);
export const EASE_IN_OUT = Easing.inOut(Easing.quad);

type LoopOptions = {
  /** Go 0 to 1 and back, instead of jumping back to 0. */
  yoyo?: boolean;
  /** Read when the loop starts; changing it later does not restart the loop. */
  easing?: EasingFunction;
};

/** A value that runs 0 to 1 again and again while `active`, and rests at 0 otherwise. */
export function useLoop(active: boolean, duration: number, { yoyo = false, easing = Easing.linear }: LoopOptions = {}) {
  const value = useRef(new Animated.Value(0)).current;
  const easingRef = useRef(easing);
  easingRef.current = easing;

  useEffect(() => {
    value.setValue(0);
    if (!active) return undefined;
    const ease = easingRef.current;
    const forward = Animated.timing(value, { toValue: 1, duration, easing: ease, useNativeDriver: NATIVE });
    const loop = Animated.loop(
      yoyo
        ? Animated.sequence([
            forward,
            Animated.timing(value, { toValue: 0, duration, easing: ease, useNativeDriver: NATIVE }),
          ])
        : forward,
    );
    loop.start();
    return () => loop.stop();
  }, [active, duration, value, yoyo]);

  return value;
}

type OnceOptions = {
  delay?: number;
  /** Read when the run starts. */
  easing?: EasingFunction;
};

/** A value that runs 0 to 1 once, when the component appears. */
export function useOnce(duration: number, { delay = 0, easing = EASE_OUT }: OnceOptions = {}) {
  const value = useRef(new Animated.Value(0)).current;
  const easingRef = useRef(easing);
  easingRef.current = easing;

  useEffect(() => {
    const run = Animated.timing(value, {
      toValue: 1,
      duration,
      delay,
      easing: easingRef.current,
      useNativeDriver: NATIVE,
    });
    run.start();
    return () => run.stop();
  }, [delay, duration, value]);

  return value;
}

/**
 * Keeps something on screen while it leaves: `value` runs to 1 when `visible`
 * turns true and back to 0 when it turns false; `mounted` stays true until it is gone.
 */
export function usePresence(visible: boolean, enterMs: number, exitMs: number) {
  const value = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(visible);

  useEffect(() => {
    if (visible) setMounted(true);
    const run = Animated.timing(value, {
      toValue: visible ? 1 : 0,
      duration: visible ? enterMs : exitMs,
      easing: EASE_OUT,
      useNativeDriver: NATIVE,
    });
    run.start(({ finished }) => {
      if (finished && !visible) setMounted(false);
    });
    return () => run.stop();
  }, [enterMs, exitMs, value, visible]);

  return { mounted: mounted || visible, value };
}

/** A full turn for a 0 to 1 value. */
export function turn(value: Animated.Value, reverse = false) {
  return value.interpolate({ inputRange: [0, 1], outputRange: reverse ? ['360deg', '0deg'] : ['0deg', '360deg'] });
}
