import { StyleSheet, View } from 'react-native';
import { formatMoney, useT } from '@/i18n';
import { color, space, type ColorName } from '@/theme';
import type { GachaResult } from '@/types';
import { Txt } from '@/ui';
import { seasonLabel } from './marketFormat';

/**
 * What one roll gave and cost, as plain rows. `onInk`: on the ink stage of the reveal, not on the white page.
 * `bannerName` is what the player knows the banner as; without it the last line falls back to the banner code.
 */
export function GachaResultFacts({
  result,
  bannerName,
  onInk = false,
}: {
  result: GachaResult;
  bannerName?: string | null;
  onInk?: boolean;
}) {
  const t = useT();
  const figure: ColorName = onInk ? 'white' : 'ink';
  const money: ColorName = onInk ? 'gold' : 'goldInk';
  const rule = onInk ? styles.ruleOnInk : null;
  const yes = t('common.yes');
  const no = t('common.no');
  const rows: { label: string; value: string; tone?: ColorName }[] = [
    { label: t('market.factCardType'), value: seasonLabel(result.season) },
    { label: t('market.special'), value: result.isSpecial ? yes : no, tone: result.isSpecial ? money : figure },
    { label: t('market.factPityTriggered'), value: result.isPityTriggered ? yes : t('market.factNotYet') },
    { label: t('market.totalSpins'), value: String(result.totalRolls) },
    { label: t('market.factGuaranteedSoon'), value: result.nextRollGuaranteedHint ? yes : no },
    { label: t('market.factCost'), value: formatMoney(Number(result.costDeducted ?? 0)), tone: money },
  ];

  return (
    <View>
      {rows.map((row) => (
        <View key={row.label} accessible accessibilityLabel={`${row.label}: ${row.value}`} style={[styles.row, rule]}>
          <Txt variant="small" tone={onInk ? 'frost' : 'ash'} style={styles.label}>
            {row.label}
          </Txt>
          <Txt variant="bodyStrong" tone={row.tone ?? figure}>
            {row.value}
          </Txt>
        </View>
      ))}
      <Txt variant="micro" tone={onInk ? 'frost' : 'smoke'} style={[styles.trace, rule]}>
        {t('market.resultTrace', { banner: bannerName || result.bannerCode, playerId: result.playerId })}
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
  // A hairline on ink: as quiet there as `line` is on white.
  ruleOnInk: { borderTopColor: color.inkDown },
});
