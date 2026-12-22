# B4F mobile

Ứng dụng di động (iOS, Android) của B4F (Bao For Football), viết bằng React Native với Expo SDK 58 và expo-router.
Nó nối với máy chủ trò chơi ở `apps/server`: API, socket trận đấu và tài khoản.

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
| `npm run sync-assets` | ghi lại bảng ảnh (`src/lib/assetRegistry.ts`) sau khi thêm, bớt ảnh trong `assets/game` |
| `node scripts/make-whistles.mjs` | tạo lại tiếng còi trọng tài |

## Cấu trúc

- `src/app` các route (expo-router). Mỗi file chỉ gọi một màn hình trong `src/features`.
- `src/features` các màn hình: `auth`, `hub`, `squad`, `modes`, `players`, `market`, `onboarding`.
- `src/match` sân đấu trực tiếp, bảng tỉ số, kết quả.
- `src/components` phần dùng chung giữa các màn hình.
- `src/ui`, `src/theme` bộ giao diện và màu, chữ.
- `src/hooks`, `src/lib`, `src/types`, `src/enums` kiểu dữ liệu, hook và lời gọi API, lấy từ bản web cũ và giữ nguyên tên.
- `assets/brand` logo B4F (SVG gốc); `assets/images` là bản PNG của chúng cho biểu tượng ứng dụng và màn chờ.
- `assets/game` logo CLB, cờ, huy hiệu đội, icon kỹ năng.
- `src/tutorial`, `src/onboarding` phần mở đầu và hướng dẫn tân thủ.

Quy ước thiết kế và cách viết thêm màn hình nằm trong `AGENTS.md`.

## Nhận diện

Tên ngắn B4F, nền trắng, mảng cyan `#10C4EE` với chữ xanh mực `#0A2533`. Logo là chữ B4F trên một mảng cyan
nghiêng theo nét chữ, số 4 màu trắng. Muốn đổi logo: sửa các tệp SVG trong `assets/brand`, xuất lại PNG cùng
tên và cùng kích thước vào `assets/images`, rồi build lại app (biểu tượng và màn chờ không đổi qua Expo Go).

## Chưa có

- Trang quản trị. Tài khoản quản trị đăng nhập ở đây chỉ thấy lời nhắc.
- Phòng tập (training room) và chiến dịch AI cũ (`/match/ai`).
- PvP: mới có màn hình "đang cập nhật".
