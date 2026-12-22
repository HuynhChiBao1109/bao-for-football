import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { StoryDialogue } from '@/components/StoryDialogue';
import { useT } from '@/i18n';
import {
  CLOSING_FINAL_LABEL,
  CLOSING_STEPS,
  ONBOARDING_TITLE,
  OPENING_FINAL_LABEL,
  OPENING_STEPS,
} from '@/onboarding/onboardingScript';
import { color } from '@/theme';
import { OnboardingPlay } from './OnboardingPlay';

type Stage = 'opening' | 'play' | 'closing';

/**
 * logic.md 1.9: the new-account opening "Tiến đến đỉnh cao": dialogue, the
 * scripted last attack at 90:00, closing lines, then the team set-up.
 * "Bỏ qua" (or the Android back button during the play) ends it at once;
 * `onFinish` runs either way.
 *
 * Fills its parent with white: give it the whole screen.
 */
export function OnboardingCinematic({ onFinish }: { onFinish: () => void }) {
  const t = useT();
  const [stage, setStage] = useState<Stage>('opening');

  return (
    <View style={styles.screen}>
      {stage === 'opening' ? (
        <StoryDialogue
          key="opening"
          steps={OPENING_STEPS}
          title={t(ONBOARDING_TITLE)}
          finalLabel={t(OPENING_FINAL_LABEL)}
          onDone={() => setStage('play')}
          onSkip={onFinish}
        />
      ) : stage === 'play' ? (
        <OnboardingPlay onDone={() => setStage('closing')} onSkip={onFinish} />
      ) : (
        <StoryDialogue
          key="closing"
          steps={CLOSING_STEPS}
          title={t(ONBOARDING_TITLE)}
          finalLabel={t(CLOSING_FINAL_LABEL)}
          onDone={onFinish}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.paper },
});
