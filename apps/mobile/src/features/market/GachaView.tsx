import { Pressable, StyleSheet, View } from 'react-native';
import { PlayerStyleBadge } from '@/components/PlayerStyleBadge';
import { formatMoney, useT } from '@/i18n';
import { BRAND_MARK_SOURCE, DEFAULT_PLAYER_SOURCE, resolveMedia, resolvePlayerImage, specialPlayerArt } from '@/lib/referenceImage';
import { deriveIdentityKey } from '@/lib/squadIdentity';
import { uiArt } from '@/lib/uiArt';
import { color, glow, radius, space } from '@/theme';
import type { GachaBanner, GachaResult } from '@/types';
import { Button, EmptyState, GameImage, hapticTap, Loading, Notice, Txt } from '@/ui';
import { GachaResultFacts } from './GachaResultFacts';
import { bannerGivesOnePlayer, bannerIsOpen, expiryLine } from './marketFormat';
import type { GachaSession } from './useGachaSession';

/** The name the player sees for a banner; the code only when the banner is no longer listed. */
export function bannerNameOf(banners: GachaBanner[], code: string) {
  return banners.find((banner) => banner.bannerCode === code)?.bannerName || code;
}

type BannerTileProps = {
  banner: GachaBanner;
  selected: boolean;
  /** Every spin on this banner gives one and the same player. */
  onePlayer: boolean;
  onSelect: (banner: GachaBanner) => void;
};

function BannerTile({ banner, selected, onePlayer, onSelect }: BannerTileProps) {
  const t = useT();
  const open = bannerIsOpen(banner);
  const state = open ? t('market.bannerOpen') : t('market.bannerClosed');
  const gives = onePlayer ? t('market.bannerOnePlayer') : null;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={`${banner.bannerName}. ${expiryLine(banner)}. ${gives ? `${gives} ` : ''}${state}`}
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
        fallback={uiArt('gacha-banner') ?? BRAND_MARK_SOURCE}
        fit={banner.bannerImageUrl || uiArt('gacha-banner') ? 'cover' : 'contain'}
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
        {gives ? (
          <Txt variant="small" tone="ash">
            {gives}
          </Txt>
        ) : null}
        <View style={styles.bannerState}>
          <Txt variant="smallStrong" tone={open ? 'ash' : 'danger'}>
            {state}
          </Txt>
          {selected ? (
            <Txt variant="smallStrong" tone="cyanInk">
              {t('market.bannerSelected')}
            </Txt>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

function LastResult({ result, bannerName }: { result: GachaResult; bannerName: string }) {
  const t = useT();
  return (
    <View style={styles.section}>
      <Txt variant="h2" accessibilityRole="header">
        {t('market.resultTitle')}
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
  const t = useT();
  return (
    <View style={styles.section}>
      <Txt variant="h2" accessibilityRole="header">
        {t('market.historyTitle')}
      </Txt>
      {rolls.length === 0 ? (
        <Txt variant="small" tone="ash">
          {t('market.historyEmpty')}
        </Txt>
      ) : (
        <View>
          {rolls.map((roll, index) => (
            <View
              key={`${roll.bannerCode}-${roll.totalRolls}-${index}`}
              accessible
              accessibilityLabel={t(roll.isSpecial ? 'market.historyRowSpecialA11y' : 'market.historyRowA11y', {
                number: roll.totalRolls,
                name: roll.playerName,
                rarity: roll.rarity,
              })}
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
                  {t('market.historyRowLine', {
                    banner: bannerNameOf(banners, roll.bannerCode),
                    number: roll.totalRolls,
                  })}
                </Txt>
              </View>
              {roll.isSpecial ? (
                <Txt variant="smallStrong" tone="goldInk">
                  {t('market.special')}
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
  const t = useT();
  const { banners, activeBanner } = session;

  if (session.bannersLoading) return <Loading label={t('market.bannersLoading')} />;

  if (banners.length === 0) {
    return session.bannersError ? (
      <EmptyState
        title={t('market.bannersLoadFailed')}
        hint={t('common.errorThenReload', { message: session.bannersError.message })}
        actionLabel={t('common.reload')}
        onAction={() => void session.refetchBanners()}
      />
    ) : (
      <EmptyState
        title={t('market.bannersEmptyTitle')}
        hint={t('market.bannersEmptyHint')}
        actionLabel={t('market.openShop')}
        onAction={onOpenShop}
      />
    );
  }

  return (
    <View style={styles.page}>
      {session.bannersError ? (
        <Notice tone="error">{t('market.bannersStale', { message: session.bannersError.message })}</Notice>
      ) : null}

      <View accessibilityRole="radiogroup" accessibilityLabel={t('market.bannersA11y')} style={styles.banners}>
        {banners.map((banner) => (
          <BannerTile
            key={banner.id}
            banner={banner}
            selected={activeBanner?.id === banner.id}
            onePlayer={bannerGivesOnePlayer(banner, banners)}
            onSelect={session.selectBanner}
          />
        ))}
      </View>

      {activeBanner ? (
        <View style={styles.progress}>
          <View style={styles.figures}>
            <View style={styles.figure}>
              <Txt variant="small" tone="ash">
                {t('market.totalSpins')}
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
            {t('market.pityHint', { banner: activeBanner.bannerName || activeBanner.bannerCode })}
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
  const t = useT();
  return (
    <View style={styles.rollBar}>
      {session.rollError && !session.revealOpen ? <Notice tone="error">{session.rollError}</Notice> : null}
      <Button
        label={t('market.spinOne')}
        size="lg"
        full
        shine
        loading={session.rolling}
        onPress={() => void session.rollOnce()}
      />
      {/* The standing price, never a line about the last spin: it reads the same beside a refused spin. */}
      <Txt variant="small" tone="ash">
        {t('market.spinPrice')}{' '}
        <Txt variant="smallStrong" tone="goldInk">
          {formatMoney(session.spinCost)}
        </Txt>
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: space.xl, paddingTop: space.lg },
  banners: { gap: space.md },
  // The chosen poster is the one that is lit.
  banner: {
    backgroundColor: color.mist,
    borderRadius: radius.md,
    borderLeftWidth: 4,
    borderLeftColor: color.line,
    overflow: 'hidden',
  },
  bannerSelected: { borderLeftColor: color.cyan, boxShadow: glow.cyan },
  bannerPressed: { backgroundColor: color.fog },
  bannerArt: { width: '100%', backgroundColor: color.deep },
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
