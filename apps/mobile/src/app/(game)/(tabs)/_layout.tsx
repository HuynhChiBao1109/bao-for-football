import { useIsFocused } from 'expo-router';
import { TabList, Tabs, TabSlot, TabTrigger, type TabListProps, type TabTriggerSlotProps } from 'expo-router/ui';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '@/i18n';
import { color, DOCK_HEIGHT, font, MAX_WIDTH } from '@/theme';
import { Tut, TutFocusContext } from '@/tutorial/targets';
import { hapticTap, Icon, Slab, Txt, type IconName } from '@/ui';

type DockItemProps = Omit<TabTriggerSlotProps, 'ref'> & Pick<ComponentProps<typeof Pressable>, 'ref'> & {
  icon: IconName;
  label: string;
  /** Names the guided tour uses for this tab. */
  tut?: string | string[];
};

function DockItem({ icon, label, tut, isFocused, onPress, ...rest }: DockItemProps) {
  return (
    <Pressable
      {...rest}
      accessibilityRole="tab"
      accessibilityState={{ selected: Boolean(isFocused) }}
      accessibilityLabel={label}
      onPress={(event) => {
        hapticTap();
        onPress?.(event);
      }}
      style={styles.item}
    >
      <Tut id={tut} style={styles.itemInner}>
        {isFocused ? <Slab shape="skew" glow fill={color.blue} style={styles.tile} /> : null}
        <Icon name={icon} size={26} tone={isFocused ? 'white' : 'ash'} />
        <Txt tone={isFocused ? 'white' : 'ash'} style={styles.label} numberOfLines={1}>
          {label}
        </Txt>
      </Tut>
    </Pressable>
  );
}

function Dock({ children, style: _style, ...rest }: TabListProps) {
  const insets = useSafeAreaInsets();
  // The dock is only a tour target while the tabs are the screen on top.
  const focused = useIsFocused();
  return (
    <View {...rest} style={[styles.dock, { paddingBottom: insets.bottom, height: DOCK_HEIGHT + insets.bottom }]}>
      <TutFocusContext.Provider value={focused}>
        <View style={styles.dockRow}>{children}</View>
      </TutFocusContext.Provider>
    </View>
  );
}

export default function TabsLayout() {
  const t = useT();
  return (
    <Tabs>
      <TabSlot style={styles.slot} />
      <TabList asChild>
        <Dock>
          <TabTrigger name="home" href="/home" asChild>
            <DockItem icon="stadium-variant" label={t('common.tabHome')} tut="dock-home" />
          </TabTrigger>
          <TabTrigger name="squad" href="/squad" asChild>
            <DockItem icon="strategy" label={t('common.tabLineup')} tut="hub-card-lineup" />
          </TabTrigger>
          <TabTrigger name="players" href="/players" asChild>
            <DockItem icon="account-group" label={t('common.tabPlayers')} tut="hub-profile" />
          </TabTrigger>
          <TabTrigger name="market" href="/market" asChild>
            <DockItem icon="storefront-outline" label={t('common.tabMarket')} tut={['hub-card-gacha', 'hub-card-shop']} />
          </TabTrigger>
        </Dock>
      </TabList>
    </Tabs>
  );
}

const styles = StyleSheet.create({
  slot: { flex: 1 },
  dock: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: color.dock,
    borderTopWidth: 1,
    borderTopColor: color.line,
    alignItems: 'center',
  },
  dockRow: { flexDirection: 'row', width: '100%', maxWidth: MAX_WIDTH, height: DOCK_HEIGHT },
  item: { flex: 1 },
  itemInner: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  // The chosen tab stands a little above the dock.
  tile: { position: 'absolute', left: 6, right: 6, top: -6, bottom: 5 },
  label: { fontFamily: font.bodySemi, fontSize: 12, lineHeight: 16 },
});
