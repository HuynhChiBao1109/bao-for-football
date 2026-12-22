/**
 * Texts of the team tactics and the coach's play styles: `src/lib/tactics.ts`
 * and `src/components/TacticsControls.tsx`. Keys are `tactics.<key>`.
 *
 * The catalogues keep the stored code in the key: `mentality.<code>`,
 * `playStyle.<code>` (the choices of build-up play and chance creation) and
 * `coach.<field>.<code>` for the six coach play styles (logic.md 7.7).
 * `coach.name` holds the two names of a play style; the English one is a
 * proper name and is never reworded (GLOSSARY.md, "Tactics").
 * The descriptions state tendencies: every outcome in a match is a chance.
 */
import { defineLocale } from '../define';

export const tactics = defineLocale({
  // The sections and fields of the tactics form.
  sectionMentality: { vi: 'Nhịp độ / triết lý', en: 'Tempo and mentality' },
  sectionMentalityHint: {
    vi: 'Điều chỉnh độ mạo hiểm, tốc độ luân chuyển và mức dâng đội hình.',
    en: 'Sets how much risk the team takes, how fast it moves the ball and how far it pushes up.',
  },
  mentalityLabel: { vi: 'Nhịp độ', en: 'Tempo' },

  sectionDefence: { vi: 'Phòng thủ', en: 'Defence' },
  sectionDefenceHint: {
    vi: 'Độ rộng quyết định độ chặt của khối đội hình; độ sâu điều khiển hàng thủ và pressing.',
    en: 'Width decides how compact the team shape is; depth controls the back line and the pressing.',
  },
  defensiveWidth: { vi: 'Rộng', en: 'Width' },
  defensiveDepth: { vi: 'Độ sâu', en: 'Depth' },

  sectionAttack: { vi: 'Tấn công', en: 'Attack' },
  /** While a coach's play style is chosen: it replaces build-up play and chance creation. */
  sectionAttackHintCoachStyle: {
    vi: 'Lối chơi HLV quyết định cách triển khai; các thanh dưới đây tinh chỉnh thêm.',
    en: "The coach's play style decides how the team builds up; the bars below fine-tune it.",
  },
  sectionAttackHint: {
    vi: 'Chọn cách triển khai, tạo cơ hội và số lượng cầu thủ tham gia pha bóng.',
    en: 'Choose how the team builds up, how it creates chances and how many players join the move.',
  },
  buildUpPlay: { vi: 'Xây dựng lối chơi', en: 'Build-up play' },
  chanceCreation: { vi: 'Tạo cơ hội', en: 'Chance creation' },
  attackingWidth: { vi: 'Rộng', en: 'Width' },
  playersInBox: { vi: 'Cầu thủ trong vòng cấm', en: 'Players in the box' },
  corners: { vi: 'Đá phạt góc', en: 'Corners' },
  freeKicks: { vi: 'Đá phạt', en: 'Free kicks' },

  /** The minus and plus buttons of a level bar; {label} is the name of the field. */
  levelDecreaseA11y: { vi: 'Giảm {label}', en: '{label}: decrease' },
  levelIncreaseA11y: { vi: 'Tăng {label}', en: '{label}: increase' },

  // The coach's play style picker.
  coachStyleTitle: { vi: 'Lối chơi HLV', en: "Coach's play style" },
  /** {style} is the name of the play style, as the list below shows it. */
  coachStyleSelected: { vi: 'Đang chọn: {style}.', en: 'Selected: {style}.' },
  coachStyleNone: {
    vi: 'Chưa chọn lối chơi: đội đá theo "Xây dựng lối chơi" và "Tạo cơ hội" bên dưới.',
    en: 'No play style selected: the team plays by "Build-up play" and "Chance creation" below.',
  },
  coachStyleDeselect: { vi: 'Bỏ chọn', en: 'Deselect' },
  /** Bold, in front of the text of the play style. */
  strengthsLabel: { vi: 'Điểm mạnh:', en: 'Strengths:' },
  weaknessesLabel: { vi: 'Điểm yếu:', en: 'Weaknesses:' },

  // Mentality.
  'mentality.park_the_bus': { vi: 'Xe buýt', en: 'Park the bus' },
  'mentality.ultra_defensive': { vi: 'Tổng phòng thủ', en: 'Ultra defensive' },
  'mentality.defensive': { vi: 'Phòng thủ', en: 'Defensive' },
  'mentality.balanced': { vi: 'Trung bình', en: 'Balanced' },
  'mentality.attacking': { vi: 'Tấn công', en: 'Attacking' },
  'mentality.ultra_attacking': { vi: 'Tổng tấn công', en: 'Ultra attacking' },
  'mentality.high_line': { vi: 'Dâng cao', en: 'High line' },

  // Build-up play and chance creation share these choices.
  'playStyle.long_ball': { vi: 'Chuyền dài', en: 'Long passing' },
  'playStyle.short_passing': { vi: 'Chuyền ngắn', en: 'Short passing' },
  'playStyle.balanced': { vi: 'Cân bằng', en: 'Balanced' },
  'playStyle.counter_attack': { vi: 'Phản công', en: 'Counter-attack' },

  // The six coach play styles.
  'coach.name.possession_game': { vi: 'Kiểm soát bóng', en: 'Possession Game' },
  'coach.traits.possession_game': {
    vi: 'Cự ly đội hình chặt, cầu thủ chủ động di chuyển nhận bóng ngắn.',
    en: 'A tight team shape; players move to offer themselves for a short pass.',
  },
  'coach.strengths.possession_game': {
    vi: 'Dễ áp đặt thế trận, ít mất bóng oan, hợp phối hợp nhỏ.',
    en: 'Easier to control the game, fewer cheap losses of the ball, suits short combinations.',
  },
  'coach.weaknesses.possession_game': {
    vi: 'Khó xuyên phá khối phòng ngự lùi sâu, chuyển trạng thái hơi chậm.',
    en: 'Finds it hard to break through a low block; a little slow in transition.',
  },

  'coach.name.quick_counter': { vi: 'Phản công nhanh', en: 'Quick Counter' },
  'coach.traits.quick_counter': {
    vi: 'Dâng cao, pressing cường độ cao ngay khi mất bóng, lao lên rất nhanh.',
    en: 'Pushes up, presses hard as soon as the ball is lost and breaks forward very fast.',
  },
  'coach.strengths.quick_counter': {
    vi: 'Chuyển trạng thái cực gắt, trừng phạt sai lầm của đối thủ.',
    en: "Very sharp in transition; punishes the opponent's mistakes.",
  },
  'coach.weaknesses.quick_counter': {
    vi: 'Hở sau lưng hậu vệ nếu pressing hỏng hoặc bị phá bẫy việt vị.',
    en: 'Open behind the defenders when the pressing fails or the offside trap is beaten.',
  },

  'coach.name.long_ball_counter': { vi: 'Phản công bóng dài', en: 'Long Ball Counter' },
  'coach.traits.long_ball_counter': {
    vi: 'Khối phòng ngự lùi sâu giữ cự ly, đoạt bóng là đánh thẳng vào khoảng trống.',
    en: 'A low block that keeps its shape; once the ball is won, it goes straight into space.',
  },
  'coach.strengths.long_ball_counter': {
    vi: 'Thủ chắc trước sức ép liên tục, dễ tung đường chuyền dài cho tiền đạo tốc độ.',
    en: 'Defends solidly under constant pressure; long passes to fast forwards come more easily.',
  },
  'coach.weaknesses.long_ball_counter': {
    vi: 'Ít chủ động cầm bóng áp đặt ở giữa sân.',
    en: 'Seldom takes the ball to control the game in midfield.',
  },

  'coach.name.out_wide': { vi: 'Tấn công biên', en: 'Out Wide' },
  'coach.traits.out_wide': {
    vi: 'Kéo giãn biên, chồng cánh, tạt hoặc đột phá từ hai hành lang.',
    en: 'Stretches play to the flanks, overlaps, and crosses or breaks through from both flanks.',
  },
  'coach.strengths.out_wide': {
    vi: 'Dễ mở khoá trung lộ, tận dụng cầu thủ chạy cánh và hậu vệ biên.',
    en: 'Opens up the middle more easily; makes use of wide players and full-backs.',
  },
  'coach.weaknesses.out_wide': {
    vi: 'Dễ bị bẻ gãy nếu đối thủ khoá chặt biên và phản công trực diện.',
    en: 'Easily broken when the opponent shuts down the flanks and counter-attacks directly.',
  },

  'coach.name.long_ball': { vi: 'Bóng dài', en: 'Long Ball' },
  'coach.traits.long_ball': {
    vi: 'Phát triển bóng trực tiếp lên tuyến trên thay vì đan lát.',
    en: 'Moves the ball straight to the front line instead of weaving short passes.',
  },
  'coach.strengths.long_ball': {
    vi: 'Bỏ qua vùng pressing giữa sân, đơn giản hoá việc thoát pressing.',
    en: 'Skips the pressing zone in midfield and makes it simpler to play out of pressing.',
  },
  'coach.weaknesses.long_ball': {
    vi: 'Tỉ lệ giữ bóng thấp, phụ thuộc khả năng tranh chấp và đón bóng của tiền đạo.',
    en: 'Low possession; depends on how well the forwards duel for the ball and bring it down.',
  },

  'coach.name.overload': { vi: 'Dồn quân', en: 'Overload' },
  'coach.traits.overload': {
    vi: 'Dồn quân về phía có bóng, ban bật ngắn, pressing tầm cao.',
    en: 'Crowds players onto the side of the ball, with short one-twos and a high press.',
  },
  'coach.strengths.overload': {
    vi: 'Tạo lợi thế quân số cục bộ, đoạt lại bóng ngay ở phía có bóng, chuyển cánh cho tiền đạo cánh bị bỏ một mình.',
    en: 'Creates a local numbers advantage, wins the ball back right on the side of the ball and switches play to the winger left alone.',
  },
  'coach.weaknesses.overload': {
    vi: 'Phía xa bị bỏ trống: một đường chuyển cánh nhanh của đối thủ là lọt; cự ly hẹp nên dễ bị kẹp.',
    en: 'The far side is left empty: one quick switch of play by the opponent gets through; the narrow shape is easily squeezed.',
  },
});
