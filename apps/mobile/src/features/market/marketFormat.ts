import { GachaBannerStatus } from '@/enums/gacha';
import { PlayerSeason } from '@/enums/player';
import type { GachaBanner } from '@/types';

function two(value: number) {
  return String(value).padStart(2, '0');
}

/** 12/01/2027 08:00 in the phone's time zone, or null when there is no usable date. */
export function formatExpiry(value?: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return `${two(date.getDate())}/${two(date.getMonth() + 1)}/${date.getFullYear()} ${two(date.getHours())}:${two(date.getMinutes())}`;
}

export function expiryLine(banner: Pick<GachaBanner, 'expiredAt'>): string {
  const text = formatExpiry(banner.expiredAt);
  return text ? `Hết hạn ${text}` : 'Chưa có ngày hết hạn';
}

/** The server labels are English ("Active"); the status code is what is shown. */
export function bannerIsOpen(banner: Pick<GachaBanner, 'status'>): boolean {
  return Number(banner.status) === GachaBannerStatus.Active;
}

const SEASON_LABELS: Record<string, string> = {
  [PlayerSeason.Normal]: 'Thường',
  [PlayerSeason.SpecialYear]: 'Mùa giải đặc biệt',
  [PlayerSeason.SpecialMatch]: 'Trận đấu đặc biệt',
  [PlayerSeason.MomentTime]: 'Khoảnh khắc trận đấu',
};

export function seasonLabel(season?: string | null): string {
  const value = String(season ?? '').trim();
  if (!value) return 'Chưa rõ';
  return SEASON_LABELS[value.toLowerCase()] ?? value;
}

/** The roll endpoint answers in English; say what happened and what to do. */
export function rollErrorText(error: Error): string {
  const raw = String(error.message || '').trim();
  const key = raw.toLowerCase();
  if (key.includes('insufficient budget')) {
    return 'Không đủ ngân sách để quay. Thắng thêm trận để nhận tiền thưởng rồi quay lại.';
  }
  if (key.includes('banner not found')) {
    return 'Banner này chưa có cầu thủ để quay. Chọn banner khác.';
  }
  if (key.includes('bannercode is required')) return 'Chọn một banner trước khi quay.';
  if (key.includes('userid is required')) return 'Chưa tải được tài khoản. Đợi vài giây rồi quay lại.';
  return raw || 'Lượt quay chưa thực hiện được. Thử lại sau ít phút.';
}
