/**
 * logic.md 7.10: the coach's row under the pitch (his team's idea in one line,
 * the shouts one tap behind a button) and, in the tactics sheet, the formation
 * of this match and what his last change did.
 */
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { MatchCoachState } from '@/hooks/useMatchCoach';
import { useT } from '@/i18n';
import {
  barSubject,
  COACH_FORMATIONS,
  COACH_SHOUTS,
  ideaKey,
  mainFact,
  percent,
  shoutWaitMinutes,
  type CoachReview,
} from '@/lib/coachReport';
import { color, radius, space } from '@/theme';
import { Button, hapticImpact, hapticTap, IconButton, Notice, Txt } from '@/ui';

/** How long a refused shout stays in the row. */
const REFUSAL_MS = 5000;

type T = ReturnType<typeof useT>;

function changeText(t: T, review: CoachReview) {
  if (review.type === 'shout' && review.shout) return t(`coach.change.${review.shout}`);
  if (review.type === 'formation') return t('coach.change.formation', { formation: review.formation ?? '' });
  const effects = review.effects
    .map((effect) => t(`coach.effect.${effect.key}.${effect.direction > 0 ? 'up' : 'down'}`))
    .join(', ');
  return t('coach.change.tactics', { effects });
}

function resultText(t: T, review: CoachReview) {
  if (!review.before || !review.after || !review.verdict || review.reason === 'short') return t('coach.shortBar');
  const fact = mainFact(review);
  return t('coach.resultBar', {
    verdict: t(`coach.verdict.${review.verdict}`),
    minutes: review.minutes,
    fact: t(`coach.fact.${fact}`, {
      before: percent(review.before[fact]),
      after: percent(review.after[fact]),
    }),
  });
}

/** One row of a fixed height, so the pitch never moves. Nothing for a viewer who coaches neither team. */
export function MatchCoachBar({ state, disabled }: { state: MatchCoachState; disabled?: boolean }) {
  const t = useT();
  const [isOpen, setIsOpen] = useState(false);
  const { shoutRefusal, clearShoutRefusal } = state;
  useEffect(() => {
    if (!shoutRefusal) return undefined;
    const timer = setTimeout(clearShoutRefusal, REFUSAL_MS);
    return () => clearTimeout(timer);
  }, [clearShoutRefusal, shoutRefusal]);

  if (!state.isCoaching) return null;

  const wait = shoutWaitMinutes(state.readyFrame, state.frameId);
  const blocked = Boolean(disabled) || state.isShouting || wait > 0;

  if (isOpen && !blocked) {
    return (
      <View accessibilityRole="toolbar" style={styles.bar}>
        {COACH_SHOUTS.map((kind) => (
          <Pressable
            key={kind}
            accessibilityRole="button"
            onPress={() => {
              hapticImpact();
              state.sendShout(kind);
              setIsOpen(false);
            }}
            style={({ pressed }) => [styles.shout, pressed ? styles.pressed : null]}
          >
            <Txt variant="smallStrong" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
              {t(`coach.shout.${kind}`)}
            </Txt>
          </Pressable>
        ))}
        <IconButton icon="close" size={20} label={t('coach.shoutClose')} onPress={() => setIsOpen(false)} />
      </View>
    );
  }

  const report = state.entry?.report ?? null;
  const subject = barSubject(state.entry, state.frameId);
  const review = report?.review ?? null;
  const told =
    review && subject !== 'idea' ? (subject === 'change' ? changeText(t, review) : resultText(t, review)) : null;
  const line = shoutRefusal
    ? t(shoutRefusal)
    : (told ?? (report?.idea ? t(ideaKey(report.idea)) : t('coach.ideaNone')));
  const activeShout = report?.shout ?? null;

  return (
    <View style={styles.bar}>
      <View style={styles.line} accessibilityLiveRegion={shoutRefusal || told ? 'polite' : 'none'}>
        <Txt
          variant={told ? 'small' : 'smallStrong'}
          tone={shoutRefusal ? 'danger' : told || report?.idea ? 'ink' : 'ash'}
          numberOfLines={2}
          adjustsFontSizeToFit
          minimumFontScale={0.85}
        >
          {line}
        </Txt>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          wait > 0
            ? activeShout
              ? t('coach.shoutActiveA11y', { shout: t(`coach.shout.${activeShout.kind}`), minutes: wait })
              : t('coach.shoutWaitA11y', { minutes: wait })
            : t('coach.shoutOpenA11y')
        }
        accessibilityState={{ disabled: blocked, busy: state.isShouting }}
        disabled={blocked}
        onPress={() => {
          hapticTap();
          clearShoutRefusal();
          setIsOpen(true);
        }}
        style={({ pressed }) => [
          styles.open,
          activeShout ? styles.active : null,
          pressed ? styles.pressed : null,
        ]}
      >
        <Txt variant="smallStrong" tone={blocked && !activeShout ? 'ash' : 'ink'} numberOfLines={1}>
          {activeShout
            ? t(`coach.shout.${activeShout.kind}`)
            : wait > 0
              ? t('coach.shoutWait', { minutes: wait })
              : t('coach.shoutOpen')}
        </Txt>
      </Pressable>
    </View>
  );
}

function ReviewRow({ label, before, after }: { label: string; before: string; after: string }) {
  return (
    <View style={styles.row}>
      <Txt variant="small" tone="ash" style={styles.rowLabel}>
        {label}
      </Txt>
      <Txt variant="figureSm" style={styles.rowValue}>
        {before}
      </Txt>
      <Txt variant="figureSm" style={styles.rowValue}>
        {after}
      </Txt>
    </View>
  );
}

/** PH: the last change and the minutes before and after it. */
function ReviewPanel({ review }: { review: CoachReview }) {
  const t = useT();
  const { before, after } = review;
  const compared = review.status === 'done' && review.reason !== 'short' && before && after;
  return (
    <View style={styles.section}>
      <Txt variant="h3">{t('coach.reviewTitle')}</Txt>
      <Txt variant="small">{changeText(t, review)}</Txt>
      {compared ? (
        <>
          <Txt variant="bodyStrong">{t(`coach.verdict.${review.verdict ?? 'unclear'}`)}</Txt>
          <View>
            <View style={styles.row}>
              <View style={styles.rowLabel} />
              <Txt variant="micro" tone="ash" style={styles.rowValue}>
                {t('coach.columnBefore')}
              </Txt>
              <Txt variant="micro" tone="ash" style={styles.rowValue}>
                {t('coach.columnAfter')}
              </Txt>
            </View>
            <ReviewRow
              label={t('coach.rowPossession')}
              before={`${percent(before.possession)}%`}
              after={`${percent(after.possession)}%`}
            />
            <ReviewRow
              label={t('coach.rowTerritory')}
              before={`${percent(before.territory)}%`}
              after={`${percent(after.territory)}%`}
            />
            <ReviewRow label={t('coach.rowShots')} before={`${before.shots}`} after={`${after.shots}`} />
            <ReviewRow
              label={t('coach.rowShotsAgainst')}
              before={`${before.shotsAgainst}`}
              after={`${after.shotsAgainst}`}
            />
          </View>
          <Txt variant="small" tone="ash">
            {t('coach.reviewNote', { minutes: review.minutes })}
          </Txt>
        </>
      ) : (
        <Txt variant="small" tone="ash">
          {review.status === 'done'
            ? t('coach.reviewShort')
            : t('coach.reviewRunning', { minutes: review.minutes })}
        </Txt>
      )}
    </View>
  );
}

/** Above the team's tactics in the tactics sheet: the formation of this match, and the last change. */
export function MatchCoachPanel({ state, disabled }: { state: MatchCoachState; disabled?: boolean }) {
  const t = useT();
  const current = state.entry?.report.formation ?? null;
  const { clearFormation, pickFormation } = state;
  // Each opening of the sheet starts without the last choice and the answer to it.
  useEffect(
    () => () => {
      clearFormation();
      pickFormation(null);
    },
    [clearFormation, pickFormation],
  );

  if (!state.isCoaching) return null;

  const review = state.entry?.report.review ?? null;
  const target = state.pickedFormation;
  const arriving = state.sentFormation && state.sentFormation !== current ? state.sentFormation : null;

  return (
    <>
      {review ? <ReviewPanel review={review} /> : null}
      <View style={styles.section}>
        <Txt variant="h3">{t('coach.formationTitle')}</Txt>
        <Txt variant="small" tone="ash">
          {t('coach.formationHint')}
        </Txt>
        <View accessibilityRole="radiogroup" style={styles.formations}>
          {COACH_FORMATIONS.map((formation) => {
            const selected = formation === (target ?? current);
            return (
              <Pressable
                key={formation}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected, disabled: Boolean(disabled) }}
                // react-native-web reads the aria prop, not accessibilityState.
                aria-checked={selected}
                disabled={disabled}
                onPress={() => {
                  hapticTap();
                  clearFormation();
                  pickFormation(formation);
                }}
                style={({ pressed }) => [
                  styles.formation,
                  selected ? styles.formationOn : null,
                  pressed ? styles.pressed : null,
                ]}
              >
                <Txt variant="figureSm">{formation}</Txt>
              </Pressable>
            );
          })}
        </View>
        {state.formationRefusal ? <Notice tone="error">{t(state.formationRefusal)}</Notice> : null}
        {arriving ? <Notice tone="ok">{t('coach.formationSent', { formation: arriving })}</Notice> : null}
        <Button
          label={target ? t('coach.formationApply', { formation: target }) : t('coach.formationPick')}
          variant="quiet"
          full
          disabled={!target || disabled || Boolean(arriving)}
          loading={state.isChangingFormation}
          onPress={() => {
            if (target) state.changeFormation(target);
          }}
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.line,
    backgroundColor: color.paper,
  },
  line: { flex: 1, justifyContent: 'center' },
  open: {
    minHeight: 44,
    minWidth: 92,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.md,
    borderRadius: radius.sm,
    backgroundColor: color.fog,
  },
  active: { backgroundColor: color.blueWash },
  shout: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.xs,
    borderRadius: radius.sm,
    backgroundColor: color.fog,
  },
  pressed: { backgroundColor: color.line },
  section: {
    gap: space.sm,
    paddingBottom: space.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.line,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 32,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.line,
  },
  rowLabel: { flex: 1 },
  rowValue: { width: 56, textAlign: 'right' },
  formations: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  formation: {
    // Three in a row on the narrowest phone.
    flexBasis: '30%',
    flexGrow: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: color.fog,
    backgroundColor: color.fog,
  },
  formationOn: { borderColor: color.cyanInk, backgroundColor: color.blueWash },
});
