/**
 * Texts of the live match, the commentary labels and the result panel:
 * `src/match`. Keys are `match.<key>`.
 *
 * Names of teams, players and skills are parameters; a line the server wrote
 * (the label of an event, an objective) is shown as it arrives and is not here.
 */
import { defineLocale } from '../define';

export const match = defineLocale({
  // matchEvents.ts: where the match stands, by the engine's phase or step (`live` when it names none).
  'status.full_time': { vi: 'Hết trận', en: 'Full-time' },
  'status.half_time': { vi: 'Nghỉ giữa hiệp', en: 'Half-time' },
  'status.goal_celebration': { vi: 'Bàn thắng', en: 'Goal' },
  'status.second_half': { vi: 'Hiệp 2', en: 'Second half' },
  'status.first_half': { vi: 'Hiệp 1', en: 'First half' },
  'status.live': { vi: 'Trực tiếp', en: 'Live' },

  // matchEvents.ts: what the referee has given (logic.md 25.9 T9), by the event's name in MATCH_EVENT.
  // `title` heads the banner; `home` and `away` say which side it was given to.
  'stoppage.FOUL.title': { vi: 'Phạm lỗi', en: 'Foul' },
  'stoppage.OFFSIDE.title': { vi: 'Việt vị', en: 'Offside' },
  'stoppage.FREE_KICK.title': { vi: 'Đá phạt', en: 'Free kick' },
  'stoppage.FREE_KICK.home': { vi: 'Đá phạt cho đội nhà', en: 'Free kick to the home team' },
  'stoppage.FREE_KICK.away': { vi: 'Đá phạt cho đội khách', en: 'Free kick to the away team' },
  'stoppage.CORNER_KICK.title': { vi: 'Phạt góc', en: 'Corner' },
  'stoppage.CORNER_KICK.home': { vi: 'Phạt góc cho đội nhà', en: 'Corner to the home team' },
  'stoppage.CORNER_KICK.away': { vi: 'Phạt góc cho đội khách', en: 'Corner to the away team' },
  'stoppage.PENALTY.title': { vi: 'Penalty!', en: 'Penalty' },
  'stoppage.PENALTY.home': { vi: 'Phạt đền cho đội nhà', en: 'Penalty to the home team' },
  'stoppage.PENALTY.away': { vi: 'Phạt đền cho đội khách', en: 'Penalty to the away team' },

  // serverLabels.ts: the second line of the offside banner (logic.md 25.39), by the pass the
  // offside player was running onto. {name} is the player, as the engine names him.
  'offside.plain': { vi: '{name} việt vị', en: '{name} is offside' },
  'offside.short': { vi: '{name} việt vị khi nhận đường chuyền ngắn', en: '{name} is offside from a short pass' },
  'offside.one_two': { vi: '{name} việt vị khi nhận bóng ban bật', en: '{name} is offside from a one-two' },
  'offside.one_touch': {
    vi: '{name} việt vị khi nhận đường chuyền một chạm',
    en: '{name} is offside from a first-time pass',
  },
  'offside.over_the_top': {
    vi: '{name} việt vị khi nhận bóng chọc khe qua đầu hậu vệ',
    en: '{name} is offside from a ball over the top',
  },
  'offside.lofted': { vi: '{name} việt vị khi nhận bóng bổng', en: '{name} is offside from a high ball' },
  'offside.long': { vi: '{name} việt vị khi nhận đường chuyền dài', en: '{name} is offside from a long pass' },
  'offside.switch': {
    vi: '{name} việt vị khi nhận đường chuyển cánh',
    en: '{name} is offside from a switch of play',
  },
  'offside.through': { vi: '{name} việt vị khi nhận đường chọc khe', en: '{name} is offside from a through ball' },
  'offside.space': {
    vi: '{name} việt vị khi nhận đường chuyền vào khoảng trống',
    en: '{name} is offside from a pass into space',
  },
  'offside.cross': { vi: '{name} việt vị khi nhận quả tạt', en: '{name} is offside from a cross' },
  'offside.cut_back': { vi: '{name} việt vị khi nhận đường trả ngược', en: '{name} is offside from a cut-back' },
  'offside.back': { vi: '{name} việt vị khi nhận đường chuyền về', en: '{name} is offside from a back pass' },

  // serverLabels.ts: the second line of the foul banner (logic.md 25.9 T9), by how the foul was
  // committed. {offender} and {fouled} are players. The `Alone` forms name the offender only.
  'foul.plain': { vi: '{offender} phạm lỗi với {fouled}', en: '{offender} fouls {fouled}' },
  'foul.plainAlone': { vi: '{offender} phạm lỗi', en: 'Foul by {offender}' },
  'foul.tackle': {
    vi: '{offender} tắc bóng phạm lỗi với {fouled}',
    en: '{offender} fouls {fouled} with a tackle',
  },
  'foul.tackleAlone': { vi: '{offender} tắc bóng phạm lỗi', en: 'Foul by {offender} with a tackle' },
  'foul.slide': {
    vi: '{offender} xoạc bóng phạm lỗi với {fouled}',
    en: '{offender} fouls {fouled} with a sliding tackle',
  },
  'foul.slideAlone': { vi: '{offender} xoạc bóng phạm lỗi', en: 'Foul by {offender} with a sliding tackle' },
  'foul.tactical': {
    vi: '{offender} kéo người {fouled}: phạm lỗi chiến thuật',
    en: '{offender} pulls {fouled} back: a tactical foul',
  },
  'foul.tacticalAlone': { vi: '{offender} kéo người: phạm lỗi chiến thuật', en: 'Tactical foul by {offender}' },
  'foul.looseBall': {
    vi: '{offender} phạm lỗi với {fouled} khi tranh bóng',
    en: '{offender} fouls {fouled} going for a loose ball',
  },
  'foul.firstTouch': {
    vi: '{offender} phạm lỗi với {fouled} ở chạm bóng đầu tiên',
    en: '{offender} fouls {fouled} on the first touch',
  },
  'foul.aerialPush': {
    vi: '{offender} đẩy {fouled} khi tranh chấp trên không',
    en: '{offender} pushes {fouled} in an aerial duel',
  },
  'foul.aerial': {
    vi: '{offender} phạm lỗi với {fouled} khi tranh chấp trên không',
    en: '{offender} fouls {fouled} in an aerial duel',
  },
  /** The foul's line with the card it brought: {line} is one of the sentences above. */
  'foul.withYellow': { vi: '{line}. Thẻ vàng.', en: '{line}. Yellow card.' },
  'foul.withRed': { vi: '{line}. Thẻ đỏ.', en: '{line}. Red card.' },

  // logic.md 25.52: a foul that is played on, given after all, or booked once the ball is dead.
  'advantage.title': { vi: 'Lợi thế!', en: 'Advantage' },
  'advantage.playOn': {
    vi: '{offender} phạm lỗi với {fouled}, trọng tài cho đá tiếp',
    en: '{offender} fouls {fouled}, the referee plays on',
  },
  'advantage.calledBack': { vi: 'Hết lợi thế: {line}', en: 'No advantage: {line}' },
  'advantage.yellowTitle': { vi: 'Thẻ vàng', en: 'Yellow card' },
  'advantage.redTitle': { vi: 'Thẻ đỏ', en: 'Red card' },
  'advantage.lateYellow': {
    vi: '{offender} nhận thẻ vàng vì pha phạm lỗi trước đó',
    en: '{offender} is booked for the earlier foul',
  },
  'advantage.lateRed': {
    vi: '{offender} nhận thẻ đỏ vì pha phạm lỗi trước đó',
    en: '{offender} is sent off for the earlier foul',
  },

  // matchEvents.ts: the title of a line of commentary, by the case id of logic.md section 25.
  'event.B7': { vi: 'Giành bóng', en: 'Ball won' },
  'event.B8': { vi: 'Tranh chấp', en: 'Duel' },
  'event.B9': { vi: 'Tranh bóng', en: 'Loose ball' },
  'event.S11': { vi: 'Chặn cú sút', en: 'Shot blocked' },
  'event.S12': { vi: 'Chặn sút qua vạch', en: 'Shot blocked behind' },
  'event.S13': { vi: 'Chặn và giữ bóng', en: 'Blocked and kept' },
  'event.S15': { vi: 'Đẩy bóng ra biên', en: 'Parried wide' },
  'event.S16': { vi: 'Đẩy bóng qua vạch', en: 'Parried behind' },
  'event.S17': { vi: 'Đẩy bóng trước mặt', en: 'Parried in front' },
  'event.S18': { vi: 'Trúng khung gỗ', en: 'Hit the woodwork' },
  'event.S19': { vi: 'Trúng khung gỗ ra ngoài', en: 'Off the woodwork and out' },
  'event.P2': { vi: 'Chặn đường chuyền', en: 'Pass blocked' },
  'event.P4': { vi: 'Cắt bóng bật ra', en: 'Pass deflected' },
  'event.P5': { vi: 'Chuyền hỏng', en: 'Misplaced pass' },
  'event.P6': { vi: 'Chuyền ra ngoài', en: 'Pass out of play' },
  'event.P7': { vi: 'Đồng đội lấy bóng', en: 'Teammate collects' },
  'event.P10': { vi: 'Khống chế lỗi', en: 'Poor touch' },
  'event.D6': { vi: 'Chạm bóng hỏng', en: 'Poor touch' },
  'event.A2': { vi: 'Đánh đầu nhả bóng', en: 'Header laid off' },
  'event.A3': { vi: 'Đánh đầu phá bóng', en: 'Headed clearance' },
  'event.A4': { vi: 'Đánh đầu ra ngoài', en: 'Headed out of play' },
  'event.A6': { vi: 'Đấm bóng', en: 'Punch' },
  // logic.md 25.21: the aerial duel where a lofted pass comes down.
  'event.AD4': { vi: 'Thắng tranh chấp trên không', en: 'Aerial duel won' },
  'event.AD5': { vi: 'Hậu vệ thắng tranh chấp trên không', en: 'Defender wins the aerial duel' },
  'event.AD7': { vi: 'Tranh chấp trên không, bóng rơi ra', en: 'Aerial duel, ball drops loose' },
  'event.C1': { vi: 'Phá bóng', en: 'Clearance' },
  'event.C2': { vi: 'Phá bóng', en: 'Clearance' },
  'event.C3': { vi: 'Phá bóng', en: 'Clearance' },
  'event.C5': { vi: 'Thủ môn phá bóng', en: 'Keeper clears' },
  'event.C6': { vi: 'Phá bóng', en: 'Clearance' },
  'event.G4': { vi: 'Thủ môn bắt bóng', en: 'Keeper holds' },
  'event.G5': { vi: 'Thủ môn lao ra', en: 'Keeper comes out' },
  'event.T1': { vi: 'Ném biên', en: 'Throw-in' },
  'event.T2': { vi: 'Phát bóng', en: 'Goal kick' },
  /** A carry that ends as case B7: the side that already had the ball keeps it. */
  'event.DRIBBLE_B7': { vi: 'Nhận bóng', en: 'Reception' },

  // matchEvents.ts: the title when the engine names no case, by the event's name in MATCH_EVENT.
  'event.FIRST_HALF_START': { vi: 'Bắt đầu hiệp 1', en: 'Start of first half' },
  'event.FIRST_HALF_STOPPAGE': { vi: 'Bù giờ', en: 'Added time' },
  'event.FIRST_HALF_END': { vi: 'Hết hiệp 1', en: 'End of first half' },
  'event.HALF_TIME_TUNNEL': { vi: 'Vào đường hầm', en: 'Into the tunnel' },
  'event.SECOND_HALF_START': { vi: 'Bắt đầu hiệp 2', en: 'Start of second half' },
  'event.SECOND_HALF_STOPPAGE': { vi: 'Bù giờ', en: 'Added time' },
  'event.MATCH_END': { vi: 'Hết trận', en: 'Full-time' },
  'event.FREE_KICK': { vi: 'Đá phạt', en: 'Free kick' },
  'event.PASS': { vi: 'Chuyền bóng', en: 'Pass' },
  'event.SHOOT': { vi: 'Sút', en: 'Shot' },
  'event.BLOCK': { vi: 'Chặn bóng', en: 'Block' },
  'event.GOALKEEPER_SAVE': { vi: 'Cứu thua', en: 'Save' },
  'event.DRIBBLE': { vi: 'Dẫn bóng', en: 'Carry' },
  'event.INTERCEPTION': { vi: 'Cắt bóng', en: 'Interception' },
  'event.SKILL_USED': { vi: 'Kỹ năng', en: 'Skill' },
  'event.TACKLE': { vi: 'Tắc bóng', en: 'Tackle' },
  'event.SLIDE_TACKLE': { vi: 'Xoạc bóng', en: 'Sliding tackle' },
  'event.OFFSIDE': { vi: 'Việt vị', en: 'Offside' },
  'event.GOAL_RESET': { vi: 'Ăn mừng', en: 'Celebration' },
  'event.FOUL': { vi: 'Phạm lỗi', en: 'Foul' },
  'event.THROW_IN': { vi: 'Ném biên', en: 'Throw-in' },
  'event.CORNER_KICK': { vi: 'Phạt góc', en: 'Corner' },
  'event.GOAL_KICK': { vi: 'Phát bóng', en: 'Goal kick' },
  'event.PENALTY': { vi: 'Phạt đền', en: 'Penalty' },
  'event.GOAL': { vi: 'Bàn thắng', en: 'Goal' },
  /** An event code this app does not know. */
  'event.unknown': { vi: 'Tình huống', en: 'Play' },

  // MatchScreen.tsx: before the first frame, and a team the match has no name for.
  loadingTitle: { vi: 'Đang tải trận đấu…', en: 'Loading match…' },
  noLiveDataTitle: { vi: 'Chưa có dữ liệu trực tiếp', en: 'No live data yet' },
  loadFailedHint: {
    vi: 'Không tải được trận đấu. Kiểm tra kết nối rồi mở lại trận.',
    en: 'Could not load the match. Check your connection and open the match again.',
  },
  waitingKickoffHint: { vi: 'Đang chờ giao bóng…', en: 'Waiting for kick-off…' },
  closeMatch: { vi: 'Đóng trận đấu', en: 'Close match' },
  homeTeam: { vi: 'Đội nhà', en: 'Home team' },
  awayTeam: { vi: 'Đội khách', en: 'Away team' },
  /** The socket that brings the frames is down: the match stands still on screen until it is back. */
  connectionLost: {
    vi: 'Mất kết nối với máy chủ. Đang kết nối lại… Nếu chờ lâu, hãy kiểm tra mạng.',
    en: 'Connection to the server lost. Reconnecting… If this stays, check your connection.',
  },

  // MatchScreen.tsx, MatchControls.tsx: the bar under the pitch.
  'control.barA11y': { vi: 'Điều khiển trận đấu', en: 'Match controls' },
  'control.tactics': { vi: 'Chiến thuật', en: 'Tactics' },
  'control.resume': { vi: 'Tiếp tục', en: 'Resume' },
  'control.resuming': { vi: 'Đang tiếp tục…', en: 'Resuming…' },
  'control.pause': { vi: 'Dừng trận', en: 'Pause match' },
  'control.pausing': { vi: 'Đang dừng…', en: 'Pausing…' },
  'control.restart': { vi: 'Đặt lại trận', en: 'Restart match' },
  'control.restarting': { vi: 'Đang đặt lại…', en: 'Restarting…' },
  restartConfirmTitle: { vi: 'Đặt lại trận?', en: 'Restart match?' },
  restartConfirmMessage: {
    vi: 'Trận đấu sẽ đá lại từ đầu, tỉ số về 0-0.',
    en: 'The match starts again from kick-off and the score goes back to 0-0.',
  },

  // MatchScreen.tsx: the tactics sheet, and the last step of the story dialogue after the match.
  'tactics.title': { vi: 'Chiến thuật trong trận', en: 'In-match tactics' },
  'tactics.hint': {
    vi: 'Thay đổi áp dụng từ nhịp mô phỏng kế tiếp.',
    en: 'Changes apply from the next simulation tick.',
  },
  'tactics.apply': { vi: 'Áp dụng ngay', en: 'Apply now' },
  'tactics.applying': { vi: 'Đang áp dụng…', en: 'Applying…' },
  'tactics.applied': { vi: 'Đã áp dụng từ nhịp mô phỏng kế tiếp.', en: 'Applied from the next simulation tick.' },
  'tactics.loading': { vi: 'Đang tải chiến thuật…', en: 'Loading tactics…' },
  viewResult: { vi: 'Xem kết quả', en: 'View result' },

  // MatchInsights.tsx: the ticker under the pitch and the sheet it opens.
  'insights.openA11y': { vi: 'Mở thống kê và diễn biến', en: 'Open stats and events' },
  'insights.waitingKickoff': { vi: 'Đang chờ giao bóng', en: 'Waiting for kick-off' },
  'insights.open': { vi: 'Thống kê', en: 'Stats' },
  'insights.title': { vi: 'Thống kê và diễn biến', en: 'Stats and events' },
  'insights.tabStats': { vi: 'Thống kê', en: 'Stats' },
  'insights.tabScorers': { vi: 'Ghi bàn', en: 'Scorers' },
  'insights.tabEvents': { vi: 'Diễn biến', en: 'Events' },
  'insights.statsA11y': { vi: 'Thống kê trận đấu', en: 'Match stats' },
  'insights.scorersEmpty': { vi: 'Chưa có bàn thắng.', en: 'No goals yet.' },
  'insights.scorersA11y': { vi: 'Cầu thủ ghi bàn', en: 'Scorers' },
  'insights.scorerGoalsA11y': { vi: '{count} bàn', en: { one: '{count} goal', other: '{count} goals' } },
  'insights.eventsEmpty': {
    vi: 'Diễn biến sẽ hiện ở đây khi trận đấu bắt đầu.',
    en: 'Events appear here once the match starts.',
  },
  'insights.eventsA11y': { vi: 'Diễn biến trận đấu', en: 'Match events' },

  // MatchInsights.tsx: the rows of the statistics.
  'stat.possession': { vi: 'Kiểm soát bóng', en: 'Possession' },
  'stat.shots': { vi: 'Sút', en: 'Shots' },
  'stat.shotsOnTarget': { vi: 'Sút trúng đích', en: 'Shots on target' },
  'stat.passes': { vi: 'Chuyền', en: 'Passes' },
  'stat.passAccuracy': { vi: 'Chuyền chính xác', en: 'Accurate passes' },
  'stat.tackles': { vi: 'Tắc bóng', en: 'Tackles' },
  'stat.fouls': { vi: 'Phạm lỗi', en: 'Fouls' },
  'stat.offsides': { vi: 'Việt vị', en: 'Offsides' },
  'stat.corners': { vi: 'Phạt góc', en: 'Corners' },
  'stat.saves': { vi: 'Cứu thua', en: 'Saves' },

  // MatchResult.tsx: the result panel of a campaign match. The tour and the story bring their own words.
  'result.wonTitle': { vi: 'Chiến thắng', en: 'Win' },
  'result.lostTitle': { vi: 'Chưa qua màn', en: 'Stage not cleared' },
  'result.eyebrow': { vi: 'Kết quả Campaign', en: 'Campaign result' },
  'result.campaignCompleted': {
    vi: 'Đã qua màn. Bạn đã hoàn thành chuỗi Campaign này.',
    en: 'Stage cleared. You have completed this campaign.',
  },
  'result.nextStageUnlocked': {
    vi: 'Đã qua màn {completed}. Màn {unlocked} đã được mở khoá.',
    en: 'Stage {completed} cleared. Stage {unlocked} is unlocked.',
  },
  'result.nextMatchUnlocked': {
    vi: 'Đã qua màn. Trận Campaign tiếp theo đã được mở khoá.',
    en: 'Stage cleared. The next campaign match is unlocked.',
  },
  'result.draw': {
    vi: 'Trận đấu hoà. Bạn cần thắng để qua màn này.',
    en: 'The match was a draw. You need a win to clear this stage.',
  },
  'result.lost': {
    vi: 'Màn này vẫn bị khoá. Điều chỉnh đội hình rồi đá lại.',
    en: 'This stage is still locked. Adjust your lineup and replay.',
  },
  'result.finalScoreA11y': {
    vi: 'Tỉ số chung cuộc: {home} {homeScore}, {away} {awayScore}',
    en: 'Final score: {home} {homeScore}, {away} {awayScore}',
  },
  'result.reward': { vi: 'Phần thưởng', en: 'Reward' },
  'result.continue': { vi: 'Tiếp tục Campaign', en: 'Continue campaign' },
  'result.replay': { vi: 'Đá lại trận', en: 'Replay match' },
  'result.replaying': { vi: 'Đang đặt lại…', en: 'Restarting…' },
  'result.back': { vi: 'Về Campaign', en: 'Back to campaign' },
  'result.experience': { vi: 'Kinh nghiệm', en: 'Experience' },
  'result.levelUps': {
    vi: '{count} cầu thủ lên cấp',
    en: { one: '{count} player levelled up', other: '{count} players levelled up' },
  },
  'result.levelChange': { vi: 'Cấp {before} → {after}', en: 'Level {before} to {after}' },
  'result.attributesGained': {
    vi: '+{count} chỉ số',
    en: { one: '+{count} attribute point', other: '+{count} attribute points' },
  },

  /** Potential points a level-up gave (logic.md 5.8); they are added under Players. */
  'result.pointsGained': {
    vi: '+{count} điểm tiềm năng',
    en: { one: '+{count} potential point', other: '+{count} potential points' },
  },

  // StageResultExtras.tsx: what a tour or story stage adds to the result.
  'result.viewDialogueAgain': { vi: 'Xem lại hội thoại', en: 'View dialogue again' },
  'result.objectivesA11y': { vi: 'Mục tiêu của màn', en: 'Stage objectives' },
  'result.objectiveMet': { vi: 'Đạt', en: 'Met' },
  'result.objectiveNotMet': { vi: 'Chưa đạt', en: 'Not met' },
  'result.objectiveMetA11y': { vi: '{objective}: Đạt', en: '{objective}: Met' },
  'result.objectiveNotMetA11y': { vi: '{objective}: Chưa đạt', en: '{objective}: Not met' },
  'result.countryReward': { vi: 'Thưởng xong quốc gia', en: 'Country completion reward' },
  'result.itemGranted': { vi: 'Nhận vào túi đồ', en: 'Added to inventory' },
  'result.playerJoined': { vi: 'Cầu thủ mới gia nhập', en: 'New player joined' },
  'result.playerDuplicate': {
    vi: 'Đã có một phiên bản của {name}: bản mới vào danh sách chờ.',
    en: 'You already have a version of {name}: the new one goes to the waiting list.',
  },

  // StarIntro.tsx: the opponent's star players before a story match (logic.md 1.8 S12).
  'star.of': { vi: 'Ngôi sao của {team}', en: 'Star player of {team}' },
  'star.next': { vi: 'Ngôi sao tiếp theo', en: 'Next star player' },
  'star.startMatch': { vi: 'Vào trận', en: 'Start match' },
  'star.introFallback': {
    vi: 'Cầu thủ nguy hiểm nhất của {team}. Đừng để cầu thủ này có khoảng trống.',
    en: 'The most dangerous player of {team}. Do not give this player any space.',
  },
  'star.ratingA11y': { vi: 'Chỉ số {rating}', en: 'Overall {rating}' },
  'star.noSkill': { vi: 'Không có skill', en: 'No skill' },

  // PitchOverlays.tsx: what is announced over the pitch.
  /** In place of the name of a skill the app does not know. */
  skill: { vi: 'Kỹ năng', en: 'Skill' },
  skillActivated: { vi: 'Kích hoạt kỹ năng', en: 'Skill activated' },
  goalBanner: { vi: 'Bàn thắng!', en: 'Goal!' },
  // How a goal beat the keeper (logic.md 25.40 GK6, GK7), by the engine's `goalReason`.
  // Each line says what the pitch has just drawn; it stands under the scorer's name.
  'goalReason.high': { vi: 'Vào góc cao, vượt tầm tay thủ môn', en: "Into the top corner, beyond the keeper's reach" },
  'goalReason.chip': { vi: 'Lốp qua đầu thủ môn', en: 'Lobbed over the keeper' },
  'goalReason.wide': { vi: 'Sát cột, ngoài tầm với thủ môn', en: "Inside the post, out of the keeper's reach" },
  'goalReason.power': { vi: 'Sút căng, vượt tầm tay thủ môn', en: "A firm shot that rises past the keeper's hands" },
  'goalReason.wrong_way': { vi: 'Thủ môn đổ sai hướng', en: 'The keeper went the wrong way' },
  kickoff: { vi: 'Giao bóng', en: 'Kick-off' },
  kickoffWhistle: { vi: 'Trọng tài thổi còi', en: 'The referee blows the whistle' },

  // SpeedToggle.tsx, GoalReplay.tsx (logic.md 21.4): how fast the match is played, and a goal shown again.
  'speed.value': { vi: 'x{speed}', en: 'x{speed}' },
  'speed.a11y': {
    vi: 'Tốc độ trận đấu x{speed}. Chạm để đổi sang x{other}',
    en: 'Match speed x{speed}. Tap to change to x{other}',
  },
  goalReplay: { vi: 'Xem lại', en: 'Replay' },

  // PlayLabel.tsx (logic.md 21.4 TD15): a good moment, in a word or two, beside the player.
  'playLabel.chip': { vi: 'Lốp bóng', en: 'Lob' },
  'playLabel.header': { vi: 'Đánh đầu', en: 'Header' },
  'playLabel.slide': { vi: 'Xoạc bóng', en: 'Sliding tackle' },
  'playLabel.one_touch': { vi: 'Một chạm', en: 'First-time' },
  'playLabel.driven': { vi: 'Sút căng', en: 'Driven shot' },
  'playLabel.curl': { vi: 'Cứa lòng', en: 'Curled shot' },
  'playLabel.interception': { vi: 'Cắt bóng', en: 'Interception' },

  // PlayerToken.tsx: what a screen reader says of one player. The facts are joined by commas, in this order.
  'token.homeA11y': {
    vi: '{name}, số {number}, {position}, đội nhà',
    en: '{name}, number {number}, {position}, home team',
  },
  'token.awayA11y': {
    vi: '{name}, số {number}, {position}, đội khách',
    en: '{name}, number {number}, {position}, away team',
  },
  'token.hasBallA11y': { vi: 'đang giữ bóng', en: 'on the ball' },
  'token.staminaA11y': { vi: 'thể lực {percent}%', en: 'stamina {percent}%' },
  'token.rageA11y': { vi: 'nộ {skill} {percent}%', en: '{skill} rage {percent}%' },
  'token.rageUnnamedA11y': { vi: 'nộ kỹ năng {percent}%', en: 'skill rage {percent}%' },
  'token.readyA11y': { vi: 'sẵn sàng {skill}', en: '{skill} ready' },
  'token.readyUnnamedA11y': { vi: 'sẵn sàng kỹ năng', en: 'skill ready' },
  yellowCard: { vi: 'Thẻ vàng', en: 'Yellow card' },
  redCard: { vi: 'Thẻ đỏ', en: 'Red card' },

  // Scoreboard.tsx, MatchPitch.tsx, Ball.tsx: labels only a screen reader says.
  'scoreboard.kitA11y': { vi: 'Áo của {team}', en: '{team} kit' },
  'scoreboard.clockA11y': { vi: 'Thời gian {time}', en: 'Time {time}' },

  // logic.md 25.43: added time, on the scoreboard and on the board over the pitch.
  'addedTime.status': { vi: '{phase}, bù giờ {minutes} phút', en: '{phase}, {minutes} min added' },
  'addedTime.board': { vi: 'Bù giờ {minutes} phút', en: '{minutes} min added' },
  pitchA11y: { vi: 'Sân đấu nhìn từ trên xuống', en: 'The pitch seen from above' },
  ballA11y: { vi: 'Bóng', en: 'Ball' },
  ballAirborneA11y: { vi: 'Bóng đang bay', en: 'Ball in the air' },
});
