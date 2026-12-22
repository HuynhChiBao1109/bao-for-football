/**
 * The guided tour on a phone. The steps, their order and their rules are the
 * web's (tutorialSteps.ts, kept identical to apps/web); only what differs on
 * mobile is overridden here: the hub's "cards" are rows and dock tabs, and
 * popups are screens you go back from.
 */
import { TUTORIAL_STEPS, type TutorialStep } from './tutorialSteps';

const OVERRIDES: Record<string, Partial<TutorialStep>> = {
  'hub-status': { text: 'Đây là sảnh CLB: tên đội, ngân sách và điểm hạng của mình.' },
  'story-card': { text: 'Câu chuyện của thầy bắt đầu ở Story. Bấm vào Story.' },
  'match-controls': {
    text: 'Các nút điều khiển trận: đổi chiến thuật ngay trong trận, tạm dừng, hoặc đá lại từ đầu.',
  },
  'result-continue': { text: 'Bấm nút này để rời trận đấu.' },
  'close-modal-story': { text: 'Bấm nút quay lại ở góc trên để về sảnh nhé.' },
  'lineup-card': { text: 'Giờ đưa Loki vào đội hình chính. Bấm Đội hình ở thanh dưới.' },
  'lineup-pick': { text: 'Chọn Loki trong danh sách: cậu ấy vào ô ST, người đang ở đó ra dự bị.' },
  'lineup-detail': { text: 'Bấm "Chi tiết" ở Loki để xem hồ sơ cầu thủ.' },
  'detail-close': { text: 'Bấm nút quay lại để về đội hình.' },
  'close-modal-lineup': {
    target: 'dock-home',
    until: { gone: 'lineup-popup' },
    text: 'Bấm Sảnh ở thanh dưới để về sảnh.',
  },
  'mode-gacha': { text: 'Chợ có Gacha: quay banner để chiêu mộ cầu thủ mới.' },
  'mode-shop': { text: 'Chợ cũng có Shop: thẻ huấn luyện cộng EXP cho cầu thủ.' },
  'mode-players': { text: 'Toàn bộ cầu thủ của đội nằm ở Cầu thủ.' },
};

export const MOBILE_TUTORIAL_STEPS: TutorialStep[] = TUTORIAL_STEPS.map((step) => ({
  ...step,
  ...OVERRIDES[step.id],
}));
