/**
 * The small language switch of the sign-in screen (logic.md 29.3 SE1): a new
 * player cannot reach Settings yet. It sits on the cyan plane, so its figures
 * are ink; the chosen language is the heavier one with a line under it.
 */
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { LANGUAGES, setLanguage, useLanguage, useT } from '@/i18n';
import { color, space } from '@/theme';
import { hapticTap, Txt } from '@/ui';

export function LanguageToggle({ style }: { style?: StyleProp<ViewStyle> }) {
  const t = useT();
  const language = useLanguage();

  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t('settings.language')} style={[styles.row, style]}>
      {LANGUAGES.map(({ code, name }) => {
        const selected = code === language;
        return (
          <Pressable
            key={code}
            accessibilityRole="radio"
            accessibilityState={{ selected, checked: selected }}
            onPress={() => {
              if (selected) return;
              hapticTap();
              setLanguage(code);
            }}
            style={({ pressed }) => [styles.choice, pressed ? styles.pressed : null]}
          >
            <Txt variant={selected ? 'smallStrong' : 'small'} numberOfLines={1}>
              {name}
            </Txt>
            <View style={[styles.mark, selected ? styles.markOn : null]} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  choice: { minHeight: 44, minWidth: 44, paddingHorizontal: space.sm, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.55 },
  mark: { alignSelf: 'stretch', height: 2, marginTop: 2 },
  markOn: { backgroundColor: color.cyan },
});
