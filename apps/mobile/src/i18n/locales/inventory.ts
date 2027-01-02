/** Texts of the bag: `src/features/inventory`. Keys are `inventory.<key>`. */
import { defineLocale } from '../define';

export const inventory = defineLocale({
  title: { vi: 'Vật phẩm', en: 'Items' },
  hint: { vi: 'Chọn một vật phẩm để xem và dùng.', en: 'Choose an item to see it and use it.' },
  loading: { vi: 'Đang tải túi đồ', en: 'Loading your items' },
  loadFailed: { vi: 'Chưa tải được túi đồ', en: 'Could not load your items' },
  stale: {
    vi: 'Chưa cập nhật được túi đồ, số lượng có thể đã cũ. {message}',
    en: 'Could not refresh your items, the numbers may be out of date. {message}',
  },
  gridA11y: { vi: 'Túi đồ', en: 'Your items' },
  itemA11y: { vi: '{name}, có {count}', en: '{name}, {count} owned' },
  emptyTitle: { vi: 'Túi đồ đang trống', en: 'You have no items yet' },
  emptyHint: {
    vi: 'Qua màn Story, Du đấu để nhận thẻ huấn luyện, hoặc mua trong Shop.',
    en: 'Clear Story and Tour stages to earn training cards, or buy them in the Shop.',
  },
  openShop: { vi: 'Mở Shop', en: 'Open the Shop' },
  buyMore: { vi: 'Mua thêm', en: 'Buy more' },
  exp: { vi: '+{exp} EXP mỗi thẻ', en: '+{exp} EXP per card' },
});
