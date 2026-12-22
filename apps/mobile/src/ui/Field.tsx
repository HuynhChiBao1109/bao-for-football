import { useState, type ComponentRef, type Ref } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps, type TextStyle } from 'react-native';
import { color, font, radius, space } from '@/theme';
import { Txt } from './Txt';

/**
 * Web only: removes the browser's own focus ring from an input that shows focus itself.
 * The ring is drawn in the `auto` style, which ignores a width of 0, so the style itself has to go.
 * React Native's types do not know 'none'; native ignores the property.
 */
export const noFocusRing = { outlineStyle: 'none' } as unknown as TextStyle;

type FieldProps = TextInputProps & {
  label: string;
  error?: string | null;
  hint?: string;
  ref?: Ref<ComponentRef<typeof TextInput>>;
};

export function Field({ label, error, hint, style, onFocus, onBlur, ref, ...rest }: FieldProps) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.wrap}>
      <Txt variant="smallStrong" tone="ash">
        {label}
      </Txt>
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        placeholderTextColor={color.smoke}
        selectionColor={color.cyanInk}
        cursorColor={color.cyanInk}
        autoCapitalize="none"
        autoCorrect={false}
        allowFontScaling={false}
        {...rest}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        style={[
          styles.input,
          { borderBottomColor: error ? color.danger : focused ? color.cyanInk : color.line },
          style,
        ]}
      />
      {error ? (
        <Txt variant="small" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </Txt>
      ) : hint ? (
        <Txt variant="small" tone="smoke">
          {hint}
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  input: {
    height: 52,
    paddingHorizontal: space.lg,
    backgroundColor: color.mist,
    borderTopLeftRadius: radius.sm,
    borderTopRightRadius: radius.sm,
    borderBottomWidth: 2,
    color: color.ink,
    fontFamily: font.bodyMedium,
    fontSize: 16,
    // The underline already shows focus.
    ...noFocusRing,
  },
});
