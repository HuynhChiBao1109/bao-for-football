import { StyleSheet, View } from 'react-native';
import { DEFAULT_COUNTRY_SOURCE, resolveCountryImage } from '@/lib/referenceImage';
import { GameImage, Txt } from '@/ui';

/** One figure of the summary strip on the tour and story screens. */
export function ModeStat({ label, value, tone }: { label: string; value: string; tone?: 'gold' }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={styles.stat}>
      <Txt variant="micro" tone="ash" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
        {label}
      </Txt>
      <Txt
        variant="figure"
        tone={tone === 'gold' ? 'goldInk' : 'ink'}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
      >
        {value}
      </Txt>
    </View>
  );
}

/**
 * A country flag. It is decoration: the country's name is always printed next
 * to it, so `name` is not read out a second time.
 */
export function Flag({ slug, large }: { slug: string; name: string; large?: boolean }) {
  const height = large ? 30 : 22;
  return (
    <GameImage
      source={resolveCountryImage({ slug })}
      fallback={DEFAULT_COUNTRY_SOURCE}
      size={height}
      width={Math.round(height * 1.5)}
    />
  );
}

const styles = StyleSheet.create({
  stat: { flex: 1, gap: 2 },
});
