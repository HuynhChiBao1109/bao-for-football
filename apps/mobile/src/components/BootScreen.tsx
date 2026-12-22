import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useT } from '@/i18n';
import { color, space } from '@/theme';
import { Txt } from '@/ui';
import { BrandMark } from './Brand';

/** Shown while the session is being checked. */
export function BootScreen({ label }: { label?: string }) {
  const t = useT();
  return (
    <View style={styles.page}>
      <BrandMark height={76} style={styles.mark} />
      <ActivityIndicator color={color.cyanInk} />
      <Txt variant="small" tone="ash">
        {label ?? t('common.bootLabel')}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.paper, alignItems: 'center', justifyContent: 'center', gap: space.lg },
  mark: { alignSelf: 'center' },
});
