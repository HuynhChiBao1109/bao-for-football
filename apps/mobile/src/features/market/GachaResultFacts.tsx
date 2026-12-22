import { StyleSheet, View } from 'react-native';
import { formatMoney } from '@/lib/playerProgress';
import { color, space, type ColorName } from '@/theme';
import type { GachaResult } from '@/types';
import { Txt } from '@/ui';
import { seasonLabel } from './marketFormat';

/** What one roll gave and cost, as plain rows. */
export function GachaResultFacts({ result }: { result: GachaResult }) {
  const rows: { label: string; value: string; tone?: ColorName }[] = [
    { label: 'Loại thẻ', value: seasonLabel(result.season) },
    { label: 'Đặc biệt', value: result.isSpecial ? 'Có' : 'Không', tone: result.isSpecial ? 'gold' : 'chalk' },
    { label: 'Pity kích hoạt', value: result.isPityTriggered ? 'Có' : 'Chưa' },
    { label: 'Tổng lượt quay', value: String(result.totalRolls) },
    { label: 'Sắp đến lượt đảm bảo', value: result.nextRollGuaranteedHint ? 'Có' : 'Không' },
    { label: 'Chi phí', value: formatMoney(Number(result.costDeducted ?? 0)), tone: 'gold' },
  ];

  return (
    <View>
      {rows.map((row) => (
        <View key={row.label} accessible accessibilityLabel={`${row.label}: ${row.value}`} style={styles.row}>
          <Txt variant="small" tone="ash" style={styles.label}>
            {row.label}
          </Txt>
          <Txt variant="bodyStrong" tone={row.tone ?? 'chalk'}>
            {row.value}
          </Txt>
        </View>
      ))}
      <Txt variant="micro" tone="smoke" style={styles.trace}>
        Banner {result.bannerCode}, mã cầu thủ {result.playerId}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 34,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  label: { flex: 1 },
  trace: { paddingTop: space.sm, borderTopWidth: 1, borderTopColor: color.line },
});
