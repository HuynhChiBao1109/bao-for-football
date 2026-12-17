import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { newShopRequestId, useShop, useUseTrainingCard } from '../../hooks/useShop';
import { usePlayerCards } from '../../hooks/usePlayerCards';
import { ENGINE_STAT_LABELS, MAX_PLAYER_LEVEL, previewExpGain } from '../../lib/playerProgress';
import { ROUTES } from '../../routes';
import type { ItemUseResult, ShopItem, UserPlayerCard } from '../../types';

/** logic.md 5.9 SH4–SH6: using training cards on a player. */

/** SH5: one request id per (card, player) intent; a retry after an error reuses it. */
function useIntentIds() {
  const ids = useRef(new Map<string, string>());
  return {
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
  };
}

export function TrainingResult({ result, playerName }: { result: ItemUseResult; playerName?: string }) {
  const gains = Object.entries(result.statGains ?? {}).filter(([, value]) => Number(value) > 0);
  const levelled = result.levelAfter > result.levelBefore;
  return (
    <div className="game-notice game-notice--success" role="status">
      <p className="font-semibold">
        {playerName ? `${playerName}: ` : ''}+{result.expGained} EXP
        {levelled ? ` · Cấp ${result.levelBefore} → ${result.levelAfter}` : ` · Cấp ${result.levelAfter}`}
      </p>
      {gains.length > 0 && (
        <p className="mt-1">
          {gains.map(([key, value]) => `${ENGINE_STAT_LABELS[key] ?? key} +${value}`).join(', ')}
        </p>
      )}
      {result.expWasted > 0 && (
        <p className="mt-1">Đã đạt cấp {MAX_PLAYER_LEVEL}, {result.expWasted} EXP dư không được tính.</p>
      )}
      {result.repeated && <p className="mt-1">Lần bấm này đã được xử lý trước đó, thẻ không bị trừ thêm.</p>}
    </div>
  );
}

function cardLevel(card: UserPlayerCard) {
  return Math.max(1, Number(card.level ?? 1));
}

/** SH6: block on the player page: each owned card, what it would do, and "Dùng". */
export function TrainingCardPanel({ card }: { card: UserPlayerCard }) {
  const { data: shop } = useShop();
  const useCard = useUseTrainingCard();
  const intents = useIntentIds();
  const [confirmCode, setConfirmCode] = useState<string | null>(null);
  const [result, setResult] = useState<ItemUseResult | null>(null);
  const [error, setError] = useState('');

  const cards = (shop?.items ?? []).filter((item) => item.type === 'training_card' && item.owned > 0);
  const level = cardLevel(card);
  const atMax = level >= MAX_PLAYER_LEVEL;

  async function use(item: ShopItem) {
    const preview = previewExpGain(Number(card.totalExp ?? 0), level, item.exp);
    if (preview.wasted > 0 && confirmCode !== item.code) {
      setConfirmCode(item.code);
      return;
    }
    const key = `${item.code}:${card.userPlayerId}`;
    setError('');
    try {
      const data = await useCard.mutateAsync({
        itemCode: item.code,
        userPlayerId: card.userPlayerId,
        requestId: intents.get(key),
      });
      intents.clear(key);
      setConfirmCode(null);
      setResult(data);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="redlock-detail-level" aria-label="Dùng thẻ huấn luyện">
      <div className="redlock-detail-level__head">
        <span>Thẻ huấn luyện</span>
      </div>
      {atMax && <p className="text-sm text-slate-400">Đã đạt cấp {MAX_PLAYER_LEVEL}, không cần thêm EXP.</p>}
      {!atMax && cards.length === 0 && (
        <p className="text-sm text-slate-400">
          Chưa có thẻ huấn luyện.{' '}
          <Link to={ROUTES.shop} className="font-semibold text-[var(--rl-red-ink)] underline">
            Mua trong Shop
          </Link>
        </p>
      )}
      {!atMax &&
        cards.map((item) => {
          const preview = previewExpGain(Number(card.totalExp ?? 0), level, item.exp);
          const confirming = confirmCode === item.code;
          return (
            <div key={item.code} className="flex flex-wrap items-center gap-2 text-sm">
              <span className="min-w-0 flex-1 text-slate-200">
                {item.name} ×{item.owned}
                <small className="block text-slate-400">
                  +{preview.gained} EXP
                  {preview.levelAfter > level ? ` · lên cấp ${preview.levelAfter}` : ''}
                  {preview.wasted > 0 ? ` · dư ${preview.wasted} EXP` : ''}
                </small>
              </span>
              <button
                type="button"
                className="game-button-secondary min-h-10 px-3"
                disabled={useCard.isPending}
                onClick={() => void use(item)}
              >
                {confirming ? 'Vẫn dùng' : 'Dùng'}
              </button>
            </div>
          );
        })}
      {confirmCode && (
        <p className="text-sm text-[var(--rl-gold)]">
          Thẻ này vượt cấp {MAX_PLAYER_LEVEL}: phần EXP dư sẽ mất. Bấm "Vẫn dùng" để xác nhận.
        </p>
      )}
      {error && <div className="game-notice game-notice--error">{error}</div>}
      {result && <TrainingResult result={result} />}
    </div>
  );
}

/** SH6: from the shop: pick one of your players for a card. */
export function UseCardDialog({ item, onClose }: { item: ShopItem; onClose: () => void }) {
  const { data: players = [], isLoading } = usePlayerCards();
  const { data: shop } = useShop();
  const useCard = useUseTrainingCard();
  const intents = useIntentIds();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [confirmWaste, setConfirmWaste] = useState(false);
  const [result, setResult] = useState<{ data: ItemUseResult; name: string } | null>(null);
  const [error, setError] = useState('');

  const owned = shop?.items.find((entry) => entry.code === item.code)?.owned ?? item.owned;
  const sorted = useMemo(
    () => [...players].sort((left, right) => cardLevel(left) - cardLevel(right) || left.name.localeCompare(right.name)),
    [players],
  );
  const selected = sorted.find((player) => player.userPlayerId === selectedId) ?? null;
  const preview = selected ? previewExpGain(Number(selected.totalExp ?? 0), cardLevel(selected), item.exp) : null;

  async function confirm() {
    if (!selected || !preview || preview.atMax) return;
    if (preview.wasted > 0 && !confirmWaste) {
      setConfirmWaste(true);
      return;
    }
    const key = `${item.code}:${selected.userPlayerId}`;
    setError('');
    try {
      const data = await useCard.mutateAsync({
        itemCode: item.code,
        userPlayerId: selected.userPlayerId,
        requestId: intents.get(key),
      });
      intents.clear(key);
      setConfirmWaste(false);
      setResult({ data, name: selected.name });
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="game-modal-backdrop" role="dialog" aria-modal="true" aria-label={`Dùng ${item.name}`} onClick={onClose}>
      <div className="game-modal-card game-panel p-5" onClick={(event) => event.stopPropagation()}>
        <div className="game-panel__content space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="game-title text-2xl font-bold text-white">{item.name}</h3>
              <p className="text-sm text-slate-400">
                +{item.exp} EXP · còn {owned} thẻ. Chọn cầu thủ để dùng.
              </p>
            </div>
            <button type="button" className="game-button-ghost min-h-10 px-3" onClick={onClose}>
              Đóng
            </button>
          </div>

          {isLoading && <div className="game-notice game-notice--muted">Đang tải danh sách cầu thủ...</div>}
          {!isLoading && sorted.length === 0 && (
            <div className="game-notice game-notice--muted">Đội chưa có cầu thủ nào.</div>
          )}

          <ul className="max-h-[46vh] space-y-2 overflow-auto pr-1">
            {sorted.map((player) => {
              const level = cardLevel(player);
              const isMax = level >= MAX_PLAYER_LEVEL;
              const need = Number(player.expToNextLevel ?? 0);
              const share = isMax || need <= 0 ? 1 : Math.min(1, Number(player.currentExp ?? 0) / need);
              const active = player.userPlayerId === selectedId;
              return (
                <li key={player.userPlayerId}>
                  <button
                    type="button"
                    disabled={isMax}
                    aria-pressed={active}
                    onClick={() => {
                      setSelectedId(player.userPlayerId);
                      setConfirmWaste(false);
                      setResult(null);
                      setError('');
                    }}
                    className={`w-full rounded-[6px] border px-3 py-2 text-left ${
                      active
                        ? 'border-[var(--rl-line-red)] border-l-[3px] border-l-[var(--rl-red)] bg-[var(--rl-red-wash)]'
                        : 'border-[var(--rl-line)] bg-[var(--rl-locker)]'
                    } disabled:cursor-not-allowed disabled:opacity-50`}
                  >
                    <span className="flex items-baseline gap-2">
                      <strong className="min-w-0 flex-1 truncate text-slate-100">{player.name}</strong>
                      <small className="text-slate-400">{player.positions?.[0]?.position ?? ''}</small>
                      <small className="text-slate-300">{isMax ? 'Cấp 30 · MAX' : `Cấp ${level}`}</small>
                    </span>
                    <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-[var(--rl-black)]">
                      <i className="block h-full bg-[var(--rl-red)]" style={{ width: `${share * 100}%` }} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          {selected && preview && !result && (
            <div className="game-notice game-notice--info">
              {selected.name}: +{preview.gained} EXP
              {preview.levelAfter > cardLevel(selected)
                ? `, cấp ${cardLevel(selected)} → ${preview.levelAfter}`
                : `, vẫn cấp ${cardLevel(selected)}`}
              .
              {preview.wasted > 0 && ` Vượt cấp ${MAX_PLAYER_LEVEL}: ${preview.wasted} EXP dư sẽ mất.`}
            </div>
          )}
          {error && <div className="game-notice game-notice--error">{error}</div>}
          {result && <TrainingResult result={result.data} playerName={result.name} />}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="game-button-primary min-h-10 px-4"
              disabled={!selected || !preview || preview.atMax || owned < 1 || useCard.isPending}
              onClick={() => void confirm()}
            >
              {useCard.isPending ? 'Đang dùng...' : confirmWaste ? 'Vẫn dùng thẻ' : 'Dùng thẻ'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
