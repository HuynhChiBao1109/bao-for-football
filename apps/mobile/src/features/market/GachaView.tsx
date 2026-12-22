import { Pressable, StyleSheet, View } from 'react-native';
import { PlayerStyleBadge } from '@/components/PlayerStyleBadge';
import { formatMoney } from '@/lib/playerProgress';
import { BRAND_MARK_SOURCE, DEFAULT_PLAYER_SOURCE, resolveMedia, resolvePlayerImage, specialPlayerArt } from '@/lib/referenceImage';
import { deriveIdentityKey } from '@/lib/squadIdentity';
import { color, radius, space } from '@/theme';
import type { GachaBanner, GachaResult } from '@/types';
import { Button, EmptyState, GameImage, hapticTap, Loading, Notice, Txt } from '@/ui';
import { GachaResultFacts } from './GachaResultFacts';
import { bannerIsOpen, expiryLine } from './marketFormat';
import type { GachaSession } from './useGachaSession';

/** The name the player sees for a banner; the code only when the banner is no longer listed. */
export function bannerNameOf(banners: GachaBanner[], code: string) {
  return banners.find((banner) => banner.bannerCode === code)?.bannerName || code;
}

type BannerTileProps = {
  banner: GachaBanner;
  selected: boolean;
  onSelect: (banner: GachaBanner) => void;
};

function BannerTile({ banner, selected, onSelect }: BannerTileProps) {
  const open = bannerIsOpen(banner);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={`${banner.bannerName}. ${expiryLine(banner)}. ${open ? 'Đang mở' : 'Đã đóng'}`}
      onPress={() => {
        if (selected) return;
        hapticTap();
        onSelect(banner);
      }}
      style={({ pressed }) => [
        styles.banner,
        selected ? styles.bannerSelected : null,
        pressed && !selected ? styles.bannerPressed : null,
      ]}
    >
      <GameImage
        source={resolveMedia(banner.bannerImageUrl)}
        fallback={BRAND_MARK_SOURCE}
        size={132}
        style={styles.bannerArt}
      />
      <View style={styles.bannerText}>
        <Txt variant="h3" numberOfLines={2}>
          {banner.bannerName}
        </Txt>
        <Txt variant="small" tone="ash">
          {expiryLine(banner)}
        </Txt>
        <View style={styles.bannerState}>
          <Txt variant="smallStrong" tone={open ? 'ash' : 'danger'}>
            {open ? 'Đang mở' : 'Đã đóng'}
          </Txt>
          {selected ? (
            <Txt variant="smallStrong" tone="cyanInk">
              Đã chọn
            </Txt>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

function LastResult({ result, bannerName }: { result: GachaResult; bannerName: string }) {
  return (
    <View style={styles.section}>
      <Txt variant="h2" accessibilityRole="header">
        Kết quả lượt quay
      </Txt>
      <View style={styles.resultHead}>
        <GameImage
          source={specialPlayerArt(deriveIdentityKey(result.playerName)) ?? resolvePlayerImage(result.playerImageUrl)}
          fallback={DEFAULT_PLAYER_SOURCE}
          size={64}
          style={styles.resultArt}
        />
        <View style={styles.resultText}>
          <Txt variant="title" numberOfLines={1}>
            {result.playerName}
          </Txt>
          <PlayerStyleBadge style={result.playStyle} />
        </View>
        <Txt variant="h2" tone={result.isSpecial ? 'goldInk' : 'ink'}>
          {result.rarity}
        </Txt>
      </View>
      <GachaResultFacts result={result} bannerName={bannerName} />
    </View>
  );
}

function History({ rolls, banners }: { rolls: GachaResult[]; banners: GachaBanner[] }) {
  return (
    <View style={styles.section}>
      <Txt variant="h2" accessibilityRole="header">
        Lịch sử quay
      </Txt>
      {rolls.length === 0 ? (
        <Txt variant="small" tone="ash">
          Các lượt quay của phiên này sẽ hiện ở đây. Bấm Quay 1 cầu thủ ở dưới để bắt đầu.
        </Txt>
      ) : (
        <View>
          {rolls.map((roll, index) => (
            <View
              key={`${roll.bannerCode}-${roll.totalRolls}-${index}`}
              accessible
              accessibilityLabel={`Lượt thứ ${roll.totalRolls}: ${roll.playerName}, ${roll.rarity}${
                roll.isSpecial ? ', đặc biệt' : ''
              }`}
              style={styles.roll}
            >
              <Txt variant="h3" tone={roll.isSpecial ? 'goldInk' : 'ink'} numberOfLines={1} style={styles.rollRarity}>
                {roll.rarity}
              </Txt>
              <View style={styles.rollText}>
                <Txt variant="bodyStrong" numberOfLines={1}>
                  {roll.playerName}
                </Txt>
                <Txt variant="small" tone="ash" numberOfLines={1}>
                  {bannerNameOf(banners, roll.bannerCode)}, lượt thứ {roll.totalRolls}
                </Txt>
              </View>
              {roll.isSpecial ? (
                <Txt variant="smallStrong" tone="goldInk">
                  Đặc biệt
                </Txt>
              ) : null}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

/** Banners, progress on the chosen one, the last result and this session's rolls. */
export function GachaView({ session, onOpenShop }: { session: GachaSession; onOpenShop: () => void }) {
  const { banners, activeBanner } = session;

  if (session.bannersLoading) return <Loading label="Đang tải danh sách banner…" />;

  if (banners.length === 0) {
    return session.bannersError ? (
      <EmptyState
        title="Chưa tải được banner"
        hint={`${session.bannersError.message} Kiểm tra mạng rồi tải lại.`}
        actionLabel="Tải lại"
        onAction={() => void session.refetchBanners()}
      />
    ) : (
      <EmptyState
        title="Chưa có banner nào đang mở"
        hint="Banner mới sẽ hiện ở đây khi mở. Trong lúc chờ, bạn có thể mua thẻ huấn luyện ở Shop."
        actionLabel="Mở Shop"
        onAction={onOpenShop}
      />
    );
  }

  return (
    <View style={styles.page}>
      {session.bannersError ? (
        <Notice tone="error">{session.bannersError.message} Đang hiện danh sách banner cũ.</Notice>
      ) : null}

      <View accessibilityRole="radiogroup" accessibilityLabel="Banner đang mở" style={styles.banners}>
        {banners.map((banner) => (
          <BannerTile
            key={banner.id}
            banner={banner}
            selected={activeBanner?.id === banner.id}
            onSelect={session.selectBanner}
          />
        ))}
      </View>

      {activeBanner ? (
        <View style={styles.progress}>
          <View style={styles.figures}>
            <View style={styles.figure}>
              <Txt variant="small" tone="ash">
                Tổng lượt quay
              </Txt>
              <Txt variant="h2">{session.totalRolls}</Txt>
            </View>
            <View style={[styles.figure, styles.figureRight]}>
              <Txt variant="small" tone="ash">
                Pity
              </Txt>
              <Txt variant="h2">{session.pity}</Txt>
            </View>
          </View>
          <Txt variant="small" tone="smoke">
            Pity đếm số lượt quay kể từ cầu thủ đặc biệt gần nhất ở banner {activeBanner.bannerName || activeBanner.bannerCode}.
          </Txt>
        </View>
      ) : null}

      {session.result ? (
        <LastResult result={session.result} bannerName={bannerNameOf(banners, session.result.bannerCode)} />
      ) : null}
      <History rolls={session.history} banners={banners} />
    </View>
  );
}

/** Pinned above the dock: the one action of the gacha tab. */
export function GachaRollBar({ session }: { session: GachaSession }) {
  const lastCost = session.history[0]?.costDeducted;
  return (
    <View style={styles.rollBar}>
      {session.rollError && !session.revealOpen ? <Notice tone="error">{session.rollError}</Notice> : null}
      <Button
        label="Quay 1 cầu thủ"
        size="lg"
        full
        loading={session.rolling}
        onPress={() => void session.rollOnce()}
      />
      {lastCost ? (
        <Txt variant="small" tone="smoke">
          Lượt vừa rồi trừ {formatMoney(Number(lastCost))} vào ngân sách.
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: space.xl, paddingTop: space.lg },
  banners: { gap: space.md },
  // The spine is ink like the well of the artwork, so an unchosen poster keeps both its round corners.
  banner: {
    backgroundColor: color.mist,
    borderRadius: radius.md,
    borderLeftWidth: 4,
    borderLeftColor: color.ink,
    overflow: 'hidden',
  },
  bannerSelected: { borderLeftColor: color.cyan },
  bannerPressed: { backgroundColor: color.fog },
  bannerArt: { width: '100%', backgroundColor: color.ink },
  bannerText: { paddingHorizontal: space.lg, paddingVertical: space.md, gap: 2 },
  bannerState: { flexDirection: 'row', justifyContent: 'space-between', gap: space.md, paddingTop: 2 },
  progress: { gap: space.sm },
  figures: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: color.line,
    paddingVertical: space.md,
  },
  figure: { flex: 1, gap: 2 },
  figureRight: { borderLeftWidth: 1, borderLeftColor: color.line, paddingLeft: space.lg },
  section: { gap: space.md },
  resultHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  resultArt: { borderRadius: radius.sm, backgroundColor: color.mist },
  resultText: { flex: 1, gap: space.xs },
  roll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 60,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  rollRarity: { width: 48 },
  rollText: { flex: 1, gap: 1 },
  rollBar: { gap: space.sm },
});
