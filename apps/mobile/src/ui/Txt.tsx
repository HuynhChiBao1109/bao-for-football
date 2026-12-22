import { Text, type TextProps } from 'react-native';
import { color, type, type ColorName, type TypeName } from '@/theme';

export type TxtProps = TextProps & {
  variant?: TypeName;
  tone?: ColorName;
  center?: boolean;
};

/** All text goes through here so type roles stay consistent. */
export function Txt({ variant = 'body', tone = 'chalk', center, style, ...rest }: TxtProps) {
  return (
    <Text
      allowFontScaling={false}
      {...rest}
      style={[type[variant], { color: color[tone] }, center ? { textAlign: 'center' } : null, style]}
    />
  );
}
