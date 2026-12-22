/**
 * Shared by the Story and Tour screens: both are a run of fixtures. Played
 * ones read like results, the one you can play now is the cyan ticket, the
 * rest wait below it.
 */
import { Fragment, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ModeStat } from '@/components/ModeParts';
import { SKILL_META, skillImage } from '@/enums/skill';
import { BRAND_MARK_SOURCE, resolveMedia, type ImageSource } from '@/lib/referenceImage';
import { color, space } from '@/theme';
import { useTutMark } from '@/tutorial/targets';
import type { StageMatchView } from '@/types';
import { hapticTap, Icon, Slab, Txt } from '@/ui';

/** Width of the number column; ticket titles line up with row titles. */
const RAIL = 34;
const TICKET_DROP = 20;

/**
 * States a fact for the guided tour while the screen it sits in is focused.
 * Render it inside <Screen>: the screen provides the focus the mark depends on.
 */
export function ScreenMark({ id }: { id: string | string[] }) {
  useTutMark(id);
  return null;
}

/**
 * For one value of a sentence that is drawn in its own style: fill its mark
 * with SLOT, then cut the text there. The sentence stays one entry of the
 * dictionary, so each language puts the value where it belongs.
 *
 *   const [before, after] = aroundSlot(t('modes.countryBonus', { bonus: SLOT }));
 *   <Txt>{before}<Txt variant="smallStrong">{bonus}</Txt>{after}</Txt>
 */
export const SLOT = '\uFFFC';

export function aroundSlot(text: string): [string, string] {
  const at = text.indexOf(SLOT);
  return at < 0 ? [text, ''] : [text.slice(0, at), text.slice(at + SLOT.length)];
}

/** "2 : 1" of the last finished match of a stage; null when it was not played. */
export function lastScore(match: StageMatchView | undefined): string | null {
  if (!match || match.status !== 'finished') return null;
  return `${match.homeScore ?? 0} : ${match.awayScore ?? 0}`;
}

/** The icon of a skill id; the club mark when the card has no skill. */
export function skillSource(skill?: number | null): ImageSource {
  if (skill && skill in SKILL_META) return resolveMedia(skillImage(skill)) ?? BRAND_MARK_SOURCE;
  return BRAND_MARK_SOURCE;
}

type RunRowProps = {
  /** Place in the run, counted from 1. */
  number: number;
  title: string;
  /** Second line under the title. */
  sub?: ReactNode;
  /** Right column: score, reward, status. */
  right?: ReactNode;
  /** Not reachable yet. */
  dim?: boolean;
  /** The rail does not continue above / below this row. */
  first?: boolean;
  last?: boolean;
  /** No hairline under the row (the ticket follows). */
  flush?: boolean;
  onPress?: () => void;
  accessibilityLabel: string;
};

/** One fixture of the run that is not the one to play now. */
export function RunRow({ number, title, sub, right, dim, first, last, flush, onPress, accessibilityLabel }: RunRowProps) {
  const body = (pressed: boolean) => (
    <View style={[styles.row, pressed ? styles.rowPressed : null]}>
      <View style={styles.rail}>
        <View style={[styles.railLine, first ? styles.railGap : null]} />
        <Txt variant="figure" tone={dim ? 'smoke' : 'ash'}>
          {number}
        </Txt>
        <View style={[styles.railLine, last ? styles.railGap : null]} />
      </View>
      <View style={[styles.rowMain, last || flush ? null : styles.rowDivider]}>
        <View style={styles.rowText}>
          <Txt variant="title" tone={dim ? 'smoke' : 'ink'} numberOfLines={2}>
            {title}
          </Txt>
          {sub}
        </View>
        {right ? <View style={styles.rowRight}>{right}</View> : null}
        {onPress ? <Icon name="chevron-right" size={20} tone="smoke" /> : null}
      </View>
    </View>
  );

  if (!onPress) {
    return (
      <View accessible accessibilityLabel={accessibilityLabel}>
        {body(false)}
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={() => {
        hapticTap();
        onPress();
      }}
    >
      {({ pressed }) => body(pressed)}
    </Pressable>
  );
}

type TicketProps = {
  number: number;
  title: string;
  /** Facts under the title: the opponent, the strength, the last score. */
  facts: string[];
  /** Printed under the rule in ink: objectives, reward. */
  children?: ReactNode;
  /** The play button. */
  action: ReactNode;
  /** A quiet link under the button, e.g. to the full detail of the stage. */
  detailLabel?: string;
  onDetail?: () => void;
};

/** The fixture you can play now: the one cyan plane of the screen. */
export function Ticket({ number, title, facts, children, action, detailLabel, onDetail }: TicketProps) {
  return (
    <Slab
      shape="drop"
      drop={TICKET_DROP}
      fill={color.cyan}
      style={[styles.ticket, onDetail ? styles.ticketLinked : styles.ticketPlain]}
    >
      <View style={styles.ticketHead}>
        <Txt variant="hero" tone="ink" style={styles.ticketNumber}>
          {number}
        </Txt>
        <View style={styles.ticketTitle}>
          <Txt variant="h2" tone="ink" numberOfLines={3} accessibilityRole="header">
            {title}
          </Txt>
          {facts.map((fact) => (
            <Txt key={fact} variant="bodyStrong" tone="ink">
              {fact}
            </Txt>
          ))}
        </View>
      </View>
      {children}
      {action}
      {onDetail ? (
        <Pressable
          accessibilityRole="button"
          hitSlop={4}
          onPress={() => {
            hapticTap();
            onDetail();
          }}
          style={({ pressed }) => [styles.ticketLink, pressed ? styles.pressed : null]}
        >
          <Txt variant="smallStrong" tone="ink">
            {detailLabel}
          </Txt>
          <Icon name="chevron-right" size={18} tone="ink" />
        </Pressable>
      ) : null}
    </Slab>
  );
}

/** The tear line of the ticket. */
export function TicketRule() {
  return <View style={styles.ticketRule} />;
}

/** A label on the left and its figure on the right, printed on the ticket. */
export function TicketFigure({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.ticketFigure}>
      <Txt variant="smallStrong" tone="ink">
        {label}
      </Txt>
      <Txt variant="figure" tone="ink">
        {value}
      </Txt>
    </View>
  );
}

export function Bullets({ items, tone = 'ink' }: { items: string[]; tone?: 'ink' | 'ash' }) {
  return (
    <View style={styles.bullets}>
      {items.map((item, index) => (
        <View key={`${index}-${item}`} style={styles.bullet}>
          <View style={[styles.bulletMark, { backgroundColor: color[tone] }]} />
          <Txt variant="body" tone={tone} style={styles.bulletText}>
            {item}
          </Txt>
        </View>
      ))}
    </View>
  );
}

/** The season so far, in three figures. */
export function SummaryStrip({ stats }: { stats: { label: string; value: string; tone?: 'gold' }[] }) {
  return (
    <View style={styles.summary}>
      {stats.map((stat, index) => (
        <Fragment key={stat.label}>
          {index > 0 ? <View style={styles.summaryRule} /> : null}
          <ModeStat label={stat.label} value={stat.value} tone={stat.tone} />
        </Fragment>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'stretch', gap: space.md, minHeight: 64, paddingHorizontal: space.xl },
  rowPressed: { backgroundColor: color.mist },
  rail: { width: RAIL, alignItems: 'center' },
  railLine: { flex: 1, minHeight: space.sm, width: 1, backgroundColor: color.line },
  railGap: { backgroundColor: 'transparent' },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: color.line },
  rowText: { flex: 1, gap: 2 },
  rowRight: { alignItems: 'flex-end', gap: 2 },
  ticket: { paddingHorizontal: space.xl, paddingTop: space.lg, gap: space.md },
  // Without a link the button must clear the cut on the right.
  ticketPlain: { paddingBottom: TICKET_DROP + space.md },
  // The link sits on the left, where the cut leaves the plane at full height.
  ticketLinked: { paddingBottom: space.sm },
  ticketHead: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  ticketNumber: { minWidth: RAIL, textAlign: 'center', marginTop: -6 },
  ticketTitle: { flex: 1, gap: 2 },
  ticketRule: { height: 2, backgroundColor: color.cyanDown },
  ticketFigure: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space.md },
  ticketLink: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 2, minHeight: 44 },
  pressed: { opacity: 0.55 },
  bullets: { gap: space.xs },
  bullet: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  bulletMark: { width: 6, height: 6, marginTop: 8 },
  bulletText: { flex: 1 },
  summary: {
    flexDirection: 'row',
    marginHorizontal: space.xl,
    paddingTop: space.md,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  summaryRule: { width: 1, marginHorizontal: space.md, backgroundColor: color.line },
});
