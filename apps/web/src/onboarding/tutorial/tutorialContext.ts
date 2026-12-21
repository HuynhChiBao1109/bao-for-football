import { createContext, useContext } from 'react';

/** logic.md 1.9 TU4: what the rest of the app needs to know about the tour. */
export type TutorialContextValue = {
  /** The prologue or the tour is running for this account. */
  active: boolean;
  /** The live match must not kick off yet (the tour is explaining the screen). */
  holdKickoff: boolean;
};

export const TutorialContext = createContext<TutorialContextValue>({
  active: false,
  holdKickoff: false,
});

/** True while the prologue or the tour runs (e.g. no daily-login popup on its own). */
export function useTutorialActive() {
  return useContext(TutorialContext).active;
}

export function useTutorialHoldKickoff() {
  return useContext(TutorialContext).holdKickoff;
}
