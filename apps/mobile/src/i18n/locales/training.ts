/**
 * Texts of the training cards: `src/components/TrainingCards.tsx`.
 * Keys are `training.<key>`.
 *
 * Families: `result.*` what a used card did, `waste.*` the question before a
 * card goes past the top level, `panel.*` the block on the player profile,
 * `dialog.*` the sheet opened from the shop. In every text `card` is the name
 * of the training card and `name` the name of the player; both come from data.
 */
import { defineLocale } from '../define';

export const training = defineLocale({
  // What a used card did (TrainingResult).
  'result.levelUp': { vi: '+{exp} EXP, cấp {from} lên {to}.', en: '+{exp} EXP, level {from} to {to}.' },
  'result.sameLevel': { vi: '+{exp} EXP, cấp {level}.', en: '+{exp} EXP, level {level}.' },
  'result.namedLevelUp': {
    vi: '{name}: +{exp} EXP, cấp {from} lên {to}.',
    en: '{name}: +{exp} EXP, level {from} to {to}.',
  },
  'result.namedSameLevel': {
    vi: '{name}: +{exp} EXP, cấp {level}.',
    en: '{name}: +{exp} EXP, level {level}.',
  },
  /** Potential points the new levels gave (logic.md 5.8). */
  'result.points': {
    vi: 'Thêm {count} điểm tiềm năng. Bấm Cộng điểm trong hồ sơ cầu thủ để nâng chỉ số.',
    en: {
      one: '{count} more potential point. Tap Add points in the player profile to raise attributes.',
      other: '{count} more potential points. Tap Add points in the player profile to raise attributes.',
    },
  },
  'result.wasted': {
    vi: 'Đã đạt cấp {level}, {exp} EXP dư không được tính.',
    en: 'Level {level} reached; the extra {exp} EXP was not counted.',
  },
  'result.repeated': {
    vi: 'Lần bấm này đã được xử lý trước đó, thẻ không bị trừ thêm.',
    en: 'This tap was already handled; no extra card was taken.',
  },

  // Before a card goes past the top level (logic.md 5.9 SH4).
  'waste.title': { vi: 'Dùng thẻ vượt cấp {level}?', en: 'Use the card past level {level}?' },
  'waste.message': {
    vi: '{card} cộng {exp} EXP nhưng {name} chỉ nhận được {gained}. {wasted} EXP dư sẽ mất.',
    en: '{card} adds {exp} EXP but {name} can only take {gained}. The extra {wasted} EXP will be lost.',
  },
  'waste.confirm': { vi: 'Vẫn dùng', en: 'Use anyway' },
  'waste.confirmCard': { vi: 'Vẫn dùng thẻ', en: 'Use card anyway' },
  'waste.cancel': { vi: 'Giữ thẻ', en: 'Keep the card' },

  // The block on the player profile (TrainingCardPanel).
  'panel.a11y': { vi: 'Dùng thẻ huấn luyện', en: 'Use training cards' },
  'panel.title': { vi: 'Thẻ huấn luyện', en: 'Training cards' },
  'panel.atMax': {
    vi: 'Đã đạt cấp {level}, không cần thêm EXP.',
    en: 'Level {level} reached; no more EXP is needed.',
  },
  'panel.checking': { vi: 'Đang xem kho thẻ…', en: 'Checking the card inventory…' },
  'panel.reload': { vi: 'Tải lại kho thẻ', en: 'Reload card inventory' },
  'panel.empty': {
    vi: 'Chưa có thẻ huấn luyện. Mua thẻ trong Shop rồi quay lại đây để dùng.',
    en: 'No training cards yet. Buy cards in the Shop, then come back here to use them.',
  },
  'panel.openShop': { vi: 'Mở Shop', en: 'Open Shop' },
  /** A card's row: this sentence, a space, then one of the four `panel.gain*` texts. */
  'panel.cardsLeft': { vi: 'Còn {count} thẻ.', en: { one: '{count} card left.', other: '{count} cards left.' } },
  'panel.gain': { vi: '+{exp} EXP', en: '+{exp} EXP' },
  'panel.gainLevelUp': { vi: '+{exp} EXP, lên cấp {level}', en: '+{exp} EXP, up to level {level}' },
  'panel.gainWaste': { vi: '+{exp} EXP, dư {wasted} EXP', en: '+{exp} EXP, {wasted} EXP extra' },
  'panel.gainLevelUpWaste': {
    vi: '+{exp} EXP, lên cấp {level}, dư {wasted} EXP',
    en: '+{exp} EXP, up to level {level}, {wasted} EXP extra',
  },
  'panel.use': { vi: 'Dùng', en: 'Use' },
  'panel.useA11y': { vi: 'Dùng {card} cho {name}', en: 'Use {card} on {name}' },

  // From the shop: choose the player who gets the card (UseCardDialog).
  'dialog.hint': {
    vi: '+{exp} EXP, còn {count} thẻ. Chọn cầu thủ để dùng.',
    en: {
      one: '+{exp} EXP, {count} card left. Pick a player to use it on.',
      other: '+{exp} EXP, {count} cards left. Pick a player to use it on.',
    },
  },
  'dialog.previewLevelUp': {
    vi: '{name}: +{exp} EXP, cấp {from} lên {to}.',
    en: '{name}: +{exp} EXP, level {from} to {to}.',
  },
  'dialog.previewSameLevel': {
    vi: '{name}: +{exp} EXP, vẫn cấp {level}.',
    en: '{name}: +{exp} EXP, still level {level}.',
  },
  /** Follows one of the two previews above, after a space. */
  'dialog.previewWaste': {
    vi: 'Vượt cấp {level}: {exp} EXP dư sẽ mất.',
    en: 'Past level {level}: the extra {exp} EXP will be lost.',
  },
  'dialog.outOfCards': {
    vi: 'Đã hết {card}. Đóng bảng này rồi mua thêm trong Shop.',
    en: 'No {card} left. Close this sheet and buy more in the Shop.',
  },
  'dialog.use': { vi: 'Dùng thẻ', en: 'Use card' },
  'dialog.loadingPlayers': { vi: 'Đang tải danh sách cầu thủ…', en: 'Loading the player list…' },
  'dialog.reloadPlayers': { vi: 'Tải lại danh sách', en: 'Reload the list' },
  'dialog.noPlayers': {
    vi: 'Đội chưa có cầu thủ nào. Quay Gacha để chiêu mộ rồi quay lại dùng thẻ.',
    en: 'Your team has no players yet. Spin in Gacha to sign one, then come back to use the card.',
  },
  /** `position` is a position code. */
  'dialog.playerA11y': { vi: '{name}, {position}, cấp {level}', en: '{name}, {position}, level {level}' },
  'dialog.playerMaxA11y': {
    vi: '{name}, {position}, cấp {level}, tối đa',
    en: '{name}, {position}, level {level}, max',
  },
  'dialog.level': { vi: 'Cấp {level}', en: 'Level {level}' },
  'dialog.levelMax': { vi: 'Cấp {level}, tối đa', en: 'Level {level}, max' },
});
