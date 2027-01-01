/**
 * Texts of the coach's line under the pitch, the shouts, the formation change
 * and the review of a change (logic.md 7.10): `src/lib/coachReport.ts`,
 * `src/hooks/useMatchCoach.ts`, `src/match/MatchCoach.tsx`. Keys are
 * `coach.<key>`; `idea.*`, `shout.*` and `effect.*` keep the server's codes.
 *
 * The review says what was counted before and after a change, never that the
 * change was the cause.
 */
import { defineLocale } from '../define';

export const coach = defineLocale({
  // YD4: what the team is trying to do now.
  'idea.counter': { vi: 'Đang phản công', en: 'On the counter-attack' },
  'idea.overload_flank.left': { vi: 'Đang dồn biên trái', en: 'Overloading the left flank' },
  'idea.overload_flank.right': { vi: 'Đang dồn biên phải', en: 'Overloading the right flank' },
  'idea.switch.left': { vi: 'Đang chuyển bóng sang cánh trái', en: 'Switching play to the left' },
  'idea.switch.right': { vi: 'Đang chuyển bóng sang cánh phải', en: 'Switching play to the right' },
  'idea.draw_out': { vi: 'Đang kéo giãn hàng thủ đối phương', en: 'Stretching their defence' },
  'idea.attack_box': { vi: 'Đang dồn người vào vòng cấm', en: 'Filling the box' },
  'idea.keep': { vi: 'Đang giữ bóng chờ cơ hội', en: 'Keeping the ball and waiting' },
  ideaNone: { vi: 'Đội chưa có ý đồ tấn công rõ ràng', en: 'No clear attacking idea yet' },

  // HH: the shouts.
  shoutOpen: { vi: 'Hô đội', en: 'Shout' },
  shoutOpenA11y: { vi: 'Mở ba lời hô từ đường biên', en: 'Open the three touchline shouts' },
  shoutClose: { vi: 'Đóng lời hô', en: 'Close the shouts' },
  'shout.push_up': { vi: 'Dồn lên', en: 'Push up' },
  'shout.keep_ball': { vi: 'Giữ bóng', en: 'Keep the ball' },
  'shout.press_now': { vi: 'Áp sát ngay', en: 'Press now' },
  shoutWait: { vi: 'Hô sau {minutes} phút', en: 'Shout in {minutes} min' },
  shoutActiveA11y: {
    vi: 'Đội đang theo lời hô: {shout}. Hô tiếp được sau {minutes} phút nữa.',
    en: 'The team is following the shout: {shout}. The next one is ready in {minutes} minutes.',
  },
  shoutWaitA11y: {
    vi: 'Hô tiếp được sau {minutes} phút nữa',
    en: 'The next shout is ready in {minutes} minutes',
  },

  // PH1: what the team is changing.
  'change.push_up': { vi: 'Cả đội đang dâng lên và đưa thêm người vào vòng cấm', en: 'The team is pushing up and sending more men into the box' },
  'change.keep_ball': { vi: 'Cả đội đang giữ bóng, chuyền an toàn, ít dứt điểm', en: 'The team is keeping the ball with safe passes and fewer shots' },
  'change.press_now': { vi: 'Cả đội đang áp sát và kèm chặt hơn', en: 'The team is pressing and marking tighter' },
  'change.formation': { vi: 'Đội đang chuyển dần sang sơ đồ {formation}', en: 'The team is moving into a {formation}' },
  'change.tactics': { vi: 'Đội đang đổi: {effects}', en: 'The team is changing: {effects}' },
  'effect.line.up': { vi: 'dâng hàng thủ', en: 'higher back line' },
  'effect.line.down': { vi: 'lùi hàng thủ', en: 'deeper back line' },
  'effect.press.up': { vi: 'áp sát mạnh hơn', en: 'more pressing' },
  'effect.press.down': { vi: 'áp sát ít hơn', en: 'less pressing' },
  'effect.risk.up': { vi: 'mạo hiểm hơn', en: 'more risk' },
  'effect.risk.down': { vi: 'an toàn hơn', en: 'less risk' },
  'effect.tempo.up': { vi: 'chuyền nhanh hơn', en: 'quicker passing' },
  'effect.tempo.down': { vi: 'chuyền chậm lại', en: 'slower passing' },
  'effect.direct.up': { vi: 'lên bóng trực diện hơn', en: 'more direct play' },
  'effect.direct.down': { vi: 'lên bóng từ tốn hơn', en: 'more patient play' },
  'effect.width.up': { vi: 'tấn công rộng hơn', en: 'wider attack' },
  'effect.width.down': { vi: 'tấn công hẹp hơn', en: 'narrower attack' },
  'effect.box.up': { vi: 'thêm người vào vòng cấm', en: 'more players in the box' },
  'effect.box.down': { vi: 'bớt người vào vòng cấm', en: 'fewer players in the box' },
  'effect.compact.up': { vi: 'giữ cự ly gần hơn', en: 'tighter team shape' },
  'effect.compact.down': { vi: 'giãn cự ly ra', en: 'looser team shape' },

  // PH3–PH4: what the minutes after it looked like.
  'verdict.better': { vi: 'Tốt hơn trước', en: 'Better than before' },
  'verdict.worse': { vi: 'Kém hơn trước', en: 'Worse than before' },
  'verdict.unclear': { vi: 'Chưa rõ hiệu quả', en: 'No clear effect yet' },
  resultBar: {
    vi: '{verdict} sau {minutes} phút đổi. {fact}',
    en: '{verdict}, {minutes} minutes after the change. {fact}',
  },
  'fact.possession': { vi: 'Kiểm soát bóng từ {before}% thành {after}%', en: 'Possession went from {before}% to {after}%' },
  'fact.territory': {
    vi: 'Bóng ở phần sân đối phương từ {before}% thành {after}%',
    en: 'Ball in their half went from {before}% to {after}%',
  },
  shortBar: {
    vi: 'Chưa rõ hiệu quả của thay đổi: thời gian theo dõi quá ngắn',
    en: 'No clear effect yet: too little play to compare',
  },

  // The review in the tactics sheet.
  reviewTitle: { vi: 'Thay đổi gần nhất', en: 'Last change' },
  reviewRunning: {
    vi: 'Đang theo dõi {minutes} phút sau khi đổi để so với {minutes} phút trước đó.',
    en: 'Watching the {minutes} minutes after the change, to compare with the {minutes} before it.',
  },
  reviewShort: {
    vi: 'Thời gian trước hoặc sau khi đổi quá ngắn nên không so sánh được.',
    en: 'There was too little play before or after the change to compare.',
  },
  reviewNote: {
    vi: 'So {minutes} phút trước và {minutes} phút sau khi đổi. Đây là điều quan sát được, chưa chắc do thay đổi này mà ra.',
    en: 'The {minutes} minutes before and after the change. This is what was observed; the change may not be the cause.',
  },
  columnBefore: { vi: 'Trước', en: 'Before' },
  columnAfter: { vi: 'Sau', en: 'After' },
  rowPossession: { vi: 'Kiểm soát bóng', en: 'Possession' },
  rowTerritory: { vi: 'Bóng ở phần sân đối phương', en: 'Ball in their half' },
  rowShots: { vi: 'Số lần sút', en: 'Shots' },
  rowShotsAgainst: { vi: 'Số lần bị sút', en: 'Shots conceded' },

  // DO: the formation of this match.
  formationTitle: { vi: 'Sơ đồ trong trận', en: 'Formation in this match' },
  formationHint: {
    vi: 'Cầu thủ chuyển dần sang vị trí mới trong khi trận tiếp tục. Chỉ trận này đổi, sơ đồ đã lưu của đội giữ nguyên.',
    en: 'Players move into their new places while play goes on. Only this match changes; the saved formation stays.',
  },
  formationApply: { vi: 'Đổi sang {formation}', en: 'Change to {formation}' },
  formationPick: { vi: 'Chọn sơ đồ khác để đổi', en: 'Pick another formation' },
  formationSent: {
    vi: 'Đã gửi lệnh: đội sẽ chuyển sang {formation} trong lượt chơi tiếp theo.',
    en: 'Order sent: the team moves into a {formation} from the next play.',
  },

  // Refusals.
  'refusal.tooSoon': { vi: 'Vừa ra lệnh xong. Chờ một chút rồi gửi lại.', en: 'You have just given an order. Wait a moment and send it again.' },
  'refusal.ended': { vi: 'Trận đã kết thúc: không ra lệnh được nữa.', en: 'The match is over: no more orders.' },
  'refusal.failed': { vi: 'Chưa gửi được lệnh. Kiểm tra kết nối rồi thử lại.', en: 'The order was not sent. Check the connection and try again.' },
});
