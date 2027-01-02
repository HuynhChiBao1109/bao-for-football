import { Redirect, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Wordmark } from '@/components/Brand';
import { LanguageToggle } from '@/features/settings/LanguageToggle';
import { useAuth } from '@/hooks/useAuth';
import { useLoginMutation, useRegisterMutation } from '@/hooks/useAuthMutations';
import { useLanguage, useT } from '@/i18n';
import { BRAND_FULL_NAME } from '@/lib/brand';
import { DEFAULT_API_BASE_URL, getApiBaseUrl, getServerOverride, setServerOverride } from '@/lib/config';
import { uiArt } from '@/lib/uiArt';
import { color, MAX_WIDTH, space } from '@/theme';
import { Button, Enter, Field, hapticSuccess, Notice, Segmented, Sheet, Slab, Txt } from '@/ui';

type Mode = 'login' | 'register';

function hostOf(url: string) {
  return url.replace(/^https?:\/\//i, '');
}

export function LoginScreen() {
  const { token, setSession } = useAuth();
  const router = useRouter();
  const t = useT();
  const language = useLanguage();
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
  const modes = useMemo<{ value: Mode; label: string }[]>(
    () => [
      { value: 'login', label: t('auth.signIn') },
      { value: 'register', label: t('auth.createAccount') },
    ],
    [t],
  );

  // A notice is written in the language of its moment: after a switch it would be the wrong one.
  useEffect(() => {
    setMessage('');
    setError('');
  }, [language]);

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
      setError(t('auth.errorMissing'));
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
      setError(t('auth.errorMissing'));
      return;
    }
    if (password !== confirm) {
      setError(t('auth.errorPasswordMismatch'));
      return;
    }
    try {
      await register.mutateAsync({ username: username.trim(), password });
      setMode('login');
      setPassword('');
      setConfirm('');
      setMessage(t('auth.accountCreated'));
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
    <KeyboardAvoidingView behavior="padding" style={styles.page}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + space.xl }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.column}>
          <Slab shape="drop" drop={44} speed art={uiArt('login-hero')} fill={color.blue} style={[styles.hero, { paddingTop: insets.top + space.xl }]}>
            <Enter from="left">
              <Wordmark size={132} />
            </Enter>
            <Txt variant="h3" accessibilityRole="header">
              {BRAND_FULL_NAME}
            </Txt>
            <Txt variant="bodyStrong" style={styles.pitch}>
              {t('auth.pitch')}
            </Txt>
            {/* Last, so it lies above the wordmark's line box and takes the touch. */}
            <LanguageToggle style={[styles.language, { top: insets.top }]} />
          </Slab>

          <View style={styles.form}>
            <Segmented options={modes} value={mode} onChange={switchMode} />

            <Field
              label={t('auth.username')}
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
              label={t('auth.password')}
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
                label={t('auth.passwordAgain')}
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
              label={mode === 'login' ? t('auth.signIn') : t('auth.createAccount')}
              size="lg"
              full
              loading={busy}
              onPress={mode === 'login' ? submitLogin : submitRegister}
            />

            {__DEV__ ? (
              <Pressable accessibilityRole="button" onPress={() => setServerOpen(true)} style={styles.server}>
                <Txt variant="small" tone="smoke">
                  {t('auth.serverLine', { host: hostOf(server) })}
                </Txt>
                <Txt variant="smallStrong" tone="ash">
                  {t('auth.serverChange')}
                </Txt>
              </Pressable>
            ) : null}
          </View>
        </View>
      </ScrollView>

      <Sheet
        visible={serverOpen}
        onClose={() => setServerOpen(false)}
        title={t('auth.serverTitle')}
        hint={t('auth.serverHint')}
        footer={
          <View style={styles.sheetActions}>
            <Button label={t('auth.serverUseDefault')} variant="quiet" onPress={() => saveServer('')} />
            <Button label={t('auth.serverSave')} onPress={() => saveServer(serverDraft)} />
          </View>
        }
      >
        <Field
          label={t('auth.serverAddress')}
          value={serverDraft}
          onChangeText={setServerDraft}
          placeholder={DEFAULT_API_BASE_URL}
          keyboardType="url"
          hint={t('auth.serverAddressHint')}
        />
      </Sheet>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.paper },
  scroll: { flexGrow: 1, alignItems: 'center' },
  column: { width: '100%', maxWidth: MAX_WIDTH },
  hero: { paddingHorizontal: space.xl, paddingBottom: 76, overflow: 'hidden' },
  pitch: { maxWidth: 300, marginTop: space.sm },
  language: { position: 'absolute', right: space.md },
  form: { paddingHorizontal: space.xl, paddingTop: space.lg, gap: space.lg },
  server: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44 },
  sheetActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: space.md },
});
