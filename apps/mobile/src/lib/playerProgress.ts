/**
 * logic.md 5.8 L1–L3, mirrored for previews only (the server decides): how
 * much EXP a level needs, and where a training card would take a player.
 */

export const MAX_PLAYER_LEVEL = 30;

export function expForNextLevel(level: number): number {
  if (level >= MAX_PLAYER_LEVEL) return 0;
  return Math.round(30 + 8 * level + 0.3 * level * level);
}

export function totalExpForLevel(level: number): number {
  let total = 0;
  for (let current = 1; current < Math.min(level, MAX_PLAYER_LEVEL); current += 1) {
    total += expForNextLevel(current);
  }
  return total;
}

export const MAX_TOTAL_EXP = totalExpForLevel(MAX_PLAYER_LEVEL);

export function levelForExp(totalExp: number): number {
  let level = 1;
  let remaining = Math.max(0, Math.floor(totalExp));
  while (level < MAX_PLAYER_LEVEL && remaining >= expForNextLevel(level)) {
    remaining -= expForNextLevel(level);
    level += 1;
  }
  return level;
}

/** SH4: what a card of `exp` would do to a player with `totalExp`. */
export function previewExpGain(totalExp: number, level: number, exp: number) {
  const before = Math.min(MAX_TOTAL_EXP, Math.max(0, Math.floor(totalExp)));
  const after = Math.min(MAX_TOTAL_EXP, before + Math.max(0, exp));
  return {
    gained: after - before,
    wasted: Math.max(0, exp) - (after - before),
    levelAfter: Math.max(level, levelForExp(after)),
    atMax: level >= MAX_PLAYER_LEVEL || before >= MAX_TOTAL_EXP,
  };
}

/** Engine stat keys of statGains, in Vietnamese (logic.md 5.0). */
export const ENGINE_STAT_LABELS: Record<string, string> = {
  finish: 'Dứt điểm',
  heading: 'Đánh đầu',
  kickingPower: 'Lực sút',
  lowPass: 'Chuyền sệt',
  loftedPass: 'Chuyền bổng',
  vision: 'Tầm nhìn',
  jumping: 'Bật nhảy',
  attackAwareness: 'Nhận thức tấn công',
  defenseAwareness: 'Nhận thức phòng thủ',
  tackle: 'Tắc bóng',
  balance: 'Thăng bằng',
  dribbling: 'Rê bóng',
  acceleration: 'Tăng tốc',
  speed: 'Tốc độ',
  stamina: 'Thể lực',
  gkKeeping: 'Bắt bóng',
  gkReflex: 'Phản xạ',
  gkDiving: 'Đổ người',
  gkReach: 'Tầm với',
};

export function formatMoney(value: number): string {
  return Math.round(Number(value) || 0).toLocaleString('vi-VN');
}
