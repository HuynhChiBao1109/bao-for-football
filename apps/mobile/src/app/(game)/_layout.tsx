import { Redirect, Stack } from 'expo-router';
import { BootScreen } from '@/components/BootScreen';
import { useAuth } from '@/hooks/useAuth';
import { useSession } from '@/hooks/useSession';
import { color } from '@/theme';

/** Everything in here needs a signed-in manager who already has a club. */
export default function GameLayout() {
  const { token, isAdmin } = useAuth();
  const session = useSession();

  if (!token) return <Redirect href="/login" />;
  if (isAdmin) return <Redirect href="/admin" />;
  if (session.isPending) return <BootScreen />;
  if (session.isError) return <Redirect href="/" />;
  if (!session.data?.team) return <Redirect href="/team-setup" />;

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        contentStyle: { backgroundColor: color.black },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
      <Stack.Screen name="match/[id]" options={{ animation: 'fade', gestureEnabled: false }} />
    </Stack>
  );
}
