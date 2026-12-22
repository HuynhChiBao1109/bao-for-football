import { GachaBannerStatus } from '@/enums/gacha';
import { PlayerSeason } from '@/enums/player';
import { formatDateTime, lazyTexts, t } from '@/i18n';
import type { GachaBanner } from '@/types';

/**
 * 12/01/2027 08:00 (in English 12 Jan 2027, 08:00) in the phone's time zone,
 * or null when there is no usable date.
 */
export function formatExpiry(value?: string | null): string | null {
  if (!value) return null;
  return formatDateTime(value);
}

export function expiryLine(banner: Pick<GachaBanner, 'expiredAt'>): string {
  const date = formatExpiry(banner.expiredAt);
  return date ? t('market.bannerExpires', { date }) : t('market.bannerNoExpiry');
}

/** The server labels are English ("Active"); the status code is what is shown. */
export function bannerIsOpen(banner: Pick<GachaBanner, 'status'>): boolean {
  return Number(banner.status) === GachaBannerStatus.Active;
}

/** The label of each season code of the server, read from the dictionary on each access. */
const SEASON_LABELS: Readonly<Record<string, string>> = lazyTexts({
  [PlayerSeason.Normal]: 'market.season.normal',
  [PlayerSeason.SpecialYear]: 'market.season.special_year',
  [PlayerSeason.SpecialMatch]: 'market.season.special_match',
  [PlayerSeason.MomentTime]: 'market.season.moment_time',
});

export function seasonLabel(season?: string | null): string {
  const value = String(season ?? '').trim();
  if (!value) return t('market.seasonUnknown');
  return SEASON_LABELS[value.toLowerCase()] ?? value;
}

/** The roll endpoint answers in English; say what happened and what to do. */
export function rollErrorText(error: Error): string {
  const raw = String(error.message || '').trim();
  const key = raw.toLowerCase();
  if (key.includes('insufficient budget')) return t('market.errorBudget');
  if (key.includes('banner not found')) return t('market.errorBannerEmpty');
  if (key.includes('bannercode is required')) return t('market.errorNoBanner');
  if (key.includes('userid is required')) return t('market.errorNoAccount');
  return raw || t('market.errorSpinFailed');
}
