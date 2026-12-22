import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { usePlayerCards } from '@/hooks/usePlayerCards';
import { newShopRequestId, useShop, useUseTrainingCard } from '@/hooks/useShop';
import { ENGINE_STAT_LABELS, formatMoney, MAX_PLAYER_LEVEL, previewExpGain } from '@/lib/playerProgress';
import { storyPositionLabel } from '@/lib/story';
import { color, space } from '@/theme';
import type { ItemUseResult, ShopItem, UserPlayerCard } from '@/types';
import { Button, Confirm, hapticSuccess, hapticTap, hapticWarning, Loading, Meter, Notice, Sheet, Txt } from '@/ui';

/** logic.md 5.9 SH4–SH6: using training cards on a player. */

/** SH5: one request id per (card, player) intent; a retry after an error reuses it. */
function useIntentIds() {
  const ids = useRef(new Map<string, string>());
  return useMemo(
    () => ({
      get(key: string) {
        const existing = ids.current.get(key);
        if (existing) return existing;
        const id = newShopRequestId();
        ids.current.set(key, id);
        return id;
      },
      clear(key: string) {
        ids.current.delete(key);
      },
    }),
    [],
  );
}

function cardLevel(card: UserPlayerCard) {
  return Math.max(1, Number(card.level ?? 1));
}

export function TrainingResult({ result, playerName }: { result: ItemUseResult; playerName?: string }) {
  const gains = Object.entries(result.statGains ?? {}).filter(([, value]) => Number(value) > 0);
  const levelled = result.levelAfter > result.levelBefore;
  return (
    <Notice tone="ok">
      <Txt variant="smallStrong">
        {playerName ? `${playerName}: ` : ''}+{formatMoney(result.expGained)} EXP,{' '}
        {levelled ? `cấp ${result.levelBefore} lên ${result.levelAfter}` : `cấp ${result.levelAfter}`}.
      </Txt>
      {gains.length > 0
        ? `\n${gains.map(([key, value]) => `${ENGINE_STAT_LABELS[key] ?? key} +${value}`).join(', ')}.`
        : ''}
      {result.expWasted > 0
        ? `\nĐã đạt cấp ${MAX_PLAYER_LEVEL}, ${result.expWasted} EXP dư không được tính.`
        : ''}
      {result.repeated ? '\nLần bấm này đã được xử lý trước đó, thẻ không bị trừ thêm.' : ''}
    </Notice>
  );
}

function wasteMessage(item: ShopItem, playerName: string, gained: number, wasted: number) {
  return `${item.name} cộng ${item.exp} EXP nhưng ${playerName} chỉ nhận được ${gained}. ${wasted} EXP dư sẽ mất.`;
}

/**
 * SH6: block on the player screen: each owned card, what it would do, and "Dùng".
 * `onOpenShop` runs before leaving for the shop (close the sheet that hosts this).
 */
export function TrainingCardPanel({ card, onOpenShop }: { card: UserPlayerCard; onOpenShop?: () => void }) {
  const router = useRouter();
  const { data: shop, isLoading, error: shopError, refetch } = useShop();
  const training = useUseTrainingCard();
  const intents = useIntentIds();
  const [wasteItem, setWasteItem] = useState<ShopItem | null>(null);
  const [result, setResult] = useState<ItemUseResult | null>(null);
  const [error, setError] = useState('');

  const cards = (shop?.items ?? []).filter((item) => item.type === 'training_card' && item.owned > 0);
  const level = cardLevel(card);
  const atMax = level >= MAX_PLAYER_LEVEL;
  const wastePreview = wasteItem ? previewExpGain(Number(card.totalExp ?? 0), level, wasteItem.exp) : null;

  async function apply(item: ShopItem) {
    const key = `${item.code}:${card.userPlayerId}`;
    setError('');
    try {
      const data = await training.mutateAsync({
        itemCode: item.code,
        userPlayerId: card.userPlayerId,
        requestId: intents.get(key),
      });
      intents.clear(key);
      setResult(data);
      hapticSuccess();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setWasteItem(null);
    }
  }

  function press(item: ShopItem) {
    const preview = previewExpGain(Number(card.totalExp ?? 0), level, item.exp);
    if (preview.wasted > 0) {
      hapticWarning();
      setWasteItem(item);
      return;
    }
    void apply(item);
  }

  function openShop() {
    onOpenShop?.();
    router.dismissTo({ pathname: '/market', params: { tab: 'shop' } });
  }

  return (
    <View accessibilityLabel="Dùng thẻ huấn luyện" style={styles.panel}>
      <Txt variant="title">Thẻ huấn luyện</Txt>

      {atMax ? (
        <Txt variant="small" tone="ash">
          Đã đạt cấp {MAX_PLAYER_LEVEL}, không cần thêm EXP.
        </Txt>
      ) : null}

      {!atMax && isLoading ? (
        <Txt variant="small" tone="ash">
          Đang xem kho thẻ…
        </Txt>
      ) : null}

      {!atMax && shopError && !shop ? (
        <View style={styles.stack}>
          <Notice tone="error">{shopError.message}</Notice>
          <Button label="Tải lại kho thẻ" variant="quiet" onPress={() => void refetch()} />
        </View>
      ) : null}

      {!atMax && shop && cards.length === 0 ? (
        <View style={styles.stack}>
          <Txt variant="small" tone="ash">
            Chưa có thẻ huấn luyện. Mua thẻ trong Shop rồi quay lại đây để dùng.
          </Txt>
          <Button label="Mở Shop" variant="quiet" onPress={openShop} />
        </View>
      ) : null}

      {!atMax
        ? cards.map((item) => {
            const preview = previewExpGain(Number(card.totalExp ?? 0), level, item.exp);
            const busy = training.isPending && training.variables?.itemCode === item.code;
            return (
              <View key={item.code} style={styles.cardRow}>
                <View style={styles.cardText}>
                  <Txt variant="bodyStrong" numberOfLines={1}>
                    {item.name}
                  </Txt>
                  <Txt variant="small" tone="ash">
                    Còn {item.owned} thẻ. +{preview.gained} EXP
                    {preview.levelAfter > level ? `, lên cấp ${preview.levelAfter}` : ''}
                    {preview.wasted > 0 ? `, dư ${preview.wasted} EXP` : ''}
                  </Txt>
                </View>
                <Button
                  label="Dùng"
                  variant="quiet"
                  accessibilityLabel={`Dùng ${item.name} cho ${card.name}`}
                  disabled={training.isPending && !busy}
                  loading={busy}
                  onPress={() => press(item)}
                />
              </View>
            );
          })
        : null}

      {error ? <Notice tone="error">{error}</Notice> : null}
      {result ? <TrainingResult result={result} /> : null}

      <Confirm
        visible={Boolean(wasteItem)}
        title={`Dùng thẻ vượt cấp ${MAX_PLAYER_LEVEL}?`}
        message={
          wasteItem && wastePreview
            ? wasteMessage(wasteItem, card.name, wastePreview.gained, wastePreview.wasted)
            : undefined
        }
        confirmLabel="Vẫn dùng"
        cancelLabel="Giữ thẻ"
        busy={training.isPending}
        onCancel={() => setWasteItem(null)}
        onConfirm={() => {
          if (wasteItem) void apply(wasteItem);
        }}
      />
    </View>
  );
}

/** SH6: from the shop: pick one of your players for a card. */
export function UseCardDialog({ item, onClose }: { item: ShopItem; onClose: () => void }) {
  const { data: players = [], isLoading, error: playersError, refetch } = usePlayerCards();
  const { data: shop } = useShop();
  const training = useUseTrainingCard();
  const intents = useIntentIds();
  const [open, setOpen] = useState(true);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [confirmWaste, setConfirmWaste] = useState(false);
  const [result, setResult] = useState<{ data: ItemUseResult; name: string } | null>(null);
  const [error, setError] = useState('');
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
    },
    [],
  );

  const owned = shop?.items.find((entry) => entry.code === item.code)?.owned ?? item.owned;
  const sorted = useMemo(
    () =>
      [...players].sort(
        (left, right) => cardLevel(left) - cardLevel(right) || left.name.localeCompare(right.name),
      ),
    [players],
  );
  const selected = sorted.find((player) => player.userPlayerId === selectedId) ?? null;
  const preview = selected
    ? previewExpGain(Number(selected.totalExp ?? 0), cardLevel(selected), item.exp)
    : null;

  /** Lets the sheet slide away before the parent drops this dialog. */
  function close() {
    if (!open) return;
    setOpen(false);
    closeTimer.current = setTimeout(onClose, 200);
  }

  async function apply() {
    if (!selected) return;
    const key = `${item.code}:${selected.userPlayerId}`;
    setError('');
    try {
      const data = await training.mutateAsync({
        itemCode: item.code,
        userPlayerId: selected.userPlayerId,
        requestId: intents.get(key),
      });
      intents.clear(key);
      setResult({ data, name: selected.name });
      hapticSuccess();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setConfirmWaste(false);
    }
  }

  function confirm() {
    if (!selected || !preview || preview.atMax) return;
    if (preview.wasted > 0) {
      hapticWarning();
      setConfirmWaste(true);
      return;
    }
    void apply();
  }

  const blocked = !selected || !preview || preview.atMax || owned < 1;

  return (
    <>
      <Sheet
        visible={open}
        onClose={close}
        title={item.name}
        hint={`+${formatMoney(item.exp)} EXP, còn ${owned} thẻ. Chọn cầu thủ để dùng.`}
        footer={
          <View style={styles.stack}>
            {selected && preview && !result ? (
              <Notice>
                {selected.name}: +{preview.gained} EXP
                {preview.levelAfter > cardLevel(selected)
                  ? `, cấp ${cardLevel(selected)} lên ${preview.levelAfter}`
                  : `, vẫn cấp ${cardLevel(selected)}`}
                .{preview.wasted > 0 ? ` Vượt cấp ${MAX_PLAYER_LEVEL}: ${preview.wasted} EXP dư sẽ mất.` : ''}
              </Notice>
            ) : null}
            {error ? <Notice tone="error">{error}</Notice> : null}
            {result ? <TrainingResult result={result.data} playerName={result.name} /> : null}
            {owned < 1 ? (
              <Txt variant="small" tone="ash">
                Đã hết {item.name}. Đóng bảng này rồi mua thêm trong Shop.
              </Txt>
            ) : null}
            <Button
              label="Dùng thẻ"
              size="lg"
              full
              disabled={blocked}
              loading={training.isPending}
              onPress={confirm}
            />
          </View>
        }
      >
        {isLoading ? <Loading label="Đang tải danh sách cầu thủ…" /> : null}
        {playersError && players.length === 0 ? (
          <View style={styles.stack}>
            <Notice tone="error">{playersError.message}</Notice>
            <Button label="Tải lại danh sách" variant="quiet" onPress={() => void refetch()} />
          </View>
        ) : null}
        {!isLoading && !playersError && sorted.length === 0 ? (
          <Txt variant="small" tone="ash">
            Đội chưa có cầu thủ nào. Quay Gacha để chiêu mộ rồi quay lại dùng thẻ.
          </Txt>
        ) : null}

        <View accessibilityRole="radiogroup">
          {sorted.map((player) => {
            const level = cardLevel(player);
            const isMax = level >= MAX_PLAYER_LEVEL;
            const need = Number(player.expToNextLevel ?? 0);
            const share = isMax || need <= 0 ? 1 : Math.min(1, Number(player.currentExp ?? 0) / need);
            const active = player.userPlayerId === selectedId;
            const position = storyPositionLabel(player.positions?.[0]?.position);
            return (
              <Pressable
                key={player.userPlayerId}
                accessibilityRole="radio"
                accessibilityState={{ selected: active, disabled: isMax }}
                accessibilityLabel={`${player.name}, ${position}, cấp ${level}${isMax ? ', tối đa' : ''}`}
                disabled={isMax}
                onPress={() => {
                  hapticTap();
                  setSelectedId(player.userPlayerId);
                  setConfirmWaste(false);
                  setResult(null);
                  setError('');
                }}
                style={({ pressed }) => [
                  styles.player,
                  active ? styles.playerActive : null,
                  pressed && !active ? styles.playerPressed : null,
                  isMax ? styles.playerMax : null,
                ]}
              >
                <View style={styles.playerLine}>
                  <Txt variant="figureSm" tone="ash" style={styles.playerPosition} numberOfLines={1}>
                    {position}
                  </Txt>
                  <Txt variant="bodyStrong" numberOfLines={1} style={styles.playerName}>
                    {player.name}
                  </Txt>
                  <Txt variant="small" tone={active ? 'chalk' : 'ash'}>
                    {isMax ? `Cấp ${level}, tối đa` : `Cấp ${level}`}
                  </Txt>
                </View>
                <Meter value={share} height={4} tone={active ? 'red' : 'ash'} />
              </Pressable>
            );
          })}
        </View>
      </Sheet>

      <Confirm
        visible={confirmWaste && Boolean(selected && preview)}
        title={`Dùng thẻ vượt cấp ${MAX_PLAYER_LEVEL}?`}
        message={
          selected && preview ? wasteMessage(item, selected.name, preview.gained, preview.wasted) : undefined
        }
        confirmLabel="Vẫn dùng thẻ"
        cancelLabel="Giữ thẻ"
        busy={training.isPending}
        onCancel={() => setConfirmWaste(false)}
        onConfirm={() => void apply()}
      />
    </>
  );
}

const styles = StyleSheet.create({
  panel: { gap: space.md },
  stack: { gap: space.md },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 60,
    paddingVertical: space.sm,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  cardText: { flex: 1, gap: 1 },
  player: {
    minHeight: 56,
    justifyContent: 'center',
    gap: space.sm,
    paddingVertical: space.sm,
    paddingLeft: space.md,
    paddingRight: space.md,
    borderLeftWidth: 3,
    borderLeftColor: 'transparent',
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  playerActive: { backgroundColor: color.redDeep, borderLeftColor: color.red },
  playerPressed: { backgroundColor: color.slate },
  playerMax: { opacity: 0.45 },
  playerLine: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  playerPosition: { width: 38 },
  playerName: { flex: 1 },
});
