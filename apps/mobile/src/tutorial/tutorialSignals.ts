/**
 * logic.md 1.9 TU3: one-off events the tutorial waits for that leave nothing
 * on screen to look at (e.g. "the lineup was saved with Hao Steven in it"). The
 * component that knows says so; the tutorial listens. No-op when no tutorial
 * runs.
 */
export type TutorialSignal = 'lineup-saved-with-day-one' | 'stats-upgraded';

type Listener = (signal: TutorialSignal) => void;

const listeners = new Set<Listener>();

export function emitTutorialSignal(signal: TutorialSignal) {
  listeners.forEach((listener) => listener(signal));
}

export function listenTutorialSignals(onSignal: Listener) {
  listeners.add(onSignal);
  return () => {
    listeners.delete(onSignal);
  };
}
