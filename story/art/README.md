# story/art – ảnh của chế độ Story

Server phục vụ thư mục này ở `/story-art` và tự gắn ảnh vào từng bước hội thoại (logic.md 1.8 S14):

- **Chân dung:** câu thoại `**Tên (cảm xúc):** …` → `characters/<nhân vật>/<cảm xúc>.svg`. Nhân vật được nhận ra theo `names` trong `manifest.json`. Không ghi cảm xúc, hoặc chưa có file cho cảm xúc đó, thì dùng `binh-thuong`.
- **Ảnh nền:** thẻ `[Cảnh: …]` → `scenes/<bối cảnh>.svg`. Bối cảnh là mục **đầu tiên** trong `scenes` của manifest có một từ khoá xuất hiện trên thẻ cảnh (so không dấu, theo nguyên từ; `a+b` nghĩa là phải có cả hai). Vì thế các bối cảnh cụ thể ("mưa", "đêm", "nội bộ") đứng trước bối cảnh chung ("sân vận động").

## Kích thước

| Loại | Khung | Ghi chú |
|---|---|---|
| Chân dung | 600 × 800, nền trong suốt | Nửa người, từ đỉnh đầu tới giữa đùi. Tâm đầu x = 300, mắt ở y ≈ 170, cằm ở y ≈ 262, thắt lưng ở y ≈ 600. Mọi nhân vật cùng khung để giao diện xếp thẳng hàng. Huy hiệu tên cắt mặt theo toạ độ này (mobile `FaceBadge`) |
| Ảnh nền | 1600 × 900 | Giao diện phủ tối 35% dưới cùng (hộp thoại) và dải trên cùng. Chi tiết chính nên nằm ở khoảng 60% phía trên. Không có chữ trong ảnh |

## Cảm xúc

| id | Ghi trong truyện | Nét mặt |
|---|---|---|
| `binh-thuong` | (không ghi) | Thả lỏng |
| `vui` | `(vui)` | Cười mỉm |
| `cuoi` | `(cười)` | Cười lớn, mắt nhắm |
| `buon` | `(buồn)` | Đầu trong lông mày nhướng, miệng trễ |
| `gian` | `(giận)` | Lông mày chữ V, mắt nheo |
| `ngac-nhien` | `(ngạc nhiên)` | Mắt mở to, miệng chữ O |
| `lo-lang` | `(lo lắng)` | Liếc sang bên, giọt mồ hôi |
| `suy-tu` | `(suy tư)` | Một bên lông mày nhướng, nhìn lên |
| `met` | `(mệt)` | Mí sụp, quầng thâm |

## Cử chỉ

Mỗi cảm xúc có một cử chỉ tay mặc định (bảng `DEFAULT_GESTURE` trong `scripts/story-art/portraits.js`):

| Cảm xúc | Cử chỉ |
|---|---|
| `binh-thuong` | Hai tay buông |
| `vui` | Giơ ngón cái trước ngực |
| `cuoi` | Nam: tay gãi sau đầu, tay kia ôm bụng. Nữ: che miệng cười, tay kia ôm bụng |
| `buon` | Hai tay đan vào nhau phía dưới |
| `gian` | Một nắm đấm giơ trước ngực, tay kia nắm chặt |
| `ngac-nhien` | Hai bàn tay giơ lên |
| `lo-lang` | Hai tay đan trước ngực |
| `suy-tu` | Chống cằm, tay kia đỡ khuỷu |
| `met` | Xoa gáy |

Nhân vật có thể đổi cử chỉ riêng (trường `gestures` trong bảng `CAST`). Ví dụ: HLV cầm bảng chiến thuật, Thu Hà chống hông và cầm máy tính bảng, thầy Cường và Lực khoanh tay, ông Bính ôm sổ cái, Bố chắp tay sau lưng, Chị Hoa chống hông. Dáng người (vai, ngực, eo, hông) chọn theo `build`; nhân vật nữ dùng `female`, `woman` hoặc `matron`. Màu quần/váy lấy từ `look.bottom` trong manifest.

## Cầu thủ đặc biệt

Các special player (`players` trong manifest) mặc áo đấu đặc biệt của B4F: áo cyan, cổ và hai sườn màu mực, viền vàng, ngôi sao vàng trên huy hiệu. Thủ môn mặc áo mực tay dài, vai vàng, đeo găng. Mỗi người có:

- 9 cảm xúc ở `players/<id>/<cảm xúc>.svg`, cùng khung với chân dung nhân vật, để dùng khi họ xuất hiện trong truyện với áo đấu.
- Một ảnh thẻ vuông ở `apps/mobile/assets/game/player/<id>.svg`: nền mực, một vệt vàng nghiêng, cắt từ đầu tới eo theo cảm xúc và cử chỉ ghi ở `card`. App dùng ảnh này ở danh sách cầu thủ, trang cầu thủ và lúc quay gacha. Sau khi thêm hay bớt ảnh, chạy `npm run sync-assets` trong `apps/mobile`.

`id` là identity key của cầu thủ (tên viết thường, không dấu, nối bằng `-`, ví dụ `tiago-marlen`). `character` trỏ tới nhân vật Story cùng người: ảnh dùng lại khuôn mặt, tóc và dáng của nhân vật đó (bảng `PLAYER_CAST` trong `scripts/story-art/portraits.js`). Loki chưa có trong truyện nên có mục riêng. Isagi Yoichi không có ảnh vì đó là nhân vật của một bộ truyện khác.

Hao Steven và Tien Ryan (quà điểm danh ngày 1 và ngày 7) là cầu thủ thẻ thường: `card.ground` là `normal`, nền thẻ có vệt cyan thay cho vệt vàng, và họ mặc áo thường thay cho áo đấu đặc biệt.

## Thêm nhân vật

1. Thêm một mục vào `characters` trong `manifest.json`: `id` (chữ thường, không dấu, nối bằng `-`), `names` (mọi cách tên đó được viết trước dấu `:` trong truyện), `tone` (màu nhấn) và `look` (ngoại hình, cùng các trường như những nhân vật khác, kể cả `bottom` là quần hoặc váy).
2. `node scripts/generate-story-art.js portraits`. Bộ sinh ảnh có bảng `CAST` chọn khuôn mặt, kiểu tóc, trang phục, dáng người và cử chỉ theo `id` trong `scripts/story-art/portraits.js`. Nhân vật mới cần thêm một mục vào bảng đó, rồi xem lại kết quả.

## Thêm bối cảnh

1. Thêm một mục vào `scenes` trong `manifest.json`: `id`, `label`, `keywords` (không dấu), `description` (mô tả để vẽ). Đặt nó **trước** những bối cảnh chung hơn có thể khớp cùng thẻ cảnh.
2. Vẽ nó trong `scripts/story-art/scenes.js` (mỗi bối cảnh là một hàm), rồi `node scripts/generate-story-art.js scenes`.
3. Kiểm tra: test S14 trong `apps/server/test/game-modes.test.js` có ví dụ thẻ cảnh → bối cảnh, nên thêm một dòng cho bối cảnh mới.

## Thay bằng ảnh vẽ tay

`prompts/` có sẵn prompt cho công cụ vẽ ảnh, theo phong cách anime 2D: mỗi nhân vật một file gồm khối mô tả cố định, prompt bảng nhân vật (trước, nghiêng, sau) và 9 prompt chân dung theo cảm xúc (xem `prompts/README.md`). Sinh lại bằng `node scripts/generate-story-art.js prompts` sau khi sửa manifest.

Đặt file cùng tên với đuôi `.webp` hoặc `.png` cạnh file `.svg` (ví dụ `characters/thu-ha/vui.webp`). Server dùng `.webp`, rồi `.png`, rồi mới tới `.svg`. Script sinh ảnh không bao giờ ghi đè hai loại này. Giữ đúng khung ở bảng trên.
