import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ComponentProps } from 'react';
import { color, type ColorName } from '@/theme';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

export function Icon({ name, size = 22, tone = 'chalk' }: { name: IconName; size?: number; tone?: ColorName }) {
  return <MaterialCommunityIcons name={name} size={size} color={color[tone]} />;
}
