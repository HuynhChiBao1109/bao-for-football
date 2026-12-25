/**
 * Texts of the football league (logic.md 1.11): `src/features/modes/LeagueScreen.tsx`,
 * `src/features/modes/league` and `src/match/LeagueResult.tsx`. Keys are `league.<key>`.
 *
 * In Vietnamese "Hạng 5" is a division; a place in the table is "đứng thứ 3", so the
 * two never read alike. Names of clubs and players come from the server.
 */
import { defineLocale } from '../define';

export const league = defineLocale({
  title: { vi: 'Đấu giải', en: 'League' },
  /** By the number of the division: 6 is the lowest, 0 the highest. */
  'division.0': { vi: 'Cấp cao', en: 'Elite Division' },
  'division.1': { vi: 'Hạng 1', en: 'Division 1' },
  'division.2': { vi: 'Hạng 2', en: 'Division 2' },
  'division.3': { vi: 'Hạng 3', en: 'Division 3' },
  'division.4': { vi: 'Hạng 4', en: 'Division 4' },
  'division.5': { vi: 'Hạng 5', en: 'Division 5' },
  'division.6': { vi: 'Hạng 6', en: 'Division 6' },
  seasonLine: { vi: '{division}, mùa {number}', en: '{division}, season {number}' },
  loading: { vi: 'Đang tải giải đấu…', en: 'Loading the league…' },
  loadFailed: { vi: 'Chưa tải được giải đấu', en: 'Could not load the league' },
  refreshFailed: {
    vi: 'Chưa cập nhật được giải đấu, đây là dữ liệu lần tải trước. {message}',
    en: 'Could not refresh the league, this is from the last load. {message}',
  },

  // Before the first season.
  introHint: { vi: '7 hạng đấu, mỗi hạng 20 đội.', en: 'Seven divisions of 20 clubs each.' },
  introTitle: { vi: 'Bắt đầu từ {division}', en: 'Start in {division}' },
  introRounds: {
    vi: '20 đội, 38 vòng. Gặp mỗi đội một trận sân nhà và một trận sân khách.',
    en: '20 clubs, 38 rounds. You meet each club once at home and once away.',
  },
  introPoints: {
    vi: 'Thắng được 3 điểm, hoà 1 điểm, thua 0 điểm.',
    en: 'A win is worth 3 points, a draw 1, a defeat 0.',
  },
  introPromotion: {
    vi: 'Hết mùa, đội đứng đầu lên một hạng, đội đứng cuối xuống một hạng. Cao nhất là Cấp cao.',
    en: 'After the season the first club goes up a division and the last goes down. The Elite Division is the highest.',
  },
  introOnce: {
    vi: 'Mỗi trận chỉ đá một lần, kết quả nào cũng được tính.',
    en: 'Each match is played once, and every result counts.',
  },
  join: { vi: 'Tham gia giải', en: 'Join the league' },

  // The next match: the cyan panel.
  against: { vi: 'Gặp {team}', en: 'Against {team}' },
  roundHome: { vi: 'Vòng {round}/{rounds}, đá sân nhà', en: 'Round {round} of {rounds}, at home' },
  roundAway: { vi: 'Vòng {round}/{rounds}, đá sân khách', en: 'Round {round} of {rounds}, away' },
  opponentOverallAndRank: { vi: 'OVR {overall}, đang đứng thứ {rank}', en: 'OVR {overall}, currently in position {rank}' },
  opponentOverall: { vi: 'OVR {overall}', en: 'OVR {overall}' },
  opponentRank: { vi: 'Đang đứng thứ {rank}', en: 'Currently in position {rank}' },
  matchLeftOpen: { vi: 'Trận này đang đá dở.', en: 'This match is not finished yet.' },
  startMatch: { vi: 'Bắt đầu trận', en: 'Start match' },
  resumeMatch: { vi: 'Đá tiếp', en: 'Resume match' },

  // The end of a season.
  'outcomeTitle.promoted': { vi: 'Lên {division}', en: 'Promoted to {division}' },
  'outcomeTitle.relegated': { vi: 'Xuống {division}', en: 'Relegated to {division}' },
  'outcomeTitle.champion': { vi: 'Vô địch {division}', en: '{division} champions' },
  'outcomeTitle.stayed': { vi: 'Ở lại {division}', en: 'Staying in {division}' },
  'outcome.promoted': { vi: 'Lên hạng', en: 'Promoted' },
  'outcome.relegated': { vi: 'Xuống hạng', en: 'Relegated' },
  'outcome.champion': { vi: 'Vô địch', en: 'Champions' },
  'outcome.stayed': { vi: 'Ở lại', en: 'Stayed' },
  seasonOver: {
    vi: 'Mùa {number} đã kết thúc. Đội của bạn đứng thứ {rank} với {points} điểm.',
    en: 'Season {number} is over. Your club finished in position {rank} with {points} points.',
  },
  startSeason: { vi: 'Vào mùa {number}', en: 'Start season {number}' },

  // The four views. Four fit beside each other on the narrowest phone: keep them this short.
  tabTable: { vi: 'Bảng', en: 'Table' },
  tabSchedule: { vi: 'Lịch', en: 'Fixtures' },
  tabGoals: { vi: 'Ghi bàn', en: 'Goals' },
  tabAssists: { vi: 'Kiến tạo', en: 'Assists' },

  // The table. The heads of the columns are initials.
  placePromoted: { vi: 'Đội đứng đầu lên {division}.', en: 'The first club is promoted to {division}.' },
  placeChampion: { vi: 'Đội đứng đầu là nhà vô địch.', en: 'The first club is the champion.' },
  placeRelegated: { vi: 'Đội đứng cuối xuống {division}.', en: 'The last club is relegated to {division}.' },
  noRelegation: {
    vi: 'Đây là hạng thấp nhất, không có đội xuống hạng.',
    en: 'This is the lowest division: no club is relegated.',
  },
  columnClub: { vi: 'Đội', en: 'Club' },
  columnPlayed: { vi: 'Tr', en: 'P' },
  columnWon: { vi: 'T', en: 'W' },
  columnDrawn: { vi: 'H', en: 'D' },
  columnLost: { vi: 'B', en: 'L' },
  columnDifference: { vi: 'HS', en: 'GD' },
  columnPoints: { vi: 'Đ', en: 'Pts' },
  columnsNote: {
    vi: 'Tr: số trận. T, H, B: thắng, hoà, thua. HS: hiệu số. Đ: điểm.',
    en: 'P: played. W, D, L: won, drawn, lost. GD: goal difference. Pts: points.',
  },
  tieNote: {
    vi: 'Bằng điểm thì xét hiệu số, số bàn thắng, rồi kết quả đối đầu.',
    en: 'Level on points: goal difference first, then goals scored, then the matches between the clubs.',
  },
  tableRowA11y: {
    vi: 'Thứ {rank}: {team}. {played} trận, {won} thắng, {drawn} hoà, {lost} thua, hiệu số {difference}, {points} điểm',
    en: 'Position {rank}: {team}. Played {played}, won {won}, drawn {drawn}, lost {lost}, goal difference {difference}, {points} points',
  },
  tableRowHintA11y: { vi: 'Xem thông tin đội', en: 'See the club' },
  yours: { vi: 'Đội của bạn', en: 'Your club' },

  // One club of the table, opened from its row.
  clubHint: { vi: 'Đứng thứ {rank} với {points} điểm', en: 'Position {rank} with {points} points' },
  clubRecord: { vi: 'Thắng, hoà, thua', en: 'Won, drawn, lost' },
  clubGoals: { vi: 'Bàn thắng, bàn thua', en: 'Goals for, goals against' },
  clubOverall: { vi: 'OVR đội hình chính', en: 'Starting lineup OVR' },
  clubForm: { vi: 'Phong độ, trận mới nhất ở cuối', en: 'Form, latest match last' },
  clubMeetings: { vi: 'Hai trận với đội của bạn', en: 'The two matches with your club' },
  meetingHome: { vi: 'Vòng {round}, bạn đá sân nhà', en: 'Round {round}, you are at home' },
  meetingAway: { vi: 'Vòng {round}, bạn đá sân khách', en: 'Round {round}, you are away' },
  notPlayed: { vi: 'Chưa đá', en: 'Not played' },
  /** One letter for one result. */
  'form.win': { vi: 'T', en: 'W' },
  'form.draw': { vi: 'H', en: 'D' },
  'form.loss': { vi: 'B', en: 'L' },
  'resultName.win': { vi: 'Thắng', en: 'Win' },
  'resultName.draw': { vi: 'Hoà', en: 'Draw' },
  'resultName.loss': { vi: 'Thua', en: 'Defeat' },

  // The schedule, one round at a time.
  round: { vi: 'Vòng {round}/{rounds}', en: 'Round {round} of {rounds}' },
  previousRoundA11y: { vi: 'Vòng trước', en: 'Previous round' },
  nextRoundA11y: { vi: 'Vòng sau', en: 'Next round' },
  pickRoundA11y: { vi: 'Xem cả lịch của đội bạn và chọn vòng', en: "See your club's fixtures and pick a round" },
  scheduleNote: { vi: 'Đội viết trên đá sân nhà.', en: 'The club written first plays at home.' },
  roundLoading: { vi: 'Đang tải vòng đấu…', en: 'Loading the round…' },
  roundLoadFailed: { vi: 'Chưa tải được vòng đấu', en: 'Could not load the round' },
  roundEmpty: { vi: 'Vòng này chưa có trận nào', en: 'No matches in this round' },
  roundEmptyHint: { vi: 'Tải lại, hoặc chọn một vòng khác.', en: 'Reload, or pick another round.' },
  fixtureScheduledA11y: { vi: '{home} đá sân nhà với {away}, chưa đá', en: '{home} at home to {away}, not played yet' },
  fixtureLiveA11y: {
    vi: '{home} đá sân nhà với {away}, đang đá dở',
    en: '{home} at home to {away}, not finished yet',
  },
  fixtureFinishedA11y: { vi: '{home} {homeScore}, {away} {awayScore}', en: '{home} {homeScore}, {away} {awayScore}' },
  goal: { vi: "{minute}' {name}", en: "{minute}' {name}" },
  goalAssisted: { vi: "{minute}' {name}, kiến tạo {assist}", en: "{minute}' {name}, assist {assist}" },
  ownScheduleTitle: { vi: 'Lịch của đội bạn', en: "Your club's fixtures" },
  ownScheduleHint: { vi: 'Chọn một vòng để xem cả 10 trận.', en: 'Pick a round to see all 10 matches.' },
  home: { vi: 'Sân nhà', en: 'Home' },
  away: { vi: 'Sân khách', en: 'Away' },
  ownFixtureA11y: { vi: 'Vòng {round}: {team}, {venue}, {status}', en: 'Round {round}: {team}, {venue}, {status}' },
  scheduled: { vi: 'chưa đá', en: 'not played yet' },
  live: { vi: 'Đang đá dở', en: 'Not finished' },

  // The players of the season.
  goalsTitle: { vi: 'Ghi bàn nhiều nhất', en: 'Top scorers' },
  assistsTitle: { vi: 'Kiến tạo nhiều nhất', en: 'Most assists' },
  goalsEmpty: { vi: 'Chưa có bàn thắng nào', en: 'No goals yet' },
  assistsEmpty: { vi: 'Chưa có kiến tạo nào', en: 'No assists yet' },
  playersEmptyHint: {
    vi: 'Danh sách có sau khi vòng 1 đá xong.',
    en: 'The list starts once round 1 has been played.',
  },
  goalsCount: { vi: '{count} bàn', en: { one: '{count} goal', other: '{count} goals' } },
  assistsCount: { vi: '{count} kiến tạo', en: { one: '{count} assist', other: '{count} assists' } },
  playerRowA11y: { vi: 'Thứ {rank}: {name}, {club}, {figure}', en: 'Position {rank}: {name}, {club}, {figure}' },

  // Past seasons.
  historyTitle: { vi: 'Các mùa trước', en: 'Past seasons' },
  historyLine: { vi: 'Đứng thứ {rank}, {points} điểm', en: 'Position {rank}, {points} points' },

  // The result panel after a league match.
  'result.title.win': { vi: 'Chiến thắng', en: 'Win' },
  'result.title.draw': { vi: 'Hoà', en: 'Draw' },
  'result.title.loss': { vi: 'Thua', en: 'Defeat' },
  'result.where': { vi: 'Đấu giải {division}, vòng {round}/{rounds}', en: 'League, {division}, round {round} of {rounds}' },
  'result.pending': {
    vi: 'Kết quả của cả vòng đang được cập nhật. Điểm và thứ hạng mới có ở màn Đấu giải.',
    en: 'The results of the round are being updated. See your points and position in League.',
  },
  'result.pointsGained': { vi: 'Điểm trận này', en: 'Points from this match' },
  'result.points': { vi: 'Tổng điểm', en: 'Total points' },
  'result.rank': { vi: 'Thứ hạng', en: 'Position' },
  'result.rankUp': { vi: 'Tăng {count} bậc', en: { one: 'Up {count} place', other: 'Up {count} places' } },
  'result.rankDown': { vi: 'Tụt {count} bậc', en: { one: 'Down {count} place', other: 'Down {count} places' } },
  'result.rankSame': { vi: 'Giữ nguyên', en: 'Unchanged' },
  'result.seasonOver': {
    vi: 'Mùa {number} đã kết thúc. Mở Đấu giải để vào mùa mới.',
    en: 'Season {number} is over. Open League to start a new season.',
  },
  'result.continue': { vi: 'Về Đấu giải', en: 'Back to League' },
});
