import { BarlowCondensed_600SemiBold } from '@expo-google-fonts/barlow-condensed/600SemiBold';
import { BarlowCondensed_700Bold_Italic } from '@expo-google-fonts/barlow-condensed/700Bold_Italic';
import { BarlowCondensed_800ExtraBold_Italic } from '@expo-google-fonts/barlow-condensed/800ExtraBold_Italic';
import { BeVietnamPro_400Regular } from '@expo-google-fonts/be-vietnam-pro/400Regular';
import { BeVietnamPro_500Medium } from '@expo-google-fonts/be-vietnam-pro/500Medium';
import { BeVietnamPro_600SemiBold } from '@expo-google-fonts/be-vietnam-pro/600SemiBold';
import { BeVietnamPro_700Bold } from '@expo-google-fonts/be-vietnam-pro/700Bold';
import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from '@/hooks/useAuth';
import { SocketProvider } from '@/hooks/useSocketSession';
import { initLanguage } from '@/i18n';
import { queryClient } from '@/lib/queryClient';
import { hydrateStorage } from '@/lib/storage';
import { color } from '@/theme';
import { TutorialProvider } from '@/tutorial/TutorialProvider';
import { PortalHost, PortalProvider } from '@/ui';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

const NAV_THEME = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: color.paper,
    card: color.paper,
    border: color.line,
    primary: color.cyanInk,
    text: color.ink,
  },
};

function Shell() {
  const { session } = useAuth();

  return (
    <PortalProvider>
      {/* A new account starts a new tour: nothing carries over between users. */}
      <TutorialProvider key={session?.user?.id ?? 'guest'}>
        <Stack
          screenOptions={{
            headerShown: false,
            animation: 'fade',
            contentStyle: { backgroundColor: color.paper },
          }}
        />
        {/* Sheets sit above the screens; the tour draws itself above both. */}
        <PortalHost />
      </TutorialProvider>
    </PortalProvider>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    BarlowCondensed_600SemiBold,
    BarlowCondensed_700Bold_Italic,
    BarlowCondensed_800ExtraBold_Italic,
    BeVietnamPro_400Regular,
    BeVietnamPro_500Medium,
    BeVietnamPro_600SemiBold,
    BeVietnamPro_700Bold,
  });
  const [storageReady, setStorageReady] = useState(false);

  useEffect(() => {
    hydrateStorage().finally(() => {
      // The saved language is known before the first screen renders (logic.md 29.2 LG1).
      initLanguage();
      setStorageReady(true);
    });
  }, []);

  const ready = (fontsLoaded || Boolean(fontError)) && storageReady;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => undefined);
  }, [ready]);

  if (!ready) return null;

  return (
    <ThemeProvider value={NAV_THEME}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <SocketProvider>
            <StatusBar style="light" />
            <Shell />
          </SocketProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
