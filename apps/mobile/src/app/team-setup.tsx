import { Redirect } from 'expo-router';
import { BootScreen } from '@/components/BootScreen';
import { TeamSetupScreen } from '@/features/onboarding/TeamSetupScreen';
import { useAuth } from '@/hooks/useAuth';
import { useSession } from '@/hooks/useSession';

/** Creating the club: only for a signed-in manager who has none yet. */
export default function TeamSetupRoute() {
  const { token, isAdmin } = useAuth();
  const session = useSession();

  if (!token) return <Redirect href="/login" />;
  // An admin account has no club on the phone; the gate shows it where to go.
  if (isAdmin) return <Redirect href="/" />;
  if (session.isPending) return <BootScreen />;
  // The club exists already, or the session could not be read (the gate says so and offers a retry).
  if (!session.data || session.data.team) return <Redirect href="/" />;

  return <TeamSetupScreen />;
}
