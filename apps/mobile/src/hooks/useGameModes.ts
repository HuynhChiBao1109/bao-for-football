import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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

export const TRAINING_CARD_NAMES: Record<string, string> = {
  training_card_s: 'Thẻ huấn luyện Đồng',
  training_card_m: 'Thẻ huấn luyện Bạc',
  training_card_l: 'Thẻ huấn luyện Vàng',
};

export function trainingCardName(code: string | null | undefined) {
  if (!code) return '';
  return TRAINING_CARD_NAMES[code] ?? code;
}

/** Same grouping as the club hub budget (361.000.000). */
export function formatMoney(value: number) {
  return Math.round(Number(value) || 0).toLocaleString('vi-VN');
}

export const STATUS_LABEL: Record<StageStatus, string> = {
  locked: 'Chưa mở',
  open: 'Đang mở',
  retry: 'Cần đá lại',
  cleared: 'Đã qua',
};

/** Words of the match result panel for each mode (logic.md 1.3 / 1.7 / 1.8). */
export function getStageModeCopy(mode: GameMode | null | undefined) {
  if (mode === 'tour') {
    return {
      eyebrow: 'Kết quả Du đấu',
      continueLabel: 'Tiếp tục du đấu',
      backLabel: 'Về Du đấu',
      completed: 'Đã thắng đội cuối. Bạn đã hoàn thành chuyến du đấu ở nước này.',
      next: 'Đã thắng. Đội kế tiếp đã được mở khoá.',
      notCleared: 'Bạn cần thắng để gặp đội kế tiếp. Điều chỉnh đội hình rồi đá lại.',
      wonTitle: 'Chiến thắng',
      lostTitle: 'Chưa thắng',
      modal: 'campaign' as const,
    };
  }
  if (mode === 'story') {
    return {
      eyebrow: 'Kết quả Story',
      continueLabel: 'Tiếp tục Story',
      backLabel: 'Về Story',
      completed: 'Đạt mục tiêu. Bạn đã hoàn thành chương này.',
      next: 'Đạt mục tiêu. Màn kế tiếp đã được mở khoá.',
      notCleared: 'Chưa đạt mục tiêu của màn. Điều chỉnh đội hình rồi đá lại.',
      wonTitle: 'Đạt mục tiêu',
      lostTitle: 'Chưa đạt mục tiêu',
      modal: 'story' as const,
    };
  }
  return null;
}
