import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import { memo, useCallback, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PlayerStyleBadge } from '@/components/PlayerStyleBadge';
import { NumberedName } from '@/components/ShirtNumber';
import { useAutoAllocate, usePlayerCards } from '@/hooks/usePlayerCards';
import { useT } from '@/i18n';
import { playerOverall } from '@/lib/lineupRating';
import { DEFAULT_PLAYER_SOURCE } from '@/lib/referenceImage';
import { color, DOCK_HEIGHT, radius, space } from '@/theme';
import { Tut, useTutMark } from '@/tutorial/targets';
import type { UserPlayerCard } from '@/types';
import {
  Button,
  Confirm,
  EmptyState,
  GameImage,
  hapticSuccess,
  hapticTap,
  Icon,
  IconButton,
  Loading,
  Notice,
  Screen,
  ScreenHeader,
  Slab,
  Txt,
} from '@/ui';
import { playerImage, positionLabels, storedPosition } from './playerDisplay';

const ROW_MIN_HEIGHT = 68;

type RosterRowProps = {
  card: UserPlayerCard;
  onOpen: (userPlayerId: number) => void;
  /** The row the guided tour points at: the first player with points to spend. */
  tourTarget: boolean;
};

const RosterRow = memo(function RosterRow({ card, onOpen, tourTarget }: RosterRowProps) {
  // A memoised row shows text, so it follows the language by itself.
  const t = useT();
  const position = positionLabels(card)[0] ?? '—';
  // logic.md 5.8 G1: the same overall as on the lineup screen.
  const total = Math.round(playerOverall(card));
  const points = Number(card.currentPoints ?? 0);
  const facts = { name: card.name, position, total, level: card.level };
  const row = card.shirtNumber
    ? t('players.roster.rowNumberedA11y', { ...facts, number: card.shirtNumber })
    : t('players.roster.rowA11y', facts);

  const content = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={points > 0 ? t('players.roster.rowPointsA11y', { row, count: points }) : row}
      accessibilityHint={t('players.roster.rowHintA11y')}
      onPress={() => {
        hapticTap();
        onOpen(card.userPlayerId);
      }}
      style={({ pressed }) => [styles.row, pressed ? styles.rowPressed : null]}
    >
      <View style={styles.position}>
        <Txt variant="h3" numberOfLines={1}>
          {position}
        </Txt>
        <Txt variant="micro" tone="ash" numberOfLines={1}>
          {t('players.roster.rowLevel', { level: card.level })}
        </Txt>
      </View>
      <GameImage source={playerImage(card)} fallback={DEFAULT_PLAYER_SOURCE} size={44} style={styles.avatar} />
      <View style={styles.who}>
        <NumberedName number={card.shirtNumber} name={card.name} lines={2} />
        <View style={styles.meta}>
          <PlayerStyleBadge style={card.playStyle} position={storedPosition(card)} compact showEmpty />
          {points > 0 ? (
            <Txt variant="smallStrong" tone="ok" numberOfLines={1}>
              {t('players.roster.rowPoints', { count: points })}
            </Txt>
          ) : null}
        </View>
      </View>
      <Txt variant="figure" style={styles.total}>
        {total}
      </Txt>
      <Icon name="chevron-right" size={20} tone="smoke" />
    </Pressable>
  );
  return tourTarget ? <Tut id="roster-upgrade-player">{content}</Tut> : content;
});

/** Tells the guided tour that the squad list is the screen being looked at. */
function RosterMark() {
  useTutMark('players-roster');
  return null;
}

/** logic.md 5.8 G9: every free point of the squad, spread in one go. */
function AutoUpgradeBar({ cards }: { cards: UserPlayerCard[] }) {
  const t = useT();
  const auto = useAutoAllocate();
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const waiting = cards.filter((card) => Number(card.currentPoints ?? 0) > 0);
  const points = waiting.reduce((sum, card) => sum + Number(card.currentPoints), 0);
  if (points <= 0 && !message) return null;

  async function apply() {
    try {
      const done = await auto.mutateAsync();
      hapticSuccess();
      setMessage({ tone: 'ok', text: t('players.roster.autoDone', { count: done.points, players: done.players }) });
    } catch (cause) {
      setMessage({ tone: 'error', text: (cause as Error).message });
    } finally {
      setAsking(false);
    }
  }

  return (
    <View style={styles.auto}>
      {points > 0 ? (
        <View style={styles.autoRow}>
          <Txt variant="small" tone="ash" style={styles.autoText}>
            {t('players.roster.autoSummary', { count: points, players: waiting.length })}
          </Txt>
          <Button label={t('players.roster.autoAll')} variant="quiet" size="sm" onPress={() => setAsking(true)} />
        </View>
      ) : null}
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      <Confirm
        visible={asking}
        title={t('players.roster.autoTitle')}
        message={t('players.roster.autoMessage', { count: points, players: waiting.length })}
        confirmLabel={t('players.roster.autoConfirm')}
        busy={auto.isPending}
        onCancel={() => setAsking(false)}
        onConfirm={() => void apply()}
      />
    </View>
  );
}

/** The squad as a team sheet: one row per owned card. */
export function RosterScreen() {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { data: cards = [], isLoading, error, refetch, isRefetching } = usePlayerCards();
  const [pulling, setPulling] = useState(false);
  const firstFocus = useRef(true);

  // Levels and EXP move in matches and in the shop: refresh when coming back.
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      void queryClient.invalidateQueries({ queryKey: ['playerCards'] });
    }, [queryClient]),
  );

  const openPlayer = useCallback(
    (userPlayerId: number) => {
      router.push({ pathname: '/player/[id]', params: { id: String(userPlayerId) } });
    },
    [router],
  );

  async function pullToRefresh() {
    setPulling(true);
    try {
      await refetch();
    } finally {
      setPulling(false);
    }
  }

  const tourPlayerId = cards.find((card) => Number(card.currentPoints ?? 0) > 0)?.userPlayerId;

  const header = (
    <ScreenHeader
      root
      title={t('players.roster.title')}
      hint={t('players.roster.hint')}
      right={
        <IconButton
          icon="refresh"
          label={t('players.roster.reload')}
          tone="ash"
          disabled={isRefetching}
          onPress={() => void refetch()}
        />
      }
    />
  );

  if (isLoading) {
    return (
      <Screen dock scroll={false} header={header}>
        <Loading label={t('players.roster.loading')} />
      </Screen>
    );
  }

  if (cards.length === 0) {
    return (
      <Screen dock header={header}>
        {error ? (
          <EmptyState
            title={t('players.roster.loadFailed')}
            hint={t('common.errorThenReload', { message: error.message })}
            actionLabel={t('common.reload')}
            onAction={() => void refetch()}
          />
        ) : (
          <EmptyState
            title={t('players.roster.emptyTitle')}
            hint={t('players.roster.emptyHint')}
            actionLabel={t('players.roster.openGacha')}
            onAction={() => router.push({ pathname: '/market', params: { tab: 'gacha' } })}
          />
        )}
      </Screen>
    );
  }

  return (
    <Screen dock bleed scroll={false} header={header} contentStyle={styles.flush}>
      <RosterMark />
      <AutoUpgradeBar cards={cards} />
      <FlatList
        data={cards}
        keyExtractor={(card) => String(card.userPlayerId)}
        renderItem={({ item }) => (
          <RosterRow card={item} onOpen={openPlayer} tourTarget={item.userPlayerId === tourPlayerId} />
        )}
        stickyHeaderIndices={[0]}
        ListHeaderComponent={
          <View style={styles.headWrap}>
            {error ? (
              <View style={styles.stale}>
                <Notice tone="error">{t('players.roster.stale', { message: error.message })}</Notice>
              </View>
            ) : null}
            <Slab shape="leanRight" fill={color.cyan} style={styles.head}>
              <Txt variant="h3" tone="ink" numberOfLines={1} style={styles.headCount}>
                {t('players.roster.count', { count: cards.length })}
              </Txt>
              <Txt variant="smallStrong" tone="ink" style={styles.total}>
                {t('players.roster.overallColumn')}
              </Txt>
              <View style={styles.chevronSpace} />
            </Slab>
          </View>
        }
        contentContainerStyle={{ paddingBottom: DOCK_HEIGHT + insets.bottom + space.xl }}
        showsVerticalScrollIndicator={false}
        initialNumToRender={12}
        windowSize={9}
        refreshControl={
          <RefreshControl
            refreshing={pulling}
            onRefresh={pullToRefresh}
            tintColor={color.cyanInk}
            colors={[color.cyanInk]}
            progressBackgroundColor={color.mist}
          />
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flush: { paddingBottom: 0 },
  auto: { paddingHorizontal: space.xl, paddingBottom: space.md, gap: space.sm },
  autoRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  autoText: { flex: 1 },
  headWrap: { backgroundColor: color.paper },
  stale: { paddingHorizontal: space.xl, paddingBottom: space.md },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 40,
    paddingHorizontal: space.xl,
  },
  headCount: { flex: 1 },
  chevronSpace: { width: 20 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: ROW_MIN_HEIGHT,
    paddingVertical: space.sm,
    paddingHorizontal: space.xl,
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  rowPressed: { backgroundColor: color.mist },
  position: { width: 46, gap: 1 },
  avatar: { borderRadius: radius.sm, backgroundColor: color.mist },
  who: { flex: 1, gap: 3 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.sm, rowGap: 2 },
  total: { width: 40, textAlign: 'right' },
});
