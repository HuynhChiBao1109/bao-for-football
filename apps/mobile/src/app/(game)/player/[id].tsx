import { useLocalSearchParams } from 'expo-router';
import { PlayerDetailScreen } from '@/features/players/PlayerDetailScreen';

/** `id` is the userPlayerId of an owned card. */
export default function PlayerRoute() {
  const { id } = useLocalSearchParams<{ id?: string | string[] }>();
  return <PlayerDetailScreen userPlayerId={String((Array.isArray(id) ? id[0] : id) ?? '')} />;
}
