/**
 * Who a campaign match is against. The pre-match screen only receives the
 * match id, so the opponent is read from what the Story and Tour screens
 * already loaded (no extra request).
 */
import type { QueryClient } from '@tanstack/react-query';
import { formatNumber, type TFunction } from '@/i18n';
import type { CampaignMatch, LeagueSeason, StoryView, TourCountryView } from '@/types';

export type PreMatchOpponent = {
  name: string;
  /** Team strength, when the mode gives one. */
  strength: number | null;
  isBoss: boolean;
  /** Where the match belongs, e.g. "Story chương 1, màn 3". */
  context: string;
  /** logic.md 1.11: average OVR of the opponent's XI, given by the league instead of a strength. */
  overall?: string | null;
  /** Which club plays at home: only the league has away matches. */
  venue?: string;
};

/** logic.md 1.11: the opponent of a league match, from the season it belongs to. */
export function leagueOpponent(
  season: LeagueSeason | null | undefined,
  fixtureId: string,
  t: TFunction,
): PreMatchOpponent | null {
  const fixture = season?.fixtures.find((item) => String(item.id) === String(fixtureId));
  if (!season || !fixture) return null;
  const opponent = fixture.home.isUser ? fixture.away : fixture.home;
  return {
    name: opponent.name,
    strength: null,
    isBoss: false,
    context: t('squad.contextLeague', {
      division: t(`league.division.${season.division}`),
      round: fixture.round,
      rounds: season.rounds,
    }),
    overall: opponent.rating === null ? null : formatNumber(opponent.rating),
    venue: t('squad.venue', { home: fixture.home.name, away: fixture.away.name }),
  };
}

/**
 * `t` is the caller's (`useT()`): the context line is a text, so a screen that
 * memoises the result lists `t` in the dependencies and gets it again in the
 * new language.
 */
export function findOpponent(
  queryClient: QueryClient,
  campaignMatchId: string,
  t: TFunction,
): PreMatchOpponent | null {
  const id = String(campaignMatchId);
  if (!id) return null;

  for (const [, story] of queryClient.getQueriesData<StoryView>({ queryKey: ['gameModes', 'story'] })) {
    for (const chapter of story?.chapters ?? []) {
      for (const stage of chapter.stages ?? []) {
        if (stage.campaignMatchId == null || String(stage.campaignMatchId) !== id) continue;
        return {
          name: stage.opponent.name,
          strength: stage.opponent.strength > 0 ? stage.opponent.strength : null,
          isBoss: false,
          context: t('squad.contextStory', { chapter: chapter.index + 1, stage: stage.index + 1 }),
        };
      }
    }
  }

  for (const [, tour] of queryClient.getQueriesData<{ countries: TourCountryView[] }>({
    queryKey: ['gameModes', 'tour'],
  })) {
    for (const country of tour?.countries ?? []) {
      for (const team of country.teams ?? []) {
        if (team.campaignMatchId == null || String(team.campaignMatchId) !== id) continue;
        return {
          name: team.name,
          strength: team.strength > 0 ? team.strength : null,
          isBoss: team.isBoss,
          context: t('squad.contextTour', {
            country: country.name,
            index: team.index + 1,
            total: country.teamCount,
          }),
        };
      }
    }
  }

  for (const [, matches] of queryClient.getQueriesData<CampaignMatch[]>({ queryKey: ['campainMatches'] })) {
    const match = (matches ?? []).find((item) => String(item.id) === id);
    if (match) {
      return {
        name: match.competitor?.name || `BOT #${String(match.competitorId ?? '-')}`,
        strength: null,
        isBoss: false,
        context: t('squad.contextCampaign', { level: Number(match.level ?? 0) }),
      };
    }
  }

  return null;
}
