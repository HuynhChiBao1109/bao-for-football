/**
 * Before a campaign or a league match: the saved XI on the pitch (read-only), who the
 * match is against, and the start button. Mobile shape of the web's
 * TacticsPopup (pages/TacticsPage.tsx).
 */
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { LineupPitch, type PitchToken } from '@/components/LineupPitch';
import { PlayerStyleBadge } from '@/components/PlayerStyleBadge';
import { useLeague, useStartLeagueMatch } from '@/hooks/useLeague';
import { useStartCampaignMatch } from '@/hooks/useMatch';
import { usePlayerCards } from '@/hooks/usePlayerCards';
import { useTactics } from '@/hooks/useTactics';
import { useTeam } from '@/hooks/useTeam';
import { useT } from '@/i18n';
import {
  DEFAULT_FORMATION,
  displayPosition,
  FORMATION_SLOTS,
  normalizeFieldCoordinate,
} from '@/lib/formations';
import { shirtNumberLabel } from '@/lib/kit';
import { instructionMarksOf } from '@/lib/playerInstructions';
import { color, MAX_WIDTH, space } from '@/theme';
import { Tut, useTutMark } from '@/tutorial/targets';
import type { UserPlayerCard } from '@/types';
import {
  Button,
  EmptyState,
  hapticImpact,
  hapticTap,
  hapticWarning,
  Icon,
  Loading,
  Notice,
  Screen,
  ScreenHeader,
  Slab,
  Txt,
} from '@/ui';
import { shortName } from './lineupRules';
import { MarkingPairs, type MarkingStarter } from './MarkingPairs';
import { findOpponent, leagueOpponent } from './opponent';

const NO_CARDS: UserPlayerCard[] = [];

/** logic.md 1.9 TU2: the tour waits for this screen after "Bắt đầu trận" in Story. */
function PreMatchTutMarks() {
  useTutMark('tactics-popup');
  return null;
}

export function PreMatchScreen({
  campaignMatchId,
  leagueFixtureId = '',
}: {
  campaignMatchId: string;
  /** logic.md 1.11: the match of a league round, in place of a campaign match. */
  leagueFixtureId?: string;
}) {
  const t = useT();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { width } = useWindowDimensions();
  const team = useTeam();
  const { data: loaded, error, refetch, isRefetching } = useTactics(team.tacticsTeamId || undefined);
  const { data: cards = NO_CARDS } = usePlayerCards();
  const startCampaignMatch = useStartCampaignMatch();
  const startLeagueMatch = useStartLeagueMatch();
  const starter = leagueFixtureId ? startLeagueMatch : startCampaignMatch;
  // The league screen has just loaded it; asked again only when this screen is opened on its own.
  const league = useLeague(leagueFixtureId ? team.teamId : 0);
  const leagueSeason = league.data?.season;

  const opponent = useMemo(
    () =>
      leagueFixtureId
        ? leagueOpponent(leagueSeason, leagueFixtureId, t)
        : findOpponent(queryClient, campaignMatchId, t),
    [campaignMatchId, leagueFixtureId, leagueSeason, queryClient, t],
  );

  // Two facts, each a sentence of its own: where the match belongs, then the opponent's strength.
  const opponentFacts = opponent
    ? [
        opponent.context,
        opponent.overall ? t('squad.opponentOverall', { overall: opponent.overall }) : '',
        opponent.strength
          ? opponent.isBoss
            ? t('squad.opponentBossStrength', { strength: opponent.strength })
            : t('squad.opponentStrength', { strength: opponent.strength })
          : '',
      ]
        .filter(Boolean)
        .join('. ')
    : '';

  const formation = loaded?.formation || DEFAULT_FORMATION;
  const slots = FORMATION_SLOTS[formation] ?? FORMATION_SLOTS[DEFAULT_FORMATION];
  const cardsById = useMemo(() => new Map(cards.map((card) => [card.userPlayerId, card])), [cards]);

  /** Each slot where it was saved, with the saved position and the player in it. */
  const lineup = useMemo(() => {
    const savedBySlot = new Map(loaded?.lineup?.map((item) => [item.slotId, item]) ?? []);
    return slots.map((slot) => {
      const saved = savedBySlot.get(slot.slotId);
      const playerId = saved && Number(saved.userPlayerId) > 0 ? Number(saved.userPlayerId) : 0;
      return {
        slotId: slot.slotId,
        label: displayPosition(saved?.position) || slot.label,
        x: normalizeFieldCoordinate(saved?.x, slot.x),
        y: normalizeFieldCoordinate(saved?.y, slot.y),
        playerId,
        card: playerId ? (cardsById.get(playerId) ?? null) : null,
      };
    });
  }, [cardsById, loaded, slots]);

  const starterCount = lineup.filter((slot) => slot.playerId > 0).length;
  /** The saved tactics are known (null = nothing saved yet). */
  const known = loaded !== undefined;
  const short = starterCount < 11;

  /** logic.md 7.8 IU4: the saved XI in lineup order, for the man-marking orders. */
  const starters = useMemo<MarkingStarter[]>(
    () =>
      lineup
        .filter((slot) => slot.playerId > 0)
        .map((slot) => ({
          userPlayerId: slot.playerId,
          position: slot.label,
          name: slot.card?.name ?? t('squad.playerFallback'),
        })),
    [lineup, t],
  );

  const savedInstructions = loaded?.instructions;
  const tokens = useMemo<PitchToken[]>(
    () =>
      lineup.map((slot) => ({
        slotId: slot.slotId,
        label: slot.label,
        x: slot.x,
        y: slot.y,
        name: slot.card ? shortName(slot.card.name) : slot.playerId ? t('squad.playerFallback') : null,
        // logic.md 6.6 UI6: the number comes with the card. A saved player whose card is not here has none to show.
        number: slot.card ? (slot.card.shirtNumber ?? null) : undefined,
        // logic.md 7.8 IU3: the same marks as on the lineup board.
        marks: slot.playerId ? instructionMarksOf(savedInstructions?.[String(slot.playerId)], slot.label) : null,
        accessibilityLabel: slot.card
          ? slot.card.shirtNumber
            ? t('squad.tokenNumberedA11y', {
                position: slot.label,
                name: slot.card.name,
                number: slot.card.shirtNumber,
              })
            : `${slot.label}: ${slot.card.name}`
          : slot.playerId
            ? t('squad.tokenUnknownA11y', { position: slot.label })
            : t('squad.tokenEmptyA11y', { position: slot.label }),
      })),
    [lineup, savedInstructions, t],
  );

  function openDetail(userPlayerId: number) {
    router.push({ pathname: '/player/[id]', params: { id: String(userPlayerId) } });
  }

  async function startMatch() {
    try {
      const response = leagueFixtureId
        ? await startLeagueMatch.mutateAsync({ fixtureId: leagueFixtureId })
        : await startCampaignMatch.mutateAsync({ campainMatchId: campaignMatchId });
      hapticImpact();
      router.replace({ pathname: '/match/[id]', params: { id: String(response.matchId) } });
    } catch {
      // The reason is shown from starter.error.
      hapticWarning();
    }
  }

  const header = <ScreenHeader title={t('squad.preMatchTitle')} hint={t('squad.preMatchHint')} />;

  if (!campaignMatchId && !leagueFixtureId) {
    return (
      <Screen header={header}>
        <EmptyState
          title={t('squad.noMatchTitle')}
          hint={t('squad.noMatchHint')}
          actionLabel={t('squad.goHome')}
          onAction={() => router.dismissTo('/home')}
        />
      </Screen>
    );
  }

  const footer = (
    <View style={styles.footer}>
      {starter.error ? <Notice tone="error">{starter.error.message}</Notice> : null}
      {known && short ? (
        <>
          <Notice tone="error">{t('squad.savedStartersShort', { count: starterCount })}</Notice>
          <Button label={t('squad.setLineup')} variant="dark" full onPress={() => router.dismissTo('/squad')} />
        </>
      ) : null}
      <Tut id="tactics-start">
        <Button
          label={t('squad.startMatch')}
          size="lg"
          full
          loading={starter.isPending}
          disabled={short}
          onPress={() => void startMatch()}
        />
      </Tut>
    </View>
  );

  return (
    <Screen bleed header={header} footer={footer}>
      <PreMatchTutMarks />

      <Slab shape="drop" drop={20} speed fill={color.blue} style={styles.matchup}>
        <Txt variant="h1" tone="ink" numberOfLines={2} adjustsFontSizeToFit>
          {opponent ? t('squad.against', { team: opponent.name }) : t('squad.readyTitle')}
        </Txt>
        {opponent ? (
          <Txt variant="bodyStrong" tone="ink">
            {opponentFacts}
          </Txt>
        ) : null}
        {opponent?.venue ? (
          <Txt variant="body" tone="ink">
            {opponent.venue}
          </Txt>
        ) : null}
        <Txt variant="small" tone="ink">
          {t('squad.savedLineupNote')}
        </Txt>
      </Slab>

      {!known && error ? (
        <View style={styles.padded}>
          <EmptyState
            title={t('squad.savedLoadFailed')}
            hint={t('common.errorThenReload', { message: error.message })}
            actionLabel={isRefetching ? t('common.reloading') : t('common.reload')}
            onAction={() => void refetch()}
          />
        </View>
      ) : !known ? (
        <View style={styles.state}>
          <Loading label={t('squad.savedLoading')} />
        </View>
      ) : (
        <>
          {error ? (
            <View style={styles.stale}>
              <Notice tone="error">{t('squad.savedStale', { message: error.message })}</Notice>
            </View>
          ) : null}
          <View style={styles.facts}>
            <View style={styles.fact}>
              <Txt variant="h2">{formation}</Txt>
              <Txt variant="small" tone="ash">
                {t('squad.formation')}
              </Txt>
            </View>
            <View style={styles.fact}>
              <Txt variant="h2" tone={short ? 'danger' : 'ink'}>
                {starterCount}/11
              </Txt>
              <Txt variant="small" tone="ash">
                {t('squad.starters')}
              </Txt>
            </View>
          </View>

          <LineupPitch
            tokens={tokens}
            height={Math.round(Math.min(width, MAX_WIDTH) * 1.16)}
            onPressToken={(slotId) => {
              const slot = lineup.find((item) => item.slotId === slotId);
              if (slot?.card) openDetail(slot.card.userPlayerId);
            }}
          />

          <MarkingPairs
            teamId={team.tacticsTeamId}
            formation={formation}
            starters={starters}
            instructions={savedInstructions}
          />

          <View style={styles.sheet}>
            <Txt variant="h3" accessibilityRole="header" style={styles.sheetTitle}>
              {t('squad.startingLineup')}
            </Txt>
            {lineup.map((slot) => (
              <Pressable
                key={slot.slotId}
                accessibilityRole="button"
                accessibilityLabel={
                  !slot.card
                    ? t('squad.sheetRowUnsetA11y', { position: slot.label })
                    : slot.card.shirtNumber
                      ? t('squad.sheetRowNumberedA11y', {
                          position: slot.label,
                          name: slot.card.name,
                          number: slot.card.shirtNumber,
                        })
                      : `${slot.label}: ${slot.card.name}`
                }
                accessibilityHint={slot.card ? t('squad.openProfileA11y') : undefined}
                disabled={!slot.card}
                onPress={() => {
                  if (!slot.card) return;
                  hapticTap();
                  openDetail(slot.card.userPlayerId);
                }}
                style={({ pressed }) => [styles.row, pressed ? styles.rowPressed : null]}
              >
                {/* logic.md 6.6 UI4: the team sheet is read by shirt number. */}
                <Txt variant="figure" tone="ash" numberOfLines={1} style={styles.rowIndex}>
                  {shirtNumberLabel(slot.card?.shirtNumber)}
                </Txt>
                <Txt variant="h3" numberOfLines={1} style={styles.rowPosition}>
                  {slot.label}
                </Txt>
                <View style={styles.rowWho}>
                  <Txt variant="title" tone={slot.card ? 'ink' : 'ash'} numberOfLines={1}>
                    {slot.card?.name ?? (slot.playerId ? t('squad.playerFallback') : t('squad.notPicked'))}
                  </Txt>
                  {slot.card ? (
                    // logic.md 5.10 ST3: greyed out when the saved position has not his style.
                    <PlayerStyleBadge style={slot.card.playStyle} position={slot.label} compact />
                  ) : null}
                </View>
                {slot.card ? <Icon name="chevron-right" size={20} tone="smoke" /> : null}
              </Pressable>
            ))}
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  footer: { gap: space.sm },
  matchup: {
    gap: space.xs,
    paddingHorizontal: space.xl,
    paddingTop: space.lg,
    paddingBottom: space.lg + 20,
  },
  state: { height: 220 },
  padded: { paddingHorizontal: space.xl },
  stale: { paddingHorizontal: space.xl, paddingTop: space.md },
  facts: {
    flexDirection: 'row',
    gap: space.xxl,
    paddingHorizontal: space.xl,
    paddingTop: space.md,
    paddingBottom: space.lg,
  },
  fact: { gap: 0 },
  sheet: { paddingTop: space.lg },
  sheetTitle: {
    paddingHorizontal: space.xl,
    paddingBottom: space.sm,
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 56,
    paddingHorizontal: space.xl,
    paddingVertical: space.sm,
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  rowPressed: { backgroundColor: color.mist },
  rowIndex: { width: 22, textAlign: 'right' },
  rowPosition: { width: 50 },
  rowWho: { flex: 1, gap: 2 },
});
