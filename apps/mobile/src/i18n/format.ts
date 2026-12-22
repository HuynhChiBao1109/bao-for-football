/**
 * Numbers and dates in the player's language (logic.md 29.2 LG5):
 * Vietnamese writes 360.000.000 and 1,5; English writes 360,000,000 and 1.5.
 *
 * The digits are grouped here, not by `toLocaleString`, so every phone and the
 * web print the same text whatever locale data its engine carries.
 */
import type { Language } from './define';
import { getLanguage } from './language';

const SEPARATORS: Record<Language, { group: string; decimal: string }> = {
  vi: { group: '.', decimal: ',' },
  en: { group: ',', decimal: '.' },
};

const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

type NumberOptions = {
  /** Decimals kept at most; trailing zeros are dropped. Default 3, as `toLocaleString`. */
  maximumFractionDigits?: number;
  /** Default: the current language. */
  language?: Language;
};

/** 1234567.5 → "1.234.567,5" (vi) or "1,234,567.5" (en). */
export function formatNumber(value: number, options: NumberOptions = {}): string {
  const number = Number(value);
  if (!Number.isFinite(number)) return '0';
  const { group, decimal } = SEPARATORS[options.language ?? getLanguage()];
  const digits = Math.max(0, Math.min(6, Math.round(options.maximumFractionDigits ?? 3)));

  const fixed = Math.abs(number).toFixed(digits);
  const [whole, rawFraction = ''] = fixed.split('.');
  const fraction = rawFraction.replace(/0+$/, '');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, group);
  const sign = number < 0 && Number(fixed) !== 0 ? '-' : '';
  return `${sign}${grouped}${fraction ? `${decimal}${fraction}` : ''}`;
}

/** Money, EXP and other whole amounts: rounded, grouped, no currency sign (361.000.000 / 361,000,000). */
export function formatMoney(value: number, language?: Language): string {
  return formatNumber(Math.round(Number(value) || 0), { maximumFractionDigits: 0, language });
}

function two(value: number) {
  return String(value).padStart(2, '0');
}

/** 12/01/2027 (vi) or 12 Jan 2027 (en), in the phone's time zone. Null when the value is not a date. */
export function formatDate(value: Date | string | number, language?: Language): string | null {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  if ((language ?? getLanguage()) === 'vi') {
    return `${two(date.getDate())}/${two(date.getMonth() + 1)}/${date.getFullYear()}`;
  }
  return `${date.getDate()} ${MONTHS_EN[date.getMonth()]} ${date.getFullYear()}`;
}

/** 12/01/2027 08:00 (vi) or 12 Jan 2027, 08:00 (en). */
export function formatDateTime(value: Date | string | number, language?: Language): string | null {
  const date = value instanceof Date ? value : new Date(value);
  const day = formatDate(date, language);
  if (day === null) return null;
  const time = `${two(date.getHours())}:${two(date.getMinutes())}`;
  return (language ?? getLanguage()) === 'vi' ? `${day} ${time}` : `${day}, ${time}`;
}
