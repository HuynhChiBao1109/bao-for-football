import { useLocalSearchParams } from 'expo-router';
import { PreMatchScreen } from '@/features/squad/PreMatchScreen';

export default function PreMatchRoute() {
  const { campaignMatchId } = useLocalSearchParams<{ campaignMatchId?: string | string[] }>();
  const id = Array.isArray(campaignMatchId) ? campaignMatchId[0] : campaignMatchId;
  return <PreMatchScreen campaignMatchId={String(id ?? '')} />;
}
