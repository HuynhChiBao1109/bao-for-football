import { StyleSheet, View } from 'react-native';
import { PlayerStyleBadge } from '@/components/PlayerStyleBadge';
import { useClaimDailyLogin, type DailyLoginReward, type DailyLoginStatus } from '@/hooks/useDailyLogin';
import { formatNumber, useT, type TFunction } from '@/i18n';
import { displayPosition } from '@/lib/formations';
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

function rewardMoney(t: TFunction, amount: number) {
  if (amount >= 1_000_000) {
    return t('hub.dailyMillion', { amount: formatNumber(amount / 1_000_000, { maximumFractionDigits: 1 }) });
  }
  return formatNumber(amount);
}

function DayRow({ reward }: { reward: DailyLoginReward }) {
  const t = useT();
  const claimed = reward.state === 'claimed';
  const today = reward.state === 'claimable';
  const isPlayer = reward.type === 'player';
  const name = isPlayer ? (reward.player?.name ?? reward.label) : rewardMoney(t, reward.amount ?? 0);
  const detail = isPlayer
    ? t(reward.player?.season === 'legend' ? 'hub.dailySpecialPlayerDetail' : 'hub.dailyPlayerDetail', { position: displayPosition(reward.player?.position ?? 'CF') })
    : t('hub.dailyMoneyDetail');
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
          {t('hub.dailyToday')}
        </Txt>
      ) : (
        <Icon name="lock-outline" size={18} tone="smoke" />
      )}
    </View>
  );

  return (
    <Tut id={reward.day === 1 ? 'daily-day1' : undefined}>
      <View accessible accessibilityLabel={t(`hub.dailyDayA11y.${reward.state}`, { day: reward.day, reward: name })}>
        {today ? (
          <Slab shape="leanRight" fill={color.blue}>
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
  // The tour waits for day 1 (Hao Steven) to be claimed.
  useTutMark('daily-day1-claimed', dayOneClaimed);
  useTutMark('daily-login');
  return null;
}

/** Seven days of sign-in rewards. Day 1 is Hao Steven, day 7 Tien Ryan. */
export function DailyLoginSheet({ visible, onClose, status, isLoading, error }: DailyLoginSheetProps) {
  const t = useT();
  const claim = useClaimDailyLogin();
  const shown = claim.data ?? status;
  const claimedReward = claim.data?.claimedReward;

  const actionText = !shown
    ? t('hub.dailyClaim')
    : shown.completed
      ? t('hub.dailyAllClaimed')
      : shown.canClaim
        ? t('hub.dailyClaimDay', { day: shown.nextDay ?? '' })
        : t('hub.dailyClaimedToday');

  const hint = !shown
    ? undefined
    : shown.completed
      ? t('hub.dailyHintAll')
      : shown.canClaim
        ? t('hub.dailyHintWaiting', { day: shown.nextDay ?? '', claimed: shown.claimedDays })
        : t('hub.dailyHintTomorrow', { claimed: shown.claimedDays });

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('hub.dailyTitle')}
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
            shine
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
      {isLoading && !shown ? <Loading label={t('hub.dailyLoading')} /> : null}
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
              {t(claimedReward.alreadyOwned ? 'hub.dailyClaimedNoticeOwned' : 'hub.dailyClaimedNotice', {
                day: claimedReward.day,
                reward: claimedReward.label,
              })}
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
