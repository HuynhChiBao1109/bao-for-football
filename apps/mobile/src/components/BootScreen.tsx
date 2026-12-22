import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { color, space } from '@/theme';
import { Txt } from '@/ui';
import { Emblem } from './Emblem';

/** Shown while the session is being checked. */
export function BootScreen({ label = 'Đang vào sân…' }: { label?: string }) {
  return (
    <View style={styles.page}>
      <Emblem size={112} card={color.red} hole={color.black} />
      <ActivityIndicator color={color.red} />
      <Txt variant="small" tone="ash">
        {label}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.black, alignItems: 'center', justifyContent: 'center', gap: space.lg },
});
