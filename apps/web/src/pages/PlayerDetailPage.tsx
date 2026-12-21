import { useParams } from 'react-router-dom';
import { useMemo } from 'react';
import type { CSSProperties } from 'react';
import { usePlayerCards } from '../hooks/usePlayerCards';
import { TrainingCardPanel } from '../components/shop/TrainingCards';
import { API_BASE_URL } from '../lib/apiClient';
import {
  DEFAULT_CLUB_IMAGE,
  DEFAULT_COUNTRY_IMAGE,
  DEFAULT_PLAYER_AVATAR,
  resolveClubImage,
  resolveCountryImage,
} from '../lib/referenceImage';
import { preferredFootLabel, weakFootLabel } from '../lib/playerFoot';
import { PlayerStyleBadge, PlayerStyleDetail } from '../components/PlayerStyleBadge';
import type { UserPlayerCard } from '../types';
import type { StatKey } from '../lib/constants';

const STAT_LABELS: Record<StatKey, string> = {
  finish: 'Dứt điểm',
  heading: 'Đánh đầu',
  kickingPower: 'Lực sút',
  lowPass: 'Chuyền sệt',
  loftedPass: 'Chuyền bổng',
  vision: 'Tầm nhìn',
  attackingAwareness: 'Nhận thức tấn công',
  defensiveAwareness: 'Nhận thức phòng thủ',
  duels: 'Tranh chấp',
  pace: 'Tốc độ',
  stamina: 'Thể lực',
  balance: 'Thăng bằng',
  jumping: 'Bật nhảy',
  technique: 'Kỹ thuật',
  determination: 'Quyết đoán',
  strength: 'Sức mạnh',
  standingTackle: 'Tắc bóng',
  slidingTackle: 'Xoạc bóng',
  dribbling: 'Rê bóng',
  curve: 'Sút xoáy',
  gkParrying: 'Cản phá',
  gkReflex: 'Phản xạ',
  gkReach: 'Tầm với',
};

const STAT_GROUPS: Array<{ title: string; items: StatKey[] }> = [
  {
    title: 'Sút & chuyền',
    items: ['finish', 'heading', 'kickingPower', 'curve', 'lowPass', 'loftedPass', 'vision'],
  },
  {
    title: 'Thể chất',
    items: ['stamina', 'pace', 'balance', 'strength', 'jumping', 'duels', 'determination'],
  },
  {
    title: 'Tư duy',
    items: ['attackingAwareness', 'defensiveAwareness', 'vision', 'determination', 'technique'],
  },
  {
    title: 'Kỹ thuật',
    items: ['dribbling', 'technique', 'standingTackle', 'slidingTackle', 'lowPass', 'curve'],
  },
  { title: 'Thủ môn', items: ['gkParrying', 'gkReflex', 'gkReach'] },
];

const RADAR_AXES: Array<{ key: string; label: string; items: StatKey[] }> = [
  { key: 'speed', label: 'Tốc độ', items: ['pace', 'stamina'] },
  {
    key: 'defense',
    label: 'Phòng ngự',
    items: ['defensiveAwareness', 'standingTackle', 'slidingTackle'],
  },
  { key: 'pass', label: 'Chuyền', items: ['lowPass', 'loftedPass', 'vision'] },
  { key: 'dribble', label: 'Rê bóng', items: ['dribbling', 'technique', 'balance'] },
  { key: 'shoot', label: 'Sút', items: ['finish', 'kickingPower', 'curve'] },
  { key: 'offense', label: 'Tấn công', items: ['finish', 'heading', 'attackingAwareness', 'pace'] },
];

function resolveMediaUrl(value: string | undefined | null): string {
  const source = String(value || '').trim();
  if (!source) return '';
  if (/^https?:\/\//i.test(source)) return source;
  if (source.startsWith('/')) return `${API_BASE_URL}${source}`;
  return `${API_BASE_URL}/${source}`;
}

function resolvePlayerAvatarUrl(card: UserPlayerCard): string {
  return resolveMediaUrl(card.imageUrl || card.avatarUrl) || DEFAULT_PLAYER_AVATAR;
}

function stat(card: UserPlayerCard, key: StatKey): number {
  return Number(card.totalStats?.[key] ?? 0);
}

function average(values: number[]): number {
  if (!values.length) return 0;
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

function rank(value: number): string {
  if (value >= 90) return 'S';
  if (value >= 80) return 'A';
  if (value >= 70) return 'B';
  if (value >= 60) return 'C';
  if (value >= 50) return 'D';
  if (value >= 40) return 'E';
  return 'F';
}

function radarPoint(index: number, total: number, value: number): string {
  const angle = -90 + (360 / total) * index;
  const radius = Math.max(12, Math.min(100, value)) * 0.42;
  const rad = (angle * Math.PI) / 180;
  const x = 50 + Math.cos(rad) * radius;
  const y = 50 + Math.sin(rad) * radius;
  return `${x.toFixed(2)}% ${y.toFixed(2)}%`;
}

export function PlayerDetailPopup({
  userPlayerId,
  onClose,
}: {
  userPlayerId: number | string;
  onClose: () => void;
}) {
  const { data: cards = [], isLoading, error } = usePlayerCards();
  const card = useMemo(
    () => cards.find((item) => String(item.userPlayerId) === String(userPlayerId)),
    [cards, userPlayerId],
  );

  return (
    <div
      className="game-modal-backdrop player-detail-popup-backdrop"
      data-tutorial="player-detail"
      role="dialog"
      aria-modal="true"
    >
      <div className="player-detail-popup-card game-scroll">
        <PlayerDetailSheet
          card={card}
          isLoading={isLoading}
          error={error as Error | null}
          onClose={onClose}
        />
      </div>
    </div>
  );
}

export function PlayerDetailPage() {
  const { userPlayerId } = useParams();
  const { data: cards = [], isLoading, error } = usePlayerCards();
  const card = useMemo(
    () => cards.find((item) => String(item.userPlayerId) === String(userPlayerId)),
    [cards, userPlayerId],
  );

  return <PlayerDetailSheet card={card} isLoading={isLoading} error={error as Error | null} />;
}

/** logic.md 5.8: level and EXP inside the level; MAX at the top level. */
function PlayerLevelBar({ card }: { card: UserPlayerCard }) {
  const maxLevel = Number(card.maxLevel ?? 30);
  const level = Number(card.level ?? 1);
  const need = Number(card.expToNextLevel ?? 0);
  const isMax = level >= maxLevel || need <= 0;
  const share = isMax ? 1 : Math.min(1, Number(card.currentExp ?? 0) / need);
  return (
    <div className="redlock-detail-level" aria-label={`Cấp ${level}`}>
      <div className="redlock-detail-level__head">
        <span>Cấp</span>
        <strong>{level}</strong>
        <small>{isMax ? 'MAX' : `${Number(card.currentExp ?? 0)} / ${need} EXP`}</small>
      </div>
      <div
        className="redlock-detail-level__bar"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(share * 100)}
      >
        <i style={{ width: `${share * 100}%` }} />
      </div>
    </div>
  );
}

/** logic.md 25.38: strong foot and the weak-foot level (pips out of 5). */
function PlayerFootMeta({ card }: { card: UserPlayerCard }) {
  const foot = preferredFootLabel(card.preferredFoot);
  const weak = weakFootLabel(card.weakFoot, card.weakFootName);
  if (!foot && !weak) return null;
  const level = Math.round(Number(card.weakFoot ?? 0));
  return (
    <div className="redlock-detail-meta redlock-detail-foot">
      <span>
        Chân thuận: <strong>{foot ?? '—'}</strong>
      </span>
      {weak ? (
        <span title={`Chân không thuận ${level}/5`}>
          Chân không thuận: <strong>{weak}</strong>
          <i className="redlock-detail-foot__pips" aria-hidden="true">
            {[1, 2, 3, 4, 5].map((pip) => (
              <b key={pip} className={pip <= level ? 'is-on' : undefined} />
            ))}
          </i>
        </span>
      ) : null}
    </div>
  );
}

export function PlayerDetailSheet({
  card,
  isLoading,
  error,
  onClose,
}: {
  card?: UserPlayerCard;
  isLoading?: boolean;
  error?: Error | null;
  onClose?: () => void;
}) {
  const radar = useMemo(() => {
    if (!card) return [];
    return RADAR_AXES.map((axis) => ({
      ...axis,
      value: average(axis.items.map((key) => stat(card, key))),
    }));
  }, [card]);

  const radarPolygon = radar
    .map((item, index) => radarPoint(index, radar.length, item.value))
    .join(', ');
  const total = card ? average(Object.values(card.totalStats || {}).map(Number)) : 0;
  const primaryPosition = card?.positions?.[0]?.position || 'FW';

  if (isLoading) {
    return <p className="game-notice game-notice--muted">Đang tải thông tin cầu thủ...</p>;
  }

  if (error) {
    return <p className="game-notice game-notice--error">{(error as Error).message}</p>;
  }

  if (!card) {
    return (
      <section className="game-panel p-5">
        <div className="game-panel__content">
          <p className="game-notice game-notice--muted">Không tìm thấy cầu thủ này.</p>
          {onClose ? (
            <button type="button" onClick={onClose} className="game-button-secondary mt-4">
              Đóng
            </button>
          ) : null}
        </div>
      </section>
    );
  }

  return (
    <section className="redlock-detail-sheet">
      <div className="redlock-detail-sheet__top">
        <div>
          <p className="redlock-detail-kana">Hồ sơ cầu thủ</p>
          <h1>{card.name}</h1>
        </div>
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            className="redlock-detail-back"
            data-tutorial="player-detail-close"
          >
            Đóng
          </button>
        ) : null}
      </div>

      <div className="redlock-detail-grid">
        <aside className="redlock-detail-id" data-tutorial="player-detail-id">
          <div className="redlock-detail-id__portrait">
            <img
              src={resolvePlayerAvatarUrl(card)}
              alt={card.name}
              onError={(event) => {
                event.currentTarget.onerror = null;
                event.currentTarget.src = DEFAULT_PLAYER_AVATAR;
              }}
            />
          </div>
          <div className="redlock-detail-id__plate">
            <span>
              {primaryPosition}
              {card.age ? ` · ${card.age} tuổi` : ''}
            </span>
            <strong>{total}</strong>
            <b>{rank(total)}</b>
          </div>
          <PlayerStyleBadge style={card.playStyle} position={primaryPosition} showEmpty />
          <PlayerLevelBar card={card} />
          <TrainingCardPanel card={card} />
          <PlayerFootMeta card={card} />
          {/* logic.md 5.10 ST8: style, what it does and where it works. */}
          <PlayerStyleDetail style={card.playStyle} position={primaryPosition} />
          <div className="redlock-detail-meta">
            <img
              src={resolveClubImage({
                slug: card.clubSlug,
                imgUrl: card.clubImage,
                name: card.baseClub,
              })}
              alt={card.baseClub || 'Club'}
              onError={(event) => {
                event.currentTarget.onerror = null;
                event.currentTarget.src = DEFAULT_CLUB_IMAGE;
              }}
            />
            <span>{card.baseClub || 'Chưa rõ CLB'}</span>
          </div>
          <div className="redlock-detail-meta">
            <img
              src={resolveCountryImage(card.country)}
              alt={card.country?.name || 'Country'}
              onError={(event) => {
                event.currentTarget.onerror = null;
                event.currentTarget.src = DEFAULT_COUNTRY_IMAGE;
              }}
            />
            <span>{card.country?.name || 'Chưa rõ quốc gia'}</span>
          </div>
        </aside>

        <div className="redlock-detail-radar">
          <div className="redlock-detail-radar__circle">
            <div className="redlock-detail-radar__web" />
            <div
              className="redlock-detail-radar__shape"
              style={{ clipPath: `polygon(${radarPolygon})` }}
            />
            {radar.map((axis, index) => (
              <div
                key={axis.key}
                className="redlock-detail-radar__axis"
                style={{ '--axis-angle': `${(360 / radar.length) * index}deg` } as CSSProperties}
              >
                <span>{axis.label}</span>
                <strong>{rank(axis.value)}</strong>
              </div>
            ))}
            <div className="redlock-detail-radar__core">
              <span>Tổng</span>
              <strong>{total}</strong>
            </div>
          </div>
        </div>

        <div className="redlock-detail-stats" data-tutorial="player-detail-stats">
          {STAT_GROUPS.map((group) => (
            <section key={group.title} className="redlock-detail-stat-block">
              <h2>{group.title}</h2>
              <div className="redlock-detail-stat-list">
                {group.items.map((key) => (
                  <div key={key} className="redlock-detail-stat-row">
                    <span>{STAT_LABELS[key]}</span>
                    <strong>
                      {stat(card, key)}
                      {Number(card.growthStats?.[key] ?? 0) > 0 ? (
                        <em className="redlock-detail-stat-row__growth">
                          +{Number(card.growthStats?.[key])}
                        </em>
                      ) : null}
                    </strong>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </section>
  );
}
