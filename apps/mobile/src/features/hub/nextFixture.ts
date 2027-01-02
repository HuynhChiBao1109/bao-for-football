import { t } from '@/i18n';
import type { LeagueView, StoryView, TourCountryView } from '@/types';

/**
 * The match the hub offers first: the next story stage, else the next tour team.
 * `context` and `action` are texts in the language of the moment they are built: build them in a render.
 */
export type NextFixture =
  | {
      mode: 'story';
      context: string;
      title: string;
      opponent: string | null;
      strength: number | null;
      retry: boolean;
      action: string;
    }
  | {
      mode: 'tour';
      context: string;
      title: string;
      opponent: string | null;
      strength: number | null;
      retry: boolean;
      action: string;
    }
  | null;

export function nextStoryFixture(story: StoryView | undefined): NextFixture {
  if (!story) return null;
  const chapters = [...story.chapters].sort((a, b) => a.index - b.index);
  const chapter = chapters.find((item) => item.unlocked && !item.finished);
  if (!chapter) return null;
  const stage = [...chapter.stages]
    .sort((a, b) => a.index - b.index)
    .find((item) => item.status === 'open' || item.status === 'retry');
  if (!stage) {
    return {
      mode: 'story',
      context: t('hub.fixture.storyChapter', { chapter: chapter.index + 1 }),
      title: chapter.title,
      opponent: null,
      strength: null,
      retry: false,
      action: chapter.started ? t('hub.fixtureAction.openStory') : t('hub.fixtureAction.startChapter'),
    };
  }
  const retry = stage.status === 'retry';
  return {
    mode: 'story',
    context: t(retry ? 'hub.fixture.storyStageRetry' : 'hub.fixture.storyStage', {
      chapter: chapter.index + 1,
      stage: stage.index + 1,
    }),
    title: stage.title,
    opponent: stage.opponent?.name ?? null,
    strength: stage.opponent?.strength ?? null,
    retry,
    action: retry ? t('hub.fixtureAction.replay') : t('hub.fixtureAction.startMatch'),
  };
}

export function nextTourFixture(countries: TourCountryView[] | undefined): NextFixture {
  if (!countries?.length) return null;
  const country = [...countries].sort((a, b) => a.index - b.index).find((item) => item.unlocked && !item.finished);
  if (!country) return null;
  const team = [...country.teams]
    .sort((a, b) => a.index - b.index)
    .find((item) => item.status === 'open' || item.status === 'retry');
  if (!team) {
    return {
      mode: 'tour',
      context: t('hub.fixture.tour'),
      title: country.name,
      opponent: null,
      strength: null,
      retry: false,
      action: country.started ? t('hub.fixtureAction.openTour') : t('hub.fixtureAction.startTour'),
    };
  }
  const retry = team.status === 'retry';
  return {
    mode: 'tour',
    context: t(retry ? 'hub.fixture.tourCountryRetry' : 'hub.fixture.tourCountry', { country: country.name }),
    title: team.name,
    opponent: null,
    strength: team.strength,
    retry,
    action: retry ? t('hub.fixtureAction.replay') : t('hub.fixtureAction.startMatch'),
  };
}

/** The chapter being played: the first open one, else the last. */
export function currentChapter(story: StoryView | undefined) {
  if (!story) return undefined;
  const chapters = [...story.chapters].sort((a, b) => a.index - b.index);
  return chapters.find((item) => item.unlocked && !item.finished) ?? chapters[chapters.length - 1];
}

export function storyProgressLabel(story: StoryView | undefined) {
  if (!story) return '';
  const { chapters } = story;
  const current = currentChapter(story);
  if (!current) return t('hub.storyNoChapters');
  if (chapters.every((item) => item.finished)) return t('hub.storyAllCleared');
  const total = current.stages.length;
  return total > 0
    ? t('hub.storyChapterProgress', { chapter: current.index + 1, cleared: current.clearedCount, total })
    : t('hub.storyChapter', { chapter: current.index + 1 });
}

export function tourProgressLabel(countries: TourCountryView[] | undefined) {
  if (!countries) return '';
  if (!countries.length) return t('hub.tourNoCountries');
  const done = countries.filter((item) => item.finished).length;
  const current = [...countries].sort((a, b) => a.index - b.index).find((item) => item.unlocked && !item.finished);
  if (!current) return t('hub.tourCountriesWon', { done, total: countries.length });
  return current.started
    ? t('hub.tourCountryProgress', { country: current.name, cleared: current.clearedCount, total: current.teamCount })
    : t('hub.tourCountryNotPlayed', { country: current.name });
}

/** logic.md 1.11: the division, then the place in the table, or the round while nothing has been played. */
export function leagueProgressLabel(league: LeagueView | undefined) {
  if (!league) return '';
  const { season } = league;
  if (!season) return t('hub.leagueNotJoined');
  const division = t(`league.division.${season.division}`);
  if (season.status === 'finished') return t('hub.leagueSeasonOver', { division, number: season.number });
  const own = season.table.find((row) => row.isUser);
  return own && own.played > 0
    ? t('hub.leagueRank', { division, rank: own.rank })
    : t('hub.leagueRound', { division, round: season.currentRound, rounds: season.rounds });
}
