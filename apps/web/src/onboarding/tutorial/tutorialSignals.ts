/**
 * logic.md 1.9 TU3: one-off events the tutorial waits for that leave nothing
 * on screen to look at (e.g. "the lineup was saved with Loki in it"). The
 * component that knows says so; the tutorial listens. No-op when no tutorial
 * runs.
 */
export type TutorialSignal = 'lineup-saved-with-loki';

const EVENT_NAME = 'redlock-tutorial-signal';

export function emitTutorialSignal(signal: TutorialSignal) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<TutorialSignal>(EVENT_NAME, { detail: signal }));
}

export function listenTutorialSignals(onSignal: (signal: TutorialSignal) => void) {
  const handler = (event: Event) => onSignal((event as CustomEvent<TutorialSignal>).detail);
  window.addEventListener(EVENT_NAME, handler);
  return () => window.removeEventListener(EVENT_NAME, handler);
}
