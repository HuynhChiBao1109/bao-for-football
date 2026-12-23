/**
 * Texts of the player instructions (logic.md 7.8): `src/lib/playerInstructions.ts`,
 * `src/components/instructions` and the parts of the lineup, pre-match and match
 * screens that show them. Keys are `instructions.<key>`.
 *
 * The catalogue keeps the stored codes in the key: `group.<group>`,
 * `option.<group>.<option>`, `effect.<group>.<option>` and `cost.<group>.<option>`.
 * Its Vietnamese texts are the ones of the server's catalogue
 * (apps/server/src/modules/team/player-instructions.ts); the server test
 * player-instructions-mobile.test.js fails when the two differ.
 * The descriptions state tendencies: every outcome in a match is a chance.
 *
 * {position} is a position code (ST, CAM): never translated. {name} is a player's name.
 */
import { defineLocale } from '../define';

export const instructions = defineLocale({
  title: { vi: 'Chỉ đạo cá nhân', en: 'Player instructions' },
  /** The middle step of every group: nothing is stored. */
  default: { vi: 'Mặc định', en: 'Default' },
  defaultNote: {
    vi: 'Ô giữa là mặc định: anh ta đá theo chiến thuật đội và style của mình.',
    en: 'The middle choice is the default: he plays by the team tactics and his own style.',
  },
  /** Bold, in front of the two lines under a control. */
  effectLabel: { vi: 'Tác dụng:', en: 'Effect:' },
  costLabel: { vi: 'Giá phải trả:', en: 'Cost:' },

  // IG: the groups.
  'group.defensiveSupport': { vi: 'Hỗ trợ phòng ngự', en: 'Defensive support' },
  'group.marking': { vi: 'Kèm người', en: 'Marking' },
  'group.pressing': { vi: 'Áp sát', en: 'Pressing' },
  'group.tackling': { vi: 'Tắc bóng', en: 'Tackling' },
  'group.forwardRuns': { vi: 'Dâng lên khi tấn công', en: 'Forward runs' },
  'group.boxRuns': { vi: 'Vào vòng cấm khi tạt', en: 'Box runs on a cross' },
  'group.runType': { vi: 'Kiểu chạy chỗ', en: 'Type of run' },
  'group.width': { vi: 'Bám biên / bó vào', en: 'Stay wide or cut inside' },
  'group.shooting': { vi: 'Dứt điểm', en: 'Shooting' },
  'group.dribbling': { vi: 'Rê dắt', en: 'Dribbling' },
  'group.passing': { vi: 'Chuyền bóng', en: 'Passing' },
  'group.crossing': { vi: 'Tạt bóng', en: 'Crossing' },

  // IG: the two choices of each group.
  'option.defensiveSupport.stay_forward': { vi: 'Ở lại phía trên', en: 'Stay forward' },
  'option.defensiveSupport.come_back': { vi: 'Lùi về phòng ngự', en: 'Track back' },
  'option.marking.tight': { vi: 'Kèm sát trong khu vực', en: 'Mark tightly in his zone' },
  'option.marking.man': { vi: 'Kèm 1 đối 1', en: 'Man-mark' },
  'option.pressing.press_more': { vi: 'Áp sát quyết liệt', en: 'Press hard' },
  'option.pressing.hold_shape': { vi: 'Giữ vị trí', en: 'Hold position' },
  'option.tackling.hard': { vi: 'Vào bóng quyết liệt', en: 'Tackle hard' },
  'option.tackling.careful': { vi: 'Giữ chân', en: 'Stay on his feet' },
  'option.forwardRuns.stay_back': { vi: 'Ở lại', en: 'Stay back' },
  'option.forwardRuns.get_forward': { vi: 'Dâng cao', en: 'Push up' },
  'option.boxRuns.into_box': { vi: 'Xâm nhập vòng cấm', en: 'Break into the box' },
  'option.boxRuns.edge': { vi: 'Đứng rìa vòng cấm', en: 'Edge of the box' },
  'option.runType.in_behind': { vi: 'Chạy sau lưng hàng thủ', en: 'Run in behind' },
  'option.runType.come_short': { vi: 'Lùi nhận bóng', en: 'Come short' },
  'option.width.stay_wide': { vi: 'Bám biên', en: 'Stay wide' },
  'option.width.cut_inside': { vi: 'Bó vào trong', en: 'Cut inside' },
  'option.shooting.more': { vi: 'Sút nhiều hơn', en: 'Shoot more' },
  'option.shooting.less': { vi: 'Hạn chế sút', en: 'Shoot less' },
  'option.dribbling.more': { vi: 'Rê nhiều hơn', en: 'Dribble more' },
  'option.dribbling.less': { vi: 'Hạn chế rê', en: 'Dribble less' },
  'option.passing.safe': { vi: 'Chuyền an toàn', en: 'Safe passing' },
  'option.passing.risky': { vi: 'Chuyền mạo hiểm', en: 'Risky passing' },
  'option.crossing.more': { vi: 'Tạt nhiều hơn', en: 'Cross more' },
  'option.crossing.less': { vi: 'Hạn chế tạt', en: 'Cross less' },

  // IT: what each choice does, one line.
  'effect.defensiveSupport.stay_forward': {
    vi: 'Đứng cao chờ phản công, không lùi theo bóng.',
    en: 'Stays high and waits for the counter-attack; does not drop back with the ball.',
  },
  'effect.defensiveSupport.come_back': {
    vi: 'Lùi sâu về hỗ trợ phòng ngự khi đội mất bóng.',
    en: 'Drops deep to help the defence when the team loses the ball.',
  },
  'effect.marking.tight': {
    vi: 'Bám sát hơn đối thủ đi vào khu vực của mình.',
    en: 'Stays closer to an opponent who comes into his zone.',
  },
  'effect.marking.man': {
    vi: 'Theo sát một cầu thủ đối phương khi mất bóng.',
    en: 'Follows one opponent closely when the team is out of possession.',
  },
  'effect.pressing.press_more': {
    vi: 'Áp sát người cầm bóng sớm hơn, từ xa hơn.',
    en: 'Presses the player on the ball sooner and from further away.',
  },
  'effect.pressing.hold_shape': {
    vi: 'Giữ vị trí trong đội hình, ít lao lên áp sát.',
    en: 'Keeps his place in the team shape and seldom steps up to press.',
  },
  'effect.tackling.hard': {
    vi: 'Vào bóng mạnh và sớm hơn, tắc nhiều hơn.',
    en: 'Goes in harder and sooner, and tackles more often.',
  },
  'effect.tackling.careful': {
    vi: 'Chỉ tắc khi chắc ăn; ít phạm lỗi, ít thẻ.',
    en: 'Tackles only when he is sure; fewer fouls, fewer cards.',
  },
  'effect.forwardRuns.stay_back': {
    vi: 'Ở lại phía sau khi đội tấn công, chống phản công.',
    en: 'Stays behind when the team attacks, to guard against the counter-attack.',
  },
  'effect.forwardRuns.get_forward': {
    vi: 'Dâng cao tham gia tấn công, chạy chỗ nhiều hơn.',
    en: 'Pushes up to join the attack and makes more off-the-ball runs.',
  },
  'effect.boxRuns.into_box': {
    vi: 'Lao vào vòng cấm đón bóng khi đồng đội tạt.',
    en: 'Runs into the box to meet the ball when a team-mate crosses.',
  },
  'effect.boxRuns.edge': {
    vi: 'Đứng rìa vòng cấm chờ bóng bật ra khi có tạt.',
    en: 'Waits on the edge of the box for the ball to come out after a cross.',
  },
  'effect.runType.in_behind': {
    vi: 'Đứng cao hơn, chạy ra sau lưng hàng thủ.',
    en: 'Stands higher and runs in behind the back line.',
  },
  'effect.runType.come_short': {
    vi: 'Lùi về nhận bóng và phối hợp với tuyến giữa.',
    en: 'Drops off to receive the ball and combine with the midfield.',
  },
  'effect.width.stay_wide': {
    vi: 'Bám sát đường biên, tạt nhiều hơn.',
    en: 'Keeps to the touchline and crosses more often.',
  },
  'effect.width.cut_inside': {
    vi: 'Bó vào trong để sút và phối hợp.',
    en: 'Cuts inside to shoot and to combine.',
  },
  'effect.shooting.more': {
    vi: 'Sút ngay khi có khoảng trống.',
    en: 'Shoots as soon as there is space.',
  },
  'effect.shooting.less': {
    vi: 'Chỉ sút khi vị trí thật tốt, ưu tiên chuyền.',
    en: 'Shoots only from a really good position and prefers the pass.',
  },
  'effect.dribbling.more': {
    vi: 'Cầm bóng đi và qua người nhiều hơn.',
    en: 'Carries the ball and takes players on more often.',
  },
  'effect.dribbling.less': {
    vi: 'Chuyền sớm, hạn chế cầm bóng đột phá.',
    en: 'Passes early and seldom tries to break through with the ball.',
  },
  'effect.passing.safe': {
    vi: 'Chọn đường chuyền chắc chắn, giữ bóng tốt hơn.',
    en: 'Chooses the sure pass and keeps the ball better.',
  },
  'effect.passing.risky': {
    vi: 'Tìm đường chuyền xuyên tuyến và kiến tạo.',
    en: 'Looks for the pass through the lines and for the assist.',
  },
  'effect.crossing.more': {
    vi: 'Tạt bóng vào vòng cấm thường xuyên hơn.',
    en: 'Crosses into the box more often.',
  },
  'effect.crossing.less': {
    vi: 'Hạn chế tạt, giữ bóng hoặc tìm phương án khác.',
    en: 'Seldom crosses; keeps the ball or looks for another option.',
  },

  // IT: what each choice costs, one line (PI4).
  'cost.defensiveSupport.stay_forward': {
    vi: 'Phòng ngự thiếu người che tiền vệ trụ của họ.',
    en: 'The defence has nobody to screen their defensive midfielder.',
  },
  'cost.defensiveSupport.come_back': {
    vi: 'Phản công thiếu điểm nhận phía trên; mau mệt.',
    en: 'The counter-attack has no outlet up front; he tires sooner.',
  },
  'cost.marking.tight': {
    vi: 'Dễ bị kéo khỏi vị trí, bị qua thì hở sau lưng.',
    en: 'Easily pulled out of position; once he is beaten the space behind him is open.',
  },
  'cost.marking.man': {
    vi: 'Bị kéo đi thì vị trí bỏ trống; mau mệt.',
    en: 'When he is pulled away his position is left empty; he tires sooner.',
  },
  'cost.pressing.press_more': {
    vi: 'Rời vị trí nhiều, hở sau lưng; mau mệt.',
    en: 'Leaves his position often, with space behind him; he tires sooner.',
  },
  'cost.pressing.hold_shape': {
    vi: 'Đối thủ cầm bóng gần anh ta có thêm thời gian.',
    en: 'An opponent on the ball near him has more time.',
  },
  'cost.tackling.hard': {
    vi: 'Dễ phạm lỗi, nhận thẻ; tắc hụt thì bị qua người.',
    en: 'More fouls and cards; a missed tackle leaves him beaten.',
  },
  'cost.tackling.careful': {
    vi: 'Ít đoạt bóng hơn, đối thủ dẫn bóng lâu hơn.',
    en: 'Wins the ball back less often; opponents carry the ball for longer.',
  },
  'cost.forwardRuns.stay_back': {
    vi: 'Tấn công thiếu một người hỗ trợ, chồng biên.',
    en: 'The attack is one player short for support and for the overlap.',
  },
  'cost.forwardRuns.get_forward': {
    vi: 'Mất bóng thì vị trí trống, về chậm; mau mệt.',
    en: 'When the ball is lost his position is empty and he is slow to get back; he tires sooner.',
  },
  'cost.boxRuns.into_box': {
    vi: 'Tuyến hai thiếu người; hở khi bị phản công.',
    en: 'Fewer players on the second line; open to the counter-attack.',
  },
  'cost.boxRuns.edge': {
    vi: 'Trong vòng cấm ít người đón quả tạt.',
    en: 'Fewer players in the box to meet the cross.',
  },
  'cost.runType.in_behind': {
    vi: 'Ít làm tường; dễ việt vị nếu đọc tuyến kém.',
    en: 'Less hold-up play; offside more easily when he reads the line poorly.',
  },
  'cost.runType.come_short': {
    vi: 'Ít đe doạ sau lưng hàng thủ; ít cú sút hơn.',
    en: 'Less threat behind the back line; fewer shots.',
  },
  'cost.width.stay_wide': {
    vi: 'Trung lộ thiếu người; chính anh ta ít sút hơn.',
    en: 'Fewer players in the middle; he shoots less himself.',
  },
  'cost.width.cut_inside': {
    vi: 'Biên thiếu chiều rộng, hậu vệ biên phải dâng.',
    en: 'The flank lacks width; the full-back has to push up.',
  },
  'cost.shooting.more': {
    vi: 'Sút cả từ những vị trí kém hơn.',
    en: 'Shoots from poorer positions too.',
  },
  'cost.shooting.less': {
    vi: 'Dễ bỏ lỡ thời điểm dứt điểm.',
    en: 'Easily misses the moment to shoot.',
  },
  'cost.dribbling.more': { vi: 'Mất bóng nhiều hơn.', en: 'Loses the ball more often.' },
  'cost.dribbling.less': {
    vi: 'Ít pha qua người tạo đột biến.',
    en: 'Fewer dribbles that change the game.',
  },
  'cost.passing.safe': {
    vi: 'Ít đường chuyền xuyên tuyến, ít cơ hội.',
    en: 'Fewer passes through the lines, fewer chances.',
  },
  'cost.passing.risky': { vi: 'Chuyền hỏng nhiều hơn.', en: 'More misplaced passes.' },
  'cost.crossing.more': {
    vi: 'Tạt cả khi vòng cấm chưa đủ người.',
    en: 'Crosses even when the box is short of players.',
  },
  'cost.crossing.less': { vi: 'Ít bóng vào vòng cấm.', en: 'Fewer balls into the box.' },

  // MM: who a man-marking order points at.
  'target.star': { vi: 'Ngôi sao của họ', en: 'Their star player' },
  'target.position': { vi: 'Vị trí {position} của họ', en: 'Their {position}' },
  'target.player': { vi: 'Cầu thủ đối phương đã chọn', en: 'The chosen opponent' },
  'target.none': { vi: 'Không có mục tiêu', en: 'No target' },

  // The row of the slot sheet (IU1).
  /** How many instructions work at his slot. */
  activeCount: { vi: '{count} đang bật', en: '{count} active' },
  noneSet: { vi: 'Chưa có chỉ đạo: anh ta đá theo mặc định.', en: 'No instructions yet: he plays by default.' },
  inactiveCount: {
    vi: '{count} chỉ đạo không áp dụng ở vị trí {position}.',
    en: {
      one: '{count} instruction is not applied at {position}.',
      other: '{count} instructions are not applied at {position}.',
    },
  },
  openA11y: { vi: 'Chỉ đạo cá nhân của {name}', en: 'Player instructions for {name}' },

  // The instruction sheet (IU1, IU5).
  sheetTitle: { vi: 'Chỉ đạo cho {name}', en: 'Instructions for {name}' },
  sheetHint: {
    vi: 'Vị trí {position}. Mỗi chỉ đạo là một xu hướng và có giá của nó.',
    en: 'Position {position}. Each instruction is a tendency and has its cost.',
  },
  'section.defending': { vi: 'Khi đội mất bóng', en: 'Out of possession' },
  'section.movement': { vi: 'Di chuyển khi đội tấn công', en: 'Movement in attack' },
  'section.onBall': { vi: 'Khi có bóng', en: 'On the ball' },
  /** PI7: stored groups that his slot's position does not have. */
  inactiveTitle: { vi: 'Không áp dụng ở vị trí {position}', en: 'Not applied at {position}' },
  inactiveNote: {
    vi: 'Các chỉ đạo này vẫn được lưu và có tác dụng trở lại khi anh ta đá ở vị trí có nhóm đó.',
    en: 'These instructions stay saved and work again when he plays at a position that has their group.',
  },
  clearAll: { vi: 'Bỏ hết chỉ đạo', en: 'Clear all instructions' },
  done: { vi: 'Xong', en: 'Done' },
  /** On the lineup screen: the sheet changes the lineup being edited. */
  savedWithLineup: {
    vi: 'Chỉ đạo được lưu cùng đội hình khi bạn bấm "Lưu đội hình".',
    en: 'Instructions are saved with the lineup when you press "Save lineup".',
  },
  /** What the marks on a token of the lineup pitch mean (IU3). */
  legendTitle: { vi: 'Dấu trên sân đội hình', en: 'Marks on the lineup pitch' },
  legendMan: { vi: 'Kèm 1 đối 1', en: 'Man-marking' },
  legendForward: { vi: 'Ở lại phía trên', en: 'Stays forward' },
  legendOther: { vi: 'Có chỉ đạo khác', en: 'Other instructions' },
  /** A token of the lineup pitch, read out: {label} is what it says without instructions. */
  tokenA11y: {
    vi: '{label}. Có {count} chỉ đạo cá nhân.',
    en: { one: '{label}. {count} player instruction.', other: '{label}. {count} player instructions.' },
  },

  // Choosing the target of a man-marking order (IU2, IU4, IU5).
  targetTitle: { vi: 'Mục tiêu kèm', en: 'Marking target' },
  targetPick: {
    vi: 'Chọn mục tiêu để bật lệnh kèm 1 đối 1.',
    en: 'Choose a target to switch the man-marking order on.',
  },
  targetStarNote: {
    vi: 'Cầu thủ nguy hiểm nhất của họ, xác định lúc giao bóng.',
    en: 'Their most dangerous player, settled at kick-off.',
  },
  targetPositionNote: {
    vi: 'Hoặc một vị trí của họ: người đá vị trí đó được xác định lúc giao bóng.',
    en: 'Or one of their positions: who plays there is settled at kick-off.',
  },
  flankSame: { vi: 'Cùng cánh với anh ta', en: 'On his flank' },
  flankOther: { vi: 'Cánh bên kia', en: 'Opposite flank' },
  flankElse: { vi: 'Vị trí khác', en: 'Other positions' },
  /** {positions} is a list of position codes, e.g. "LW, LM, LB". */
  flankNote: {
    vi: 'Hai đội giữ nguyên trái phải của sơ đồ, nên anh ta đứng đối diện {positions} của họ.',
    en: 'Both teams keep the left and right of their formation, so he stands opposite their {positions}.',
  },
  targetOpponentsNote: {
    vi: 'Chọn một cầu thủ đối phương đang trên sân.',
    en: 'Choose one of the opponents on the pitch.',
  },

  // Refusals the app can tell before the server does (PI10). The server's own reasons are shown as they come.
  /** {first} and {second} are the names of the two choices. */
  errorContradictory: {
    vi: '"{first}" và "{second}" trái nhau. Bỏ một trong hai trước.',
    en: '"{first}" and "{second}" contradict each other. Clear one of them first.',
  },
  errorTooManyManOrders: {
    vi: 'Đội hình xuất phát đã có {max} lệnh kèm 1 đối 1: khối phòng ngự cần đủ người giữ hàng. Bỏ một lệnh trước khi thêm.',
    en: 'The starting lineup already has {max} man-marking orders: the block needs enough players to hold its lines. Clear one before adding another.',
  },
  errorTooManyMarkers: {
    vi: 'Đã có {max} cầu thủ kèm mục tiêu này. Chọn một mục tiêu khác.',
    en: '{max} players already mark this target. Choose another target.',
  },

  // Before a match (IU4).
  pairsTitle: { vi: 'Kèm 1 đối 1', en: 'Man-marking' },
  pairsHint: {
    vi: 'Cầu thủ cụ thể của đối thủ được xác định lúc giao bóng, theo đội hình họ ra sân.',
    en: 'The exact opponent is settled at kick-off, from the lineup they start with.',
  },
  /** {target} is one of the `target.*` texts. */
  pairTarget: { vi: 'Kèm: {target}', en: 'Marks: {target}' },
  pairOffLimit: {
    vi: 'Không hoạt động: đội hình đã có {max} lệnh kèm trước lệnh này.',
    en: 'Off: the lineup already has {max} man-marking orders before this one.',
  },
  pairOffTargetFull: {
    vi: 'Không hoạt động: đã có {max} người kèm mục tiêu này.',
    en: 'Off: {max} players already mark this target.',
  },
  pairChangeA11y: { vi: 'Đổi mục tiêu kèm của {name}', en: 'Change the marking target of {name}' },
  pairSheetTitle: { vi: 'Mục tiêu của {name}', en: 'Target of {name}' },
  pairSheetHint: {
    vi: 'Vị trí {position}. Mục tiêu được lưu ngay khi bạn chọn.',
    en: 'Position {position}. The target is saved as soon as you choose it.',
  },
  pairSaving: { vi: 'Đang lưu mục tiêu…', en: 'Saving the target…' },
  pairSaved: { vi: 'Đã lưu mục tiêu.', en: 'Target saved.' },

  // In a match (IU5).
  tabTeam: { vi: 'Đội', en: 'Team' },
  tabPlayers: { vi: 'Cá nhân', en: 'Players' },
  matchListHint: {
    vi: 'Chạm một cầu thủ để đổi chỉ đạo của anh ta. Chỉ đổi trong trận này; chỉ đạo đã lưu của đội giữ nguyên.',
    en: "Tap a player to change his instructions. This match only: the team's saved instructions stay as they are.",
  },
  matchListEmpty: {
    vi: 'Chưa có đội hình của trận đấu.',
    en: 'The lineup of this match is not here yet.',
  },
  /** One of the eleven, read out. */
  matchRowA11y: { vi: 'Chỉ đạo của {name}, vị trí {position}', en: 'Instructions for {name}, position {position}' },
  /** Under a marker's name: who he marks now. */
  matchMarks: { vi: 'Kèm {name}', en: 'Marks {name}' },
  /** An order waiting for the next tick. */
  matchPending: { vi: 'Đang chờ nhịp kế tiếp', en: 'Waiting for the next tick' },
  applyNow: { vi: 'Áp dụng ngay', en: 'Apply now' },
  applying: { vi: 'Đang áp dụng…', en: 'Applying…' },
  applied: { vi: 'Đã áp dụng từ nhịp mô phỏng kế tiếp.', en: 'Applied from the next simulation tick.' },
  /** The server allows one order per side every {ticks} ticks. */
  rateLimited: {
    vi: 'Mỗi {ticks} nhịp mô phỏng chỉ gửi được một lệnh chỉ đạo cá nhân. Chờ một chút rồi áp dụng lại.',
    en: 'Only one player-instruction order can be sent every {ticks} simulation ticks. Wait a moment, then apply again.',
  },
});
