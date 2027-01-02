/**
 * Words shared by the whole app: the UI kit (`src/ui`), the app shell
 * (`src/app`, the dock), `src/components/BootScreen.tsx` and the errors of
 * `src/lib/apiClient.ts`. Keys are `common.<key>`.
 *
 * Any screen may read these keys. Only the owner of this file adds to it: a
 * feature keeps its own texts in its own dictionary.
 */
import { defineLocale } from '../define';

export const common = defineLocale({
  // Actions and states that mean the same on every screen.
  back: { vi: 'Quay lại', en: 'Back' },
  close: { vi: 'Đóng', en: 'Close' },
  cancel: { vi: 'Huỷ', en: 'Cancel' },
  save: { vi: 'Lưu', en: 'Save' },
  continue: { vi: 'Tiếp tục', en: 'Continue' },
  next: { vi: 'Tiếp', en: 'Next' },
  skip: { vi: 'Bỏ qua', en: 'Skip' },
  retry: { vi: 'Thử lại', en: 'Try again' },
  reload: { vi: 'Tải lại', en: 'Reload' },
  loading: { vi: 'Đang tải…', en: 'Loading…' },
  reloading: { vi: 'Đang tải lại…', en: 'Reloading…' },
  loadFailed: { vi: 'Chưa tải được', en: 'Could not load' },
  signOut: { vi: 'Đăng xuất', en: 'Sign out' },
  yes: { vi: 'Có', en: 'Yes' },
  no: { vi: 'Không', en: 'No' },

  // The dock.
  tabHome: { vi: 'Sảnh', en: 'Home' },
  tabLineup: { vi: 'Đội hình', en: 'Lineup' },
  tabPlayers: { vi: 'Cầu thủ', en: 'Players' },
  tabInventory: { vi: 'Vật phẩm', en: 'Items' },

  // The shell: while the session is checked, when it cannot be read, and the admin notice.
  bootLabel: { vi: 'Đang vào sân…', en: 'Heading to the pitch…' },
  gateErrorTitle: { vi: 'Chưa vào được câu lạc bộ', en: 'Could not open your club' },
  adminTitle: { vi: 'Tài khoản quản trị', en: 'Admin account' },
  adminBody: {
    vi: 'Trang quản trị chỉ có trên bản web. Đăng xuất rồi đăng nhập bằng tài khoản huấn luyện viên để chơi trên điện thoại.',
    en: 'The admin pages are on the web only. Sign out, then sign in with a coach account to play on your phone.',
  },

  // Errors the app writes itself (the server writes its own, logic.md 29.2 LG4).
  errorSessionExpired: {
    vi: 'Phiên đăng nhập đã hết. Đăng nhập lại để tiếp tục.',
    en: 'Your session has ended. Sign in again to continue.',
  },
  errorNetwork: {
    vi: 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.',
    en: 'Could not reach the server. Check your connection and try again.',
  },
  errorRequest: {
    vi: 'Yêu cầu không thành công. Thử lại sau.',
    en: 'The request did not go through. Try again later.',
  },
  /** After a failed load: the server's own message, then what to do. */
  errorThenReload: {
    vi: '{message} Kiểm tra mạng rồi tải lại.',
    en: '{message} Check your connection and reload.',
  },
});
