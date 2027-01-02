import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CardMetal } from '@/components/CardMetal';
import { PlateHeader } from '@/components/PlateHeader';
import { StadiumNight } from '@/components/StadiumNight';
import { shortName } from '@/features/squad/lineupRules';
import { useAutoAllocate, usePlayerCards } from '@/hooks/usePlayerCards';
import { useT } from '@/i18n';
import { playerOverall } from '@/lib/lineupRating';
import { DEFAULT_PLAYER_SOURCE } from '@/lib/referenceImage';
import { lineOf, SQUAD_LIMIT, type SquadLine } from '@/lib/squadGroups';
import { color, DOCK_HEIGHT, MAX_WIDTH, radius, space } from '@/theme';
import { useTutMark } from '@/tutorial/targets';
import { useTutorialActive } from '@/tutorial/tutorialContext';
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
  Segmented,
  Slab,
  Txt,
} from '@/ui';
import { gradeOf, playerImage, positionLabels } from './playerDisplay';
import { numberPrefix, PlayerPane } from './PlayerPane';

const CARD_HEIGHT = 96;
const CARD_GAP = 10;
/** The light of the chosen card reaches this far out of the list. */
const LIST_EDGE = 8;
/** The crest over the chosen tab stands out of the dock. */
const DOCK_CREST = 14;
/** The list takes this much of the column, the chosen player the rest. */
const LIST_SHARE = 0.43;

type LineFilter = 'all' | SquadLine;

type RosterCardProps = {
  card: UserPlayerCard;
  width: number;
  selected: boolean;
  onPick: (userPlayerId: number) => void;
};

const RosterCard = memo(function RosterCard({ card, width, selected, onPick }: RosterCardProps) {
  // A memoised card shows text, so it follows the language by itself.
  const t = useT();
  const position = positionLabels(card)[0] ?? '—';
  // logic.md 5.8 G1: the same overall as on the lineup screen.
  const total = Math.round(playerOverall(card));
  const { tint, stars } = gradeOf(total);
  const points = Number(card.currentPoints ?? 0);
  const facts = { name: card.name, position, total, level: card.level };
  const row = card.shirtNumber
    ? t('players.roster.rowNumberedA11y', { ...facts, number: card.shirtNumber })
    : t('players.roster.rowA11y', facts);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={points > 0 ? t('players.roster.rowPointsA11y', { row, count: points }) : row}
      accessibilityHint={t('players.roster.rowHintA11y')}
      accessibilityState={{ selected }}
      aria-selected={selected}
      onPress={() => {
        hapticTap();
        onPick(card.userPlayerId);
      }}
      style={({ pressed }) => [{ width, height: CARD_HEIGHT }, pressed ? styles.pressed : null]}
    >
      <CardMetal width={width} height={CARD_HEIGHT} tint={tint} lit={selected} />
      <GameImage
        source={playerImage(card)}
        fallback={DEFAULT_PLAYER_SOURCE}
        size={CARD_HEIGHT - 16}
        width={Math.round(width * 0.46)}
        style={styles.avatar}
      />
      <View style={styles.cardText}>
        <View style={styles.cardHead}>
          <Txt variant="h3" tone="white">
            {position}
          </Txt>
          <View style={styles.stars}>
            {Array.from({ length: stars }, (_, index) => (
              <Icon key={index} name="star" size={12} tone="gold" />
            ))}
          </View>
        </View>
        <Txt variant="micro" tone="frost" numberOfLines={1}>
          {t('players.roster.rowLevel', { level: card.level })}
        </Txt>
        <Txt variant="smallStrong" tone="white" numberOfLines={1} style={styles.name}>
          {numberPrefix(card)}
          {shortName(card.name)}
        </Txt>
        <Txt variant="h3" tone="goldInk">
          {total}
        </Txt>
      </View>
      {points > 0 ? (
        <View style={styles.points}>
          <Txt variant="smallStrong" tone="deep">
            +{points}
          </Txt>
        </View>
      ) : null}
    </Pressable>
  );
});

/** Tells the guided tour that the squad list is the screen being looked at. */
function RosterMark() {
  useTutMark('players-roster');
  return null;
}

/** How many he owns, every free point spread in one go (logic.md 5.8 G9), and the reload. */
function ToolRow({ cards, reloading, onReload }: { cards: UserPlayerCard[]; reloading: boolean; onReload: () => void }) {
  const t = useT();
  const auto = useAutoAllocate();
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const waiting = cards.filter((card) => Number(card.currentPoints ?? 0) > 0);
  const points = waiting.reduce((sum, card) => sum + Number(card.currentPoints), 0);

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
    <View>
      <View style={styles.tools}>
        <Slab shape="leanRight" fill={color.blueWash} style={styles.count}>
          <Txt variant="small" tone="frost">
            {t('players.roster.owned')}
          </Txt>
          <Txt variant="figure">
            {cards.length}/{SQUAD_LIMIT}
          </Txt>
        </Slab>
        <View style={styles.toolButtons}>
          {points > 0 ? (
            <Button
              label={t('players.roster.autoAll')}
              accessibilityLabel={`${t('players.roster.autoAll')}. ${t('players.roster.autoSummary', { count: points, players: waiting.length })}`}
              variant="quiet"
              size="sm"
              onPress={() => setAsking(true)}
            />
          ) : null}
          <IconButton icon="refresh" label={t('players.roster.reload')} tone="ash" disabled={reloading} onPress={onReload} />
        </View>
      </View>
      {message ? (
        <View style={styles.note}>
          <Notice tone={message.tone}>{message.text}</Notice>
        </View>
      ) : null}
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
  const [line, setLine] = useState<LineFilter>('all');
  const [pickedId, setPickedId] = useState<number | null>(null);
  const [bodyHeight, setBodyHeight] = useState(0);
  const screen = useWindowDimensions();
  const tutorialActive = useTutorialActive();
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

  const deploy = useCallback(
    (userPlayerId: number) => router.navigate({ pathname: '/squad', params: { player: String(userPlayerId) } }),
    [router],
  );

  const shown = useMemo(() => (line === 'all' ? cards : cards.filter((card) => lineOf(card) === line)), [cards, line]);
  // The upgrade tour needs a player with points to spend: he is the one open while it runs.
  const waiting = tutorialActive ? cards.find((card) => Number(card.currentPoints ?? 0) > 0) : undefined;
  const chosen = shown.find((card) => card.userPlayerId === pickedId) ?? waiting ?? shown[0] ?? null;

  const columnWidth = Math.min(screen.width, MAX_WIDTH);
  const inner = columnWidth - space.md * 2 - space.md;
  const listWidth = Math.round(inner * LIST_SHARE);
  const header = <PlateHeader title={t('players.roster.title')} />;

  if (isLoading) {
    return (
      <Screen dock scroll={false} header={header} backdrop={<StadiumNight />}>
        <Loading label={t('players.roster.loading')} />
      </Screen>
    );
  }

  if (cards.length === 0) {
    return (
      <Screen dock header={header} backdrop={<StadiumNight />}>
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

  const filters: { value: LineFilter; label: string }[] = [
    { value: 'all', label: t('players.roster.lineAll') },
    { value: 'FW', label: t('players.roster.lineFW') },
    { value: 'MF', label: t('players.roster.lineMF') },
    { value: 'DF', label: t('players.roster.lineDF') },
    { value: 'GK', label: t('players.roster.lineGK') },
  ];

  return (
    <Screen dock bleed scroll={false} header={header} contentStyle={styles.flush} backdrop={<StadiumNight />}>
      <RosterMark />
      <View style={styles.filters}>
        <Segmented compact options={filters} value={line} onChange={setLine} />
      </View>
      <ToolRow cards={cards} reloading={isRefetching} onReload={() => void refetch()} />
      {error ? (
        <View style={styles.note}>
          <Notice tone="error">{t('players.roster.stale', { message: error.message })}</Notice>
        </View>
      ) : null}
      <View
        onLayout={(event) => setBodyHeight(event.nativeEvent.layout.height)}
        style={[styles.body, { marginBottom: DOCK_HEIGHT + insets.bottom + DOCK_CREST }]}
      >
        <FlatList
          data={shown}
          extraData={chosen?.userPlayerId}
          keyExtractor={(card) => String(card.userPlayerId)}
          renderItem={({ item }) => (
            <RosterCard
              card={item}
              width={listWidth}
              selected={item.userPlayerId === chosen?.userPlayerId}
              onPick={setPickedId}
            />
          )}
          getItemLayout={(_, index) => ({ length: CARD_HEIGHT + CARD_GAP, offset: (CARD_HEIGHT + CARD_GAP) * index, index })}
          ListEmptyComponent={
            <Txt variant="small" tone="ash">
              {t('players.roster.lineEmpty')}
            </Txt>
          }
          style={{ flexGrow: 0, width: listWidth + LIST_EDGE * 2, marginHorizontal: -LIST_EDGE }}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          initialNumToRender={8}
          windowSize={7}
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
        {chosen && bodyHeight > 0 ? (
          <PlayerPane card={chosen} width={inner - listWidth} height={bodyHeight} onOpen={openPlayer} onDeploy={deploy} />
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flush: { paddingBottom: 0 },
  filters: { paddingHorizontal: space.md },
  tools: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, paddingRight: space.sm },
  count: { flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 32, paddingLeft: space.md, paddingRight: space.xl },
  toolButtons: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  note: { paddingHorizontal: space.md, paddingBottom: space.sm },
  body: { flex: 1, flexDirection: 'row', gap: space.md, paddingHorizontal: space.md },
  // Room for the light around the chosen card.
  list: { gap: CARD_GAP, paddingHorizontal: LIST_EDGE, paddingTop: LIST_EDGE, paddingBottom: space.xl },
  pressed: { opacity: 0.85 },
  avatar: { position: 'absolute', right: 4, bottom: 2 },
  cardText: { position: 'absolute', left: 10, top: 6, bottom: 4, right: 6, justifyContent: 'space-between' },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stars: { flexDirection: 'row' },
  name: { maxWidth: '72%' },
  points: { position: 'absolute', right: -4, top: -4, paddingHorizontal: 6, borderRadius: radius.sm, backgroundColor: color.ok },
});
