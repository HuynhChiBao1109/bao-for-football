import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useT } from '@/i18n';
import { space } from '@/theme';
import { Button, Icon, Screen, ScreenHeader, Txt } from '@/ui';
import { ScreenMark } from './parts';

/** PvP is not built yet. Say so, and point at what can be played today. */
export function PvpScreen() {
  const t = useT();
  const router = useRouter();

  return (
    <Screen header={<ScreenHeader title="PvP" tutBack="club-modal-close" />} contentStyle={styles.page}>
      {/* On the web PvP opens in the same hub popup as the other modes. */}
      <ScreenMark id="club-modal" />
      <Icon name="sword-cross" size={40} tone="smoke" />
      <Txt variant="h2" accessibilityRole="header">
        {t('modes.pvpTitle')}
      </Txt>
      <Txt variant="body" tone="ash">
        {t('modes.pvpBody')}
      </Txt>
      <View style={styles.actions}>
        <Button label={t('modes.openStory')} onPress={() => router.replace('/story')} />
        <Button label={t('modes.openTour')} variant="quiet" onPress={() => router.replace('/tour')} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { paddingTop: space.xl, gap: space.md },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, marginTop: space.sm },
});
