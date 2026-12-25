/** logic.md 1.8 S16: a stage that is only played with a given player in the starting XI. */
import { DAILY_LOGIN_REWARDS } from "../daily-login/daily-login.constants";
import { normalizeToken } from "./story.parser";

export function isRequiredPlayer(player: { name?: unknown }, name: string) {
  return normalizeToken(String(player.name ?? "")) === normalizeToken(name);
}

export function requiredPlayerMessage(name: string) {
  const gift = DAILY_LOGIN_REWARDS.find((reward) => reward.type === "player" && reward.label === name);
  const hint = gift ? ` Chưa có ${name}? Nhận ở Điểm danh ngày ${gift.day}.` : "";
  return `Màn này cần ${name} trong đội hình chính. Hãy xếp ${name} vào đội hình rồi bắt đầu lại.${hint}`;
}
