/**
 * Texts of the Settings screen and the language toggle: `src/features/settings`.
 * Keys are `settings.<key>`.
 *
 * The names of the languages themselves are not here: each is shown in its own
 * language whatever the current one is (`LANGUAGES` in `../language`).
 */
import { defineLocale } from '../define';

export const settings = defineLocale({
  title: { vi: 'Cài đặt', en: 'Settings' },

  sectionGeneral: { vi: 'Chung', en: 'General' },
  language: { vi: 'Ngôn ngữ', en: 'Language' },
  languageHint: {
    vi: 'Đổi là áp dụng ngay cho cả trò chơi.',
    en: 'A change applies to the whole game right away.',
  },
  sound: { vi: 'Âm thanh trận đấu', en: 'Match sound' },
  soundHint: {
    vi: 'Tiếng còi, cú đá và khán giả. Máy đang để im lặng thì trận đấu cũng im lặng.',
    en: 'Whistles, kicks and the crowd. A phone on silent keeps the match silent too.',
  },
  soundOn: { vi: 'Bật', en: 'On' },
  soundOff: { vi: 'Tắt', en: 'Off' },

  sectionAbout: { vi: 'Thông tin', en: 'About' },
  version: { vi: 'Phiên bản', en: 'Version' },
  versionUnknown: { vi: 'Chưa rõ', en: 'Unknown' },
});
