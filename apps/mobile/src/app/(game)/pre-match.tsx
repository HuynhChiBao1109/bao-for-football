import { useLocalSearchParams } from 'expo-router';
import { PreMatchScreen } from '@/features/squad/PreMatchScreen';

const first = (value: string | string[] | undefined) => String((Array.isArray(value) ? value[0] : value) ?? '');

/** A campaign match (Story, Tour) or the match of a league round (logic.md 1.11): one of the two ids. */
export default function PreMatchRoute() {
  const { campaignMatchId, leagueFixtureId } = useLocalSearchParams<{
    campaignMatchId?: string | string[];
    leagueFixtureId?: string | string[];
  }>();
  return <PreMatchScreen campaignMatchId={first(campaignMatchId)} leagueFixtureId={first(leagueFixtureId)} />;
}
