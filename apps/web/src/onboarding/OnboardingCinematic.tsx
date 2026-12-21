import { useState } from 'react';
import { StoryDialogue } from '../components/modes/StoryDialogue';
import { OnboardingPlay } from './OnboardingPlay';
import {
  CLOSING_FINAL_LABEL,
  CLOSING_STEPS,
  ONBOARDING_TITLE,
  OPENING_FINAL_LABEL,
  OPENING_STEPS,
} from './onboardingScript';

type Stage = 'opening' | 'play' | 'closing';

/**
 * logic.md 1.9: the new-account opening "Tiến đến đỉnh cao": dialogue, the
 * scripted last attack at 90:00, closing lines, then the team set-up.
 * "Bỏ qua" (or Escape) anywhere ends it at once; `onFinish` runs either way.
 */
export function OnboardingCinematic({ onFinish }: { onFinish: () => void }) {
  const [stage, setStage] = useState<Stage>('opening');

  if (stage === 'opening') {
    return (
      <StoryDialogue
        key="opening"
        steps={OPENING_STEPS}
        title={ONBOARDING_TITLE}
        finalLabel={OPENING_FINAL_LABEL}
        onDone={() => setStage('play')}
        onSkip={onFinish}
      />
    );
  }

  if (stage === 'play') {
    return <OnboardingPlay onDone={() => setStage('closing')} onSkip={onFinish} />;
  }

  return (
    <StoryDialogue
      key="closing"
      steps={CLOSING_STEPS}
      title={ONBOARDING_TITLE}
      finalLabel={CLOSING_FINAL_LABEL}
      onDone={onFinish}
    />
  );
}
