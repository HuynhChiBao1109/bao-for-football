import { useIsFocused, useRouter } from 'expo-router';
import { useRef, type ComponentRef, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '@/i18n';
import { color, DOCK_HEIGHT, MAX_WIDTH, space } from '@/theme';
import { Tut, TutFocusContext, TutScrollContext } from '@/tutorial/targets';
import { IconButton } from './Button';
import { Ground } from './Ground';
import { Enter } from './Moving';
import { Txt } from './Txt';

type ScreenProps = {
  children: ReactNode;
  /** Sits above the content and does not scroll. */
  header?: ReactNode;
  /** Sits under the content and does not scroll. */
  footer?: ReactNode;
  scroll?: boolean;
  /** Leave room for the bottom dock (tab screens). */
  dock?: boolean;
  /** No side padding: the screen lays out edge to edge itself. */
  bleed?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  background?: string;
  /** A picture behind the whole page, instead of the night ground. It does not scroll. */
  backdrop?: ReactNode;
};

/** The night ground, safe-area aware, never wider than a phone. */
export function Screen({ children, header, footer, scroll = true, dock, bleed, contentStyle, background, backdrop }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const bottomPad = (dock ? DOCK_HEIGHT : 0) + insets.bottom + space.xl;
  const side = bleed ? 0 : space.xl;

  return (
    <TutFocusContext.Provider value={focused}>
      <View style={[styles.page, { backgroundColor: background ?? color.paper, paddingTop: insets.top }]}>
        {backdrop ?? (background ? null : <Ground />)}
        <View style={styles.column}>
          {header}
          {scroll ? (
            <ScrollView
              ref={scrollRef}
              style={styles.fill}
              contentContainerStyle={[{ paddingHorizontal: side, paddingBottom: footer ? space.xl : bottomPad }, contentStyle]}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <TutScrollContext.Provider value={scrollRef}>{children}</TutScrollContext.Provider>
            </ScrollView>
          ) : (
            <View style={[styles.fill, { paddingHorizontal: side, paddingBottom: footer ? 0 : bottomPad }, contentStyle]}>
              {children}
            </View>
          )}
          {footer ? (
            <View style={[styles.footer, { paddingBottom: bottomPad - space.sm }]}>{footer}</View>
          ) : null}
        </View>
      </View>
    </TutFocusContext.Provider>
  );
}

type ScreenHeaderProps = {
  title: string;
  /** One line under the title. */
  hint?: string;
  /** Hide the back arrow (tab roots). */
  root?: boolean;
  onBack?: () => void;
  right?: ReactNode;
  /** Name of the back arrow for the guided tour. */
  tutBack?: string;
};

export function ScreenHeader({ title, hint, root, onBack, right, tutBack }: ScreenHeaderProps) {
  const router = useRouter();
  const t = useT();

  function goBack() {
    if (onBack) onBack();
    else if (router.canGoBack()) router.back();
    else router.replace('/home');
  }

  return (
    <View style={[styles.header, root ? styles.headerRoot : null]}>
      {root ? null : (
        <Tut id={tutBack}>
          <IconButton icon="chevron-left" size={32} label={t('common.back')} onPress={goBack} />
        </Tut>
      )}
      <Enter from="left" style={styles.headerText}>
        <Txt variant="h1" numberOfLines={1} adjustsFontSizeToFit accessibilityRole="header">
          {title}
        </Txt>
        {hint ? (
          <Txt variant="small" tone="ash" numberOfLines={2} style={styles.headerHint}>
            {hint}
          </Txt>
        ) : null}
      </Enter>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center' },
  column: { flex: 1, width: '100%', maxWidth: MAX_WIDTH },
  fill: { flex: 1 },
  footer: {
    paddingHorizontal: space.xl,
    paddingTop: space.md,
    borderTopWidth: 1,
    borderTopColor: color.line,
    backgroundColor: color.paper,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: space.lg,
    paddingLeft: space.xs,
    paddingTop: space.sm,
    paddingBottom: space.md,
    gap: space.xs,
  },
  headerRoot: { paddingLeft: space.xl },
  // Room for the marks under Vietnamese letters in the title (ợ, ụ, ạ).
  headerHint: { marginTop: space.xs },
  headerText: { flex: 1 },
});
