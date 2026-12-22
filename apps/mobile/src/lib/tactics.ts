import type { CoachPlayStyle, Tactics, TacticsMentality, TacticsPlayStyle } from '../types';

export const DEFAULT_TACTICS: Tactics = {
  formation: '4-3-3',
  passRatio: 50,
  shotRatio: 50,
  pressure: 50,
  mentality: 'balanced',
  defensiveWidth: 5,
  defensiveDepth: 5,
  buildUpPlay: 'balanced',
  chanceCreation: 'balanced',
  attackingWidth: 5,
  playersInBox: 5,
  corners: 3,
  freeKicks: 3,
  playStyle: null,
  mode: 'casual',
  lineup: [],
  gameplay: {
    passSpeedScale: 1.05,
    interceptionRadius: 1.02,
    gkBuildUpBias: 1,
    tempoScale: 1.05,
  },
};

export const MENTALITY_OPTIONS: Array<{ value: TacticsMentality; label: string }> = [
  { value: 'park_the_bus', label: 'Xe buýt' },
  { value: 'ultra_defensive', label: 'Tổng phòng thủ' },
  { value: 'defensive', label: 'Phòng thủ' },
  { value: 'balanced', label: 'Trung bình' },
  { value: 'attacking', label: 'Tấn công' },
  { value: 'ultra_attacking', label: 'Tổng tấn công' },
  { value: 'high_line', label: 'Dâng cao' },
];

export const PLAY_STYLE_OPTIONS: Array<{ value: TacticsPlayStyle; label: string }> = [
  { value: 'long_ball', label: 'Chuyền dài' },
  { value: 'short_passing', label: 'Chuyền ngắn' },
  { value: 'balanced', label: 'Cân bằng' },
  { value: 'counter_attack', label: 'Phản công' },
];

/** logic.md 7.7: the six coach play styles, as shown on the Tactics page. */
export const COACH_PLAY_STYLE_CARDS: Array<{
  value: CoachPlayStyle;
  label: string;
  english: string;
  traits: string;
  strengths: string;
  weaknesses: string;
}> = [
  {
    value: 'possession_game',
    label: 'Kiểm soát bóng',
    english: 'Possession Game',
    traits: 'Cự ly đội hình chặt, cầu thủ chủ động di chuyển nhận bóng ngắn.',
    strengths: 'Dễ áp đặt thế trận, ít mất bóng oan, hợp phối hợp nhỏ.',
    weaknesses: 'Khó xuyên phá khối phòng ngự lùi sâu, chuyển trạng thái hơi chậm.',
  },
  {
    value: 'quick_counter',
    label: 'Phản công nhanh',
    english: 'Quick Counter',
    traits: 'Dâng cao, pressing cường độ cao ngay khi mất bóng, lao lên rất nhanh.',
    strengths: 'Chuyển trạng thái cực gắt, trừng phạt sai lầm của đối thủ.',
    weaknesses: 'Hở sau lưng hậu vệ nếu pressing hỏng hoặc bị phá bẫy việt vị.',
  },
  {
    value: 'long_ball_counter',
    label: 'Phản công bóng dài',
    english: 'Long Ball Counter',
    traits: 'Khối phòng ngự lùi sâu giữ cự ly, đoạt bóng là đánh thẳng vào khoảng trống.',
    strengths: 'Thủ chắc trước sức ép liên tục, dễ tung đường chuyền dài cho tiền đạo tốc độ.',
    weaknesses: 'Ít chủ động cầm bóng áp đặt ở giữa sân.',
  },
  {
    value: 'out_wide',
    label: 'Tấn công biên',
    english: 'Out Wide',
    traits: 'Kéo giãn biên, chồng cánh, tạt hoặc đột phá từ hai hành lang.',
    strengths: 'Dễ mở khoá trung lộ, tận dụng cầu thủ chạy cánh và hậu vệ biên.',
    weaknesses: 'Dễ bị bẻ gãy nếu đối thủ khoá chặt biên và phản công trực diện.',
  },
  {
    value: 'long_ball',
    label: 'Bóng dài',
    english: 'Long Ball',
    traits: 'Phát triển bóng trực tiếp lên tuyến trên thay vì đan lát.',
    strengths: 'Bỏ qua vùng pressing giữa sân, đơn giản hoá việc thoát pressing.',
    weaknesses: 'Tỉ lệ giữ bóng thấp, phụ thuộc khả năng tranh chấp và đón bóng của tiền đạo.',
  },
  {
    value: 'overload',
    label: 'Dồn quân',
    english: 'Overload',
    traits: 'Dồn quân về phía có bóng, ban bật ngắn, pressing tầm cao.',
    strengths: 'Tạo lợi thế quân số cục bộ, đoạt lại bóng ngay ở phía có bóng, chuyển cánh cho tiền đạo cánh bị bỏ một mình.',
    weaknesses: 'Phía xa bị bỏ trống: một đường chuyển cánh nhanh của đối thủ là lọt; cự ly hẹp nên dễ bị kẹp.',
  },
];

export function normalizeCoachPlayStyle(value: unknown): CoachPlayStyle | null {
  const normalized = String(value ?? '');
  return COACH_PLAY_STYLE_CARDS.some((card) => card.value === normalized)
    ? (normalized as CoachPlayStyle)
    : null;
}

export function normalizeTacticLevel(value: unknown, fallback: number, max: number) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.max(1, Math.min(max, Math.round(numeric)));
}

export function normalizeMentality(value: unknown): TacticsMentality {
  const normalized = String(value ?? '');
  return MENTALITY_OPTIONS.some((option) => option.value === normalized)
    ? (normalized as TacticsMentality)
    : DEFAULT_TACTICS.mentality;
}

export function normalizePlayStyle(value: unknown): TacticsPlayStyle {
  const normalized = String(value ?? '');
  return PLAY_STYLE_OPTIONS.some((option) => option.value === normalized)
    ? (normalized as TacticsPlayStyle)
    : 'balanced';
}
