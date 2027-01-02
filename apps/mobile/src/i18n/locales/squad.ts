/**
 * Texts of the lineup editor and the pre-match screen: `src/features/squad`
 * and `src/components/LineupPitch.tsx`. Keys are `squad.<key>`.
 *
 * {position} and {role} are position codes (ST, CAM): never translated.
 * {name}, {other} and {team} are names of players and teams.
 */
import { defineLocale } from '../define';

export const squad = defineLocale({
  // Words used on more than one of these screens.
  formation: { vi: 'Sơ đồ', en: 'Formation' },
  starters: { vi: 'Đá chính', en: 'Starters' },
  details: { vi: 'Chi tiết', en: 'Details' },
  detailsOfA11y: { vi: 'Chi tiết {name}', en: 'Details for {name}' },
  /** Stands for a player whose name is not known. */
  playerFallback: { vi: 'Cầu thủ', en: 'Player' },
  /** A slot without a player, on its name plate. */
  empty: { vi: 'Trống', en: 'Empty' },
  tokenEmptyA11y: { vi: '{position}: trống', en: '{position}: empty' },
  tokenUnknownA11y: { vi: '{position}: cầu thủ', en: '{position}: player' },
  /** A token of the pitch whose player has a shirt number (logic.md 6.6 UI6). */
  tokenNumberedA11y: {
    vi: '{position}: {name}, số áo {number}',
    en: '{position}: {name}, shirt number {number}',
  },

  // The squad tab (SquadScreen).
  tabLineup: { vi: 'Đội hình', en: 'Lineup' },
  tabTactics: { vi: 'Chiến thuật', en: 'Tactics' },
  slotA11y: { vi: 'Vị trí {position}: {name}', en: 'Position {position}: {name}' },
  slotNumberedA11y: {
    vi: 'Vị trí {position}: {name}, số áo {number}',
    en: 'Position {position}: {name}, shirt number {number}',
  },
  slotEmptyA11y: { vi: 'Vị trí {position}: trống', en: 'Position {position}: empty' },
  loadFailed: { vi: 'Chưa tải được đội hình', en: 'Could not load the lineup' },
  loading: { vi: 'Đang tải đội hình…', en: 'Loading the lineup…' },
  noPlayersTitle: { vi: 'Chưa có cầu thủ', en: 'No players yet' },
  noPlayersHint: {
    vi: 'Chiêu mộ cầu thủ ở Gacha rồi quay lại xếp đội hình.',
    en: 'Sign players in Gacha, then come back to set the lineup.',
  },
  openGacha: { vi: 'Mở Gacha', en: 'Open Gacha' },
  startersShort: {
    vi: 'Đang có {count}/11 cầu thủ đá chính. Xếp đủ 11 để lưu.',
    en: '{count}/11 starters. Pick all 11 to save.',
  },
  unsavedChanges: { vi: 'Có thay đổi chưa lưu.', en: 'There are unsaved changes.' },
  changeFormationA11y: { vi: 'Sơ đồ {formation}. Đổi sơ đồ', en: 'Formation {formation}. Change formation' },
  autoPick: { vi: 'Tự xếp đội', en: 'Auto-pick' },
  /** The same button where the footer is narrow. */
  autoPickShort: { vi: 'Tự xếp', en: 'Auto-pick' },
  autoPickConfirmTitle: { vi: 'Tự xếp đội?', en: 'Auto-pick the team?' },
  autoPickConfirmMessage: {
    vi: 'Cả 11 vị trí và ghế dự bị được xếp lại bằng những cầu thủ hợp nhất. Đội hình đang xếp sẽ bị thay.',
    en: 'All 11 positions and the bench are filled again with the players who fit best. The lineup you are setting will be replaced.',
  },
  saveLineup: { vi: 'Lưu đội hình', en: 'Save lineup' },
  lineupSaved: { vi: 'Đã lưu đội hình chính.', en: 'Lineup saved.' },
  saveTactics: { vi: 'Lưu chiến thuật', en: 'Save tactics' },
  tacticsSaved: { vi: 'Đã lưu chiến thuật.', en: 'Tactics saved.' },
  backToLineup: { vi: 'Về đội hình', en: 'Back to the lineup' },
  /** On the pitch: how well the eleven fit their positions. */
  harmony: { vi: 'Độ hợp vị trí', en: 'Position fit' },
  powerUnknown: { vi: 'chưa đủ 11 người', en: 'fewer than 11 players' },
  cardLevel: { vi: 'Cấp {level}', en: 'Lv. {level}' },
  /** The bench under the board: what a tap does. */
  tapIntoSlot: { vi: 'Chạm để đưa vào ô {role}', en: 'Tap to put into {role}' },
  benchCardA11y: { vi: '{name}, {position}, OVR {overall}', en: '{name}, {position}, OVR {overall}' },
  dragHint: { vi: 'Giữ rồi kéo để dời ô', en: 'Hold, then drag to move a slot' },

  // Refusals and failures of the editor (lineupRules, useLineupEditor).
  errorNotGoalkeeper: {
    vi: '{name} không phải thủ môn. Vị trí GK chỉ nhận thủ môn.',
    en: '{name} is not a goalkeeper. Only a goalkeeper can play at GK.',
  },
  errorGoalkeeperOutfield: {
    vi: '{name} là thủ môn, chỉ xếp được vào vị trí GK.',
    en: '{name} is a goalkeeper and can only play at GK.',
  },
  errorPositionMismatch: {
    vi: '{name} không hợp với vị trí {position}.',
    en: '{name} does not fit position {position}.',
  },
  /** Two versions of one footballer: {other} is the one already in the lineup. */
  errorSameFootballer: {
    vi: '{name} và {other} là cùng một cầu thủ: chỉ được chọn một phiên bản. Bỏ {other} ra trước.',
    en: '{name} and {other} are the same player: only one version can be picked. Take {other} out first.',
  },
  errorInvalidSlot: {
    vi: 'Vị trí {position} đang có cầu thủ không hợp lệ.',
    en: 'Position {position} holds a player who cannot play there.',
  },
  errorSaveFailed: {
    vi: 'Chưa lưu được đội hình. Kiểm tra mạng rồi thử lại.',
    en: 'Could not save the lineup. Check your connection and try again.',
  },

  // The selected slot, under the pitch (SlotBar).
  slotOptionsA11y: {
    vi: 'Vị trí {position}. Tuỳ chỉnh vai trò và chỗ đứng',
    en: 'Position {position}. Adjust role and spot',
  },
  slotNoPlayer: { vi: 'Chưa có cầu thủ', en: 'No player yet' },
  /** {score} is the player's rating at the position of the slot. */
  ratingAndFit: { vi: '{score} điểm, hợp {fit}%', en: 'Rating {score}, {fit}% fit' },
  pickBelow: { vi: 'Chọn một cầu thủ bên dưới', en: 'Pick a player below' },

  // The list under the pitch (RosterList).
  bench: { vi: 'Dự bị', en: 'Bench' },
  ratingAt: { vi: 'Điểm ở {role}', en: 'Rating at {role}' },
  benchEmpty: {
    vi: 'Chưa có ai trên ghế dự bị. Đưa cầu thủ lên từ đội trẻ.',
    en: 'Nobody is on the bench. Move players up from the youth team.',
  },
  youth: { vi: 'Đội trẻ', en: 'Youth team' },
  youthNote: {
    vi: 'Cầu thủ đội trẻ không vào sân thay người được. Đưa lên dự bị để dùng trong trận.',
    en: 'Youth players cannot come on as substitutes. Move them to the bench to use them in a match.',
  },
  youthEmpty: { vi: 'Đội trẻ chưa có cầu thủ.', en: 'The youth team has no players.' },
  countOf: { vi: '{count}/{limit}', en: '{count}/{limit}' },
  squadTotal: { vi: 'Cả đội {count}/{limit} cầu thủ', en: 'Squad {count}/{limit} players' },
  toBenchA11y: { vi: 'Đưa {name} lên dự bị', en: 'Move {name} up to the bench' },
  toYouthA11y: { vi: 'Đưa {name} xuống đội trẻ', en: 'Move {name} down to the youth team' },
  errorBenchFull: {
    vi: 'Ghế dự bị đã đủ {limit} người. Đưa một người xuống đội trẻ trước.',
    en: 'The bench already has {limit} players. Move one down to the youth team first.',
  },
  tapToSwap: { vi: 'Chạm để đổi chỗ', en: 'Tap to swap places' },
  selectedSlot: { vi: 'Ô đang chọn', en: 'Selected slot' },
  playingAt: { vi: 'Đang đá {position}', en: 'Playing at {position}' },
  playing: { vi: 'Đang đá', en: 'Playing' },
  /** Why a version waits: {name} is the version that holds the place. */
  alreadyPicked: { vi: 'Đã chọn {name}', en: '{name} is picked' },
  overall: { vi: 'Tổng {overall}', en: 'Overall {overall}' },
  fit: { vi: 'hợp {fit}%', en: '{fit}% fit' },
  /** One row, read out: who he is, then how he does at the selected role. */
  rowA11y: {
    vi: '{name}, {position}, tổng {overall}. Ở vị trí {role}: {score} điểm, hợp {fit}%.',
    en: '{name}, {position}, overall {overall}. At {role}: rating {score}, {fit}% fit.',
  },
  rowNumberedA11y: {
    vi: '{name}, số áo {number}, {position}, tổng {overall}. Ở vị trí {role}: {score} điểm, hợp {fit}%.',
    en: '{name}, shirt number {number}, {position}, overall {overall}. At {role}: rating {score}, {fit}% fit.',
  },
  moveToRoleA11y: { vi: 'Đưa vào vị trí {role}', en: 'Put in at {role}' },

  // Everything about one slot (SlotSheet).
  slotTitle: { vi: 'Vị trí {position}', en: 'Position {position}' },
  slotPlayerHint: {
    vi: '{name}: {score} điểm ở {position}, hợp {fit}%.',
    en: '{name}: rating {score} at {position}, {fit}% fit.',
  },
  slotEmptyHint: { vi: 'Chưa có cầu thủ ở ô này.', en: 'No player in this slot yet.' },
  moveToBench: { vi: 'Bỏ ra dự bị', en: 'Move to the bench' },
  role: { vi: 'Vai trò', en: 'Role' },
  roleGoalkeeperNote: { vi: 'Ô thủ môn luôn là GK.', en: 'The goalkeeper slot is always GK.' },
  roleZoneManyNote: {
    vi: 'Vùng sân này cho phép các vai trò trên. Dời ô sang vùng khác thì vai trò đổi theo.',
    en: 'This zone of the pitch allows the roles above. Move the slot to another zone and the role changes with it.',
  },
  roleZoneOneNote: {
    vi: 'Vùng sân này chỉ có một vai trò. Dời ô sang vùng khác để đổi vai trò.',
    en: 'This zone of the pitch has one role only. Move the slot to another zone to change the role.',
  },
  spot: { vi: 'Chỗ đứng', en: 'Spot' },
  spotAcross: { vi: 'Ngang (X)', en: 'Across (X)' },
  spotAlong: { vi: 'Dọc (Y)', en: 'Up and down (Y)' },
  moveLeftA11y: { vi: 'Dời sang trái', en: 'Move left' },
  moveRightA11y: { vi: 'Dời sang phải', en: 'Move right' },
  moveUpA11y: { vi: 'Dời lên phía khung thành đối phương', en: "Move up, towards the opponent's goal" },
  moveDownA11y: { vi: 'Dời xuống phía khung thành nhà', en: 'Move down, towards your own goal' },
  spotRangeNote: {
    vi: 'Từ {min} đến {max} trên mỗi chiều. Trên sân, giữ một ô rồi kéo để dời nhanh.',
    en: 'From {min} to {max} each way. On the pitch, hold a slot, then drag to move it quickly.',
  },
  resetSlot: { vi: 'Đặt lại vị trí', en: 'Reset position' },
  resetSlotHint: {
    vi: 'Đưa ô này về chỗ và vai trò mặc định của sơ đồ.',
    en: "Puts this slot back to the formation's default spot and role.",
  },

  // Choosing a formation (FormationSheet).
  formationHint: {
    vi: 'Đổi sơ đồ đưa mọi ô về chỗ mặc định. Cầu thủ đang đá chính được xếp vào ô hợp nhất.',
    en: 'Changing the formation puts every slot back to its default spot. Your starters go into the slots that fit them best.',
  },
  formationListA11y: { vi: 'Sơ đồ chiến thuật', en: 'Formations' },
  /** "4-3-3" in words. The English avoids nouns that change with the number. */
  formationShape: {
    vi: '{defenders} hậu vệ, {midfielders} tiền vệ, {forwards} tiền đạo',
    en: '{defenders} at the back, {midfielders} in midfield, {forwards} up front',
  },

  // Before a match (PreMatchScreen, opponent).
  preMatchTitle: { vi: 'Trước trận', en: 'Pre-match' },
  preMatchHint: {
    vi: 'Kiểm tra đội hình ra sân trước khi bắt đầu trận.',
    en: 'Check your starting lineup before you start the match.',
  },
  noMatchTitle: { vi: 'Chưa chọn trận đấu', en: 'No match chosen' },
  noMatchHint: {
    vi: 'Mở Story, Du đấu hoặc Đấu giải rồi chọn một trận để bắt đầu.',
    en: 'Open Story, Tour or League, then choose a match to start.',
  },
  goHome: { vi: 'Về sảnh', en: 'Back to Home' },
  against: { vi: 'Gặp {team}', en: 'Against {team}' },
  readyTitle: { vi: 'Sẵn sàng ra sân', en: 'Ready to play' },
  opponentStrength: { vi: 'Sức mạnh {strength}', en: 'Strength {strength}' },
  opponentBossStrength: { vi: 'Đội trùm, sức mạnh {strength}', en: 'Boss team, strength {strength}' },
  opponentOverall: { vi: 'OVR {overall}', en: 'OVR {overall}' },
  /** A league match can be away: the two clubs by their side. */
  venue: { vi: 'Sân nhà: {home}. Sân khách: {away}.', en: 'Home: {home}. Away: {away}.' },
  /** Where the match belongs. The numbers start at 1. */
  contextStory: { vi: 'Story chương {chapter}, màn {stage}', en: 'Story chapter {chapter}, stage {stage}' },
  contextTour: { vi: 'Du đấu {country}, đội {index}/{total}', en: 'Tour {country}, team {index}/{total}' },
  contextLeague: {
    vi: 'Đấu giải {division}, vòng {round}/{rounds}',
    en: 'League, {division}, round {round} of {rounds}',
  },
  contextCampaign: { vi: 'Chiến dịch, trận {level}', en: 'Campaign, match {level}' },
  savedLineupNote: {
    vi: 'Trận đấu dùng đúng các cầu thủ và vị trí đã lưu.',
    en: 'The match uses exactly the players and positions you saved.',
  },
  savedStartersShort: {
    vi: 'Mới lưu {count}/11 cầu thủ đá chính. Lưu đủ 11 cầu thủ đá chính để bắt đầu trận.',
    en: 'Only {count}/11 starters are saved. Save all 11 starters to start the match.',
  },
  setLineup: { vi: 'Xếp đội hình', en: 'Set the lineup' },
  startMatch: { vi: 'Bắt đầu trận', en: 'Start match' },
  savedLoadFailed: { vi: 'Chưa tải được đội hình đã lưu', en: 'Could not load the saved lineup' },
  savedLoading: { vi: 'Đang tải đội hình đã lưu…', en: 'Loading the saved lineup…' },
  /** A refresh failed while an earlier copy is on screen: the server's message, then this. */
  savedStale: {
    vi: '{message} Đang hiện đội hình đã tải trước đó.',
    en: '{message} Showing the lineup loaded earlier.',
  },
  startingLineup: { vi: 'Đội hình xuất phát', en: 'Starting lineup' },
  sheetRowNumberedA11y: {
    vi: '{position}: {name}, số áo {number}',
    en: '{position}: {name}, shirt number {number}',
  },
  sheetRowUnsetA11y: { vi: '{position}: chưa xếp', en: '{position}: not picked' },
  openProfileA11y: { vi: 'Mở hồ sơ cầu thủ', en: 'Open the player profile' },
  notPicked: { vi: 'Chưa xếp', en: 'Not picked' },
});
