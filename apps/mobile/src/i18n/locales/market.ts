/**
 * Texts of the market, Gacha and Shop: `src/features/market` and
 * `src/enums/player.ts`. Keys are `market.<key>`.
 *
 * Gacha, Shop, banner, pity and EXP are the same words in both languages
 * (GLOSSARY.md). "Quay" is "Spin", never "draw": a draw is a match result.
 */
import { defineLocale } from '../define';

export const market = defineLocale({
  // The screen (MarketScreen).
  title: { vi: 'Chợ', en: 'Market' },
  hintGacha: {
    vi: 'Chọn banner rồi quay để nhận cầu thủ mới.',
    en: 'Choose a banner, then spin to get a new player.',
  },
  hintShop: {
    vi: 'Mua thẻ huấn luyện rồi dùng để cộng EXP cho cầu thủ.',
    en: 'Buy training cards, then use them to add EXP to a player.',
  },
  budget: { vi: 'Ngân sách', en: 'Budget' },
  budgetA11y: { vi: 'Ngân sách {amount}', en: 'Budget {amount}' },

  // Card types. The season code of the server has spaces ("special year"); the key writes them as `_`.
  'season.normal': { vi: 'Thường', en: 'Normal' },
  'season.special_year': { vi: 'Mùa giải đặc biệt', en: 'Special Year' },
  'season.special_match': { vi: 'Trận đấu đặc biệt', en: 'Special Match' },
  'season.moment_time': { vi: 'Khoảnh khắc trận đấu', en: 'Moment Time' },
  seasonUnknown: { vi: 'Chưa rõ', en: 'Unknown' },
  // The same types as the options of a picker (enums/player.ts): Vietnamese adds the English name.
  'seasonOption.normal': { vi: 'Bình thường (Normal)', en: 'Normal' },
  'seasonOption.special_year': { vi: 'Mùa giải đặc biệt (Special Year)', en: 'Special Year' },
  'seasonOption.special_match': { vi: 'Trận đấu đặc biệt (Special Match)', en: 'Special Match' },
  'seasonOption.moment_time': { vi: 'Khoảnh khắc trận đấu (Moment Time)', en: 'Moment Time' },

  // Gacha: the banners.
  bannersLoading: { vi: 'Đang tải danh sách banner…', en: 'Loading banners…' },
  bannersLoadFailed: { vi: 'Chưa tải được banner', en: 'Could not load the banners' },
  bannersEmptyTitle: { vi: 'Chưa có banner nào đang mở', en: 'No banner is open' },
  bannersEmptyHint: {
    vi: 'Banner mới sẽ hiện ở đây khi mở. Trong lúc chờ, bạn có thể mua thẻ huấn luyện ở Shop.',
    en: 'New banners show here when they open. Meanwhile, you can buy training cards in the Shop.',
  },
  openShop: { vi: 'Mở Shop', en: 'Open Shop' },
  /** After a failed refresh: the server's own message, then what is on screen. */
  bannersStale: {
    vi: '{message} Đang hiện danh sách banner cũ.',
    en: '{message} Showing the earlier list of banners.',
  },
  bannersA11y: { vi: 'Banner đang mở', en: 'Open banners' },
  bannerOpen: { vi: 'Đang mở', en: 'Open' },
  bannerClosed: { vi: 'Đã đóng', en: 'Closed' },
  bannerSelected: { vi: 'Đã chọn', en: 'Selected' },
  bannerExpires: { vi: 'Hết hạn {date}', en: 'Expires {date}' },
  bannerNoExpiry: { vi: 'Chưa có ngày hết hạn', en: 'No expiry date yet' },
  /** Only on a banner whose spins can give one player (marketFormat `bannerGivesOnePlayer`). */
  bannerOnePlayer: {
    vi: 'Mọi lượt quay đều nhận cùng một cầu thủ.',
    en: 'Every spin gives the same player.',
  },

  // Gacha: progress on the chosen banner. Pity is a count, not a promise.
  totalSpins: { vi: 'Tổng lượt quay', en: 'Total spins' },
  pityHint: {
    vi: 'Pity đếm số lượt quay kể từ cầu thủ đặc biệt gần nhất ở banner {banner}.',
    en: 'Pity counts the spins since the last special player on banner {banner}.',
  },

  // Gacha: spinning.
  spinOne: { vi: 'Quay 1 cầu thủ', en: 'Spin for 1 player' },
  spinAgain: { vi: 'Quay tiếp', en: 'Spin again' },
  /** A label; the figure follows it. It stands under the spin button before and after every spin. */
  spinPrice: { vi: 'Giá mỗi lượt quay', en: 'Price per spin' },

  // Gacha: what one spin gave and cost (GachaResultFacts). Yes and No are `common.yes`, `common.no`.
  resultTitle: { vi: 'Kết quả lượt quay', en: 'Spin result' },
  special: { vi: 'Đặc biệt', en: 'Special' },
  factCardType: { vi: 'Loại thẻ', en: 'Card type' },
  factPityTriggered: { vi: 'Pity kích hoạt', en: 'Pity triggered' },
  factNotYet: { vi: 'Chưa', en: 'Not yet' },
  factGuaranteedSoon: { vi: 'Sắp đến lượt đảm bảo', en: 'Guaranteed spin soon' },
  factCost: { vi: 'Chi phí', en: 'Cost' },
  resultTrace: {
    vi: 'Banner {banner}, mã cầu thủ {playerId}',
    en: 'Banner {banner}, player ID {playerId}',
  },

  // Gacha: the reveal.
  playerImageA11y: { vi: 'Ảnh {name}', en: 'Picture of {name}' },
  revealJoined: { vi: 'Cầu thủ mới đã vào đội của bạn.', en: 'A new player has joined your team.' },
  revealSpecialJoined: {
    vi: 'Cầu thủ đặc biệt đã vào đội của bạn.',
    en: 'A special player has joined your team.',
  },
  revealDone: { vi: 'Xong', en: 'Done' },

  // Gacha: the spins of this session.
  historyTitle: { vi: 'Lịch sử quay', en: 'Spin history' },
  historyEmpty: {
    vi: 'Các lượt quay của phiên này sẽ hiện ở đây. Bấm Quay 1 cầu thủ ở dưới để bắt đầu.',
    en: 'The spins of this session will show here. Tap Spin for 1 player below to start.',
  },
  historyRowLine: { vi: '{banner}, lượt thứ {number}', en: '{banner}, spin {number}' },
  historyRowA11y: { vi: 'Lượt thứ {number}: {name}, {rarity}', en: 'Spin {number}: {name}, {rarity}' },
  historyRowSpecialA11y: {
    vi: 'Lượt thứ {number}: {name}, {rarity}, đặc biệt',
    en: 'Spin {number}: {name}, {rarity}, special',
  },

  // Gacha: why a spin did not happen, and what to do.
  /** logic.md 6.7 SG5: the club owns as many players as it can. */
  errorSquadFull: {
    vi: 'Đội bóng đã đủ {limit} cầu thủ nên không quay thêm được. Lượt này không bị trừ tiền.',
    en: 'Your club already has {limit} players, so you cannot spin again. This spin cost nothing.',
  },
  errorBudget: {
    vi: 'Không đủ ngân sách để quay. Thắng thêm trận để nhận tiền thưởng rồi quay lại.',
    en: 'Not enough budget to spin. Win more matches to earn prize money, then come back.',
  },
  errorBannerEmpty: {
    vi: 'Banner này chưa có cầu thủ để quay. Chọn banner khác.',
    en: 'This banner has no players to spin for yet. Choose another banner.',
  },
  errorNoBanner: { vi: 'Chọn một banner trước khi quay.', en: 'Choose a banner before you spin.' },
  errorNoAccount: {
    vi: 'Chưa tải được tài khoản. Đợi vài giây rồi quay lại.',
    en: 'Could not load your account. Wait a few seconds, then spin again.',
  },
  errorSpinFailed: {
    vi: 'Lượt quay chưa thực hiện được. Thử lại sau ít phút.',
    en: 'The spin did not go through. Try again in a few minutes.',
  },

  // Shop.
  shopLoading: { vi: 'Đang tải shop…', en: 'Loading the Shop…' },
  shopLoadFailed: { vi: 'Chưa tải được shop', en: 'Could not load the Shop' },
  serverSilent: { vi: 'Máy chủ chưa trả lời.', en: 'The server has not answered.' },
  /** After a failed refresh: the server's own message, then what is on screen. */
  shopStale: { vi: '{message} Đang hiện dữ liệu shop cũ.', en: '{message} Showing the earlier Shop data.' },

  // Shop: the catalogue.
  catalogueA11y: { vi: 'Danh mục', en: 'Catalogue' },
  trainingCards: { vi: 'Thẻ huấn luyện', en: 'Training cards' },
  catalogueEmpty: {
    vi: 'Shop chưa bán thẻ nào. Quay lại sau khi có hàng mới.',
    en: 'The Shop has no cards for sale yet. Come back when new stock arrives.',
  },
  /** A label; the figure follows it. */
  pricePerCard: { vi: 'Giá mỗi thẻ', en: 'Price per card' },
  /** A label; the number of cards follows it. */
  owned: { vi: 'Đang có', en: 'Owned' },
  quantityA11y: { vi: 'Số lượng', en: 'Quantity' },
  quantityLessA11y: { vi: 'Bớt một', en: 'One fewer' },
  quantityMoreA11y: { vi: 'Thêm một', en: 'One more' },
  buy: { vi: 'Mua', en: 'Buy' },
  buyA11y: { vi: 'Mua {quantity} {name} với giá {price}', en: 'Buy {quantity} {name} for {price}' },
  cannotAfford: {
    vi: 'Không đủ ngân sách cho số lượng này. Giảm số lượng, hoặc thắng thêm trận để có tiền.',
    en: 'Not enough budget for this quantity. Lower the quantity, or win more matches to earn money.',
  },
  bought: {
    vi: 'Đã mua {quantity} {name} ({price}). Đang có {count} thẻ.',
    en: {
      one: 'Bought {quantity} {name} ({price}). You have {count} card.',
      other: 'Bought {quantity} {name} ({price}). You have {count} cards.',
    },
  },
  boughtRepeated: {
    vi: 'Lần mua này đã được xử lý trước đó: đang có {owned} {name}.',
    en: 'This purchase was already processed: you have {owned} {name}.',
  },

  // Shop: the cards you own.
  inventoryA11y: { vi: 'Kho thẻ', en: 'Card inventory' },
  inventoryTitle: { vi: 'Kho thẻ của bạn', en: 'Your card inventory' },
  inventoryEmpty: {
    vi: 'Chưa có thẻ nào. Mua thẻ ở danh mục bên trên.',
    en: 'No cards yet. Buy cards from the catalogue above.',
  },
  ownedLine: {
    vi: 'Có {count} thẻ, mỗi thẻ +{exp} EXP',
    en: { one: '{count} card, +{exp} EXP each', other: '{count} cards, +{exp} EXP each' },
  },
  use: { vi: 'Dùng', en: 'Use' },
  useA11y: { vi: 'Dùng {name} cho một cầu thủ', en: 'Use {name} on a player' },
});
