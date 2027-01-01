/**
 * What the Settings screen holds (logic.md 29.3 SE2): a list of sections, each
 * a list of items. The screen draws whatever is in the list, so a new setting
 * is one more item in `useSettingsSections`. A new kind of control is one more
 * member of `SettingItem` and one more case in `SettingsScreen`.
 *
 * A setting applies and saves in its own `onChange` (SE3): there is no Save button.
 */
import Constants from 'expo-constants';
import { LANGUAGES, setLanguage, useLanguage, useT } from '@/i18n';
import { setSoundSetting, useSoundSetting } from '@/lib/soundSetting';

export type SettingOption = { value: string; label: string };

export type SettingItem =
  | {
      /** One of a few values. Every value is a button; the current one is marked. */
      kind: 'choice';
      id: string;
      title: string;
      hint?: string;
      value: string;
      options: readonly SettingOption[];
      onChange: (value: string) => void;
    }
  | {
      /** A fact to read: nothing to change. */
      kind: 'info';
      id: string;
      title: string;
      value: string;
    };

export type SettingSection = {
  id: string;
  title: string;
  items: SettingItem[];
};

/** A choice among the values of a union type: `onChange` only ever gets one of them. */
function choice<V extends string>(item: {
  id: string;
  title: string;
  hint?: string;
  value: V;
  options: readonly { value: V; label: string }[];
  onChange: (value: V) => void;
}): SettingItem {
  return {
    ...item,
    kind: 'choice',
    onChange: (value) => {
      const picked = item.options.find((option) => option.value === value);
      if (picked) item.onChange(picked.value);
    },
  };
}

export function useSettingsSections(): SettingSection[] {
  const t = useT();
  const language = useLanguage();
  const sound = useSoundSetting();

  return [
    {
      id: 'general',
      title: t('settings.sectionGeneral'),
      items: [
        choice({
          id: 'language',
          title: t('settings.language'),
          hint: t('settings.languageHint'),
          value: language,
          // Each language under its own name, whatever the current one is.
          options: LANGUAGES.map(({ code, name }) => ({ value: code, label: name })),
          onChange: setLanguage,
        }),
        // logic.md 21.4 TD25.
        choice({
          id: 'sound',
          title: t('settings.sound'),
          hint: t('settings.soundHint'),
          value: sound,
          options: [
            { value: 'on', label: t('settings.soundOn') },
            { value: 'off', label: t('settings.soundOff') },
          ],
          onChange: setSoundSetting,
        }),
      ],
    },
    {
      id: 'about',
      title: t('settings.sectionAbout'),
      items: [
        {
          kind: 'info',
          id: 'version',
          title: t('settings.version'),
          // `version` of app.json: the versionName on Android, CFBundleShortVersionString on iOS.
          value: Constants.expoConfig?.version ?? t('settings.versionUnknown'),
        },
      ],
    },
  ];
}
