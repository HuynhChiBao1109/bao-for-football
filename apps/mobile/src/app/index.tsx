import { Redirect } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { BootScreen } from '@/components/BootScreen';
import { useAuth } from '@/hooks/useAuth';
import { useSession } from '@/hooks/useSession';
import { useT } from '@/i18n';
import { color, space } from '@/theme';
import { Button, Txt } from '@/ui';

/** Decides where a visitor belongs: sign-in, team set-up or the club. */
export default function Gate() {
  const { token, isAdmin, setSession } = useAuth();
  const session = useSession();
  const t = useT();

  if (!token) return <Redirect href="/login" />;
  if (isAdmin) return <Redirect href="/admin" />;
  if (session.isPending) return <BootScreen />;

  if (session.isError) {
    return (
      <View style={styles.page}>
        <Txt variant="h2">{t('common.gateErrorTitle')}</Txt>
        <Txt tone="ash">{session.error.message}</Txt>
        <View style={styles.actions}>
          <Button label={t('common.retry')} onPress={() => session.refetch()} loading={session.isRefetching} />
          <Button label={t('common.signOut')} variant="quiet" onPress={() => setSession(null)} />
        </View>
      </View>
    );
  }

  if (!session.data?.team) return <Redirect href="/team-setup" />;
  return <Redirect href="/home" />;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.paper, justifyContent: 'center', padding: space.xxl, gap: space.md },
  actions: { flexDirection: 'row', gap: space.md, marginTop: space.md },
});
