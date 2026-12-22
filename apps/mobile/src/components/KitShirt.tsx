import { memo } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { ClipPath, Defs, G, Path, Polygon, Rect } from 'react-native-svg';
import { useT } from '@/i18n';
import { kitColourName, kitPatternLabel } from '@/lib/kit';
import { color } from '@/theme';
import type { KitDesign } from '@/types';
import { Txt } from '@/ui';

/** The shirt from the front, in a 100 by 100 box: collar, two short sleeves, the body. */
const SHIRT = 'M38 8 Q50 21 62 8 L96 28 L85 46 L74 38 L74 94 L26 94 L26 38 L15 46 L4 28 Z';
const COLLAR = 'M38 8 Q50 21 62 8';
const CUFFS = 'M96 28 L85 46 M4 28 L15 46';
/** Body stripes are a fifth of the body wide; the middle one keeps the primary colour. */
const STRIPES = [-2.8, 16.4, 35.6, 54.8, 74, 93.2];
const HOOPS = [24, 44, 64, 84];
const SASH = '32.6,0.8 17.2,10 71.4,101.2 86.8,92';

type KitShirtProps = {
  kit: KitDesign;
  /** Width and height in points. */
  size?: number;
  /** Drawn on the chest when given. */
  number?: number | string | null;
  /** Said by a screen reader in front of the description ("Áo sân nhà"). */
  label?: string;
  /** The line round the shirt: ink on a light plane (the default), white on an ink plane. */
  outline?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * One shirt of a kit (logic.md 6.6 KT1): the primary colour, the pattern in the
 * secondary colour, collar and cuffs in the secondary colour, and the number
 * in the number colour. A patterned shirt carries its number on a plain patch,
 * the way striped shirts do, so the number is read against the primary colour.
 */
export const KitShirt = memo(function KitShirt({
  kit,
  size = 96,
  number,
  label,
  outline = color.ink,
  style,
}: KitShirtProps) {
  // Memoised, so it reads the language itself (the names below are read as it renders).
  const t = useT();
  const shown = number === undefined || number === null || number === '' ? '' : String(number);
  const facts = {
    label: label ?? '',
    pattern: kitPatternLabel(kit.pattern).toLowerCase(),
    primary: kitColourName(kit.primary).toLowerCase(),
    secondary: kitColourName(kit.secondary).toLowerCase(),
    number: shown,
    numberColour: kitColourName(kit.number).toLowerCase(),
  };
  const spoken = label
    ? t(shown ? 'kit.shirtLabelledNumberedA11y' : 'kit.shirtLabelledA11y', facts)
    : t(shown ? 'kit.shirtNumberedA11y' : 'kit.shirtA11y', facts);

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={spoken} style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <ClipPath id="kit-shirt">
            <Path d={SHIRT} />
          </ClipPath>
        </Defs>
        <G clipPath="url(#kit-shirt)">
          <Rect x={0} y={0} width={100} height={100} fill={kit.primary} />
          {kit.pattern === 'stripes'
            ? STRIPES.map((x) => <Rect key={x} x={x} y={0} width={9.6} height={100} fill={kit.secondary} />)
            : null}
          {kit.pattern === 'hoops'
            ? HOOPS.map((y) => <Rect key={y} x={0} y={y} width={100} height={10} fill={kit.secondary} />)
            : null}
          {kit.pattern === 'halves' ? <Rect x={50} y={0} width={50} height={100} fill={kit.secondary} /> : null}
          {kit.pattern === 'sash' ? <Polygon points={SASH} fill={kit.secondary} /> : null}
          <Path d={CUFFS} stroke={kit.secondary} strokeWidth={7} fill="none" />
          {shown && kit.pattern !== 'solid' ? (
            <Rect x={33} y={40} width={34} height={36} rx={3} fill={kit.primary} />
          ) : null}
        </G>
        <Path d={COLLAR} stroke={kit.secondary} strokeWidth={5} strokeLinecap="round" fill="none" />
        {/* The outline keeps a white shirt on a white page and an ink shirt on an ink plane. */}
        <Path d={SHIRT} stroke={outline} strokeWidth={size < 40 ? 3 : 1.6} strokeLinejoin="round" fill="none" />
      </Svg>
      {shown ? (
        <View style={[styles.number, { top: size * 0.4, height: size * 0.36 }]}>
          <Txt
            variant="figure"
            numberOfLines={1}
            style={{ color: kit.number, fontSize: size * 0.3, lineHeight: size * 0.36 }}
          >
            {shown}
          </Txt>
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  number: { position: 'absolute', left: 0, right: 0, alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' },
});
