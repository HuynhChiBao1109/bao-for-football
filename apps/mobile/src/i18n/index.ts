/**
 * The two languages of the app (logic.md 29.2). Import from `@/i18n`.
 * How to add a text and how to convert a screen: `README.md` in this folder.
 */
export { LANGUAGE_CODES, type Entry, type Language, type Locale, type Message, type Plural } from './define';
export { formatDate, formatDateTime, formatMoney, formatNumber } from './format';
export {
  getLanguage,
  initLanguage,
  isLanguage,
  LANGUAGE_STORAGE_KEY,
  LANGUAGES,
  setLanguage,
  subscribeLanguage,
  useLanguage,
} from './language';
export { lazyTexts, t, tryT, useT, withTexts, type TFunction, type TKey, type TParams } from './translate';
