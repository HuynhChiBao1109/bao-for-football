import { Redirect, useRouter } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Emblem } from '@/components/Emblem';
import { useAuth } from '@/hooks/useAuth';
import { useLoginMutation, useRegisterMutation } from '@/hooks/useAuthMutations';
import { DEFAULT_API_BASE_URL, getApiBaseUrl, getServerOverride, setServerOverride } from '@/lib/config';
import { color, MAX_WIDTH, space } from '@/theme';
import { Button, Field, hapticSuccess, Notice, Segmented, Sheet, Slab, Txt } from '@/ui';

type Mode = 'login' | 'register';

const MODES: { value: Mode; label: string }[] = [
  { value: 'login', label: 'Đăng nhập' },
  { value: 'register', label: 'Tạo tài khoản' },
];

function hostOf(url: string) {
  return url.replace(/^https?:\/\//i, '');
}

export function LoginScreen() {
  const { token, setSession } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<Mode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [serverOpen, setServerOpen] = useState(false);
  const [serverDraft, setServerDraft] = useState(getServerOverride());
  const [server, setServer] = useState(getApiBaseUrl());
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const confirmRef = useRef<ComponentRef<typeof TextInput>>(null);
  const login = useLoginMutation();
  const register = useRegisterMutation();
  const busy = login.isPending || register.isPending;

  if (token) return <Redirect href="/" />;

  function switchMode(next: Mode) {
    setMode(next);
    setMessage('');
    setError('');
  }

  async function submitLogin() {
    setError('');
    setMessage('');
    if (!username.trim() || !password) {
      setError('Nhập tên đăng nhập và mật khẩu.');
      return;
    }
    try {
      const data = await login.mutateAsync({ username: username.trim(), password });
      hapticSuccess();
      setSession({ token: data.token, user: data.user });
      router.replace('/');
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function submitRegister() {
    setError('');
    setMessage('');
    if (!username.trim() || !password) {
      setError('Nhập tên đăng nhập và mật khẩu.');
      return;
    }
    if (password !== confirm) {
      setError('Mật khẩu nhập lại không khớp.');
      return;
    }
    try {
      await register.mutateAsync({ username: username.trim(), password });
      setMode('login');
      setPassword('');
      setConfirm('');
      setMessage('Đã tạo tài khoản. Nhập mật khẩu để đăng nhập.');
    } catch (err) {
      setError((err as Error).message);
    }
  }

  function saveServer(value: string) {
    setServerOverride(value);
    setServerDraft(getServerOverride());
    setServer(getApiBaseUrl());
    setServerOpen(false);
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.page}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + space.xl }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.column}>
          <Slab shape="drop" drop={44} fill={color.red} style={[styles.hero, { paddingTop: insets.top + space.xxl }]}>
            <View style={styles.emblem}>
              <Emblem size={168} />
            </View>
            <Txt variant="hero" tone="black" accessibilityRole="header">
              REDLOCK
            </Txt>
            <Txt variant="bodyStrong" tone="black" style={styles.pitch}>
              Một đội bóng, một chiếc ghế huấn luyện viên. Đội hình, chiến thuật và từng trận đấu là của bạn.
            </Txt>
          </Slab>

          <View style={styles.form}>
            <Segmented options={MODES} value={mode} onChange={switchMode} />

            <Field
              label="Tên đăng nhập"
              value={username}
              onChangeText={setUsername}
              autoComplete="username"
              textContentType="username"
              returnKeyType="next"
              onSubmitEditing={() => passwordRef.current?.focus()}
              editable={!busy}
            />
            <Field
              ref={passwordRef}
              label="Mật khẩu"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              textContentType={mode === 'login' ? 'password' : 'newPassword'}
              returnKeyType={mode === 'login' ? 'go' : 'next'}
              onSubmitEditing={() => (mode === 'login' ? submitLogin() : confirmRef.current?.focus())}
              editable={!busy}
            />
            {mode === 'register' ? (
              <Field
                ref={confirmRef}
                label="Nhập lại mật khẩu"
                value={confirm}
                onChangeText={setConfirm}
                secureTextEntry
                autoComplete="new-password"
                textContentType="newPassword"
                returnKeyType="go"
                onSubmitEditing={submitRegister}
                editable={!busy}
              />
            ) : null}

            {message ? <Notice tone="ok">{message}</Notice> : null}
            {error ? <Notice tone="error">{error}</Notice> : null}

            <Button
              label={mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}
              size="lg"
              full
              loading={busy}
              onPress={mode === 'login' ? submitLogin : submitRegister}
            />

            {__DEV__ ? (
              <Pressable accessibilityRole="button" onPress={() => setServerOpen(true)} style={styles.server}>
                <Txt variant="small" tone="smoke">
                  Máy chủ: {hostOf(server)}
                </Txt>
                <Txt variant="smallStrong" tone="ash">
                  Đổi
                </Txt>
              </Pressable>
            ) : null}
          </View>
        </View>
      </ScrollView>

      <Sheet
        visible={serverOpen}
        onClose={() => setServerOpen(false)}
        title="Máy chủ trò chơi"
        hint="Chỉ có ở bản phát triển. Để trống để dùng địa chỉ mặc định."
        footer={
          <View style={styles.sheetActions}>
            <Button label="Dùng mặc định" variant="quiet" onPress={() => saveServer('')} />
            <Button label="Lưu địa chỉ" onPress={() => saveServer(serverDraft)} />
          </View>
        }
      >
        <Field
          label="Địa chỉ API"
          value={serverDraft}
          onChangeText={setServerDraft}
          placeholder={DEFAULT_API_BASE_URL}
          keyboardType="url"
          hint="Ví dụ http://192.168.1.10:3002 khi chạy máy chủ trên máy tính cùng mạng Wi-Fi."
        />
      </Sheet>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.black },
  scroll: { flexGrow: 1, alignItems: 'center' },
  column: { width: '100%', maxWidth: MAX_WIDTH },
  hero: { paddingHorizontal: space.xl, paddingBottom: 76, overflow: 'hidden' },
  emblem: { position: 'absolute', right: -26, bottom: 18, opacity: 0.9 },
  pitch: { maxWidth: 250, marginTop: space.xs },
  form: { paddingHorizontal: space.xl, paddingTop: space.lg, gap: space.lg },
  server: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44 },
  sheetActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: space.md },
});
