<div align="center">

<img src="apps/mobile/assets/brand/b4f-mark.svg" alt="B4F" width="168" />

# Bao For Football

**B4F** là game quản lý bóng đá trực tuyến: bạn lập câu lạc bộ, xếp đội hình, chọn chiến thuật,
rồi xem trận đấu 11 đấu 11 diễn ra trực tiếp.

</div>

## Tên và nhận diện

Tên đầy đủ là Bao For Football, tên ngắn là **B4F** (số 4 đọc là "for"). Trong ứng dụng, trên
biểu tượng và trong tài liệu đều dùng tên ngắn.

| | |
| --- | --- |
| Màu chủ đạo | Cyan `#10C4EE` trên nền trắng `#FFFFFF`, chữ xanh mực `#0A2533` |
| Logo | Chữ B4F trên một mảng cyan nghiêng theo nét chữ, số 4 màu trắng |
| Tệp logo | [apps/mobile/assets/brand](apps/mobile/assets/brand) (SVG gốc), `apps/mobile/assets/images` (PNG cho biểu tượng ứng dụng) |
| Bảng màu đầy đủ | [apps/mobile/src/theme/index.ts](apps/mobile/src/theme/index.ts), cách dùng ở [apps/mobile/AGENTS.md](apps/mobile/AGENTS.md) |

## Trò chơi

Người chơi là huấn luyện viên. Tài khoản mới chọn logo, đặt tên câu lạc bộ và tên mình, nhận một
đội khởi đầu 18 cầu thủ, rồi được trợ lý dẫn qua trận đầu tiên.

Trận đấu không được tính trước. Máy chủ mô phỏng từng nhịp (tick): mỗi nhịp sinh ra từ trạng thái
của nhịp trước cộng với lệnh của huấn luyện viên, rồi gửi tới người xem qua Socket.IO. Đổi chiến
thuật giữa trận có tác dụng từ nhịp kế tiếp.

| Phần | Trạng thái | Nội dung |
| --- | --- | --- |
| Story | Chơi được | 5 chương, 50 màn. Mỗi màn là một trận có mục tiêu riêng, kèm hội thoại trước và sau trận |
| Du đấu | Chơi được | Đá giao hữu qua 8 quốc gia, thắng hết một nước thì mở nước kế |
| Đội hình và chiến thuật | Chơi được | Sơ đồ, vị trí từng cầu thủ, lối chơi của huấn luyện viên, chỉnh được cả trong trận |
| Cầu thủ | Chơi được | Chỉ số, kỹ năng riêng, lối chơi cá nhân, lên cấp bằng EXP sau trận hoặc thẻ huấn luyện |
| Gacha | Chơi được | Quay banner để chiêu mộ cầu thủ |
| Shop | Chơi được | Mua thẻ huấn luyện bằng ngân sách đội |
| Điểm danh 7 ngày | Chơi được | Quà mỗi ngày, ngày 1 và ngày 7 là cầu thủ đặc biệt |
| PvP | Chưa làm | Mới có màn hình "đang cập nhật" |
| Sân tập | Chưa mở | Máy chủ đã có mã, ứng dụng chưa có lối vào |
| Giải đấu, vô địch | Chưa làm | |

Luật chi tiết của từng phần nằm ở [logic.md](logic.md), mục 1.

## Trong kho mã có gì

```
apps/
  server/    API, engine mô phỏng trận đấu, Socket.IO (NestJS)
  mobile/    ứng dụng di động (Expo, React Native)
story/       nội dung và ảnh của chế độ Story, máy chủ đọc trực tiếp
scripts/     sinh dữ liệu, sinh ảnh, khởi động Docker
deployments/ docker-compose cho MySQL, Redis và API
```

Hai ứng dụng độc lập, mỗi thư mục có `package.json` riêng. Không có workspace ở gốc, nên cài và chạy
lệnh trong từng thư mục.

| Ứng dụng | Công nghệ chính |
| --- | --- |
| `apps/server` | NestJS 10, TypeORM, MySQL 8, Redis, Socket.IO (gói tin MessagePack), Swagger |
| `apps/mobile` | Expo SDK 58, React Native, expo-router, TanStack Query |

Bản web trước đây (`apps/web`) không còn trong kho. Kiểu dữ liệu, hook và lời gọi API của nó nằm
lại trong `apps/mobile/src`, nên [logic.md](logic.md) và [ui.md](ui.md) vẫn còn nhắc tới đường dẫn `apps/web`.

## Chạy trên máy

Cần Node.js 22 trở lên, MySQL 8 và Redis 7. Hai dịch vụ sau có sẵn trong docker-compose.

**1. Biến môi trường.** Chép `.env.example` ở gốc thành `.env` rồi sửa cho máy của bạn.

```bash
cp .env.example .env
```

**2. MySQL và Redis.**

```bash
docker compose --env-file .env -f deployments/docker/docker-compose.yml up -d mysql redis
```

**3. Máy chủ.** Lần chạy đầu tự tạo cơ sở dữ liệu và các bảng.

```bash
cd apps/server
npm install
npm run dev
```

API ở `http://localhost:3001` (đổi bằng `HOST_PORT`), tài liệu Swagger ở `/api`.

**4. Dữ liệu.** Chạy một lần sau khi máy chủ đã tạo bảng, và chạy lại mỗi khi kéo mã có migration mới.

```bash
cd apps/server
npm run migration:run   # các thay đổi cấu trúc và dữ liệu (TypeORM)
npm run migrate         # nạp quốc gia, giải đấu, câu lạc bộ, cầu thủ, kỹ năng, banner, đội BOT
```

`npm run migrate` cũng tạo một tài khoản quản trị mặc định (xem `migrateAdminUser` trong
`apps/server/src/database/migrations/migrate.js`). Đổi mật khẩu của nó trước khi đưa lên môi trường thật.

**5. Ứng dụng.** Đặt `EXPO_PUBLIC_API_BASE_URL` trong `apps/mobile/.env.local` trỏ về máy chủ, rồi:

```bash
cd apps/mobile
npm install
npx expo start
```

Chi tiết ở [apps/mobile/README.md](apps/mobile/README.md).

## Lệnh thường dùng

| Ở đâu | Lệnh | Việc |
| --- | --- | --- |
| `apps/server` | `npm run dev` | Chạy máy chủ, tự nạp lại khi sửa mã |
| | `npm run build` rồi `npm run start:prod` | Bản chạy thật |
| | `npm run test:match` | Các bài kiểm tra engine trận đấu |
| | `node --test test/*.test.js` | Mọi bài kiểm tra, gồm cả Story và Du đấu |
| | `npm run sim:batch` | Mô phỏng 200 trận rồi so với số liệu gốc |
| | `npm run sim:baseline` | Ghi lại số liệu gốc sau một thay đổi có chủ đích |
| `apps/mobile` | `npx expo start` | Chạy ứng dụng |
| | `npm run typecheck`, `npm run lint` | Kiểm tra kiểu, soát lỗi mã |
| | `npm run sync-assets` | Ghi lại bảng ảnh sau khi thêm, bớt ảnh trong `assets/game` |

## Sửa engine trận đấu

Engine nằm trong `apps/server/src/modules/match`. Mọi thay đổi đều qua hai bước kiểm tra:

1. `npm run sim:batch`: cùng một hạt giống luôn cho cùng một trận, nên một thay đổi chỉ sắp xếp lại
   mã phải cho ra đúng những trận như trước. Thay đổi về cách chơi thì xem bảng số liệu lệch bao nhiêu.
2. `node --test test/*.test.js`.

Khi thay đổi cách chơi là có chủ đích, ghi lại số liệu gốc bằng `npm run sim:baseline`.

## Viết nội dung Story

Chữ, hồ sơ cốt truyện và ảnh đều ở thư mục `story/`. Máy chủ đọc thẳng `story/story.md` và đọc lại
khi tệp đổi, nên sửa truyện không cần đóng gói lại. Cách viết và cách thêm ảnh ở
[story/README.md](story/README.md).

## Tài liệu

| Tệp | Nội dung |
| --- | --- |
| [logic.md](logic.md) | Mã đang làm gì: chế độ chơi, sân, bóng, cầu thủ, chiến thuật, kỹ năng, AI di chuyển, máy chủ, hiển thị. Có mục "Vấn đề đã biết" |
| [plan.md](plan.md) | Kế hoạch phát triển engine theo từng giai đoạn |
| [scenarios.md](scenarios.md) | Danh mục tình huống trên sân và quyết định mong đợi, dùng làm đề bài cho bài kiểm tra |
| [ui.md](ui.md) | Hệ thống giao diện của bản web cũ (đỏ và đen), giữ lại để tham khảo |
| [issue.md](issue.md) | Ghi chú các vấn đề gặp khi chơi thử |
| [story/README.md](story/README.md) | Cách viết chương, màn, hội thoại và thêm ảnh cho Story |
| [apps/mobile/README.md](apps/mobile/README.md) | Cách chạy ứng dụng di động |
| [apps/mobile/AGENTS.md](apps/mobile/AGENTS.md) | Cấu trúc mã và quy ước thiết kế của ứng dụng di động |

## Biến môi trường

| Biến | Dùng ở | Ý nghĩa |
| --- | --- | --- |
| `HOST_PORT` | Máy chủ | Cổng API, mặc định 3001 |
| `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD` | Máy chủ | Kết nối MySQL |
| `REDIS_HOST`, `REDIS_PORT` | Máy chủ | Kết nối Redis |
| `JWT_SECRET` | Máy chủ | Khoá ký phiên đăng nhập. Phải đặt giá trị riêng khi chạy thật |
| `SOCKET_WIRE_FORMAT` | Máy chủ | Định dạng gói tin Socket.IO: `msgpack` (mặc định) hoặc `json` |
| `MATCH_SNAPSHOT_DEBUG` | Máy chủ | `true` thì gửi cả dữ liệu gỡ lỗi của AI trong mỗi khung hình trận đấu |
| `DB_DROP_UNMAPPED_TABLES` | Máy chủ | `true` thì khi khởi động sẽ xoá mọi bảng không còn entity. Để `false` trừ khi cố ý dọn bảng |
| `STORY_FILE`, `STORY_ART_DIR` | Máy chủ | Đổi nơi đọc truyện và ảnh Story. Bỏ trống thì dùng thư mục `story/` |
| `EXPO_PUBLIC_API_BASE_URL` | Mobile | Địa chỉ API. Bỏ trống thì dùng máy chủ chính thức |
| `EXPO_PUBLIC_SOCKET_WIRE_FORMAT` | Mobile | Phải giống `SOCKET_WIRE_FORMAT` của máy chủ |

Các biến `VITE_*` trong `.env.example` là của bản web cũ.

## Triển khai

[deployments/docker/docker-compose.yml](deployments/docker/docker-compose.yml) khai báo MySQL, Redis
và API (cổng 3001). Thư mục `story/` được gắn vào API ở chế độ chỉ đọc, nên sửa truyện hay ảnh không
cần đóng gói lại image.

```bash
sh scripts/start-docker.sh
```

Script này khởi động MySQL, chờ nó sẵn sàng, tạo cơ sở dữ liệu nếu chưa có, rồi đóng gói và chạy mọi
dịch vụ trong tệp compose. Nó đọc `.env` ở gốc nếu có. [Jenkinsfile](Jenkinsfile) kéo nhánh `master`
rồi chạy đúng script này.

> Tệp compose còn khai báo dịch vụ `frontend` đóng gói từ `apps/web`. Thư mục đó không còn trong
> kho, nên phải gỡ dịch vụ `frontend` khỏi tệp compose trước, nếu không bước đóng gói sẽ dừng ở đó.

API chính thức ở `apifootball.b4f.site`. Ứng dụng di động trỏ về đó khi không đặt `EXPO_PUBLIC_API_BASE_URL`.
