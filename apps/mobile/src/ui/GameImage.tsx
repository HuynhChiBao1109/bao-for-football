import { Image, type ImageStyle } from 'expo-image';
import { useState } from 'react';
import type { StyleProp } from 'react-native';
import type { ImageSource } from '@/lib/referenceImage';

type GameImageProps = {
  source: ImageSource | null | undefined;
  /** Shown when the image is missing or fails to load. */
  fallback: ImageSource;
  size: number;
  /** Width, when the image is not square (flags). */
  width?: number;
  label?: string;
  /** contain (default) keeps the whole image; cover fills the box. */
  fit?: 'contain' | 'cover';
  style?: StyleProp<ImageStyle>;
};

/** Crests, flags, avatars and skill icons: bundled or from the game server. */
export function GameImage({ source, fallback, size, width, label, fit = 'contain', style }: GameImageProps) {
  const [failedFor, setFailedFor] = useState<ImageSource | null>(null);
  const shown = source && failedFor !== source ? source : fallback;

  return (
    <Image
      source={shown}
      accessibilityLabel={label}
      accessible={Boolean(label)}
      contentFit={fit}
      transition={120}
      onError={() => {
        if (source) setFailedFor(source);
      }}
      style={[{ width: width ?? size, height: size }, style]}
    />
  );
}
