import { Redirect } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useAuth } from '@/hooks/useAuth';
import { useT } from '@/i18n';
import { color, space } from '@/theme';
import { Button, Txt } from '@/ui';

/** The back office lives on the web. An admin account has nothing to do here. */
export default function AdminNotice() {
  const { token, isAdmin, setSession } = useAuth();
  const t = useT();

  if (!token || !isAdmin) return <Redirect href="/" />;

  return (
    <View style={styles.page}>
      <Txt variant="h2">{t('common.adminTitle')}</Txt>
      <Txt tone="ash">{t('common.adminBody')}</Txt>
      <Button label={t('common.signOut')} onPress={() => setSession(null)} style={styles.action} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.paper, justifyContent: 'center', padding: space.xxl, gap: space.md },
  action: { marginTop: space.md },
});
