/**
 * Everyone who could go into the selected slot, under the pitch: the bench,
 * the youth team and the XI (to swap two starters). Each row shows
 * the player's score and fit at the selected position, and his overall.
 */
import { memo, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { PlayerStyleBadge } from '@/components/PlayerStyleBadge';
import { NumberedName } from '@/components/ShirtNumber';
import { useT } from '@/i18n';
import { BENCH_LIMIT, SQUAD_LIMIT } from '@/lib/squadGroups';
import { isDayOnePlayer } from '@/lib/squadIdentity';
import { color, space } from '@/theme';
import { Tut } from '@/tutorial/targets';
import { IconButton, Txt } from '@/ui';
import { primaryPosition } from './lineupRules';
import type { RosterRow, YouthRow } from './useLineupEditor';

type RosterListProps = {
  /** The role of the selected slot: scores, fit and style are read there. */
  role: string;
  bench: RosterRow[];
  starters: RosterRow[];
  youth: YouthRow[];
  /** Everyone the club owns. */
  total: number;
  disabled?: boolean;
  onPick: (userPlayerId: number) => void;
  /** logic.md 6.7: up to the bench or down to the youth team. */
  onMove: (userPlayerId: number, to: 'bench' | 'youth') => void;
  onOpenDetail: (userPlayerId: number) => void;
  /** Where Hao Steven's row sits inside this list (the guided tour scrolls to it). */
  onDayOneLayout?: (y: number, height: number) => void;
};

type RowProps = {
  row: RosterRow;
  role: string;
  /** Replaces the overall line: why the player waits, or where he plays. */
  note?: string;
  dimmed?: boolean;
  /** Leaves the play style out, so a long note stays readable. */
  plain?: boolean;
  disabled?: boolean;
  /** Hao Steven outside the XI: his row's detail button is the tour's target. */
  tutDetail?: boolean;
  /** The group his move button sends him to; none for a starter. */
  moveTo?: 'bench' | 'youth';
  onMove?: (userPlayerId: number, to: 'bench' | 'youth') => void;
  onPick: (userPlayerId: number) => void;
  onOpenDetail: (userPlayerId: number) => void;
};

const Row = memo(function Row({
  row,
  role,
  note,
  dimmed,
  plain,
  disabled,
  tutDetail,
  moveTo,
  onMove,
  onPick,
  onOpenDetail,
}: RowProps) {
  // Memoised: it reads the language itself, so a change of language draws it again.
  const t = useT();
  const { card } = row;
  const score = Math.round(row.score);
  const fit = Math.round(row.fit * 100);
  const overall = Math.round(row.overall);
  const facts = { name: card.name, position: primaryPosition(card), overall, role, score, fit };
  // What a screen reader says for the row; the note, a sentence of its own, follows it.
  const spoken = card.shirtNumber
    ? t('squad.rowNumberedA11y', { ...facts, number: card.shirtNumber })
    : t('squad.rowA11y', facts);

  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: Boolean(disabled), selected: row.current }}
        accessibilityLabel={note ? `${spoken} ${note}.` : spoken}
        accessibilityHint={row.current ? undefined : t('squad.moveToRoleA11y', { role })}
        disabled={disabled}
        onPress={() => onPick(card.userPlayerId)}
        style={({ pressed }) => [styles.rowMain, pressed ? styles.rowPressed : null]}
      >
        <Txt variant="h3" tone={dimmed ? 'smoke' : 'ink'} numberOfLines={1} style={styles.position}>
          {primaryPosition(card)}
        </Txt>
        <View style={[styles.who, dimmed ? styles.dimmed : null]}>
          <NumberedName number={card.shirtNumber} name={card.name} />
          <View style={styles.meta}>
            <Txt
              variant="small"
              tone={row.current ? 'cyanInk' : 'ash'}
              numberOfLines={1}
              style={plain ? styles.noteAlone : styles.note}
            >
              {note ?? t('squad.overall', { overall })}
            </Txt>
            {plain ? null : (
              <View style={styles.badge}>
                <PlayerStyleBadge style={card.playStyle} position={role} compact />
              </View>
            )}
          </View>
        </View>
        <View style={[styles.rating, dimmed ? styles.dimmed : null]}>
          <Txt variant="figure" numberOfLines={1}>
            {score}
          </Txt>
          <Txt variant="micro" tone={fit >= 88 ? 'ash' : 'smoke'} numberOfLines={1}>
            {t('squad.fit', { fit })}
          </Txt>
        </View>
      </Pressable>
      {moveTo ? (
        <IconButton
          icon={moveTo === 'bench' ? 'arrow-up-bold-outline' : 'arrow-down-bold-outline'}
          label={t(moveTo === 'bench' ? 'squad.toBenchA11y' : 'squad.toYouthA11y', { name: card.name })}
          tone={moveTo === 'bench' ? 'cyanInk' : 'ash'}
          size={24}
          disabled={disabled}
          onPress={() => onMove?.(card.userPlayerId, moveTo)}
        />
      ) : null}
      <Tut id={tutDetail ? 'lineup-day-one-detail' : undefined}>
        <IconButton
          icon="card-account-details-outline"
          label={t('squad.detailsOfA11y', { name: card.name })}
          tone="ash"
          size={24}
          onPress={() => onOpenDetail(card.userPlayerId)}
        />
      </Tut>
    </View>
  );
});

function SectionHead({ title, count, caption }: { title: string; count: number | string; caption?: string }) {
  return (
    <View style={styles.sectionHead}>
      <View style={styles.sectionTitle}>
        <Txt variant="h3" accessibilityRole="header">
          {title}
        </Txt>
        <Txt variant="figureSm" tone="ash">
          {count}
        </Txt>
      </View>
      {caption ? (
        <Txt variant="small" tone="ash" numberOfLines={1} style={styles.sectionCaption}>
          {caption}
        </Txt>
      ) : null}
    </View>
  );
}

export const RosterList = memo(function RosterList({
  role,
  bench,
  starters,
  youth,
  total,
  disabled,
  onPick,
  onMove,
  onOpenDetail,
  onDayOneLayout,
}: RosterListProps) {
  const t = useT();

  /** Hao Steven's row is a tour target; its place in the list is reported for scrolling. */
  function wrap(row: RosterRow, element: ReactNode) {
    if (!isDayOnePlayer(row.card)) return element;
    return (
      <View
        key={row.card.userPlayerId}
        onLayout={(event: LayoutChangeEvent) =>
          onDayOneLayout?.(event.nativeEvent.layout.y, event.nativeEvent.layout.height)
        }
      >
        <Tut id="lineup-roster-day-one">{element}</Tut>
      </View>
    );
  }

  return (
    <View style={styles.list}>
      <Txt variant="smallStrong" tone={total >= SQUAD_LIMIT ? 'danger' : 'ash'} style={styles.total}>
        {t('squad.squadTotal', { count: total, limit: SQUAD_LIMIT })}
      </Txt>
      <SectionHead
        title={t('squad.bench')}
        count={t('squad.countOf', { count: bench.length, limit: BENCH_LIMIT })}
        caption={t('squad.ratingAt', { role })}
      />
      {bench.length === 0 ? (
        <Txt variant="small" tone="ash" style={styles.empty}>
          {t('squad.benchEmpty')}
        </Txt>
      ) : null}
      {bench.map((row) =>
        wrap(
          row,
          <Row
            key={row.card.userPlayerId}
            row={row}
            role={role}
            dimmed={row.blocked}
            disabled={disabled}
            tutDetail={isDayOnePlayer(row.card)}
            moveTo="youth"
            onMove={onMove}
            onPick={onPick}
            onOpenDetail={onOpenDetail}
          />,
        ),
      )}

      <SectionHead title={t('squad.youth')} count={youth.length} caption={t('squad.ratingAt', { role })} />
      <Txt variant="small" tone="ash" style={styles.youthNote}>
        {youth.length > 0 ? t('squad.youthNote') : t('squad.youthEmpty')}
      </Txt>
      {youth.map(({ row, heldBy }) =>
        wrap(
          row,
          <Row
            key={row.card.userPlayerId}
            row={row}
            role={role}
            note={heldBy ? t('squad.alreadyPicked', { name: heldBy.name }) : undefined}
            dimmed={row.blocked || Boolean(heldBy)}
            plain={Boolean(heldBy)}
            disabled={disabled}
            tutDetail={isDayOnePlayer(row.card)}
            moveTo="bench"
            onMove={onMove}
            onPick={onPick}
            onOpenDetail={onOpenDetail}
          />,
        ),
      )}

      {starters.length > 0 ? (
        <SectionHead title={t('squad.starters')} count={starters.length} caption={t('squad.tapToSwap')} />
      ) : null}
      {starters.map((row) =>
        wrap(
          row,
          <Row
            key={row.card.userPlayerId}
            row={row}
            role={role}
            note={
              row.current
                ? t('squad.selectedSlot')
                : row.playsAt
                  ? t('squad.playingAt', { position: row.playsAt })
                  : t('squad.playing')
            }
            dimmed={row.blocked && !row.current}
            disabled={disabled}
            onPick={onPick}
            onOpenDetail={onOpenDetail}
          />,
        ),
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  list: { paddingBottom: space.lg },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: space.md,
    paddingHorizontal: space.xl,
    paddingTop: space.lg,
    paddingBottom: space.sm,
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  sectionTitle: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  sectionCaption: { flexShrink: 1, textAlign: 'right' },
  empty: { paddingHorizontal: space.xl, paddingVertical: space.lg },
  total: { paddingHorizontal: space.xl, paddingTop: space.lg },
  youthNote: { paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: space.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 62,
    paddingRight: space.sm,
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  rowMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 62,
    paddingLeft: space.xl,
    paddingVertical: space.sm,
  },
  rowPressed: { backgroundColor: color.mist },
  position: { width: 46 },
  who: { flex: 1, gap: 2 },
  // On a narrow phone the style's name does not fit beside the note: it takes a line of its own, whole.
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.sm, rowGap: 2 },
  note: { flexShrink: 0 },
  noteAlone: { flexShrink: 1 },
  badge: { flexShrink: 1, minWidth: 0 },
  rating: { minWidth: 52, alignItems: 'flex-end' },
  dimmed: { opacity: 0.5 },
});
