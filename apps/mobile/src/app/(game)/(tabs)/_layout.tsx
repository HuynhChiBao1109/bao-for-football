import { useIsFocused } from 'expo-router';
import { TabList, Tabs, TabSlot, TabTrigger, type TabListProps, type TabTriggerSlotProps } from 'expo-router/ui';
import { useEffect, useRef, type ComponentProps } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Polyline } from 'react-native-svg';
import { useT } from '@/i18n';
import { color, DOCK_HEIGHT, font, MAX_WIDTH } from '@/theme';
import { Tut, TutFocusContext } from '@/tutorial/targets';
import { hapticTap, Icon, Slab, Txt, useReducedMotion, type IconName } from '@/ui';
import { NATIVE } from '@/ui/motion';

type DockItemProps = Omit<TabTriggerSlotProps, 'ref'> & Pick<ComponentProps<typeof Pressable>, 'ref'> & {
  icon: IconName;
  label: string;
  /** Names the guided tour uses for this tab. */
  tut?: string | string[];
};

/** The mark over the chosen tab. */
function Crest() {
  return (
    <View style={styles.crest}>
      <Svg width={34} height={11}>
        <Polyline points="2,10 17,2 32,10" fill="none" stroke={color.cyan} strokeWidth={3} strokeLinejoin="round" />
      </Svg>
    </View>
  );
}

function DockItem({ icon, label, tut, isFocused, onPress, ...rest }: DockItemProps) {
  const still = useReducedMotion();
  const pop = useRef(new Animated.Value(isFocused ? 1 : 0)).current;

  // The tile of the chosen tab jumps up and the icon jumps with it.
  useEffect(() => {
    if (!isFocused || still) {
      pop.setValue(isFocused ? 1 : 0);
      return undefined;
    }
    const run = Animated.spring(pop, { toValue: 1, friction: 5, tension: 130, useNativeDriver: NATIVE });
    run.start();
    return () => run.stop();
  }, [isFocused, pop, still]);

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
      <View style={styles.divider} />
      <Tut id={tut} style={styles.itemInner}>
        {isFocused ? (
          <Animated.View
            style={[styles.tile, { transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }) }] }]}
          >
            <Slab shape="skew" glow fill={color.blue} style={styles.fill} />
            <Crest />
          </Animated.View>
        ) : null}
        <Animated.View style={{ transform: [{ translateY: pop.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -9, 0] }) }] }}>
          <Icon name={icon} size={26} tone={isFocused ? 'white' : 'ash'} />
        </Animated.View>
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
            <DockItem icon="home" label={t('common.tabHome')} tut="dock-home" />
          </TabTrigger>
          <TabTrigger name="squad" href="/squad" asChild>
            <DockItem icon="account-group" label={t('common.tabLineup')} tut="hub-card-lineup" />
          </TabTrigger>
          <TabTrigger name="players" href="/players" asChild>
            <DockItem icon="tshirt-crew" label={t('common.tabPlayers')} tut="hub-profile" />
          </TabTrigger>
          <TabTrigger name="inventory" href="/inventory" asChild>
            <DockItem icon="bag-personal" label={t('common.tabInventory')} />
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
  fill: { flex: 1 },
  crest: { position: 'absolute', left: 0, right: 0, top: -12, alignItems: 'center' },
  // A leaning hairline between two tabs, hidden under the tile of the chosen one.
  divider: { pointerEvents: 'none', position: 'absolute', left: 0, top: 14, bottom: 14, width: 1, backgroundColor: color.line, transform: [{ rotate: '7deg' }] },
  label: { fontFamily: font.bodySemi, fontSize: 12, lineHeight: 16 },
});
