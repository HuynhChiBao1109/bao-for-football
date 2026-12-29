/**
 * The numbers and the story of the match: the ticker under the pitch (the
 * latest event, always readable) and the sheet it opens (statistics, goal
 * scorers, the event feed). Same metrics, labels and texts as the web client.
 */
import { memo, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { LiveMatchEvent } from '@/hooks/useMatchSocket';
import { useT } from '@/i18n';
import { color, space, type ColorName } from '@/theme';
import { Tut } from '@/tutorial/targets';
import type { MatchSnapshot } from '@/types';
import { hapticTap, Icon, Segmented, Sheet, Txt } from '@/ui';
import { formatEventMinute, getEventView, type EventKind } from './matchEvents';

const EVENT_TONE: Record<EventKind, ColorName> = {
  goal: 'cyanInk',
  start: 'ash',
  pass: 'ink',
  shot: 'ink',
  defense: 'ink',
  skill: 'ink',
  standard: 'ink',
};

/** The row under the pitch: what just happened, and the way into the sheet. */
export const EventTicker = memo(function EventTicker({
  events,
  onOpen,
}: {
  events: LiveMatchEvent[];
  onOpen: () => void;
}) {
  // Memoised, so it reads the language itself; the title of the event is read as it renders.
  const t = useT();
  const newest = events[0] ?? null;
  // logic.md 25.55: an offside or a foul is told when the referee whistles, not when its frame starts.
  const [toldId, setToldId] = useState<string | null>(null);
  const newestId = newest?.id ?? null;
  const revealAfterMs = newest?.revealAfterMs ?? 0;
  useEffect(() => {
    if (!newestId || revealAfterMs <= 0) return undefined;
    const timer = setTimeout(() => setToldId(newestId), revealAfterMs);
    return () => clearTimeout(timer);
  }, [newestId, revealAfterMs]);
  const latest = revealAfterMs > 0 && toldId !== newestId ? (events[1] ?? null) : newest;
  const view = latest ? getEventView(latest.event, latest.outcome) : null;
  const minute = latest ? formatEventMinute(latest.minute, latest.addedMinute) : '';

  return (
    <Tut id="match-insights">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('match.insights.openA11y')}
        accessibilityValue={{ text: view ? `${minute} ${view.title}` : t('match.insights.waitingKickoff') }}
        onPress={() => {
          hapticTap();
          onOpen();
        }}
        style={({ pressed }) => [styles.ticker, pressed ? styles.tickerPressed : null]}
      >
        <View style={styles.tickerEvent}>
          {view ? (
            <>
              <Txt variant="figureSm" tone="ash" style={styles.tickerMinute}>
                {minute}
              </Txt>
              <Txt variant="bodyStrong" tone={EVENT_TONE[view.kind]} numberOfLines={1} style={styles.fill}>
                {view.title}
              </Txt>
            </>
          ) : (
            <Txt variant="body" tone="ash" numberOfLines={1} style={styles.fill}>
              {t('match.insights.waitingKickoff')}
            </Txt>
          )}
        </View>
        <View style={styles.tickerOpen}>
          <Icon name="chart-box-outline" size={20} />
          <Txt variant="smallStrong">{t('match.insights.open')}</Txt>
        </View>
      </Pressable>
    </Tut>
  );
});

type InsightTab = 'stats' | 'scorers' | 'events';

/** Statistics, scorers and the feed, one at a time. */
export function InsightsSheet({
  visible,
  onClose,
  snapshot,
  events,
  homeTeamName,
  awayTeamName,
}: {
  visible: boolean;
  onClose: () => void;
  snapshot: MatchSnapshot | null;
  events: LiveMatchEvent[];
  homeTeamName: string;
  awayTeamName: string;
}) {
  const t = useT();
  const [tab, setTab] = useState<InsightTab>('stats');
  // Built once per language: the sheet renders again with every frame the engine sends.
  const tabs = useMemo<{ value: InsightTab; label: string }[]>(
    () => [
      { value: 'stats', label: t('match.insights.tabStats') },
      { value: 'scorers', label: t('match.insights.tabScorers') },
      { value: 'events', label: t('match.insights.tabEvents') },
    ],
    [t],
  );

  return (
    <Sheet visible={visible} onClose={onClose} title={t('match.insights.title')} tall>
      <Segmented options={tabs} value={tab} onChange={setTab} />
      {tab === 'stats' ? (
        <MatchStatistics snapshot={snapshot} homeTeamName={homeTeamName} awayTeamName={awayTeamName} />
      ) : tab === 'scorers' ? (
        <GoalScorers snapshot={snapshot} />
      ) : (
        <EventFeed events={events} />
      )}
    </Sheet>
  );
}

type Metric = {
  label: string;
  home: string | number;
  away: string | number;
  /** What the split bar compares; both 0 draws an even, empty bar. */
  homeShare: number;
  awayShare: number;
};

function count(value: number | undefined) {
  const numeric = Number(value ?? 0);
  return Number.isFinite(numeric) ? Math.max(0, numeric) : 0;
}

function MatchStatistics({
  snapshot,
  homeTeamName,
  awayTeamName,
}: {
  snapshot: MatchSnapshot | null;
  homeTeamName: string;
  awayTeamName: string;
}) {
  const t = useT();
  // The numbers change with every frame, the labels do not: they are read once per language.
  const labels = useMemo(
    () => ({
      possession: t('match.stat.possession'),
      shots: t('match.stat.shots'),
      shotsOnTarget: t('match.stat.shotsOnTarget'),
      passes: t('match.stat.passes'),
      passAccuracy: t('match.stat.passAccuracy'),
      tackles: t('match.stat.tackles'),
      fouls: t('match.stat.fouls'),
      offsides: t('match.stat.offsides'),
      corners: t('match.stat.corners'),
      saves: t('match.stat.saves'),
      all: t('match.insights.statsA11y'),
    }),
    [t],
  );
  const home = snapshot?.matchStats?.home;
  const away = snapshot?.matchStats?.away;
  const homePossessionMs = Number(home?.possessionMs ?? 0);
  const awayPossessionMs = Number(away?.possessionMs ?? 0);
  const totalPossessionMs = homePossessionMs + awayPossessionMs;
  const homePossession =
    totalPossessionMs > 0 ? Math.round((homePossessionMs / totalPossessionMs) * 100) : 50;
  const awayPossession = 100 - homePossession;
  const accuracy = (completed = 0, attempted = 0) =>
    attempted > 0 ? Math.round((completed / attempted) * 100) : 0;
  const homeAccuracy = accuracy(home?.passesCompleted, home?.passesAttempted);
  const awayAccuracy = accuracy(away?.passesCompleted, away?.passesAttempted);
  const plain = (label: string, homeValue: number | undefined, awayValue: number | undefined): Metric => ({
    label,
    home: homeValue ?? 0,
    away: awayValue ?? 0,
    homeShare: count(homeValue),
    awayShare: count(awayValue),
  });

  const metrics: Metric[] = [
    {
      label: labels.possession,
      home: `${homePossession}%`,
      away: `${awayPossession}%`,
      homeShare: homePossession,
      awayShare: awayPossession,
    },
    plain(labels.shots, home?.shots, away?.shots),
    plain(labels.shotsOnTarget, home?.shotsOnTarget, away?.shotsOnTarget),
    {
      label: labels.passes,
      home: `${home?.passesCompleted ?? 0}/${home?.passesAttempted ?? 0}`,
      away: `${away?.passesCompleted ?? 0}/${away?.passesAttempted ?? 0}`,
      homeShare: count(home?.passesCompleted),
      awayShare: count(away?.passesCompleted),
    },
    {
      label: labels.passAccuracy,
      home: `${homeAccuracy}%`,
      away: `${awayAccuracy}%`,
      homeShare: homeAccuracy,
      awayShare: awayAccuracy,
    },
    plain(labels.tackles, home?.tackles, away?.tackles),
    plain(labels.fouls, home?.fouls, away?.fouls),
    plain(labels.offsides, home?.offsides, away?.offsides),
    plain(labels.corners, home?.corners, away?.corners),
    plain(labels.saves, home?.saves, away?.saves),
  ];

  return (
    <View accessibilityLabel={labels.all}>
      <View style={styles.teams}>
        <View style={styles.team}>
          <View style={[styles.marker, styles.markerHome]} />
          <Txt variant="smallStrong" numberOfLines={1} style={styles.fill}>
            {homeTeamName}
          </Txt>
        </View>
        <View style={[styles.team, styles.teamAway]}>
          <Txt variant="smallStrong" numberOfLines={1} style={[styles.fill, styles.right]}>
            {awayTeamName}
          </Txt>
          <View style={[styles.marker, styles.markerAway]} />
        </View>
      </View>
      {metrics.map((metric) => (
        <View
          key={metric.label}
          accessible
          accessibilityLabel={`${metric.label}: ${homeTeamName} ${metric.home}, ${awayTeamName} ${metric.away}`}
          style={styles.metric}
        >
          <View style={styles.metricRow}>
            <Txt variant="figure" style={styles.metricValue}>
              {metric.home}
            </Txt>
            <Txt variant="small" tone="ash" center numberOfLines={1} style={styles.fill}>
              {metric.label}
            </Txt>
            <Txt variant="figure" style={[styles.metricValue, styles.right]}>
              {metric.away}
            </Txt>
          </View>
          <SplitBar home={metric.homeShare} away={metric.awayShare} />
        </View>
      ))}
    </View>
  );
}

/** Home share in cyan, away share in ink; nothing to compare is an even, empty bar. */
function SplitBar({ home, away }: { home: number; away: number }) {
  const empty = home + away <= 0;
  return (
    <View style={styles.split}>
      <View style={[styles.splitPart, empty ? styles.splitEmpty : { flex: home, backgroundColor: color.cyan }]} />
      <View style={[styles.splitPart, empty ? styles.splitEmpty : { flex: away, backgroundColor: color.ink }]} />
    </View>
  );
}

function GoalScorers({ snapshot }: { snapshot: MatchSnapshot | null }) {
  const t = useT();
  const scorers = snapshot?.matchStats?.scorers ?? [];

  if (scorers.length === 0) {
    return (
      <Txt variant="body" tone="ash" style={styles.empty}>
        {t('match.insights.scorersEmpty')}
      </Txt>
    );
  }

  return (
    <View accessibilityLabel={t('match.insights.scorersA11y')}>
      {scorers.map((scorer, index) => (
        <View
          key={`${scorer.side}-${scorer.playerId}`}
          style={[styles.row, index === 0 ? styles.rowFirst : null]}
        >
          <View style={[styles.marker, scorer.side === 'away' ? styles.markerAway : styles.markerHome]} />
          <View style={styles.fill}>
            <Txt variant="bodyStrong" numberOfLines={1}>
              {scorer.name}
            </Txt>
            <Txt variant="small" tone="ash">
              {(scorer.minuteLabels ?? scorer.minutes).map((minute) => `${minute}'`).join(', ')}
            </Txt>
          </View>
          <Txt variant="figure" accessibilityLabel={t('match.insights.scorerGoalsA11y', { count: scorer.goals })}>
            ×{scorer.goals}
          </Txt>
        </View>
      ))}
    </View>
  );
}

function EventFeed({ events }: { events: LiveMatchEvent[] }) {
  const t = useT();
  if (events.length === 0) {
    return (
      <Txt variant="body" tone="ash" style={styles.empty}>
        {t('match.insights.eventsEmpty')}
      </Txt>
    );
  }

  return (
    <View accessibilityLabel={t('match.insights.eventsA11y')}>
      {events.map((event, index) => {
        const view = getEventView(event.event, event.outcome);
        return (
          <View key={event.id} style={[styles.row, index === 0 ? styles.rowFirst : null]}>
            <Txt variant="figureSm" tone="ash" style={styles.feedMinute}>
              {formatEventMinute(event.minute, event.addedMinute)}
            </Txt>
            <Txt
              variant={view.kind === 'goal' ? 'bodyStrong' : 'body'}
              tone={EVENT_TONE[view.kind]}
              numberOfLines={1}
              style={styles.fill}
            >
              {view.title}
            </Txt>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  right: { textAlign: 'right' },

  ticker: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    borderTopWidth: 1,
    borderTopColor: color.line,
    backgroundColor: color.paper,
  },
  tickerPressed: { backgroundColor: color.fog },
  tickerEvent: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  tickerMinute: { minWidth: 30 },
  tickerOpen: { flexDirection: 'row', alignItems: 'center', gap: 6 },

  teams: { flexDirection: 'row', gap: space.lg, paddingBottom: space.md },
  team: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  teamAway: { justifyContent: 'flex-end' },
  marker: { width: 10, height: 10 },
  markerHome: { backgroundColor: color.cyan },
  markerAway: { backgroundColor: color.ink },

  metric: { paddingVertical: space.md, gap: space.sm, borderTopWidth: 1, borderTopColor: color.line },
  metricRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  metricValue: { minWidth: 64 },
  split: { flexDirection: 'row', height: 3, gap: 2 },
  splitPart: { height: 3 },
  splitEmpty: { flex: 1, backgroundColor: color.line },

  row: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.sm,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  rowFirst: { borderTopWidth: 0 },
  feedMinute: { minWidth: 34 },
  empty: { paddingVertical: space.lg },
});
