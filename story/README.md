# story/ – chế độ Story

Mọi thứ của chế độ Story nằm ở đây: chữ, hồ sơ cốt truyện và ảnh. Server đọc thẳng thư mục này (dev: từ repo; Docker: mount vào `/app/story`), nên sửa xong là game đổi theo, không cần build lại.

```
story/
├── README.md              ← file này
├── story.md               ← các chương của game (server đọc)
├── story.sample.md        ← chương mẫu + hướng dẫn định dạng (chỉ hiện khi story.md chưa có chương)
├── bible.md               ← hồ sơ cốt truyện: ý tưởng, nhân vật, cấu trúc 5 chương, bộ đếm liên tục, quy tắc viết
├── names.md               ← bảng tên riêng: tên cũ → tên tiếng Anh, cách xưng hô, ghi chú cho người dịch
└── art/
    ├── README.md          ← cách thêm / thay ảnh
    ├── manifest.json      ← nhân vật (tên gọi, ngoại hình), 9 cảm xúc, bối cảnh (từ khoá)
    ├── characters/
    │   └── <nhân vật>/<cảm xúc>.svg     ví dụ characters/thu-ha/vui.svg
    └── scenes/
        └── <bối cảnh>.svg               ví dụ scenes/san-da-bac.svg
```

## Việc thường làm

| Muốn | Làm |
|---|---|
| Viết hoặc sửa một chương | Đọc `bible.md` (mục 4, 7, 8), sửa `story.md`. Định dạng ở đầu `story.sample.md` |
| Cho một câu thoại có cảm xúc | `**Hannah (vui):** …`. Có: bình thường, vui, cười, buồn, giận, ngạc nhiên, lo lắng, suy tư, mệt |
| Cho thẻ cảnh có ảnh nền | Gọi nơi chốn đúng như từ khoá trong `art/manifest.json` (ví dụ "Sân vận động Silver Rock", "Phòng thay đồ") |
| Đặt hoặc đổi một tên riêng | Tra và sửa ở `names.md` trước (tên tiếng Anh, dùng chung cho cả hai ngôn ngữ), rồi sửa `story.md`, `bible.md` và `names` trong `art/manifest.json` cho khớp |
| Thêm nhân vật hoặc bối cảnh có ảnh | Thêm vào `art/manifest.json`, rồi `node scripts/generate-story-art.js` (xem `art/README.md`) |
| Thay ảnh sinh tự động bằng ảnh vẽ tay | Đặt `.webp` hoặc `.png` cùng tên cạnh file `.svg` |
| Kiểm tra trước khi đẩy lên | `cd apps/server && node --test test/game-modes.test.js` |

Lỗi trong `story.md` (màn bị bỏ qua, cảm xúc lạ, tên cầu thủ không có) hiện ở Story popup trong game.
