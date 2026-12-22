# REDLOCK mobile

Ứng dụng di động (iOS, Android) của REDLOCK, viết bằng React Native với Expo SDK 58 và expo-router.
Nó dùng chung máy chủ với bản web (`apps/server`): cùng API, cùng socket trận đấu, cùng tài khoản.

## Chạy thử

```bash
cd apps/mobile
npm install
cp .env.example .env.local   # trỏ tới máy chủ trên máy bạn, hoặc xoá dòng để dùng máy chủ chính thức
npx expo start
```

Mở bằng Expo Go hoặc bản development build (`npx expo run:android`, `npx expo run:ios`).
Trên điện thoại thật, `localhost` trong `.env.local` được tự đổi thành địa chỉ máy tính đang chạy Expo,
nên điện thoại và máy tính chỉ cần chung mạng Wi-Fi. Ở bản phát triển, màn đăng nhập có mục "Máy chủ"
để đổi địa chỉ API mà không cần build lại.

Máy chủ phải dùng cùng định dạng socket với app (`SOCKET_WIRE_FORMAT`, mặc định `msgpack`).

## Lệnh

| Lệnh | Việc |
| --- | --- |
| `npx expo start` | chạy app |
| `npm run typecheck` | kiểm tra kiểu |
| `npm run lint` | lint |
| `npm run sync-assets` | chép lại logo CLB, cờ, huy hiệu, icon skill từ `apps/web/public` |
| `node scripts/make-whistles.mjs` | tạo lại tiếng còi trọng tài |

## Cấu trúc

- `src/app` các route (expo-router). Mỗi file chỉ gọi một màn hình trong `src/features`.
- `src/features` các màn hình: `auth`, `hub`, `squad`, `modes`, `players`, `market`, `onboarding`.
- `src/match` sân đấu trực tiếp, bảng tỉ số, kết quả.
- `src/components` phần dùng chung giữa các màn hình.
- `src/ui`, `src/theme` bộ giao diện và màu, chữ.
- `src/hooks`, `src/lib`, `src/types`, `src/enums` chép từ `apps/web` (giữ nguyên tên và nội dung để dễ đồng bộ).
- `src/tutorial`, `src/onboarding` phần mở đầu và hướng dẫn tân thủ.

Quy ước thiết kế và cách viết thêm màn hình nằm trong `AGENTS.md`.

## Khác với bản web

- Trang quản trị chỉ có trên web. Tài khoản quản trị đăng nhập ở đây sẽ được nhắc dùng bản web.
- Phòng tập (training room) và chiến dịch AI cũ (`/match/ai`) không có lối vào từ sảnh web nên chưa đưa sang.
- PvP đang "sắp ra mắt" như trên web.
