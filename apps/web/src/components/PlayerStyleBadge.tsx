import {
  getPlayerStylePositions,
  isPlayerStyleActive,
  isPlayerStyleKey,
  PLAYER_STYLE_INFO,
} from '../lib/playerStyle';
import './PlayerStyleBadge.css';

/**
 * logic.md 5.10 ST8: the card's player style. With `position` (the slot he
 * plays), the badge is greyed out when the style does not work there (ST3).
 */
export function PlayerStyleBadge({
  style,
  position,
  compact = false,
  showEmpty = false,
}: {
  style?: string | null;
  position?: string | null;
  /** Vietnamese name only (the full name stays in the tooltip). */
  compact?: boolean;
  /** Show "No style" instead of nothing. */
  showEmpty?: boolean;
}) {
  if (!isPlayerStyleKey(style)) {
    return showEmpty ? (
      <span className="player-style-badge" data-empty="true">
        No style
      </span>
    ) : null;
  }
  const info = PLAYER_STYLE_INFO[style];
  const inactive = Boolean(position) && !isPlayerStyleActive(style, position);
  const fullName = `${info.vi} · ${info.en}`;
  return (
    <span
      className="player-style-badge"
      data-inactive={inactive}
      data-compact={compact}
      title={
        inactive
          ? `${fullName}: không hoạt động ở vị trí ${String(position).toUpperCase()}`
          : fullName
      }
    >
      {compact ? info.vi : fullName}
    </span>
  );
}

/** ST8: the style block of the player profile. */
export function PlayerStyleDetail({
  style,
  position,
}: {
  style?: string | null;
  /** His main position: says whether the style works there. */
  position?: string | null;
}) {
  if (!isPlayerStyleKey(style)) {
    return (
      <section className="player-style-detail" data-empty="true" aria-label="Style cầu thủ">
        <header>
          <span>Style cầu thủ</span>
          <strong>No style</strong>
        </header>
        <p>Cầu thủ này không có style riêng: đá theo chiến thuật của đội.</p>
      </section>
    );
  }
  const info = PLAYER_STYLE_INFO[style];
  const inactive = Boolean(position) && !isPlayerStyleActive(style, position);
  return (
    <section className="player-style-detail" data-inactive={inactive} aria-label="Style cầu thủ">
      <header>
        <span>Style cầu thủ</span>
        <strong>
          {info.vi} <small>· {info.en}</small>
        </strong>
      </header>
      {inactive ? (
        <p className="player-style-detail__warn">
          Không hoạt động ở vị trí {String(position).toUpperCase()}
        </p>
      ) : null}
      <dl>
        <dt>Đặc trưng</dt>
        <dd>{info.traits}</dd>
        <dt>Điểm mạnh</dt>
        <dd>{info.strengths}</dd>
        <dt>Điểm yếu</dt>
        <dd>{info.weaknesses}</dd>
        <dt>Hợp với</dt>
        <dd>{info.pairsWith}</dd>
        <dt>Hoạt động ở</dt>
        <dd>{getPlayerStylePositions(style).join(', ')}</dd>
      </dl>
    </section>
  );
}
