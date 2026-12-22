# HLV (người chơi) (`hlv`)

> Người văn phòng mới ra sân: gọn gàng nhưng hơi lúng túng, dáng hơi khom vì ngồi máy tính lâu.

File sinh tự động bằng `node scripts/story-art/prompts.js` từ `story/art/manifest.json`; sửa ngoại hình ở manifest rồi chạy lại.

## Khối nhân vật

Giữ nguyên câu này trong mọi prompt để khuôn mặt và trang phục không đổi giữa các ảnh:

```text
28-year-old Vietnamese man, slim build, oval face, light skin, hair: short side part, hơi rối ở đỉnh đầu (black), dark brown eyes, thin straight eyebrows, thin black rectangular frames, wearing office shirt, sleeves rolled, collar open (main colour light blue, accent indigo), dark navy office trousers, black belt, shirt tucked in (navy), a ballpoint pen clipped in the shirt pocket, a red whistle on a black cord around the neck
```

## Bảng nhân vật (trước, nghiêng, sau)

Sinh ảnh này trước, rồi dùng nó làm ảnh tham chiếu (image reference / character reference) cho các chân dung bên dưới.

```text
Create a professional 2D anime character reference sheet of the same character: 28-year-old Vietnamese man, slim build, oval face, light skin, hair: short side part, hơi rối ở đỉnh đầu (black), dark brown eyes, thin straight eyebrows, thin black rectangular frames, wearing office shirt, sleeves rolled, collar open (main colour light blue, accent indigo), dark navy office trousers, black belt, shirt tucked in (navy), a ballpoint pen clipped in the shirt pocket, a red whistle on a black cord around the neck. Show the character in three full-body views side by side: front view, side view, back view. Clean character turnaround layout, consistent proportions in every view, neutral standing poses, arms relaxed, plain light cream background. High-quality Japanese anime character illustration, 2D, clean line art, soft cel shading, gentle warm lighting, consistent proportions, no 3D, no text, no watermark, no logo, no signature.
```

## Chân dung theo cảm xúc

Khung 3:4 (xuất 600 × 800 hoặc 1200 × 1600), nửa người từ đỉnh đầu tới giữa đùi, nhìn thẳng, đầu ở giữa chiều ngang, mắt ở khoảng 1/5 chiều cao ảnh. Lưu thành `story/art/characters/hlv/<cảm xúc>.png` (nền trong suốt).

### `binh-thuong` (Bình thường)

```text
High-quality Japanese anime character illustration, 2D, clean line art, soft cel shading, gentle warm lighting, consistent proportions, no 3D, no text, no watermark, no logo, no signature. Thigh-up portrait of the same character: 28-year-old Vietnamese man, slim build, oval face, light skin, hair: short side part, hơi rối ở đỉnh đầu (black), dark brown eyes, thin straight eyebrows, thin black rectangular frames, wearing office shirt, sleeves rolled, collar open (main colour light blue, accent indigo), dark navy office trousers, black belt, shirt tucked in (navy), a ballpoint pen clipped in the shirt pocket, a red whistle on a black cord around the neck. Facing the viewer, standing, centred, head near the top with the eyes at about one fifth of the image height, body cut at mid-thigh. calm neutral expression, relaxed eyebrows, mouth closed. Pose: right hand holding a tactics clipboard at the waist, left arm relaxed. Transparent background (or a flat plain light cream background to cut out). Aspect ratio 3:4.
```

### `vui` (Vui)

```text
High-quality Japanese anime character illustration, 2D, clean line art, soft cel shading, gentle warm lighting, consistent proportions, no 3D, no text, no watermark, no logo, no signature. Thigh-up portrait of the same character: 28-year-old Vietnamese man, slim build, oval face, light skin, hair: short side part, hơi rối ở đỉnh đầu (black), dark brown eyes, thin straight eyebrows, thin black rectangular frames, wearing office shirt, sleeves rolled, collar open (main colour light blue, accent indigo), dark navy office trousers, black belt, shirt tucked in (navy), a ballpoint pen clipped in the shirt pocket, a red whistle on a black cord around the neck. Facing the viewer, standing, centred, head near the top with the eyes at about one fifth of the image height, body cut at mid-thigh. warm closed-mouth smile, eyes slightly curved, cheeks lifted. Pose: thumbs up with the right hand in front of the chest, left arm relaxed. Transparent background (or a flat plain light cream background to cut out). Aspect ratio 3:4.
```

### `cuoi` (Cười lớn)

```text
High-quality Japanese anime character illustration, 2D, clean line art, soft cel shading, gentle warm lighting, consistent proportions, no 3D, no text, no watermark, no logo, no signature. Thigh-up portrait of the same character: 28-year-old Vietnamese man, slim build, oval face, light skin, hair: short side part, hơi rối ở đỉnh đầu (black), dark brown eyes, thin straight eyebrows, thin black rectangular frames, wearing office shirt, sleeves rolled, collar open (main colour light blue, accent indigo), dark navy office trousers, black belt, shirt tucked in (navy), a ballpoint pen clipped in the shirt pocket, a red whistle on a black cord around the neck. Facing the viewer, standing, centred, head near the top with the eyes at about one fifth of the image height, body cut at mid-thigh. laughing out loud, mouth wide open showing the upper teeth, eyes closed into happy arcs, light blush. Pose: scratching the back of the head with the right hand, left hand on the stomach. Transparent background (or a flat plain light cream background to cut out). Aspect ratio 3:4.
```

### `buon` (Buồn)

```text
High-quality Japanese anime character illustration, 2D, clean line art, soft cel shading, gentle warm lighting, consistent proportions, no 3D, no text, no watermark, no logo, no signature. Thigh-up portrait of the same character: 28-year-old Vietnamese man, slim build, oval face, light skin, hair: short side part, hơi rối ở đỉnh đầu (black), dark brown eyes, thin straight eyebrows, thin black rectangular frames, wearing office shirt, sleeves rolled, collar open (main colour light blue, accent indigo), dark navy office trousers, black belt, shirt tucked in (navy), a ballpoint pen clipped in the shirt pocket, a red whistle on a black cord around the neck. Facing the viewer, standing, centred, head near the top with the eyes at about one fifth of the image height, body cut at mid-thigh. sad expression, inner eyebrows raised, eyes half lowered, small downturned mouth. Pose: hands clasped together low in front of the body. Transparent background (or a flat plain light cream background to cut out). Aspect ratio 3:4.
```

### `gian` (Giận)

```text
High-quality Japanese anime character illustration, 2D, clean line art, soft cel shading, gentle warm lighting, consistent proportions, no 3D, no text, no watermark, no logo, no signature. Thigh-up portrait of the same character: 28-year-old Vietnamese man, slim build, oval face, light skin, hair: short side part, hơi rối ở đỉnh đầu (black), dark brown eyes, thin straight eyebrows, thin black rectangular frames, wearing office shirt, sleeves rolled, collar open (main colour light blue, accent indigo), dark navy office trousers, black belt, shirt tucked in (navy), a ballpoint pen clipped in the shirt pocket, a red whistle on a black cord around the neck. Facing the viewer, standing, centred, head near the top with the eyes at about one fifth of the image height, body cut at mid-thigh. angry expression, eyebrows drawn down into a V, narrowed eyes, clenched teeth, flushed cheeks. Pose: right fist raised in front of the chest, left hand clenched into a fist at the side. Transparent background (or a flat plain light cream background to cut out). Aspect ratio 3:4.
```

### `ngac-nhien` (Ngạc nhiên)

```text
High-quality Japanese anime character illustration, 2D, clean line art, soft cel shading, gentle warm lighting, consistent proportions, no 3D, no text, no watermark, no logo, no signature. Thigh-up portrait of the same character: 28-year-old Vietnamese man, slim build, oval face, light skin, hair: short side part, hơi rối ở đỉnh đầu (black), dark brown eyes, thin straight eyebrows, thin black rectangular frames, wearing office shirt, sleeves rolled, collar open (main colour light blue, accent indigo), dark navy office trousers, black belt, shirt tucked in (navy), a ballpoint pen clipped in the shirt pocket, a red whistle on a black cord around the neck. Facing the viewer, standing, centred, head near the top with the eyes at about one fifth of the image height, body cut at mid-thigh. surprised expression, eyebrows raised high, eyes wide open, small round open mouth. Pose: both hands raised to shoulder height, palms open toward the viewer. Transparent background (or a flat plain light cream background to cut out). Aspect ratio 3:4.
```

### `lo-lang` (Lo lắng)

```text
High-quality Japanese anime character illustration, 2D, clean line art, soft cel shading, gentle warm lighting, consistent proportions, no 3D, no text, no watermark, no logo, no signature. Thigh-up portrait of the same character: 28-year-old Vietnamese man, slim build, oval face, light skin, hair: short side part, hơi rối ở đỉnh đầu (black), dark brown eyes, thin straight eyebrows, thin black rectangular frames, wearing office shirt, sleeves rolled, collar open (main colour light blue, accent indigo), dark navy office trousers, black belt, shirt tucked in (navy), a ballpoint pen clipped in the shirt pocket, a red whistle on a black cord around the neck. Facing the viewer, standing, centred, head near the top with the eyes at about one fifth of the image height, body cut at mid-thigh. worried expression, inner eyebrows raised, eyes glancing to the side, wavy mouth, a drop of sweat at the temple. Pose: hands clasped nervously in front of the chest. Transparent background (or a flat plain light cream background to cut out). Aspect ratio 3:4.
```

### `suy-tu` (Suy tư)

```text
High-quality Japanese anime character illustration, 2D, clean line art, soft cel shading, gentle warm lighting, consistent proportions, no 3D, no text, no watermark, no logo, no signature. Thigh-up portrait of the same character: 28-year-old Vietnamese man, slim build, oval face, light skin, hair: short side part, hơi rối ở đỉnh đầu (black), dark brown eyes, thin straight eyebrows, thin black rectangular frames, wearing office shirt, sleeves rolled, collar open (main colour light blue, accent indigo), dark navy office trousers, black belt, shirt tucked in (navy), a ballpoint pen clipped in the shirt pocket, a red whistle on a black cord around the neck. Facing the viewer, standing, centred, head near the top with the eyes at about one fifth of the image height, body cut at mid-thigh. thoughtful expression, one eyebrow raised, eyes looking up and to the side, mouth pressed to one side. Pose: right fist resting under the chin, left arm across the body supporting the right elbow. Transparent background (or a flat plain light cream background to cut out). Aspect ratio 3:4.
```

### `met` (Mệt)

```text
High-quality Japanese anime character illustration, 2D, clean line art, soft cel shading, gentle warm lighting, consistent proportions, no 3D, no text, no watermark, no logo, no signature. Thigh-up portrait of the same character: 28-year-old Vietnamese man, slim build, oval face, light skin, hair: short side part, hơi rối ở đỉnh đầu (black), dark brown eyes, thin straight eyebrows, thin black rectangular frames, wearing office shirt, sleeves rolled, collar open (main colour light blue, accent indigo), dark navy office trousers, black belt, shirt tucked in (navy), a ballpoint pen clipped in the shirt pocket, a red whistle on a black cord around the neck. Facing the viewer, standing, centred, head near the top with the eyes at about one fifth of the image height, body cut at mid-thigh. exhausted expression, heavy half-closed eyelids, dark circles under the eyes, mouth slightly open, slumped shoulders. Pose: rubbing the back of the neck with the right hand, left arm relaxed. Transparent background (or a flat plain light cream background to cut out). Aspect ratio 3:4.
```

## Negative prompt

```text
3D render, photo, realistic skin texture, extra fingers, missing fingers, fused hands, extra limbs, cropped head, text, letters, numbers, watermark, logo, signature, frame, busy background, revealing clothing, sexualised pose
```
