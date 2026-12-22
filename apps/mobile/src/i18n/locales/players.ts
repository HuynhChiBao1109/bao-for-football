/**
 * Texts of the roster and the player card: `src/features/players`,
 * `src/components/PlayerStyleBadge.tsx` and `src/components/ShirtNumber.tsx`.
 * Keys are `players.<key>`.
 *
 * Families: `roster.*` the list of players, `detail.*` the profile screen,
 * `level.*` the level bar, `radar.*` the chart, `allocate.*` the add-points
 * sheet, `shirt.*` the shirt number, `style.*` the player style.
 * Names of attributes, attribute groups and feet are in `stats.ts`.
 */
import { defineLocale } from '../define';

export const players = defineLocale({
  // The roster (RosterScreen.tsx).
  'roster.title': { vi: 'Cầu thủ', en: 'Players' },
  'roster.hint': {
    vi: 'Chạm một cầu thủ để xem hồ sơ, chỉ số và dùng thẻ huấn luyện.',
    en: 'Tap a player to see their profile and attributes, and to use training cards.',
  },
  'roster.reload': { vi: 'Tải lại danh sách cầu thủ', en: 'Reload the player list' },
  'roster.loading': { vi: 'Đang tải danh sách cầu thủ…', en: 'Loading the player list…' },
  'roster.loadFailed': { vi: 'Chưa tải được danh sách cầu thủ', en: 'Could not load the player list' },
  'roster.emptyTitle': { vi: 'Bạn chưa có cầu thủ nào', en: 'You have no players yet' },
  'roster.emptyHint': {
    vi: 'Quay một banner ở Gacha để chiêu mộ cầu thủ đầu tiên.',
    en: 'Spin a banner in Gacha to sign your first player.',
  },
  'roster.openGacha': { vi: 'Mở Gacha', en: 'Open Gacha' },
  /** `message` is the server's own error text. */
  'roster.stale': {
    vi: '{message} Đang hiện danh sách cũ, bấm nút tải lại ở trên.',
    en: '{message} Showing the old list. Tap the reload button above.',
  },
  'roster.count': { vi: '{count} cầu thủ', en: { one: '{count} player', other: '{count} players' } },
  /** Head of the narrow column of overall figures. */
  'roster.overallColumn': { vi: 'Tổng', en: 'OVR' },
  /** Under the position code, in a column 46 points wide. */
  'roster.rowLevel': { vi: 'Cấp {level}', en: 'Lv {level}' },
  'roster.rowPoints': {
    vi: '{count} điểm chưa cộng',
    en: { one: '{count} point to add', other: '{count} points to add' },
  },
  'roster.rowA11y': {
    vi: '{name}, {position}, tổng chỉ số {total}, cấp {level}',
    en: '{name}, {position}, overall {total}, level {level}',
  },
  'roster.rowNumberedA11y': {
    vi: '{name}, số áo {number}, {position}, tổng chỉ số {total}, cấp {level}',
    en: '{name}, shirt number {number}, {position}, overall {total}, level {level}',
  },
  /** `row` is one of the two texts above. */
  'roster.rowPointsA11y': {
    vi: '{row}, {count} điểm chưa dùng',
    en: { one: '{row}, {count} unused point', other: '{row}, {count} unused points' },
  },
  'roster.rowHintA11y': { vi: 'Mở hồ sơ cầu thủ', en: 'Opens the player profile' },

  // The player profile (PlayerDetailScreen.tsx).
  'detail.title': { vi: 'Hồ sơ cầu thủ', en: 'Player profile' },
  'detail.loading': { vi: 'Đang tải thông tin cầu thủ…', en: 'Loading the player…' },
  'detail.loadFailed': { vi: 'Chưa tải được cầu thủ', en: 'Could not load the player' },
  'detail.notFoundTitle': { vi: 'Không tìm thấy cầu thủ này', en: 'This player was not found' },
  'detail.notFoundHint': {
    vi: 'Cầu thủ có thể không còn trong đội. Mở danh sách cầu thủ để chọn người khác.',
    en: 'The player may no longer be in your team. Open the player list to pick another one.',
  },
  'detail.openRoster': { vi: 'Mở danh sách cầu thủ', en: 'Open the player list' },
  'detail.overallA11y': { vi: 'Tổng chỉ số {total}', en: 'Overall {total}' },
  'detail.positionA11y': { vi: 'Vị trí {position}', en: 'Position {position}' },
  'detail.overallGrade': { vi: 'Tổng chỉ số hạng {grade}', en: 'Overall grade {grade}' },
  'detail.overallGradeAge': {
    vi: 'Tổng chỉ số hạng {grade}, {age} tuổi',
    en: 'Overall grade {grade}, age {age}',
  },
  /** `positions` is a list of position codes: "CM, CDM". */
  'detail.alsoPlays': { vi: 'Đá được cả {positions}', en: 'Also plays {positions}' },
  'detail.portraitA11y': { vi: 'Ảnh {name}', en: 'Picture of {name}' },

  'detail.trainingTitle': { vi: 'Thẻ huấn luyện', en: 'Training cards' },
  'detail.trainingDetail': { vi: 'Dùng thẻ để cộng EXP và lên cấp', en: 'Use cards to add EXP and level up' },
  'detail.trainingAtMax': { vi: 'Đã đạt cấp {level}', en: 'Level {level} reached' },
  'detail.trainingChecking': { vi: 'Đang xem kho thẻ…', en: 'Checking cards…' },
  'detail.trainingOwned': { vi: 'Có {count} thẻ', en: { one: '{count} card', other: '{count} cards' } },
  'detail.trainingNone': { vi: 'Chưa có thẻ', en: 'No cards yet' },
  'detail.trainingSheetTitle': { vi: 'Tăng cấp cầu thủ', en: 'Level up the player' },
  'detail.trainingSheetHint': {
    vi: 'Mỗi thẻ cộng EXP cho {name}. Cấp cao nhất là {level}.',
    en: 'Each card adds EXP to {name}. The max level is {level}.',
  },

  'detail.shirtTitle': { vi: 'Số áo', en: 'Shirt number' },
  'detail.shirtDetail': {
    vi: 'Chọn số từ 1 đến 99 cho cầu thủ này',
    en: 'Pick a number from 1 to 99 for this player',
  },
  'detail.shirtStatus': { vi: 'Số {number}', en: 'No. {number}' },
  'detail.shirtNone': { vi: 'Chưa có số', en: 'No number yet' },

  'detail.attributes': { vi: 'Chỉ số', en: 'Attributes' },
  'detail.addPoints': { vi: 'Cộng điểm', en: 'Add points' },
  'detail.addPointsCount': {
    vi: 'Cộng {count} điểm',
    en: { one: 'Add {count} point', other: 'Add {count} points' },
  },
  'detail.addPointsA11y': { vi: 'Mở bảng cộng điểm chỉ số', en: 'Open the add attribute points sheet' },
  /** `label` is the attribute's name, `growth` what levels have added to it. */
  'detail.statGrowthA11y': {
    vi: '{label} {value}, tăng {growth} nhờ lên cấp',
    en: '{label} {value}, up {growth} from levelling up',
  },

  'detail.skills': { vi: 'Kỹ năng', en: 'Skills' },
  /** Shown when the server sends no description of the skill. */
  'detail.skillFallback': {
    vi: 'Tự kích hoạt khi thanh nộ của cầu thủ trong trận đầy.',
    en: "Fires by itself when the player's rage bar fills during a match.",
  },

  'detail.facts': { vi: 'Hồ sơ', en: 'Profile' },
  'detail.preferredFoot': { vi: 'Chân thuận', en: 'Preferred foot' },
  'detail.weakFoot': { vi: 'Chân không thuận', en: 'Weak foot' },
  /** `name` is the weak-foot level's name: "Khá", "Good". */
  'detail.weakFootA11y': { vi: '{name}, mức {level} trên 5', en: '{name}, level {level} of 5' },
  'detail.club': { vi: 'Câu lạc bộ', en: 'Club' },
  'detail.clubUnknown': { vi: 'Chưa rõ CLB', en: 'Unknown club' },
  'detail.country': { vi: 'Quốc gia', en: 'Country' },
  'detail.countryUnknown': { vi: 'Chưa rõ quốc gia', en: 'Unknown country' },

  // The level bar (LevelBar.tsx).
  'level.label': { vi: 'Cấp {level}', en: 'Level {level}' },
  'level.max': { vi: 'Đã đạt cấp tối đa', en: 'Max level reached' },
  'level.maxA11y': { vi: 'Cấp {level}. Đã đạt cấp tối đa', en: 'Level {level}. Max level reached' },
  'level.progressA11y': {
    vi: 'Cấp {level}. {exp} trên {need} EXP',
    en: 'Level {level}. {exp} of {need} EXP',
  },

  // The radar of attribute groups (PlayerRadar.tsx).
  /** `axes` is one `radar.axisA11y` per corner, joined with full stops. */
  'radar.a11y': { vi: 'Biểu đồ nhóm chỉ số. {axes}', en: 'Attribute group chart. {axes}' },
  'radar.axisA11y': { vi: '{label} {value}, hạng {grade}', en: '{label} {value}, grade {grade}' },

  // Adding potential points to attributes (AllocateSheet.tsx).
  'allocate.title': { vi: 'Cộng điểm chỉ số', en: 'Add attribute points' },
  'allocate.hint': {
    vi: '{name} còn {count} điểm tiềm năng. Giữ nút cộng hoặc trừ để đổi nhanh.',
    en: {
      one: '{name} has {count} potential point left. Hold plus or minus to change faster.',
      other: '{name} has {count} potential points left. Hold plus or minus to change faster.',
    },
  },
  'allocate.pointsToUse': { vi: 'Điểm sẽ dùng', en: 'Points to use' },
  'allocate.pointsLeftAfter': { vi: 'Còn lại sau', en: 'Left after' },
  'allocate.errorBelowBase': {
    vi: 'Không thể giảm chỉ số xuống dưới mức gốc. Tăng lại chỉ số vừa giảm quá tay.',
    en: 'An attribute cannot go below its base value. Increase the one you decreased too far.',
  },
  'allocate.balanced': {
    vi: 'Số điểm cộng và hoàn đang bằng nhau. Cộng thêm hoặc hoàn thêm một điểm để áp dụng.',
    en: 'Points added and refunded are equal. Add or refund one more point to apply.',
  },
  'allocate.undo': { vi: 'Hoàn tác', en: 'Undo' },
  'allocate.apply': { vi: 'Áp dụng chỉ số', en: 'Apply attributes' },
  'allocate.appliedUsed': {
    vi: 'Đã áp dụng chỉ số, dùng {count} điểm.',
    en: { one: 'Attributes applied, {count} point used.', other: 'Attributes applied, {count} points used.' },
  },
  'allocate.appliedRefunded': {
    vi: 'Đã áp dụng chỉ số, hoàn lại {count} điểm.',
    en: {
      one: 'Attributes applied, {count} point refunded.',
      other: 'Attributes applied, {count} points refunded.',
    },
  },
  'allocate.noPoints': {
    vi: 'Cầu thủ này chưa có điểm tiềm năng. Khi có điểm, bấm dấu cộng ở chỉ số muốn tăng rồi áp dụng.',
    en: 'This player has no potential points yet. When there are points, tap plus on the attribute you want to increase, then apply.',
  },
  'allocate.baseAndAdded': { vi: 'Gốc {base}, đã cộng {added}', en: 'Base {base}, added {added}' },
  /** `label` is the attribute's name. */
  'allocate.decreaseA11y': { vi: 'Giảm {label}', en: 'Decrease {label}' },
  'allocate.increaseA11y': { vi: 'Tăng {label}', en: 'Increase {label}' },
  'allocate.valueChangedA11y': {
    vi: '{label} {value}, thay đổi {change}',
    en: '{label} {value}, change {change}',
  },
  'allocate.errorNotSupported': {
    vi: 'Máy chủ chưa nhận lệnh cộng điểm chỉ số, nên thay đổi chưa được lưu. Thử lại sau khi trò chơi cập nhật.',
    en: 'The server does not accept adding attribute points yet, so the change was not saved. Try again after the game is updated.',
  },
  /** `message` is the server's own error text. */
  'allocate.errorFailed': {
    vi: '{message}\nChỉ số chưa đổi. Kiểm tra lại rồi bấm Áp dụng chỉ số lần nữa.',
    en: '{message}\nThe attributes did not change. Check them and tap Apply attributes again.',
  },

  // The shirt number (ShirtNumber.tsx, ShirtNumberSheet.tsx; logic.md 6.6).
  'shirt.numberA11y': { vi: 'Số áo {number}', en: 'Shirt number {number}' },
  'shirt.title': { vi: 'Số áo của {name}', en: 'Shirt number for {name}' },
  'shirt.hintOwn': {
    vi: 'Đang mặc số {number}. Mỗi số chỉ một cầu thủ trong đội được mặc.',
    en: 'Wearing number {number}. Only one player in the team can wear each number.',
  },
  'shirt.hintNone': {
    vi: 'Chưa có số. Mỗi số chỉ một cầu thủ trong đội được mặc.',
    en: 'No number yet. Only one player in the team can wear each number.',
  },
  'shirt.explainIdle': {
    vi: 'Chạm một số để chọn. Ô xám là số cầu thủ khác đang mặc.',
    en: 'Tap a number to pick it. A grey cell is a number another player wears.',
  },
  /** `name` picks `number`, which `holder` wears; `own` is the number `name` wears now. */
  'shirt.explainSwap': {
    vi: 'Số {number} đang là của {holder}. Hai cầu thủ sẽ đổi số cho nhau: {name} mặc số {number}, {holder} mặc số {own}.',
    en: 'Number {number} belongs to {holder}. The two players will swap numbers: {name} wears {number}, {holder} wears {own}.',
  },
  'shirt.explainTake': {
    vi: 'Số {number} đang là của {holder}. {name} sẽ mặc số {number}, {holder} nhận số trống kế tiếp.',
    en: 'Number {number} belongs to {holder}. {name} will wear {number} and {holder} gets the next free number.',
  },
  'shirt.explainFree': { vi: 'Số {number} chưa có ai mặc.', en: 'Nobody wears number {number}.' },
  'shirt.actionPick': { vi: 'Chọn một số', en: 'Pick a number' },
  'shirt.actionSwap': { vi: 'Đổi số với {holder}', en: 'Swap numbers with {holder}' },
  'shirt.actionTake': { vi: 'Nhận số {number}', en: 'Take number {number}' },
  'shirt.saving': { vi: 'Đang lưu số áo…', en: 'Saving shirt number…' },
  'shirt.swapped': {
    vi: 'Đã đổi số: {name} mặc số {number}, {other} mặc số {otherNumber}.',
    en: 'Numbers swapped: {name} wears {number}, {other} wears {otherNumber}.',
  },
  'shirt.taken': { vi: '{name} đã nhận số {number}.', en: '{name} took number {number}.' },
  'shirt.cellMineA11y': { vi: 'Số {number}, đang mặc', en: 'Number {number}, worn now' },
  'shirt.cellTakenA11y': { vi: 'Số {number}, {holder} đang mặc', en: 'Number {number}, worn by {holder}' },
  'shirt.cellFreeA11y': { vi: 'Số {number}, chưa có ai mặc', en: 'Number {number}, free' },

  // The player style (PlayerStyleBadge.tsx; logic.md 5.10). Style names are in `styles.ts`.
  'style.title': { vi: 'Style cầu thủ', en: 'Player style' },
  'style.none': { vi: 'Không có style', en: 'No style' },
  'style.noneHint': {
    vi: 'Cầu thủ này không có style riêng: đá theo chiến thuật của đội.',
    en: "This player has no style of their own: they play to the team's tactics.",
  },
  /** `style` is the style's name, `position` a position code. */
  'style.inactiveA11y': {
    vi: '{style}: không hoạt động ở vị trí {position}',
    en: '{style}: not active at {position}',
  },
  /** `positions` is the list of codes where the style works: "CAM, LM, RM, SS". */
  'style.inactive': {
    vi: 'Không hoạt động ở vị trí {position}. Xếp cầu thủ vào {positions} để style có tác dụng.',
    en: 'Not active at {position}. Play the player at {positions} for the style to work.',
  },
  'style.traits': { vi: 'Đặc trưng', en: 'Traits' },
  'style.strengths': { vi: 'Điểm mạnh', en: 'Strengths' },
  'style.weaknesses': { vi: 'Điểm yếu', en: 'Weaknesses' },
  'style.pairsWith': { vi: 'Hợp với', en: 'Pairs well with' },
  'style.activeAt': { vi: 'Hoạt động ở', en: 'Active at' },
});
