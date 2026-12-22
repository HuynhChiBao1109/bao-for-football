import type { ComponentRef, RefObject } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Flag } from '@/components/ModeParts';
import { formatMoney, STATUS_LABEL, trainingCardName } from '@/hooks/useGameModes';
import { color, space } from '@/theme';
import type { StageStatus, TourCountryView, TourTeamView } from '@/types';
import { Button, hapticTap, Icon, Meter, Notice, Txt } from '@/ui';
import { lastScore, RunRow, Ticket, TicketFigure, TicketRule } from '../parts';

function countryState(country: TourCountryView) {
  if (country.finished) return 'đã xong';
  if (!country.unlocked) return 'chưa mở';
  return `${country.clearedCount}/${country.teamCount} đội`;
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
  const locked = !country.unlocked;
  const state = countryState(country);
  const bonus = `+${formatMoney(country.bonus)}`;
  const card = trainingCardName(country.card);
  const current = teamToPlay(country);

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${country.name}. Chặng ${country.index + 1}, ${state}. Thưởng xong nước ${bonus}.`}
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
                  Chặng {country.index + 1}, {state}
                </Txt>
              </View>
            </View>
            <View style={styles.headBonus}>
              <Txt variant="figureSm" tone={country.finished ? 'ok' : locked ? 'smoke' : 'goldInk'}>
                {bonus}
              </Txt>
              <Txt variant="micro" tone="smoke">
                {country.finished ? 'đã nhận' : 'xong nước'}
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
                ? `Thắng hết các đội của ${previousName ?? 'quốc gia trước'} để mở.`
                : `${country.teamCount} đội, đá lần lượt. Thắng để mở đội kế tiếp, hoà hoặc thua thì đá lại.`}
            </Txt>
            <Txt variant="small" tone="ash">
              {country.finished ? 'Đã nhận thưởng xong nước: ' : 'Thưởng xong nước: '}
              <Txt variant="smallStrong" tone={country.finished ? 'ok' : 'goldInk'}>
                {bonus}
              </Txt>
              {card ? ` và ${card}` : ''}
            </Txt>
          </View>

          <View>
            {country.teams.map((team, at) => {
              const status: StageStatus = locked ? 'locked' : team.status;
              const number = team.index + 1;
              const score = lastScore(team.match);
              const strength = team.isBoss ? `Đội trùm, sức mạnh ${team.strength}` : `Sức mạnh ${team.strength}`;

              if (current && team.stageKey === current.stageKey) {
                return (
                  <View key={team.stageKey} ref={ticketRef} collapsable={false} onLayout={onTicketLayout}>
                    <Ticket
                      number={number}
                      title={team.name}
                      facts={[
                        strength,
                        ...(status === 'retry' ? [score ? `Cần đá lại. Trận gần nhất ${score}.` : 'Cần đá lại.'] : []),
                      ]}
                      action={
                        <Button
                          label={status === 'retry' ? 'Đá lại' : 'Bắt đầu trận'}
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
                      <TicketFigure label="Thưởng khi thắng" value={`+${formatMoney(team.reward)}`} />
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

              return (
                <RunRow
                  key={team.stageKey}
                  number={number}
                  title={team.name}
                  dim={status === 'locked'}
                  first={at === 0}
                  last={at === country.teams.length - 1}
                  flush={Boolean(current) && country.teams[at + 1]?.stageKey === current?.stageKey}
                  accessibilityLabel={`Đội ${number}: ${team.name}. ${strength}, thưởng ${formatMoney(team.reward)}. ${
                    status === 'cleared' ? 'Đã thắng' : STATUS_LABEL[status]
                  }${score ? `, trận gần nhất ${score}` : ''}.`}
                  sub={
                    <Txt variant="small" tone={status === 'locked' ? 'smoke' : 'ash'} numberOfLines={1}>
                      {team.isBoss ? (
                        <Txt variant="smallStrong" tone={status === 'locked' ? 'smoke' : 'goldInk'}>
                          Đội trùm
                        </Txt>
                      ) : null}
                      {team.isBoss ? `, sức mạnh ${team.strength}` : strength}
                    </Txt>
                  }
                  right={
                    <>
                      <Txt variant="figureSm" tone={status === 'locked' ? 'smoke' : 'goldInk'}>
                        +{formatMoney(team.reward)}
                      </Txt>
                      {status === 'cleared' ? (
                        <Txt variant="micro" tone="ok">
                          {score ? `Đã thắng ${score}` : 'Đã thắng'}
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
