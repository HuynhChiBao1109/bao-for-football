import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { color, space, type ColorName } from '@/theme';
import { Button } from './Button';
import { Txt } from './Txt';

type NoticeTone = 'error' | 'ok' | 'info' | 'gold';

const BAR: Record<NoticeTone, ColorName> = { error: 'redInk', ok: 'ok', info: 'ash', gold: 'gold' };

/** A message in the flow of the page: what happened and what to do next. */
export function Notice({ tone = 'info', children }: { tone?: NoticeTone; children: ReactNode }) {
  return (
    <View
      accessibilityLiveRegion={tone === 'error' ? 'assertive' : 'polite'}
      style={[styles.notice, { borderLeftColor: color[BAR[tone]] }]}
    >
      <Txt variant="small" tone={tone === 'error' ? 'redInk' : 'chalk'}>
        {children}
      </Txt>
    </View>
  );
}

export function Loading({ label = 'Đang tải…' }: { label?: string }) {
  return (
    <View style={styles.center}>
      <ActivityIndicator color={color.red} size="large" />
      <Txt variant="small" tone="ash">
        {label}
      </Txt>
    </View>
  );
}

/** An empty or failed screen says what to do next. */
export function EmptyState({
  title,
  hint,
  actionLabel,
  onAction,
}: {
  title: string;
  hint?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.empty}>
      <Txt variant="h3">{title}</Txt>
      {hint ? (
        <Txt variant="body" tone="ash">
          {hint}
        </Txt>
      ) : null}
      {actionLabel && onAction ? <Button label={actionLabel} variant="quiet" onPress={onAction} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    borderLeftWidth: 3,
    backgroundColor: color.coal,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md, padding: space.xxl },
  empty: { paddingVertical: space.xxl, gap: space.md, alignItems: 'flex-start' },
});
