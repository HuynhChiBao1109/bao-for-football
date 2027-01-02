# B4F – Giao diện Anime Football RPG

> Phạm vi: `apps/mobile`. Tài liệu này mô tả giao diện đang chạy. Đọc trước khi thêm màn hình, thành phần hoặc ảnh mới.
> Cập nhật: 2027-01-02. Bản cũ (web đỏ đen "Đêm thẻ đỏ") đã bỏ, xem lại trong lịch sử git nếu cần.
>
> Luật viết code của app: [apps/mobile/AGENTS.md](apps/mobile/AGENTS.md). Prompt vẽ ảnh: [story/art/prompts/ui.md](story/art/prompts/ui.md).

---

## 1. Ý tưởng

B4F là một bộ anime bóng đá mà người chơi là huấn luyện viên. Giao diện có hai cảnh:

- **Sảnh là ban ngày**: trời xanh, sân vận động đầy khán giả, các ngôi sao của đội đứng giữa màn hình. Đây là tấm poster của bộ phim, và là chỗ duy nhất được phép ồn ào.
- **Các màn còn lại là ban đêm**: nền xanh coban dưới đèn pha, nội dung rõ và yên. Người chơi vào đây để đọc số và quyết định.

Ba nguyên tắc:

1. **Xanh dương là nền, neon cyan là ánh sáng, vàng là hiếm.** Mỗi màu một nghĩa, không đổi chỗ cho nhau.
2. **Sáng viền là tín hiệu.** Chỉ thứ cần nhìn trước mới phát sáng: nút chính, tab đang chọn, banner đang chọn, thẻ chế độ. Mọi thứ đều sáng thì không còn gì sáng.
3. **Nghiêng theo chữ.** Mép nút, bảng, thẻ nghiêng đúng góc chữ nghiêng của logo (7 độ). Không dùng hình viên thuốc, không bo tròn lớn.

---

## 2. Màu

Khai báo ở [src/theme/index.ts](apps/mobile/src/theme/index.ts). Không viết mã màu trong file `.tsx`.

### Nền và mặt phẳng

| Token | Giá trị | Dùng cho |
|---|---|---|
| `paper` | `#08123F` | Nền trang. Xanh đêm, không phải đen |
| `mist` | `#0F1D5E` | Mặt cao hơn nền một bậc: bảng, sheet, thẻ banner |
| `fog` | `#1A2C80` | Mặt nổi: ô nhập, nút phụ, hàng đang nhấn |
| `line` | `#2C42A8` | Đường kẻ mảnh, nền thanh đo trống |
| `deep` | `#040925` | Mặt tối nhất: sân khấu mở thẻ, ô chứa ảnh, đội khách. Cũng là màu chữ trên cyan, vàng, trắng |
| `deepDown` | `#1B2A66` | `deep` khi nhấn |
| `panel` | xanh đêm 84 % | Bảng nhỏ nằm trên ảnh ở sảnh |
| `dock` | xanh đêm 97 % | Thanh dưới |
| `scrim` | 72 % | Lớp che sau sheet |

### Màu nhấn

| Token | Giá trị | Dùng cho |
|---|---|---|
| `blue` / `blueDown` | `#1F5BFF` / `#1748D6` | Mặt phẳng nhấn: nút chính, tab chọn, bảng đầu màn. Chữ trên đó màu trắng |
| `blueWash` | `#14308F` | Nền xanh nhạt hơn, sau nội dung thuộc về một thứ màu xanh |
| `cyan` | `#35DCFF` | Ánh neon: viền sáng, vạch đánh dấu, thanh đo, hiệu ứng kỹ năng |
| `cyanInk` | `#6BE6FF` | Chữ nhỏ và icon màu neon |
| `cyanDown` | `#1C93C9` | Neon yếu: kỹ năng đang nạp |
| `gold` | `#FFCB3D` | Tiền, phần thưởng, độ hiếm: hình đặc, chữ trên đó màu `deep` |
| `goldInk` | `#FFD768` | Vàng dưới dạng chữ, icon |

### Chữ và trạng thái

| Token | Giá trị | Dùng cho |
|---|---|---|
| `ink` | `#F0F5FF` | Chữ chính |
| `ash` | `#B4C3F0` | Chữ phụ. Không đặt trên nền `blue` |
| `smoke` | `#98A7DC` | Chữ ít quan trọng, trạng thái tắt |
| `white`, `frost` | `#FFFFFF`, `#C6D3F7` | Chữ chính và phụ trên ảnh, trên sân, trên nền `deep` |
| `ok` | `#4BE8A4` | Tăng, thành công |
| `danger` | `#FF8095` | Lỗi, thua: chữ và đường kẻ |
| `red`, `alert` | `#E5263F` | Thẻ đỏ; dấu chấm than "có thứ đang chờ" |
| `grass`, `grassDark` | `#1F8049`, `#1A7341` | Mặt sân, không dùng ở đâu khác |

### Bốn màu thẻ chế độ (`cardTint`)

Mỗi chế độ có một màu, để nhận ra trước khi đọc tên. Chữ luôn nằm ở phía tối của thẻ.

| Màu | Chế độ |
|---|---|
| `blue` | Trận kế tiếp |
| `violet` | Đấu giải, poster gacha |
| `amber` | Du đấu |
| `navy` | Story, PvP (không có viền sáng) |

Màu áo đấu là dữ liệu của đội (logic.md 6.6), không thuộc bảng này và không tô cho thứ gì ngoài chiếc áo.

---

## 3. Chữ

| Kiểu (`<Txt variant>`) | Font | Cỡ | Dùng cho |
|---|---|---|---|
| `hero` | Barlow Condensed 800 nghiêng | 56 | Tỉ số, khoảnh khắc lớn |
| `h1` | 〃 | 40 | Tên màn |
| `h2` | 〃 | 30 | Tên thẻ, tên bảng |
| `h3` | Barlow Condensed 700 nghiêng | 22 | Nút, mục |
| `figure`, `figureSm` | Barlow Condensed 600 đứng | 20, 15 | Chỉ số, tiền, đồng hồ, số áo |
| `title`, `body`, `bodyStrong` | Be Vietnam Pro | 16, 15, 15 | Nội dung |
| `small`, `smallStrong`, `micro` | Be Vietnam Pro | 13, 13, 11 | Chú thích |

- Chữ nghiêng đậm là "tiếng hô" của bộ phim: tên, tỉ số, nút. Câu cần đọc thì dùng Be Vietnam Pro.
- Viết hoa đầu câu, không viết hoa cả dòng. Dấu tiếng Việt xếp chồng nên chiều cao dòng của chữ lớn khoảng 1,25.
- Chữ trên ảnh có bóng chữ `deep` lệch xuống 2 điểm.

---

## 4. Hình khối

| Thành phần | Hình | Dùng khi |
|---|---|---|
| `<Slab>` | Mặt phẳng cắt nghiêng. `drop`: mép dưới chéo lên | Bảng đầu màn, nút, nhãn. `glow` thêm viền sáng, `speed` thêm vệt tốc độ kiểu manga, `art` thay bằng ảnh |
| `<TiltCard>` | Poster treo nghiêng, viền sáng, chữ nghiêng theo mép trên | Cửa vào một chế độ. Chỉ dùng ở sảnh. `quiet` bỏ ánh sáng |
| `<Ground>` | Hai luồng đèn pha trên nền đêm | Tự có trong mọi `<Screen>` |
| `<Burst>` | Tia tập trung quanh một điểm, cyan hoặc vàng | Khoảnh khắc lật thẻ |
| `<Sheet>` | Bảng trượt từ dưới lên, mép trên là một vạch neon | Chọn, xác nhận, chi tiết |

Nút (`<Button>`):

| Loại | Hình | Dùng khi |
|---|---|---|
| `primary` | Xanh, viền neon | Việc chính của màn. Mỗi màn một nút |
| `dark` | Tối, viền neon | Việc chính khi nằm trên bảng xanh |
| `light` | Trắng, chữ tối | Trên nền xanh, nền tối hoặc trên sân |
| `quiet` | Xanh xám, không sáng | Mọi nút còn lại |

Bo góc 4 cho điều khiển, 8 cho bảng, 18 cho mép trên của sheet. Danh sách là các hàng cách nhau bằng đường kẻ, không phải lưới thẻ bo góc.

---

## 5. Ánh sáng

- Viền sáng vẽ bằng nhiều nét SVG mờ chồng lên nhau, không dùng blur, để chạy mượt trên máy yếu.
- `glow.cyan`: thứ đang chọn hoặc việc chính. `glow.gold`: chỉ thẻ đặc biệt và phần thưởng.
- Một màn có tối đa hai chỗ sáng, không tính thanh dưới. Sảnh là ngoại lệ.
- Vệt tốc độ (`speed`): mỗi màn một bảng.
- Không dùng kính mờ, không đổ bóng xám.

---

## 6. Từng màn

### Sảnh (`/home`)

```text
┌──────────────────────────────┐
│ (logo) Tên đội     ◉ tiền  ⚙ │  thanh trên, nền tối mờ
│        HLV         ◉ hạng  ⇥ │
│ [Quà]           ╱ poster  ╱  │  poster gacha đang mở
│ [Xếp hạng]                   │
│ [Áo đấu]    NGÔI SAO         │  ảnh: trời, khán đài, cầu thủ
│ [Cửa hàng]      [⚡ Sức mạnh] │
│ ╱ Trận     ╱  ╱ Đấu giải  ╱  │
│ ╱ kế tiếp  ╱  ╱ Du đấu    ╱  │
│ ╱ Story ▬▬ ╱  ╱ PvP       ╱  │
│ [Sảnh]  Đội hình Cầu thủ Chợ │  tab chọn là ô xanh nghiêng
└──────────────────────────────┘
```

- Thẻ trận kế tiếp lớn nhất: một chạm là vào đúng nơi đang chơi dở.
- Nút Quà chuyển vàng và có dấu chấm than khi có quà chờ. Không dùng dấu này cho quảng cáo.
- "Sức mạnh đội" là OVR trung bình của đội hình chính, cùng con số với bảng xếp hạng. Chưa có đội hình thì ẩn.
- Máy thấp (360 × 640): phần ảnh giữ tối thiểu 300 điểm, các thẻ cuộn được.

### Chợ (`/market`)

- **Gacha**: banner đang chọn có viền neon. Nút quay cố định ở dưới, kèm giá vàng.
- **Mở thẻ**: nền `deep`, thẻ úp bay lên rồi lật, tia sáng toả ra. Thẻ thường xanh với tia cyan, thẻ đặc biệt vàng với tia vàng. Số liệu lượt quay nằm bên dưới.
- **Shop**: thẻ huấn luyện và kho thẻ, dạng hàng.

### Đội hình (`/squad`), Trước trận (`/pre-match`)

- Sân là nhân vật chính, không trang trí thêm. Cầu thủ là hình tròn nửa xanh (vị trí) nửa tối (số áo). Ô trống viền đứt.
- Nút Lưu chỉ sáng khi có thay đổi và đủ 11 người.

### Cầu thủ (`/players`, `/player/[id]`)

- Danh sách: vị trí, ảnh, tên, nhãn style, OVR. Điểm chưa cộng ghi bằng chữ xanh lá.
- Hồ sơ: bảng xanh có vệt tốc độ với OVR cỡ `hero`, sau đó là EXP, thành tích, chỉ số, radar.

### Story, Du đấu, Đấu giải

- Story là đường chạy dọc: màn đang mở là bảng xanh lớn với nút tối sáng viền, màn đã qua và màn khoá là hàng mảnh.
- Thoại: câu dẫn cảnh là bảng xanh chữ lớn, lời nhân vật có ảnh và tên, lời kể là chữ thường. Chạm để qua câu.
- Đấu giải: bảng xanh cho trận kế tiếp, dưới là bảng điểm, lịch, cầu thủ. Hàng của đội mình đánh dấu neon.

### Trận đấu (`/match/[id]`)

- Bảng tỉ số: đội nhà xanh, đội khách tối, mép chung nghiêng.
- Trên sân mỗi đội mặc màu áo thật của mình. Thông báo hiện dưới sân, không che bóng.
- Hiệu ứng kỹ năng dùng cyan. Vàng chỉ cho bàn thắng và phần thưởng.

### Các màn khác

Bảng xếp hạng, Áo đấu, Cài đặt, PvP, Đăng nhập, Lập đội: đầu màn `h1`, nhiều nhất một bảng xanh, còn lại là hàng. Điểm danh 7 ngày là một sheet.

---

## 7. Ảnh

Mỗi chỗ cần ảnh có một khe trong [src/lib/uiArt.ts](apps/mobile/src/lib/uiArt.ts). Khe chưa có ảnh thì app dùng hình vẽ tạm, nên app luôn chạy được.

| Khe | Chỗ hiện | Hình tạm |
|---|---|---|
| `hub-hero` ✅ | Sảnh. Neo mép trên, máy thấp thì mất phần cỏ chứ không mất mặt | `<Ground>` |
| `gacha-banner` ✅ | Poster ở sảnh, banner không có ảnh riêng | Mảnh sáng tím; logo |
| `card-match` ✅, `card-league` ✅, `card-tour` ✅, `card-story` ✅, `card-pvp` | Thẻ chế độ | Mảnh sáng và icon |
| `login-hero` | Đăng nhập | Vệt tốc độ |
| `gacha-stage` | Nền mở thẻ | Nền `deep` |
| `page-ground` | Nền chung | Đèn pha của `<Ground>` |

Thêm ảnh: lưu vào `apps/mobile/assets/game/ui/<khe>.webp`, chạy `npm run sync-assets`. Kích thước, vùng bị che và prompt ở [story/art/prompts/ui.md](story/art/prompts/ui.md).

Luật cho ảnh:

- Không có chữ, số, logo trong ảnh. Chữ do app viết vì có hai ngôn ngữ.
- Chỉ dùng ngôi sao của game, không dùng nhân vật, huy hiệu hay nhãn hàng có thật.
- Khe có chữ đè lên luôn có lớp che tối do app vẽ. Thêm khe mới thì phải thêm lớp che.

Logo: chữ trắng trên ô xanh, số 4 màu cyan ([assets/brand](apps/mobile/assets/brand)). Icon app, màn chờ và favicon xuất từ các file SVG đó.

---

## 8. Chuyển động

- Mỗi màn nhiều nhất một khoảnh khắc, và phải có lý do: bàn thắng, lật thẻ, mở sheet.
- Nhấn thẻ thì thẻ thu còn 97 %, nhấn nút thì nút đổi sang màu `...Down`, kèm rung nhẹ.
- Nền, vệt tốc độ, viền sáng đứng yên. Không có gì nhấp nháy liên tục.
- Máy bật giảm chuyển động thì thẻ gacha hiện thẳng mặt trước.
- Dùng `Animated` của React Native.

---

## 9. Câu chữ

- Hai ngôn ngữ, mọi câu nằm trong `src/i18n/locales/`. Quy ước từ ở [GLOSSARY](apps/mobile/src/i18n/GLOSSARY.md).
- Nút nói đúng việc sẽ xảy ra và giữ nguyên từ đó tới thông báo kết quả: "Lưu đội hình" rồi "Đã lưu đội hình chính".
- Lỗi nói điều gì hỏng và làm gì tiếp. Không xin lỗi.
- Phong cách anime nằm ở hình và chữ nghiêng, không nằm ở câu cảm thán hay emoji.

---

## 10. Dễ đọc, dễ bấm

- Chữ đạt tương phản 4,5 : 1 với nền. Đã đo: `ink` trên `paper` 16,4; `ink` trên `blue` 4,8; `smoke` trên `fog` 5,2; `deep` trên `gold` 12,9.
- Không đặt `ash`, `smoke` lên nền `blue`. Không đặt chữ trắng lên `cyan` hoặc `gold`.
- Vùng bấm từ 44 điểm. Riêng hai nút Cài đặt và Đăng xuất ở sảnh xếp chồng nên hình chỉ cao 35 điểm, vùng chạm nới thêm 6 điểm mỗi phía.
- Màu không đứng một mình: trạng thái luôn có thêm chữ hoặc icon.
- Nút chỉ có icon phải có `accessibilityLabel`.

---

## 11. Khi sửa giao diện

1. Cần màu hoặc cỡ chữ mới thì thêm vào theme trước, rồi thêm vào bảng ở mục 2 hoặc 3.
2. Giữ các tên `<Tut id>`: hướng dẫn người mới tìm phần tử theo tên.
3. Trong `apps/mobile` chạy `npx tsc --noEmit`, `npx eslint src`, `npm run check-i18n`.
4. Xem lại ở 390 × 844 và 360 × 640.
5. Ghi vào [plan.md](plan.md) và nhật ký bên dưới.

---

## 12. Nhật ký

### 2027-01-02 – Anime Football RPG

- Đổi toàn bộ từ nền trắng, cyan, phẳng sang xanh đêm, xanh điện, viền neon, vàng cho đồ hiếm.
- Sảnh làm lại theo ảnh mẫu: ngôi sao giữa sân vận động, cột nút trái, poster gacha, sức mạnh đội, năm thẻ nghiêng. Ảnh mẫu có 5 tab dưới, app giữ 4 tab đang có.
- Mở thẻ gacha có tia tập trung; thẻ đặc biệt màu vàng.
- Thêm `TiltCard`, `Ground`, `Burst`; `Slab` có `glow`, `speed`, `art`.
- Thêm 10 khe ảnh và file prompt. Đã có ảnh thật cho `hub-hero`, `gacha-banner`, `card-match`, `card-league`, `card-tour`, `card-story`.
- Logo, icon app, màn chờ, logo đội mặc định đổi màu theo bảng mới.

Còn để ngỏ:

- Còn 4 ảnh chưa có (`card-pvp`, `login-hero`, `gacha-stage`, `page-ground`), đang dùng hình tạm.
- Mới xem trên bản web với dữ liệu mẫu, chưa xem trên điện thoại thật.
- Hai nút nhỏ ở góc sảnh hơi thấp hơn 44 điểm.
