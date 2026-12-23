import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useT } from '@/i18n';
import { color, space, type ColorName } from '@/theme';
import { Button } from './Button';
import { Txt } from './Txt';

type NoticeTone = 'error' | 'ok' | 'info' | 'gold';

const BAR: Record<NoticeTone, ColorName> = { error: 'danger', ok: 'ok', info: 'ash', gold: 'gold' };

/**
 * A message in the flow of the page: what happened and what to do next. Read out when it
 * appears: an error at once (an alert), the others when the reader is free (a status).
 */
export function Notice({ tone = 'info', children }: { tone?: NoticeTone; children: ReactNode }) {
  return (
    <View
      role={tone === 'error' ? 'alert' : 'status'}
      accessibilityLiveRegion={tone === 'error' ? 'assertive' : 'polite'}
      style={[styles.notice, { borderLeftColor: color[BAR[tone]] }]}
    >
      <Txt variant="small" tone={tone === 'error' ? 'danger' : 'ink'}>
        {children}
      </Txt>
    </View>
  );
}

export function Loading({ label }: { label?: string }) {
  const t = useT();
  return (
    <View style={styles.center}>
      <ActivityIndicator color={color.cyanInk} size="large" />
      <Txt variant="small" tone="ash">
        {label ?? t('common.loading')}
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
    backgroundColor: color.mist,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md, padding: space.xxl },
  empty: { paddingVertical: space.xxl, gap: space.md, alignItems: 'flex-start' },
});
