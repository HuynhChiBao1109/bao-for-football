import { useClaimDailyLogin, type DailyLoginStatus } from '../../hooks/useDailyLogin';
import { CheckIcon, CoinIcon, GiftIcon, LockIcon } from '../icons';
import { PlayerStyleBadge } from '../PlayerStyleBadge';
import './DailyLoginPopup.css';

type DailyLoginPopupProps = {
  status?: DailyLoginStatus;
  isLoading: boolean;
  error: Error | null;
};

export function DailyLoginPopup({ status, isLoading, error }: DailyLoginPopupProps) {
  const claim = useClaimDailyLogin();
  const claimedReward = claim.data?.claimedReward;
  const visibleStatus = claim.data ?? status;

  if (isLoading && !visibleStatus) {
    return (
      <div className="daily-login__loading" role="status">
        Đang đồng bộ chuỗi đăng nhập...
      </div>
    );
  }

  if (error && !visibleStatus) {
    return <div className="daily-login__message daily-login__message--error">{error.message}</div>;
  }

  if (!visibleStatus) {
    return null;
  }

  const actionText = visibleStatus.completed
    ? 'Đã hoàn tất 7 ngày'
    : visibleStatus.canClaim
      ? `Nhận quà ngày ${visibleStatus.nextDay}`
      : 'Hôm nay đã nhận thưởng';

  return (
    <div className="daily-login" data-tutorial="daily-login">
      <header className="daily-login__hero">
        <div>
          <h3>7 ngày thức tỉnh</h3>
          <p>
            {visibleStatus.completed
              ? 'Chuỗi đăng nhập đã hoàn tất.'
              : visibleStatus.canClaim
                ? `Phần thưởng ngày ${visibleStatus.nextDay} đã sẵn sàng.`
                : 'Hẹn gặp lại vào ngày tiếp theo.'}
          </p>
        </div>
        <div className="daily-login__count">
          <span>Đã nhận</span>
          <strong>
            {visibleStatus.claimedDays}
            <small>/7</small>
          </strong>
        </div>
      </header>

      <div className="daily-login__grid">
        {visibleStatus.rewards.map((reward) => (
          <article
            key={reward.day}
            className="daily-login-reward"
            data-tutorial={reward.day === 1 ? 'daily-day1' : undefined}
            data-state={reward.state}
            data-type={reward.type}
          >
            <header>
              <span>Ngày {reward.day}</span>
              {reward.state === 'claimed' ? (
                <b className="daily-login-reward__status" aria-label="Đã nhận">
                  <CheckIcon size={14} />
                </b>
              ) : reward.state === 'claimable' ? (
                <b className="daily-login-reward__status">Hôm nay</b>
              ) : (
                <b className="daily-login-reward__status" aria-label="Chưa mở">
                  <LockIcon size={13} />
                </b>
              )}
            </header>

            {reward.type === 'player' ? (
              <div className="daily-login-reward__player">
                <span>{getPlayerInitials(reward.player?.name ?? reward.label)}</span>
                <small>{reward.player?.position ?? 'CF'}</small>
              </div>
            ) : (
              <div className="daily-login-reward__credits" aria-hidden="true">
                <CoinIcon size={24} />
              </div>
            )}

            <strong>
              {reward.type === 'money'
                ? formatRewardMoney(reward.amount ?? 0)
                : reward.player?.name ?? reward.label}
            </strong>
            <small>{reward.type === 'money' ? 'Tiền thưởng' : 'Cầu thủ huyền thoại'}</small>
            {reward.type === 'player' ? (
              <PlayerStyleBadge style={reward.player?.playStyle} compact />
            ) : null}
            {reward.day === 1 && reward.state === 'claimed' ? (
              // logic.md 1.9 TU2: the tour waits for day 1 (Loki) to be claimed.
              <span hidden data-tutorial="daily-day1-claimed" />
            ) : null}
          </article>
        ))}
      </div>

      {claimedReward ? (
        <div className="daily-login__message" data-type={claimedReward.type} role="status">
          Ngày {claimedReward.day}: {claimedReward.label} đã được nhận
          {claimedReward.alreadyOwned ? ' (cầu thủ đã có trong đội)' : ''}.
        </div>
      ) : null}
      {claim.error ? (
        <div className="daily-login__message daily-login__message--error" role="alert">
          {claim.error.message}
        </div>
      ) : null}

      <footer className="daily-login__footer">
        <span>Tiến độ được tính theo giờ Việt Nam.</span>
        <button
          type="button"
          className="game-button-primary"
          data-tutorial="daily-claim"
          disabled={!visibleStatus.canClaim || claim.isPending}
          onClick={() => claim.mutate()}
        >
          <GiftIcon size={18} />
          {claim.isPending ? 'Đang nhận...' : actionText}
        </button>
      </footer>
    </div>
  );
}

function getPlayerInitials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

function formatRewardMoney(amount: number) {
  if (amount >= 1_000_000) {
    return `${Number((amount / 1_000_000).toFixed(1))}M`;
  }
  return amount.toLocaleString('vi-VN');
}
