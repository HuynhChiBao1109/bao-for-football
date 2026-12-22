/**
 * Texts of the kits: `src/features/club`, `src/lib/kit.ts` and
 * `src/components/KitShirt.tsx`. Keys are `kit.<key>`.
 *
 * The Vietnamese rule messages (`errorNumberUnreadable`, `errorPatternHidden`,
 * `errorClash`) and the two kit labels are the words of the server
 * (apps/server/src/modules/team/team-kit.util.ts);
 * apps/server/test/kit-shirt-number.test.js keeps them equal.
 */
import { defineLocale } from '../define';

export const kit = defineLocale({
  // lib/kit.ts: the patterns, by the code the server stores.
  'pattern.solid': { vi: 'Trơn', en: 'Plain' },
  'pattern.stripes': { vi: 'Sọc dọc', en: 'Stripes' },
  'pattern.hoops': { vi: 'Sọc ngang', en: 'Hoops' },
  'pattern.halves': { vi: 'Hai nửa', en: 'Halves' },
  'pattern.sash': { vi: 'Dải chéo', en: 'Sash' },

  // lib/kit.ts: the 16 colours of the palette, by the server's name of each (KIT_COLOURS).
  'colour.white': { vi: 'Trắng', en: 'White' },
  'colour.grey': { vi: 'Xám', en: 'Grey' },
  'colour.ink': { vi: 'Xanh đen', en: 'Blue-black' },
  'colour.red': { vi: 'Đỏ', en: 'Red' },
  'colour.maroon': { vi: 'Đỏ đô', en: 'Maroon' },
  'colour.orange': { vi: 'Cam', en: 'Orange' },
  'colour.gold': { vi: 'Vàng', en: 'Yellow' },
  'colour.lime': { vi: 'Xanh chanh', en: 'Lime' },
  'colour.green': { vi: 'Xanh lá', en: 'Green' },
  'colour.teal': { vi: 'Xanh cổ vịt', en: 'Teal' },
  'colour.cyan': { vi: 'Xanh ngọc', en: 'Cyan' },
  'colour.sky': { vi: 'Xanh da trời', en: 'Sky blue' },
  'colour.blue': { vi: 'Xanh dương', en: 'Blue' },
  'colour.navy': { vi: 'Xanh than', en: 'Navy' },
  'colour.purple': { vi: 'Tím', en: 'Purple' },
  'colour.pink': { vi: 'Hồng', en: 'Pink' },

  // lib/kit.ts: the two kits and the rules a kit must pass (KT4, KT5).
  'label.home': { vi: 'Áo sân nhà', en: 'Home kit' },
  'label.away': { vi: 'Áo sân khách', en: 'Away kit' },
  errorNumberUnreadable: {
    vi: '{label}: màu số quá gần màu chính nên khó đọc. Hãy chọn màu số khác.',
    en: '{label}: the number colour is too close to the main colour to read. Choose another number colour.',
  },
  errorPatternHidden: {
    vi: '{label}: màu phụ quá gần màu chính nên không thấy hoa văn. Hãy chọn màu phụ khác hoặc kiểu trơn.',
    en: '{label}: the second colour is too close to the main colour, so the pattern does not show. Choose another second colour or the plain pattern.',
  },
  errorClash: {
    vi: 'Áo sân khách quá giống áo sân nhà. Hãy chọn màu khác để đổi áo được khi trùng màu với đối thủ.',
    en: 'The away kit is too similar to the home kit. Choose other colours so you can change kit when your colours clash with the opponent.',
  },

  // components/KitShirt.tsx: what a screen reader says of one shirt. Names come in lower case.
  shirtA11y: {
    vi: 'kiểu {pattern}, màu chính {primary}, màu phụ {secondary}',
    en: '{pattern} pattern, main colour {primary}, second colour {secondary}',
  },
  shirtNumberedA11y: {
    vi: 'kiểu {pattern}, màu chính {primary}, màu phụ {secondary}, số {number} màu {numberColour}',
    en: '{pattern} pattern, main colour {primary}, second colour {secondary}, number {number} in {numberColour}',
  },
  shirtLabelledA11y: {
    vi: '{label}, kiểu {pattern}, màu chính {primary}, màu phụ {secondary}',
    en: '{label}, {pattern} pattern, main colour {primary}, second colour {secondary}',
  },
  shirtLabelledNumberedA11y: {
    vi: '{label}, kiểu {pattern}, màu chính {primary}, màu phụ {secondary}, số {number} màu {numberColour}',
    en: '{label}, {pattern} pattern, main colour {primary}, second colour {secondary}, number {number} in {numberColour}',
  },

  // features/club/KitScreen.tsx: the kit editor.
  title: { vi: 'Áo đấu', en: 'Kit' },
  titleHint: { vi: 'Áo sân nhà và sân khách của {team}.', en: 'The home and away kits of {team}.' },
  sideHome: { vi: 'Sân nhà', en: 'Home' },
  sideAway: { vi: 'Sân khách', en: 'Away' },
  goalkeeperKit: { vi: 'Áo thủ môn', en: 'Goalkeeper kit' },
  goalkeeper: { vi: 'Thủ môn', en: 'Goalkeeper' },
  goalkeeperHint: {
    vi: 'Áo thủ môn tự chọn màu để khác cả hai áo. Khi áo sân nhà của hai đội trùng màu, đội khách mặc áo sân khách.',
    en: 'The goalkeeper kit picks its own colour to stand apart from both kits. When the home kits of the two teams clash, the away team wears its away kit.',
  },
  describeSolid: { vi: '{pattern}, {primary}, viền {secondary}', en: '{pattern}, {primary}, {secondary} trim' },
  describePatterned: { vi: '{pattern}, {primary} và {secondary}', en: '{pattern}, {primary} and {secondary}' },
  patternTitle: { vi: 'Kiểu áo', en: 'Pattern' },
  patternA11y: { vi: 'Kiểu {pattern}', en: 'Pattern: {pattern}' },
  mainColour: { vi: 'Màu chính', en: 'Main colour' },
  mainColourHint: { vi: 'Màu nền của áo.', en: 'The base colour of the shirt.' },
  secondColour: { vi: 'Màu phụ', en: 'Second colour' },
  secondColourHint: {
    vi: 'Màu của hoa văn, cổ áo và viền tay áo.',
    en: 'The colour of the pattern, collar and sleeve trim.',
  },
  numberColour: { vi: 'Màu số', en: 'Number colour' },
  numberColourHint: {
    vi: 'Màu bị làm mờ là màu khó đọc trên màu chính.',
    en: 'A faded colour is hard to read on the main colour.',
  },
  colourBlockedA11y: { vi: '{colour}, khó đọc trên màu chính', en: '{colour}, hard to read on the main colour' },
  numberColourChanged: {
    vi: 'Màu số đã đổi sang {colour} để đọc được trên màu chính mới.',
    en: 'The number colour changed to {colour} so it can be read on the new main colour.',
  },
  save: { vi: 'Lưu áo đấu', en: 'Save kit' },
  saving: { vi: 'Đang lưu áo đấu…', en: 'Saving kit…' },
  saved: { vi: 'Đã lưu áo đấu.', en: 'Kit saved.' },
  restoreDefault: { vi: 'Về áo mặc định', en: 'Restore default kit' },
  defaultRestored: {
    vi: 'Đã đưa cả hai áo về mặc định. Bấm Lưu áo đấu để giữ thay đổi.',
    en: 'Both kits restored to default. Press Save kit to keep the change.',
  },
  loadFailed: { vi: 'Chưa tải được áo đấu', en: 'Could not load the kit' },
  loading: { vi: 'Đang tải áo đấu…', en: 'Loading kit…' },
});
