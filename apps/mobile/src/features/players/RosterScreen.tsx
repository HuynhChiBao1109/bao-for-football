import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import { memo, useCallback, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PlayerStyleBadge } from '@/components/PlayerStyleBadge';
import { NumberedName } from '@/components/ShirtNumber';
import { usePlayerCards } from '@/hooks/usePlayerCards';
import { DEFAULT_PLAYER_SOURCE } from '@/lib/referenceImage';
import { color, DOCK_HEIGHT, radius, space } from '@/theme';
import type { UserPlayerCard } from '@/types';
import {
  EmptyState,
  GameImage,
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
import { overallOf, playerImage, positionLabels, storedPosition } from './playerDisplay';

const ROW_MIN_HEIGHT = 68;

type RosterRowProps = {
  card: UserPlayerCard;
  onOpen: (userPlayerId: number) => void;
};

const RosterRow = memo(function RosterRow({ card, onOpen }: RosterRowProps) {
  const position = positionLabels(card)[0] ?? '—';
  const total = overallOf(card);
  const points = Number(card.currentPoints ?? 0);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${card.name}, ${card.shirtNumber ? `số áo ${card.shirtNumber}, ` : ''}${position}, tổng chỉ số ${total}, cấp ${card.level}${
        points > 0 ? `, ${points} điểm chưa dùng` : ''
      }`}
      accessibilityHint="Mở hồ sơ cầu thủ"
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
          Cấp {card.level}
        </Txt>
      </View>
      <GameImage source={playerImage(card)} fallback={DEFAULT_PLAYER_SOURCE} size={44} style={styles.avatar} />
      <View style={styles.who}>
        <NumberedName number={card.shirtNumber} name={card.name} lines={2} />
        <View style={styles.meta}>
          <PlayerStyleBadge style={card.playStyle} position={storedPosition(card)} compact showEmpty />
          {points > 0 ? (
            <Txt variant="smallStrong" tone="ok" numberOfLines={1}>
              {points} điểm chưa cộng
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
});

/** The squad as a team sheet: one row per owned card. */
export function RosterScreen() {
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

  const header = (
    <ScreenHeader
      root
      title="Cầu thủ"
      hint="Chạm một cầu thủ để xem hồ sơ, chỉ số và dùng thẻ huấn luyện."
      right={
        <IconButton
          icon="refresh"
          label="Tải lại danh sách cầu thủ"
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
        <Loading label="Đang tải danh sách cầu thủ…" />
      </Screen>
    );
  }

  if (cards.length === 0) {
    return (
      <Screen dock header={header}>
        {error ? (
          <EmptyState
            title="Chưa tải được danh sách cầu thủ"
            hint={`${error.message} Kiểm tra mạng rồi tải lại.`}
            actionLabel="Tải lại"
            onAction={() => void refetch()}
          />
        ) : (
          <EmptyState
            title="Bạn chưa có cầu thủ nào"
            hint="Quay một banner ở Gacha để chiêu mộ cầu thủ đầu tiên."
            actionLabel="Mở Gacha"
            onAction={() => router.push({ pathname: '/market', params: { tab: 'gacha' } })}
          />
        )}
      </Screen>
    );
  }

  return (
    <Screen dock bleed scroll={false} header={header} contentStyle={styles.flush}>
      <FlatList
        data={cards}
        keyExtractor={(card) => String(card.userPlayerId)}
        renderItem={({ item }) => <RosterRow card={item} onOpen={openPlayer} />}
        stickyHeaderIndices={[0]}
        ListHeaderComponent={
          <View style={styles.headWrap}>
            {error ? (
              <View style={styles.stale}>
                <Notice tone="error">{error.message} Đang hiện danh sách cũ, bấm nút tải lại ở trên.</Notice>
              </View>
            ) : null}
            <Slab shape="leanRight" fill={color.cyan} style={styles.head}>
              <Txt variant="h3" tone="ink" numberOfLines={1} style={styles.headCount}>
                {cards.length} cầu thủ
              </Txt>
              <Txt variant="smallStrong" tone="ink" style={styles.total}>
                Tổng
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
