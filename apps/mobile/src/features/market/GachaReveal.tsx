import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  Easing,
  Pressable,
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
import {
  Burst,
  Button,
  GameImage,
  hapticImpact,
  hapticSuccess,
  hapticTap,
  Notice,
  Portal,
  Shine,
  Sparks,
  Txt,
  useLoop,
  useReducedMotion,
} from '@/ui';
import { EASE_IN_OUT, NATIVE, turn } from '@/ui/motion';
import { GachaResultFacts } from './GachaResultFacts';

const CARD_WIDTH = 176;
const CARD_HEIGHT = 244;
const BURST_SIZE = 620;
/** The card shakes harder and harder before it turns. */
const SHAKE_AT = [0, 0.3, 0.42, 0.54, 0.64, 0.73, 0.81, 0.88, 0.94, 1];
const SHAKE_TO = ['0deg', '1deg', '-2deg', '3deg', '-4deg', '5deg', '-6deg', '7deg', '-7deg', '0deg'];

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
 * The one staged moment of the market: the card flies up face down and shakes with what is
 * inside (longer, in gold light, for a special player), turns over in a flash with sparks, and
 * the player is named. A tap turns it at once; nobody has to sit through it twice.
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
  const charge = useRef(new Animated.Value(0)).current;
  const flash = useRef(new Animated.Value(0)).current;
  const sparks = useRef(new Animated.Value(0)).current;
  const still = useReducedMotion();
  const turnNow = useRef<() => void>(() => undefined);
  // Afterwards the card hangs in the air and the rays go round it, slowly.
  const float = useLoop(faceUp && still === false, 2200, { yoyo: true, easing: EASE_IN_OUT });
  const spin = useLoop(faceUp && still === false, 60000);
  const special = result.isSpecial;

  useEffect(() => {
    if (still === null) return undefined;
    let cancelled = false;
    let turned = false;
    let running: Animated.CompositeAnimation | null = null;
    let afterglow: ReturnType<typeof setTimeout> | null = null;

    function turnOver() {
      if (cancelled || turned) return;
      turned = true;
      running?.stop();
      rise.setValue(1);
      fold.setValue(0);
      charge.setValue(0);
      flash.setValue(1);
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
        Animated.timing(flash, { toValue: 0, duration: 420, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }),
        Animated.timing(sparks, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }),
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

    if (still) {
      rise.setValue(1);
      tilt.setValue(1);
      details.setValue(1);
      setFaceUp(true);
      hapticImpact();
      return undefined;
    }
    turnNow.current = turnOver;
    running = Animated.sequence([
      Animated.timing(rise, {
        toValue: 1,
        duration: 460,
        easing: Easing.out(Easing.back(1.3)),
        useNativeDriver: NATIVE,
      }),
      Animated.timing(charge, {
        toValue: 1,
        duration: special ? 1100 : 480,
        easing: Easing.in(Easing.quad),
        useNativeDriver: NATIVE,
      }),
      Animated.timing(fold, { toValue: 0, duration: 130, easing: Easing.in(Easing.quad), useNativeDriver: NATIVE }),
    ]);
    running.start(({ finished }) => {
      if (finished) turnOver();
    });

    return () => {
      cancelled = true;
      running?.stop();
      if (afterglow) clearTimeout(afterglow);
    };
  }, [charge, details, flash, fold, rise, sparks, special, still, tilt]);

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
          {/* The focus lines burst out with the face of the card, gold when it is special. */}
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              {
                opacity: details,
                transform: [
                  { scale: details.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) },
                  { rotate: turn(spin) },
                ],
              },
            ]}
          >
            <Burst size={BURST_SIZE} tone={special ? 'gold' : 'cyan'} />
          </Animated.View>
          <Sparks value={sparks} radius={220} gold={special} />
          <Animated.View
            style={{
              transform: [
                { translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [height * 0.6, 0] }) },
                { translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -7] }) },
                { rotate: tilt.interpolate({ inputRange: [0, 1], outputRange: ['-9deg', '0deg'] }) },
                { rotate: charge.interpolate({ inputRange: SHAKE_AT, outputRange: SHAKE_TO }) },
                { scale: charge.interpolate({ inputRange: [0, 1], outputRange: [1, 1.1] }) },
                { scaleX: fold },
              ],
            }}
          >
            {faceUp ? <CardFront result={result} /> : <CardBack />}
            {/* Gold light leaks out of a special card before it turns. */}
            {special && !faceUp ? <Animated.View style={[styles.leak, { opacity: charge }]} /> : null}
            {special && faceUp ? <Shine every={3200} inset={2} /> : null}
            <Animated.View style={[styles.flash, { opacity: flash }]} />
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
      {faceUp ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('market.revealTurn')}
          style={StyleSheet.absoluteFill}
          onPress={() => {
            hapticTap();
            turnNow.current();
          }}
        />
      )}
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
  leak: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    borderRadius: radius.md,
    borderWidth: 3,
    borderColor: color.gold,
    boxShadow: glow.gold,
    pointerEvents: 'none',
  },
  flash: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    borderRadius: radius.md,
    backgroundColor: color.white,
    pointerEvents: 'none',
  },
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
