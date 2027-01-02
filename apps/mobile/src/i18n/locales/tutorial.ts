/**
 * Texts of the guided tour: `src/tutorial`. Keys are `tutorial.<key>`.
 *
 * `step.<id>` is what the assistant says at a step of `tutorialSteps.ts` (the id
 * written with `_`); `mobile.<id>` is the wording of `mobileSteps.ts` where the
 * phone differs. The assistant is Hannah: she calls the player "thầy" in
 * Vietnamese and "Coach" in English. `{hlv}` (the coach's name) and `{doi_nha}`
 * (the club's name) are filled by the tour itself when a step is shown: keep
 * them as they are. A label in quotes is the label of a button: keep it the
 * same as that button's entry (`squad.saveLineup`, `modes.startMatch`, …).
 */
import { defineLocale } from '../define';

export const tutorial = defineLocale({
  // The bubble (TutorialProvider.tsx).
  guideName: { vi: 'Trợ lý Hannah', en: 'Assistant Hannah' },
  /** The two letters on the badge next to the name. */
  guideInitials: { vi: 'TH', en: 'AH' },
  bubbleA11y: { vi: '{guide}: hướng dẫn', en: '{guide}: tutorial' },
  stepOfA11y: { vi: 'Bước {step} trên {total}', en: 'Step {step} of {total}' },
  targetOffscreen: { vi: 'Kéo màn hình tới mục được chỉ dẫn.', en: 'Scroll to the highlighted item.' },
  targetMissing: { vi: 'Mở đúng màn hình để làm bước này.', en: 'Open the right screen to do this step.' },
  followInstruction: { vi: 'Làm theo chỉ dẫn để tiếp tục', en: 'Follow the instruction to continue' },
  skipTutorial: { vi: 'Bỏ qua hướng dẫn', en: 'Skip the tutorial' },
  skipConfirm: {
    vi: 'Bỏ qua hướng dẫn? Thầy có thể tự khám phá mọi thứ sau.',
    en: 'Skip the tutorial? You can explore everything by yourself later, Coach.',
  },
  continueTutorial: { vi: 'Tiếp tục hướng dẫn', en: 'Continue the tutorial' },

  // a. Welcome on the club home.
  'step.welcome': {
    vi: 'Chào thầy {hlv}! Em là Hannah, trợ lý kiêm phân tích của {doi_nha}. Em dẫn thầy đi một vòng nhé.',
    en: "Hello, Coach {hlv}. I'm Hannah, assistant and analyst at {doi_nha}. Let me show you around.",
  },
  'step.hub_status': {
    vi: 'Đây là sảnh CLB: thứ hạng, tên đội và ngân sách của mình.',
    en: 'This is the club home: our rank, team name and budget.',
  },
  'mobile.hub_status': {
    vi: 'Đây là sảnh CLB: tên đội, ngân sách và điểm hạng của mình.',
    en: 'This is the club home: our team name, budget and rank points.',
  },

  // b. Story chapter 1, stage 1.
  'step.story_card': {
    vi: 'Câu chuyện của thầy bắt đầu ở Story. Bấm vào thẻ Story.',
    en: 'Your story begins in Story, Coach. Tap the Story card.',
  },
  'mobile.story_card': {
    vi: 'Câu chuyện của thầy bắt đầu ở Story. Bấm vào Story.',
    en: 'Your story begins in Story, Coach. Tap Story.',
  },
  'step.story_play': {
    vi: 'Chương 1, Màn 1 đã sẵn sàng. Bấm "Bắt đầu trận": thầy xem đoạn mở đầu rồi vào sân.',
    en: 'Chapter 1, Stage 1 is ready. Tap "Start match": you watch the intro, then walk out onto the pitch.',
  },
  'step.story_tactics': {
    vi: 'Đội hình đã được xếp sẵn. Bấm "Bắt đầu trận" để ra sân.',
    en: 'The lineup is already set. Tap "Start match" to walk out.',
  },

  // c. The live match, explained before kick-off.
  'step.match_welcome': {
    vi: 'Đây là màn hình trận đấu trực tiếp. Trận chờ em giới thiệu xong mới giao bóng.',
    en: 'This is the live match screen. The match kicks off only after I have shown you around it.',
  },
  'step.match_scoreboard': {
    vi: 'Bảng tỉ số: tên hai đội, đồng hồ trận đấu và tỉ số.',
    en: 'The scoreboard: the two team names, the match clock and the score.',
  },
  'step.match_pitch': {
    vi: 'Sân đấu: đội mình áo đỏ, đối thủ áo trắng. Thanh trên đầu cầu thủ là thể lực; chỉ cầu thủ special mới có skill và thêm thanh nộ, nộ đầy thì có vòng sáng và tự dùng skill.',
    en: 'The pitch: our team in red, the opponent in white. The bar above a player is stamina. Only special players have a skill and a rage bar too: when rage is full, a ring lights up and the skill fires by itself.',
  },
  'step.match_insights': {
    vi: 'Thống kê, người ghi bàn và diễn biến từng pha bóng cập nhật liên tục ở đây.',
    en: 'Stats, scorers and the events of every move keep updating here.',
  },
  'step.match_controls': {
    vi: '"Chiến thuật" đổi lối chơi ngay trong trận. "Dừng trận" tạm dừng, "Đặt lại trận" đá lại từ đầu.',
    en: '"Tactics" changes how the team plays during the match. "Pause match" pauses it, "Restart match" starts it again from the beginning.',
  },
  'mobile.match_controls': {
    vi: 'Các nút điều khiển trận: đổi chiến thuật ngay trong trận, tạm dừng, hoặc đá lại từ đầu.',
    en: 'The match controls: change tactics during the match, pause it, or restart it from the beginning.',
  },
  'step.match_kickoff': {
    vi: 'Xong rồi! Giờ thầy cứ xem đội mình thi đấu tới hết trận nhé.',
    en: 'All set. Now just watch our team play until full-time, Coach.',
  },
  'step.match_kickoff_next': { vi: 'Giao bóng', en: 'Kick off' },

  // d. The result.
  'step.result_reward': {
    vi: 'Thắng rồi, thầy ơi! Tiền thưởng đã vào ngân sách, cầu thủ nhận thêm EXP.',
    en: 'We won, Coach. The prize money is in the budget, and the players earned more EXP.',
  },
  /** The same step when the story match was not won. */
  'step.result_reward_lost': {
    vi: 'Chưa thắng cũng không sao, thầy đá lại sau cũng được. Cầu thủ vẫn nhận EXP sau trận.',
    en: 'No win this time, and that is fine: you can replay it later, Coach. The players still earn EXP after the match.',
  },
  'step.result_continue': {
    vi: 'Bấm nút này để về sảnh CLB.',
    en: 'Tap this button to go back to the club home.',
  },
  'mobile.result_continue': { vi: 'Bấm nút này để rời trận đấu.', en: 'Tap this button to leave the match.' },
  'step.close_modal_story': {
    vi: 'Đóng cửa sổ này để về sảnh nhé.',
    en: 'Close this window to go back to the club home.',
  },
  'mobile.close_modal_story': {
    vi: 'Bấm nút quay lại ở góc trên để về sảnh nhé.',
    en: 'Tap the back button in the top corner to go back to the club home.',
  },

  // e. Daily login: day 1 is Hao Steven.
  'step.daily_card': {
    vi: 'Mỗi ngày đăng nhập đều có quà, và quà ngày 1 là một tiền đạo cho đội! Bấm Điểm danh.',
    en: 'Every day you sign in brings a reward, and the day 1 reward is a striker for your team. Tap Daily login.',
  },
  'step.daily_claim': {
    vi: 'Bấm "Nhận quà ngày 1" để nhận Hao Steven.',
    en: 'Tap "Claim day 1 reward" to get Hao Steven.',
  },
  'step.daily_done': {
    vi: 'Hao Steven đã về đội! Màn 2 của Story cần cậu ấy trong đội hình chính. Các ngày sau còn tiền thưởng và Tien Ryan ở ngày 7.',
    en: 'Hao Steven has joined the team. Stage 2 of the Story needs him in the starting lineup. The days after bring prize money, and Tien Ryan on day 7.',
  },
  'step.close_modal_daily': {
    vi: 'Đóng Điểm danh để quay lại sảnh.',
    en: 'Close Daily login to go back to the club home.',
  },

  // f. Lineup: Hao Steven into the starting lineup, then his player profile.
  'step.lineup_card': {
    vi: 'Giờ đưa Hao Steven vào đội hình chính. Bấm Đội hình.',
    en: 'Now put Hao Steven in the starting lineup. Tap Lineup.',
  },
  'mobile.lineup_card': {
    vi: 'Giờ đưa Hao Steven vào đội hình chính. Bấm Đội hình ở thanh dưới.',
    en: 'Now put Hao Steven in the starting lineup. Tap Lineup on the bottom bar.',
  },
  'step.lineup_slot': {
    vi: 'Bấm vào ô ST (tiền đạo) trên sân để chọn vị trí đó.',
    en: 'Tap the ST (striker) slot on the pitch to select that position.',
  },
  'step.lineup_pick': {
    vi: 'Chọn Hao Steven trong danh sách: cậu ấy vào ô ST, người đang ở đó ra dự bị. Muốn đổi chỗ thì kéo thả cầu thủ sang ô khác.',
    en: 'Pick Hao Steven from the list: he takes the ST slot and the player who was there moves to the bench. To swap places, drag a player onto another slot.',
  },
  'mobile.lineup_pick': {
    vi: 'Chọn Hao Steven trong danh sách: cậu ấy vào ô ST, người đang ở đó ra dự bị.',
    en: 'Pick Hao Steven from the list: he takes the ST slot and the player who was there moves to the bench.',
  },
  'step.lineup_save': {
    vi: 'Bấm "Lưu đội hình" để giữ thay đổi cho các trận sau.',
    en: 'Tap "Save lineup" to keep the change for the matches to come.',
  },
  'step.lineup_detail': {
    vi: 'Bấm "Chi tiết" trên thẻ Hao Steven để xem hồ sơ cầu thủ.',
    en: 'Tap "Details" on Hao Steven\'s card to see the player profile.',
  },
  'mobile.lineup_detail': {
    vi: 'Bấm "Chi tiết" ở Hao Steven để xem hồ sơ cầu thủ.',
    en: 'Tap "Details" on Hao Steven to see the player profile.',
  },
  'step.detail_id': {
    vi: 'Vị trí, tuổi và tổng chỉ số. Thanh Cấp là EXP: cầu thủ lên cấp sau mỗi trận, hoặc nhờ thẻ huấn luyện mua ở Shop. Mỗi lần lên cấp có thêm điểm để thầy nâng chỉ số.',
    en: 'Position, age and overall. The Level bar is EXP: a player levels up after each match, or with training cards bought in the Shop. Each level brings points for you to raise attributes.',
  },
  'step.detail_stats': {
    vi: 'Chỉ số chi tiết: dứt điểm, chuyền, rê bóng, tốc độ, phòng ngự… Cầu thủ thường không có skill; chỉ cầu thủ đặc biệt mới có, và skill tự kích hoạt khi thanh nộ trong trận đầy.',
    en: 'The attributes in detail: finishing, passing, dribbling, pace, defending… Ordinary players have no skill. Only special players do, and it fires by itself when the rage bar fills during a match.',
  },
  'step.detail_close': {
    vi: 'Bấm "Đóng" để quay lại đội hình.',
    en: 'Tap "Close" to go back to the lineup.',
  },
  'mobile.detail_close': {
    vi: 'Bấm nút quay lại để về đội hình.',
    en: 'Tap the back button to go back to the lineup.',
  },
  'step.lineup_tactics': {
    vi: 'Chiến thuật trước trận (lối chơi, pressing, độ rộng…) nằm ở đây. Thầy chỉnh sau cũng được.',
    en: 'Pre-match tactics (play style, pressing, width…) are here. You can adjust them later, Coach.',
  },
  'step.close_modal_lineup': {
    vi: 'Đóng Đội hình để về sảnh.',
    en: 'Close Lineup to go back to the club home.',
  },
  'mobile.close_modal_lineup': {
    vi: 'Bấm Sảnh ở thanh dưới để về sảnh.',
    en: 'Tap Home on the bottom bar to go back to the club home.',
  },

  // g. The other modes.
  'step.mode_campaign': {
    vi: 'Du đấu: giao hữu theo từng quốc gia, mỗi nước 5–10 đội. Thắng hết một nước để nhận thưởng và mở nước tiếp theo.',
    en: 'Tour: friendlies country by country, 5–10 teams in each. Beat every team of a country to earn the reward and unlock the next country.',
  },
  'step.mode_story': {
    vi: 'Story: câu chuyện của thầy tiếp tục ở đây, mỗi màn có mục tiêu riêng.',
    en: 'Story: your story continues here, Coach. Each stage has its own objectives.',
  },
  'step.mode_gacha': {
    vi: 'Gacha: quay banner để chiêu mộ cầu thủ mới.',
    en: 'Gacha: spin a banner to sign new players.',
  },
  'mobile.mode_gacha': {
    vi: 'Bấm vào đây để tới Gacha: quay banner để chiêu mộ cầu thủ mới.',
    en: 'Tap here for Gacha: spin a banner to sign new players.',
  },
  'step.mode_shop': {
    vi: 'Shop: thẻ huấn luyện cộng EXP cho cầu thủ.',
    en: 'Shop: training cards that give players EXP.',
  },
  'mobile.mode_shop': {
    vi: 'Cửa hàng bán thẻ huấn luyện cộng EXP cho cầu thủ. Thẻ đã có nằm trong Vật phẩm ở thanh dưới.',
    en: 'The Shop sells training cards that give players EXP. The cards you own are under Items on the bottom bar.',
  },
  'step.mode_pvp': {
    vi: 'PvP: đấu với HLV khác. Tính năng này sắp ra mắt.',
    en: 'PvP: play against other coaches. This feature is coming soon.',
  },
  'step.mode_players': {
    vi: 'Bấm vào đây để xem toàn bộ cầu thủ của đội.',
    en: 'Tap here to see every player of the team.',
  },
  'mobile.mode_players': {
    vi: 'Toàn bộ cầu thủ của đội nằm ở Cầu thủ.',
    en: 'Every player of the team is under Players.',
  },

  // h. Finish.
  'step.finish': {
    vi: 'Xong phần hướng dẫn! Từ giờ {doi_nha} là của thầy. Chúc thầy {hlv} đưa đội lên đỉnh cao!',
    en: 'That is the end of the tutorial. From now on {doi_nha} is yours. Take the team to the top, Coach {hlv}.',
  },
  'step.finish_next': { vi: 'Bắt đầu', en: 'Start' },

  // The short tour before the first stage that asks for raised attributes (upgradeSteps.ts).
  'upgrade.intro': {
    vi: 'Thắng đậm quá thầy {hlv} ơi! Cầu thủ lên cấp nên có điểm tiềm năng để nâng chỉ số. Màn tiếp theo cần thầy nâng ít nhất một người, em chỉ thầy cách làm.',
    en: 'What a win, Coach {hlv}. The players levelled up and earned potential points to raise their attributes. The next stage needs you to raise at least one player, so let me show you how.',
  },
  'upgrade.leave': {
    vi: 'Bấm nút quay lại ở góc trên để về sảnh trước đã.',
    en: 'First, tap the back button in the top corner to go back to the club home.',
  },
  'upgrade.players': { vi: 'Bấm Cầu thủ ở thanh dưới.', en: 'Tap Players on the bottom bar.' },
  'upgrade.pick': {
    vi: 'Cầu thủ có điểm chưa cộng mang dấu cộng ở góc thẻ. Bấm "Nâng cấp" để mở hồ sơ của cầu thủ này.',
    en: 'A player with points to add has a plus on the corner of the card. Tap "Upgrade" to open this player\'s profile.',
  },
  'upgrade.open': {
    vi: 'Bấm nút này để mở bảng cộng điểm.',
    en: 'Tap this button to open the points sheet.',
  },
  'upgrade.auto': {
    vi: 'Thầy có thể bấm dấu cộng ở từng chỉ số. Lần này cứ bấm "Tự động", điểm sẽ được chia theo vị trí của cầu thủ.',
    en: 'You can tap plus on each attribute. This time just tap "Auto" and the points are spread for the player\'s position.',
  },
  'upgrade.apply': {
    vi: 'Giờ bấm "Nâng chỉ số" để lưu lại.',
    en: 'Now tap "Raise attributes" to save it.',
  },
  'upgrade.finish': {
    vi: 'Xong rồi thầy! Các cầu thủ khác cũng nâng như vậy, hoặc bấm "Nâng tự động" ở danh sách để nâng cả đội. Màn tiếp theo của Story đang chờ mình.',
    en: 'All done, Coach. Raise the other players the same way, or tap "Auto raise" on the list to raise the whole team. The next Story stage is waiting for us.',
  },
  'upgrade.finish_next': { vi: 'Đã hiểu', en: 'Got it' },
});
