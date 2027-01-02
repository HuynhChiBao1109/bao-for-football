# Đề xuất: game mượt hơn, đẹp hơn, dễ tiếp cận hơn

Viết ngày 2026-12-30, dựa trên việc đọc mã, chụp các màn chính trên bản web và đo độ mượt của một trận. Đây là danh sách để chọn, chưa có mục nào được làm.

**Cỡ việc**
- **Nhỏ:** sửa vài file trong app.
- **Vừa:** thêm một phần mới trong app, hoặc sửa cả app lẫn server.
- **Lớn:** đổi cách vẽ trận, engine, hoặc cần nhiều hình và tiếng mới.

## Nên làm trước

| Thứ tự | Mục | Cỡ | Vì sao |
|---|---|---|---|
| 1 | M1. Đo trên điện thoại thật | Nhỏ | Chưa có số đo nào trên máy thật, nên chưa biết mục M2 gấp đến đâu |
| 2 | M3. Giữ màn hình sáng khi xem trận | Nhỏ | Trận dài 4 phút, máy có thể tự tắt màn hình giữa chừng |
| 3 | Đ1. Âm thanh trận đấu | Vừa | Hiện chỉ có tiếng còi; đây là chỗ thêm cảm xúc nhiều nhất |
| 4 | T1. Tốc độ x2 và xem nhanh kết quả | Vừa | Người chơi lại nhiều trận sẽ cần nhất |
| 5 | T2. Chia nhỏ hướng dẫn | Vừa | Người mới đang phải đi qua 36 bước liền |
| 6 | Đ2. Thông báo không che bóng | Nhỏ | Bảng "Phạt góc" đang che đúng vòng cấm |
| 7 | T4. Mở rộng màn Cài đặt | Nhỏ | Hiện chỉ đổi được ngôn ngữ; các mục khác cần chỗ này |
| 8 | T3. Sảnh gọn hơn | Nhỏ | Bảy dòng chế độ ngang hàng nhau, có cả PvP chưa chơi được |
| – | ~~Đ3. Xem lại bàn thắng~~ | – | **Đã bỏ** (2027-01-02): không dùng chế độ xem lại |
| 10 | M2. Đổi cách vẽ trận | Lớn | Làm sau M1, nếu máy thật bị giật |

## 1. Mượt

Số đo trên Chrome máy tính, bản chạy thử (dev), mỗi mức 12 giây. Bản phát hành trên điện thoại sẽ khác, nên chỉ dùng để so sánh.

| Tốc độ CPU | Khung hình mỗi giây | Khung chậm hơn 34 ms |
|---|---|---|
| Bình thường | 60 | 0% |
| Chậm đi 4 lần | khoảng 47 | 4% |
| Chậm đi 6 lần | khoảng 28 | 30% |

Khi CPU chậm, gần như toàn bộ thời gian nằm ở JavaScript; phần dàn trang chỉ 0,2 giây trong 12 giây.

- **M1. Đo trên điện thoại thật (Nhỏ).** Chạy bản phát hành trên một máy Android tầm trung, đo ba lúc nặng nhất: phạt góc, tung skill, ăn mừng. Đặt mốc: ít nhất 55 khung/giây và dưới 2% khung chậm.
- **M2. Đổi cách vẽ trận (Lớn).** Bây giờ mỗi khung hình đều chạy lại cả cây giao diện của sân ([useMatchMotion.ts](apps/mobile/src/hooks/useMatchMotion.ts) gọi `setRendered` liên tục). Nên để vị trí bóng và 22 cầu thủ chạy trên luồng giao diện bằng Reanimated (đã cài sẵn), React chỉ vẽ lại khi có đổi trạng thái. Việc này cần sửa quy tắc trong [AGENTS.md](apps/mobile/AGENTS.md), đang ghi là không dùng Reanimated. Nếu vẫn chưa đủ thì mới tính đến vẽ cả sân bằng Skia.
- **M3. Giữ màn hình sáng (Nhỏ).** Chưa thấy app chặn máy tự khoá. Thêm `expo-keep-awake` cho màn trận, tắt khi tạm dừng hoặc hết trận.
- **M4. Rời app giữa trận (Vừa).** App chưa theo dõi lúc bị đưa xuống nền. Khi có cuộc gọi hoặc chuyển app, nên tự tạm dừng, quay lại thì hiện "Tiếp tục" thay vì chạy dồn các khung đã lỡ.
- **M5. Chế độ tiết kiệm (Vừa).** 30 khung/giây, bớt vệt bóng và hiệu ứng skill. Tự gợi ý khi máy chạy chậm nhiều giây liền.
- **M6. Vùng đệm khi mạng chập chờn (Vừa).** Giữ sẵn 1–2 giây khung hình, rồi tăng giảm nhẹ tốc độ để không khựng. Đã có thông báo mất kết nối; phần này lo những lần chậm ngắn. Trận nhận khoảng 18 KB mỗi giây, tức hơn 4 MB một trận, nên cũng đáng xem gửi phần thay đổi thay cho cả khung.
- **M7. Khung chờ có hình dạng (Nhỏ).** Thay chữ "Đang tải" bằng các dòng xám đúng hình danh sách, để màn không nhảy khi dữ liệu về.
- **M8. Tải trước màn kế tiếp (Nhỏ).** Ở Sảnh tải sẵn đội hình và chặng kế tiếp; ở màn trước trận tải sẵn áo và hình ngôi sao.
- **M9. Bớt tải lại ở Sảnh (Nhỏ).** Mỗi lần quay về Sảnh đều tải lại 4 nhóm dữ liệu. Chỉ nên tải lại sau khi đá trận, nhận quà hoặc mua đồ.
- **M10. Danh sách dài (Nhỏ).** Chỉ màn Cầu thủ dùng danh sách tự ẩn dòng ngoài màn hình. Nên áp dụng cho bảng dự bị (tối đa 50 người) và lịch giải 38 vòng.
- **M11. Bấm là phản hồi ngay (Nhỏ).** Lưu đội hình, đổi áo, nhận quà: hiện kết quả ngay, lỗi thì hoàn lại và báo rõ.

## 2. Đẹp

Giữ phong cách hiện tại: nền trắng, mảng xanh, chữ mực, không chuyển màu, không đổ bóng.

**Trong trận**

- **Đ1. Âm thanh trận đấu (Vừa).** App hiện chỉ có 3 tiếng còi. Thứ tự nên thêm: tiếng sút và chuyền theo lực, khán giả nền dâng lên khi bóng vào vòng cấm, tiếng ồ khi sút hụt, tiếng hò reo khi ghi bàn, tiếng riêng cho skill. Phải có nút tắt (T4). Tiếng còi hiện vẫn kêu khi máy để im lặng; nên tôn trọng chế độ này, nhất là khi thêm tiếng khán giả.
- **Đ2. Thông báo không che bóng (Nhỏ).** Bảng "Phạt góc" và "Đá phạt" nằm trên vòng cấm phía trên, che cả cầu thủ đang chờ bóng. Chuyển lên khoảng trống giữa bảng tỉ số và sân, hoặc sang nửa sân không có bóng.
- **~~Đ3. Xem lại bàn thắng~~ (đã bỏ, 2027-01-02: làm xong rồi gỡ theo yêu cầu, không làm lại).** Phát lại 4–5 giây cuối ở tốc độ chậm, sân phóng to về phía khung thành, có nút bỏ qua. Dùng lại các khung app đã nhận nên không cần server tính lại.
- **Đ4. Máy quay nhẹ (Vừa).** Phóng to khoảng 10–15% khi bóng vào vòng cấm hoặc đá phạt đền. Cho tắt được, vì có người chóng mặt.
- **Đ5. Cầu thủ đỡ rối (Vừa).** Khi đông người, đĩa tròn, thanh thể lực và nhãn tên chồng lên nhau. Chỉ hiện thanh thể lực khi dưới 50%, hoặc khi chạm vào cầu thủ; nhãn tên chỉ dành cho người có bóng.
- **Đ6. Tranh bóng bổng rõ hơn (Nhỏ).** Hai người nhảy đang che một phần áo nhau. Tách nhẹ hai đĩa sang hai bên bóng lúc bật và đánh dấu người thắng.
- **Đ7. Mỗi kiểu sút một vệt bóng (Nhỏ).** Độ cao và bóng đổ dưới đất đã có; vệt chấm trắng mới chỉ dành cho phá bóng và cắt bóng. Thêm vệt ngắn, sắc cho sút căng và vệt cong cho cứa lòng, để người xem phân biệt được các kiểu sút.
- **Đ8. Lưới rung, cỏ và thời tiết (Vừa).** Lưới rung khi có bàn. Vài kiểu cắt cỏ theo sân nhà, thêm mưa hoặc trận đêm, chỉ là hình ảnh, không đổi luật.

**Ngoài trận**

- **Đ9. Chân dung cầu thủ (Lớn).** Danh sách Cầu thủ đang dùng chung một hình bóng người. Có thể bắt đầu bằng bộ ghép: kiểu tóc, màu da, dáng mặt, áo theo màu CLB.
- **Đ10. Ảnh bìa gacha (Vừa).** Bìa hiện chỉ là tên trên nền tối. Nên có hình cầu thủ, chỉ số nổi bật và skill.
- **Đ11. Hình quốc gia ở Du đấu (Nhỏ).** Hình của Việt Nam và Thái Lan là các mảng màu, không nhận ra nước nào. Thay bằng cờ vẽ phẳng.
- **Đ12. Màn kết quả có nhịp (Vừa).** Hiện lần lượt tỉ số, cầu thủ hay nhất trận, EXP chạy lên, rồi tiền thưởng. Chạm để hiện hết ngay.
- **Đ13. Áo của CLB xuất hiện nhiều hơn (Nhỏ).** Màn Đội hình vẽ cầu thủ màu xanh của app, dù CLB có áo riêng. Dùng áo thật giúp người chơi thấy đó là đội của mình.
- **Đ14. Màn trống có nội dung (Nhỏ).** Màn League trước khi tham gia và màn PvP trống hơn nửa. Thêm bảng xếp hạng mẫu hoặc phần thưởng của mùa.
- **Đ15. Giao diện tối (Vừa).** App chỉ có nền trắng, khá chói khi chơi buổi tối. Màu đã gom về một chỗ nên làm được, nhưng cần thiết kế lại bảng màu và kiểm tra độ tương phản.

## 3. Dễ tiếp cận

**Người mới**

- **T1. Tốc độ x2 và xem nhanh kết quả (Vừa).** Trận chỉ có một tốc độ, bóng lăn 4 phút. Thêm x1/x2 và "Chỉ xem tình huống hay". Nút bỏ qua tới kết quả chỉ mở khi đá lại chặng đã qua. Server đang phát trận theo thời gian thật nên phải sửa cả hai bên.
- **T2. Chia nhỏ hướng dẫn (Vừa).** [Hướng dẫn](apps/mobile/src/tutorial/tutorialSteps.ts) có 36 bước, 15 bước phải bấm. Lần đầu chỉ giữ 8–10 bước để đá xong trận một. Phần đội hình, thị trường, chế độ khác hiện khi người chơi mở màn đó lần đầu. Thêm "Xem lại hướng dẫn" trong Cài đặt.
- **T3. Sảnh gọn hơn (Nhỏ).** Ẩn PvP tới khi chơi được. Nhóm lại: chơi (Story, Du đấu, League) ở trên; CLB (Áo đấu, Bảng xếp hạng) ở dưới. Thêm trận League vào ô "trận kế tiếp", vì ô này đang chỉ tính Story và Du đấu.
- **T4. Mở rộng màn Cài đặt (Nhỏ).** Thêm âm thanh, rung, chế độ tiết kiệm, giảm chuyển động, xem lại hướng dẫn. Màn này dựng từ [một danh sách](apps/mobile/src/features/settings/settingsList.ts) nên thêm mục rất dễ.
- **T5. Điểm danh không che lối chơi (Nhỏ).** Bảng 7 ngày tự mở và che nút vào trận khi còn quà. Chỉ nên tự mở một lần mỗi ngày; các lần sau để dấu báo ở dòng Điểm danh.
- **T6. Chơi thử không cần tài khoản (Vừa).** Màn đầu tiên đòi tên và mật khẩu. Cho chơi bằng tài khoản khách, rồi mời lưu lại sau trận đầu. Sau này thêm đăng nhập Google và Apple.
- **T7. Giải thích thuật ngữ tại chỗ (Nhỏ).** Chạm vào CDM, Box-to-Box, OVR hay "100% fit" thì hiện một câu giải thích. Người ít xem bóng đá sẽ cần.

**Trong lúc chơi**

- **T8. Trợ lý gợi ý khi đang thua (Vừa).** Một câu kèm một nút, ví dụ: "Biên trái đang bị khoét. Lùi hậu vệ trái?". Tối đa 2–3 lần một trận, tắt được.
- **T9. Đổi tinh thần thi đấu bằng một chạm (Nhỏ).** Bảng chiến thuật đã đủ: phong cách, tinh thần, phòng ngự, tấn công. Nhưng với người mới thì nhiều lựa chọn cùng lúc. Đưa riêng phần tinh thần thi đấu ra thành ba nút ngay dưới sân, các thông số còn lại nằm sau "Tuỳ chỉnh".
- **T10. Cho biết vì sao thắng hay thua (Vừa).** Màn kết quả thêm 2–3 nhận xét từ số liệu trận, mỗi câu dẫn tới chỗ sửa: đổi người, nâng chỉ số, đổi sơ đồ.
- **T11. Tự bấm skill (Lớn).** Thiết kế đã chốt ở mục 3.2 của [plan.md](plan.md): AI tự dùng, người chơi có thể kích hoạt hoặc giữ lại. Người xem sẽ có việc để làm trong trận.
- **T12. Nút Tạm dừng đúng hình (Nhỏ).** "Tạm dừng" đang dùng ô vuông, thường được hiểu là dừng hẳn. Đổi sang hai vạch đứng, và đưa "Đá lại" vào màn tạm dừng để đỡ bấm nhầm.

**Mọi người đều dùng được**

- **T13. Giảm chuyển động (Nhỏ).** App đã tôn trọng cài đặt này của máy ở hội thoại, mở gacha và lập CLB. Cần thêm cho trận đấu: ăn mừng, tung skill, máy quay.
- **T14. Phân biệt đội không chỉ bằng màu (Nhỏ).** Hai áo đỏ sẫm và tím than ở trận tôi chụp khá gần nhau. Thêm kiểu viền khác nhau cho đội khách và một lựa chọn "màu tương phản cao".
- **T15. Chữ to (Vừa).** Thử các màn với cỡ chữ hệ thống 130% và 200%, sửa chỗ bị cắt.
- **T16. Máy tính bảng (Vừa).** App đang tắt hỗ trợ iPad và chỉ chạy dọc. Đặt sân cạnh bảng thống kê sẽ dùng tốt màn hình rộng.
- **T17. Truyện tiếng Anh (Lớn).** Khi chọn English, tên chặng và mục tiêu trong Story vẫn là tiếng Việt. Bạn đã chốt tạm dừng phần dịch này; chỉ cần làm trước khi phát hành cho người nước ngoài. Trong lúc chờ, nên ghi rõ "Story is in Vietnamese".

**Lý do quay lại**

- **T18. Nhắc nhẹ (Vừa).** Thông báo khi có quà ngày mới hoặc trận League chờ. Chỉ xin quyền sau trận thắng đầu tiên, mỗi ngày tối đa một lần.
- **T19. Nhiệm vụ ngắn (Vừa).** Ba việc mỗi ngày, ví dụ "ghi bàn từ phạt góc", vừa thưởng vừa dạy cách chơi.
- **T20. Đấu với đội của người khác (Lớn).** Theo mục 6.1 của [plan.md](plan.md): đối thủ do AI điều khiển nên không cần hai người cùng lúc.
- **T21. Chia sẻ (Vừa).** Ảnh kết quả hoặc đoạn bàn thắng để gửi bạn bè.

## 4. Trận đấu: di chuyển, chuyền, sút, chiến thuật

Đã đối chiếu với engine và bỏ những gì có rồi: phối hợp kéo người, chồng biên, hoán đổi vị trí, bẫy việt vị, bài phạt góc. Số liệu lấy từ loạt 200 trận mới nhất và các lần đo ghi trong [logic.md](logic.md); mốc là mục tiêu tự đặt. Dấu ★ là mục nên làm trước.

**Gốc của nhiều vấn đề:** theo lần đo 2026-12-23, mỗi lượt cầm bóng chỉ có khoảng 4 quyết định rồi mất bóng. Đồng đội chưa kịp chạy tới thì pha bóng đã hết, nên biên, vòng cấm và tuyến giữa đều hụt mốc. Vì vậy E1 nên làm đầu tiên.

### Tình trạng (2027-01-02)

Đã làm các bước 1–4 của "Thứ tự nên làm trong phần này" (plan.md Phase 63–74). Số đo ở mã engine 15cc7e08990a, 2 × 200 trận (sau đó chỉ hạ ngưỡng đá phạt, mã cuối 0be549c99788); số trong từng mục bên dưới là số **trước khi làm**.

| Tình trạng | Mục |
|---|---|
| Đạt mốc | E1 (5,4 quyết định mỗi lượt), E15 (5,1 lần mỗi trận), E21 (18,7 m tính từ vạch khung thành thật) |
| Gần mốc | E14 (0,8 lần mỗi trận, mốc 1), E31 (33 %, mốc 35 %) |
| Có làm, chưa đạt | E2 (15 % lượt vào vòng cấm), E7 (31 %, mốc 50 %), E8 (cột gần 22 %), E29 (54 %, mốc 60 %), E30 (12 %, mốc 15 %). E2, E7, E8, E29 đã thấp lại so với lúc vừa làm xong |
| Làm một phần | E3 (36 % lượt từ sân nhà tới 1/3 cuối, trước 30 %), E13 (đã dùng chiều cao, chưa dùng thể hình), E44 (chưa có bước chạy đà) |
| Xong phần code | E33, E34, E41, E42, E43, E45. Chưa xem trên điện thoại thật |
| Chưa nghe thử | E51 |
| Chưa làm | Các mục còn lại |

### Phễu tấn công

- **E1. ★ Giữ bóng lâu hơn khi chưa có khoảng trống (Lớn).** Nâng lên 5–6 quyết định mỗi lượt bằng cách che bóng, chuyền ra và xoay hướng. Cắt bóng hiện khoảng 25 lần mỗi trận.
- **E2. ★ Đưa bóng vào vòng cấm nhiều hơn (Vừa).** Cả trận chỉ có 3,3 quyết định trong vòng cấm, trong khi sát vòng cấm có 10,4.
- **E3. Thoát bóng từ sân nhà (Vừa).** Chỉ 30% lượt cầm bóng ở sân nhà vào được 1/3 sân cuối. Trung vệ nên dẫn lên khi không ai ép, để kéo một tiền vệ đối phương ra.
- **E4. Người thứ ba (Vừa).** Chuỗi lên, nhả, lên chỉ có 3,1 lần mỗi trận, và người thứ ba là tiền vệ chỉ 0,9 lần. Làm sau E1, vì lượt cầm bóng ngắn thì không có chỗ cho chuỗi này.
- **E5. Phản công có vai rõ (Vừa).** Một người dẫn, một người chạy sau lưng, một người mở rộng. Lỡ nhịp thì dừng lại giữ bóng.
- **E6. Tấn công đợt hai (Vừa).** Khi bóng bị phá ra, giữ 2 người ở rìa vòng cấm để đoạt lại và đánh tiếp.

### Di chuyển

- **E7. ★ Tiền vệ tới gần biên sớm hơn (Vừa).** Có tiền vệ trung tâm trong 15 m ở 38–40% số khung, mốc 50%. Nên xuất phát lúc bóng đang bay ra biên.
- **E8. ★ Chia chỗ trong vòng cấm khi tạt (Vừa).** Cột gần, cột xa, chấm phạt đền, rìa, mỗi chỗ một người. Tiền đạo ở cột gần mới đạt 32%.
- **E9. Hậu vệ biên lên kịp (Vừa).** Đang 42–45%, mốc 50%.
- **E10. Kéo giãn đội hình (Vừa).** Lần đo gần nhất, đội có bóng rộng khoảng 38 m. Cánh xa bóng nên giữ biên hoặc vào cột xa.
- **E11. Hai hậu vệ biên mở rộng khi trung vệ có bóng (Nhỏ).** Đang 42–55%, mốc 60%.
- **E12. Chạy đổi hướng (Vừa).** Giả lùi rồi bứt lên, chạy cong để tránh việt vị.
- **E13. Dùng chiều cao và thể hình (Vừa).** Hai chỉ số này chưa được dùng. Người cao lợi khi nhảy, người đậm lợi khi che bóng, người nhỏ xoay nhanh hơn.

### Chuyền

- **E14. ★ Chuyền trả ngược từ biên ngang (Vừa).** Đang 0,1 lần mỗi trận, thử mức 1. Cần cánh tấn công khoảng trống sau lưng hậu vệ biên.
- **E15. ★ Chuyền một chạm (Vừa).** Đang 1,3 lần mỗi trận, thử mức 4–6 khi đồng đội trống ở gần.
- **E16. Căng ngang sệt trước khung thành (Vừa).** Tách khỏi tạt bổng, để người băng vào đệm bóng.
- **E17. Tạt có nhiều kiểu (Vừa).** Sớm, xoáy vào, xoáy ra, bổng cột xa, chọn theo người đang chờ.
- **E18. Bỏ bóng cho đồng đội phía sau (Vừa).** Hiếm, chỉ khi có người trống sau lưng.
- **E19. Chuyền vào chân thuận của người nhận (Nhỏ).** Người chuyền giỏi làm được thường hơn.
- **E20. Chuyền hỏng dễ hiểu (Nhỏ).** Non, dài hoặc lệch, tuỳ sức ép và chân không thuận.

### Sút và dứt điểm

- **E21. ★ Giảm khoảng cách sút (Vừa).** Tiền đạo vẫn sút trung bình từ 21,9 m. Thử mốc 17–19 m, vẫn giữ sút xa khi thật sự trống.
- **E22. Đệm bóng cận thành (Vừa).** Một kiểu riêng cho cú chạm trong 6 m sau căng ngang hoặc bóng bật ra.
- **E23. Rê qua thủ môn (Vừa).** Khi đối mặt và thủ môn đã lao ra.
- **E24. Giả sút (Vừa).** Hậu vệ lao vào chặn thì kéo bóng sang bên rồi mới sút.
- **E25. Đá bồi (Nhỏ).** Người gần nhất đọc hướng bóng bật ra theo khả năng của mình.
- **E26. Đánh đầu nhiều kiểu (Vừa).** Cắm xuống, lái góc xa, bay người. Hiện 0,9 cú mỗi trận.

### Rê bóng và phòng ngự

- **E27. Rê 1 đối 1 ở 1/3 sân cuối (Vừa).** Đang 17%, mục tiêu 25–35%.
- **E28. Nhiều cách qua người (Vừa).** Đẩy bóng rồi chạy, đảo hướng, xoay người, tuỳ tốc độ và kỹ thuật.
- **E29. ★ Áp sát sau khi mất bóng (Vừa).** Đang 50–54%, mốc 60%. Cần đứng gần hơn từ trước, vì tăng xác suất không giúp thêm.
- **E30. Vây hai người ở biên (Vừa).** Đang 10%, mốc 15%.
- **E31. Che đường chuyền khi áp sát (Vừa).** Đang 29%, mốc 35%.
- **E32. Thủ môn dâng cao bọc lót (Vừa).** Chưa có thành chỉ đạo riêng, đã nằm trong kế hoạch.

### Chiến thuật

- **E33. ★ Đổi sơ đồ trong trận (Lớn).** Chưa có. Cầu thủ chuyển dần sang vị trí mới.
- **E34. ★ Hô hào từ đường biên (Vừa).** "Dồn lên", "Giữ bóng", "Áp sát ngay". Tác dụng ngắn, có thời gian chờ.
- **E35. Kịch bản tự động (Vừa).** Ví dụ "phút 75 đang thua thì chuyển Tấn công".
- **E36. Hai sơ đồ (Lớn).** Một khi có bóng, một khi mất bóng, ví dụ 4-4-2 thành 3-2-5.
- **E37. Chọn hướng tấn công (Vừa).** Trái, giữa, phải, hoặc nhắm một hậu vệ yếu.
- **E38. Chỉ định người đá (Vừa).** Phạt góc, đá phạt và phạt đền.
- **E39. Chỉ đạo lên đối thủ (Vừa).** Luôn áp sát một người, ép sang chân không thuận.
- **E40. Đối thủ có cá tính (Vừa).** Đội trùm kèm ngôi sao của người chơi, đổi cách đá khi bị dẫn.

### Xem trận trực tiếp

- **E41. ★ Hiện ý đồ của đội (Vừa).** Một dòng nhỏ như "Đang dồn biên trái". Engine đã tính sẵn nhưng người chơi không thấy.
- **E42. ★ Phản hồi sau khi đổi chiến thuật (Vừa).** Cho biết đội đang đổi gì, và 5–10 phút sau có hiệu quả không.
- **E43. ★ Tốc độ x1/x2.** Xem T1. Phần xem lại bàn thắng đã bỏ (2027-01-02).
- **E44. Chuyển động báo trước (Vừa).** Vung chân trước sút căng, nhìn lên trước chuyền dài, lấy đà trước khi nhảy.
- **E45. Nhãn ngắn cho pha hay (Nhỏ).** "Cứa lòng", "Một chạm", "Cắt bóng", hiện cạnh cầu thủ rồi mất.
- **E46. Vẽ đường chuyền quyết định (Nhỏ).** Trước đây định hiện trong đoạn xem lại bàn thắng (Đ3, đã bỏ); nếu làm thì cần chỗ hiện khác, ví dụ lúc ăn mừng.
- **E47. Thanh thế trận (Vừa).** Đội nào đang ép sân trong vài phút gần nhất.
- **E48. Thống kê sâu hơn (Vừa).** Chất lượng cơ hội, bản đồ cú sút, cánh tấn công nhiều, điểm từng người.
- **E49. Chạm vào cầu thủ (Vừa).** Xem thể lực, nhiệm vụ đang làm và chỉ đạo nhanh.
- **E50. Bảng giữa hiệp (Vừa).** 2–3 nhận xét và nút sửa ngay. Dùng chung phần nhận xét với T10.
- **E51. Âm thanh theo tình huống, thông báo không che vòng cấm.** Xem Đ1 và Đ2.
- **E52. Hiệp phụ và luân lưu (Lớn).** Cho các trận buộc phải có đội thắng. Luân lưu cũng là chỗ hợp để người chơi chọn hướng sút.

### Thứ tự nên làm trong phần này

1. **Giữ bóng và vào vòng cấm:** E1, E2, E7, E8, E14, E15, E21. Bảy mục này hỗ trợ nhau nên đo chung.
2. **Phòng ngự:** E29, E30, E31, ngay sau bước 1, vì tấn công tốt lên có thể đẩy số bàn vượt 3,2 mỗi trận.
3. **Can thiệp của HLV:** E33, E34, E41, E42.
4. **Xem trận hay hơn:** E43, E44, E45, E51.

Mọi mục vẫn theo tỉ lệ và chỉ số cầu thủ. Mỗi thay đổi trong engine cần chạy lại loạt 200 trận để giữ số bàn (2,2–3,2), số lỗi (4–6 một trận) và tỉ lệ sút trúng.

## 5. Trước khi phát hành

- **P1. Ghi nhận lỗi và điểm bỏ cuộc (Vừa).** Biết app văng ở đâu, người mới dừng ở bước hướng dẫn nào. Không có số này thì khó biết T2 và T3 có tác dụng không.
- **P2. Kiểm tra bản quyền (Nhỏ).** App có file hình mang tên CLB thật, như `arsenal.svg` và `ac-milan.svg`. Cần chắc các hình này được phép dùng, nếu không thì thay trước khi đưa lên cửa hàng.
- **P3. Cho 5 người chưa từng chơi thử (Nhỏ).** Chỉ quan sát, không chỉ dẫn. Ghi lại thời gian tới trận đầu và chỗ họ dừng lại.

## Thứ tự làm gợi ý

1. **Đợt 1, sửa nhanh:** M1, M3, Đ2, T3, T4, T5, T12.
2. **Đợt 2, cảm giác trận đấu:** Đ1, Đ5, T1, T13.
3. **Đợt 3, người mới:** T2, T6, T7, T9, T10, P1, P3.
4. **Đợt 4, engine và chiều sâu:** E1, E2, E7, E8, E14, E15, E21, rồi E29–E31 và E33, E34, E41, E42.
5. **Đợt 5, theo kết quả đo và phản hồi:** M2, M5, Đ9, T11, T20.
