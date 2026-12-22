import type { ReactNode } from 'react';
import { TutorialContext } from './tutorialContext';

/** Placeholder: replaced by the guided tour. */
export function TutorialProvider({ children }: { children: ReactNode }) {
  return <TutorialContext.Provider value={{ active: false, holdKickoff: false }}>{children}</TutorialContext.Provider>;
}
