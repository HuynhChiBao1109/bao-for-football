/**
 * Reading the dictionaries (logic.md 29.2 LG2, LG3).
 *
 *   t('auth.serverLine', { host })   anywhere: helpers, API errors, hooks
 *   const t = useT()                 in a component, so it renders again when the language changes
 *
 * A text is read at the moment it is shown. Calling `t` while a module loads
 * (a top-level constant) freezes that text in the language of that moment:
 * keep the key there, or use `lazyTexts` / `withTexts`.
 */
import { LANGUAGE_CODES, type Entry, type Language, type Locale, type Message } from './define';
import { getLanguage, useLanguage } from './language';
import { dictionaries, type TKey } from './locales';

export type { TKey };

/** Values for the `{name}` marks of a text. `count` also chooses the plural form. */
export type TParams = Record<string, string | number>;

export type TFunction = (key: TKey, params?: TParams) => string;

const SOURCE_LANGUAGE: Language = LANGUAGE_CODES[0];
const ALL: Record<string, Locale> = dictionaries;
const warned = new Set<string>();

function warnOnce(message: string) {
  if (!__DEV__ || warned.has(message)) return;
  warned.add(message);
  console.warn(`[i18n] ${message}`);
}

/** The namespace is the part before the first dot; the rest is the key inside that file. */
function findEntry(key: string): Entry | null {
  const dot = key.indexOf('.');
  if (dot <= 0) return null;
  const namespace: Locale | undefined = ALL[key.slice(0, dot)];
  return namespace?.[key.slice(dot + 1)] ?? null;
}

function isEmpty(message: Message | undefined) {
  if (message === undefined) return true;
  return typeof message === 'string' ? !message : !message.other;
}

function render(entry: Entry, language: Language, key: string, params?: TParams): string {
  let message = entry[language];
  if (isEmpty(message)) {
    // logic.md 29.2 LG2: a text without a translation is shown in Vietnamese.
    warnOnce(`"${key}" has no ${language} text; showing ${SOURCE_LANGUAGE}.`);
    message = entry[SOURCE_LANGUAGE];
  }

  let template: string;
  if (typeof message === 'string') {
    template = message;
  } else {
    const count = params?.count;
    if (typeof count !== 'number') warnOnce(`"${key}" has a plural form and needs a numeric "count".`);
    template = count === 1 ? message.one : message.other;
  }

  // Without params the text is returned as written, marks included (the story's {hlv} passes through).
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (mark, name: string) => {
    if (name in params) return String(params[name]);
    warnOnce(`"${key}" was not given "${name}".`);
    return mark;
  });
}

function translate(language: Language, key: string, params?: TParams): string | undefined {
  const entry = findEntry(key);
  return entry ? render(entry, language, key, params) : undefined;
}

function bind(language: Language | null): TFunction {
  return (key, params) => {
    const text = translate(language ?? getLanguage(), key, params);
    if (text !== undefined) return text;
    warnOnce(`"${key}" is not in the dictionaries.`);
    return key;
  };
}

/** The text of `key` in the current language. */
export const t: TFunction = bind(null);

/**
 * For a key built from data the app does not control (a code the server sends):
 * the text, or undefined when no such key exists. `tryT(`modes.status.${code}`) ?? code`.
 */
export function tryT(key: string, params?: TParams): string | undefined {
  return translate(getLanguage(), key, params);
}

const BOUND: Record<Language, TFunction> = { vi: bind('vi'), en: bind('en') };

/**
 * `t` for a component. The function is a new one after a change of language,
 * so it can be listed in the dependencies of `useMemo` and `useCallback`.
 */
export function useT(): TFunction {
  return BOUND[useLanguage()];
}

/**
 * An object whose texts are read from the dictionary each time they are read,
 * for a catalogue that other files already use as plain strings:
 *
 *   export const STATUS_LABEL = lazyTexts({ locked: 'modes.statusLocked', open: 'modes.statusOpen' });
 *   STATUS_LABEL[stage.status]   // in the language of this moment
 *
 * Copying the object (`{ ...STATUS_LABEL }`) copies the texts of that moment.
 */
export function lazyTexts<K extends string>(keys: Record<K, TKey>): Readonly<Record<K, string>> {
  return withTexts({}, keys);
}

/**
 * The same for an entry that also carries data:
 *
 *   withTexts({ value: 'balanced' }, { label: 'tactics.mentalityBalanced' })
 *   // { value: 'balanced', label: <read from the dictionary on each access> }
 */
export function withTexts<B extends object, K extends string>(
  base: B,
  keys: Record<K, TKey>,
): B & Readonly<Record<K, string>> {
  const result = { ...base } as B & Record<K, string>;
  for (const name of Object.keys(keys) as K[]) {
    Object.defineProperty(result, name, { enumerable: true, get: () => t(keys[name]) });
  }
  return result;
}
