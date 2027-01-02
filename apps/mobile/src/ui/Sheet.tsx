import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  BackHandler,
  Easing,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '@/i18n';
import { color, glow, MAX_WIDTH, radius, space } from '@/theme';
import { Tut, useTutMark } from '@/tutorial/targets';
import { Button, IconButton } from './Button';
import { Portal } from './Portal';
import { Txt } from './Txt';

type SheetProps = {
  visible: boolean;
  onClose: () => void;
  title: string;
  /** One line under the title. */
  hint?: string;
  children: ReactNode;
  /** Pinned under the scrolling content. */
  footer?: ReactNode;
  /** Fill most of the screen even when the content is short. */
  tall?: boolean;
  /** Facts the guided tour can check while this sheet is open. */
  tutMarks?: string[];
  /** Name of the close button for the guided tour. */
  tutClose?: string;
  /** false: the scrim and the back button do not close it. */
  dismissable?: boolean;
};

function SheetBody({
  onClose,
  title,
  hint,
  children,
  footer,
  tall,
  tutMarks,
  tutClose,
  dismissable = true,
  closing,
  onClosed,
}: Omit<SheetProps, 'visible'> & { closing: boolean; onClosed: () => void }) {
  const insets = useSafeAreaInsets();
  const t = useT();
  const { height } = useWindowDimensions();
  const progress = useRef(new Animated.Value(0)).current;
  useTutMark(tutMarks, !closing);

  useEffect(() => {
    Animated.timing(progress, {
      toValue: closing ? 0 : 1,
      duration: closing ? 160 : 240,
      easing: closing ? Easing.in(Easing.quad) : Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start(({ finished }) => {
      if (finished && closing) onClosed();
    });
  }, [closing, onClosed, progress]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (dismissable) onClose();
      return true;
    });
    return () => subscription.remove();
  }, [dismissable, onClose]);

  const maxHeight = height - insets.top - space.xxl;

  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, { opacity: progress }]}>
        <Pressable
          accessibilityLabel={t('common.close')}
          style={StyleSheet.absoluteFill}
          onPress={dismissable ? onClose : undefined}
        />
      </Animated.View>
      <KeyboardAvoidingView
        behavior="padding"
        style={styles.dock}
        pointerEvents="box-none"
      >
        <Animated.View
          accessibilityViewIsModal
          style={[
            styles.panel,
            { maxHeight, paddingBottom: insets.bottom + space.lg },
            tall ? { height: maxHeight } : null,
            {
              transform: [
                { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [height * 0.5, 0] }) },
              ],
              opacity: progress.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }),
            },
          ]}
        >
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Txt variant="h2" accessibilityRole="header">
                {title}
              </Txt>
              {hint ? (
                <Txt variant="small" tone="ash">
                  {hint}
                </Txt>
              ) : null}
            </View>
            <Tut id={tutClose}>
              <IconButton icon="close" label={t('common.close')} onPress={onClose} />
            </Tut>
          </View>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  );
}

/** A panel that rises from the bottom edge. */
export function Sheet({ visible, ...rest }: SheetProps) {
  const [mounted, setMounted] = useState(visible);

  useEffect(() => {
    if (visible) setMounted(true);
  }, [visible]);

  if (!mounted && !visible) return null;

  return (
    <Portal>
      <SheetBody {...rest} closing={!visible} onClosed={() => setMounted(false)} />
    </Portal>
  );
}

type ConfirmProps = {
  visible: boolean;
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
  children?: ReactNode;
};

/** A short question in the middle of the screen. */
export function Confirm({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  busy,
  children,
}: ConfirmProps) {
  const t = useT();
  if (!visible) return null;
  const cancel = cancelLabel ?? t('common.cancel');
  return (
    <Portal>
      <View style={[StyleSheet.absoluteFill, styles.center]}>
        <Pressable accessibilityLabel={cancel} style={[StyleSheet.absoluteFill, styles.scrim]} onPress={onCancel} />
        <View accessibilityViewIsModal style={styles.dialog}>
          <Txt variant="h3">{title}</Txt>
          {message ? (
            <Txt variant="body" tone="ash">
              {message}
            </Txt>
          ) : null}
          {children}
          <View style={styles.dialogActions}>
            <Button label={cancel} variant="quiet" onPress={onCancel} disabled={busy} />
            <Button label={confirmLabel} onPress={onConfirm} loading={busy} />
          </View>
        </View>
      </View>
    </Portal>
  );
}

const styles = StyleSheet.create({
  scrim: { backgroundColor: color.scrim },
  dock: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  panel: {
    width: '100%',
    maxWidth: MAX_WIDTH,
    backgroundColor: color.mist,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderTopWidth: 3,
    borderTopColor: color.cyan,
    boxShadow: glow.cyan,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingLeft: space.xl,
    paddingRight: space.sm,
    paddingTop: space.lg,
    paddingBottom: space.sm,
  },
  headerText: { flex: 1, gap: 2, paddingTop: 4 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { paddingHorizontal: space.xl, paddingBottom: space.lg, gap: space.md },
  footer: { paddingHorizontal: space.xl, paddingTop: space.md, borderTopWidth: 1, borderTopColor: color.line },
  center: { alignItems: 'center', justifyContent: 'center', padding: space.xl },
  dialog: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: color.mist,
    borderRadius: radius.md,
    borderLeftWidth: 4,
    borderLeftColor: color.cyan,
    padding: space.xl,
    gap: space.md,
  },
  dialogActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: space.md, marginTop: space.sm },
});
