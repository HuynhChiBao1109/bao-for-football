import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { color } from '@/theme';

/**
 * The club mark turned inside out for red backgrounds: a black card with a
 * red keyhole, leaning 9 degrees.
 */
export function Emblem({ size = 120, card = color.black, hole = color.red }: { size?: number; card?: string; hole?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" accessibilityLabel="REDLOCK">
      <G transform="rotate(-9 32 32)">
        <Rect x={14.5} y={9.5} width={31} height={43} rx={3.5} fill={card} />
        <Circle cx={30} cy={27.5} r={4.6} fill={hole} />
        <Path d="M27.7 30.2 26.4 40h7.2l-1.3-9.8z" fill={hole} />
      </G>
    </Svg>
  );
}
