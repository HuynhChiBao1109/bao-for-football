import { useEffect, useMemo, useRef, type ComponentRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, TextInput, View } from 'react-native';
import { useT } from '@/i18n';
import { crestSource, DEFAULT_CLUB_SOURCE } from '@/lib/referenceImage';
import { cleanTeamName, MANAGER_NAME_MAX_LENGTH, TEAM_NAME_MAX_LENGTH } from '@/lib/teamName';
import { color, font, radius, space } from '@/theme';
import { GameImage, noFocusRing, Slab, Txt } from '@/ui';

export type ClubCardField = 'name' | 'manager';

type ClubCardProps = {
  crestSlug: string;
  crestLabel: string;
  clubName: string;
  managerName: string;
  /** The line being written now. */
  field: ClubCardField;
  onChangeClubName: (value: string) => void;
  onChangeManagerName: (value: string) => void;
  /** The manager left the line being written (not: the keyboard moved on to the other line). */
  onBlur: () => void;
  /** The keyboard's own "next" / "done" key. */
  onSubmit: () => void;
  /** Skip the entrance (the system asks for less motion). */
  still?: boolean;
};

type InputRef = ComponentRef<typeof TextInput>;

const DROP = 22;
const LINES: ClubCardField[] = ['name', 'manager'];

/** The label and the placeholder of a line are `onboarding.field.<line>.label` and `.placeholder`. */
const FIELDS: Record<
  ClubCardField,
  {
    maxLength: number;
    returnKey: 'next' | 'done';
    autoComplete: 'off' | 'nickname';
    contentType: 'none' | 'nickname';
  }
> = {
  name: {
    // A little past the limit, so the rule can say "tối đa" instead of the keys going dead.
    maxLength: TEAM_NAME_MAX_LENGTH + 10,
    returnKey: 'next',
    autoComplete: 'off',
    contentType: 'none',
  },
  manager: {
    maxLength: MANAGER_NAME_MAX_LENGTH + 10,
    returnKey: 'done',
    autoComplete: 'nickname',
    contentType: 'nickname',
  },
};

/** Long names step down so they stay on the strip. */
function inkSize(length: number) {
  if (length > 22) return 20;
  if (length > 17) return 23;
  return 26;
}

/**
 * logic.md 1.9 OB7: the club being made, as its card. The cyan face shows what
 * is settled (crest, club name, manager); the pale strip is where the
 * current line is written. One card for both name steps, so the last step
 * reads as the card being issued.
 */
export function ClubCard({
  crestSlug,
  crestLabel,
  clubName,
  managerName,
  field,
  onChangeClubName,
  onChangeManagerName,
  onBlur,
  onSubmit,
  still,
}: ClubCardProps) {
  const t = useT();
  const rise = useRef(new Animated.Value(still ? 1 : 0)).current;
  // Built once: the card draws again on every key press.
  const landingStyle = useMemo(
    () => ({
      opacity: rise,
      transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }],
    }),
    [rise],
  );
  const nameInput = useRef<InputRef>(null);
  const managerInput = useRef<InputRef>(null);
  const club = cleanTeamName(clubName);
  const manager = cleanTeamName(managerName);

  // The one moment of the set-up: the chosen crest lands on its card.
  useEffect(() => {
    const landing = Animated.timing(rise, {
      toValue: 1,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    });
    landing.start();
    return () => landing.stop();
  }, [rise]);

  // Both lines stay mounted, so moving on hands the keyboard from one to the other: it never
  // leaves the screen, and nothing half-typed (Telex) follows into the next name.
  const firstLine = useRef(true);
  useEffect(() => {
    if (firstLine.current) {
      // The line the card opens on takes the keyboard by itself (autoFocus).
      firstLine.current = false;
      return;
    }
    (field === 'name' ? nameInput : managerInput).current?.focus();
  }, [field]);

  return (
    <Animated.View style={landingStyle}>
      <Slab shape="drop" drop={DROP} speed fill={color.blue} style={styles.card}>
        <View
          accessible
          accessibilityLabel={t('onboarding.cardA11y', {
            crest: crestLabel,
            club: club || t('onboarding.cardNoClubName'),
            coach: manager ? t('onboarding.cardCoachA11y', { name: manager }) : t('onboarding.cardNoCoachName'),
          })}
          style={styles.face}
        >
          <GameImage source={crestSource(crestSlug)} fallback={DEFAULT_CLUB_SOURCE} size={56} />
          <View style={styles.names}>
            <Txt
              variant="h2"
              tone="ink"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.55}
              style={club ? null : styles.unset}
            >
              {club || t('onboarding.cardClubUnset')}
            </Txt>
            <Txt variant="bodyStrong" tone="ink" numberOfLines={1} style={manager ? null : styles.unset}>
              {manager ? t('onboarding.cardCoachLine', { name: manager }) : t('onboarding.cardCoachUnset')}
            </Txt>
          </View>
        </View>

        <View style={styles.strip}>
          {field === 'manager' ? (
            <Txt variant="h3" tone="smoke" accessibilityElementsHidden importantForAccessibility="no">
              {t('onboarding.cardCoachPrefix')}
            </Txt>
          ) : null}
          {LINES.map((line) => {
            const spec = FIELDS[line];
            const value = line === 'name' ? clubName : managerName;
            const current = line === field;
            return (
              <TextInput
                key={line}
                ref={line === 'name' ? nameInput : managerInput}
                accessibilityLabel={t(`onboarding.field.${line}.label`)}
                accessibilityElementsHidden={!current}
                importantForAccessibility={current ? 'auto' : 'no-hide-descendants'}
                value={value}
                onChangeText={line === 'name' ? onChangeClubName : onChangeManagerName}
                onBlur={() => {
                  // After a handover the line that lost the keyboard is no longer the current one.
                  if (current) onBlur();
                }}
                onSubmitEditing={onSubmit}
                submitBehavior="submit"
                returnKeyType={spec.returnKey}
                autoFocus={current}
                maxLength={spec.maxLength}
                placeholder={t(`onboarding.field.${line}.placeholder`)}
                placeholderTextColor={color.smoke}
                selectionColor={color.cyanInk}
                cursorColor={color.cyanInk}
                autoCapitalize="words"
                autoCorrect={false}
                spellCheck={false}
                autoComplete={spec.autoComplete}
                textContentType={spec.contentType}
                allowFontScaling={false}
                style={[styles.input, { fontSize: inkSize(Array.from(value).length) }, current ? null : styles.away]}
              />
            );
          })}
        </View>
      </Slab>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { paddingHorizontal: space.lg, paddingTop: 14, paddingBottom: 14 + DROP, gap: space.md },
  face: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56 },
  names: { flex: 1 },
  // Not chosen yet: printed faint, like the blank lines of a form.
  unset: { opacity: 0.38 },
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    height: 52,
    paddingHorizontal: 14,
    backgroundColor: color.mist,
    borderRadius: radius.sm,
  },
  input: {
    flex: 1,
    height: 52,
    paddingVertical: 0,
    paddingHorizontal: 0,
    color: color.ink,
    fontFamily: font.displayBold,
    // The browser's own focus ring would box the name being written.
    ...noFocusRing,
  },
  // The line that is not being written waits out of sight, still there to take the keyboard:
  // a field that is hidden outright loses its focus before the other one can ask for it.
  away: { position: 'absolute', left: 0, top: 0, width: 1, height: 1, flex: 0, opacity: 0, pointerEvents: 'none' },
});
