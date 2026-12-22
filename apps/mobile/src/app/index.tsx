import { Redirect } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { BootScreen } from '@/components/BootScreen';
import { useAuth } from '@/hooks/useAuth';
import { useSession } from '@/hooks/useSession';
import { color, space } from '@/theme';
import { Button, Txt } from '@/ui';

/** Decides where a visitor belongs: sign-in, team set-up or the club. */
export default function Gate() {
  const { token, isAdmin, setSession } = useAuth();
  const session = useSession();

  if (!token) return <Redirect href="/login" />;
  if (isAdmin) return <Redirect href="/admin" />;
  if (session.isPending) return <BootScreen />;

  if (session.isError) {
    return (
      <View style={styles.page}>
        <Txt variant="h2">Chưa vào được câu lạc bộ</Txt>
        <Txt tone="ash">{session.error.message}</Txt>
        <View style={styles.actions}>
          <Button label="Thử lại" onPress={() => session.refetch()} loading={session.isRefetching} />
          <Button label="Đăng xuất" variant="quiet" onPress={() => setSession(null)} />
        </View>
      </View>
    );
  }

  if (!session.data?.team) return <Redirect href="/team-setup" />;
  return <Redirect href="/home" />;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.black, justifyContent: 'center', padding: space.xxl, gap: space.md },
  actions: { flexDirection: 'row', gap: space.md, marginTop: space.md },
});
