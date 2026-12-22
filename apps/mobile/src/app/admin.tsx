import { Redirect } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useAuth } from '@/hooks/useAuth';
import { color, space } from '@/theme';
import { Button, Txt } from '@/ui';

/** The back office lives on the web. An admin account has nothing to do here. */
export default function AdminNotice() {
  const { token, isAdmin, setSession } = useAuth();

  if (!token || !isAdmin) return <Redirect href="/" />;

  return (
    <View style={styles.page}>
      <Txt variant="h2">Tài khoản quản trị</Txt>
      <Txt tone="ash">
        Trang quản trị chỉ có trên bản web. Đăng xuất rồi đăng nhập bằng tài khoản huấn luyện viên để chơi trên điện
        thoại.
      </Txt>
      <Button label="Đăng xuất" onPress={() => setSession(null)} style={styles.action} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.paper, justifyContent: 'center', padding: space.xxl, gap: space.md },
  action: { marginTop: space.md },
});
