import { StyleSheet, View } from 'react-native';
import { HubCounters } from '@/features/hub/HubParts';
import { useT } from '@/i18n';
import { useTeam } from '@/hooks/useTeam';
import { color, space } from '@/theme';
import { Enter, IconButton, Slab, Txt } from '@/ui';

export const PLATE_HEADER_HEIGHT = 72;

/** Head of the screens with the stadium behind them: the title on a leaning plate, what the club owns beside it. */
export function PlateHeader({ title, backLabel, onBack }: { title: string; backLabel?: string; onBack?: () => void }) {
  const t = useT();
  const team = useTeam();
  return (
    <View style={styles.header}>
      <Enter from="left">
        <Slab shape="leanRight" fill={color.panel} stroke={color.line} style={styles.title}>
          {onBack ? (
            <IconButton icon="chevron-left" size={30} label={backLabel ?? t('common.back')} onPress={onBack} style={styles.back} />
          ) : null}
          <Txt variant="h2" accessibilityRole="header">
            {title}
          </Txt>
        </Slab>
      </Enter>
      <HubCounters team={team} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingRight: space.md,
    height: PLATE_HEADER_HEIGHT,
  },
  title: { flexDirection: 'row', alignItems: 'center', minHeight: 50, paddingLeft: space.lg, paddingRight: space.xxl },
  back: { marginLeft: -space.md },
});
