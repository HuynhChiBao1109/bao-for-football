import { StyleSheet, View } from 'react-native';
import { PlayerStyleBadge } from '@/components/PlayerStyleBadge';
import { useClaimDailyLogin, type DailyLoginReward, type DailyLoginStatus } from '@/hooks/useDailyLogin';
import { color, space } from '@/theme';
import { Tut, useTutMark } from '@/tutorial/targets';
import { Button, hapticSuccess, Icon, Loading, Notice, Sheet, Slab, Txt } from '@/ui';

type DailyLoginSheetProps = {
  visible: boolean;
  onClose: () => void;
  status?: DailyLoginStatus;
  isLoading: boolean;
  error: Error | null;
};

function rewardMoney(amount: number) {
  if (amount >= 1_000_000) {
    return `${(amount / 1_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} triệu`;
  }
  return amount.toLocaleString('vi-VN');
}

function DayRow({ reward }: { reward: DailyLoginReward }) {
  const claimed = reward.state === 'claimed';
  const today = reward.state === 'claimable';
  const isPlayer = reward.type === 'player';
  const name = isPlayer ? (reward.player?.name ?? reward.label) : rewardMoney(reward.amount ?? 0);
  const detail = isPlayer
    ? `Cầu thủ huyền thoại, ${String(reward.player?.position ?? 'CF').toUpperCase()}`
    : 'Tiền thưởng';
  // Ink on the cyan plane of today and on the white rows still to come.
  const ink = claimed ? 'ash' : 'ink';

  const body = (
    <View style={styles.dayRow}>
      <Txt variant="h2" tone={claimed ? 'smoke' : 'ink'} style={styles.dayNumber}>
        {reward.day}
      </Txt>
      <View style={styles.dayText}>
        <Txt variant="title" tone={ink} numberOfLines={1}>
          {name}
        </Txt>
        <Txt variant="small" tone={today ? 'ink' : 'ash'}>
          {detail}
        </Txt>
        {isPlayer && !today ? <PlayerStyleBadge style={reward.player?.playStyle} compact /> : null}
      </View>
      {claimed ? (
        <Icon name="check-bold" size={20} tone="ok" />
      ) : today ? (
        <Txt variant="smallStrong" tone="ink">
          Hôm nay
        </Txt>
      ) : (
        <Icon name="lock-outline" size={18} tone="smoke" />
      )}
    </View>
  );

  return (
    <Tut id={reward.day === 1 ? 'daily-day1' : undefined}>
      <View
        accessible
        accessibilityLabel={`Ngày ${reward.day}: ${name}. ${claimed ? 'Đã nhận' : today ? 'Nhận được hôm nay' : 'Chưa mở'}`}
      >
        {today ? (
          <Slab shape="leanRight" fill={color.cyan}>
            {body}
          </Slab>
        ) : (
          <View style={styles.dayPlain}>{body}</View>
        )}
      </View>
    </Tut>
  );
}

function ClaimedMarks({ status }: { status: DailyLoginStatus }) {
  const dayOneClaimed = status.rewards.some((reward) => reward.day === 1 && reward.state === 'claimed');
  // The tour waits for day 1 (Loki) to be claimed.
  useTutMark('daily-day1-claimed', dayOneClaimed);
  useTutMark('daily-login');
  return null;
}

/** Seven days of sign-in rewards. Day 1 is Loki. */
export function DailyLoginSheet({ visible, onClose, status, isLoading, error }: DailyLoginSheetProps) {
  const claim = useClaimDailyLogin();
  const shown = claim.data ?? status;
  const claimedReward = claim.data?.claimedReward;

  const actionText = !shown
    ? 'Nhận quà'
    : shown.completed
      ? 'Đã nhận đủ 7 ngày'
      : shown.canClaim
        ? `Nhận quà ngày ${shown.nextDay}`
        : 'Hôm nay đã nhận';

  const hint = !shown
    ? undefined
    : shown.completed
      ? 'Bạn đã nhận đủ quà của 7 ngày.'
      : shown.canClaim
        ? `Quà ngày ${shown.nextDay} đang chờ. Đã nhận ${shown.claimedDays}/7 ngày.`
        : `Đã nhận ${shown.claimedDays}/7 ngày. Quay lại vào ngày mai, tính theo giờ Việt Nam.`;

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Điểm danh 7 ngày"
      hint={hint}
      tutMarks={['club-modal']}
      tutClose="club-modal-close"
      footer={
        <Tut id="daily-claim">
          <Button
            label={actionText}
            icon="gift-outline"
            size="lg"
            full
            disabled={!shown?.canClaim}
            loading={claim.isPending}
            onPress={() =>
              claim.mutate(undefined, {
                onSuccess: () => hapticSuccess(),
              })
            }
          />
        </Tut>
      }
    >
      {isLoading && !shown ? <Loading label="Đang xem chuỗi điểm danh…" /> : null}
      {error && !shown ? <Notice tone="error">{error.message}</Notice> : null}
      {shown ? (
        <>
          <ClaimedMarks status={shown} />
          <View style={styles.days}>
            {shown.rewards.map((reward) => (
              <DayRow key={reward.day} reward={reward} />
            ))}
          </View>
          {claimedReward ? (
            <Notice tone="gold">
              Đã nhận quà ngày {claimedReward.day}: {claimedReward.label}
              {claimedReward.alreadyOwned ? ' (cầu thủ đã có trong đội)' : ''}.
            </Notice>
          ) : null}
          {claim.error ? <Notice tone="error">{claim.error.message}</Notice> : null}
        </>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  days: { gap: 2 },
  dayPlain: { borderBottomWidth: 1, borderBottomColor: color.line },
  dayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 62,
    paddingVertical: space.sm,
    paddingLeft: space.md,
    paddingRight: space.xl,
  },
  dayNumber: { width: 30 },
  dayText: { flex: 1, gap: 1 },
});
