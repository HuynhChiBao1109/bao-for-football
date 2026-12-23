import { Image, type ImageStyle } from 'expo-image';
import { useState } from 'react';
import type { StyleProp } from 'react-native';
import { imageSourceKey, pickImageSource, type ImageSourceKey } from '@/lib/imageSource';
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
  // Remembered by address: callers hand over a new source object on every render (resolveMedia),
  // and a failure kept by object would be forgotten at once, so the image would be tried again for ever.
  const [failedKey, setFailedKey] = useState<ImageSourceKey>(null);
  const shown = pickImageSource(source, fallback, failedKey);

  return (
    <Image
      source={shown}
      accessibilityLabel={label}
      accessible={Boolean(label)}
      contentFit={fit}
      transition={120}
      onError={() => {
        // Only the source can be given up: an error of the fallback itself changes nothing.
        if (shown !== fallback) setFailedKey(imageSourceKey(source));
      }}
      style={[{ width: width ?? size, height: size }, style]}
    />
  );
}
