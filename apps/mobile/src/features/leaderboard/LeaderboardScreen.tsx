import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { LineupPitch, type PitchToken } from '@/components/LineupPitch';
import { shortName } from '@/features/squad/lineupRules';
import { useLeaderboard } from '@/hooks/useLeaderboard';
import { formatNumber, useT } from '@/i18n';
import { displayPosition, formationSlotsOf, normalizeFieldCoordinate } from '@/lib/formations';
import { DEFAULT_CLUB_SOURCE, resolveMedia } from '@/lib/referenceImage';
import { color, MAX_WIDTH, space } from '@/theme';
import type { LeaderboardRow } from '@/types';
import { EmptyState, GameImage, hapticTap, Icon, Loading, Screen, ScreenHeader, Sheet, Slab, Txt } from '@/ui';

function TeamRow({ row, onOpen }: { row: LeaderboardRow; onOpen: (row: LeaderboardRow) => void }) {
  const t = useT();
  const overall = formatNumber(row.overall);
  const facts = row.managerName
    ? t('leaderboard.coachAndFormation', { name: row.managerName, formation: row.formation })
    : t('leaderboard.formationOnly', { formation: row.formation });

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('leaderboard.rowA11y', { rank: row.rank, team: row.teamName, overall })}
      accessibilityHint={t('leaderboard.rowHintA11y')}
      onPress={() => {
        hapticTap();
        onOpen(row);
      }}
      style={({ pressed }) => [styles.row, pressed ? styles.rowPressed : null]}
    >
      <Txt variant="figure" tone={row.rank <= 3 ? 'ink' : 'ash'} style={styles.rank}>
        {row.rank}
      </Txt>
      <GameImage source={resolveMedia(row.imgUrl)} fallback={DEFAULT_CLUB_SOURCE} size={40} />
      <View style={styles.who}>
        <Txt variant="title" numberOfLines={1}>
          {row.teamName}
        </Txt>
        <Txt variant="small" tone="ash" numberOfLines={1}>
          {facts}
        </Txt>
        {row.mine ? (
          <Txt variant="smallStrong" tone="cyanInk">
            {t('leaderboard.yours')}
          </Txt>
        ) : null}
      </View>
      <Txt variant="figure">{overall}</Txt>
      <Icon name="chevron-right" size={20} tone="smoke" />
    </Pressable>
  );
}

/** logic.md 1.10: the ten best starting lineups, and the caller's own place. */
export function LeaderboardScreen() {
  const t = useT();
  const { width } = useWindowDimensions();
  const board = useLeaderboard();
  const [opened, setOpened] = useState<LeaderboardRow | null>(null);
  const [open, setOpen] = useState(false);

  const tokens = useMemo<PitchToken[]>(() => {
    if (!opened) return [];
    const slots = new Map(formationSlotsOf(opened.formation).map((slot) => [slot.slotId, slot]));
    return opened.lineup.map((player) => {
      const slot = slots.get(player.slotId);
      const position = displayPosition(player.position) || slot?.label || '';
      return {
        slotId: player.slotId,
        label: position,
        x: normalizeFieldCoordinate(player.x, slot?.x ?? 50),
        y: normalizeFieldCoordinate(player.y, slot?.y ?? 50),
        name: shortName(player.name),
        number: player.shirtNumber,
        accessibilityLabel: t('leaderboard.playerA11y', { position, name: player.name, overall: player.overall }),
      };
    });
  }, [opened, t]);

  const header = <ScreenHeader title={t('leaderboard.title')} hint={t('leaderboard.hint')} />;

  if (!board.data) {
    return (
      <Screen header={header}>
        {board.isError ? (
          <EmptyState
            title={t('leaderboard.loadFailed')}
            hint={t('common.errorThenReload', { message: board.error.message })}
            actionLabel={t('common.reload')}
            onAction={() => void board.refetch()}
          />
        ) : (
          <Loading label={t('leaderboard.loading')} />
        )}
      </Screen>
    );
  }

  const { top, me, total } = board.data;

  return (
    <Screen bleed header={header}>
      <Slab shape="drop" drop={20} speed fill={color.blue} style={styles.mine}>
        <Txt variant="h2" tone="ink">
          {me ? t('leaderboard.myRank', { rank: me.rank, total }) : t('leaderboard.noRank')}
        </Txt>
        <Txt variant="body" tone="ink">
          {me ? t('leaderboard.myOverall', { overall: formatNumber(me.overall) }) : t('leaderboard.noRankHint')}
        </Txt>
      </Slab>
      {top.length === 0 ? (
        <EmptyState title={t('leaderboard.emptyTitle')} hint={t('leaderboard.emptyHint')} />
      ) : (
        top.map((row) => (
          <TeamRow
            key={row.teamId}
            row={row}
            onOpen={(next) => {
              setOpened(next);
              setOpen(true);
            }}
          />
        ))
      )}
      <Sheet
        visible={open}
        onClose={() => setOpen(false)}
        title={opened?.teamName ?? ''}
        hint={
          opened
            ? t('leaderboard.sheetHint', {
                rank: opened.rank,
                formation: opened.formation,
                overall: formatNumber(opened.overall),
              })
            : undefined
        }
      >
        <LineupPitch tokens={tokens} height={Math.round(Math.min(width, MAX_WIDTH) * 1.1)} />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  mine: { paddingHorizontal: space.xl, paddingTop: space.lg, paddingBottom: 40, gap: space.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 68,
    paddingHorizontal: space.xl,
    paddingVertical: space.sm,
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  rowPressed: { backgroundColor: color.mist },
  rank: { width: 30 },
  who: { flex: 1, gap: 2 },
});
