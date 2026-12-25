/** Texts of the leaderboard screen: `src/features/leaderboard`. Keys are `leaderboard.<key>`. */
import { defineLocale } from '../define';

export const leaderboard = defineLocale({
  title: { vi: 'Bảng xếp hạng', en: 'Leaderboard' },
  hint: {
    vi: '10 đội có OVR trung bình của đội hình chính cao nhất.',
    en: 'The 10 clubs whose starting lineup has the highest average OVR.',
  },
  loading: { vi: 'Đang tải bảng xếp hạng…', en: 'Loading the leaderboard…' },
  loadFailed: { vi: 'Chưa tải được bảng xếp hạng', en: 'Could not load the leaderboard' },
  emptyTitle: { vi: 'Chưa có đội nào', en: 'No clubs yet' },
  emptyHint: {
    vi: 'Đội nào lưu đủ 11 cầu thủ đá chính sẽ có tên ở đây.',
    en: 'A club appears here once it saves 11 starters.',
  },
  myRank: { vi: 'Đội của bạn hạng {rank}/{total}', en: 'Your club is ranked {rank} of {total}' },
  myOverall: { vi: 'OVR đội hình chính: {overall}', en: 'Starting lineup OVR: {overall}' },
  noRank: { vi: 'Đội của bạn chưa có hạng', en: 'Your club is not ranked yet' },
  noRankHint: {
    vi: 'Lưu đủ 11 cầu thủ đá chính để được xếp hạng.',
    en: 'Save 11 starters to be ranked.',
  },
  coachAndFormation: { vi: 'HLV {name}, sơ đồ {formation}', en: 'Coach {name}, {formation}' },
  formationOnly: { vi: 'Sơ đồ {formation}', en: 'Formation {formation}' },
  yours: { vi: 'Đội của bạn', en: 'Your club' },
  rowA11y: { vi: 'Hạng {rank}: {team}, OVR {overall}', en: 'Rank {rank}: {team}, OVR {overall}' },
  rowHintA11y: { vi: 'Xem đội hình chính', en: 'See the starting lineup' },
  sheetHint: {
    vi: 'Hạng {rank}, sơ đồ {formation}, OVR {overall}',
    en: 'Rank {rank}, formation {formation}, OVR {overall}',
  },
  playerA11y: { vi: '{position}: {name}, OVR {overall}', en: '{position}: {name}, OVR {overall}' },
});
