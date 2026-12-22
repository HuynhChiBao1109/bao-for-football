/**
 * Texts of signing in and creating an account: `src/features/auth`.
 * Keys are `auth.<key>`.
 */
import { defineLocale } from '../define';

export const auth = defineLocale({
  signIn: { vi: 'Đăng nhập', en: 'Sign in' },
  createAccount: { vi: 'Tạo tài khoản', en: 'Create account' },
  pitch: {
    vi: 'Một đội bóng, một chiếc ghế huấn luyện viên. Đội hình, chiến thuật và từng trận đấu là của bạn.',
    en: 'One club, one seat in the dugout. The lineup, the tactics and every match are yours.',
  },

  username: { vi: 'Tên đăng nhập', en: 'Username' },
  password: { vi: 'Mật khẩu', en: 'Password' },
  passwordAgain: { vi: 'Nhập lại mật khẩu', en: 'Password again' },

  errorMissing: { vi: 'Nhập tên đăng nhập và mật khẩu.', en: 'Enter your username and password.' },
  errorPasswordMismatch: { vi: 'Mật khẩu nhập lại không khớp.', en: 'The two passwords do not match.' },
  accountCreated: {
    vi: 'Đã tạo tài khoản. Nhập mật khẩu để đăng nhập.',
    en: 'Account created. Enter your password to sign in.',
  },

  // Development builds only: which game server the app talks to.
  serverLine: { vi: 'Máy chủ: {host}', en: 'Server: {host}' },
  serverChange: { vi: 'Đổi', en: 'Change' },
  serverTitle: { vi: 'Máy chủ trò chơi', en: 'Game server' },
  serverHint: {
    vi: 'Chỉ có ở bản phát triển. Để trống để dùng địa chỉ mặc định.',
    en: 'Development builds only. Leave it empty to use the default address.',
  },
  serverUseDefault: { vi: 'Dùng mặc định', en: 'Use default' },
  serverSave: { vi: 'Lưu địa chỉ', en: 'Save address' },
  serverAddress: { vi: 'Địa chỉ API', en: 'API address' },
  serverAddressHint: {
    vi: 'Ví dụ http://192.168.1.10:3002 khi chạy máy chủ trên máy tính cùng mạng Wi-Fi.',
    en: 'For example http://192.168.1.10:3002 when the server runs on a computer on the same Wi-Fi.',
  },
});
