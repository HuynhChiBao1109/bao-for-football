import { useLocalSearchParams } from 'expo-router';
import { MatchScreen } from '@/match/MatchScreen';

export default function MatchRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const matchId = Array.isArray(id) ? id[0] : id;

  // A new match is a new screen: nothing of the last one carries over.
  return <MatchScreen key={matchId} matchId={matchId} />;
}
