import { useLocalSearchParams } from 'expo-router';
import { MarketScreen } from '@/features/market/MarketScreen';

/** `/market?tab=gacha` or `/market?tab=shop`. */
export default function MarketRoute() {
  const { tab } = useLocalSearchParams<{ tab?: string | string[] }>();
  const asked = Array.isArray(tab) ? tab[0] : tab;
  return <MarketScreen requestedTab={asked === 'shop' || asked === 'gacha' ? asked : null} />;
}
