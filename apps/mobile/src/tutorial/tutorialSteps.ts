import type { TutorialSignal } from './tutorialSignals';

/*
 * logic.md 1.9 TU2: the guided tour after the prologue. Edit the words freely;
 * {hlv} = the manager's name, {doi_nha} = the club's name.
 *
 * kind
 *   info    the bubble has "Tiếp"; the rest of the screen is blocked.
 *   action  the highlighted element is clickable; the step ends by itself
 *           when `until` becomes true (never by faking a click).
 *   wait    nothing on screen (the match plays); ends when `until` is true.
 * target    the element with data-tutorial="<target>"; missing = centred bubble.
 * place     hub = /club, match = /match/live/…; elsewhere the tour waits.
 * until     appears / gone: a data-tutorial element is (not) in the page;
 *           route: the page; signal: see tutorialSignals.ts.
 * requires  skipped unless the fact holds; skipIf: skipped when it holds.
 * onlyIf    skipped unless this holds when the step comes up (e.g. a popup is open).
 * onWrongPlace  step to jump to when the user is on the other page.
 * holdKickoff   the live match does not start while this step is current.
 */

export type TutorialPlace = 'hub' | 'match';
export type TutorialFact = 'lokiClaimed' | 'lokiOwned' | 'canClaimDaily';
export type TutorialCondition =
  | { appears: string }
  | { gone: string }
  | { route: TutorialPlace }
  | { signal: TutorialSignal }
  | { any: TutorialCondition[] };

export type TutorialStep = {
  id: string;
  section: 'welcome' | 'story' | 'match' | 'result' | 'daily' | 'lineup' | 'modes' | 'finish';
  place: TutorialPlace;
  kind: 'info' | 'action' | 'wait';
  target?: string;
  text: string;
  /** Text when the story match was not won (result section). */
  lostText?: string;
  until?: TutorialCondition;
  requires?: TutorialFact[];
  skipIf?: TutorialFact[];
  onlyIf?: TutorialCondition;
  onWrongPlace?: string;
  holdKickoff?: boolean;
  /** Label of the info button (default "Tiếp"). */
  nextLabel?: string;
};

export const TUTORIAL_GUIDE = { name: 'Trợ lý Hannah', initials: 'TH' } as const;

export const TUTORIAL_STEPS: TutorialStep[] = [
  // a. Welcome on the hub.
  {
    id: 'welcome',
    section: 'welcome',
    place: 'hub',
    kind: 'info',
    text: 'Chào thầy {hlv}! Em là Hannah, trợ lý kiêm phân tích của {doi_nha}. Em dẫn thầy đi một vòng nhé.',
  },
  {
    id: 'hub-status',
    section: 'welcome',
    place: 'hub',
    kind: 'info',
    target: 'hub-status',
    text: 'Đây là sảnh CLB: thứ hạng, tên đội và ngân sách của mình.',
  },
  // b. Story chapter 1, stage 1.
  {
    id: 'story-card',
    section: 'story',
    place: 'hub',
    kind: 'action',
    target: 'hub-card-story',
    text: 'Câu chuyện của thầy bắt đầu ở Story. Bấm vào thẻ Story.',
    until: { appears: 'story-popup' },
    onWrongPlace: 'match-welcome',
    holdKickoff: true,
  },
  {
    id: 'story-play',
    section: 'story',
    place: 'hub',
    kind: 'action',
    target: 'story-play',
    text: 'Chương 1, Màn 1 đã sẵn sàng. Bấm "Bắt đầu trận": thầy xem đoạn mở đầu rồi vào sân.',
    until: { any: [{ appears: 'tactics-popup' }, { route: 'match' }] },
    onWrongPlace: 'match-welcome',
    holdKickoff: true,
  },
  {
    id: 'story-tactics',
    section: 'story',
    place: 'hub',
    kind: 'action',
    target: 'tactics-start',
    text: 'Đội hình đã được xếp sẵn. Bấm "Bắt đầu trận" để ra sân.',
    until: { route: 'match' },
    onWrongPlace: 'match-welcome',
    holdKickoff: true,
  },
  // c. The live match, explained before kickoff.
  {
    id: 'match-welcome',
    section: 'match',
    place: 'match',
    kind: 'info',
    text: 'Đây là màn hình trận đấu trực tiếp. Trận chờ em giới thiệu xong mới giao bóng.',
    onWrongPlace: 'story-card',
    holdKickoff: true,
  },
  {
    id: 'match-scoreboard',
    section: 'match',
    place: 'match',
    kind: 'info',
    target: 'match-scoreboard',
    text: 'Bảng tỉ số: tên hai đội, đồng hồ trận đấu và tỉ số.',
    onWrongPlace: 'story-card',
    holdKickoff: true,
  },
  {
    id: 'match-pitch',
    section: 'match',
    place: 'match',
    kind: 'info',
    target: 'match-pitch',
    text: 'Sân đấu: đội mình áo đỏ, đối thủ áo trắng. Thanh trên đầu cầu thủ là thể lực; chỉ cầu thủ special mới có skill và thêm thanh nộ, nộ đầy thì có vòng sáng và tự dùng skill.',
    onWrongPlace: 'story-card',
    holdKickoff: true,
  },
  {
    id: 'match-insights',
    section: 'match',
    place: 'match',
    kind: 'info',
    target: 'match-insights',
    text: 'Thống kê, người ghi bàn và diễn biến từng pha bóng cập nhật liên tục ở đây.',
    onWrongPlace: 'story-card',
    holdKickoff: true,
  },
  {
    id: 'match-controls',
    section: 'match',
    place: 'match',
    kind: 'info',
    target: 'match-controls',
    text: '"Chiến thuật" đổi lối chơi ngay trong trận. "Dừng trận" tạm dừng, "Đặt lại trận" đá lại từ đầu.',
    onWrongPlace: 'story-card',
    holdKickoff: true,
  },
  {
    id: 'match-kickoff',
    section: 'match',
    place: 'match',
    kind: 'info',
    text: 'Xong rồi! Giờ thầy cứ xem đội mình thi đấu tới hết trận nhé.',
    nextLabel: 'Giao bóng',
    onWrongPlace: 'story-card',
    holdKickoff: true,
  },
  {
    id: 'match-wait',
    section: 'match',
    place: 'match',
    kind: 'wait',
    until: { appears: 'match-result' },
    text: '',
    onWrongPlace: 'story-card',
  },
  // d. The result.
  {
    id: 'result-reward',
    section: 'result',
    place: 'match',
    kind: 'info',
    target: 'match-result',
    onlyIf: { appears: 'match-result' },
    text: 'Thắng rồi, thầy ơi! Tiền thưởng đã vào ngân sách, cầu thủ nhận thêm EXP.',
    lostText: 'Chưa thắng cũng không sao, thầy đá lại sau cũng được. Cầu thủ vẫn nhận EXP sau trận.',
    onWrongPlace: 'close-modal-story',
  },
  {
    id: 'result-continue',
    section: 'result',
    place: 'match',
    kind: 'action',
    target: 'match-result-continue',
    text: 'Bấm nút này để về sảnh CLB.',
    until: { route: 'hub' },
    onWrongPlace: 'close-modal-story',
  },
  {
    id: 'close-modal-story',
    section: 'daily',
    place: 'hub',
    kind: 'action',
    target: 'club-modal-close',
    text: 'Đóng cửa sổ này để về sảnh nhé.',
    until: { gone: 'club-modal' },
  },
  // e. Daily login: day 1 is Loki.
  {
    id: 'daily-card',
    section: 'daily',
    place: 'hub',
    kind: 'action',
    target: 'hub-card-daily-login',
    text: 'Mỗi ngày đăng nhập đều có quà, và quà ngày 1 là một cầu thủ đặc biệt! Bấm Điểm danh.',
    until: { appears: 'daily-login' },
    skipIf: ['lokiClaimed'],
    requires: ['canClaimDaily'],
  },
  {
    id: 'daily-claim',
    section: 'daily',
    place: 'hub',
    kind: 'action',
    target: 'daily-claim',
    text: 'Bấm "Nhận quà ngày 1" để nhận Loki.',
    until: { appears: 'daily-day1-claimed' },
    skipIf: ['lokiClaimed'],
    requires: ['canClaimDaily'],
  },
  {
    id: 'daily-done',
    section: 'daily',
    place: 'hub',
    kind: 'info',
    target: 'daily-day1',
    onlyIf: { appears: 'daily-login' },
    text: 'Loki đã về đội! Tiền đạo huyền thoại, nhanh như chớp. Các ngày sau còn tiền thưởng và Isagi ở ngày 7.',
    requires: ['lokiClaimed'],
  },
  {
    id: 'close-modal-daily',
    section: 'daily',
    place: 'hub',
    kind: 'action',
    target: 'club-modal-close',
    text: 'Đóng Điểm danh để quay lại sảnh.',
    until: { gone: 'club-modal' },
  },
  // f. Lineup: Loki into the XI, then his player sheet.
  {
    id: 'lineup-card',
    section: 'lineup',
    place: 'hub',
    kind: 'action',
    target: 'hub-card-lineup',
    text: 'Giờ đưa Loki vào đội hình chính. Bấm Đội hình.',
    until: { appears: 'lineup-popup' },
    requires: ['lokiOwned'],
  },
  {
    id: 'lineup-slot',
    section: 'lineup',
    place: 'hub',
    kind: 'action',
    target: 'lineup-slot-st',
    text: 'Bấm vào ô ST (tiền đạo) trên sân để chọn vị trí đó.',
    until: { any: [{ appears: 'lineup-st-selected' }, { appears: 'lineup-loki-in-xi' }] },
    requires: ['lokiOwned'],
  },
  {
    id: 'lineup-pick',
    section: 'lineup',
    place: 'hub',
    kind: 'action',
    target: 'lineup-roster-loki',
    text: 'Chọn Loki trong danh sách: cậu ấy vào ô ST, người đang ở đó ra dự bị. Muốn đổi chỗ thì kéo thả cầu thủ sang ô khác.',
    until: { appears: 'lineup-loki-in-xi' },
    requires: ['lokiOwned'],
  },
  {
    id: 'lineup-save',
    section: 'lineup',
    place: 'hub',
    kind: 'action',
    target: 'lineup-save',
    text: 'Bấm "Lưu đội hình" để giữ thay đổi cho các trận sau.',
    until: { signal: 'lineup-saved-with-loki' },
    requires: ['lokiOwned'],
  },
  {
    id: 'lineup-detail',
    section: 'lineup',
    place: 'hub',
    kind: 'action',
    target: 'lineup-loki-detail',
    text: 'Bấm "Chi tiết" trên thẻ Loki để xem hồ sơ cầu thủ.',
    until: { appears: 'player-detail' },
    requires: ['lokiOwned'],
  },
  {
    id: 'detail-id',
    section: 'lineup',
    place: 'hub',
    kind: 'info',
    target: 'player-detail-id',
    onlyIf: { appears: 'player-detail' },
    text: 'Vị trí, tuổi và tổng chỉ số. Thanh Cấp là EXP: cầu thủ lên cấp sau mỗi trận, hoặc nhờ thẻ huấn luyện mua ở Shop.',
    requires: ['lokiOwned'],
  },
  {
    id: 'detail-stats',
    section: 'lineup',
    place: 'hub',
    kind: 'info',
    target: 'player-detail-stats',
    onlyIf: { appears: 'player-detail' },
    text: 'Chỉ số chi tiết: dứt điểm, chuyền, rê bóng, tốc độ, phòng ngự… Skill riêng của Loki tự kích hoạt khi thanh nộ trong trận đầy.',
    requires: ['lokiOwned'],
  },
  {
    id: 'detail-close',
    section: 'lineup',
    place: 'hub',
    kind: 'action',
    target: 'player-detail-close',
    text: 'Bấm "Đóng" để quay lại đội hình.',
    until: { gone: 'player-detail' },
    requires: ['lokiOwned'],
  },
  {
    id: 'lineup-tactics',
    section: 'lineup',
    place: 'hub',
    kind: 'info',
    target: 'lineup-tactics',
    onlyIf: { appears: 'lineup-popup' },
    text: 'Chiến thuật trước trận (lối chơi, pressing, độ rộng…) nằm ở đây. Thầy chỉnh sau cũng được.',
    requires: ['lokiOwned'],
  },
  {
    id: 'close-modal-lineup',
    section: 'lineup',
    place: 'hub',
    kind: 'action',
    target: 'club-modal-close',
    text: 'Đóng Đội hình để về sảnh.',
    until: { gone: 'club-modal' },
  },
  // g. The other modes.
  {
    id: 'mode-campaign',
    section: 'modes',
    place: 'hub',
    kind: 'info',
    target: 'hub-card-campaign',
    text: 'Du đấu: giao hữu theo từng quốc gia, mỗi nước 5–10 đội. Thắng hết một nước để nhận thưởng và mở nước tiếp theo.',
  },
  {
    id: 'mode-story',
    section: 'modes',
    place: 'hub',
    kind: 'info',
    target: 'hub-card-story',
    text: 'Story: câu chuyện của thầy tiếp tục ở đây, mỗi màn có mục tiêu riêng.',
  },
  {
    id: 'mode-gacha',
    section: 'modes',
    place: 'hub',
    kind: 'info',
    target: 'hub-card-gacha',
    text: 'Gacha: quay banner để chiêu mộ cầu thủ mới.',
  },
  {
    id: 'mode-shop',
    section: 'modes',
    place: 'hub',
    kind: 'info',
    target: 'hub-card-shop',
    text: 'Shop: thẻ huấn luyện cộng EXP cho cầu thủ.',
  },
  {
    id: 'mode-pvp',
    section: 'modes',
    place: 'hub',
    kind: 'info',
    target: 'hub-card-pvp',
    text: 'PvP: đấu với HLV khác. Tính năng này sắp ra mắt.',
  },
  {
    id: 'mode-players',
    section: 'modes',
    place: 'hub',
    kind: 'info',
    target: 'hub-profile',
    text: 'Bấm vào đây để xem toàn bộ cầu thủ của đội.',
  },
  // h. Finish.
  {
    id: 'finish',
    section: 'finish',
    place: 'hub',
    kind: 'info',
    text: 'Xong phần hướng dẫn! Từ giờ {doi_nha} là của thầy. Chúc thầy {hlv} đưa đội lên đỉnh cao!',
    nextLabel: 'Bắt đầu',
  },
];
