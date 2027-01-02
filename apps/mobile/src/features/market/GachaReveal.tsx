import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  BackHandler,
  Easing,
  Platform,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Wordmark } from '@/components/Brand';
import { PlayerStyleBadge } from '@/components/PlayerStyleBadge';
import { useT } from '@/i18n';
import { DEFAULT_PLAYER_SOURCE, resolvePlayerImage, specialPlayerArt } from '@/lib/referenceImage';
import { deriveIdentityKey } from '@/lib/squadIdentity';
import { uiArt } from '@/lib/uiArt';
import { color, glow, radius, space } from '@/theme';
import type { GachaResult } from '@/types';
import { Burst, Button, GameImage, hapticImpact, hapticSuccess, Notice, Portal, Txt } from '@/ui';
import { GachaResultFacts } from './GachaResultFacts';

const CARD_WIDTH = 176;
const CARD_HEIGHT = 244;
const BURST_SIZE = 620;
const NATIVE = Platform.OS !== 'web';

/** The back of the card is the mark: the name on a blue card. */
function CardBack() {
  return (
    <View style={[styles.card, styles.cardBack]}>
      <Wordmark size={72} />
    </View>
  );
}

function CardFront({ result }: { result: GachaResult }) {
  const t = useT();
  return (
    <View style={[styles.card, result.isSpecial ? styles.cardSpecial : styles.cardPlain]}>
      <GameImage
        source={specialPlayerArt(deriveIdentityKey(result.playerName)) ?? resolvePlayerImage(result.playerImageUrl)}
        fallback={DEFAULT_PLAYER_SOURCE}
        size={CARD_WIDTH - 28}
        label={t('market.playerImageA11y', { name: result.playerName })}
        style={styles.portrait}
      />
      <View style={styles.cardFoot}>
        <Txt variant="h1" tone={result.isSpecial ? 'deep' : 'ink'} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={styles.rarity}>
          {result.rarity}
        </Txt>
        {result.isSpecial ? (
          <Txt variant="smallStrong" tone="deep" numberOfLines={1}>
            {t('market.special')}
          </Txt>
        ) : null}
      </View>
    </View>
  );
}

type RevealProps = {
  result: GachaResult;
  /** The banner as the player knows it. */
  bannerName?: string;
  /** A failed "Quay tiếp" is explained here, where the button is. */
  error: string;
  rolling: boolean;
  onRollAgain: () => void;
  onClose: () => void;
};

/**
 * The one staged moment of the market: the blue card comes up face down,
 * turns over, and the player it holds is named.
 */
function RevealStage({ result, bannerName, error, rolling, onRollAgain, onClose }: RevealProps) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [faceUp, setFaceUp] = useState(false);
  const rise = useRef(new Animated.Value(0)).current;
  const fold = useRef(new Animated.Value(1)).current;
  const tilt = useRef(new Animated.Value(0)).current;
  const details = useRef(new Animated.Value(0)).current;
  const special = result.isSpecial;

  useEffect(() => {
    let cancelled = false;
    let running: Animated.CompositeAnimation | null = null;
    let afterglow: ReturnType<typeof setTimeout> | null = null;

    function turnOver() {
      if (cancelled) return;
      setFaceUp(true);
      hapticImpact();
      if (special) afterglow = setTimeout(hapticSuccess, 240);
      running = Animated.parallel([
        Animated.timing(fold, {
          toValue: 1,
          duration: 240,
          easing: Easing.out(Easing.back(1.6)),
          useNativeDriver: NATIVE,
        }),
        Animated.timing(tilt, { toValue: 1, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }),
        Animated.sequence([
          Animated.delay(160),
          Animated.timing(details, {
            toValue: 1,
            duration: 260,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: NATIVE,
          }),
        ]),
      ]);
      running.start();
    }

    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduceMotion) => {
        if (cancelled) return;
        if (reduceMotion) {
          rise.setValue(1);
          tilt.setValue(1);
          details.setValue(1);
          setFaceUp(true);
          hapticImpact();
          return;
        }
        running = Animated.sequence([
          Animated.timing(rise, {
            toValue: 1,
            duration: 460,
            easing: Easing.out(Easing.back(1.3)),
            useNativeDriver: NATIVE,
          }),
          Animated.delay(280),
          Animated.timing(fold, { toValue: 0, duration: 150, easing: Easing.in(Easing.quad), useNativeDriver: NATIVE }),
        ]);
        running.start(({ finished }) => {
          if (finished) turnOver();
        });
      });

    return () => {
      cancelled = true;
      running?.stop();
      if (afterglow) clearTimeout(afterglow);
    };
  }, [details, fold, rise, special, tilt]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (faceUp && !rolling) onClose();
      return true;
    });
    return () => subscription.remove();
  }, [faceUp, onClose, rolling]);

  return (
    <ScrollView
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + space.xl, paddingBottom: insets.bottom + space.xl },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.column}>
        <View style={styles.stage}>
          {/* The focus lines arrive with the face of the card, gold when it is special. */}
          <Animated.View style={[StyleSheet.absoluteFill, { opacity: details }]}>
            <Burst size={BURST_SIZE} tone={special ? 'gold' : 'cyan'} />
          </Animated.View>
          <Animated.View
            style={{
              transform: [
                { translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [height * 0.6, 0] }) },
                { rotate: tilt.interpolate({ inputRange: [0, 1], outputRange: ['-9deg', '0deg'] }) },
                { scaleX: fold },
              ],
            }}
          >
            {faceUp ? <CardFront result={result} /> : <CardBack />}
          </Animated.View>
        </View>

        <Animated.View
          accessibilityLiveRegion="polite"
          style={[
            styles.details,
            { pointerEvents: faceUp ? 'auto' : 'none' },
            {
              opacity: details,
              transform: [{ translateY: details.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }],
            },
          ]}
        >
          <View style={styles.name}>
            <Txt
              variant="h1"
              tone="white"
              numberOfLines={2}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
              accessibilityRole="header"
            >
              {result.playerName}
            </Txt>
            <Txt variant="small" tone={special ? 'gold' : 'frost'}>
              {special ? t('market.revealSpecialJoined') : t('market.revealJoined')}
            </Txt>
            <PlayerStyleBadge style={result.playStyle} />
          </View>

          <GachaResultFacts result={result} bannerName={bannerName} onInk />

          {error ? <Notice tone="error">{error}</Notice> : null}

          <View style={styles.actions}>
            <Button label={t('market.revealDone')} variant="quiet" size="lg" disabled={rolling} onPress={onClose} />
            <Button
              label={t('market.spinAgain')}
              size="lg"
              loading={rolling}
              onPress={onRollAgain}
              style={styles.grow}
            />
          </View>
        </Animated.View>
      </View>
    </ScrollView>
  );
}

/** The picture stays clear around the card and goes dark under the facts. */
function StageVeil() {
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id="stageVeil" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0.3" stopColor={color.deep} stopOpacity={0} />
          <Stop offset="0.45" stopColor={color.deep} stopOpacity={0.86} />
          <Stop offset="1" stopColor={color.deep} stopOpacity={0.94} />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#stageVeil)" />
    </Svg>
  );
}

/** The deep stage stays up between rolls; only the card and its facts start over. */
function RevealShell({ result, ...rest }: RevealProps) {
  const backdrop = useRef(new Animated.Value(0)).current;
  const stage = uiArt('gacha-stage');

  useEffect(() => {
    const fade = Animated.timing(backdrop, { toValue: 1, duration: 180, useNativeDriver: NATIVE });
    fade.start();
    return () => fade.stop();
  }, [backdrop]);

  return (
    <View accessibilityViewIsModal style={StyleSheet.absoluteFill}>
      {/* The clock and battery turn white while the ink stage is under them. */}
      <StatusBar style="light" />
      <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: backdrop }]}>
        {stage ? (
          <>
            <Image source={stage} contentFit="cover" contentPosition="top" style={StyleSheet.absoluteFill} />
            <StageVeil />
          </>
        ) : null}
      </Animated.View>
      <RevealStage key={`${result.bannerCode}:${result.totalRolls}`} result={result} {...rest} />
    </View>
  );
}

/** Drawn through the portal, so it covers the dock but stays under the guided tour. */
export function GachaReveal({
  result,
  visible,
  ...rest
}: Omit<RevealProps, 'result'> & { result: GachaResult | null; visible: boolean }) {
  if (!visible || !result) return null;
  return (
    <Portal>
      <RevealShell result={result} {...rest} />
    </Portal>
  );
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: color.deep },
  content: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xl },
  column: { width: '100%', maxWidth: 420, gap: space.lg },
  stage: { height: CARD_HEIGHT + space.xl, alignItems: 'center', justifyContent: 'center' },
  card: {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    borderRadius: radius.md,
    borderWidth: 2,
    overflow: 'hidden',
  },
  cardPlain: { backgroundColor: color.blue, borderColor: color.cyan, boxShadow: glow.cyan },
  cardSpecial: { backgroundColor: color.gold, borderColor: color.white, boxShadow: glow.gold },
  cardBack: { backgroundColor: color.blue, borderColor: color.cyan, boxShadow: glow.cyan, alignItems: 'center', justifyContent: 'center' },
  portrait: { margin: 12, borderRadius: radius.sm, backgroundColor: color.deep },
  cardFoot: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingBottom: 8,
    gap: space.sm,
  },
  // A long rarity name shrinks to fit: it never pushes "Đặc biệt" onto two lines.
  rarity: { flexShrink: 1 },
  details: { gap: space.lg },
  name: { gap: space.xs },
  actions: { flexDirection: 'row', gap: space.md },
  grow: { flex: 1 },
});
