import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { formatNumber, useT } from '@/i18n';
import { DEFAULT_CLUB_SOURCE, resolveMedia } from '@/lib/referenceImage';
import { color, space } from '@/theme';
import type { LeagueSeason, LeagueTableRow } from '@/types';
import { GameImage, hapticTap, Sheet, Txt } from '@/ui';
import { divisionName, RESULT_TONE, scoreOf, signed } from './leagueText';

/** LG10: the lowest division has no place to go down to. */
const LOWEST_DIVISION = 6;

type Place = 'top' | 'bottom' | null;

function placeOf(row: LeagueTableRow, season: LeagueSeason): Place {
  if (row.rank === 1) return 'top';
  if (row.rank === season.table.length && season.division !== LOWEST_DIVISION) return 'bottom';
  return null;
}

function PlaceNote({ tone, children }: { tone: 'ok' | 'danger'; children: string }) {
  return (
    <View style={styles.note}>
      <View style={[styles.noteMark, { backgroundColor: color[tone] }]} />
      <Txt variant="small" style={styles.fill}>
        {children}
      </Txt>
    </View>
  );
}

function Row({ row, place, onOpen }: { row: LeagueTableRow; place: Place; onOpen: () => void }) {
  const t = useT();
  const label = t('league.tableRowA11y', {
    rank: row.rank,
    team: row.name,
    played: row.played,
    won: row.won,
    drawn: row.drawn,
    lost: row.lost,
    difference: signed(row.goalDifference),
    points: row.points,
  });

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={row.isUser ? `${label}. ${t('league.yours')}` : label}
      accessibilityHint={t('league.tableRowHintA11y')}
      onPress={() => {
        hapticTap();
        onOpen();
      }}
      style={({ pressed }) => [styles.row, row.isUser ? styles.rowOwn : null, pressed ? styles.rowPressed : null]}
    >
      <View
        style={[
          styles.place,
          place === 'top' ? styles.placeTop : null,
          place === 'bottom' ? styles.placeBottom : null,
        ]}
      />
      <Txt variant="figureSm" tone={row.isUser ? 'ink' : 'ash'} style={styles.rank}>
        {row.rank}
      </Txt>
      <Txt variant={row.isUser ? 'smallStrong' : 'small'} numberOfLines={1} style={styles.fill}>
        {row.name}
      </Txt>
      <Txt variant="figureSm" tone="ash" style={styles.count}>
        {row.played}
      </Txt>
      <Txt variant="figureSm" style={styles.count}>
        {row.won}
      </Txt>
      <Txt variant="figureSm" style={styles.count}>
        {row.drawn}
      </Txt>
      <Txt variant="figureSm" style={styles.count}>
        {row.lost}
      </Txt>
      <Txt variant="figureSm" tone="ash" style={styles.difference}>
        {signed(row.goalDifference)}
      </Txt>
      <Txt variant="figure" style={styles.points}>
        {row.points}
      </Txt>
    </Pressable>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={styles.fact}>
      <Txt variant="body" style={styles.fill}>
        {label}
      </Txt>
      <Txt variant="figure">{value}</Txt>
    </View>
  );
}

/** What the table has no room for: goals, form, strength, and the two matches with the user's club. */
function ClubFacts({ row, season }: { row: LeagueTableRow; season: LeagueSeason }) {
  const t = useT();
  const meetings = row.isUser
    ? []
    : season.fixtures.filter((fixture) => fixture.home.clubId === row.clubId || fixture.away.clubId === row.clubId);

  return (
    <View>
      <View style={styles.club}>
        <GameImage source={resolveMedia(row.imgUrl)} fallback={DEFAULT_CLUB_SOURCE} size={48} />
        <Txt variant="body" tone="ash" style={styles.fill}>
          {row.isUser ? t('league.yours') : divisionName(t, season.division)}
        </Txt>
      </View>
      <Fact label={t('league.clubRecord')} value={`${row.won}, ${row.drawn}, ${row.lost}`} />
      <Fact label={t('league.clubGoals')} value={`${row.goalsFor}, ${row.goalsAgainst}`} />
      {row.rating !== null ? <Fact label={t('league.clubOverall')} value={formatNumber(row.rating)} /> : null}
      {row.form.length ? (
        <View
          accessible
          accessibilityLabel={`${t('league.clubForm')}: ${row.form.map((result) => t(`league.resultName.${result}`)).join(', ')}`}
          style={styles.fact}
        >
          <Txt variant="body" style={styles.fill}>
            {t('league.clubForm')}
          </Txt>
          <View style={styles.form}>
            {row.form.map((result, index) => (
              <Txt key={index} variant="figure" tone={RESULT_TONE[result]}>
                {t(`league.form.${result}`)}
              </Txt>
            ))}
          </View>
        </View>
      ) : null}
      {meetings.length ? (
        <>
          <Txt variant="title" accessibilityRole="header" style={styles.meetings}>
            {t('league.clubMeetings')}
          </Txt>
          {meetings.map((fixture) => (
            <Fact
              key={fixture.id}
              label={t(fixture.home.isUser ? 'league.meetingHome' : 'league.meetingAway', { round: fixture.round })}
              value={scoreOf(fixture) ?? t('league.notPlayed')}
            />
          ))}
        </>
      ) : null}
    </View>
  );
}

/** logic.md 1.11 LG3 / LG4 / LG10: the 20 clubs, the user's own marked, with the places that go up and down. */
export function LeagueTable({ season }: { season: LeagueSeason }) {
  const t = useT();
  const [opened, setOpened] = useState<LeagueTableRow | null>(null);
  const [open, setOpen] = useState(false);
  const { division, table } = season;

  return (
    <View>
      <View style={styles.notes}>
        <PlaceNote tone="ok">
          {division === 0
            ? t('league.placeChampion')
            : t('league.placePromoted', { division: t(`league.division.${(division - 1) as 0 | 1 | 2 | 3 | 4 | 5}`) })}
        </PlaceNote>
        {division === LOWEST_DIVISION ? (
          <Txt variant="small" tone="ash">
            {t('league.noRelegation')}
          </Txt>
        ) : (
          <PlaceNote tone="danger">
            {t('league.placeRelegated', { division: t(`league.division.${(division + 1) as 1 | 2 | 3 | 4 | 5 | 6}`) })}
          </PlaceNote>
        )}
      </View>

      {/* Each row says its figures with their names, so the heads are not read out. */}
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden style={styles.head}>
        <View style={styles.place} />
        <Txt variant="micro" tone="ash" style={styles.headClub}>
          {t('league.columnClub')}
        </Txt>
        <Txt variant="micro" tone="ash" style={styles.count}>
          {t('league.columnPlayed')}
        </Txt>
        <Txt variant="micro" tone="ash" style={styles.count}>
          {t('league.columnWon')}
        </Txt>
        <Txt variant="micro" tone="ash" style={styles.count}>
          {t('league.columnDrawn')}
        </Txt>
        <Txt variant="micro" tone="ash" style={styles.count}>
          {t('league.columnLost')}
        </Txt>
        <Txt variant="micro" tone="ash" style={styles.difference}>
          {t('league.columnDifference')}
        </Txt>
        <Txt variant="micro" tone="ash" style={styles.points}>
          {t('league.columnPoints')}
        </Txt>
      </View>

      {table.map((row) => (
        <Row
          key={row.clubId}
          row={row}
          place={placeOf(row, season)}
          onOpen={() => {
            setOpened(row);
            setOpen(true);
          }}
        />
      ))}

      <View style={styles.notes}>
        <Txt variant="small" tone="ash">
          {t('league.columnsNote')}
        </Txt>
        <Txt variant="small" tone="ash">
          {t('league.tieNote')}
        </Txt>
      </View>

      <Sheet
        visible={open}
        onClose={() => setOpen(false)}
        title={opened?.name ?? ''}
        hint={opened ? t('league.clubHint', { rank: opened.rank, points: opened.points }) : undefined}
      >
        {opened ? <ClubFacts row={opened} season={season} /> : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  notes: { gap: space.xs, paddingHorizontal: space.xl, paddingVertical: space.md },
  note: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  noteMark: { width: 4, height: 16 },

  // The columns are as narrow as their figures, so a 320 point phone still has room for the name.
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 28,
    paddingRight: space.lg,
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  headClub: { flex: 1, paddingLeft: space.md },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    paddingRight: space.lg,
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  rowOwn: { backgroundColor: color.cyanWash },
  rowPressed: { backgroundColor: color.fog },
  place: { width: 4, alignSelf: 'stretch' },
  placeTop: { backgroundColor: color.ok },
  placeBottom: { backgroundColor: color.danger },
  rank: { width: 32, paddingLeft: space.md },
  count: { width: 21, textAlign: 'right' },
  difference: { width: 29, textAlign: 'right' },
  points: { width: 30, textAlign: 'right' },

  club: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingBottom: space.md },
  fact: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.sm,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  form: { flexDirection: 'row', gap: space.sm },
  meetings: { paddingTop: space.lg, paddingBottom: space.sm },
});
