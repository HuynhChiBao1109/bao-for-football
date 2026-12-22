import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatMoney as formatAmount, lazyTexts, withTexts } from '../i18n';
import { apiClient } from '../lib/apiClient';
import { useAuth } from './useAuth';
import type { GameMode, StageStatus, StoryView, TourCountryView } from '../types';

/** logic.md 1.7: friendly tour by country. */
export function useTour(teamId: number) {
  const { token } = useAuth();

  return useQuery<{ countries: TourCountryView[] }>({
    queryKey: ['gameModes', 'tour', token, teamId],
    queryFn: async () =>
      apiClient(`/api/v1/campains/team/${teamId}/tour`, { token }) as Promise<{
        countries: TourCountryView[];
      }>,
    enabled: Boolean(token && teamId > 0),
  });
}

/** Opens a country (creates its opponents and stages once). Returns the whole tour. */
export function useStartTourCountry(teamId: number) {
  const { token } = useAuth();
  const qc = useQueryClient();

  return useMutation<{ countries: TourCountryView[] }, Error, { countryId: number }>({
    mutationFn: async ({ countryId }) =>
      apiClient(`/api/v1/campains/team/${teamId}/tour/${countryId}`, {
        method: 'POST',
        token,
      }) as Promise<{ countries: TourCountryView[] }>,
    onSuccess: (data) => {
      qc.setQueryData(['gameModes', 'tour', token, teamId], data);
    },
  });
}

/** logic.md 1.8: story chapters read from story.md. */
export function useStory(teamId: number) {
  const { token } = useAuth();

  return useQuery<StoryView>({
    queryKey: ['gameModes', 'story', token, teamId],
    queryFn: async () =>
      apiClient(`/api/v1/campains/team/${teamId}/story`, { token }) as Promise<StoryView>,
    enabled: Boolean(token && teamId > 0),
  });
}

/** Opens a chapter (creates its opponents and stages; new stages in story.md are added). */
export function useStartStoryChapter(teamId: number) {
  const { token } = useAuth();
  const qc = useQueryClient();

  return useMutation<StoryView, Error, { chapterKey: string }>({
    mutationFn: async ({ chapterKey }) =>
      apiClient(
        `/api/v1/campains/team/${teamId}/story/${encodeURIComponent(chapterKey)}`,
        { method: 'POST', token },
      ) as Promise<StoryView>,
    onSuccess: (data) => {
      qc.setQueryData(['gameModes', 'story', token, teamId], data);
    },
  });
}

/**
 * logic.md 1.8 S6: a cleared stage can be played again. Its finished match is
 * reset first; the stage reward is not paid a second time.
 */
export function useReplayStage() {
  const { token } = useAuth();

  return useMutation<unknown, Error, { matchId: number }>({
    mutationFn: async ({ matchId }) =>
      apiClient(`/api/v1/matches/${matchId}/reset`, { method: 'POST', token }),
  });
}

/** Names of the training cards paid as rewards, read from the dictionary on each access (`modes.card.*`). */
export const TRAINING_CARD_NAMES: Readonly<Record<string, string>> = lazyTexts({
  training_card_s: 'modes.card.training_card_s',
  training_card_m: 'modes.card.training_card_m',
  training_card_l: 'modes.card.training_card_l',
});

export function trainingCardName(code: string | null | undefined) {
  if (!code) return '';
  return TRAINING_CARD_NAMES[code] ?? code;
}

/** Same grouping as the club hub budget: 361.000.000 in Vietnamese, 361,000,000 in English. */
export function formatMoney(value: number) {
  return formatAmount(value);
}

/** Read from the dictionary on each access (`modes.status.*`). */
export const STATUS_LABEL: Readonly<Record<StageStatus, string>> = lazyTexts({
  locked: 'modes.status.locked',
  open: 'modes.status.open',
  retry: 'modes.status.retry',
  cleared: 'modes.status.cleared',
});

// Each text is read from the dictionary when it is read (`modes.result.*`), so the panel follows the language.
const TOUR_COPY = withTexts(
  { modal: 'campaign' as const },
  {
    eyebrow: 'modes.result.tour.eyebrow',
    continueLabel: 'modes.result.tour.continueLabel',
    backLabel: 'modes.result.tour.backLabel',
    completed: 'modes.result.tour.completed',
    next: 'modes.result.tour.next',
    notCleared: 'modes.result.tour.notCleared',
    wonTitle: 'modes.result.tour.wonTitle',
    lostTitle: 'modes.result.tour.lostTitle',
  },
);

const STORY_COPY = withTexts(
  { modal: 'story' as const },
  {
    eyebrow: 'modes.result.story.eyebrow',
    continueLabel: 'modes.result.story.continueLabel',
    backLabel: 'modes.result.story.backLabel',
    completed: 'modes.result.story.completed',
    next: 'modes.result.story.next',
    notCleared: 'modes.result.story.notCleared',
    wonTitle: 'modes.result.story.wonTitle',
    lostTitle: 'modes.result.story.lostTitle',
  },
);

/** Words of the match result panel for each mode (logic.md 1.3 / 1.7 / 1.8). */
export function getStageModeCopy(mode: GameMode | null | undefined) {
  if (mode === 'tour') return TOUR_COPY;
  if (mode === 'story') return STORY_COPY;
  return null;
}
