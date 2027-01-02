import { Text, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { BRAND_FULL_NAME, BRAND_NAME } from '@/lib/brand';
import { color, font, type ColorName } from '@/theme';
import { Slab } from '@/ui';

type WordmarkProps = {
  /** Font size. The capitals are about 0.7 of it tall. */
  size?: number;
  /** Colour of the B and the F. */
  letters?: ColorName;
  /** Colour of the 4. */
  four?: ColorName;
  style?: StyleProp<TextStyle>;
};

/**
 * The name as the logo draws it: B and F in one colour, the 4 in another.
 * The defaults are for a blue plane. On the ground, use <BrandMark>, which brings its own plane.
 */
export function Wordmark({ size = 56, letters = 'ink', four = 'cyan', style }: WordmarkProps) {
  return (
    <Text
      accessibilityLabel={`${BRAND_NAME}, ${BRAND_FULL_NAME}`}
      allowFontScaling={false}
      numberOfLines={1}
      style={[
        {
          fontFamily: font.display,
          fontSize: size,
          lineHeight: Math.round(size * 1.14),
          letterSpacing: size * 0.012,
          color: color[letters],
        },
        style,
      ]}
    >
      B<Text style={{ color: color[four] }}>4</Text>F
    </Text>
  );
}

/** The mark: the name on one blue plane that leans with the letters. */
export function BrandMark({ height = 64, style }: { height?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <Slab
      shape="skew"
      fill={color.blue}
      style={[
        { height, paddingHorizontal: Math.round(height * 0.36), justifyContent: 'center', alignSelf: 'flex-start' },
        style,
      ]}
    >
      <Wordmark size={Math.round(height * 0.66)} />
    </Slab>
  );
}
