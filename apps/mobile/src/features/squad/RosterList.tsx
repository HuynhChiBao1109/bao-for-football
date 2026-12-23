/**
 * Everyone who could go into the selected slot, under the pitch: the bench,
 * the XI (to swap two starters) and the versions left waiting. Each row shows
 * the player's score and fit at the selected position, and his overall.
 */
import { memo, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { PlayerStyleBadge } from '@/components/PlayerStyleBadge';
import { NumberedName } from '@/components/ShirtNumber';
import { useT } from '@/i18n';
import { identityOf, type WaitingPlayer } from '@/lib/squadIdentity';
import { color, space } from '@/theme';
import { Tut } from '@/tutorial/targets';
import { IconButton, Txt } from '@/ui';
import { primaryPosition } from './lineupRules';
import type { RosterRow } from './useLineupEditor';

type RosterListProps = {
  /** The role of the selected slot: scores, fit and style are read there. */
  role: string;
  bench: RosterRow[];
  starters: RosterRow[];
  waiting: WaitingPlayer<RosterRow>[];
  disabled?: boolean;
  onPick: (userPlayerId: number) => void;
  onOpenDetail: (userPlayerId: number) => void;
  /** Where Loki's row sits inside this list (the guided tour scrolls to it). */
  onLokiLayout?: (y: number, height: number) => void;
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
  /** Loki outside the XI: his row's detail button is the tour's target. */
  tutDetail?: boolean;
  onPick: (userPlayerId: number) => void;
  onOpenDetail: (userPlayerId: number) => void;
};

const Row = memo(function Row({ row, role, note, dimmed, plain, disabled, tutDetail, onPick, onOpenDetail }: RowProps) {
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
      <Tut id={tutDetail ? 'lineup-loki-detail' : undefined}>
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

function SectionHead({ title, count, caption }: { title: string; count: number; caption?: string }) {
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
  waiting,
  disabled,
  onPick,
  onOpenDetail,
  onLokiLayout,
}: RosterListProps) {
  const t = useT();

  /** Loki's row is a tour target; its place in the list is reported for scrolling. */
  function wrap(row: RosterRow, element: ReactNode) {
    if (identityOf(row.card) !== 'loki') return element;
    return (
      <View
        key={row.card.userPlayerId}
        onLayout={(event: LayoutChangeEvent) =>
          onLokiLayout?.(event.nativeEvent.layout.y, event.nativeEvent.layout.height)
        }
      >
        <Tut id="lineup-roster-loki">{element}</Tut>
      </View>
    );
  }

  return (
    <View style={styles.list}>
      <SectionHead title={t('squad.bench')} count={bench.length} caption={t('squad.ratingAt', { role })} />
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
            tutDetail={identityOf(row.card) === 'loki'}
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

      {waiting.length > 0 ? (
        <>
          <SectionHead title={t('squad.waitingList')} count={waiting.length} />
          <Txt variant="small" tone="ash" style={styles.waitingNote}>
            {t('squad.waitingNote')}
          </Txt>
        </>
      ) : null}
      {waiting.map(({ item, blockedBy }) =>
        wrap(
          item,
          <Row
            key={item.card.userPlayerId}
            row={item}
            role={role}
            note={t('squad.alreadyPicked', { name: blockedBy.name })}
            dimmed
            plain
            disabled={disabled}
            tutDetail={identityOf(item.card) === 'loki'}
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
  waitingNote: { paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: space.sm },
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
