/**
 * Settings (logic.md 29.3). The screen knows how to draw each kind of item;
 * which items exist is decided in `settingsList.ts`.
 */
import { Pressable, StyleSheet, View } from 'react-native';
import { useT } from '@/i18n';
import { color, space } from '@/theme';
import { hapticTap, Icon, Screen, ScreenHeader, Txt } from '@/ui';
import { useSettingsSections, type SettingItem } from './settingsList';

type ChoiceItem = Extract<SettingItem, { kind: 'choice' }>;
type InfoItem = Extract<SettingItem, { kind: 'info' }>;

function ChoiceSetting({ item }: { item: ChoiceItem }) {
  return (
    <View style={styles.item}>
      <View style={styles.itemHead}>
        <Txt variant="title">{item.title}</Txt>
        {item.hint ? (
          <Txt variant="small" tone="ash">
            {item.hint}
          </Txt>
        ) : null}
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel={item.title}>
        {item.options.map((option) => {
          const selected = option.value === item.value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ selected, checked: selected }}
              onPress={() => {
                if (selected) return;
                hapticTap();
                item.onChange(option.value);
              }}
              style={({ pressed }) => [styles.row, pressed ? styles.rowPressed : null]}
            >
              <Txt variant={selected ? 'bodyStrong' : 'body'} tone={selected ? 'ink' : 'ash'} style={styles.rowText}>
                {option.label}
              </Txt>
              {selected ? <Icon name="check" size={22} tone="cyanInk" /> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function InfoSetting({ item }: { item: InfoItem }) {
  return (
    <View accessible accessibilityLabel={`${item.title}: ${item.value}`} style={styles.row}>
      <Txt variant="body" style={styles.rowText}>
        {item.title}
      </Txt>
      <Txt variant="figure" tone="ash">
        {item.value}
      </Txt>
    </View>
  );
}

function Setting({ item }: { item: SettingItem }) {
  switch (item.kind) {
    case 'choice':
      return <ChoiceSetting item={item} />;
    case 'info':
      return <InfoSetting item={item} />;
  }
}

export function SettingsScreen() {
  const t = useT();
  const sections = useSettingsSections();

  return (
    <Screen header={<ScreenHeader title={t('settings.title')} />} contentStyle={styles.content}>
      {sections.map((section) => (
        <View key={section.id} style={styles.section}>
          <Txt variant="h3" accessibilityRole="header">
            {section.title}
          </Txt>
          {section.items.map((item) => (
            <Setting key={item.id} item={item} />
          ))}
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.xxl, paddingTop: space.xs },
  section: { gap: space.xs },
  item: { paddingTop: space.sm },
  itemHead: { gap: 2, paddingBottom: space.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 52,
    gap: space.md,
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  rowPressed: { backgroundColor: color.mist },
  rowText: { flex: 1 },
});
