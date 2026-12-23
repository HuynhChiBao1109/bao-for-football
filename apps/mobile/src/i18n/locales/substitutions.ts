/**
 * Texts of substitutions (logic.md 7.9): `src/lib/substitutions.ts`,
 * `src/match/MatchSubstitutions.tsx`, `src/match/SubstitutionLayer.tsx` and the
 * substitution list of the match result. Keys are `substitutions.<key>`.
 *
 * `refusal.<code>` keeps the server's reason code (logic.md 7.9 LA) in the key:
 * the app shows this text for a reason it knows, and the server's own words
 * for one it does not.
 *
 * {off}, {on} and {name} are players' names, {team} a team's name, {position}
 * a position code (GK, CM): never translated.
 */
import { defineLocale } from '../define';

export const substitutions = defineLocale({
  /** The third tab of the in-match sheet, beside "Đội" and "Cá nhân". */
  tab: { vi: 'Thay người', en: 'Subs' },
  /** Under the sheet's title while this tab is open: when a substitution is made (the other tabs say when a change applies). */
  sheetHint: {
    vi: 'Lệnh thay người được thực hiện ở lần bóng chết tới hoặc ở giờ nghỉ giữa hiệp.',
    en: 'A substitution is made at the next dead ball or at half-time.',
  },

  // GT1: what is used and what is left.
  usedSubs: { vi: 'Lượt thay đã dùng', en: 'Substitutions used' },
  usedWindows: { vi: 'Lần dừng đã dùng', en: 'Stoppages used' },
  countsA11y: {
    vi: 'Đã dùng {subs} trên {subsAllowed} lượt thay và {windows} trên {windowsAllowed} lần dừng',
    en: '{subs} of {subsAllowed} substitutions and {windows} of {windowsAllowed} stoppages used',
  },
  rulesNote: {
    vi: 'Mỗi đội có {subs} lượt thay trong tối đa {windows} lần dừng. Thay ở giờ nghỉ giữa hiệp không tính lần dừng.',
    en: 'Each team has {subs} substitutions in at most {windows} stoppages. Half-time does not count as a stoppage.',
  },
  noBench: {
    vi: 'Đội bạn không có cầu thủ dự bị trong trận này nên không thay người được. Ghế dự bị lấy từ các cầu thủ ngoài 11 người đá chính.',
    en: 'Your team has no substitutes in this match, so no substitution can be made. The bench is filled from the players outside the starting eleven.',
  },
  notCoaching: { vi: 'Bạn không dẫn dắt đội nào trong trận này.', en: 'You do not coach a team in this match.' },
  ended: { vi: 'Trận đã kết thúc: không thay người được nữa.', en: 'The match is over: no more substitutions.' },

  // GT7: out of substitutions or stoppages.
  noSubsLeft: { vi: 'Đã dùng hết {count} lượt thay người.', en: 'All {count} substitutions are used.' },
  noSubsLeftWaiting: {
    vi: 'Không còn lượt thay: đã dùng {used}, đang chờ {waiting}. Huỷ một lệnh đang chờ để đổi người.',
    en: 'No substitution left: {used} used, {waiting} waiting. Cancel a waiting order to change it.',
  },
  windowsWaitHalfTime: {
    vi: 'Đã dùng hết {count} lần dừng. Lệnh gửi bây giờ sẽ thay ở giờ nghỉ giữa hiệp.',
    en: 'All {count} stoppages are used. An order sent now is made at half-time.',
  },
  windowsClosed: {
    vi: 'Đã dùng hết {count} lần dừng: không thay người được nữa trong trận này.',
    en: 'All {count} stoppages are used: no more substitutions in this match.',
  },

  // GT6: the assistant.
  assistantTitle: { vi: 'Trợ lý tự thay người', en: 'Assistant makes substitutions' },
  assistantOn: {
    vi: 'Đang bật: trợ lý thay người ở các lần bóng chết. Lệnh của bạn vẫn được thay trước.',
    en: 'On: the assistant makes substitutions at dead balls. Your own orders still go first.',
  },
  assistantOff: { vi: 'Đang tắt: chỉ bạn thay người.', en: 'Off: only you make substitutions.' },
  assistantTurningOn: { vi: 'Đang giao cho trợ lý…', en: 'Handing over to the assistant…' },
  assistantTurningOff: { vi: 'Đang lấy lại việc thay người…', en: 'Taking substitutions back…' },
  // The match is paused: the server holds the change and makes it when play resumes.
  assistantQueuedOn: {
    vi: 'Đã ghi nhận: trợ lý nhận việc thay người khi trận đấu tiếp tục.',
    en: 'Queued: the assistant takes over when the match resumes.',
  },
  assistantQueuedOff: {
    vi: 'Đã ghi nhận: bạn lấy lại việc thay người khi trận đấu tiếp tục.',
    en: 'Queued: you take substitutions back when the match resumes.',
  },

  // GT2 / GT3: the orders and their state.
  ordersTitle: { vi: 'Lệnh thay người', en: 'Substitution orders' },
  orderPair: { vi: '{off} ra, {on} vào', en: '{off} off, {on} on' },
  orderWaiting: { vi: 'Đang chờ bóng chết', en: 'Waiting for a dead ball' },
  orderWaitingHalfTime: { vi: 'Sẽ thay ở giờ nghỉ giữa hiệp', en: 'Will be made at half-time' },
  orderApplied: { vi: 'Đã vào sân phút {minute}', en: 'Came on in minute {minute}' },
  orderRefused: { vi: 'Không thực hiện: {reason}', en: 'Not made: {reason}' },
  orderCancelA11y: { vi: 'Huỷ lệnh {off} ra, {on} vào', en: 'Cancel the order {off} off, {on} on' },
  orderCancelling: { vi: 'Đang huỷ…', en: 'Cancelling…' },
  orderDismissA11y: { vi: 'Bỏ thông báo về lệnh {off} ra, {on} vào', en: 'Dismiss the note on {off} off, {on} on' },
  orderCancelled: { vi: 'Đã huỷ lệnh.', en: 'Order cancelled.' },
  /** The substitutions already made, folded into one row under the orders that wait. */
  madeTitle: { vi: 'Đã thay ({count})', en: 'Substitutions made ({count})' },
  madeRowA11y: {
    vi: 'Phút {minute}: {on} vào sân, {off} rời sân',
    en: 'Minute {minute}: {on} comes on, {off} goes off',
  },
  sameWindowNote: {
    vi: 'Các cặp được thay trong cùng một lần bóng chết chỉ tính 1 lần dừng.',
    en: 'Pairs made at the same dead ball use one stoppage only.',
  },

  // GT1: the two lists.
  onPitchTitle: { vi: 'Trên sân', en: 'On the pitch' },
  onPitchHint: { vi: 'Chọn cầu thủ rời sân.', en: 'Pick the player to take off.' },
  benchTitle: { vi: 'Ghế dự bị', en: 'Bench' },
  benchHint: { vi: 'Chọn cầu thủ vào sân.', en: 'Pick the player to bring on.' },
  benchEmpty: { vi: 'Ghế dự bị không còn ai.', en: 'Nobody is left on the bench.' },
  departedTitle: { vi: 'Đã rời sân', en: 'Substituted off' },
  factsStamina: { vi: 'Thể lực {stamina}', en: 'Stamina {stamina}' },
  factsOverallStamina: { vi: 'Tổng {overall}, thể lực {stamina}', en: 'Overall {overall}, stamina {stamina}' },
  factsOverall: { vi: 'Tổng {overall}', en: 'Overall {overall}' },
  /** On a player on the pitch, once a substitute is picked: how well that substitute ({name}) would fit this slot. */
  fitOfIncoming: { vi: '{name} hợp ô này {fit}%', en: '{name} would be a {fit}% fit here' },
  /** On a substitute, once a player on the pitch is picked: how well he fits the slot of that player. */
  fitAtSlot: { vi: 'Hợp ô {position} {fit}%', en: '{fit}% fit at {position}' },
  yellowNote: { vi: 'Đang có thẻ vàng', en: 'On a yellow card' },
  sentOffNote: { vi: 'Đã nhận thẻ đỏ: không thay được', en: 'Sent off: cannot be replaced' },
  cameOnNote: { vi: 'Vào sân phút {minute}', en: 'Came on in minute {minute}' },
  wentOffNote: { vi: 'Rời sân phút {minute}', en: 'Went off in minute {minute}' },
  queuedOffNote: { vi: 'Đang chờ rời sân', en: 'Waiting to go off' },
  queuedOnNote: { vi: 'Đang chờ vào sân', en: 'Waiting to come on' },
  keeperOnlyNote: { vi: 'Chỉ vào ô thủ môn', en: 'Goes in goal only' },
  keeperNeededNote: { vi: 'Ô thủ môn cần thủ môn dự bị', en: 'The goal needs the bench keeper' },
  rowA11y: { vi: '{name}, vị trí {position}, {facts}', en: '{name}, position {position}, {facts}' },
  rowNumberedA11y: {
    vi: '{name}, số áo {number}, vị trí {position}, {facts}',
    en: '{name}, shirt number {number}, position {position}, {facts}',
  },
  pickOffHintA11y: { vi: 'Chọn để thay ra', en: 'Pick to take off' },
  pickOnHintA11y: { vi: 'Chọn để đưa vào sân', en: 'Pick to bring on' },

  // GT2 / GT8: the pair being prepared and what the coach should know first.
  pickBoth: {
    vi: 'Chọn một cầu thủ trên sân và một cầu thủ dự bị.',
    en: 'Pick a player on the pitch and a substitute.',
  },
  pickOn: { vi: 'Chọn cầu thủ dự bị vào thay {off}.', en: 'Pick the substitute who replaces {off}.' },
  pickOff: {
    vi: 'Chọn cầu thủ trên sân nhường chỗ cho {on}.',
    en: 'Pick the player on the pitch who makes way for {on}.',
  },
  warnOutOfPosition: {
    vi: '{name} đá trái vị trí ở ô {position}: hợp {fit}%.',
    en: '{name} is out of position at {position}: {fit}% fit.',
  },
  warnYellow: {
    vi: '{name} đang có thẻ vàng. Thẻ theo anh ta rời sân.',
    en: '{name} is on a yellow card. The card leaves the pitch with him.',
  },
  warnOutfieldInGoal: {
    vi: 'Ghế dự bị hết thủ môn: {name} sẽ đứng trong khung thành.',
    en: 'No keeper is left on the bench: {name} goes in goal.',
  },
  warnReplaces: {
    vi: 'Lệnh này thay cho lệnh đang chờ có cùng cầu thủ.',
    en: 'This order replaces the waiting order that names the same player.',
  },
  send: { vi: 'Thay ở lần bóng chết tới', en: 'Substitute at the next dead ball' },
  sendHalfTime: { vi: 'Thay ở giờ nghỉ giữa hiệp', en: 'Substitute at half-time' },
  sending: { vi: 'Đang gửi lệnh…', en: 'Sending the order…' },
  sent: {
    vi: 'Đã xếp lệnh: {off} ra, {on} vào ở lần bóng chết tới.',
    en: 'Order queued: {off} off, {on} on at the next dead ball.',
  },
  sentHalfTime: {
    vi: 'Đã xếp lệnh: {off} ra, {on} vào ở giờ nghỉ giữa hiệp.',
    en: 'Order queued: {off} off, {on} on at half-time.',
  },

  // GT4: the notice on the pitch, and who made a change the coach did not order.
  noticeTitle: { vi: 'Thay người, {team}', en: 'Substitution, {team}' },
  noticeA11y: {
    vi: 'Thay người, {team}: {on} vào sân, {off} rời sân',
    en: 'Substitution, {team}: {on} comes on, {off} goes off',
  },
  comesOnA11y: { vi: 'Vào sân', en: 'Comes on' },
  goesOffA11y: { vi: 'Rời sân', en: 'Goes off' },
  'by.assistant': { vi: 'Trợ lý thay', en: 'Made by the assistant' },
  'by.keeper': { vi: 'Thủ môn bị thẻ đỏ', en: 'Keeper sent off' },

  // GT9: the end of the match.
  resultTitle: { vi: 'Thay người', en: 'Substitutions' },
  resultRowA11y: {
    vi: 'Phút {minute}, {team}: {on} vào sân, {off} rời sân',
    en: 'Minute {minute}, {team}: {on} comes on, {off} goes off',
  },
  expByMinutes: {
    vi: 'Đá {count} phút: EXP ra sân và thưởng kết quả tính theo phút',
    en: {
      one: 'Played {count} minute: appearance and result EXP count by the minute',
      other: 'Played {count} minutes: appearance and result EXP count by the minute',
    },
  },

  // LA: why the server refused an order, by its reason code.
  'refusal.no_bench': { vi: 'Trận này không có ghế dự bị.', en: 'This match has no bench.' },
  'refusal.player_not_on_pitch': {
    vi: 'Cầu thủ ra không còn ở trên sân.',
    en: 'The player going off is no longer on the pitch.',
  },
  'refusal.player_sent_off': {
    vi: 'Cầu thủ đã nhận thẻ đỏ nên không thay được.',
    en: 'The player was sent off and cannot be replaced.',
  },
  'refusal.player_not_on_bench': {
    vi: 'Cầu thủ vào không còn ngồi trên ghế dự bị.',
    en: 'The player coming on is no longer on the bench.',
  },
  'refusal.no_substitutions_left': { vi: 'Đã hết lượt thay người.', en: 'No substitutions left.' },
  'refusal.no_windows_left': {
    vi: 'Đã hết số lần dừng để thay người.',
    en: 'No stoppages left for a substitution.',
  },
  'refusal.keeper_required': {
    vi: 'Ô thủ môn phải do thủ môn dự bị vào thay.',
    en: 'The goalkeeper slot must go to the keeper on the bench.',
  },
  'refusal.keeper_only_in_goal': {
    vi: 'Thủ môn dự bị chỉ vào thay ở ô thủ môn.',
    en: 'The bench keeper can only go in goal.',
  },
  'refusal.command_not_found': {
    vi: 'Lệnh này không còn chờ: đã thay xong hoặc đã bị huỷ.',
    en: 'This order is no longer waiting: it was made or cancelled.',
  },
  'refusal.match_ended': {
    vi: 'Trận kết thúc trước khi kịp thay người.',
    en: 'The match ended before the substitution could be made.',
  },
  'refusal.match_not_found': {
    vi: 'Không tìm thấy trận đấu. Đóng trận rồi mở lại.',
    en: 'Match not found. Close the match and open it again.',
  },
  'refusal.not_in_progress': {
    vi: 'Trận không còn diễn ra nên không thay người được.',
    en: 'The match is not in play, so no substitution can be made.',
  },
  'refusal.not_your_match': {
    vi: 'Bạn không dẫn dắt đội nào trong trận này.',
    en: 'You do not coach a team in this match.',
  },
  'refusal.invalid_payload': {
    vi: 'Lệnh thay người không hợp lệ. Chọn lại hai cầu thủ rồi gửi lại.',
    en: 'The order is not valid. Pick the two players again and resend.',
  },
  'refusal.rate_limited': {
    vi: 'Đã gửi quá nhiều lệnh thay người trong trận này.',
    en: 'Too many substitution orders were sent in this match.',
  },
  'refusal.unknown': {
    vi: 'Lệnh thay người không thực hiện được. Thử lại.',
    en: 'The substitution could not be made. Try again.',
  },
});
