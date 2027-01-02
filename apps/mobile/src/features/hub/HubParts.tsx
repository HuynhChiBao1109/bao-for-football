import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import type { useTeam } from '@/hooks/useTeam';
import { formatDate, formatMoney, useT } from '@/i18n';
import { expiryLine } from '@/features/market/marketFormat';
import { DEFAULT_CLUB_SOURCE, resolveMedia } from '@/lib/referenceImage';
import { uiArt, type UiArtSlot } from '@/lib/uiArt';
import { color, font, radius, space, type CardTint, type ColorName } from '@/theme';
import type { GachaBanner } from '@/types';
import { Tut } from '@/tutorial/targets';
import {
  Confetti,
  GameImage,
  Ground,
  hapticTap,
  Icon,
  IconButton,
  Slab,
  TiltCard,
  Txt,
  useCountUp,
  useLively,
  useLoop,
  useReducedMotion,
  type IconName,
} from '@/ui';
import { EASE_IN_OUT, useOnce } from '@/ui/motion';

/**
 * The picture of the hub. It hangs from the top, so a shorter phone loses grass, not faces.
 * The camera pushes in when it opens, then breathes; paper drifts down in front of it.
 */
export function HubBackdrop() {
  const art = uiArt('hub-hero');
  const still = useReducedMotion();
  const push = useOnce(1100);
  const breath = useLoop(still === false, 4800, { yoyo: true, easing: EASE_IN_OUT });
  if (!art) return <Ground />;
  const camera = {
    transform: [
      { translateY: breath.interpolate({ inputRange: [0, 1], outputRange: [0, -7] }) },
      {
        scale: Animated.multiply(
          push.interpolate({ inputRange: [0, 1], outputRange: [1.16, 1] }),
          breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.03] }),
        ),
      },
    ],
  };
  return (
    <View style={styles.backdrop}>
      <Animated.View style={[styles.art, still ? null : camera]}>
        <Image source={art} contentFit="cover" contentPosition="top" style={styles.art} />
      </Animated.View>
      <Confetti />
    </View>
  );
}

function Counter({ icon, tone, label, value }: { icon: IconName; tone: ColorName; label: string; value: string }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={styles.counter}>
      <Icon name={icon} size={20} tone={tone} />
      <Txt variant="figure" tone="white" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={styles.counterText}>
        {value}
      </Txt>
    </View>
  );
}

/** The two things the club collects: money and rank points. */
export function HubCounters({ team }: { team: Pick<ReturnType<typeof useTeam>, 'budget' | 'rankPoint'> }) {
  const t = useT();
  // Money won in a match is counted onto the old sum.
  const budget = Math.round(useCountUp(team.budget));
  return (
    <View style={styles.counters}>
      <Counter icon="circle-multiple" tone="gold" label={t('hub.budget')} value={formatMoney(budget)} />
      <Counter icon="medal" tone="cyanInk" label={t('hub.rankPoints')} value={formatMoney(team.rankPoint)} />
    </View>
  );
}

/** The club, the coach and the two things the club collects. */
export function HubTopBar({ team, onSignOut }: { team: ReturnType<typeof useTeam>; onSignOut: () => void }) {
  const t = useT();
  const router = useRouter();
  return (
    <View style={styles.top}>
      <Tut id="hub-status" style={styles.status}>
        <View style={styles.crest}>
          <GameImage
            source={resolveMedia(team.imgUrl)}
            fallback={DEFAULT_CLUB_SOURCE}
            size={44}
            label={t('hub.crestA11y', { team: team.teamName })}
          />
        </View>
        <View style={styles.name}>
          <Txt variant="h3" tone="white" numberOfLines={2} style={styles.teamName} accessibilityRole="header">
            {team.teamName}
          </Txt>
          {/* logic.md 1.9 OB7: the coach's own name; an account with no name at all gets the plain word alone. */}
          <Txt variant="small" tone="frost" numberOfLines={1}>
            {team.hasManagerName ? t('hub.coachLine', { name: team.managerName }) : team.managerName}
          </Txt>
        </View>
        <HubCounters team={team} />
      </Tut>
      {/* logic.md 29.3 SE1: the way into Settings. */}
      <View style={styles.tools}>
        <IconButton icon="cog" label={t('hub.openSettings')} tone="white" size={22} style={styles.tool} onPress={() => router.push('/settings')} />
        <IconButton icon="logout" label={t('common.signOut')} tone="white" size={20} style={styles.tool} onPress={onSignOut} />
      </View>
    </View>
  );
}

type RailButtonProps = {
  icon: IconName;
  label: string;
  a11y: string;
  /** Something can be collected here now. */
  waiting?: boolean;
  onPress: () => void;
  tut?: string | string[];
};

/** What can be collected shakes now and then, like a parcel with something in it. */
function Shaking({ active, children }: { active: boolean; children: ReactNode }) {
  const lively = useLively();
  const clock = useLoop(active && lively, 2600);
  return (
    <Animated.View
      style={{
        transform: [
          {
            rotate: clock.interpolate({
              inputRange: [0, 0.05, 0.1, 0.15, 0.2, 0.25, 1],
              outputRange: ['0deg', '-15deg', '13deg', '-10deg', '7deg', '0deg', '0deg'],
            }),
          },
          { scale: clock.interpolate({ inputRange: [0, 0.1, 0.25, 1], outputRange: [1, 1.14, 1, 1] }) },
        ],
      }}
    >
      {children}
    </Animated.View>
  );
}

export function RailButton({ icon, label, a11y, waiting, onPress, tut }: RailButtonProps) {
  return (
    <Tut id={tut}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={a11y}
        onPress={() => {
          hapticTap();
          onPress();
        }}
        style={({ pressed }) => [styles.rail, pressed ? styles.railPressed : null]}
      >
        <Shaking active={Boolean(waiting)}>
          <Icon name={icon} size={28} tone={waiting ? 'gold' : 'white'} />
        </Shaking>
        <Txt tone="white" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={styles.railText}>
          {label}
        </Txt>
        {waiting ? (
          <View style={styles.alert}>
            <Txt tone="white" style={styles.alertText}>
              !
            </Txt>
          </View>
        ) : null}
      </Pressable>
    </Tut>
  );
}

/** The banner that is open now, as a poster in the corner of the picture. */
export function BannerPoster({ banner, onPress }: { banner: GachaBanner; onPress: () => void }) {
  const t = useT();
  const narrow = useWindowDimensions().width < 380;
  return (
    <TiltCard
      tint="violet"
      art={uiArt('gacha-banner')}
      icon="cards"
      shine
      onPress={onPress}
      accessibilityLabel={t('hub.bannerA11y', { name: banner.bannerName, expiry: expiryLine(banner) })}
      style={narrow ? styles.posterNarrow : styles.poster}
    >
      <Txt variant="h3" tone="white" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.75} style={styles.posterText}>
        {banner.bannerName}
      </Txt>
      {banner.expiredAt ? (
        <Txt variant="micro" tone="white" numberOfLines={1}>
          {t('hub.bannerUntil', { date: formatDate(banner.expiredAt) ?? '' })}
        </Txt>
      ) : null}
    </TiltCard>
  );
}

/** The mean overall of the starting XI, as the leaderboard counts it (logic.md 1.10). */
export function TeamPower({ value }: { value: number }) {
  const t = useT();
  const shown = value.toFixed(1);
  const counted = useCountUp(value, { fromZero: true, duration: 1100 }).toFixed(1);
  return (
    <View accessible accessibilityLabel={`${t('hub.teamPower')}: ${shown}`}>
      <Slab shape="leanLeft" fill={color.panel} stroke={color.cyan} style={styles.power}>
        <Icon name="lightning-bolt" size={30} tone="gold" />
        <View>
          <Txt variant="small" tone="white">
            {t('hub.teamPower')}
          </Txt>
          <Txt variant="h2" tone="goldInk" style={styles.powerValue}>
            {counted}
          </Txt>
        </View>
      </Slab>
    </View>
  );
}

type ModeCardProps = {
  tint: CardTint;
  slot: UiArtSlot;
  icon: IconName;
  name: string;
  status: string;
  quiet?: boolean;
  onPress: () => void;
};

export function ModeCard({ tint, slot, icon, name, status, quiet, onPress }: ModeCardProps) {
  return (
    <TiltCard
      tint={tint}
      art={uiArt(slot)}
      icon={icon}
      quiet={quiet}
      onPress={onPress}
      accessibilityLabel={`${name}. ${status}`}
      style={styles.mode}
    >
      <Txt variant={quiet ? 'h3' : 'h2'} tone="white" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={styles.posterText}>
        {name}
      </Txt>
      <Txt variant="small" tone="white" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
        {status}
      </Txt>
    </TiltCard>
  );
}

const styles = StyleSheet.create({
  backdrop: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, overflow: 'hidden', pointerEvents: 'none' },
  art: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', pointerEvents: 'none' },

  top: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, paddingHorizontal: space.md, paddingTop: space.sm, height: 92 },
  status: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: 6,
    borderRadius: radius.md,
    backgroundColor: color.panel,
  },
  crest: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 3,
    borderColor: color.cyan,
    backgroundColor: color.deep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { flex: 1 },
  // Two short lines: a club name is longer than the room beside the counters.
  teamName: { fontSize: 19, lineHeight: 23 },
  counters: { gap: 6 },
  counter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    width: 120,
    height: 27,
    paddingHorizontal: 6,
    borderRadius: radius.sm,
    backgroundColor: color.deep,
  },
  counterText: { flex: 1, textAlign: 'right' },
  tools: { gap: 4 },
  tool: { height: 35, borderRadius: radius.sm, backgroundColor: color.panel },

  rail: {
    width: 64,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.panel,
  },
  railPressed: { backgroundColor: color.blueDown },
  railText: { fontFamily: font.bodySemi, fontSize: 11, lineHeight: 14, paddingHorizontal: 2 },
  alert: {
    position: 'absolute',
    right: -7,
    top: -7,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.alert,
  },
  alertText: { fontFamily: font.bodyBold, fontSize: 13, lineHeight: 18 },

  poster: { width: 190, height: 88 },
  // A short line of text less, so the face beside it stays in view.
  posterNarrow: { width: 156, height: 80 },
  posterText: { textShadowColor: color.deep, textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 4 },
  power: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingLeft: space.xl, paddingRight: space.md, paddingVertical: 6 },
  // Wide enough for the whole number, so the plate does not grow while it counts.
  powerValue: { lineHeight: 34, minWidth: 62, fontVariant: ['tabular-nums'] },
  mode: { flex: 1 },
});
