/**
 * Texts of the club home and the daily login: `src/features/hub`.
 * Keys are `hub.<key>`.
 *
 * "Story" and "PvP" are names of game modes: the same word in both languages,
 * written in the screen itself.
 */
import { defineLocale } from '../define';

export const hub = defineLocale({
  // The club's own lines at the top.
  crestA11y: { vi: 'Logo {team}', en: '{team} crest' },
  coachLine: { vi: 'HLV {name}', en: 'Coach {name}' },
  openSettings: { vi: 'Mở cài đặt', en: 'Open settings' },
  budget: { vi: 'Ngân sách', en: 'Budget' },
  rankPoints: { vi: 'Điểm hạng', en: 'Rank points' },

  // Signing out.
  signOutTitle: { vi: 'Đăng xuất khỏi {brand}?', en: 'Sign out of {brand}?' },
  signOutMessage: {
    vi: 'Đội bóng và tiến trình của bạn vẫn được giữ trên máy chủ.',
    en: 'Your team and your progress stay saved on the server.',
  },
  signOutStay: { vi: 'Ở lại', en: 'Stay' },

  // The home picture: side buttons, the gacha poster and the strength of the starting XI.
  railDaily: { vi: 'Quà', en: 'Gifts' },
  railLeaderboard: { vi: 'Xếp hạng', en: 'Ranking' },
  railKit: { vi: 'Áo đấu', en: 'Kit' },
  railShop: { vi: 'Cửa hàng', en: 'Shop' },
  railWaiting: { vi: '{name}. Có quà đang chờ', en: '{name}. A reward is waiting' },
  bannerA11y: { vi: 'Quay thẻ: {name}. {expiry}', en: 'Gacha: {name}. {expiry}' },
  bannerUntil: { vi: 'Tới {date}', en: 'Until {date}' },
  teamPower: { vi: 'Sức mạnh đội', en: 'Team strength' },
  nextMatch: { vi: 'Trận kế tiếp', en: 'Next match' },

  // The next match: the blue card (HubScreen.tsx, nextFixture.ts).
  fixtureLoading: { vi: 'Đang xem lịch thi đấu…', en: 'Checking the fixtures…' },
  fixtureNoneTitle: { vi: 'Hết trận chờ', en: 'No match waiting' },
  /** The line above the title: where the match belongs. `Retry`: the stage or team has to be played again. */
  'fixture.storyChapter': { vi: 'Story, chương {chapter}', en: 'Story, chapter {chapter}' },
  'fixture.storyStage': {
    vi: 'Story, chương {chapter}, màn {stage}',
    en: 'Story, chapter {chapter}, stage {stage}',
  },
  'fixture.storyStageRetry': {
    vi: 'Story, chương {chapter}, màn {stage}, cần đá lại',
    en: 'Story, chapter {chapter}, stage {stage}, replay needed',
  },
  'fixture.tour': { vi: 'Du đấu', en: 'Tour' },
  'fixture.tourCountry': { vi: 'Du đấu, {country}', en: 'Tour, {country}' },
  'fixture.tourCountryRetry': {
    vi: 'Du đấu, {country}, cần đá lại',
    en: 'Tour, {country}, replay needed',
  },
  /** The line under the title: who is waiting. */
  fixtureAgainstStrength: { vi: 'Gặp {team}, sức mạnh {strength}', en: 'Against {team}, strength {strength}' },
  fixtureAgainst: { vi: 'Gặp {team}', en: 'Against {team}' },
  fixtureStrength: { vi: 'sức mạnh {strength}', en: 'Strength {strength}' },
  /** The button of the panel. */
  'fixtureAction.openStory': { vi: 'Mở Story', en: 'Open Story' },
  'fixtureAction.startChapter': { vi: 'Bắt đầu chương', en: 'Start chapter' },
  'fixtureAction.openTour': { vi: 'Mở Du đấu', en: 'Open Tour' },
  'fixtureAction.startTour': { vi: 'Bắt đầu du đấu', en: 'Start Tour' },
  'fixtureAction.replay': { vi: 'Đá lại', en: 'Replay' },
  'fixtureAction.startMatch': { vi: 'Vào trận', en: 'Start match' },

  // The rows under the panel: a name, then where the player stands in it.
  modeDaily: { vi: 'Điểm danh', en: 'Daily login' },
  modeTour: { vi: 'Du đấu', en: 'Tour' },
  modeKit: { vi: 'Áo đấu', en: 'Kit' },
  comingSoon: { vi: 'Sắp ra mắt', en: 'Coming soon' },
  storyNoChapters: { vi: 'Chưa có chương nào', en: 'No chapters yet' },
  storyAllCleared: { vi: 'Đã qua hết các chương', en: 'All chapters cleared' },
  storyChapterProgress: {
    vi: 'Chương {chapter}, {cleared}/{total} màn',
    en: 'Chapter {chapter}, {cleared}/{total} stages',
  },
  storyChapter: { vi: 'Chương {chapter}', en: 'Chapter {chapter}' },
  tourNoCountries: { vi: 'Chưa có nước nào', en: 'No countries yet' },
  tourCountriesWon: { vi: 'Đã thắng {done}/{total} nước', en: '{done}/{total} countries won' },
  tourCountryProgress: { vi: '{country}, {cleared}/{total} đội', en: '{country}, {cleared}/{total} teams' },
  tourCountryNotPlayed: { vi: '{country}, chưa đá', en: '{country}, not played yet' },
  leagueNotJoined: { vi: 'Chưa tham gia', en: 'Not joined yet' },
  leagueRank: { vi: '{division}, đứng thứ {rank}', en: '{division}, position {rank}' },
  leagueRound: { vi: '{division}, vòng {round}/{rounds}', en: '{division}, round {round}/{rounds}' },
  leagueSeasonOver: { vi: '{division}, xong mùa {number}', en: '{division}, season {number} over' },
  dailyAllClaimed: { vi: 'Đã nhận đủ 7 ngày', en: 'All 7 days claimed' },

  // The daily login sheet (DailyLoginSheet.tsx).
  dailyTitle: { vi: 'Điểm danh 7 ngày', en: 'Daily login, 7 days' },
  dailyHintAll: { vi: 'Bạn đã nhận đủ quà của 7 ngày.', en: 'You have claimed the rewards of all 7 days.' },
  dailyHintWaiting: {
    vi: 'Quà ngày {day} đang chờ. Đã nhận {claimed}/7 ngày.',
    en: 'Your day {day} reward is waiting. {claimed}/7 days claimed.',
  },
  dailyHintTomorrow: {
    vi: 'Đã nhận {claimed}/7 ngày. Quay lại vào ngày mai, tính theo giờ Việt Nam.',
    en: '{claimed}/7 days claimed. Come back tomorrow, by Vietnam time.',
  },
  dailyLoading: { vi: 'Đang xem chuỗi điểm danh…', en: 'Checking your daily login…' },
  dailyClaim: { vi: 'Nhận quà', en: 'Claim reward' },
  dailyClaimDay: { vi: 'Nhận quà ngày {day}', en: 'Claim day {day} reward' },
  dailyClaimedToday: { vi: 'Hôm nay đã nhận', en: 'Claimed today' },
  dailyClaimedNotice: { vi: 'Đã nhận quà ngày {day}: {reward}.', en: 'Day {day} reward claimed: {reward}.' },
  dailyClaimedNoticeOwned: {
    vi: 'Đã nhận quà ngày {day}: {reward} (cầu thủ đã có trong đội).',
    en: 'Day {day} reward claimed: {reward} (this player is already in your team).',
  },
  // One day of the seven.
  dailyToday: { vi: 'Hôm nay', en: 'Today' },
  dailyPlayerDetail: { vi: 'Cầu thủ mùa thẻ thường, {position}', en: 'Normal-season player, {position}' },
  dailySpecialPlayerDetail: { vi: 'Cầu thủ đặc biệt, {position}', en: 'Special player, {position}' },
  dailyMoneyDetail: { vi: 'Tiền thưởng', en: 'Prize money' },
  dailyMillion: { vi: '{amount} triệu', en: '{amount} million' },
  'dailyDayA11y.claimed': { vi: 'Ngày {day}: {reward}. Đã nhận', en: 'Day {day}: {reward}. Claimed' },
  'dailyDayA11y.claimable': {
    vi: 'Ngày {day}: {reward}. Nhận được hôm nay',
    en: 'Day {day}: {reward}. Can be claimed today',
  },
  'dailyDayA11y.locked': { vi: 'Ngày {day}: {reward}. Chưa mở', en: 'Day {day}: {reward}. Locked' },
});
