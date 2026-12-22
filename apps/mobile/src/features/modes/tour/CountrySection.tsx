import type { ComponentRef, RefObject } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Flag } from '@/components/ModeParts';
import { formatMoney, STATUS_LABEL, trainingCardName } from '@/hooks/useGameModes';
import { useT, type TFunction } from '@/i18n';
import { color, space } from '@/theme';
import type { StageStatus, TourCountryView, TourTeamView } from '@/types';
import { Button, hapticTap, Icon, Meter, Notice, Txt } from '@/ui';
import { aroundSlot, lastScore, RunRow, SLOT, Ticket, TicketFigure, TicketRule } from '../parts';

/** "Leg 2, 3/8 teams": which leg of the tour the country is, and how far it has been played. */
function legLine(country: TourCountryView, t: TFunction) {
  const number = country.index + 1;
  if (country.finished) return t('modes.legFinished', { number });
  if (!country.unlocked) return t('modes.legLocked', { number });
  return t('modes.legProgress', { number, cleared: country.clearedCount, total: country.teamCount });
}

type CountrySectionProps = {
  country: TourCountryView;
  /** The country that has to be finished first; null for the first leg. */
  previousName: string | null;
  open: boolean;
  /** A country is being opened on the server: no second start meanwhile. */
  starting: boolean;
  /** Why the last start did not work; shown where the button is. */
  error: string;
  onToggle: () => void;
  onPlay: (team: TourTeamView) => void;
  /** The cyan ticket, so the screen can bring it into view. */
  ticketRef?: RefObject<ComponentRef<typeof View> | null>;
  onTicketLayout?: () => void;
};

/** The team to play now in a country; null when it is locked or finished. */
export function teamToPlay(country: TourCountryView): TourTeamView | null {
  if (!country.unlocked) return null;
  return country.teams.find((team) => team.status === 'open' || team.status === 'retry') ?? null;
}

/** One leg of the tour: the country as a row, its teams when it is open. */
export function CountrySection({
  country,
  previousName,
  open,
  starting,
  error,
  onToggle,
  onPlay,
  ticketRef,
  onTicketLayout,
}: CountrySectionProps) {
  const t = useT();
  const locked = !country.unlocked;
  const leg = legLine(country, t);
  const bonus = `+${formatMoney(country.bonus)}`;
  const card = trainingCardName(country.card);
  const current = teamToPlay(country);
  // The reward of the country as one sentence, cut where the figure is drawn in its own style.
  const [bonusBefore, bonusAfter] = aroundSlot(
    country.finished
      ? card
        ? t('modes.countryBonusClaimedWithCard', { bonus: SLOT, card })
        : t('modes.countryBonusClaimed', { bonus: SLOT })
      : card
        ? t('modes.countryBonusWithCard', { bonus: SLOT, card })
        : t('modes.countryBonus', { bonus: SLOT }),
  );

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={t('modes.countryA11y', { name: country.name, leg, bonus })}
        onPress={() => {
          hapticTap();
          onToggle();
        }}
      >
        {({ pressed }) => (
          <View style={[styles.head, pressed ? styles.headPressed : null]}>
            <View style={locked ? styles.flagLocked : null}>
              <Flag slug={country.slug} name={country.name} large />
            </View>
            <View style={styles.headText}>
              <Txt variant="h3" tone={locked ? 'smoke' : 'ink'} numberOfLines={1}>
                {country.name}
              </Txt>
              <View style={styles.headState}>
                {country.finished ? (
                  <Icon name="check" size={14} tone="ok" />
                ) : locked ? (
                  <Icon name="lock-outline" size={14} tone="smoke" />
                ) : null}
                <Txt variant="small" tone={locked ? 'smoke' : 'ash'} numberOfLines={1}>
                  {leg}
                </Txt>
              </View>
            </View>
            <View style={styles.headBonus}>
              <Txt variant="figureSm" tone={country.finished ? 'ok' : locked ? 'smoke' : 'goldInk'}>
                {bonus}
              </Txt>
              <Txt variant="micro" tone="smoke">
                {country.finished ? t('modes.countryBonusClaimedCaption') : t('modes.countryBonusCaption')}
              </Txt>
            </View>
            <Icon name={open ? 'chevron-up' : 'chevron-down'} size={22} tone="smoke" />
          </View>
        )}
      </Pressable>
      {/* The divider under a country is also how far it has been played. */}
      <Meter value={country.teamCount ? country.clearedCount / country.teamCount : 0} tone="ink" height={2} />

      {open ? (
        <View style={styles.body}>
          <View style={styles.bodyText}>
            <Txt variant="small" tone="ash">
              {locked
                ? previousName
                  ? t('modes.countryLockedBy', { country: previousName })
                  : t('modes.countryLockedByPrevious')
                : t('modes.countryRule', { count: country.teamCount })}
            </Txt>
            <Txt variant="small" tone="ash">
              {bonusBefore}
              <Txt variant="smallStrong" tone={country.finished ? 'ok' : 'goldInk'}>
                {bonus}
              </Txt>
              {bonusAfter}
            </Txt>
          </View>

          <View>
            {country.teams.map((team, at) => {
              const status: StageStatus = locked ? 'locked' : team.status;
              const number = team.index + 1;
              const score = lastScore(team.match);
              const strength = team.isBoss
                ? t('modes.bossStrength', { boss: t('modes.bossTeam'), strength: team.strength })
                : t('modes.strength', { strength: team.strength });

              if (current && team.stageKey === current.stageKey) {
                return (
                  <View key={team.stageKey} ref={ticketRef} collapsable={false} onLayout={onTicketLayout}>
                    <Ticket
                      number={number}
                      title={team.name}
                      facts={[
                        strength,
                        ...(status === 'retry'
                          ? [score ? t('modes.retryWithScore', { score }) : t('modes.retryNeeded')]
                          : []),
                      ]}
                      action={
                        <Button
                          label={status === 'retry' ? t('modes.replay') : t('modes.startMatch')}
                          variant="dark"
                          size="lg"
                          full
                          icon="soccer"
                          loading={starting}
                          onPress={() => onPlay(team)}
                        />
                      }
                    >
                      <TicketRule />
                      <TicketFigure label={t('modes.winReward')} value={`+${formatMoney(team.reward)}`} />
                    </Ticket>
                    {/* Next to the button that failed. */}
                    {error ? (
                      <View style={styles.ticketError}>
                        <Notice tone="error">{error}</Notice>
                      </View>
                    ) : null}
                  </View>
                );
              }

              // A boss team: the same sentence, cut where "Boss team" is drawn in its own style.
              const bossParts = team.isBoss
                ? aroundSlot(t('modes.bossStrength', { boss: SLOT, strength: team.strength }))
                : null;
              const rowLabel = {
                number,
                name: team.name,
                strength,
                reward: formatMoney(team.reward),
                status: status === 'cleared' ? t('modes.teamBeaten') : STATUS_LABEL[status],
              };

              return (
                <RunRow
                  key={team.stageKey}
                  number={number}
                  title={team.name}
                  dim={status === 'locked'}
                  first={at === 0}
                  last={at === country.teams.length - 1}
                  flush={Boolean(current) && country.teams[at + 1]?.stageKey === current?.stageKey}
                  accessibilityLabel={
                    score ? t('modes.teamRowScoreA11y', { ...rowLabel, score }) : t('modes.teamRowA11y', rowLabel)
                  }
                  sub={
                    <Txt variant="small" tone={status === 'locked' ? 'smoke' : 'ash'} numberOfLines={1}>
                      {bossParts ? (
                        <>
                          {bossParts[0]}
                          <Txt variant="smallStrong" tone={status === 'locked' ? 'smoke' : 'goldInk'}>
                            {t('modes.bossTeam')}
                          </Txt>
                          {bossParts[1]}
                        </>
                      ) : (
                        strength
                      )}
                    </Txt>
                  }
                  right={
                    <>
                      <Txt variant="figureSm" tone={status === 'locked' ? 'smoke' : 'goldInk'}>
                        +{formatMoney(team.reward)}
                      </Txt>
                      {status === 'cleared' ? (
                        <Txt variant="micro" tone="ok">
                          {score ? t('modes.teamBeatenScore', { score }) : t('modes.teamBeaten')}
                        </Txt>
                      ) : status === 'locked' ? (
                        <Icon name="lock-outline" size={16} tone="smoke" />
                      ) : (
                        <Txt variant="micro" tone={status === 'retry' ? 'danger' : 'cyanInk'}>
                          {STATUS_LABEL[status]}
                        </Txt>
                      )}
                    </>
                  }
                />
              );
            })}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 72,
    paddingHorizontal: space.xl,
    paddingVertical: space.md,
  },
  headPressed: { backgroundColor: color.mist },
  flagLocked: { opacity: 0.4 },
  headText: { flex: 1, gap: 2 },
  headState: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  headBonus: { alignItems: 'flex-end' },
  body: { paddingTop: space.md, paddingBottom: space.lg, gap: space.md, borderBottomWidth: 1, borderBottomColor: color.line },
  bodyText: { paddingHorizontal: space.xl, gap: space.xs },
  ticketError: { paddingHorizontal: space.xl, paddingTop: space.md },
});
