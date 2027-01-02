# Prompt vẽ lại nhân vật theo phong cách anime 2D

File sinh tự động bằng `node scripts/story-art/prompts.js` từ `story/art/manifest.json` và các lựa chọn của `scripts/story-art/portraits.js` (dáng người, cử chỉ theo cảm xúc). Sửa ngoại hình ở manifest rồi chạy lại, đừng sửa tay các file này.

## Cách dùng

1. Mở file của nhân vật, sinh **bảng nhân vật** (trước, nghiêng, sau) trước.
2. Dùng bảng đó làm ảnh tham chiếu nhân vật trong công cụ vẽ ảnh, rồi sinh 9 **chân dung theo cảm xúc**. Mỗi prompt đều chứa nguyên **khối nhân vật**, để mặt và quần áo giữ giống nhau.
3. Xuất nền trong suốt, khung 3:4, nửa người từ đỉnh đầu tới giữa đùi, mắt ở khoảng 1/5 chiều cao ảnh. Huy hiệu tên trong app cắt mặt theo vị trí này.
4. Đặt file cạnh ảnh SVG cùng tên: `story/art/characters/<id>/<cảm xúc>.png` (hoặc `.webp`). Server tự dùng PNG/WebP trước SVG, không cần sửa code. Script sinh SVG không bao giờ ghi đè PNG/WebP.
5. Thiếu cảm xúc nào thì app dùng ảnh `binh-thuong` của nhân vật đó. Nên làm đủ 9 cảm xúc của một nhân vật cùng lúc để nét vẽ đồng đều.

Thứ tự nên làm: Thu Hà, HLV, thầy Cường, Lực, ông Đạt (xuất hiện nhiều nhất ở Chương 1), rồi tới những người còn lại.

Isagi Yoichi không có prompt vì đó là nhân vật của một bộ truyện khác.

Ảnh của giao diện app (sảnh, thẻ chế độ, gacha, đăng nhập) có prompt riêng ở [ui.md](ui.md), file đó viết tay.

| Nhân vật | Loại | Thư mục ảnh |
|---|---|---|
| [{hlv}](hlv.md) | Nhân vật | `story/art/characters/hlv/` |
| [Thu Hà](thu-ha.md) | Nhân vật | `story/art/characters/thu-ha/` |
| [Ông Đạt](ong-dat.md) | Nhân vật | `story/art/characters/ong-dat/` |
| [Thầy Cường](thay-cuong.md) | Nhân vật | `story/art/characters/thay-cuong/` |
| [Lực](luc.md) | Nhân vật | `story/art/characters/luc/` |
| [Khánh](khanh.md) | Nhân vật | `story/art/characters/khanh/` |
| [Chị Ngân](chi-ngan.md) | Nhân vật | `story/art/characters/chi-ngan/` |
| [Thầy Sĩ](thay-si.md) | Nhân vật | `story/art/characters/thay-si/` |
| [Ông Bính](ong-binh.md) | Nhân vật | `story/art/characters/ong-binh/` |
| [Chú Thìn](chu-thin.md) | Nhân vật | `story/art/characters/chu-thin/` |
| [Sơn](son.md) | Nhân vật | `story/art/characters/son/` |
| [Tiago](tiago.md) | Nhân vật | `story/art/characters/tiago/` |
| [Lã Tuấn](la-tuan.md) | Nhân vật | `story/art/characters/la-tuan/` |
| [Mẹ](me.md) | Nhân vật | `story/art/characters/me/` |
| [Bố](bo.md) | Nhân vật | `story/art/characters/bo/` |
| [Khiêm](khiem.md) | Nhân vật | `story/art/characters/khiem/` |
| [Quý](quy.md) | Nhân vật | `story/art/characters/quy/` |
| [Tùng](tung.md) | Nhân vật | `story/art/characters/tung/` |
| [Chị Hoa](chi-hoa.md) | Nhân vật | `story/art/characters/chi-hoa/` |
| [Chú Pản](chu-pan.md) | Nhân vật | `story/art/characters/chu-pan/` |
| [Dario](dario.md) | Nhân vật | `story/art/characters/dario/` |
| [Oren](oren.md) | Nhân vật | `story/art/characters/oren/` |
| [Caio](caio.md) | Nhân vật | `story/art/characters/caio/` |
| [Loki](loki.md) | Cầu thủ đặc biệt | `story/art/players/loki/` |
| [Tiago Marlen](tiago-marlen.md) | Cầu thủ đặc biệt | `story/art/players/tiago-marlen/` |
| [Dario Brask](dario-brask.md) | Cầu thủ đặc biệt | `story/art/players/dario-brask/` |
| [Oren Kastell](oren-kastell.md) | Cầu thủ đặc biệt | `story/art/players/oren-kastell/` |
| [Caio Venturim](caio-venturim.md) | Cầu thủ đặc biệt | `story/art/players/caio-venturim/` |
| [Hao Steven](hao-steven.md) | Cầu thủ thường (quà điểm danh) | `story/art/players/hao-steven/` |
| [Tien Ryan](tien-ryan.md) | Cầu thủ thường (quà điểm danh) | `story/art/players/tien-ryan/` |
