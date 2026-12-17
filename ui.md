# REDLOCK – Ghi chú UI

> Phạm vi: `apps/web`. Tài liệu này mô tả hệ thống giao diện hiện hành. Đọc nó trước khi thêm màn hình, component hoặc asset mới.
> Cập nhật: 2026-12-16

---

## 1. Ý tưởng: "Đêm thẻ đỏ"

RedLock là game quản lý bóng đá dạng "học viện sinh tồn". Giao diện lấy hình ảnh **một trận đấu dưới đèn pha lúc đêm**: khán đài và đường hầm chìm trong bóng tối, chỉ có ánh đèn pha trắng và **chiếc thẻ đỏ của trọng tài**.

Nguyên tắc dùng màu đỏ giống cách trọng tài dùng thẻ: **ít, dứt khoát, cho đúng thứ quan trọng nhất trên màn hình**.

- Mỗi màn hình chỉ có **một** hành động chính màu đỏ đặc. Các nút còn lại dùng nền tối và viền.
- Đỏ dùng cho: nút chính, trạng thái đang chọn (active), trạng thái live, tỉ số, cảnh báo nguy hiểm.
- Không dùng màu đỏ làm nền trang trí hoặc glow lan tràn.

Logo là một **thẻ đỏ nghiêng có lỗ khoá**: thẻ đỏ (bóng đá) + ổ khoá (lock). Đây là chi tiết nhận diện duy nhất được phép "phô trương".

---

## 2. Bảng màu (token)

Khai báo ở `apps/web/src/index.css`, khối `:root`. Luôn dùng biến, không viết mã màu trực tiếp trong CSS mới.

| Token | Giá trị | Dùng cho |
|---|---|---|
| `--rl-black` | `#000000` | Nền trang. Đen tuyền, không dùng `#0b0b0b` hay `#111` thay thế. |
| `--rl-tunnel` | `#120a0b` | Bề mặt nổi cấp 1: panel, modal, thanh trên cùng. |
| `--rl-locker` | `#1e1214` | Bề mặt nổi cấp 2: input, ô trong panel, trạng thái hover. |
| `--rl-locker-2` | `#2a191c` | Bề mặt nổi cấp 3: ô được nhấn, track của thanh chỉ số. |
| `--rl-red` | `#e10a23` | Thẻ đỏ. Nền nút chính, active, live, tỉ số. Chữ trắng trên nền này đạt 4.9:1. |
| `--rl-red-ink` | `#ff3b4e` | Chữ màu đỏ trên nền tối (đạt 5.8:1 trên đen). Không dùng `--rl-red` cho chữ nhỏ. |
| `--rl-red-hover` | `#f01a33` | Nền nút đỏ khi hover. |
| `--rl-on-red` | `#ffffff` | Chữ/icon đặt trên nền đỏ. |
| `--rl-red-wash` | `rgb(225 10 35 / 9%)` | Nền mờ của hàng/thẻ đang chọn (đi kèm vạch đỏ mép trái). |
| `--rl-blood` | `#7a0012` | Đỏ sẫm: trạng thái nhấn của nút đỏ, nền đỏ trầm, viền active mờ. |
| `--rl-floodlight` | `#f4f4f2` | Chữ chính, đội khách (áo trắng). |
| `--rl-chalk` | `#a3999a` | Chữ phụ, nhãn, mô tả (7.5:1 trên đen). |
| `--rl-dim` | `#6f6466` | Chữ bị vô hiệu hoá, placeholder. Không dùng cho nội dung cần đọc. |
| `--rl-line` | `rgb(255 255 255 / 8%)` | Đường kẻ mảnh, viền panel. |
| `--rl-line-strong` | `rgb(255 255 255 / 16%)` | Viền input, viền khi hover. |
| `--rl-line-red` | `rgb(225 10 35 / 55%)` | Viền của phần tử đang active. |

Màu ngữ nghĩa, chỉ dùng đúng nghĩa của nó:

| Token | Giá trị | Chỉ dùng cho |
|---|---|---|
| `--rl-gold` | `#e8b04b` | Tiền, phần thưởng, cầu thủ huyền thoại. |
| `--rl-ok` | `#34c77b` | Thành công, đã nhận, đã hoàn thành. |
| `--rl-ok-wash` | `rgb(52 199 123 / 9%)` | Nền mờ của thông báo thành công. |
| `--rl-card-yellow` | `#f5c518` | Thẻ vàng trên sân. Chỉ dùng cho thẻ phạt, không dùng làm màu nhấn. |
| `--rl-pitch` / `--rl-pitch-2` | `#0d3a22` / `#0a2f1b` | Mặt sân (hai sọc cắt cỏ). Mặt sân là chỗ duy nhất có màu xanh lá. |
| `--rl-home` | `= --rl-red` | Đội nhà / đội của người chơi trên sân. |
| `--rl-away` | `= --rl-floodlight` | Đội khách (áo trắng). |

Bảng `slate` của Tailwind đã được đổi sang tông xám ấm trong `@theme` (xem `index.css`), nên các class `text-slate-*` có sẵn trong TSX tự khớp bảng màu, không cần sửa từng file.

Không dùng nữa: xanh cyan `#49d3ff`, `#7eeeff`, xanh tím `#5c7cff`, hồng đỏ `#ff2e4a`, cam `#ff7a45`. Nếu gặp trong code cũ thì thay bằng token ở trên.

---

## 3. Chữ

| Vai trò | Font | Ghi chú |
|---|---|---|
| Tiêu đề, tỉ số, con số lớn | **Big Shoulders Display** 800–900 | Condensed kiểu bảng tỉ số sân vận động. Có đủ dấu tiếng Việt. |
| Nội dung, nhãn, nút | **Be Vietnam Pro** 400–700 | Thiết kế riêng cho tiếng Việt, dấu rõ ở cỡ nhỏ. |

Biến: `--font-display`, `--font-body`.

**Lý do đổi font:** trước đây tiêu đề dùng Bebas Neue, font này **không có dấu tiếng Việt**, nên nhiều tiêu đề phải viết không dấu ("CHON DOI KHOI DAU"). Với font mới, mọi chữ tiếng Việt phải viết **có dấu đầy đủ**.

Thang cỡ chữ (tỉ lệ ~1.25, gốc 15px):

| Token | Cỡ | Dùng cho |
|---|---|---|
| `--fs-hero` | `clamp(3rem, 7vw, 6rem)` | Tên CLB ở sảnh, tỉ số trận đấu |
| `--fs-h1` | `clamp(2rem, 3.6vw, 2.75rem)` | Tiêu đề trang |
| `--fs-h2` | `1.75rem` | Tiêu đề panel/modal |
| `--fs-h3` | `1.25rem` | Tiêu đề thẻ |
| `--fs-body` | `0.9375rem` (15px) | Nội dung |
| `--fs-small` | `0.8125rem` (13px) | Mô tả phụ |
| `--fs-micro` | `0.71875rem` (11.5px) | Nhãn nhỏ |

Quy tắc:

- **Không** dùng chữ in hoa có giãn chữ (tracking) cho nhãn. Nhãn viết dạng câu, đậm 600, màu `--rl-chalk` hoặc `--rl-red-ink`.
- Ngoại lệ được in hoa: mã vị trí (GK, CB, ST), tỉ số, và tiêu đề hiển thị bằng Big Shoulders khi cần đúng chất "bảng tỉ số".
- Mọi con số trong bảng, chỉ số, tiền dùng `font-variant-numeric: tabular-nums` để các cột thẳng hàng.
- Dòng nội dung không quá ~75 ký tự.

---

## 4. Hình khối, viền, bóng

Bo góc theo **cấp bậc**, không dùng một bán kính cho mọi thứ:

| Token | Giá trị | Dùng cho |
|---|---|---|
| `--r-chip` | `3px` | Nhãn vị trí, tag nhỏ. Góc giống góc thẻ trọng tài. |
| `--r-control` | `6px` | Nút, input, select, ô chọn. |
| `--r-panel` | `12px` | Panel, modal, khung lớn. |
| `--r-pill` | `999px` | Badge trạng thái, chấm live. |

- Panel: nền `--rl-tunnel`, viền `--rl-line`, một vệt sáng mảnh ở mép trên (`inset 0 1px 0 rgb(255 255 255 / 4%)`). **Không** có glow đỏ quanh panel.
- Modal: thêm bóng đổ sâu `--shadow-lift` để tách khỏi nền.
- Trạng thái active của thẻ/hàng: viền `--rl-line-red` + **vạch đỏ 3px ở mép trái** (như thẻ cắm vào khe), không dùng glow.
- Glow đỏ chỉ được dùng cho **chấm live** và **tỉ số khi có bàn thắng**.

---

## 5. Chuyển động

Token: `--ease-out: cubic-bezier(.2,.7,.2,1)`, `--ease-card: cubic-bezier(.3,1.35,.5,1)`, `--dur-fast: 120ms`, `--dur-base: 200ms`, `--dur-slow: 520ms`.

1. **Một khoảnh khắc chủ đạo duy nhất: "rút thẻ".** Logo thẻ đỏ nâng lên và nghiêng vào vị trí khi mở màn đăng nhập và khi vào sảnh CLB. Không thêm hiệu ứng vào trang nào khác.
2. **Chuyển động phản hồi thao tác** thì được dùng: mở modal (mờ dần + phóng 0.98 → 1 trong 200ms), đổi tab, nhấn nút (lún 1px), hover (đổi màu/viền trong 120ms).
3. **Không có vòng lặp trang trí.** Đã bỏ: lưới nền chạy, vạch quét (scan line), chữ glitch, quầng sáng nhấp nháy, thẻ trôi lơ lửng. Vòng lặp chỉ dùng khi báo **trạng thái thật**: chấm live trong trận, vòng tải dữ liệu.
4. Chỉ animate `transform` và `opacity` (không animate `width`, `top`, `box-shadow`, `filter` trên phần tử lớn) để mượt trên điện thoại.
   - Animation vào của panel/modal dùng `animation-fill-mode: backwards`, **không** dùng `both`/`forwards`. Một `transform` còn giữ lại sau khi animation xong sẽ biến phần tử thành khung chứa cho mọi con `position: fixed`, làm popup lồng bên trong bị cắt (lỗi đã gặp ở popup đội hình và chi tiết cầu thủ).
   - `.app-shell__inner` cố ý không có `z-index`, để modal của trang luôn nằm trên thanh trên cùng.
5. Khi người dùng bật `prefers-reduced-motion`, mọi animation và transition bị tắt (khối cuối `index.css`).
6. Không dùng hiệu ứng "mỗi thẻ hiện ra lần lượt" (stagger fade-up) cho danh sách.

---

## 6. Nền, logo, avatar, icon

| Asset | Đường dẫn | Ghi chú |
|---|---|---|
| Logo thẻ đỏ | `public/app/redlock-mark.svg` | Dùng trong `BrandLogo`, popup sự kiện, ảnh fallback của skill. |
| Favicon | `public/favicon.svg` | Thẻ đỏ có lỗ khoá. |
| Nền sân | `public/app/redlock-stadium.svg` | Sân đêm tĩnh: mái khán đài, quầng đèn pha đỏ rất nhẹ, sọc cỏ mờ dần. Không chuyển động. |
| Avatar cầu thủ mặc định | `public/player/default-avatar.svg` | Bóng người mặc áo đấu đỏ, cổ áo trắng. |
| Logo CLB mặc định | `public/clubs/default-club.svg` | Khiên đen viền đỏ, có thẻ đỏ ở giữa. |
| Cờ mặc định | `public/countries/default-country.svg` | Lá cờ trung tính. |
| Biểu tượng skill | `public/skills/icons/*.svg` | 6 emblem riêng cho từng skill (thay ảnh bóng dùng chung có logo thương hiệu bên thứ ba). |

`public/app/logo.png` và `public/app/background.png` (ảnh neon tím/xanh "SHOWDOWN") **không còn được dùng**, giữ lại trong repo để tham khảo; có thể xoá khi chắc chắn không cần.

**Icon:** dùng bộ icon chung tại `src/components/icons/index.tsx`.

- Lưới 24px, nét 1.75px, đầu nét tròn, màu `currentColor`.
- Không dùng emoji làm icon (emoji hiển thị khác nhau trên mỗi máy và lệch tông màu).
- Icon đi kèm chữ thì `aria-hidden`; nút chỉ có icon thì phải có `aria-label`.

**Ảnh bị lỗi:** mọi `<img>` hiển thị logo CLB, avatar, banner phải có ảnh fallback (`DEFAULT_CLUB_IMAGE`, `DEFAULT_PLAYER_AVATAR`) để không lộ chữ `alt` to trên giao diện.

---

## 7. Component dùng chung (class CSS)

Các class dưới đây nằm trong `index.css` và dùng được ở mọi trang.

| Class | Mô tả |
|---|---|
| `.game-panel`, `--accent`, `--soft` | Panel chuẩn. `--accent` có vạch đỏ ở mép trên, dùng cho panel chính của trang. |
| `.game-header-kicker` | Nhãn nhỏ phía trên tiêu đề. Viết dạng câu, màu `--rl-red-ink`. Chỉ thêm khi nó mang thông tin (ví dụ "Bước 1"). |
| `.game-header-title`, `.game-title` | Tiêu đề Big Shoulders. |
| `.game-button-primary` | Nút đỏ đặc. Mỗi màn hình một nút. |
| `.game-button-secondary` | Nút tối có viền. |
| `.game-button-ghost` | Nút trong suốt. |
| `.game-input`, `.game-select` | Ô nhập. Focus: viền đỏ + vòng `--focus-ring`. |
| `.game-chip`, `.redlock-badge--*` | Nhãn trạng thái. |
| `.game-table` | Bảng; hàng đang chọn có vạch đỏ bên trái. |
| `.game-notice--info/success/error/muted` | Thông báo. Câu thông báo lỗi nói rõ chuyện gì xảy ra và cách xử lý. |
| `.game-modal-backdrop`, `.game-modal-card` | Modal. |

Focus bàn phím: mọi phần tử tương tác có `:focus-visible` là vòng 2px `--rl-red-ink` cách 2px. Không xoá outline mà không thay thế.

---

## 8. Màn hình trận đấu

- Nền trận là `--rl-black`, không phải xanh navy.
- Đội nhà (người chơi) màu đỏ `--rl-home`, đội khách màu trắng `--rl-away`, giống quy ước áo sân nhà / sân khách.
- Mặt sân: hai sọc cỏ `--rl-pitch` / `--rl-pitch-2`, vạch vôi trắng 70% độ mờ.
- Khung thành nhìn từ trên xuống: xà ngang mảnh trên vạch vôi (có bóng đổ xuống cỏ), hai đầu cột tròn, lưới mắt cáo mịn sâu 2,4% nằm hẳn sau vạch vôi. Miệng khung thành phải khớp hai cột của engine (x 41,5–58,5, vạch vôi ở 4%/96%), nên không thu nhỏ về đúng tỉ lệ thật, nếu không bóng ghi bàn sẽ trông như đi ra ngoài cột.
- Bảng tỉ số: Big Shoulders 900, số dạng tabular. Khi có bàn thắng, tỉ số được phép có glow đỏ ngắn.
- Nút điều khiển trận: "Chiến thuật" là nút phụ; "Dừng trận" dùng viền đỏ; không dùng xanh teal / vàng cho nút.

**Quả bóng** (`components/match/BallSphere.tsx`, dùng chung cho trận và phòng tập):
- Bóng thật đen–trắng vẽ bằng SVG; lớp đổ bóng cầu đứng yên, chỉ các mảng ngũ giác xoay khi bóng di chuyển → nhìn như khối cầu. **Không có vệt sáng** phía sau bóng.
- Bóng đổ (shadow) luôn nằm trên mặt cỏ. Khi bóng bổng, thân bóng nâng lên và to ra theo `--ball-height` (mét), bóng đổ nhỏ và mờ đi.
- Độ cao do client tự tính trong `hooks/useMatchMotion.ts` (`getBallFlightPeak`), vì engine không có trục cao: chuyền `long`/`lob`/`cross`/`switch`, phá bóng (mã `C*`), phạt góc, phát bóng, đá phạt xa, ném biên, và cú sút (vòng cung thấp). Quỹ đạo là parabol.
- Khi cầu thủ dẫn bóng, client giữ bóng trước chân theo hướng chạy (~0.95 m) và xoay mượt quanh người khi đổi hướng (`keepBallAtCarrierFeet`). Trước đây bóng đi theo hướng mặt do server tính từng tick nên quét qua lại thân người, nhìn như cầu thủ bị rung.
- Hiệu ứng skill nằm **trên quả bóng** (viền sáng màu skill) và **trên mặt sân** dưới bóng (vòng/dấu riêng cho từng skill), cùng lớp phủ sân `SkillOverlay`. Không còn hiệu ứng nháy ở chân cầu thủ; cầu thủ dùng skill chỉ có vòng tĩnh quanh token.
- Không dùng animation `steps()` làm bóng/cầu thủ giật.

**Skill: tụ lực rồi thực thi** (`hooks/useMatchMotion.ts` + `components/match/SkillCast.tsx`, chỉ trận live, bật bằng `skillCharge: true`):
- **Tụ lực (charge):** khi một tick mở đầu skill tới, client giữ nguyên khung hình cuối trong 950 ms (sút sấm sét, Kaiser), 850 ms (Mắt diều hâu) hoặc 600 ms (rê bóng ma thuật, rê bóng tia chớp, xe tăng). Cả sân phủ lớp `.skill-freeze` (ngả xám, tối đi); chỉ cầu thủ dùng skill (`.player-node--casting`) và quả bóng còn sáng. Quanh người và bóng là hào quang riêng của skill (`.skill-aura`): sét bọc người cho sút sấm sét, vòng năng lượng dồn vào cho Kaiser, tia lấp lánh xoay quanh cho rê bóng ma thuật, tia điện ở chân cho rê bóng tia chớp, khiên lục giác và vết nứt cho xe tăng. Mắt diều hâu thả **ống nhắm** (`.skill-reticle`) xuống điểm bóng sẽ rơi, xoay vào rồi khoá đỏ.
- **Thực thi (release):** lớp phủ mờ đi trong 260 ms, mọi người chạy tiếp, tick skill chạy như thường. Sút sấm sét kéo theo **luồng sét** gấp khúc, Kaiser kéo một dải đỏ đặc, rê bóng tia chớp kéo vệt điện mảnh (`.skill-trail`, SVG vẽ cho cả sân ngang lẫn sân dọc). Ống nhắm ở lại đến khi bóng rơi.
- Đây chỉ là trình diễn: engine không đổi. Thời gian tụ lực khiến client chậm hơn server, nên các tick thường sau đó được phát nhanh hơn tối đa 18% cho tới khi bù xong (`chargeDebtRef`).
- Skill kéo dài nhiều tick bởi cùng một cầu thủ chỉ tụ lực ở tick đầu.

**Thanh thể lực và nộ** (trên đầu token, `.player-status`):
- Thanh trên cùng là thể lực (`stamina` 0–100 từ snapshot, đúng giá trị engine): xanh `--rl-ok`, dưới 60 chuyển vàng `--rl-gold`, dưới 40 chuyển cam. Bên dưới, mỗi skill có một thanh nộ đỏ. Các thanh co giãn bằng `scaleX` nên chạy mượt.
- Nộ đầy: thanh sáng lên và có vệt sáng chạy qua; quanh cầu thủ có **vòng hào quang xoay** (`.player-ready-aura`), đỏ cho skill sức mạnh (1, 3, 5) và trắng cho skill kỹ thuật (2, 4, 6). Vòng tắt khi cầu thủ dùng skill.

**Mobile (≤640px):** bỏ dải khán đài, khu kỹ thuật và đường hầm; sân chiếm hết chiều ngang, token cầu thủ `100cqw / 14.5`. Vì `.match-pitch` là size container (không góp chiều cao cho hàng lưới), `.match-pitch-shell` giữ chỗ bằng `--phone-pitch-width × 1.6`.

---

## 9. Chữ trên giao diện (copy)

- Ngôn ngữ chính: **tiếng Việt có dấu**. Thuật ngữ game quen thuộc giữ tiếng Anh (Campaign, PvP, Gacha, Pity, OVR).
- Nút nói đúng việc sẽ xảy ra: "Bắt đầu trận", "Lưu đội hình", "Nhận quà ngày 1". Cùng một hành động giữ cùng một tên trong toàn bộ luồng.
- Thông báo lỗi không xin lỗi, nói rõ nguyên nhân và cách sửa.
- Màn hình trống là lời mời hành động ("Chọn giải đấu ở bên trái để xem các đội").
- Hạn chế nhãn trang trí không mang thông tin (kiểu "PROTOCOL ONLINE").

---

## 10. Responsive và khả năng truy cập

- Kiểm tra ở 3 cỡ: 390px (điện thoại), 1024px, 1440px.
- Vùng bấm tối thiểu 40×40px trên điện thoại.
- Tương phản chữ tối thiểu 4.5:1 (chữ thường) và 3:1 (chữ lớn ≥ 24px).
- `<html lang="vi">` để trình duyệt chọn đúng glyph và trình đọc màn hình đọc đúng.

---

## 11. Quy trình khi sửa UI

1. Chỉ đổi giao diện: CSS, class, markup trang trí, icon, asset, câu chữ. **Không** đổi hook, state, API, điều kiện, tính toán.
2. Dùng token, không viết màu mới. Cần màu mới thì thêm token vào bảng ở mục 2 trước.
3. Không chạy prettier trên toàn bộ file cũ (tạo diff lớn không liên quan).
4. Chạy `npm run build` trong `apps/web` (có `tsc -b`) trước khi commit.
5. Chụp màn hình ở 390px và 1440px để soát lại.

---

## 12. Nhật ký thay đổi

### 2026-12-16 – Đợt làm lại giao diện "Đêm thẻ đỏ"
- Gộp hai lớp CSS chồng nhau (theme xanh cũ + lớp RedLock đè lên) thành một hệ token duy nhất.
- Đổi font: Bebas Neue + Barlow → Big Shoulders Display + Be Vietnam Pro; khôi phục dấu tiếng Việt cho tiêu đề.
- Thay logo "SHOWDOWN" neon tím bằng logo thẻ đỏ SVG; thêm favicon (trước đó `index.html` trỏ tới `/logo.png` không tồn tại).
- Vẽ lại nền sân, avatar cầu thủ, logo CLB, cờ mặc định; thêm 6 emblem skill.
- Bỏ các vòng lặp animation trang trí; thêm `prefers-reduced-motion`.
- Màn trận: nền đen, đội nhà đỏ / đội khách trắng, nút điều khiển theo bảng màu chung; bỏ `backdrop-filter`, `mix-blend-mode` và `filter` động trên các node cầu thủ để mượt hơn trên điện thoại.
- `ClubPage.css` (3.4k dòng) và `MatchView.css` (5k dòng) được viết lại thành một lớp duy nhất dùng token, thay cho nhiều lớp override chồng nhau.
- Chữ trên giao diện chuyển sang tiếng Việt có dấu ở các màn người chơi dùng.

Lỗi giao diện đã sửa trong đợt này:
- Số chỉ số trên biểu đồ radar (chi tiết cầu thủ) là chữ trắng trên ô trắng, không đọc được.
- Thanh trên cùng đè lên modal của trang (do `.app-shell__inner` có `z-index`).
- Popup đội hình trước trận và popup chi tiết cầu thủ bị cắt bên trong modal của sảnh CLB (do animation `fill-mode: both`).
- Favicon trỏ tới `/logo.png` không tồn tại.
- Màn trận trên điện thoại: các bảng thống kê bị ép vào phần còn lại dưới sân; tên cầu thủ chỉ ~6px.
- Vạch giữa sân ở popup đội hình vẽ dọc trong khi sân đặt dọc (đúng ra phải là vạch ngang).

Còn để ngỏ:
- Chấm live trên bảng tỉ số luôn hiển thị, kể cả lúc hết trận (bị bảng kết quả che).
- Tên skill trong `SKILL_META` vẫn là tiếng Anh (giữ như tên riêng).
- Trang Admin chỉ được chỉnh màu/bo góc; chữ chưa Việt hoá.
- Định dạng tiền chưa thống nhất: Campaign hiện `1,000,000`, sảnh hiện `361.000.000`.
