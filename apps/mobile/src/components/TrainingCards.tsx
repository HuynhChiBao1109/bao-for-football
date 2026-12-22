import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { usePlayerCards } from '@/hooks/usePlayerCards';
import { newShopRequestId, useShop, useUseTrainingCard } from '@/hooks/useShop';
import { formatMoney, useT, type TFunction } from '@/i18n';
import { ENGINE_STAT_LABELS, MAX_PLAYER_LEVEL, previewExpGain } from '@/lib/playerProgress';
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
  const t = useT();
  const gains = Object.entries(result.statGains ?? {}).filter(([, value]) => Number(value) > 0);
  const levelled = result.levelAfter > result.levelBefore;
  const exp = formatMoney(result.expGained);
  const headline = levelled
    ? playerName
      ? t('training.result.namedLevelUp', { name: playerName, exp, from: result.levelBefore, to: result.levelAfter })
      : t('training.result.levelUp', { exp, from: result.levelBefore, to: result.levelAfter })
    : playerName
      ? t('training.result.namedSameLevel', { name: playerName, exp, level: result.levelAfter })
      : t('training.result.sameLevel', { exp, level: result.levelAfter });
  return (
    <Notice tone="ok">
      <Txt variant="smallStrong">{headline}</Txt>
      {/* The attribute names are read here, on each render, so they follow the language. */}
      {gains.length > 0
        ? `\n${gains.map(([key, value]) => `${ENGINE_STAT_LABELS[key] ?? key} +${value}`).join(', ')}.`
        : ''}
      {result.expWasted > 0
        ? `\n${t('training.result.wasted', { level: MAX_PLAYER_LEVEL, exp: result.expWasted })}`
        : ''}
      {result.repeated ? `\n${t('training.result.repeated')}` : ''}
    </Notice>
  );
}

function wasteMessage(t: TFunction, item: ShopItem, playerName: string, gained: number, wasted: number) {
  return t('training.waste.message', { card: item.name, exp: item.exp, name: playerName, gained, wasted });
}

/** "+120 EXP", then the level it reaches and the EXP that would be lost, when there is any. */
function gainText(t: TFunction, preview: ReturnType<typeof previewExpGain>, level: number) {
  const exp = preview.gained;
  if (preview.levelAfter > level) {
    return preview.wasted > 0
      ? t('training.panel.gainLevelUpWaste', { exp, level: preview.levelAfter, wasted: preview.wasted })
      : t('training.panel.gainLevelUp', { exp, level: preview.levelAfter });
  }
  return preview.wasted > 0
    ? t('training.panel.gainWaste', { exp, wasted: preview.wasted })
    : t('training.panel.gain', { exp });
}

/**
 * SH6: block on the player screen: each owned card, what it would do, and "Dùng".
 * `onOpenShop` runs before leaving for the shop (close the sheet that hosts this).
 */
export function TrainingCardPanel({ card, onOpenShop }: { card: UserPlayerCard; onOpenShop?: () => void }) {
  const t = useT();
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
    <View accessibilityLabel={t('training.panel.a11y')} style={styles.panel}>
      <Txt variant="title">{t('training.panel.title')}</Txt>

      {atMax ? (
        <Txt variant="small" tone="ash">
          {t('training.panel.atMax', { level: MAX_PLAYER_LEVEL })}
        </Txt>
      ) : null}

      {!atMax && isLoading ? (
        <Txt variant="small" tone="ash">
          {t('training.panel.checking')}
        </Txt>
      ) : null}

      {!atMax && shopError && !shop ? (
        <View style={styles.stack}>
          <Notice tone="error">{shopError.message}</Notice>
          <Button label={t('training.panel.reload')} variant="quiet" onPress={() => void refetch()} />
        </View>
      ) : null}

      {!atMax && shop && cards.length === 0 ? (
        <View style={styles.stack}>
          <Txt variant="small" tone="ash">
            {t('training.panel.empty')}
          </Txt>
          <Button label={t('training.panel.openShop')} variant="quiet" onPress={openShop} />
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
                    {t('training.panel.cardsLeft', { count: item.owned })} {gainText(t, preview, level)}
                  </Txt>
                </View>
                <Button
                  label={t('training.panel.use')}
                  variant="quiet"
                  accessibilityLabel={t('training.panel.useA11y', { card: item.name, name: card.name })}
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
        title={t('training.waste.title', { level: MAX_PLAYER_LEVEL })}
        message={
          wasteItem && wastePreview
            ? wasteMessage(t, wasteItem, card.name, wastePreview.gained, wastePreview.wasted)
            : undefined
        }
        confirmLabel={t('training.waste.confirm')}
        cancelLabel={t('training.waste.cancel')}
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
  const t = useT();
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

  /** What the card would do to the chosen player, then what would be lost past the top level. */
  function previewText(player: UserPlayerCard, gain: ReturnType<typeof previewExpGain>) {
    const level = cardLevel(player);
    const line =
      gain.levelAfter > level
        ? t('training.dialog.previewLevelUp', { name: player.name, exp: gain.gained, from: level, to: gain.levelAfter })
        : t('training.dialog.previewSameLevel', { name: player.name, exp: gain.gained, level });
    return gain.wasted > 0
      ? `${line} ${t('training.dialog.previewWaste', { level: MAX_PLAYER_LEVEL, exp: gain.wasted })}`
      : line;
  }

  return (
    <>
      <Sheet
        visible={open}
        onClose={close}
        title={item.name}
        hint={t('training.dialog.hint', { exp: formatMoney(item.exp), count: owned })}
        footer={
          <View style={styles.stack}>
            {selected && preview && !result ? <Notice>{previewText(selected, preview)}</Notice> : null}
            {error ? <Notice tone="error">{error}</Notice> : null}
            {result ? <TrainingResult result={result.data} playerName={result.name} /> : null}
            {owned < 1 ? (
              <Txt variant="small" tone="ash">
                {t('training.dialog.outOfCards', { card: item.name })}
              </Txt>
            ) : null}
            <Button
              label={t('training.dialog.use')}
              size="lg"
              full
              disabled={blocked}
              loading={training.isPending}
              onPress={confirm}
            />
          </View>
        }
      >
        {isLoading ? <Loading label={t('training.dialog.loadingPlayers')} /> : null}
        {playersError && players.length === 0 ? (
          <View style={styles.stack}>
            <Notice tone="error">{playersError.message}</Notice>
            <Button label={t('training.dialog.reloadPlayers')} variant="quiet" onPress={() => void refetch()} />
          </View>
        ) : null}
        {!isLoading && !playersError && sorted.length === 0 ? (
          <Txt variant="small" tone="ash">
            {t('training.dialog.noPlayers')}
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
                accessibilityLabel={t(isMax ? 'training.dialog.playerMaxA11y' : 'training.dialog.playerA11y', {
                  name: player.name,
                  position,
                  level,
                })}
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
                  <Txt variant="small" tone={active ? 'ink' : 'ash'}>
                    {t(isMax ? 'training.dialog.levelMax' : 'training.dialog.level', { level })}
                  </Txt>
                </View>
                <Meter value={share} height={4} />
              </Pressable>
            );
          })}
        </View>
      </Sheet>

      <Confirm
        visible={confirmWaste && Boolean(selected && preview)}
        title={t('training.waste.title', { level: MAX_PLAYER_LEVEL })}
        message={
          selected && preview ? wasteMessage(t, item, selected.name, preview.gained, preview.wasted) : undefined
        }
        confirmLabel={t('training.waste.confirmCard')}
        cancelLabel={t('training.waste.cancel')}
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
  playerActive: { backgroundColor: color.cyanWash, borderLeftColor: color.cyan },
  playerPressed: { backgroundColor: color.fog },
  playerMax: { opacity: 0.45 },
  playerLine: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  playerPosition: { width: 38 },
  playerName: { flex: 1 },
});
