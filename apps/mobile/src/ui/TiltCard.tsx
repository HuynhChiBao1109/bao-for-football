import { useId, useRef, useState, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { ClipPath, Defs, G, Image as SvgImage, LinearGradient, Polygon, Stop } from 'react-native-svg';
import { cardTint, space, type CardTint } from '@/theme';
import { hapticTap } from './haptics';
import { Icon, type IconName } from './Icon';
import { NATIVE } from './motion';
import { Shine } from './Moving';

/** How far the top right corner rises above the left one, and how far the sides lean (points). */
const RISE = 12;
const SIDE = 10;
/** Room for the light around the edge. */
const HALO = 8;
const HALO_RINGS = [
  { width: 14, opacity: 0.1 },
  { width: 9, opacity: 0.16 },
  { width: 5, opacity: 0.26 },
];

type TiltCardProps = {
  tint: CardTint;
  /** Picture that fills the card (lib/uiArt); without one the card shows `icon` large. */
  art?: number | null;
  icon: IconName;
  onPress: () => void;
  accessibilityLabel: string;
  /** No light around it: a mode that is not open yet, a secondary strip. */
  quiet?: boolean;
  /** A band of light crosses it: the one door to take next. */
  shine?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

/**
 * A door to a part of the game: a poster hung at an angle, with a lit edge. The words lie on the
 * dark side of it and lean with the top edge.
 */
export function TiltCard({ tint, art, icon, onPress, accessibilityLabel, quiet, shine, style, children }: TiltCardProps) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const scale = useRef(new Animated.Value(1)).current;
  const colors = cardTint[tint];
  const { w, h } = size;
  const outline = `${SIDE},${RISE} ${w},0 ${w - SIDE},${h - RISE} 0,${h}`;
  const turn = w > 0 ? -(Math.atan(RISE / w) * 180) / Math.PI : 0;

  function handleLayout(event: LayoutChangeEvent) {
    const { width, height } = event.nativeEvent.layout;
    if (Math.abs(width - w) > 0.5 || Math.abs(height - h) > 0.5) setSize({ w: width, h: height });
  }

  /** It gives under the finger and springs back. */
  function press(down: boolean) {
    Animated.spring(scale, { toValue: down ? 0.94 : 1, friction: down ? 9 : 4, tension: 160, useNativeDriver: NATIVE }).start();
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onLayout={handleLayout}
      onPress={() => {
        hapticTap();
        onPress();
      }}
      onPressIn={() => press(true)}
      onPressOut={() => press(false)}
      style={style}
    >
      <Animated.View style={[styles.card, { transform: [{ scale }] }]}>
        {w > 0 && h > 0 ? (
          <View style={styles.plane}>
            <Svg width={w + HALO * 2} height={h + HALO * 2} viewBox={`${-HALO} ${-HALO} ${w + HALO * 2} ${h + HALO * 2}`}>
              <Defs>
                <LinearGradient id={`fill${id}`} x1="0" y1="1" x2="1" y2="0">
                  <Stop offset="0" stopColor={colors.dark} />
                  <Stop offset="0.55" stopColor={colors.base} />
                  <Stop offset="1" stopColor={colors.bright} />
                </LinearGradient>
                <LinearGradient id={`veil${id}`} x1="0" y1="1" x2="0.8" y2="0">
                  <Stop offset="0" stopColor={colors.dark} stopOpacity={0.94} />
                  <Stop offset="0.5" stopColor={colors.dark} stopOpacity={0.55} />
                  <Stop offset="1" stopColor={colors.dark} stopOpacity={0} />
                </LinearGradient>
                <ClipPath id={`clip${id}`}>
                  <Polygon points={outline} />
                </ClipPath>
              </Defs>
              {quiet
                ? null
                : HALO_RINGS.map((ring) => (
                    <Polygon
                      key={ring.width}
                      points={outline}
                      fill="none"
                      stroke={colors.edge}
                      strokeWidth={ring.width}
                      strokeOpacity={ring.opacity}
                      strokeLinejoin="round"
                    />
                  ))}
              <Polygon points={outline} fill={`url(#fill${id})`} />
              <G clipPath={`url(#clip${id})`}>
                {art ? (
                  <>
                    <SvgImage href={art} width={w} height={h} preserveAspectRatio="xMidYMid slice" />
                    <Polygon points={outline} fill={`url(#veil${id})`} />
                  </>
                ) : (
                  // Shards of light, until the picture is there.
                  <>
                    <Polygon points={`${w * 0.5},${h} ${w * 0.86},0 ${w * 0.95},0 ${w * 0.66},${h}`} fill={colors.edge} opacity={0.16} />
                    <Polygon points={`${w * 0.74},${h} ${w * 1.02},0 ${w * 1.04},0 ${w * 0.78},${h}`} fill={colors.edge} opacity={0.3} />
                    <Polygon points={`${w * 0.34},${h} ${w * 0.62},0 ${w * 0.64},0 ${w * 0.36},${h}`} fill={colors.edge} opacity={0.22} />
                  </>
                )}
              </G>
              <Polygon points={outline} fill="none" stroke={colors.edge} strokeWidth={quiet ? 1 : 2} strokeLinejoin="round" />
            </Svg>
          </View>
        ) : null}
        {art ? null : (
          <View style={styles.icon}>
            <Icon name={icon} size={Math.max(34, Math.min(104, Math.round(h * 0.62)))} tone="white" />
          </View>
        )}
        <View style={[styles.words, { transform: [{ rotate: `${turn}deg` }] }]}>{children}</View>
        {shine ? <Shine inset={RISE} /> : null}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, justifyContent: 'flex-end' },
  plane: { position: 'absolute', left: -HALO, top: -HALO, pointerEvents: 'none' },
  icon: { position: 'absolute', right: space.md, top: RISE, bottom: RISE, justifyContent: 'center', opacity: 0.34, pointerEvents: 'none' },
  words: { paddingLeft: space.lg, paddingRight: space.lg, paddingBottom: RISE + 2 },
});
