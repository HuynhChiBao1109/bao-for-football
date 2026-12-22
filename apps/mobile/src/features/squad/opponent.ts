/**
 * Who a campaign match is against. The pre-match screen only receives the
 * match id, so the opponent is read from what the Story and Tour screens
 * already loaded (no extra request).
 */
import type { QueryClient } from '@tanstack/react-query';
import type { TFunction } from '@/i18n';
import type { CampaignMatch, StoryView, TourCountryView } from '@/types';

export type PreMatchOpponent = {
  name: string;
  /** Team strength, when the mode gives one. */
  strength: number | null;
  isBoss: boolean;
  /** Where the match belongs, e.g. "Story chương 1, màn 3". */
  context: string;
};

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
