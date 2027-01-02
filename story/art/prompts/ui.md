# Prompt vẽ ảnh giao diện (anime)

Mười ảnh dưới đây thay cho hình vẽ tạm trong app. App đã có sẵn chỗ cho từng ảnh: thiếu ảnh nào thì chỗ đó vẫn dùng hình tạm, nên làm từng ảnh một cũng được.

File này viết tay, `scripts/story-art/prompts.js` không ghi đè lên nó.

## Thứ tự nên làm

| Thứ tự | File | Tỉ lệ | Kích thước xuất | Hiện ở đâu |
|---|---|---|---|---|
| ✅ 1 | `hub-hero` | 9:19,5 dọc | 1080 × 2340 | Toàn màn sảnh, ảnh quan trọng nhất |
| ✅ 2 | `gacha-banner` | 16:7 ngang | 1280 × 560 | Poster ở sảnh, banner chưa có ảnh riêng ở Chợ |
| ✅ 3 | `card-match` | 1:1 | 1200 × 1200 | Thẻ trận kế tiếp (xanh) |
| ✅ 4 | `card-league` | 8:5 ngang | 1200 × 750 | Thẻ Đấu giải (tím) |
| ✅ 5 | `card-tour` | 8:5 ngang | 1200 × 750 | Thẻ Du đấu (vàng cam) |
| ✅ 6 | `card-story` | 2:1 ngang | 1200 × 600 | Thẻ Story (xanh đậm) |
| 7 | `card-pvp` | 7:3 ngang | 1190 × 510 | Thẻ PvP (xanh đậm) |
| 8 | `login-hero` | gần vuông, 8:7 | 1200 × 1050 | Nửa trên màn đăng nhập |
| 9 | `gacha-stage` | 9:19,5 dọc | 1080 × 2340 | Nền lúc mở thẻ |
| 10 | `page-ground` | 9:19,5 dọc | 1080 × 2340 | Nền mờ của mọi màn còn lại |

Công cụ không có đúng tỉ lệ thì chọn tỉ lệ gần nhất, app tự cắt phần thừa. Với ảnh dọc, chọn 9:16 thì mỗi bên bị cắt khoảng 9 %, nên đừng để mặt ai sát mép.

## Cách gửi lại ảnh

Gửi ảnh cho tôi trong chat, kèm tên ở cột "File". Hoặc tự đặt vào app:

1. Lưu thành `apps/mobile/assets/game/ui/<tên file>.webp` (`.png`, `.jpg` cũng được). Mỗi tên chỉ giữ một đuôi.
2. Trong `apps/mobile` chạy `npm run sync-assets`.
3. Tải lại app.

Nên nén mỗi ảnh dưới khoảng 500 KB (WebP, chất lượng 80) để app không nặng.

## Luật chung

- **Không có chữ, số, logo trong ảnh.** Chữ do app viết lên, có hai ngôn ngữ. Áo không số, băng đội trưởng trơn.
- **Không dùng nhân vật hay huy hiệu có sẵn**: không BLUELOCK, không Nike, không CLB thật. Chỉ dùng các ngôi sao của game.
- Ảnh không tự vẽ khung, viền sáng hay nút. App đã vẽ.
- Để mặt nhân vật giống nhau giữa các ảnh: sinh **bảng nhân vật** trong file của người đó trước ([Caio Venturim](caio-venturim.md), [Dario Brask](dario-brask.md), [Tiago Marlen](tiago-marlen.md), [Loki](loki.md), [Oren Kastell](oren-kastell.md)), rồi đính kèm làm ảnh tham chiếu.
- Áo trong các ảnh này là xanh dương điện viền cyan, đậm hơn áo cyan trong chân dung Story, để hợp màu giao diện. Khi dùng ảnh tham chiếu, prompt đã ghi rõ màu áo mới.

Negative prompt dùng cho mọi ảnh (công cụ không có ô này thì bỏ qua, prompt chính đã nhắc lại điều quan trọng):

```text
text, letters, numbers, watermark, logo, brand mark, signature, sponsor, real club crest, UI, buttons, frame, border, 3D render, photo, realistic skin texture, extra fingers, missing fingers, fused hands, extra limbs, deformed face, extra people, blurry, low contrast, muddy colours, revealing clothing
```

## 1. `hub-hero`: ảnh lớn của sảnh

Phần app che lên ảnh (tính theo % từ góc trên trái):

| Vùng | Ngang | Dọc | Có gì |
|---|---|---|---|
| Thanh trên | 0–100 % | 0–10 % | Logo, tên đội, tiền |
| Cột trái | 0–20 % | 11–44 % | 4 nút |
| Poster gacha | 48–98 % | 11–21 % | Banner |
| Sức mạnh đội | 57–98 % | 46–54 % | Bảng số |
| Thẻ chế độ | 0–100 % | từ 55 % | 5 thẻ và thanh dưới |

Vì vậy mặt đội trưởng nằm ở **ngang 30–60 %, dọc 20–34 %**. Ba người phía sau nằm ở dọc 27–42 %, không ai ở 20 % bên trái. Từ 55 % trở xuống chỉ cần mặt cỏ.

```text
Key visual for an anime football RPG mobile game, tall vertical composition, aspect ratio 9:19.5. Premium modern Japanese sports anime illustration, crisp dynamic line art, rich cel shading with bright rim light, highly detailed, saturated blue palette.

In front, centre of the picture: the team captain, a 22-year-old Brazilian man, athletic footballer build, broad shoulders, oval youthful face, tan skin, short black twists, dark brown eyes, thin eyebrows. He shouts a battle cry, mouth wide open, eyebrows drawn down, eyes blazing at the viewer, right fist clenched in front of his chest, leaning forward, slight low angle. He wears an electric royal blue football shirt with cyan piping, a navy V-collar, navy side panels and one small gold star on the chest, and a plain golden yellow captain's armband on his left arm.

Behind him, smaller and a little lower, three determined team-mates in the same kit: on his left a 29-year-old Croatian man with short blond hair, a square jaw and a short blond beard; on his right a 26-year-old Portuguese man with brown skin, short tight black curls and a short trimmed beard; further right an 18-year-old French man with a sharp chin and a short platinum hair fade.

Background: a huge open-air football stadium on a brilliant day, vivid blue sky, big white cumulus clouds, packed blue stands, white roof trusses, blue and white confetti and streaks of cyan light flying past. The lower 45 percent of the picture is only bright green striped grass with soft blue light on it, no people's faces there.

Placement: the top 10 percent is open sky. The captain's face is centred at 45 percent of the width and 27 percent of the height. All faces are between 20 and 42 percent of the height. The left fifth of the picture has no face.

All shirts are plain: no text, no letters, no numbers, no logos, no sponsor, no watermark, no interface.
```

## 2. `gacha-banner`: poster quay thẻ

Chữ nằm ở góc dưới trái trên một lớp tối. Nhân vật ở nửa phải. Ở Chợ ảnh bị cắt bớt trên dưới, nên giữ mặt ở giữa chiều cao.

```text
Gacha banner artwork for an anime football RPG mobile game, wide horizontal composition, aspect ratio 16:7. Premium modern Japanese sports anime illustration, crisp line art, rich cel shading, strong rim light.

On the right half: an 18-year-old French striker, slim build, narrow young face with a sharp chin, light skin, short platinum hair fade with a longer textured top and a lightning bolt shaved into the left side, amber eyes, a confident half smile. He is shown from the chest up, turned three quarters, one hand reaching toward the viewer with violet and cyan lightning around his fingers. He wears an electric royal blue football shirt with cyan piping, a navy V-collar and one small gold star on the chest.

Background: deep violet night sky, shards of glass and glowing blank cards flying, diagonal speed lines, a few golden sparks. The left half is darker and simple, without people, so that a title can be put over it.

His eyes are at the middle of the height. Plain shirt and blank cards: no text, no letters, no numbers, no logos, no watermark, no frame.
```

## 3. `card-match`: trận kế tiếp

Chữ chiếm nửa dưới bên trái. Điểm nhấn ở góc trên phải.

```text
Mode card artwork for an anime football RPG mobile game, square composition, aspect ratio 1:1. Premium modern Japanese sports anime style, crisp line art, glossy cel shading.

A classic football with white and deep navy panels flies toward the viewer in the upper right of the picture, large, slightly cut by perspective, wrapped in electric blue energy and a comet tail of cyan light that comes from the lower left. Small sparks and broken light shards around it.

Background: a stadium at night blurred far behind, strong royal blue and cyan light, diagonal speed lines. The lower left half is dark navy blue and calm, without details, so that white text can be put over it.

No people, no text, no letters, no numbers, no logos, no watermark, no frame.
```

## 4. `card-league`: Đấu giải

```text
Mode card artwork for an anime football RPG mobile game, horizontal composition, aspect ratio 8:5. Premium modern Japanese anime game style, crisp line art, glossy cel shading.

On the right half: a tall golden league trophy of an original design, two curved handles, a football held at the top, polished gold with white highlights, circled by a laurel wreath of glowing violet light.

Background: a deep royal purple stadium at night, violet spotlights from above, drifting golden confetti, a few diagonal light shards. The left half is dark purple and calm, without details, so that white text can be put over it.

An original trophy, not a copy of any real competition's trophy. No people, no text, no letters, no numbers, no logos, no watermark, no frame.
```

## 5. `card-tour`: Du đấu

```text
Mode card artwork for an anime football RPG mobile game, horizontal composition, aspect ratio 8:5. Premium modern Japanese anime game style, crisp line art, rich cel shading.

On the right half: the back of a lone footballer standing with one foot on a ball, a sports bag over his shoulder, almost a silhouette with a strong golden rim light, looking toward a distant open stadium between mountains and sea at sunset. A glowing line of light curves across the sky from place to place like a travel route, with a small plane at its end.

Colours: amber, orange and gold, with deep brown shadows. The left half is darker amber brown and calm, without details, so that white text can be put over it.

Plain clothes and bag: no text, no letters, no numbers, no flags, no logos, no watermark, no frame.
```

## 6. `card-story`: Story

```text
Mode card artwork for an anime football RPG mobile game, wide horizontal composition, aspect ratio 2:1. Premium modern Japanese anime film still, crisp line art, rich cel shading, emotional lighting.

On the right half: a young football coach seen from behind in a plain navy tracksuit jacket, standing at the dark end of a stadium tunnel. Ahead of him the bright blue pitch and the floodlights open up, and the small silhouettes of his team are waiting on the grass.

Colours: deep navy and royal blue, with one warm golden edge of light on the shoulders. The left half is the dark tunnel wall, calm and without details, so that white text can be put over it.

No text, no letters, no numbers, no logos, no watermark, no frame.
```

## 7. `card-pvp`: PvP

```text
Mode card artwork for an anime football RPG mobile game, wide horizontal composition, aspect ratio 7:3. Premium modern Japanese sports anime style, crisp line art, high contrast cel shading.

On the right half: two rival footballers face each other in profile, close, staring into each other's eyes. One is lit in cyan blue, the other in crimson red. Where their gazes meet, a burst of white electric sparks splits the picture diagonally. Plain football shirts.

Background: very dark navy with faint stadium lights. The left half is dark navy and calm, without details, so that white text can be put over it.

No text, no letters, no numbers, no logos, no watermark, no frame.
```

## 8. `login-hero`: màn đăng nhập

Tên game và một câu giới thiệu nằm ở bên trái. Góc trên phải có nút đổi ngôn ngữ. Mép dưới bị cắt chéo, góc dưới phải mất khoảng 12 %.

```text
Title screen artwork for an anime football RPG mobile game, nearly square composition, aspect ratio 8:7. Premium modern Japanese sports anime illustration, crisp dynamic line art, rich cel shading, strong cyan rim light.

On the right 40 percent: a 22-year-old Brazilian man, athletic footballer build, oval youthful face, tan skin, short black twists, dark brown eyes, thin eyebrows, shown from the waist up in three-quarter view. He looks at the viewer with a calm, daring smile and holds a football against his hip. He wears an electric royal blue football shirt with cyan piping, a navy V-collar, navy side panels and one small gold star on the chest, and a plain golden yellow captain's armband on his left arm.

Background: a night stadium under a saturated cobalt sky, two floodlight towers with long beams, diagonal streaks of cyan light. The left 60 percent is dark blue and calm, without people, so that a title can be put over it.

His face is between 25 and 50 percent of the height. Plain shirt: no text, no letters, no numbers, no logos, no watermark, no frame.
```

## 9. `gacha-stage`: nền lúc mở thẻ

Thẻ cầu thủ nằm ở giữa, dọc 9–39 %. App tự vẽ tia sáng quanh thẻ và làm tối từ 42 % trở xuống.

```text
Background artwork for the card reveal scene of an anime football RPG mobile game, tall vertical composition, aspect ratio 9:19.5. Premium modern Japanese anime game background, clean shapes, rich cel shading.

A dark football stadium at midnight seen from the centre circle. In the upper part, at one quarter of the height, a large empty circle of soft white and blue light hangs in the air like a portal, with thin glowing rings and small floating glass shards around it. Spotlights from both sides cross at that circle. Fine golden dust drifts up.

The space inside the circle is empty, because a card will appear there. The lower 60 percent falls into deep navy darkness, with only a faint reflection on wet grass.

Colours: near-black navy, cobalt, cyan, a little gold. No people, no card, no text, no letters, no numbers, no logos, no watermark, no frame.
```

## 10. `page-ground`: nền chung

App phủ một lớp xanh đêm 82 % lên ảnh này để chữ dễ đọc, nên chỉ còn thấy các mảng sáng lớn. Chi tiết nhỏ sẽ mất.

```text
Background artwork for the menus of an anime football RPG mobile game, tall vertical composition, aspect ratio 9:19.5. Japanese anime background painting, large simple shapes, smooth cel shading.

A football stadium at night seen from low on the pitch: a saturated cobalt blue sky, two tall floodlight towers at the top right with wide diagonal beams of light falling to the lower left, the dark curve of the stands, and dark grass at the bottom.

Few big shapes with strong differences between light and dark, the brightest area in the upper third, almost nothing in the lower half. No people, no small details, no text, no letters, no numbers, no logos, no watermark, no frame.
```

## Ảnh nên làm thêm sau

Hai nhóm này đã có prompt ở nơi khác, và app cũng nhận ngay khi có ảnh:

- **Chân dung Story** (9 cảm xúc mỗi người): file riêng của từng nhân vật, xem [README](README.md).
- **Ảnh thẻ của 5 ngôi sao** (vuông 512 × 512): mục "Ảnh thẻ cầu thủ" trong file của họ.
