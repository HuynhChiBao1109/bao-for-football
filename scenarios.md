# Danh mục tình huống trên sân và quyết định kỳ vọng

> Tài liệu **đặc tả**: mô tả hành vi thực tế nhất nên có, không mô tả code hiện tại. Mỗi mã tình huống (KO-1, BU-3…) sau này thành một scenario test. Từ vựng và mã quy tắc (S*, P*, B*, F*, U*, N*, K*, R*…) lấy từ `logic.md` mục 25, 26, 27.

## Mục lục

| Phần | Mã | Số tình huống | Nội dung |
|---|---|---|---|
| 1 | KO | 4 | Giao bóng, đầu hiệp, sau bàn thắng |
| 2 | BU | 14 | Phát động từ thủ môn và hàng thủ (Z1) |
| 3 | MID | 16 | Triển khai giữa sân (Z2) |
| 4 | ATK | 19 | Tấn công 1/3 cuối trước khối phòng ngự lùi sâu (Z3) |
| 5 | OVL | 13 | Hơn người, thiếu người, đối mặt thủ môn |
| 6 | CTR | 9 | Phản công ngay sau khi giành bóng |
| 7 | LOSS | 10 | Vừa mất bóng: phản pressing, bị phản công |
| 8 | DEF | 17 | Phòng ngự có tổ chức |
| 9 | LB | 12 | Bóng không chủ, bóng hai |
| 10 | GK | 9 | Thủ môn |
| 11 | SP | 15 | Bóng chết: phạt góc, đá phạt, ném biên, penalty |
| 12 | CTX | 12 | Bối cảnh trận: tỉ số, phút, thẻ đỏ, thể lực, chiến thuật |
| | | **150** | Cuối tài liệu: Dùng để kiểm tra |

## Cách đọc

Mỗi tình huống là một khoảnh khắc 2–6 giây. **Bối cảnh** đủ để dựng lại trên sân: phút, tỉ số, bóng ở đâu, ai cầm, những người liên quan của hai đội đứng đâu, áp lực, chiến thuật; người không được nhắc giữ đội hình bình thường. **Bảng** nói mỗi vị trí liên quan nên quyết định gì, di chuyển ở tốc độ nào, và tỉ lệ thô của phương án chính so với phương án khác: đây là xu hướng, không phải luật cấm. **Kết quả kỳ vọng** là diễn biến hợp lý nhất kèm các kết cục khác. **Sai nếu thấy** là dấu hiệu trên UI chứng tỏ logic sai, kể cả khi kết cục trông hợp lý. **Mã liên quan** dẫn tới quy tắc trong `logic.md`. Bảng **Biến thể** cho biết khi đổi một yếu tố (vị trí bóng, áp lực, chiến thuật, tỉ số) thì quyết định đổi thế nào.

## Quy ước

**Vị trí.** GK, CB, FB (LB / RB, gồm cả LWB / RWB), DM (CDM), CM, CAM, W (LW / RW / LM / RM), ST. Tiền vệ tấn công luôn viết là **CAM**. Bảng R1–R20 trong `logic.md` 27 ghi "AM", nghĩa là CAM ở tài liệu này.

**Hai đội.** Đội **A** là đội cầm bóng lúc tình huống bắt đầu, đội **B** là đội kia. Ví dụ "LW A", "RB B". Ở phần DEF, A vẫn là đội có bóng, nhưng bảng tập trung vào quyết định của B.

**Vị trí trên sân.** Sân 105 × 68 m. Trái / phải luôn nhìn theo **hướng tấn công của A**, nên LW A đối mặt RB B.

| Cách viết | Nghĩa |
|---|---|
| cách gôn A 30 m | 30 m tính dọc sân từ vạch khung thành của A |
| cách gôn B 20 m | 20 m tính dọc sân từ vạch khung thành của B |
| lệch trái 12 m | 12 m bên trái trục dọc giữa sân (biên ở lệch 34 m) |
| sát biên trái | lệch trái khoảng 30–33 m |
| hành lang trong | lệch 12–22 m, giữa biên và trung lộ |
| rìa vòng cấm | cách gôn 17–22 m; vòng cấm sâu 16.5 m, rộng 40 m; chấm penalty 11 m; khu 5.5 m |

**Ba khu theo vị trí bóng** (logic.md 26.2, quy ra mét gần đúng): **Z1** cách gôn nhà của đội có bóng dưới 35 m; **Z2** 35–65 m; **Z3** cách gôn đối phương dưới 40 m.

**Mặc định khi không ghi.** Cả hai đội 4-3-3 với tuyến giữa DM – CM – CAM (CM có thể ghi LCM / RCM theo bên). Chiến thuật cân bằng. Tỉ số 0-0, phút 30. Thể lực bình thường, chỉ số các cầu thủ ngang nhau (~75). Trận đấu không có thay người.

**Thời gian.** "Giây" là thời gian mô phỏng ở nhịp thật: bóng và người di chuyển với tốc độ thật, 1 tick = 0.4 s. Không phải đồng hồ hiển thị (chạy nhanh gấp 15). Chuỗi dài đếm bằng **nhịp**: một nhịp là một hành động có bóng (một đường chuyền, một lần dẫn bóng).

**Tốc độ.** đứng / đi bộ / chạy nhẹ / nước rút. "Đứng" chỉ dùng khi người đó đã ở đúng chỗ và đang chờ hợp lệ (người đá phạt, thủ môn đứng chắn); "(lùi)" nghĩa là di chuyển lùi mặt vẫn hướng về bóng.

**Tỉ lệ.** Là xu hướng (logic.md 27.1): **thường** ≈ từ 50 % trở lên, **đôi khi** ≈ 15–35 %, **hiếm** ≈ dưới 10 %. Tỉ lệ trong một ô là của người đó, không phải của cả đội. Chỉ số, tính cách, áp lực và chiến thuật đẩy tỉ lệ lên xuống; không có phương án nào bị cấm hẳn.

**Luật luôn đúng ở mọi tình huống** (logic.md 25.1, 25.10):

- Không ai đứng chờ khi bóng sống; người không có việc trực tiếp vẫn chạy nhẹ theo bóng.
- Không ai dịch chuyển tức thời, kể cả khi bóng chết.
- Bóng không chủ: người tới sớm nhất **mỗi đội** nước rút (B1), người thứ hai cũng vậy (B2), người thứ ba khi bóng ở gần khung thành (B3).
- Quanh một quả ném biên chỉ 3–4 người mỗi đội.
- "Khối còn lại": người không có trong bảng giữ đội hình theo M1–M5 (đội có bóng) hoặc M10–M15 (đội không bóng).

---

## 1. Giao bóng, đầu hiệp, sau bàn thắng (KO)

#### KO-1 Giao bóng đầu trận, hai đội cân bằng

**Bối cảnh:** Phút 0, 0-0. Bóng ở chấm giữa sân, ST A giao, CAM A đứng cạnh lệch phải 2 m. Hai CB A cách gôn A 30 m, FB A sát biên ở 35 m, DM A ở 42 m giữa trục. ST B và hai W B đứng sát vòng tròn giữa sân (ngoài vòng 1–3 m). Mọi người ở phần sân mình.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| ST A | Chạm ngắn rồi dâng lên vạch việt vị | đứng → chạy nhẹ | Thường ~70 % chuyền về CM / DM; đôi khi ~25 % chạm ngang cho CAM; hiếm ~5 % chuyền dài ngay |
| CAM A | Nhận, chuyền về DM hoặc CB cách 15–25 m, rồi dâng vào khe giữa hai tuyến | chạy nhẹ | Thường ~70 % chuyền về; đôi khi ~20 % chuyền ngang cho CM; hiếm ~10 % xoay người dẫn lên khi không ai ép |
| DM A | Lùi 3–5 m, mở góc chéo, chuyền ra CB hoặc FB phía trống | chạy nhẹ | Hiếm ~5 % chuyền dài ngay |
| CB, FB A | CB tách rộng; FB dâng lên gần giữa sân, sát biên | chạy nhẹ | — |
| W A | Lên ngang vạch việt vị, giữ biên | chạy nhẹ | Nước rút chỉ khi có đường phất dài |
| ST, W B | ST ép người nhận đầu tiên, cong đường chạy chặn đường chuyền ngang; W chặn đường ra FB | nước rút 2–3 s → chạy nhẹ | Dừng ép khi bóng về CB có 2 đường chuyền trống |

**Kết quả kỳ vọng:** A giữ bóng qua 3–6 đường chuyền ngắn ở phần sân mình rồi đưa bóng lên Z2 qua FB hoặc CM (~75 %). Đôi khi (~15 %) A phất dài về ST / W sau 2–3 nhịp vì bị ép. Hiếm (~10 %) B cướp được bóng trong 3–4 nhịp đầu.

**Sai nếu thấy:** bóng giao thẳng cho đối phương; cả đội A đứng yên 2 giây sau giao bóng; cầu thủ B đứng trong vòng tròn giữa sân trước khi bóng lăn; ST A đứng lại ở chấm giữa sân sau khi chuyền.

**Mã liên quan:** T7, M1, M2, U2, U4, N22.

**Biến thể:**

| Thay đổi | Quyết định đổi thế nào |
|---|---|
| A chơi long_ball | ~50 % bóng về CB rồi phất vào khe biên cho W / ST trong 2–3 nhịp đầu |
| B pressing cao, 3 người ép ngay | Bóng về GK nhiều hơn (~40 %), DM lùi giữa hai CB (xem KO-3) |
| A đá 4-4-2 | ST thứ hai đứng cạnh, nhận và chuyền về CM; cả hai ST sau đó dâng lên |

#### KO-2 Giao bóng khi đang thua 0-1 phút 82

**Bối cảnh:** A vừa bị thủng lưới, thua 0-1 phút 82 (chase_game). B dẫn bàn, lùi về 4-5-1 khối giữa: hàng tiền vệ B cách gôn B 35 m, ST B đứng ở giữa sân nhưng không ép mạnh. ST A giao bóng về CM.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| ST A | Chạm về CM rồi chạy vào khe giữa hai CB B | nước rút | — |
| CM A | Đưa bóng lên trong 1–2 nhịp: phất chéo vào khe sau RB B cho LW, hoặc chuyền ra FB đã dâng cao | chạy nhẹ | Thường ~45 % phất chéo / chuyền dài trong 2 nhịp; ~45 % ra FB rồi tạt sớm; hiếm ~10 % luân chuyển chậm về CB |
| FB A | Dâng ngay lên ngang tuyến tiền vệ B, sát biên | nước rút | — |
| CAM A | Dâng sát ST, sẵn sàng tranh bóng hai | chạy nhẹ → nước rút khi bóng bay | — |
| CB A | Dâng tới giữa sân, bám ST B | chạy nhẹ | Chỉ 2 CB + DM ở lại phía sau |
| Khối B | Giữ hai hàng ngang, không ép người cầm bóng ở phần sân A | chạy nhẹ | ST B chỉ chặn đường chuyền ngang |

**Kết quả kỳ vọng:** Bóng vào 1/3 cuối của B trong 2–4 nhịp (~70 %). CB B đánh đầu phá khoảng một nửa số quả phất, A tranh bóng hai nhờ CAM / CM đã dâng. B phản công được khi cướp bóng hai (~20 %), vì A chỉ còn 2–3 người phía sau.

**Sai nếu thấy:** A chuyền 8–10 đường trong phần sân mình như lúc 0-0; cầu thủ A đi bộ về vị trí trước khi giao bóng; B ép tầng cao dù đang dẫn và tự mở khoảng trống sau lưng; CB A dâng vào tận vòng cấm B.

**Mã liên quan:** T7, L4, M5, X5, logic.md 7.5 (chase_game).

#### KO-3 Đầu hiệp 2, B pressing ngay từ giao bóng

**Bối cảnh:** Phút 46, 1-1. B pressing cao (mentality attacking, độ sâu 8). ST A giao bóng về CM. Ngay khi bóng lăn, ST B, CAM B và hai W B nước rút lên ép; hàng thủ B dâng tới cách gôn B 55 m (qua giữa sân 2 m), sau lưng trống khoảng 45 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CM A | Một chạm về DM / CB, không xoay người khi có người sau lưng | chạy nhẹ | Thường ~65 % về sau; đôi khi ~25 % ra FB; hiếm ~10 % xoay người |
| DM A | Lùi giữa hai CB, cùng GK tạo nhóm 4 người phía sau | chạy nhẹ → nước rút nếu bị khoá | — |
| GK A | Đứng 6–8 m trước khung thành, làm người thứ 11 | chạy nhẹ | — |
| CB A | Tách rộng; nhận rồi chuyền cho người trống hoặc về GK | chạy nhẹ | — |
| ST, W A | Đứng ngang vạch việt vị, bứt tốc khi GK / CB có thời gian chuyền dài | đi bộ → nước rút | — |
| ST, CAM, W B | Ép người cầm bóng, mỗi người khoá một đường chuyền | nước rút | Ép 3–5 nhịp chuyền, sau đó lùi về nếu không cướp được |

**Kết quả kỳ vọng:** Thường (~50 %) bóng về GK trong 3 nhịp, rồi GK đá dài vào khoảng trống sau hàng thủ B (L1) hoặc chuyền cho CB / FB vừa thoát người. Đôi khi (~30 %) A thoát pressing bằng chuyền ngắn và có 3v3 ở giữa sân. B cướp được ở phần sân A ~20 %.

**Sai nếu thấy:** B chỉ có 1 người ép, 9 người đứng ở phần sân mình (pressing cao nhưng không thấy); A cố dẫn bóng qua 3 người; ST A lùi về sát CB nên không ai đe doạ khoảng trống sau hàng thủ B.

**Mã liên quan:** T7, U12, U14, L1, L2, M10, M11.

#### KO-4 Sau bàn thắng: hai đội trở về giao bóng

**Bối cảnh:** B vừa ghi bàn từ quả phạt góc bên trái của A. Lúc bóng vào lưới, 6 cầu thủ B và 9 cầu thủ A ở trong vòng cấm A. A sẽ giao bóng.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| Người ghi bàn B | Chạy ăn mừng về phía cột cờ / đồng đội, rồi về phần sân mình | chạy nhẹ → đi bộ | — |
| Đồng đội B | 2–4 người tới chúc mừng, số còn lại chạy về vị trí | chạy nhẹ | — |
| GK A | Lấy bóng trong lưới, đá / ném về phía giữa sân | đi bộ | — |
| Cầu thủ A | Chạy về vị trí giao bóng | chạy nhẹ | Đi bộ nếu A đang dẫn nhiều bàn |
| ST, CAM A | Tới chấm giữa sân | chạy nhẹ | — |

**Kết quả kỳ vọng:** Có đủ thời gian chuẩn bị để mọi người chạy về (đồng hồ trận đấu đứng yên trong lúc này). Mọi người tới vị trí bằng cách chạy. Chỉ giao bóng khi mọi cầu thủ B đã về phần sân B.

**Sai nếu thấy:** cầu thủ nhảy tức thời về đội hình giao bóng; giao bóng khi còn cầu thủ B ở phần sân A; cả 22 người đứng yên vài giây rồi mới đồng loạt chạy.

**Mã liên quan:** S10, T7, 25.1 luật 3.

---

## 2. Phát động từ thủ môn và hàng thủ (BU, Z1)

#### BU-1 GK ôm bóng, đội nhà mở rộng, đối thủ lùi khối giữa

**Bối cảnh:** Phút 22, 0-0. GK A vừa bắt dính quả tạt, đứng ở chấm penalty nhà (cách gôn A 11 m). B lùi khối giữa 4-4-2: hai ST B cách gôn A 40–45 m, tiền vệ B ở 50 m, hàng thủ B ở 65 m. Cầu thủ A lúc đó còn ở trong và quanh vòng cấm nhà.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| GK A | Chờ 1–3 s cho đồng đội toả ra, rồi lăn / ném cho CB hoặc FB phía trống | đi bộ tới mép vòng cấm | Thường ~65 % lăn / ném ngắn; đôi khi ~25 % ném dài cho FB / CM ở 30–35 m; hiếm ~10 % đá dài |
| CB A (2) | Tách ra hai góc vòng cấm, cách nhau ~25 m, quay mặt ra sân | chạy nhẹ | — |
| FB A | Dâng lên sát biên, cách gôn A 30–35 m | chạy nhẹ | — |
| DM A | Đứng trước vòng cấm 20–25 m, trục giữa, giữa hai ST B | chạy nhẹ | — |
| CM, CAM A | Dâng lên hành lang trong; CAM vào khe giữa hai tuyến B | chạy nhẹ | — |
| W, ST A | Giữ rộng, giữ sâu, kéo hàng thủ B lùi | chạy nhẹ | — |
| ST B (2) | Đứng chắn đường vào DM, không vào vòng cấm A | đi bộ / chạy nhẹ | Ép CB chỉ khi CB chạm bóng lỗi |

**Kết quả kỳ vọng:** GK lăn cho CB → CB dẫn lên 10–15 m (U3) → chuyền cho DM hoặc FB. A qua giữa sân trong 3–6 nhịp mà không mất bóng (~85 %). Hiếm (~10 %) CB chuyền hỏng bị cắt ở 35–40 m.

**Sai nếu thấy:** GK đá dài ngay dù có 2 CB trống; GK ôm bóng quá 6 s khi đồng đội đã toả ra; CB đứng trong khu 5.5 m sát GK; ST B lao vào vòng cấm A trong khi đội B đang đá khối giữa.

**Mã liên quan:** G1, U3, U10, logic.md 26.4 (đội hình phát động).

**Biến thể:**

| Thay đổi | Quyết định đổi thế nào |
|---|---|
| A dẫn 1-0 phút 80 | GK chờ 4–6 s, lăn chậm cho CB; không ném nhanh (xem GK-7) |
| B còn 6 người ở phần sân A sau pha tạt hỏng | Ném / đá nhanh để phản công (xem CTR-3) |
| Hai ST B cùng đứng lệch phải | GK chọn bên trái ~85 % |

#### BU-2 Phát bóng lên ngắn, đối thủ có 1 tiền đạo ép

**Bối cảnh:** Phát bóng lên của A, bóng đặt ở mép khu 5.5 m, lệch phải 5 m. B 4-5-1: ST B đứng giữa hai CB A ở mép vòng cấm (cách gôn A 17 m); 5 tiền vệ B ở 40–45 m. DM A ở 25 m, trục giữa.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| GK A | Chuyền ngắn cho CB không nằm trong bóng che của ST B | đứng | Thường ~80 % ngắn; ~10 % cho DM khi ST B quay lưng về DM; hiếm ~10 % đá dài |
| CB A (2) | Tách hai góc vòng cấm; CB nhận bóng chuyền tiếp cho DM hoặc dẫn lên | chạy nhẹ | Dẫn lên khi ST B ép CB kia (~40 %) |
| DM A | Đứng sau ST B 10–14 m, lệch khỏi bóng che, quay người được | chạy nhẹ | — |
| FB A | Ngang bóng hoặc trước bóng không quá 8 m, sát biên | chạy nhẹ | — |
| ST B | Cong đường chạy ép CB có bóng, chặn đường về CB kia | nước rút 2 s → chạy nhẹ | Không đuổi qua lại giữa hai CB quá 2 lần |

**Kết quả kỳ vọng:** 3 đánh 1 (2 CB + DM, thêm GK) đưa bóng qua ST B trong 2–3 nhịp (~90 %). DM nhận bóng quay người, hoặc CB dẫn qua 35 m.

**Sai nếu thấy:** GK đá dài khi chỉ 1 người ép; DM đứng ngay sau lưng ST B (bị che); CB chuyền ngang 4 m cho CB kia trong vòng cấm khi ST B ở sát; tiền vệ B ở 40 m bỏ khối lên ép mà không có tín hiệu.

**Mã liên quan:** T2, U11, U2, U3, N6.

#### BU-3 Phát bóng lên khi đối thủ ép tầng cao kèm người

**Bối cảnh:** Phút 12, 0-0. B pressing cao kèm người: ST B và hai W B đứng trước 2 CB A và GK; CAM B bám DM A; 2 CM B bám CM và CAM A; FB B dâng bám FB A; 2 CB B ở giữa sân bám ST và W A. Sau lưng hàng thủ B trống khoảng 40 m. Phát bóng lên của A.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| GK A | Ngắn nếu một người có ≥ 4 m trống và đường chuyền sạch; không thì đá dài vào ST / khoảng trống | đứng | ~45 % ngắn; ~45 % dài; ~10 % chip qua đầu W B cho FB |
| DM A | Lùi giữa hai CB (U12), kéo CAM B theo để mở chỗ cho CM | chạy nhẹ → nước rút | — |
| CB A (2) | Tách rộng tới cạnh vòng cấm; bị ép thì chơi một chạm | chạy nhẹ | — |
| CM, CAM A | Một người lùi nhận (kéo người kèm), người kia đứng gần điểm rơi bóng dài | chạy nhẹ | — |
| ST A | Đứng giữa hai CB B, không chiến hoặc bứt tốc | đi bộ → nước rút khi GK đá | — |
| W A | Giữ cao, sát biên để FB B không dám dâng hết | chạy nhẹ | — |

**Kết quả kỳ vọng:** Đá dài: ST tranh không chiến với CB B ~45/55; CAM / CM A trong 10 m quanh điểm rơi nên A có bóng hai ~45 %. Đi ngắn: thoát pressing ~50 % qua chuỗi một chạm DM → FB; mất bóng ở Z1 ~15 % (rất nguy hiểm).

**Sai nếu thấy:** GK chuyền cho CB đang bị kèm sát 2 m trong vòng cấm; GK phất dài khi DM có 8 m trống và quay người được; không người A nào trong 15 m quanh điểm rơi; ST A lùi về sát CB làm mất mục tiêu đá dài.

**Mã liên quan:** T2, U12, U14, L2, A2, B1, B2.

#### BU-4 Phát bóng lên dài có chủ đích

**Bối cảnh:** A chơi long_ball, ST A cao to (không chiến tốt hơn CB B). B 4-4-2 khối giữa, hàng thủ B cách gôn B 30 m. Phát bóng lên ở giữa khu 5.5 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| GK A | Đá dài vào hành lang trái, điểm rơi cách gôn A 55–60 m, nhắm ST | đứng | Thường ~75 % dài; ~25 % ngắn nếu CB trống |
| ST A | Chạy chéo ra hành lang trái, nơi RB B thấp hơn; đánh đầu chuyền xuống hoặc chạm nối | chạy nhẹ → nước rút khi bóng bay | — |
| LW A | Chạy vượt sau ST để đón cú chạm nối | nước rút khi bóng rời chân | — |
| CAM A | Đứng sau ST 8–10 m đón bóng đánh đầu chuyền xuống | chạy nhẹ → nước rút | — |
| CM A | Đứng sau điểm rơi 15 m, lấp bóng hai | chạy nhẹ | — |
| CB B gần nhất | Tranh không chiến, đứng phía khung thành | nước rút | — |
| DM B | Đứng trước điểm rơi đón bóng hai | chạy nhẹ → nước rút | — |

**Kết quả kỳ vọng:** CB B thắng không chiến ~55 %, bóng hai rơi giữa sân, người tới trước có bóng (thường DM B hoặc CAM A). ST A thắng ~45 %: đánh đầu chuyền xuống cho CAM (A2) hoặc chạm nối cho LW chạy sau lưng.

**Sai nếu thấy:** không tiền vệ A nào trong 15 m quanh điểm rơi; ST đứng yên chờ bóng trong khi CB B lên trước; cả 4 hậu vệ B cùng bật nhảy; GK đá vào giữa trục nơi CB cao nhất của B đứng.

**Mã liên quan:** T2, L3, A1, A2, A5, B1, B2.

#### BU-5 CB dẫn bóng khi không bị ép

**Bối cảnh:** CB trái A có bóng cách gôn A 25 m, lệch trái 10 m, quay mặt lên. B 4-4-2 khối giữa: 2 ST B ở 45 m chắn đường vào DM. Trước mặt CB trống 15 m. LB A sát biên ở 30 m; DM A ở 35 m giữa trục, bị che.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CB trái A | Dẫn bóng lên 10–15 m tới khi một người B phải bước ra (≤ 8 m), rồi chuyền cho người vừa được giải phóng | chạy nhẹ | Thường ~60 % dẫn; đôi khi ~25 % chuyền ngay ra LB; hiếm ~10 % chuyền xuyên tuyến vào CAM; ~5 % chuyền ngang CB kia |
| CB phải A | Lùi chéo 5 m phía sau, làm đường về | chạy nhẹ | — |
| DM A | Dịch sang phải 5–8 m ra khỏi bóng che của ST B | chạy nhẹ | — |
| LB A | Giữ biên, ngang bóng hoặc trước 5–8 m | chạy nhẹ | — |
| ST B gần | Bước ra chặn CB khi CB qua 35 m | chạy nhẹ → nước rút ngắn | Bước ra là mở đường vào DM |

**Kết quả kỳ vọng:** CB dẫn tới 35–40 m (vào Z2), một người B bước ra, CB chuyền cho người trống (DM / LB / CM). A vào Z2 an toàn ~75 %.

**Sai nếu thấy:** CB đứng giữ bóng 3 s không làm gì; CB dẫn thẳng vào 2 người B; CB phất dài trong khi trước mặt trống; cả hai CB cùng dâng, không ai bọc lót.

**Mã liên quan:** U3, U10, U2, N6, M5.

#### BU-6 Bẫy ở biên: LB nhận bóng sát biên bị ép

**Bối cảnh:** LB A nhận bóng sát biên trái, cách gôn A 30 m, mặt hướng dọc biên. RW B ép từ phía trong (chặn đường về CB), CM B khoá LCM A, RB B dâng bám LW A. CB trái A cách 15 m, GK cách 28 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| LB A | Một chạm về CB trái hoặc GK, không cố đi dọc biên | chạy nhẹ | Thường ~55 % về CB / GK; đôi khi ~20 % dọc biên cho LW khi LW tách được 3 m; hiếm ~10 % phá ra biên (C3); ~15 % bị cướp hoặc bóng ra biên |
| CB trái A | Lùi xuống tạo góc chéo 12–15 m | chạy nhẹ | — |
| GK A | Bước sang trái, sẵn sàng nhận | chạy nhẹ | — |
| DM A | Mở góc phía trong nếu RW B không che | chạy nhẹ | — |
| LW A | Lùi 8–10 m kéo RB B theo, hoặc bứt tốc sau lưng nếu RB B không theo | chạy nhẹ / nước rút | — |
| CB phải, RB A | Chuẩn bị nhận đổi cánh, RB dâng lên | chạy nhẹ | — |

**Kết quả kỳ vọng:** Bóng về CB / GK rồi sang CB phải / RB trong 2–3 nhịp (U6). B dịch chậm hơn bóng, RB A có 10 m trống (~60 %). Mất bóng ở biên ~15 %, ném biên cho B ~10 %.

**Sai nếu thấy:** LB cố rê qua 2 người dọc biên; LB chuyền ngang vào trung lộ qua người CM B; không ai lùi tạo đường thoát; cả đội A dồn hết sang trái.

**Mã liên quan:** U13, U6, U4, C3, D8.

#### BU-7 FB nhận bóng có khoảng trống phía trước

**Bối cảnh:** CB phải A chuyền cho RB A sát biên phải, cách gôn A 28 m. LW B (đang đứng trung lộ chắn DM) phải chạy 12 m mới tới RB. Trước mặt RB trống 15 m. RW A ở biên cách gôn A 55 m, bị LB B kèm; RCM A ở hành lang trong 40 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| RB A | Khống chế hướng lên, dẫn 10–15 m, rồi chuyền vào chân RW hoặc RCM | chạy nhẹ | Thường ~55 % dẫn rồi chuyền; đôi khi ~30 % chuyền ngay cho RCM; hiếm ~10 % chuyền dọc biên vào khoảng trống sau LB B; ~5 % về CB |
| RW A | Lùi 5–8 m nhận chân, hoặc bứt tốc nếu LB B dâng theo | chạy nhẹ / nước rút | — |
| RCM A | Mở góc chéo phía trong, cách RB 12–15 m | chạy nhẹ | — |
| CB phải A | Ở lại, lệch vào trong, chéo sau RB | chạy nhẹ | — |
| LW B | Chạy chéo ép RB, chặn đường vào trong | nước rút | — |

**Kết quả kỳ vọng:** A vào Z2 bên phải bằng chuyền ngắn (~70 %). LB B phải chọn kèm RW hay chặn RB; chọn sai thì A có 2v1 (xem OVL-1).

**Sai nếu thấy:** RB chuyền về CB ngay dù phía trước trống; RB đứng khống chế 2 s chờ LW B tới; RCM và RW cùng lùi về một chỗ.

**Mã liên quan:** U5, U3, M1, M2, N22.

#### BU-8 CB bị ép sát trong vòng cấm phải phá bóng

**Bối cảnh:** Bóng bật ra sau pha tạt, CB phải A khống chế trong vòng cấm, cách gôn A 10 m, lệch phải 6 m. ST B ép sát 1.5 m phía trước, CAM B chặn đường về CB trái, LW B chặn đường ra RB. GK A đứng trên vạch.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CB phải A | Phá một chạm, bổng và xa, hướng ra biên phải | — | Thường ~75 % phá; đôi khi ~15 % chuyền cho RB khi RB có ≥ 5 m; hiếm ~5 % về GK; ~5 % bị chặn ngay chân (P2) |
| RB, RW A | Sau cú phá, dâng ra tranh bóng hai; RW đuổi theo bóng | nước rút | — |
| Hàng thủ A | Dâng lên 8–10 m ngay khi bóng rời vòng cấm | chạy nhẹ → nước rút | — |
| GK A | Ra mép khu 5.5 m | chạy nhẹ | — |
| ST, CAM B | Cố chặn cú phá, sau đó lùi khỏi vị trí việt vị | nước rút → chạy nhẹ | — |

**Kết quả kỳ vọng:** Bóng ra biên (ném biên cho B ~35 %) hoặc rơi giữa sân cho hai đội tranh (~50 %). Phá hỏng rơi ở rìa vòng cấm ~10 % (C12); bị chặn ~5 %.

**Sai nếu thấy:** CB dẫn bóng ngang trong vòng cấm; CB chuyền 3 m cho CB kia đang bị kèm; phá vào trung lộ ngay chân CAM B; hàng thủ A vẫn đứng trong vòng cấm sau cú phá.

**Mã liên quan:** U9, C1, C10, C11, C12, P2.

#### BU-9 DM lùi giữa hai CB khi đối thủ có 2 tiền đạo ép

**Bối cảnh:** A kiểm soát bóng (short_passing). B 4-4-2 ép: 2 ST B đứng trước 2 CB A (cách gôn A 22 m); hàng tiền vệ B ở 40 m. GK A có bóng sau đường chuyền về.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| DM A | Lùi xuống giữa hai CB, cách gôn A 16–18 m | chạy nhẹ | — |
| CB A (2) | Tách ra hai hành lang trong, cách nhau ~35 m | chạy nhẹ | — |
| FB A | Dâng lên ngang tuyến tiền vệ B (40 m), sát biên | chạy nhẹ | — |
| GK A | Chuyền cho CB không bị ép; cho DM nếu hai ST B cùng ép hai CB | đứng | Thường ~75 % cho CB rộng; ~20 % cho DM; hiếm ~5 % đá dài |
| CB rộng nhận bóng | Có 3v2: dẫn 10–20 m vào khoảng trống giữa ST và W B, rồi chuyền vào CM / FB | chạy nhẹ | — |
| CM, CAM A | Lùi vào hai hành lang trong ở 35–45 m | chạy nhẹ | — |
| ST B (2) | Một người ép bóng, người kia che DM | nước rút → chạy nhẹ | — |

**Kết quả kỳ vọng:** CB rộng luôn có người trống (3v2), dẫn qua tuyến ST B và đưa bóng vào CM / FB ở Z2 (~80 %). W B phải bước lên ép CB thì FB A trống.

**Sai nếu thấy:** DM lùi xuống nhưng hai CB không tách ra (3 người đứng trong 8 m); FB đứng thấp ngang CB (5 người một hàng ngang); CB chuyền dài dù có người trống.

**Mã liên quan:** U11, U12, U3, U2, U5.

#### BU-10 GK nhận bóng chuyền về khi bị ép

**Bối cảnh:** CB trái A chuyền về GK từ 25 m. ST B nước rút ép GK, cách 8 m khi bóng tới. CB phải A ở góc phải vòng cấm nhưng W B đứng trên đường chuyền; RB A ở biên cách gôn A 30 m, trống; DM A ở 25 m bị CAM B bám.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| GK A | Có đường chuyền sạch ≥ 15 m tới FB thì chuyền một / hai chạm; không thì đá dài ra hành lang, tránh trung lộ | đứng | Thường ~50 % đá dài; ~45 % chuyền cho RB / CB trống; hiếm ~5 % đảo người tránh ST B lao quá đà |
| CB trái A | Sau khi chuyền về, lùi ra góc vòng cấm làm đường thoát | chạy nhẹ | — |
| RB A | Lùi 5 m về phía bóng để rút ngắn đường chuyền | chạy nhẹ | — |
| ST B | Cong đường chạy chặn đường chuyền về CB trái | nước rút | — |

**Kết quả kỳ vọng:** GK đá dài ra hành lang (~50 %), bóng hai ở giữa sân. Chuyền ngắn thành công ~40 %. Hiếm (~5 %) ST B chặn được cú đá, bóng bật gần khung thành.

**Sai nếu thấy:** GK dẫn bóng qua ST B; GK chuyền ngang trước khung thành khi W B đứng trên đường; GK giữ bóng tới lúc ST B sát người.

**Mã liên quan:** C5, G3, U9, P2.

#### BU-11 Vừa giành bóng trong vòng cấm nhà, đối thủ còn sát bên

**Bối cảnh:** LB A chặn quả tạt ở khu cột xa, bóng dưới chân LB cách gôn A 14 m, lệch trái 12 m. 3 cầu thủ B trong vòng cấm; RW B cách LB 3 m. LW A đang lùi ở biên trái cách gôn A 30 m; LCM A ở 25 m, lệch trái 8 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| LB A | Chuyền ngay cho người trống cách 8–22 m, ra khỏi vùng trước khung thành (LW ở biên hoặc LCM chéo) | — | Thường ~55 % chuyền ra; đôi khi ~30 % phá dài ra biên khi RW B ≤ 2 m; hiếm ~10 % dẫn ra biên; hầu như không chuyền 2–5 m cho CB |
| LW A | Lùi về biên trái 28–32 m, quay người làm điểm thoát | nước rút | — |
| LCM A | Mở góc chéo 20–25 m | chạy nhẹ | — |
| CB A | Đẩy hàng lên khi bóng ra; không đòi bóng trong vòng cấm | chạy nhẹ | — |
| RW B | Ép LB ngay | nước rút | — |

**Kết quả kỳ vọng:** A đưa bóng ra khỏi vòng cấm (~60 %); phản công nếu B dâng nhiều (~20 %); B giành lại ở rìa vòng cấm (~20 %).

**Sai nếu thấy:** LB chuyền 3 m cho CB đang bị kèm; LB dẫn bóng vào trung lộ vòng cấm; đồng đội đứng nhìn, không mở góc.

**Mã liên quan:** U1, C1, C3, X3.

#### BU-12 Ba trung vệ phát động trước 3 người ép

**Bối cảnh:** A đá 3-5-2 (3 CB, LM / RM làm WB, DM, 2 CM, 2 ST). B 4-3-3 ép: ST B ép CB giữa, 2 W B ép 2 CB lệch; 3 tiền vệ B bám DM và 2 CM A; FB B ở 45 m, chưa dâng vì WB A đứng ở biên. GK A có bóng.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| GK A | Người thứ tư: chuyền cho CB lệch ở bên mà W B đứng sai chỗ | đứng | — |
| CB lệch (có bóng) | W B ép từ trong ra → chuyền dọc cho WB; W B che WB → dẫn bóng vào trong | chạy nhẹ | Thường ~55 % cho WB; ~30 % dẫn vào trong; ~15 % về GK |
| WB A | Lùi 5–8 m để nhận, kéo FB B dâng | chạy nhẹ | — |
| ST A (1 trong 2) | Lùi về hành lang trong nhận bóng bỏ qua tuyến (U7) khi FB B dâng | chạy nhẹ | ST còn lại chạy vào khoảng trống sau FB B |
| FB B | Chọn dâng bám WB (lộ khoảng trống sau lưng) hay giữ hàng | — | — |

**Kết quả kỳ vọng:** 4 (3 CB + GK) đấu 3, A có một người trống mỗi nhịp; bóng tới WB hoặc ST lùi (~70 %). Nếu FB B dâng bám WB, ST A còn lại chạy vào khoảng trống sau lưng FB B.

**Sai nếu thấy:** 3 CB đứng một hàng ngang hẹp 20 m; WB đứng cao ngang ST, không làm điểm thoát; GK không tham gia, đá dài ngay.

**Mã liên quan:** U11, U12, U5, U7, H1.

#### BU-13 Phất dài hợp lệ: có người bứt tốc sau hàng thủ dâng cao

**Bối cảnh:** CB phải A có bóng cách gôn A 30 m, lệch phải 10 m, không bị ép (ST B cách 10 m). B dâng cao (high_line): hàng thủ B ở cách gôn B 48 m. LW A ngang vạch việt vị, đang bứt tốc chéo vào khe giữa RB B và CB phải B. GK B đứng ở mép vòng cấm.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CB phải A | Chuyền dài chéo vào khoảng trống sau hàng thủ B, điểm rơi cách gôn B 20–25 m, lệch trái 15 m | — | Thường ~55 % phất (L1); ~40 % chuyền ngắn cho DM / RB; hiếm ~5 % chuyền vào chân ST đang bị kèm |
| LW A | Bứt tốc theo đường cong, giữ ngang vạch tới lúc bóng rời chân | nước rút | — |
| ST A | Kéo CB B về phía mình, rồi chạy vào vòng cấm | nước rút | — |
| RB B | Quay người đuổi LW (chậm hơn vì phải xoay người) | nước rút | — |
| GK B | Lao ra quét nếu tới điểm rơi trước | nước rút | — |

**Kết quả kỳ vọng:** LW tới bóng trước, đối mặt GK hoặc dẫn vào vòng cấm ~35 %; GK B ra quét ~25 %; việt vị ~15 %; RB B đuổi kịp hoặc bóng ra biên ngang ~25 %.

**Sai nếu thấy:** CB chuyền ngang thêm 3 nhịp khi đường chạy đã đúng thời điểm; LW dừng chạy khi bóng đang bay; bóng dài nhắm vào chân ST đang bị 2 người kèm.

**Mã liên quan:** L1, U8, K10, K11, K12, G5, P1.

#### BU-14 CB chuyền thẳng vào chân ST, bỏ qua một tuyến

**Bối cảnh:** CB trái A có bóng cách gôn A 32 m, lệch trái 8 m. B 4-3-3 khối giữa hơi rộng: giữa CM B và DM B có khe 12 m. ST A lùi về cách gôn B 42 m, CB B bám sau lưng 2 m. CAM A đứng cạnh ST 9 m, phía trong, trống.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CB trái A | Chuyền mạnh, sệt vào chân ST | — | Thường ~50 % (U7, có CAM trong 17 m); ~35 % cho DM / LB; ~15 % dẫn lên |
| ST A | Đón bóng, che người, một chạm nhả cho CAM (H1), rồi xoay người chạy vào chỗ CB B vừa bỏ | chạy nhẹ → nước rút | Xoay người ngay khi CB B không theo (H2) ~15 % |
| CAM A | Nhận bóng nhả quay mặt lên, chọc khe cho W hoặc ST | chạy nhẹ | — |
| CB B bám ST | Theo sát, ép ST quay lưng | nước rút | — |
| DM B | Lùi chắn đường chuyền vào chân ST (X7) | chạy nhẹ | — |

**Kết quả kỳ vọng:** ST nhả bóng thành công ~60 %, CAM quay mặt lên giữa hai tuyến. CB B cắt hoặc tắc ~25 %; ST nhận bóng lỗi, bóng bật ra ~15 % (P10).

**Sai nếu thấy:** CB chuyền vào chân ST khi không có tiền vệ nào trong 17 m; ST nhận bóng rồi chuyền về CB cách 30 m; CAM chạy lên trước ST thay vì đứng làm điểm nhả.

**Mã liên quan:** U7, H1, H2, N31, N47, R11, V1, V2.

---

## 3. Triển khai giữa sân (MID, Z2)

#### MID-1 DM nhận bóng quay lưng, bị ép sau lưng

**Bối cảnh:** CB trái A chuyền vào DM A ở trung lộ, cách gôn A 40 m. CAM B áp sát sau lưng DM 1.5 m đúng lúc bóng tới. RCM A ở chéo phía trên bên phải 12 m; CB phải A trống ở 30 m; LB A ở biên trái 40 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| DM A | Một chạm sang hướng khác: CB phải hoặc RCM; chỉ trả về CB trái khi không còn ai | chạy nhẹ (sau khi chuyền) | Thường ~65 % một chạm sang hướng mới; ~10 % trả về người vừa chuyền; đôi khi ~15 % che bóng rồi xoay theo hướng CAM B lao quá đà; hiếm ~10 % bị cướp / bị phạm lỗi |
| RCM A | Hạ thấp 3–5 m, mở góc chéo cho đường một chạm | chạy nhẹ | — |
| CB phải A | Mở góc 12–15 m, chéo phía sau | chạy nhẹ | — |
| CAM B | Ép sau lưng, chặn hướng xoay | nước rút | Tắc khi DM chạm bóng dài |

**Kết quả kỳ vọng:** Bóng đổi hướng sang phải, CB phải / RCM có thời gian (~70 %). CAM B bị bỏ lại phía sau, A có thêm một người trống ở tuyến giữa.

**Sai nếu thấy:** DM xoay người vào thân CAM B rồi mất bóng; DM giữ bóng 2 s quay lưng khi đang bị ép; DM một chạm quay lưng chuyền dài lên tuyến trên.

**Mã liên quan:** N34, N21, N26, N42, D7.

**Biến thể:**

| Thay đổi | Quyết định đổi thế nào |
|---|---|
| CAM B tới muộn, còn cách 4 m | DM xoay người (~60 %) và chuyền lên CM / CAM |
| DM có chỉ số chuyền và thăng bằng cao | Che bóng rồi xoay người tăng lên ~30 % |
| Bóng tới DM mạnh, DM kỹ thuật thấp | Nhận bóng lỗi bật ra (P10) tăng lên ~20 % |

#### MID-2 DM nhận bóng trống: đổi cánh hay chơi thẳng

**Bối cảnh:** DM A ở trung lộ cách gôn A 45 m, không ai trong 8 m, quay mặt lên. B 4-4-2 khối giữa đã dồn sang trái (bóng vừa ở cánh trái A). RB A sát biên phải ở 50 m, trống 12 m. CAM A ở khe giữa hai tuyến nhưng có 2 CM B cách 4 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| DM A | Đổi cánh cho RB bằng đường chuyền nửa bổng 30 m | đứng → chạy nhẹ theo bóng | Thường ~45 % đổi cánh; đôi khi ~30 % chuyền ngắn cho CM; ~15 % chuyền thẳng vào CAM; hiếm ~10 % dẫn lên |
| RB A | Dâng lên, mở người đón bóng | chạy nhẹ | — |
| RW A | Kéo LB B vào trong hoặc lên cao để RB có chỗ | chạy nhẹ | — |
| CM A | Dịch sang phải theo bóng | chạy nhẹ | — |
| Khối B | Dịch ngang khi bóng bay | chạy nhẹ; nước rút với người gần RB | — |

**Kết quả kỳ vọng:** RB nhận bóng có 1–2 s trống, dẫn lên hoặc phối hợp với RW (~70 %). Đường chuyền bị cắt ~10 %.

**Sai nếu thấy:** DM chuyền thẳng vào CAM đang bị 2 người kèm; DM giữ bóng tới khi khối B dịch xong; RB đứng yên chờ bóng.

**Mã liên quan:** N32, R9, R7, U6, M2.

#### MID-3 CM xoay người có khoảng trống, CAM trống giữa hai tuyến

**Bối cảnh:** RCM A nhận bóng nửa xoay người ở hành lang trong bên phải, cách gôn A 50 m. Người B gần nhất cách 5 m. CAM A đứng giữa tuyến tiền vệ và hàng thủ B, trống 3 m, cách RCM 18 m. ST A đang kéo hai CB B; LW A bắt đầu chạy chéo.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| RCM A | Chuyền thẳng vào chân CAM | chạy nhẹ (sau khi chuyền) | Thường ~50 %; đôi khi ~20 % chọc khe cho LW / ST đang bứt tốc (N30); ~20 % dẫn lên; ~10 % chuyền ngang |
| CAM A | Đón bóng nửa người, quay lên; hoặc nhả cho RCM đã chạy tiếp | chạy nhẹ | — |
| ST A | Ghim hai CB, chạy vào khe khi CAM quay người | đi bộ → nước rút | — |
| DM B | Lùi chắn đường vào CAM, ép lưng CAM khi bóng tới | nước rút | — |
| CB B gần | Bước lên ép CAM nếu DM B không kịp | nước rút | Bước lên là để lộ khe sau lưng |

**Kết quả kỳ vọng:** CAM nhận bóng quay mặt lên ~55 %, A vào Z3 với 3–4 người. Bị cắt ~20 %; CAM bị ép phải nhả về ~25 %.

**Sai nếu thấy:** RCM chuyền ngang khi CAM trống ngay trước mặt; CAM đứng cùng hàng với ST nên không còn khe; CB B bước ra mà CB kia không thu hẹp.

**Mã liên quan:** N31, N30, R7, R11, N47.

#### MID-4 CM bị kèm sau lưng: nhả bóng và người thứ ba

**Bối cảnh:** LCM A nhận bóng từ LB ở cách gôn A 48 m, lệch trái 10 m. CM B kèm sát sau lưng 1 m. DM A chéo phía sau 10 m; CAM A phía trước bên phải 15 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| LCM A | Một chạm nhả về DM, rồi xoay người chạy vào khoảng trống CM B bỏ lại | chạy nhẹ → nước rút | Thường ~60 %; đôi khi ~20 % che bóng chờ LB chồng lên; hiếm ~10 % xoay người liều; ~10 % bị cướp |
| DM A | Nhận, chuyền thẳng cho CAM hoặc chuyền cho LCM vừa thoát người (người thứ ba) | chạy nhẹ (sau khi chuyền) | Thường ~45 % cho CAM; ~30 % cho LCM; ~25 % chuyền ngang |
| CAM A | Mở góc nhận chéo | chạy nhẹ | — |
| CM B | Chọn bám LCM hay theo bóng; theo bóng thì LCM trống | nước rút | — |

**Kết quả kỳ vọng:** Sau 2 nhịp, CAM hoặc LCM có bóng quay mặt lên ở 50–55 m (~60 %).

**Sai nếu thấy:** LCM xoay người vào người kèm; DM trả bóng ngay cho LCM trong khi LCM vẫn bị kèm sát (N26); LCM và DM đứng yên sau khi chuyền.

**Mã liên quan:** N34, N26, N22, N41, R6.

#### MID-5 CAM nhận bóng giữa hai tuyến và xoay người

**Bối cảnh:** CAM A nhận bóng ở khe giữa hai tuyến, trung lộ, cách gôn B 35 m, xoay người được (DM B cách 4 m, tới muộn). ST A giữa hai CB B; LW và RW A ở hai biên ngang hàng thủ B; RB A đang chồng lên.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CAM A | Dẫn 5–8 m kéo CB ra rồi chọc khe; chọc khe ngay nếu ST / W đã bứt tốc | chạy nhẹ | Thường ~35 % dẫn rồi chuyền; ~35 % chọc khe ngay; ~20 % chuyền ra W; hiếm ~5 % sút từ 30 m; ~5 % mất bóng |
| ST A | Chạy chéo vào khe CB–FB khi CAM ngẩng đầu | nước rút | — |
| W A | W phía xa chạy vào vòng cấm; W gần giữ biên | nước rút / chạy nhẹ | — |
| CB B (2) | Một người bước lên ép CAM khi CAM qua 28 m, người kia thu hẹp | nước rút / chạy nhẹ | — |
| DM B | Đuổi ép sau lưng CAM | nước rút | — |

**Kết quả kỳ vọng:** Chọc khe hoặc chuyền dẫn tới cú sút trong 3 nhịp ~40 %; bóng ra cánh rồi tạt ~25 %; mất bóng ~25 %.

**Sai nếu thấy:** CAM chuyền về DM dù trước mặt trống; CAM sút từ 35 m khi đồng đội đang bứt tốc; cả hai CB B cùng lao ra CAM.

**Mã liên quan:** R7, R1, R3, N30, N33, K10, K11.

#### MID-6 Đổi cánh khi phía bóng bị dồn người

**Bối cảnh:** LB A có bóng ở biên trái, cách gôn A 50 m. Bên trái có 4 người B (RW, RCM, RB, DM dịch sang) đấu LB, LW, LCM A. Bên phải RB A trống 25 m, RW A chỉ bị LB B kèm lỏng. DM A ở trung lộ 45 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| LB A | Chuyền về DM / CB, không cố đi tiếp bên trái | chạy nhẹ | Thường ~55 % về DM; ~20 % về CB; hiếm ~10 % phất chéo thẳng sang RB (LB chuyền dài tốt); ~15 % cố đi tiếp |
| DM A | Một hoặc hai chạm đổi cánh cho RB | chạy nhẹ | Thường ~60 % đổi cánh; ~25 % qua CB phải |
| RB, RW A | RB dâng lên nhận; RW kéo LB B lên hoặc vào trong | chạy nhẹ → nước rút khi bóng bay | — |
| Khối B | Dịch sang theo bóng | chạy nhẹ → nước rút | Thường chậm hơn bóng 1–2 s |

**Kết quả kỳ vọng:** Sau 2–3 nhịp, RB A có bóng với 10–15 m trống và 2v1 với LB B (~60 %, xem OVL-1).

**Sai nếu thấy:** LB cố đi tiếp 1v3 ở biên trái; mọi cầu thủ A dồn sang trái, không ai giữ rộng bên phải; khối B đã dịch xong trước khi bóng tới (dịch tức thời).

**Mã liên quan:** N32, N24, U6, K2, R9, M2.

#### MID-7 FB dâng chồng biên khi W nhận bóng chân

**Bối cảnh:** RW A nhận bóng chân ở biên phải, cách gôn B 45 m, quay mặt vào trong. LB B kèm RW 2 m; LW B không lùi kịp. RB A ở sau 10 m. A đá rộng (attackingWidth 7, compactness thấp) nên FB chồng biên.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| RB A | Chạy chồng biên ra ngoài RW | nước rút | Thường ~70 % chồng biên khi W có bóng ở biên |
| RW A | Dẫn vào trong 2–3 m kéo LB B, rồi chuyền vào đường chạy của RB; hoặc dùng RB làm mồi rồi cắt vào trong | chạy nhẹ | ~40 % chuyền cho RB; ~35 % cắt vào trong; ~25 % trả về RCM |
| RCM A | Đứng sau RW 10–12 m, chéo vào trong, làm đường về | chạy nhẹ | — |
| DM A | Dịch sang phải sau bóng 18–20 m, che khoảng trống RB để lại | chạy nhẹ | — |
| LB B | Chọn theo RB hay ở lại với RW | chạy nhẹ | — |
| LW B | Đuổi RB | nước rút | — |

**Kết quả kỳ vọng:** Nếu LW B không theo kịp thì có 2v1 thật (~55 %): RB có bóng cách gôn B 30 m, tạt hoặc dẫn vào. Nếu LW B theo kịp → RW cắt vào trong hoặc trả về.

**Sai nếu thấy:** RB chồng biên nhưng RW không bao giờ chuyền cho RB; RB đứng yên ở 55 m; không ai che khoảng trống sau RB (DM và CB phải không dịch).

**Mã liên quan:** M2, R11, logic.md 7.3 (compactness < 0.62 → overlap).

#### MID-8 FB bó vào trong làm tiền vệ thứ ba

**Bối cảnh:** A kiểm soát bóng (short_passing, compactness cao). CB trái A có bóng ở cách gôn A 38 m. LW A giữ biên trái ở 60 m. LB A đứng hành lang trong trái, cạnh DM, ở 45 m. B 4-4-2 khối giữa.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| LB A | Nhận ở hành lang trong, chuyền ra LW hoặc vào CAM | chạy nhẹ | Thường ~60 % bó vào khi lối chơi kiểm soát; ~40 % đứng ở biên |
| LW A | Giữ rộng sát biên kéo RB B ra | chạy nhẹ | — |
| DM A | Đứng cạnh LB, tạo 2 người trước tuyến ST B | chạy nhẹ | — |
| LCM A | Dâng lên khe giữa hai tuyến | chạy nhẹ | — |
| RM B | Chọn theo LB vào trong hay chặn đường ra LW | chạy nhẹ | — |

**Kết quả kỳ vọng:** A có thêm người ở trung lộ (3v2 trước 2 ST B), đường ra LW thường trống (~65 %). Mất bóng ở hành lang trong ~10 %, nguy hiểm vì cánh trái A trống phía sau.

**Sai nếu thấy:** LB bó vào nhưng CB trái cũng dâng, cánh trái không còn ai; LB và DM đứng chồng nhau 3 m; LW cũng bó vào nên không ai giữ biên.

**Mã liên quan:** M2, N6, U5, logic.md 7.3 (underlap khi compactness ≥ 0.62).

#### MID-9 W nhận bóng chân quay lưng, FB đối phương kèm sát

**Bối cảnh:** LW A lùi về nhận bóng ở biên trái, cách gôn B 48 m, quay lưng về gôn B. RB B kèm sát sau lưng 1 m. LCM A chéo vào trong 10 m; LB A phía sau 15 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| LW A | Một / hai chạm nhả cho LCM hoặc LB, rồi xoay người chạy sau lưng RB B | chạy nhẹ → nước rút | Thường ~60 % nhả rồi chạy; đôi khi ~20 % che bóng chờ LB chồng lên; hiếm ~10 % xoay người rê qua RB B; ~10 % mất bóng / bị phạm lỗi |
| LCM A | Đón bóng nhả; chuyền dọc biên vào khoảng trống cho LW đang chạy | chạy nhẹ | ~40 % chuyền dọc cho LW; ~60 % chơi tiếp vào trung lộ |
| LB A | Đứng sau 12–15 m làm đường về | chạy nhẹ | — |
| RB B | Bám, ép lưng; theo LW khi LW xoay người chạy | nước rút | — |

**Kết quả kỳ vọng:** LW nhả bóng an toàn ~70 %; khoảng 1/3 số lần đó LW nhận lại bóng sau lưng RB B.

**Sai nếu thấy:** LW xoay người vào RB B ở biên; LW nhả bóng rồi đứng yên; LCM đứng xa 25 m khiến LW phải chuyền về CB.

**Mã liên quan:** H1, H3, H4, V1, N22.

#### MID-10 W chạy sau lưng FB đối phương đang dâng cao

**Bối cảnh:** RCM A có bóng ở trung lộ lệch phải, cách gôn B 50 m, không bị ép. LB B dâng cao theo RW A khi RW lùi về; RW bất ngờ quay người bứt tốc vào khoảng trống sau lưng LB B. CB trái B cách 12 m, đang nhìn ST A.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| RCM A | Chuyền vào khoảng trống sau LB B, điểm tới cách gôn B 25–30 m, sát hành lang phải | chạy nhẹ (sau khi chuyền) | Thường ~55 % chuyền ngay; ~30 % chuyền vào chân RW nếu LB B theo kịp; ~15 % đổi hướng |
| RW A | Bứt tốc, giữ đúng vạch việt vị lúc bóng rời chân | nước rút | — |
| ST A | Chạy vào vòng cấm, cột gần | nước rút | — |
| CAM A | Theo vào rìa vòng cấm | chạy nhẹ → nước rút | — |
| CB trái B | Trượt ra bọc lót RW | nước rút | Để lộ khe trong vòng cấm |

**Kết quả kỳ vọng:** RW có bóng ở hành lang phải trong 1/3 cuối (~45 %), tạt hoặc dẫn vào. CB B trượt ra kịp ~30 %; việt vị ~10 %; bóng quá mạnh ra biên ngang ~15 %.

**Sai nếu thấy:** RCM chuyền vào chân RW khi RW đang chạy (bóng rơi sau đà chạy); RW dừng chạy khi bóng chưa tới; CB B đứng nguyên dù RW đã vượt LB B.

**Mã liên quan:** K10, K11, K12, P1, M3.

#### MID-11 ST lùi xuống làm tường ở giữa sân

**Bối cảnh:** CB A có bóng cách gôn A 35 m. ST A lùi từ 30 m về 45 m (tính từ gôn B), CB phải B theo sát. CAM A ở cạnh ST 8 m, phía trái. LW A ở hành lang trong trái, ngang hàng thủ B.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| ST A | Nhận bóng chân, che người, nhả cho CAM / CM trong 1–2 chạm | chạy nhẹ | Thường ~65 % nhả; đôi khi ~20 % xoay người khi CB B không theo sát (H2); ~15 % mất bóng / bị phạm lỗi |
| CAM A | Đón bóng nhả quay mặt lên, chuyền vào khoảng trống CB B bỏ lại cho LW | chạy nhẹ | — |
| LW A | Chạy chéo vào khoảng trống sau CB vừa bước ra | nước rút | — |
| CB phải B | Bám, ép lưng ST | nước rút | — |
| CB trái B, FB B | Thu hẹp, che khoảng trống | chạy nhẹ | — |

**Kết quả kỳ vọng:** A có người chạy vào khoảng trống sau CB B (~35 % thành cơ hội), hoặc giữ bóng an toàn ở giữa sân (~40 %).

**Sai nếu thấy:** ST nhận bóng rồi chuyền về CB A cách 25 m; không ai chạy vào khoảng trống CB B để lại; CAM chạy lên trước ST nên không ai đỡ bóng nhả.

**Mã liên quan:** H1, H2, H3, V1, V2, N47, R11.

#### MID-12 Tiền vệ bị kẹp 2 người

**Bối cảnh:** CM A nhận bóng ở trung lộ, cách gôn A 52 m. CM B ép trước mặt 2 m, ST B ép sau lưng 2 m. DM A ở phía sau bên trái 10 m; RB A ở biên phải cách 15 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CM A | Một chạm ra hướng không bị che (DM hoặc RB) | chạy nhẹ (sau khi chuyền) | Thường ~50 % một chạm thoát; đôi khi ~20 % che bóng câu lỗi; ~15 % rê qua 1 người (CM kỹ thuật cao); ~15 % mất bóng |
| DM A | Mở góc, gọi bóng | chạy nhẹ | — |
| RB A | Hạ thấp 5 m làm đường thoát | chạy nhẹ | — |
| CM B, ST B | Kẹp: một người chặn hướng, người kia tắc | nước rút | — |

**Kết quả kỳ vọng:** Thoát được ~55 %; bị phạm lỗi (đá phạt cho A) ~15 %; mất bóng ở giữa sân ~30 % (xem LOSS-8).

**Sai nếu thấy:** CM dẫn bóng thẳng vào giữa hai người; DM và RB đứng xa 25 m không tạo góc; CM chuyền về GK từ 50 m.

**Mã liên quan:** N21, N34, D5, D7, R5, V1.

#### MID-13 Phía trước bị khoá: luân chuyển kiên nhẫn

**Bối cảnh:** A kiểm soát bóng. B 4-5-1 khối giữa rất chặt: 5 tiền vệ B cách gôn B 40 m, hàng thủ ở 28 m, ST B che DM A. CB trái A có bóng cách gôn A 45 m; mọi đường chuyền lên đều bị che.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CB trái A | Chuyền ngang cho CB phải / DM, chờ khối B dịch | chạy nhẹ (sau khi chuyền) | Thường ~60 % ngang; ~15 % ra LB; ~20 % về GK khi bị ép; hiếm ~5 % dài |
| DM A | Di chuyển theo ST B để luôn có đường nhận | chạy nhẹ | — |
| FB A | Dâng cao, giữ biên | chạy nhẹ | — |
| CM, CAM A | Chạy vào ra các khe, kéo tiền vệ B | chạy nhẹ | — |
| W A | Giữ rộng; W phía xa chạy chéo khi bóng đổi cánh | chạy nhẹ | — |

**Kết quả kỳ vọng:** A luân chuyển 4–8 đường chuyền tới khi có khe (FB trống hoặc CAM trống) (~70 %). Hiếm (~10 %) mất bóng vì chuyền ngang lỗi.

**Sai nếu thấy:** CB phất dài sau 1–2 đường chuyền dù không bị ép; mọi người đứng yên chờ bóng; tiền vệ A chuyền ngang cho nhau ở cự ly dưới 8 m.

**Mã liên quan:** U4, N35, N26, R6, R8, M1.

**Biến thể:**

| Thay đổi | Quyết định đổi thế nào |
|---|---|
| A chơi long_ball | Sau 2–3 đường chuyền ngang, CB phất vào ST / khe biên (~40 %, L3) |
| A thua 0-1 phút 80 | Luân chuyển ngắn lại; chuyền dài và tạt sớm tăng rõ (L4) |
| Có W A vừa thoát người ở biên | Đổi cánh ngay cho W (~60 %) |

#### MID-14 CB dâng bóng qua giữa sân trước khối thấp

**Bối cảnh:** Phút 60, 0-0. B 5-4-1 lùi thấp: hàng thủ B cách gôn B 15 m, tiền vệ B ở 28 m, ST B ở giữa sân. CB phải A có bóng cách gôn A 45 m, không ai ép.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CB phải A | Dẫn bóng tới 55–60 m (qua giữa sân), rồi chuyền vào FB / CM | chạy nhẹ | Thường ~60 % dẫn; ~40 % chuyền ngay |
| CB trái A | Lùi, lệch vào trong, bám ST B | chạy nhẹ | — |
| DM A | Lùi về che vị trí CB phải vừa bỏ | chạy nhẹ | — |
| FB A | Dâng rất cao, ngang hàng tiền vệ B | chạy nhẹ | — |
| ST B | Không ép CB, chắn đường vào DM | đi bộ | — |

**Kết quả kỳ vọng:** A có 7–8 người ở phần sân B, chuyển sang ATK-1. Mất bóng ~10 %, khi đó ST B chỉ có 1v2.

**Sai nếu thấy:** cả hai CB dâng cùng lúc, ST B đứng một mình ở giữa sân; CB dẫn bóng vào tận 30 m (vào khối B); DM cũng dâng vào vòng cấm.

**Mã liên quan:** U10, U3, M5, X5, R20.

#### MID-15 Vừa thoát pressing: 4 đánh 3 ở giữa sân

**Bối cảnh:** B pressing cao, 6 người B đang ở phần sân A. A vừa thoát qua một chuỗi một chạm; DM A nhận bóng cách gôn A 45 m, quay mặt lên, không ai trong 8 m. Phía trước: CAM, CM, ST, RW A đấu 3 hậu vệ B và 1 tiền vệ B đang lùi.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| DM A | Chuyền lên tuyến trên trong 1–2 chạm, ưu tiên người trống quay mặt | chạy nhẹ | Thường ~60 % chuyền lên ngay; ~25 % dẫn bóng; hiếm ~10 % chuyền về; ~5 % mất bóng |
| CAM, CM A | Chạy vào khoảng trống giữa các hậu vệ B | nước rút | — |
| ST, RW A | ST kéo CB; RW chạy vào khe FB–CB | nước rút | — |
| Hậu vệ B | Lùi, thu hẹp, làm chậm | nước rút | — |
| Người ép của B | Quay về | nước rút | — |

**Kết quả kỳ vọng:** A vào Z3 với 4v3 trong 4–6 s (~60 %), diễn biến như phản công.

**Sai nếu thấy:** DM chuyền về CB sau khi đã thoát pressing; A dừng lại chờ đội hình thay vì tấn công nhanh; người ép của B đứng lại không lùi.

**Mã liên quan:** X1, N30, N31, N33, logic.md 7.5 (counter_attack).

#### MID-16 Bóng vào chân ST khi tiền vệ lên chậm

**Bối cảnh:** CB A chuyền dài vào chân ST A cách gôn B 35 m. CB B kèm sát. Tiền vệ A gần nhất (CM) cách ST 22 m; CAM cách 18 m nhưng ở phía xa.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| ST A | Che bóng 1–2 nhịp chờ CM tới (H3), không chuyền về CB cách 40 m | chạy nhẹ | Thường ~55 % che bóng; đôi khi ~20 % xoay người khi CB B tì yếu; ~25 % mất bóng |
| CM A | Tới điểm nhả bóng 8–12 m sau ST | nước rút | — |
| CAM A | Dịch vào khe cạnh ST, 8–12 m phía trong | nước rút | — |
| CB B | Tì, ép, tắc khi ST chạm bóng hỏng | nước rút | — |
| DM B | Lùi ép sau lưng ST | nước rút | — |

**Kết quả kỳ vọng:** CM / CAM tới trong 1.5–2.5 s, ST nhả bóng (~50 %). ST bị cướp trước khi có hỗ trợ ~30 %; được hưởng phạt ~15 %.

**Sai nếu thấy:** ST nhận bóng rồi chuyền về CB / GK cách 40 m; CM chạy nhẹ trong khi ST đang che bóng một mình; CAM chạy ra khe phía xa thay vì tới gần ST.

**Mã liên quan:** H3, N20, N44, N45, N47, V1, V2.

---

## 4. Tấn công 1/3 cuối trước khối lùi sâu (ATK, Z3)

#### ATK-1 Luân chuyển kiên nhẫn trước khối 5-4-1 thấp

**Bối cảnh:** Phút 65, 0-0. B 5-4-1 khối thấp: 5 hậu vệ cách gôn B 6–14 m, 4 tiền vệ ở 20–24 m, ST B ở 40 m. CM A có bóng ở trung lộ, cách gôn B 30 m. 8 cầu thủ B trong vùng 25 m trước khung thành; 2 người B đứng trên đường sút.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CM A | Chuyền sang FB / CM kia / về DM, chờ khe | chạy nhẹ (sau khi chuyền) | Thường ~70 % luân chuyển; ~15 % chuyền vào chân CAM / ST giữa hai tuyến; ~10 % đổi cánh; hiếm ~5 % sút |
| FB A | Dâng cao ngang tiền vệ B, sát biên | chạy nhẹ | — |
| CAM A | Đứng khe giữa tiền vệ và hậu vệ B, liên tục di chuyển | chạy nhẹ | — |
| ST A | Ghim CB giữa, ra vào vạch việt vị | đi bộ / chạy nhẹ | — |
| W A | Giữ rộng; W phía xa chạy chéo khi bóng sang cánh | chạy nhẹ | — |
| DM, 2 CB A | Phòng thủ từ xa ở 50–60 m tính từ gôn B (sau bóng 20–30 m), bám ST B | chạy nhẹ | — |

**Kết quả kỳ vọng:** A luân chuyển 6–12 đường chuyền rồi tạo được quả tạt, đường chọc khe hoặc cú sút ở rìa khi đường sút mở (~45 %). Mất bóng ~20 %, khi đó ST B chỉ có 1v2.

**Sai nếu thấy:** CM sút từ 30 m vào 3 người chắn; A treo bóng vào vòng cấm khi chỉ có 1 người A ở đó; FB và CB đứng ở phần sân nhà không tham gia.

**Mã liên quan:** K1, K7, N35, R6, R8, M5.

**Biến thể:**

| Thay đổi | Quyết định đổi thế nào |
|---|---|
| Đã luân chuyển ~8 nhịp chưa có cửa | FB và CAM dâng thêm vào vòng cấm (K7), DM lên rìa 25 m |
| A chơi trực diện / long_ball | Tạt sớm từ 30–35 m nhiều hơn (~40 % số lần bóng ra cánh) |
| CM A sút xa rất tốt (85) và có khe sút | Sút từ 22–25 m tăng lên ~20 % (K5) |

#### ATK-2 Tạt sớm từ hành lang phải

**Bối cảnh:** RB A nhận bóng sau đổi cánh ở hành lang phải, cách gôn B 32 m, lệch phải 25 m. Hàng thủ B đang lùi, chưa ổn định, cách gôn B 14–18 m. ST A ngang CB B; LW A ở hành lang trong trái; CAM ở trung lộ 22 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| RB A | Tạt sớm vòng cung vào khoảng giữa hàng thủ và GK (cách gôn B 8–10 m), chọn điểm theo người chạy kịp nhất | — | Thường ~50 % tạt sớm; ~30 % chuyền cho RW / dẫn thêm; ~20 % trả về CM |
| ST A | Tấn công cột gần | nước rút | — |
| LW A | Tấn công cột xa, chạy sau lưng RB B | nước rút | — |
| CAM A | Tới chấm penalty muộn | nước rút | — |
| CM A | Đứng rìa vòng cấm 18–22 m đón bóng hai | chạy nhẹ | — |
| CB B | Quay người chạy về; GK quyết định ra hay ở | nước rút | — |

**Kết quả kỳ vọng:** Người A chạm bóng trước ~30 % (đánh đầu / sút một chạm, khoảng 1/3 trúng đích); GK B bắt hoặc đấm ~25 %; hậu vệ B phá ~45 %, bóng hai ở rìa vòng cấm.

**Sai nếu thấy:** RB tạt khi không có người A nào trong vòng cấm; ST đứng chờ ở chấm penalty không chạy; mọi người A cùng chạy vào một điểm.

**Mã liên quan:** K8, K9, M4, N40, A1, A3, A6.

#### ATK-3 W trái đi bóng tới đường biên ngang: tạt hay căng ngược

**Bối cảnh:** LW A đã vượt RB B, đi bóng tới cách đường biên ngang 4 m, lệch trái 18 m (ngoài vòng cấm 2 m). CB phải B trượt ra chặn. Trong vòng cấm: ST A ở cột gần bị CB trái B kèm; RW A ở cột xa; CAM A đang tới khu chấm penalty.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| LW A | Căng ngược sệt về khu chấm penalty khi CAM trống; tạt bổng cột xa khi RW thắng thế | — | Thường ~45 % căng ngược; ~35 % tạt bổng; ~10 % chuyền ngược cho LB / CM; hiếm ~5 % sút; ~5 % mất bóng |
| ST A | Chạy cột gần kéo CB theo | nước rút | — |
| CAM A | Tới chấm penalty đúng lúc bóng tới, sút một chạm | nước rút | — |
| RW A | Cột xa | nước rút | — |
| CM A | Rìa vòng cấm 18 m | chạy nhẹ | — |
| DM B | Lùi về khu chấm penalty chặn căng ngược | nước rút | — |

**Kết quả kỳ vọng:** Căng ngược tới chân người A ~45 % (sút một chạm, ~15 % thành bàn); bị DM B / hậu vệ chặn ~35 %; ra biên ngang thành phạt góc ~10 %.

**Sai nếu thấy:** LW sút từ góc gần 0° khi CAM trống ở chấm penalty; LW tạt bổng vào chỗ chỉ có 2 CB B; CAM tới sớm rồi đứng yên chờ (bị kèm); không ai tới khu chấm penalty.

**Mã liên quan:** K3, K8, S3, N40, M4, R12, R14.

#### ATK-4 Căng ngược từ cánh phải trong vòng cấm

**Bối cảnh:** RW A dẫn bóng vào vòng cấm ở hành lang phải, cách gôn B 6 m, lệch phải 15 m. LB B bị vượt qua đang đuổi; CB trái B đứng ở cột gần. ST A ở cột gần trong khu 5.5 m; RCM A đang chạy tới khu 10–13 m; CAM A ở rìa 18 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| RW A | Căng ngược sệt về 10–13 m; sút nếu góc mở | — | Thường ~55 % căng ngược; ~20 % sút góc gần; ~15 % chuyền cho ST cột gần; ~10 % bị chặn |
| RCM A | Tới khu 10–13 m, dứt điểm một chạm | nước rút | — |
| CAM A | Đứng rìa vòng cấm đón bóng bật ra hoặc cú căng ngược dài | chạy nhẹ → nước rút | — |
| ST A | Kéo CB B về cột gần | nước rút | — |
| GK B | Che cột gần, sẵn sàng đổ người ngang | đứng | — |

**Kết quả kỳ vọng:** Căng ngược tới người A ~50 %, thành cú sút một chạm (~20 % bàn); hậu vệ / GK B cắt ~35 %; RW tự sút ~15 %.

**Sai nếu thấy:** RW sút từ góc rất hẹp dù RCM trống ở 11 m; RCM đứng chờ sẵn ở 12 m từ trước (dễ bị kèm); GK B đứng giữa khung thành khi RW ở góc gần.

**Mã liên quan:** K3, S2, S3, N40, M4, R14, G6.

#### ATK-5 Bật tường 1-2 ở rìa vòng cấm trung lộ

**Bối cảnh:** CAM A có bóng ở trung lộ, cách gôn B 22 m. DM B đứng trước mặt 3 m. ST A ở 16 m, quay lưng, CB B tì sát. CB còn lại của B lệch phải 8 m. Vòng cấm có 5 người B.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CAM A | Chuyền vào chân ST rồi chạy vượt qua DM B vào khe | nước rút | Thường ~45 % bật tường; ~20 % sút khi đường sút mở; ~20 % chuyền ra W; ~15 % trả về CM |
| ST A | Một chạm trả vào đường chạy của CAM | chạy nhẹ | ~60 % một chạm; ~25 % xoay người; ~15 % mất bóng |
| DM B | Theo người chạy (CAM), không nhìn bóng | nước rút | — |
| CB B tì ST | Ép lưng, không cho ST xoay | nước rút | — |
| CB B còn lại | Thu vào chặn khe | nước rút | — |

**Kết quả kỳ vọng:** CAM nhận lại bóng trong vòng cấm đối mặt GK (~30 %, khoảng 1/4 thành bàn); đường trả bị cắt ~40 %; ST xoay người sút ~15 %.

**Sai nếu thấy:** ST giữ bóng xoay người trong khi CAM đã chạy vượt; CAM chuyền rồi đứng yên; DM B đứng nhìn bóng để CAM chạy qua.

**Mã liên quan:** H4, N41, N22, K4, R7.

#### ATK-6 Người thứ ba: CM chuyền vào ST, ST nhả, CAM chọc cho CM

**Bối cảnh:** LCM A có bóng ở hành lang trong trái, cách gôn B 30 m. ST A lùi về 22 m, quay lưng, CB B bám. CAM A ở trung lộ 24 m. Khe giữa RB B và CB phải B rộng 8 m. LW A giữ biên trái.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| LCM A | Chuyền vào chân ST rồi chạy vào khe RB–CB | nước rút | Thường ~40 % chơi người thứ ba; ~30 % chuyền ra LW; ~30 % giữ / luân chuyển |
| ST A | Một chạm nhả cho CAM | chạy nhẹ | — |
| CAM A | Một chạm chọc khe vào đường chạy của LCM | chạy nhẹ | ~55 % chọc khe; ~25 % chuyền ra W; ~20 % sút / giữ |
| LW A | Giữ rộng kéo RB B | chạy nhẹ | — |
| RB B, CM B | RB chậm phản ứng vì đang nhìn LW; CM B phải theo LCM | nước rút | — |

**Kết quả kỳ vọng:** LCM nhận bóng trong vòng cấm lệch trái, sút hoặc căng ngược (~30 %); bị cắt ở nhịp 2–3 ~45 %; việt vị ~10 %.

**Sai nếu thấy:** LCM chuyền xong đứng nhìn; CAM giữ bóng thêm 2 chạm làm hỏng thời điểm; CAM và LCM cùng chạy vào một khe.

**Mã liên quan:** N23, N41, H1, K11, R7, R13.

#### ATK-7 Ai vào vòng cấm khi bóng ở biên trái

**Bối cảnh:** LB A đã chồng biên, có bóng sát biên trái cách gôn B 20 m, chuẩn bị tạt. B có 6 người trong vòng cấm. A: ST ở 14 m trung lộ; RW ở hành lang trong phải 16 m; CAM 24 m; LCM 22 m lệch trái; RCM 28 m; DM 35 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| ST A | Cột gần, chạy chéo trước CB | nước rút | — |
| RW A | Cột xa, sau lưng LB B | nước rút | — |
| CAM A | Vào chấm penalty muộn, tới đúng lúc bóng rời chân | nước rút | Thường ~70 % vào vòng cấm (R12) |
| LCM A | Rìa vòng cấm lệch trái, làm đường căng ngược | chạy nhẹ | ~30 % vào vòng cấm |
| RCM A | Rìa vòng cấm lệch phải, đón bóng phá ra | chạy nhẹ | — |
| DM A | Ở lại 25–30 m, chắn phản công | chạy nhẹ | Hiếm ~5 % lên rìa vòng cấm |
| LB A | Tạt khi có ≥ 2 người A tới điểm | — | — |

**Kết quả kỳ vọng:** 3 người A tấn công 3 điểm (cột gần, chấm penalty, cột xa), 2 người ở rìa vòng cấm. Đánh đầu / sút ~35 %; hậu vệ phá ra rìa ~45 % và bóng hai thuộc LCM / RCM nhiều hơn.

**Sai nếu thấy:** 6 người A cùng đứng trong vòng cấm; CAM vào sớm rồi đứng yên; DM lên tận vòng cấm; không ai ở rìa vòng cấm nên bóng phá ra là B phản công ngay.

**Mã liên quan:** M4, K8, R12, R14, M5, N6.

**Biến thể:**

| Thay đổi | Quyết định đổi thế nào |
|---|---|
| Bóng ở biên phải | Đối xứng: LW vào cột xa, RCM làm đường căng ngược |
| playersInBox 8 hoặc đang thua cuối trận | Thêm LCM (hoặc FB phía xa) vào vòng cấm: 4–5 người |
| Không có CAM (tuyến giữa 3 CM) | CM gần nhất vào chấm penalty, xác suất ~45 % |

#### ATK-8 W cắt vào trong sút chân thuận

**Bối cảnh:** RW A thuận chân trái, có bóng ở biên phải cách gôn B 22 m, lệch phải 18 m. LB B chặn đường dọc biên, CB trái B cách 8 m. Hành lang vào trong có 4 m trống; vòng cấm có 5 người B.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| RW A | Cắt vào trong 2–3 chạm về hành lang trong phải, sút cong về góc xa khi đường sút mở | chạy nhẹ | Thường ~40 % cắt vào rồi sút; ~25 % cắt vào rồi chuyền cho CAM / chọc khe; ~20 % đi dọc biên tạt; ~15 % trả về |
| RB A | Chồng biên ra ngoài làm mồi | nước rút | — |
| CAM A | Đứng rìa vòng cấm làm đường bật tường | chạy nhẹ | — |
| ST A | Chạy chéo kéo CB B | nước rút | — |
| LB B | Chặn đường cắt vào, ép RW ra biên (về chân không thuận) | chạy nhẹ | — |
| DM B | Lùi chắn đường sút | nước rút | — |

**Kết quả kỳ vọng:** RW sút từ 18–20 m ~35 % (khoảng 1/4 bị chặn, ~8 % thành bàn). Nếu LB B chặn được đường cắt vào thì RW đi dọc biên tạt chân phải hoặc trả về.

**Sai nếu thấy:** RW thuận chân trái luôn đi dọc biên tạt chân phải; RW sút khi 2 người B chắn đường sút; LB B để RW cắt vào chân thuận mà không chặn.

**Mã liên quan:** R1, R3, K5, K1, logic.md 16.1 (W ưu tiên cắt vào trong).

#### ATK-9 ST che bóng ở rìa vòng cấm chờ hỗ trợ

**Bối cảnh:** ST A nhận bóng chân ở trung lộ, cách gôn B 20 m, quay lưng; CB B tì sát. Không đồng đội nào trong 12 m: CAM ở 16 m, CM ở 22 m đang chạy lên.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| ST A | Che bóng 1–2 nhịp, nhả cho người tới đầu tiên | chạy nhẹ | Thường ~55 % che rồi nhả; ~20 % xoay người sút khi CB B tì yếu; ~25 % mất bóng / bị phạm lỗi |
| CAM A | Tới điểm nhả 8–10 m chéo phía sau | nước rút | — |
| CM A | Tới rìa vòng cấm | nước rút | — |
| W A | Chạy vào vòng cấm, chờ đường chọc | nước rút | — |
| CB B | Tì, không lao vào khi ST đã che chắn tốt | chạy nhẹ | — |
| DM B | Lùi ép sau lưng ST (kẹp) | nước rút | — |

**Kết quả kỳ vọng:** CAM nhận bóng nhả, sút từ 18–20 m hoặc chọc khe (~45 %); ST bị kẹp mất bóng ~25 %; được hưởng đá phạt ở rìa vòng cấm ~15 % (xem SP-5).

**Sai nếu thấy:** ST xoay người sút vào CB đang tì; ST chuyền về CB A cách 35 m; CAM đứng xa 20 m không tới.

**Mã liên quan:** H3, D7, N44, R11, N47.

#### ATK-10 Sút xa khi trống

**Bối cảnh:** LCM A (sút xa 80) nhận bóng bật ra cách gôn B 23 m, lệch trái 5 m. Người B gần nhất cách 7 m. Đường sút chỉ có 1 người B ở mép khu 5.5 m, không nằm trên đường bóng. Vòng cấm có 6 người B.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| LCM A | Sút trong 1–2 chạm | — | Thường ~65 % sút (K5); ~15 % dẫn thêm 2–3 m rồi sút; ~20 % chuyền ra cánh |
| ST, W A | Chạy vào khu 5.5 m chờ bóng bật ra | nước rút | — |
| GK B | Đứng đúng góc; bắt hoặc đẩy ra hai bên | đứng | — |
| CM B gần | Lao ra chặn | nước rút | — |

**Kết quả kỳ vọng:** Trúng đích ~40 % (bàn ~8 %), bị chặn ~20 %, chệch ~40 %. GK đẩy ra thì xem LB-2 / LB-3.

**Sai nếu thấy:** LCM chuyền ngang thêm 3 nhịp trong khi đường sút mở; LCM dẫn bóng vào đám đông; không người A nào theo bóng bật ra.

**Mã liên quan:** K5, R2, R3, S1, S11, S15, S17.

#### ATK-11 Vòng cấm đông: trả bóng ra

**Bối cảnh:** CAM A có bóng cách gôn B 21 m, lệch phải 6 m. Vòng cấm có 7 người B; 2 người B đứng trên đường sút cách CAM 4–6 m. DM A ở 30 m; RB A ở biên phải 25 m, trống.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CAM A | Trả về DM hoặc ra RB; không sút | chạy nhẹ (sau khi chuyền) | Thường ~60 % trả ra (K1); ~20 % ra RB rồi tạt (K3); ~10 % rê qua 1 người tạo góc; hiếm ~10 % sút |
| DM A | Đứng 28–32 m làm điểm luân chuyển | chạy nhẹ | — |
| RB A | Dâng lên, giữ rộng | chạy nhẹ | — |
| ST A | Ra vào vạch việt vị | chạy nhẹ | — |

**Kết quả kỳ vọng:** A giữ bóng, bóng sang cánh hoặc ra rìa (~70 %). Sút ~10 % và gần như chắc bị chặn.

**Sai nếu thấy:** CAM sút vào 2 người đứng chắn, bóng bật ra cho B phản công; CAM rê vào 3 người; DM đứng sát CAM 5 m nên không có góc trả.

**Mã liên quan:** K1, K2, K3, R1, R3, N6.

#### ATK-12 Chồng biên ở cánh trái 1/3 cuối

**Bối cảnh:** LW A có bóng ở biên trái, cách gôn B 26 m, đối mặt RB B cách 3 m. LB A đang chồng biên từ phía sau cách 8 m. RW B không lùi kịp. Trong vòng cấm: ST và RW A với 4 người B.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| LW A | Dẫn vào trong 2 m kéo RB B, rồi chuyền dọc biên cho LB; cắt vào trong nếu RB B lùi theo LB | chạy nhẹ | Thường ~45 % chuyền cho LB; ~30 % cắt vào trong; ~15 % trả về LCM; ~10 % rê qua |
| LB A | Chồng biên, nhận bóng trong đà chạy, tạt | nước rút | — |
| LCM A | Đứng sau LW 10 m phía trong | chạy nhẹ | — |
| ST, RW A | Vào cột gần / cột xa khi LB nhận bóng | nước rút | — |
| RB B | Chọn giữ LW hay theo LB; CB phải B trượt ra nếu RB theo LB | chạy nhẹ | — |

**Kết quả kỳ vọng:** LB nhận bóng và tạt từ 15–20 m ~45 %; LW cắt vào trong có khoảng trống ~25 %; B chặn ~30 %.

**Sai nếu thấy:** LB chồng biên nhưng LW luôn giữ bóng; LB chồng biên xong đứng nguyên ở đó khi bóng không tới; không ai che chỗ LB để lại (CB trái và DM không dịch).

**Mã liên quan:** K3, K8, M4, logic.md 7.3 (overlap).

#### ATK-13 Chạy cắt trong ở cánh phải (underlap)

**Bối cảnh:** RW A giữ bóng sát biên phải, cách gôn B 28 m. LB B kèm RW. Khe giữa LB B và CB trái B rộng 9 m. A đá kiểm soát (compactness cao) nên người hỗ trợ chạy phía trong thay vì chồng biên.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| RCM A | Chạy vào khe LB–CB, hướng về góc khu 5.5 m | nước rút | Thường ~55 % RCM chạy; ~45 % RB chạy khi RCM ở xa |
| RW A | Chuyền sệt vào đường chạy; hoặc dùng người chạy làm mồi rồi dẫn dọc biên | chạy nhẹ | ~50 % chuyền vào khe; ~30 % dẫn / tạt; ~20 % trả về |
| ST A | Cột gần | nước rút | — |
| DM A | Dịch sang phải lấp chỗ RCM | chạy nhẹ | — |
| CB trái B | Trượt theo người chạy, để lộ khe giữa hai CB | nước rút | — |

**Kết quả kỳ vọng:** RCM có bóng trong vòng cấm lệch phải, căng ngược hoặc sút góc hẹp ~35 %; bị CB B chặn ~40 %.

**Sai nếu thấy:** RB và RCM cùng chạy vào một khe; RW cắt vào trong làm hỏng đường chạy; DM không lấp chỗ RCM.

**Mã liên quan:** K4, K11, M4, logic.md 7.3 (underlap).

#### ATK-14 Chọc khe vào khe CB–FB

**Bối cảnh:** CM A có bóng ở trung lộ, cách gôn B 35 m, không bị ép. Hàng thủ B ở 22 m, thẳng hàng. ST A ngang vạch việt vị, chạy cong ra khe giữa CB trái B và LB B (bên phải A). GK B đứng ở vạch.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CM A | Chọc khe sệt vào khoảng trống trước ST, điểm tới cách gôn B 12–15 m, lệch phải 10 m | chạy nhẹ (sau khi chuyền) | Thường ~55 % chọc khe (K11); ~25 % chuyền ra W; ~20 % luân chuyển |
| ST A | Bứt tốc đúng lúc CM ngẩng đầu | nước rút | — |
| W A phía xa | Chạy vào vòng cấm | nước rút | — |
| CB trái B | Quay người đuổi | nước rút | Chậm hơn vì phải xoay người (K12) |
| GK B | Ra hay ở tuỳ ai tới bóng trước | nước rút / đứng | — |

**Kết quả kỳ vọng:** ST tới bóng và sút chếch góc ~35 %; việt vị ~15 %; GK ra trước ~15 %; CB cắt hoặc bóng ra ngoài ~35 %.

**Sai nếu thấy:** ST đứng ngang vạch không chạy; CM chọc khe khi ST đã đứng dưới vạch việt vị hơn 2 m; bóng chọc vào chân ST chứ không vào khoảng trống trước mặt.

**Mã liên quan:** K10, K11, K12, N30, P1, G5.

#### ATK-15 Chuyền bổng qua đầu khối thấp cho W phía xa

**Bối cảnh:** CAM A có bóng ở trung lộ, cách gôn B 26 m. B khối thấp, hàng thủ ở 12 m, thu hẹp vào trung lộ. LW A ở hành lang trong trái ngang hàng thủ B, chạy chéo sau lưng RB B (RB B đang nhìn bóng).

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CAM A | Chuyền bổng nhẹ qua đầu hàng thủ vào khoảng 6–8 m trước khung thành, lệch trái 10 m | chạy nhẹ (sau khi chuyền) | ~35 % bổng; ~35 % luân chuyển; ~20 % bật tường với ST; ~10 % sút |
| LW A | Chạy sau lưng RB, vô lê / đánh đầu một chạm | nước rút | — |
| ST A | Kéo CB, chạy cột gần | nước rút | — |
| RB B | Quay người theo LW | nước rút | — |
| GK B | Ra đón nếu bóng rơi trong 6 m | nước rút | — |

**Kết quả kỳ vọng:** LW chạm bóng trước ~35 % (một chạm, ~12 % thành bàn); GK bắt ~25 %; RB B phá ~25 %; việt vị ~15 %.

**Sai nếu thấy:** CAM chuyền bổng khi LW chưa chạy; hậu vệ đứng dưới đường bay mà vẫn "chặn" được bóng bổng (K9); LW khống chế bóng thay vì dứt điểm một chạm.

**Mã liên quan:** K9, K10, N40, A1, A6, G4.

#### ATK-16 Đổi cánh nhanh khi một bên quá đông

**Bối cảnh:** LW A có bóng ở biên trái, cách gôn B 25 m. Bên trái có 5 người B. RB A trống ở biên phải cách gôn B 30 m, LB B cách RB A 15 m. CAM A ở hành lang trong phải 22 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| LW A | Trả về LCM, hoặc chuyền chéo thẳng cho RB / CAM | chạy nhẹ | Thường ~45 % về LCM rồi đổi cánh; ~25 % chuyền chéo thẳng (K2); ~30 % cố đi tiếp |
| LCM / DM A | Đổi cánh trong 1–2 chạm | chạy nhẹ | — |
| RB A | Dâng lên, tạt một chạm hoặc dẫn tới 20 m | nước rút | ~50 % tạt sớm; ~30 % dẫn; ~20 % chuyền vào CAM |
| ST, LW A | Khi bóng sang phải, vào vòng cấm | nước rút | — |
| Khối B | Dịch sang phải | nước rút | Chậm hơn bóng 1–2 s |

**Kết quả kỳ vọng:** RB có 2–3 s trống, tạt hoặc chuyền vào (~55 %).

**Sai nếu thấy:** LW cố đi tiếp 1v3; RB đứng sát CB, không giữ rộng; khối B dịch tức thời.

**Mã liên quan:** K2, N32, N24, R9, M2.

#### ATK-17 Hai tiền đạo phối hợp (A 4-4-2)

**Bối cảnh:** A đá 4-4-2. RCM A có bóng cách gôn B 34 m. LST A lùi về 24 m, CB phải B theo. RST A ở 18 m, giữa CB trái B và LB B.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| RCM A | Chuyền vào chân LST | chạy nhẹ (sau khi chuyền) | Thường ~45 %; ~30 % chọc thẳng cho RST; ~25 % ra RM |
| LST A | Một chạm chọc vào khoảng trống CB phải B vừa bỏ, cho RST chạy chéo | chạy nhẹ | ~50 % chọc; ~30 % nhả lại cho RCM; ~20 % xoay người |
| RST A | Chạy chéo từ phải vào trung lộ, sau lưng CB phải B | nước rút | — |
| RM, LM A | Vào cột xa / rìa vòng cấm | nước rút | — |
| CB trái B | Chọn theo RST hay giữ vị trí | nước rút | — |

**Kết quả kỳ vọng:** RST nhận bóng trong vòng cấm (~30 %, khoảng 1/3 thành bàn); bị cắt ~40 %; việt vị ~15 %.

**Sai nếu thấy:** hai ST cùng lùi xuống, không ai chạy sau; hai ST đứng ngang nhau cách 5 m; LST xoay người sút khi RST trống.

**Mã liên quan:** H1, H4, K10, K11, N23.

#### ATK-18 Phòng thủ từ xa khi đang ép sân

**Bối cảnh:** A ép sân: bóng ở LW A cách gôn B 22 m. B để ST B (rất nhanh) và RW B ở giữa sân chờ phản công. Phía sau của A: 2 CB, DM, RB.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CB A gần ST B | Bám ST B, đứng phía khung thành A, cách 2–4 m (X5) | chạy nhẹ | — |
| CB A còn lại | Thấp hơn 4–8 m, lệch vào trong, bọc lót (X5b); để mắt tới RW B | chạy nhẹ | — |
| DM A | Đứng trước hai CB 10–15 m, chắn đường chuyền vào ST B (X7) | chạy nhẹ | — |
| RB A (phía xa) | Thu vào trong làm người thứ ba (X8), không dâng cùng LB | chạy nhẹ | — |
| GK A | Đứng cao 18–25 m trước khung thành, sẵn sàng quét | chạy nhẹ | — |

**Kết quả kỳ vọng:** Nếu mất bóng, B chỉ có 2v3 / 2v4, A ép lại hoặc làm chậm (LOSS-1). Hàng phòng thủ cách bóng 25–33 m.

**Sai nếu thấy:** cả 2 CB dâng sát sau bóng, ST B đứng trống một mình ở giữa sân; DM vào vòng cấm B; LB và RB cùng dâng cao.

**Mã liên quan:** M5, X5, X5b, X7, X8, R17, R19.

#### ATK-19 Tiền vệ dẫn bóng xuyên khe khi khối thủ tách rời

**Bối cảnh:** RCM A có bóng ở trung lộ, cách gôn B 32 m. Tiền vệ B và hậu vệ B cách nhau 10 m (khối B tách rời). Trước mặt RCM trống 10 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| RCM A | Dẫn 8–10 m tới khi CB B phải bước ra, rồi chuyền cho người CB bỏ lại; sút nếu không ai ra | chạy nhẹ | Thường ~50 % dẫn; ~25 % chuyền ngay cho CAM; ~15 % sút sau khi dẫn; ~10 % mất bóng |
| ST A | Đi dọc vạch việt vị chờ CB bước ra | chạy nhẹ → nước rút | — |
| CAM A | Mở góc bên cạnh | chạy nhẹ | — |
| CB B | Bước ra ép RCM khi RCM vào 25 m | nước rút | — |
| CM B | Đuổi sau lưng RCM | nước rút | — |

**Kết quả kỳ vọng:** CB B bước ra, ST hoặc CAM có khoảng trống → cơ hội ~40 %; RCM tự sút ~15 %.

**Sai nếu thấy:** RCM chuyền ngang khi trước mặt trống; RCM dẫn tiếp vào giữa hai CB khi CB đã bước ra và ST trống.

**Mã liên quan:** N33, R4, S1, K4, U3.

---

## 5. Hơn người, thiếu người, đối mặt thủ môn (OVL)

#### OVL-1 2 đánh 1 ở cánh phải: W và FB đấu FB

**Bối cảnh:** RW A có bóng ở biên phải, cách gôn B 32 m. RB A chồng lên từ phía sau 6 m. Chỉ có LB B đối mặt (LW B không lùi). CB trái B cách 14 m, đang kèm ST A.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| RW A | Dẫn thẳng vào LB B buộc LB B phải chọn; chuyền cho RB đúng lúc LB B dồn về phía mình; LB B lùi theo RB thì cắt vào trong | chạy nhẹ | Thường ~50 % chuyền cho RB; ~30 % cắt vào / rê; ~20 % trả về |
| RB A | Chồng biên, nhận bóng trong đà chạy | nước rút | — |
| ST, LW A | Vào vòng cấm | nước rút | — |
| LB B | Lùi, giữ khoảng cách, buộc RW quyết định, chặn đường chuyền nếu được | chạy nhẹ (lùi) | — |
| CB trái B | Giữ ST, chỉ trượt ra khi RW / RB vào vòng cấm | chạy nhẹ | — |

**Kết quả kỳ vọng:** RB hoặc RW có bóng sát vòng cấm, tạt hoặc căng ngược (~65 %). LB B cắt được đường chuyền ~20 %.

**Sai nếu thấy:** RW chuyền quá sớm khi LB B chưa bước tới (không tận dụng 2v1); RW rê vào LB B trong khi RB trống; RB chạy chậm.

**Mã liên quan:** K3, M4, D2, logic.md 7.3 (overlap).

**Biến thể:**

| Thay đổi | Quyết định đổi thế nào |
|---|---|
| Bên trái (LW + LB đấu RB B) | Đối xứng |
| LW B đuổi kịp, còn cách RB A 2 m | Hết 2v1: RW cắt vào trong hoặc trả về RCM (~60 %) |
| Người hỗ trợ là RCM chạy phía trong thay vì RB | RW chuyền vào khe trong (xem ATK-13) |

#### OVL-2 3 đánh 2 ở trung lộ: ST, CAM, CM đấu 2 CB

**Bối cảnh:** A vừa cướp bóng ở giữa sân. CAM A dẫn bóng ở trung lộ, cách gôn B 32 m. ST A ở 22 m giữa hai CB B. LCM A tới phía trái, cách CAM 10 m. Chỉ 2 CB B ở phía trước; DM B đuổi sau lưng cách 6 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CAM A | Dẫn thẳng vào trung lộ kéo một CB ra; CB bước ra thì bật tường với ST hoặc chuyền cho LCM | chạy nhẹ → nước rút | Thường ~40 % 1-2 với ST; ~30 % chuyền cho LCM chạy vào khe; ~20 % tự dẫn / sút; ~10 % mất bóng |
| ST A | Đứng làm tường cho 1-2, hoặc chạy ngang kéo CB | chạy nhẹ → nước rút | — |
| LCM A | Chạy vào khe CB–FB bên trái | nước rút | — |
| CB B (2) | Lùi, giữ khoảng cách, không lao ra trước khi DM tới; một người ép bóng khi CAM qua 24 m | chạy nhẹ (lùi) | — |
| DM B | Đuổi CAM / LCM | nước rút | — |

**Kết quả kỳ vọng:** Cú sút trong vòng cấm trong 3–5 s (~55 %, khoảng 1/4 thành bàn); B làm chậm được và DM về kịp ~30 %; việt vị ~10 %.

**Sai nếu thấy:** CAM chuyền ngang 3 lần trước khi tấn công; ST đứng yên giữa hai CB; cả hai CB B cùng lao lên tranh bóng.

**Mã liên quan:** H4, N41, K4, K11, X2.

**Biến thể:**

| Thay đổi | Quyết định đổi thế nào |
|---|---|
| Bóng ở hành lang phải thay vì trung lộ | CAM chuyền chéo sớm hơn cho người ở trung lộ (~50 %) |
| Người tới thứ ba là W thay vì CM | W chạy chéo từ biên vào; sút một chạm nhiều hơn |
| CB B lùi sâu không bước ra | CAM tự sút từ 18–20 m (~40 %) |

#### OVL-3 2 đánh 2, người thứ ba tới muộn

**Bối cảnh:** ST A và LW A đấu 2 CB B ở cách gôn B 25–30 m. LW A có bóng ở hành lang trong trái. CM A đang chạy lên từ 40 m, không ai của B theo.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| LW A | Giảm tốc, che bóng 1–2 s chờ CM; chuyền cho CM khi CM tới rìa vòng cấm | chạy nhẹ | Thường ~45 % chờ CM; ~30 % chọc cho ST; ~15 % rê; ~10 % sút |
| ST A | Chạy chéo kéo một CB ra | nước rút | — |
| CM A | Tới rìa vòng cấm, sút một chạm hoặc chọc khe | nước rút | — |
| CB B (2) | Theo người của mình; không ai lo CM | chạy nhẹ | — |

**Kết quả kỳ vọng:** CM nhận bóng trống ở 18–20 m (~45 %), sút trúng đích khoảng một nửa số lần.

**Sai nếu thấy:** LW sút ngay vào CB trước mặt; CM chạy nhẹ; LW chuyền cho ST đang bị kèm sát thay vì chờ người tới.

**Mã liên quan:** N44, N33, R11, K5.

#### OVL-4 1 đánh 1 ở cánh, không có người bọc lót

**Bối cảnh:** LW A có bóng sát biên trái, cách gôn B 25 m. RB B đối mặt cách 4 m. CB phải B cách 15 m, kèm ST A. Không người A nào trong 10 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| LW A | Tấn công thẳng RB B để vào vòng cấm hoặc mở góc tạt | chạy nhẹ → nước rút | Thường ~50 % rê; ~25 % tạt sớm; ~25 % chờ LB lên |
| RB B | Lùi, ép LW ra biên ngoài, không lao vào | chạy nhẹ (lùi) | Ra chân khi LW chạm bóng dài |
| ST A | Cột gần | nước rút | — |
| CB phải B | Sẵn sàng trượt ra khi LW qua người | chạy nhẹ | — |

**Kết quả kỳ vọng:** LW qua người ~40 % (theo chỉ số rê và tắc); bị cướp ~35 %; tạt ~25 %.

**Sai nếu thấy:** RB B lao vào xoạc từ 4 m; LW rê trong khi có đồng đội trống ngay cạnh; CB phải B đứng nhìn khi LW đã qua RB.

**Mã liên quan:** D2, D3, logic.md 16.1, 16.2.

**Biến thể:**

| Thay đổi | Quyết định đổi thế nào |
|---|---|
| LW rê 88, RB B tắc 65 | Rê tăng lên ~70 %, qua người ~60 % |
| LW chậm, RB B nhanh | LW chờ LB lên hoặc trả về (~55 %) |
| Có CB B bọc lót cách 6 m | Rê giảm còn ~25 %; tạt sớm hoặc trả về |

#### OVL-5 1 đánh 1 với GK, thẳng trung lộ

**Bối cảnh:** ST A thoát xuống, dẫn bóng ở trung lộ cách gôn B 18 m. Không hậu vệ nào trong 8 m. GK B đứng ở vạch 5.5 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| ST A | Dẫn thêm 2–4 m (S1) rồi sút chéo góc thấp; lừa qua GK nếu GK lao ra quá sát | chạy nhẹ | Thường ~65 % sút ở 12–15 m; ~20 % lừa GK; ~15 % sút sớm ở 17–18 m |
| GK B | Lao ra thu hẹp góc tới 6–8 m, đứng vững trước khi ST sút | nước rút → đứng | — |
| CB B | Đuổi | nước rút | — |

**Kết quả kỳ vọng:** Bàn ~40 %, GK cứu ~45 %, chệch ~15 %.

**Sai nếu thấy:** ST chuyền ngang khi không ai chạy cùng; ST sút từ 18 m khi còn 3 s trước khi bị đuổi kịp; GK đứng trên vạch suốt.

**Mã liên quan:** S1, G6, S14, S15, S17.

#### OVL-6 1 đánh 1 với GK từ góc hẹp

**Bối cảnh:** LW A dẫn bóng vào vòng cấm từ cánh trái, cách gôn B 10 m, lệch trái 14 m. GK B che cột gần. ST A đang chạy vào cột xa; CB B đuổi ST cách 2 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| LW A | Chuyền ngang sệt cho ST nếu ST đi trước CB; nếu không thì sút vào góc xa | — | Thường ~45 % chuyền ngang; ~40 % sút; ~15 % lùi lại căng ngược |
| ST A | Chạy vào khu 5.5 m cột xa | nước rút | — |
| GK B | Che cột gần, sẵn sàng đổ ngang | đứng | — |
| CB B | Đuổi ST, chặn đường chuyền | nước rút | — |

**Kết quả kỳ vọng:** Bàn ~25 % (qua chuyền ngang hoặc sút góc xa); GK cản ~40 %; CB phá ~35 %.

**Sai nếu thấy:** LW sút từ góc 5° khi ST trống ở cột xa; GK đứng giữa khung thành để lộ cột gần.

**Mã liên quan:** S2, S3, G6.

#### OVL-7 1 đánh 1 với GK, hậu vệ đuổi sau lưng

**Bối cảnh:** ST A thoát xuống ở trung lộ, cách gôn B 25 m. CB B đuổi sau lưng 2 m, nhanh ngang ST. GK B ở mép khu 5.5 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| ST A | Sút sớm ở 16–18 m trước khi CB kịp tắc; hoặc dẫn tiếp, dùng thân che CB | nước rút | Thường ~55 % sút sớm; ~30 % dẫn tiếp và che; ~15 % bị CB tắc trước khi sút |
| CB B | Đuổi, tắc từ bên cạnh (không từ sau lưng) khi kịp; tránh phạm lỗi trong vòng cấm | nước rút | — |
| GK B | Ra thu hẹp góc | nước rút | — |

**Kết quả kỳ vọng:** ST sút ~65 % (bàn ~30 %); CB tắc thành công ~20 %; phạm lỗi ~10 % (penalty hoặc đá phạt; có thể thẻ đỏ vì ngăn cơ hội rõ ràng).

**Sai nếu thấy:** ST dừng lại chờ đồng đội; CB xoạc từ sau lưng trong vòng cấm mà không bị thổi phạt; ST dẫn quá lâu để CB vượt lên trước.

**Mã liên quan:** S1, D5, G6, logic.md 16.2.

#### OVL-8 4 đánh 3 ở 1/3 cuối sau đổi cánh nhanh

**Bối cảnh:** Bóng tới RB A ở biên phải, cách gôn B 30 m. Bên phải: RB, RW, CAM, ST A đấu LB, CB trái, LCM B; CB phải B đang trượt sang nhưng còn cách 10 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| RB A | Chuyền cho người không bị kèm; nếu LB B ép RB thì vào chân RW | chạy nhẹ | — |
| RW A | Kéo LB B ra biên | chạy nhẹ | — |
| CAM A | Đứng khe giữa LB B và CB trái B | chạy nhẹ | — |
| ST A | Chạy chéo cột gần kéo CB | nước rút | — |
| B (3 người) | Thu hẹp trung lộ, chấp nhận để trống biên | chạy nhẹ | — |

**Kết quả kỳ vọng:** Người trống (thường CAM hoặc RB) có bóng trong 2–3 nhịp, sút hoặc tạt (~60 %).

**Sai nếu thấy:** A chuyền cho người đang bị kèm thay vì người trống; 4 người A đứng thẳng hàng; hậu vệ B kèm người khắp nơi và bỏ trống trung lộ.

**Mã liên quan:** K2, K3, K4, N32.

#### OVL-9 1 đánh 2: W bị kẹp ở biên

**Bối cảnh:** RW A có bóng sát biên phải, cách gôn B 30 m. LB B và LW B kẹp. RB A phía sau 15 m; RCM A phía trong 12 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| RW A | Che bóng, trả về RB / RCM; câu lỗi khi bị tì | chạy nhẹ | Thường ~55 % trả về; ~20 % che bóng câu lỗi; hiếm ~10 % rê qua 2 người; ~15 % mất bóng / ra biên |
| RCM A | Lại gần 8–10 m mở góc | chạy nhẹ | — |
| RB A | Đứng chéo phía sau làm đường về | chạy nhẹ | — |
| LB B, LW B | Kẹp: một người chặn đường vào trong, một người tắc | nước rút | — |

**Kết quả kỳ vọng:** Bóng về RB / RCM rồi đổi cánh (~55 %); phạm lỗi hoặc ném biên cho A ~20 %; mất bóng ~25 %.

**Sai nếu thấy:** RW rê thẳng vào 2 người; RCM và RB đứng xa 20 m; RW chuyền về GK.

**Mã liên quan:** D7, D8, N21, V4, U13.

#### OVL-10 2 đánh 3 trên phản công: giảm nhịp chờ người

**Bối cảnh:** A vừa cướp bóng ở giữa sân. CAM A có bóng, ST A ở phía trước; đối mặt 2 CB và DM B đã về, cách gôn B 35 m. CM và W A đang lên, cách 10–15 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CAM A | Giảm tốc, giữ bóng 2–4 s chờ CM / W; không chọc vào 3 người | chạy nhẹ | Thường ~60 % chờ; ~20 % chuyền ra W đang lên; ~10 % sút xa; ~10 % cố đi |
| ST A | Kéo giãn: chạy chéo ra hành lang | chạy nhẹ | — |
| CM, W A | Lên nhanh, W giữ rộng | nước rút | — |
| B (3 người) | Lùi chặn trung lộ, một người áp CAM | chạy nhẹ | — |

**Kết quả kỳ vọng:** A chuyển sang tấn công vị trí (~60 %) hoặc thành 4v3 khi CM tới (~25 %).

**Sai nếu thấy:** CAM dẫn bóng vào 3 người; ST đứng nguyên trong khe hẹp; CM đi bộ.

**Mã liên quan:** X4, N33, N35, R8.

#### OVL-11 2 đánh 1 ở trung lộ: ST và CAM đấu CB cuối cùng

**Bối cảnh:** A cướp bóng ở giữa sân. CAM A dẫn bóng ở trung lộ, cách gôn B 35 m; ST A ở 30 m, lệch phải 8 m. Chỉ còn 1 CB B ở 25 m; GK B ở khu 5.5 m. Không ai của B đuổi kịp trong 3 s.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CAM A | Dẫn thẳng vào CB B, chuyền cho ST khi CB B bước vào (≤ 5 m) | nước rút | Thường ~60 % chuyền đúng thời điểm; ~25 % tự dẫn / sút khi CB lùi theo ST; ~15 % chuyền sớm / bị cắt |
| ST A | Chạy song song, giữ ngang vạch việt vị | nước rút | — |
| CB B | Lùi, đứng giữa hai người, chặn đường chuyền, làm chậm; không lao vào CAM | chạy nhẹ (lùi) | — |
| GK B | Ra 6–8 m | chạy nhẹ | — |

**Kết quả kỳ vọng:** Cú sút trong vòng cấm ~70 % (bàn ~40 %); việt vị ~10 %; CB B cắt ~20 %.

**Sai nếu thấy:** CAM chuyền khi CB B chưa cam kết; ST chạy vượt lên việt vị; CB B lao vào CAM để ST trống.

**Mã liên quan:** X2, P1, S1, S2.

#### OVL-12 3 đánh 2 bên trái: LB, LW, LCM đấu RB và RW đối phương

**Bối cảnh:** LB A có bóng ở biên trái, cách gôn B 45 m. LW ở biên trái 38 m; LCM ở hành lang trong trái 40 m. Đối mặt: RB B và RW B; RCM B ở trung lộ cách 15 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| LB A | Chuyền cho người không bị kèm trong tam giác | chạy nhẹ | — |
| LW A | RB B ép LB thì chạy vào khoảng trống sau lưng RB B | nước rút | — |
| LCM A | Chạy vào khe RB B – CB B khi RB B bước ra | nước rút | — |
| RB B, RW B | Mỗi người một người, buộc phải để trống người thứ ba | chạy nhẹ | — |
| RCM B | Trượt sang hỗ trợ | nước rút | Chậm 1–2 s |

**Kết quả kỳ vọng:** Sau 2–3 đường chuyền tam giác, một người A vào 1/3 cuối bên trái với khoảng trống (~60 %).

**Sai nếu thấy:** 3 người A đứng thẳng hàng; LB, LW, LCM chuyền qua lại mà không tiến; RCM B dịch tức thời.

**Mã liên quan:** N22, N23, M1, M2.

#### OVL-13 2 đánh 1 với GK: chuyền ngang cho đồng đội ghi bàn

**Bối cảnh:** RW A dẫn bóng vào vòng cấm, cách gôn B 12 m, lệch phải 6 m. ST A chạy song song bên trái cách 5 m, cách gôn 10 m. Hậu vệ B gần nhất cách 6 m phía sau. GK B lao ra về phía RW.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| RW A | GK cam kết về phía mình thì chuyền ngang cho ST đá vào lưới trống; GK đứng giữa thì sút | — | Thường ~60 % chuyền ngang; ~35 % sút; ~5 % lừa GK |
| ST A | Giữ ngang hoặc sau bóng (không việt vị), chạy vào cột xa | nước rút | — |
| GK B | Thu hẹp góc nhưng không cam kết quá sớm | nước rút | — |
| Hậu vệ B | Đuổi, chặn đường chuyền ngang | nước rút | — |

**Kết quả kỳ vọng:** Bàn ~60 %; GK chặn đường chuyền hoặc cứu ~30 %; hậu vệ về kịp ~10 %.

**Sai nếu thấy:** RW sút khi GK đã lao về phía RW và ST đứng trước khung thành trống; ST chạy vượt lên trước bóng (việt vị).

**Mã liên quan:** S2, P1, G6.

---

## 6. Phản công ngay sau khi giành bóng (CTR)

#### CTR-1 Cướp bóng giữa sân khi đối thủ dâng cao

**Bối cảnh:** B đang tấn công, hai FB B dâng cao. DM A tắc được bóng ở trung lộ, cách gôn A 48 m. Phía sau bóng của B chỉ còn 2 CB ở ngay giữa sân; DM B cách DM A 8 m. LW và RW A ở hai biên ngang giữa sân; ST A ở giữa hai CB B.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| DM A | Chuyền 1–2 chạm cho người đã quay mặt lên (CAM / CM), hoặc chuyền thẳng cho W chạy vào khoảng trống sau FB B | chạy nhẹ (sau khi chuyền) | Thường ~55 % chuyền lên ngay; ~25 % dẫn 5–10 m; ~20 % chuyền an toàn |
| CAM A | Quay người nhận, dẫn lên | nước rút | — |
| LW, RW A | Chạy vào khoảng trống sau lưng FB B dọc hai biên | nước rút | — |
| ST A | Chạy giữa hai CB, chéo về phía bóng | nước rút | — |
| CM A | Đợt hai, theo sau 10–15 m | chạy nhẹ → nước rút | — |
| CB, FB A | Ở lại, bám ST B | chạy nhẹ | — |
| CB B (2) | Lùi, thu hẹp, làm chậm | nước rút | — |
| Tiền vệ B | Quay về | nước rút | — |

**Kết quả kỳ vọng:** A vào vòng cấm B trong 6–10 s với 3v2 hoặc 4v2 (~55 %); có cú sút ~45 %. Hiếm (~10 %) B phạm lỗi chiến thuật ở giữa sân.

**Sai nếu thấy:** DM chuyền về CB sau khi cướp bóng; W đi bộ; CB A cũng chạy lên bỏ trống phía sau; hậu vệ B đứng nguyên ở giữa sân không lùi.

**Mã liên quan:** X1, X2, M3, logic.md 7.5 (counter_attack).

#### CTR-2 Phản công sau phạt góc của đối thủ

**Bối cảnh:** B đá phạt góc, 6 người B trong vòng cấm A. CB A đánh đầu phá ra rìa vòng cấm; CM A nhặt bóng ở cách gôn A 22 m. Phía sau B chỉ còn 1 CB và 1 DM ở giữa sân. RW A (nhanh) đã ở lại giữa sân lệch phải.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CM A | Chuyền dài / chuyền thẳng vào khoảng trống trước RW trong 1–2 chạm | chạy nhẹ | Thường ~55 %; ~30 % dẫn lên rồi chuyền; ~15 % giữ bóng chờ |
| RW A | Bứt tốc vào khoảng trống phía phải, nhận bóng trong đà chạy | nước rút | — |
| ST, CAM A (ở rìa vòng cấm) | Lên hỗ trợ | nước rút | — |
| CB, FB A | Dâng ra khỏi vòng cấm, đẩy B ra sau vạch việt vị | nước rút | — |
| 6 người B trong vòng cấm A | Chạy về | nước rút | — |
| CB B, DM B | Lùi làm chậm; một người ép RW khi RW nhận bóng | chạy nhẹ / nước rút | — |

**Kết quả kỳ vọng:** RW vào 1/3 cuối B với 1v1 hoặc 2v2 trong 8–12 s (~45 %); B về kịp, A giảm nhịp ~35 %; mất bóng ~20 %.

**Sai nếu thấy:** CM chuyền về GK; RW đứng chờ bóng; 10 người A còn trong vòng cấm nhà khi bóng đã ở giữa sân.

**Mã liên quan:** X1, X2, C10, L1, logic.md 17.4 (người ở lại giữa sân).

#### CTR-3 GK bắt bóng khi đối thủ dâng nhiều người

**Bối cảnh:** GK A bắt dính quả tạt. B có 6 người trong và quanh vòng cấm A; FB B ở cách gôn A 35 m. LW A ở biên trái cách gôn A 40 m, trống; CM A ở 30 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| GK A | Ném / đá nhanh cho LW hoặc CM trong 2–3 s, trước khi B kịp lùi | đứng | Thường ~55 % nhanh (G2); ~30 % chậm và ngắn khi không ai trống; ~15 % đá dài |
| LW A | Lùi nhận hoặc chạy vào khoảng trống | nước rút | — |
| ST A | Chạy lên giữa sân, kéo CB B | nước rút | — |
| CAM A | Lên đợt hai | nước rút | — |
| B | Quay về ngay | nước rút | — |

**Kết quả kỳ vọng:** A có 3v3 hoặc hơn ở giữa sân (~50 %); B về kịp ~50 %.

**Sai nếu thấy:** GK ôm bóng 5 s khi B còn 6 người phía trên; GK ném cho CB đang bị kèm; cầu thủ A đi bộ ra khỏi vòng cấm.

**Mã liên quan:** G2, X1, S14.

#### CTR-4 Đối thủ còn 2 người phía sau: 3 đánh 2

**Bối cảnh:** CAM A dẫn bóng ở trung lộ, cách gôn B 55 m. LW và RW A chạy ở hai hành lang trong (lệch ~20 m mỗi bên); ST A ở giữa. B: 2 CB ở 40 m; tiền vệ B đuổi sau 10 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CAM A | Dẫn thẳng trung lộ buộc một CB ra; chuyền cho W ở phía CB vừa ra | nước rút | Thường ~55 % chuyền khi CB cam kết; ~25 % chuyền sớm vào khe; ~20 % tự dẫn / sút |
| LW, RW A | Giữ rộng (không bó vào ST), giữ ngang vạch việt vị, chạy chéo vào khi bóng tới 25 m | nước rút | — |
| ST A | Chạy thẳng kéo hai CB lùi | nước rút | — |
| CB B (2) | Lùi về vòng cấm, thu hẹp, chặn trung lộ | nước rút | — |

**Kết quả kỳ vọng:** Cú sút trong 6–9 s (~65 %, khoảng 1/4 thành bàn); việt vị ~10 %; B cắt ~25 %.

**Sai nếu thấy:** ba người A chạy sát nhau thành một hàng; CAM dừng lại chuyền ngang; W chạy vượt việt vị trước khi bóng rời chân.

**Mã liên quan:** X2, M3, P1.

#### CTR-5 Đối thủ còn 3 người phía sau và DM đang đuổi

**Bối cảnh:** RW A dẫn bóng ở biên phải, cách gôn B 45 m. ST và LW A chạy vào; B có 3 hậu vệ ở 30 m, DM B đuổi sau ST 3 m. CAM A cách 15 m phía sau.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| RW A | Dẫn tới 30 m, chuyền vào ST / LW nếu có người thoát; nếu không thì chờ CAM | nước rút → chạy nhẹ | Thường ~40 % chuyền nhanh; ~35 % chờ; ~25 % tạt sớm |
| ST A | Chạy chéo kéo CB | nước rút | — |
| LW A | Chạy vào cột xa | nước rút | — |
| CAM A | Lên làm người thứ tư | nước rút | — |
| B | Lùi, kèm; DM bám ST | nước rút | — |

**Kết quả kỳ vọng:** Phản công thành cơ hội ~35 %; chuyển sang tấn công vị trí ~45 %; mất bóng ~20 %.

**Sai nếu thấy:** RW tạt khi không người A nào trong vòng cấm; ba người A đứng chờ ở vạch việt vị.

**Mã liên quan:** X2, X4, K8.

#### CTR-6 Phản công bị chặn: giảm nhịp, giữ bóng

**Bối cảnh:** A phản công, LW A có bóng ở cách gôn B 35 m, nhưng B đã có 6 người về sau bóng. CM A đang tới cách 12 m; ST bị kèm.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| LW A | Dừng lại, che bóng, chuyền về CM | chạy nhẹ | Thường ~65 %; ~20 % cố 1v1; ~15 % mất bóng |
| CM A | Nhận, chuyển sang luân chuyển | chạy nhẹ | — |
| Người A khác | Lấy lại vị trí tấn công: FB dâng, DM về vị trí mỏ neo | chạy nhẹ | — |

**Kết quả kỳ vọng:** A chuyển sang tấn công vị trí (X4) ~70 %.

**Sai nếu thấy:** LW cố dẫn vào 3 người; A tiếp tục nước rút không có hướng; DM vẫn đứng ở chỗ cướp bóng.

**Mã liên quan:** X4, N35, R8.

#### CTR-7 Ai chạy, ai ở lại

**Bối cảnh:** CB phải A cắt đường chuyền ở cách gôn A 28 m, lệch phải 8 m. B có 7 người ở phần sân A. A: ST ở 55 m (tính từ gôn A), LW 50 m, RW 45 m, CAM 40 m, CM 35 m, DM 30 m, LB 30 m, RB 25 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CB phải A | Chuyền ngay cho người trống phía trên (CM / CAM) | — | — |
| ST, LW, RW A | Chạy lên: ST giữa hai CB B, W ra biên | nước rút | — |
| CAM A | Điểm nhận đầu tiên, quay người | nước rút | — |
| CM A | Đợt hai, theo sau 10–15 m | chạy nhẹ → nước rút | — |
| DM A | Ở lại trước CB, chắn phản công ngược (R19) | chạy nhẹ | — |
| FB A | FB phía bóng lên nếu cánh đó không có người B; FB kia ở lại | chạy nhẹ | ~30 % FB phía bóng lên |
| CB A (2) | Ở lại, bám ST B | chạy nhẹ | — |

**Kết quả kỳ vọng:** 4–5 người A tham gia phản công, 4–5 người ở lại.

**Sai nếu thấy:** 9 người A cùng chạy lên; chỉ ST chạy còn mọi người đứng; DM chạy vào vòng cấm B.

**Mã liên quan:** X1, X2, M5, R19, X5.

#### CTR-8 W dẫn bóng tốc độ từ phần sân nhà

**Bối cảnh:** RW A (tốc độ 90) nhận bóng ở biên phải, cách gôn A 35 m. Trước mặt trống 40 m vì LB B dâng cao. ST A ở giữa sân; CAM ở cách gôn A 40 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| RW A | Dẫn tốc độ cao dọc hành lang phải tới 1/3 cuối | nước rút | Thường ~65 %; ~25 % chuyền sớm cho ST; ~10 % chuyền ngang |
| ST A | Chạy chéo về cột xa, kéo CB | nước rút | — |
| CAM A | Theo sau, tới rìa vòng cấm | nước rút | — |
| CB B gần | Trượt ra chặn RW | nước rút | — |
| LB B | Đuổi | nước rút | — |

**Kết quả kỳ vọng:** RW tới cách gôn B 20 m với 1v1 hoặc 2v2 (~55 %); bị tắc / làm chậm ~30 %.

**Sai nếu thấy:** RW dẫn bóng mà chỉ chạy nhẹ; ST và CAM đứng xem; RW dẫn thẳng vào trung lộ đông người.

**Mã liên quan:** D1, X2, R4.

#### CTR-9 Phản công với người chạy dễ rơi vào việt vị

**Bối cảnh:** CM A có bóng cách gôn A 50 m, quay mặt lên, không bị ép. ST A đang chạy dọc vạch việt vị, có lúc vượt 1 m. CB B đứng ngang hàng.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CM A | Chuyền khi ST ngang vạch hoặc vừa quay ra; chờ 1 nhịp nếu ST đang việt vị | chạy nhẹ | ~50 % chuyền đúng thời điểm; ~25 % chờ; ~15 % chuyền khi ST việt vị (lỗi); ~10 % chuyền hướng khác |
| ST A | Chạy cong theo vạch, lùi lại khi đã vượt vạch | chạy nhẹ → nước rút | — |
| CB B | Giữ vạch; bước lên đồng loạt khi CM A bị ép (bẫy việt vị) | chạy nhẹ | — |

**Kết quả kỳ vọng:** ST thoát xuống ~35 %; việt vị ~20 %; CB B cắt ~25 %; còn lại A giữ bóng.

**Sai nếu thấy:** ST đứng ở vị trí việt vị suốt mà không lùi; CM chuyền khi ST rõ ràng việt vị 3 m.

**Mã liên quan:** P1, X9, K10, logic.md 10.4 (tránh việt vị).

---

## 7. Vừa mất bóng (LOSS)

#### LOSS-1 Mất bóng ở 1/3 cuối trung lộ: phản pressing

**Bối cảnh:** CAM A chuyền hỏng, DM B cắt được ở trung lộ cách gôn B 26 m. Trong 10 m quanh bóng: CAM, ST, LCM A. DM A ở 36 m; 2 CB A ở 50 m (giữa sân).

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CAM A | Phản pressing ngay người có bóng | nước rút 3–5 s | Thường ~70 % (R18 cao) |
| ST A | Chặn đường chuyền về CB B, ép từ phía sau | nước rút | — |
| LCM A | Khoá đường chuyền ngắn gần nhất | nước rút | — |
| DM A | Chắn trước CB, không lao lên | chạy nhẹ | (N25, R18 thấp) |
| CB A (2) | Bám ST B / W B (X5), lùi nhẹ | chạy nhẹ | — |
| FB A | FB phía bóng ép W B gần nhất; FB phía xa thu vào | chạy nhẹ | — |

**Kết quả kỳ vọng:** A giành lại bóng trong 5 s ~40 % (cơ hội ngay); B thoát ra ~45 %, A chuyển về khối (LOSS-10); B phản công nguy hiểm ~15 %.

**Sai nếu thấy:** cả đội đứng nhìn sau khi mất bóng; 6 người A cùng lao vào bóng; DM chạy lên phản pressing bỏ trống trước CB.

**Mã liên quan:** X1, N25, R18, R19, X5, M10.

**Biến thể:**

| Thay đổi | Quyết định đổi thế nào |
|---|---|
| A counterPress thấp (lối chơi phản công) | Chỉ 1 người ép, số còn lại lùi về khối ngay |
| Người mất bóng là DM | DM không ép lại, lùi về chắn trước CB; CM gần nhất ép |
| A đang dẫn 1-0 phút 85 | Ép 2 s rồi lùi; ưu tiên giữ khối |

#### LOSS-2 Mất bóng ở biên phải 1/3 cuối

**Bối cảnh:** RW A bị LB B tắc sát biên phải, cách gôn B 25 m. Quanh bóng: RB A cách 8 m, RCM A cách 10 m, ST A cách 15 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| RW A | Ép lại ngay người có bóng | nước rút | — |
| RB A | Chặn đường dọc biên | nước rút | — |
| RCM A | Chặn đường vào trong | nước rút | — |
| ST A | Chặn đường về CB B | chạy nhẹ | — |
| DM A | Dịch sang phải, chắn trung lộ | chạy nhẹ | — |
| A phía xa | Thu vào, không theo bóng sang biên | chạy nhẹ | — |

**Kết quả kỳ vọng:** B bị kẹp ở biên: A giành lại hoặc được ném biên ~50 %; B phá dài ra ~30 %; B thoát ~20 %.

**Sai nếu thấy:** A ép nhưng để trống đường vào trong; chỉ 1 người ép; những người gần bóng chạy về thay vì ép.

**Mã liên quan:** X1, M10, D8.

#### LOSS-3 Mất bóng khi FB đang dâng chồng biên

**Bối cảnh:** RB A vừa chồng biên lên cách gôn B 25 m; RW A mất bóng ở 30 m. LW B nhận bóng ở cánh phải của A, trước mặt trống vì RB A còn ở phía trên.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| RB A | Chạy về | nước rút | — |
| RW A | Ép lại ngay hoặc chạy theo LW B | nước rút | — |
| DM A | Lùi chéo sang phải, che khoảng trống RB để lại; vào chỗ CB nếu CB phải ra biên | nước rút | (R20) |
| CB phải A | Trượt ra hành lang phải làm chậm LW B | chạy nhẹ → nước rút | — |
| CB trái A | Bám ST B, thu vào trung tâm | chạy nhẹ | — |
| LB A | Thu vào làm người thứ ba (X8) | chạy nhẹ | — |

**Kết quả kỳ vọng:** A làm chậm được LW B ~60 %; B tạt hoặc phản công nguy hiểm ~40 %.

**Sai nếu thấy:** RB chạy nhẹ về; CB phải không ra, để LW B dẫn tự do 40 m; cả hai CB cùng ra biên.

**Mã liên quan:** X2, R20, X8, R19.

#### LOSS-4 Bị phản công 3 đánh 2

**Bối cảnh:** B cướp bóng ở giữa sân. CAM B dẫn bóng ở trung lộ cách gôn A 50 m; ST B và RW B chạy hai bên. A chỉ có 2 CB ở 40 m; DM A cách CAM B 8 m phía sau, đang đuổi.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CB A gần bóng | Lùi, làm chậm, ép CAM B về một bên, không lao vào | chạy nhẹ (lùi) | Ra chân chỉ khi CAM B chạm bóng dài |
| CB A còn lại | Lùi chéo giữa ST B và khung thành, chặn đường chuyền trung lộ | chạy nhẹ (lùi) | — |
| DM A | Đuổi, chặn đường chuyền / tắc từ bên cạnh (R19) | nước rút | — |
| FB A | Chạy về | nước rút | — |
| GK A | Đứng 8–12 m trước khung thành, sẵn sàng quét | chạy nhẹ | — |

**Kết quả kỳ vọng:** A làm chậm tới khi DM / FB về (~45 %); B sút trong 6 s ~40 %; DM phạm lỗi chiến thuật ~15 % (LOSS-7).

**Sai nếu thấy:** CB lao ra tranh bóng ở giữa sân để lại 2v1; hai CB lùi quá sâu vào khu 5.5 m; DM chạy nhẹ.

**Mã liên quan:** X2, R19, D5, G5.

#### LOSS-5 Bị phản công 2 đánh 1

**Bối cảnh:** Chỉ còn CB trái A cách gôn A 40 m. ST B dẫn bóng ở trung lộ; LW B chạy ở cánh phải của A cách 12 m. GK A ở mép khu 5.5 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CB trái A | Lùi theo đường chéo, đứng giữa người có bóng và người chạy, giả vờ vào bóng để câu giờ | chạy nhẹ (lùi) | — |
| GK A | Ra 10–12 m, chuẩn bị đối mặt | chạy nhẹ | — |
| A khác | Chạy về | nước rút | — |

**Kết quả kỳ vọng:** B ghi bàn ~35 %; CB A cắt đường chuyền ~25 %; đồng đội về kịp ~25 %; việt vị ~15 %.

**Sai nếu thấy:** CB lao vào ST B; CB chạy thẳng về khung thành bỏ mặc người chạy; GK đứng trên vạch.

**Mã liên quan:** X2, P1, G6.

#### LOSS-6 Bị phản công 1 đánh 1 với hậu vệ cuối

**Bối cảnh:** ST B (rất nhanh) dẫn bóng ở trung lộ cách gôn A 40 m. CB A là người cuối, đối mặt cách 5 m. Không người A nào khác trong 15 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CB A | Lùi, nghiêng người ép ST B về chân không thuận hoặc ra hành lang; tắc khi ST chạm dài | chạy nhẹ (lùi) → nước rút | Thường ~70 % làm chậm; ~20 % tắc; ~10 % phạm lỗi |
| GK A | Ra 8–12 m | chạy nhẹ | — |
| A khác | Chạy về | nước rút | — |

**Kết quả kỳ vọng:** ST B sút ~45 % (bàn ~20 %); CB tắc thành công ~25 %; phạm lỗi ~10 % (đá phạt, thẻ; thẻ đỏ nếu là cơ hội rõ ràng).

**Sai nếu thấy:** CB xoạc từ 4 m; CB đứng yên; GK lao ra tới giữa sân.

**Mã liên quan:** X2, D3, D5, G6, logic.md 16.2.

#### LOSS-7 DM phạm lỗi chiến thuật

**Bối cảnh:** B cướp bóng; CAM B quay người ở giữa sân, cách gôn A 52 m, phía trước có 3v2. DM A cách CAM B 2 m, chưa có thẻ.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| DM A | Phạm lỗi chiến thuật nhẹ (kéo, chèn) để cắt phản công | nước rút | Thường ~50 % khi chưa có thẻ và phía sau 3v2; ~35 % tắc bóng; ~15 % để đi rồi đuổi |
| CB A | Lùi | chạy nhẹ (lùi) | — |
| Người A khác | Dùng thời gian đá phạt để về vị trí | chạy nhẹ | — |

**Kết quả kỳ vọng:** Đá phạt cho B ở giữa sân, A có thời gian về (~50 %); khoảng 60 % số pha đó có thẻ vàng.

**Sai nếu thấy:** DM đã có thẻ vàng vẫn phạm lỗi chiến thuật thường xuyên (> 15 %); DM phạm lỗi kiểu này trong vòng cấm nhà; DM xoạc từ sau lưng ở giữa sân.

**Mã liên quan:** D5, R16, X2, logic.md 16.2.

#### LOSS-8 Mất bóng ở giữa sân trung lộ

**Bối cảnh:** CM A chuyền dọc bị CM B cắt ở trung lộ, cách gôn A 52 m. Hai FB A đang dâng ở 60 m; DM ở 45 m; 2 CB ở 38 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CM A | Ép lại ngay | nước rút ~5 s | — |
| CAM A | Ép từ phía sau | nước rút | — |
| DM A | Chắn trước CB | nước rút ngắn → chạy nhẹ | — |
| FB A | Chạy về | nước rút | — |
| W A | Về che FB B | chạy nhẹ; nước rút nếu bị vượt | — |
| ST A | Chặn đường chuyền về | chạy nhẹ | — |
| CB A | Lùi giữ khoảng cách, bám ST B | chạy nhẹ | — |

**Kết quả kỳ vọng:** A giành lại ~35 %; B lên tấn công vị trí ~45 %; B phản công nhanh ~20 %.

**Sai nếu thấy:** mọi người A đi bộ; FB chạy nhẹ về khi W B đã chạy sau lưng; CB lao lên giữa sân.

**Mã liên quan:** X1, X2, N25, R18, R19.

#### LOSS-9 Mất bóng trong phần sân nhà

**Bối cảnh:** CB trái A chuyền hỏng, ST B cắt được ở cách gôn A 28 m, lệch trái 5 m. CB phải A ở phía sau 15 m; DM A cách 8 m; LB A cách 12 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CB phải A | Về giữa bóng và khung thành, chặn đường sút | nước rút | — |
| DM A | Ép ST B ngay | nước rút | — |
| CB trái A | Chạy về che khung thành | nước rút | — |
| LB A | Thu vào | nước rút | — |
| GK A | Che góc gần, đứng 3–5 m trước vạch | đứng | — |

**Kết quả kỳ vọng:** B dứt điểm nhanh trong 3 s ~45 % (bàn ~15 %); A chặn hoặc giành lại ~55 %.

**Sai nếu thấy:** người A chạy nhẹ; ai đó đứng lại ở biên; GK đứng sai góc.

**Mã liên quan:** X3, S11, G6.

#### LOSS-10 Phản pressing thất bại: về khối

**Bối cảnh:** A phản pressing 5 s nhưng B thoát ra, bóng ở CB B tại phần sân B, cách gôn A 65 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CAM, ST A | Dừng ép, quay về vị trí trong khối (ST ở giữa sân, CAM ngang tuyến tiền vệ) | chạy nhẹ | — |
| CM, DM A | Lập hàng tiền vệ | chạy nhẹ | — |
| Hàng thủ A | Dịch về vạch phòng ngự theo chiến thuật | chạy nhẹ | — |

**Kết quả kỳ vọng:** 3–5 s sau, A có hai hàng ngang (X4).

**Sai nếu thấy:** A tiếp tục đuổi bóng mãi; ST và CAM đứng yên ở chỗ bị vượt qua; khối A rã ra.

**Mã liên quan:** X4, M12, M13, M14.

---

## 8. Phòng ngự có tổ chức (DEF)

Trong phần này A vẫn là đội có bóng; bảng tập trung vào quyết định của B.

#### DEF-1 Pressing cao khi đối thủ phát động ngắn

**Bối cảnh:** B pressing cao (độ sâu 8). GK A vừa chuyền cho CB trái A ở góc trái vòng cấm (cách gôn A 16 m). A 4-3-3, LB A sát biên ở 25 m, DM A ở 22 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| ST B | Cong đường chạy ép CB trái A, chặn đường về GK và CB phải | nước rút | — |
| RW B (phía bóng) | Đứng giữa CB trái A và LB A, chặn đường ra LB; ép LB khi bóng tới | chạy nhẹ → nước rút | — |
| LW B (phía xa) | Thu vào, che CB phải A | chạy nhẹ | — |
| CAM B | Kèm DM A | chạy nhẹ | — |
| CM B (2) | Kèm CM và CAM A | chạy nhẹ | — |
| Hàng thủ B | Dâng tới giữa sân; CB B bám ST A (X5) | chạy nhẹ | — |
| GK B | Đứng cao 20–25 m trước khung thành | chạy nhẹ | — |

**Kết quả kỳ vọng:** A buộc phải đá dài (~45 %) hoặc mất bóng ở Z1 (~20 %); A thoát pressing ~35 %.

**Sai nếu thấy:** chỉ 1 người B ép; hàng thủ B vẫn đứng cách gôn B 25 m trong khi tiền đạo ép ở vòng cấm A (đội dài 70 m); người ép chạy thẳng vào người cầm bóng, mở đường chuyền ngang.

**Mã liên quan:** M10, M11, X5, U12.

#### DEF-2 Khối giữa 4-4-2 và tín hiệu ép

**Bối cảnh:** B 4-4-2 khối giữa. CB phải A có bóng cách gôn A 38 m; DM A ở 45 m sau lưng 2 ST B.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| 2 ST B | Đứng trước DM A, chặn đường vào trung lộ; ép CB khi có tín hiệu | đi bộ / chạy nhẹ | — |
| 4 tiền vệ B | Một hàng ngang cách gôn B 45 m, mỗi người cách nhau 10–12 m | chạy nhẹ | — |
| 4 hậu vệ B | Một hàng ngang ở 30 m, sau hàng tiền vệ 12–15 m | chạy nhẹ | — |
| Người gần bóng khi có tín hiệu | Tín hiệu: chuyền về, chuyền ra FB sát biên, chạm bóng hỏng, người nhận quay lưng. W B gần nhất ép, CM B gần chặn trong | nước rút | — |

**Kết quả kỳ vọng:** A luân chuyển bên ngoài khối; B ép khi có tín hiệu và giành bóng ~25 % số lần ép.

**Sai nếu thấy:** B không bao giờ ép; hoặc ép liên tục không cần tín hiệu; khoảng cách hai hàng hơn 20 m.

**Mã liên quan:** M10, M11, M12, M13, M14.

#### DEF-3 Khối thấp 5-4-1, bóng ở cánh

**Bối cảnh:** B 5-4-1 khối thấp. RW A có bóng ở biên phải, cách gôn B 28 m. RB A đang chồng lên. ST, CAM A ở rìa vòng cấm.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| LWB B | Ép RW A, chặn đường cắt vào trong | chạy nhẹ → nước rút | — |
| LM B | Theo RB A | nước rút | — |
| 3 CB B | Dịch về phía bóng, bám ST A, giữ vạch ở 14 m | chạy nhẹ | — |
| RWB B | Thu vào làm hậu vệ thứ tư | chạy nhẹ | — |
| 2 CM B | Đứng rìa vòng cấm, chặn đường trả về và đường sút | chạy nhẹ | — |
| ST B | Ở giữa sân chờ phản công, chặn đường vào DM A | đi bộ | — |

**Kết quả kỳ vọng:** A khó vào vòng cấm; quả tạt vào 5–6 người B bị phá ~60 %.

**Sai nếu thấy:** B khối thấp nhưng không ai ép RW; 3 CB cùng lao ra biên; ST B lùi về vòng cấm.

**Mã liên quan:** M10, M11, M12, M15, K1.

#### DEF-4 Dồn người cầm bóng ra biên

**Bối cảnh:** LB A có bóng gần biên trái ở giữa sân. RW B ở phía trong cách 8 m; RCM B cách 12 m; RB B kèm LW A.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| RW B | Ép theo đường cong từ trong ra, buộc LB đi dọc biên | nước rút → chạy nhẹ khi tới gần | — |
| RCM B | Khoá đường vào trong (CM A) | chạy nhẹ | — |
| RB B | Đứng sát LW A, sẵn sàng tranh | chạy nhẹ | — |
| DM B | Dịch sang, khoá đường chuyền chéo | chạy nhẹ | — |
| B phía xa | Thu vào giữa | chạy nhẹ | — |

**Kết quả kỳ vọng:** B giành bóng hoặc được ném biên ~45 %; LB A trả về CB ~40 %; A thoát ~15 %.

**Sai nếu thấy:** RW B ép thẳng từ ngoài vào, mở đường vào trong; RCM B và RW B cùng lao vào bóng; người B phía xa vẫn đứng ở biên phải.

**Mã liên quan:** M10, M11, D8, U13.

#### DEF-5 Chống tạt từ biên phải

**Bối cảnh:** RW A ở biên phải, cách gôn B 18 m, chuẩn bị tạt. Trong vòng cấm có ST, LW, CAM A; CM A ở rìa.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| LB B | Ép RW A, chặn hướng tạt | nước rút | — |
| CB B gần (CB trái) | Kèm ST A ở cột gần, đứng phía khung thành | chạy nhẹ | — |
| CB B xa (CB phải) | Khu giữa 7–9 m, kèm CAM / che chấm penalty | chạy nhẹ | — |
| RB B (phía xa) | Thu vào cột xa kèm LW A | chạy nhẹ | — |
| DM B | Rìa vòng cấm / khu chấm penalty, chặn căng ngược và kèm người tới muộn | chạy nhẹ | — |
| CM B | Rìa vòng cấm kèm CM A | chạy nhẹ | — |
| GK B | Lệch về cột gần 1–2 m, cách vạch 1–2 m | đứng | — |

**Kết quả kỳ vọng:** B phá ~55 %; A đánh đầu / sút ~30 %; GK bắt ~15 %.

**Sai nếu thấy:** 3 người B cùng ép RW; không ai ở cột xa; hậu vệ đứng sau lưng tiền đạo A (phía sân); GK đứng giữa khung thành khi tạt từ cự ly gần.

**Mã liên quan:** K8, A3, A6, M15, logic.md 17.4.

**Biến thể:**

| Thay đổi | Quyết định đổi thế nào |
|---|---|
| Tạt sớm từ 35 m | Hàng thủ lùi nhanh về 8–12 m; GK có thể ra đón bóng rơi ở 6–8 m |
| Bóng ở biên trái | Đối xứng: RB B ép, LB B thu vào cột xa |
| A có ST cao to | CB tốt nhất về không chiến kèm ST, không theo khu vực |

#### DEF-6 Chống chọc khe

**Bối cảnh:** CAM A có bóng ở trung lộ cách gôn B 30 m, quay mặt lên, không bị ép. ST A bắt đầu chạy giữa hai CB B. Hàng thủ B ở 20 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| DM B | Ép CAM ngay | nước rút | — |
| CB B gần ST | Lùi theo ST, giữ ST trước mặt; không bẫy việt vị khi CAM không bị ép | chạy nhẹ (lùi) | — |
| CB B còn lại | Lùi, che khe | chạy nhẹ (lùi) | — |
| FB B | Thu vào | chạy nhẹ | — |
| GK B | Lên mép vòng cấm, sẵn sàng quét | chạy nhẹ | — |

**Kết quả kỳ vọng:** CAM bị ép phải chuyền ngang hoặc ra cánh ~55 %; đường chọc khe bị CB / GK cắt ~25 %; ST thoát ~20 %.

**Sai nếu thấy:** hàng thủ dâng lên bẫy việt vị khi CAM đang thoải mái; DM đứng nhìn; CB đứng yên để ST chạy qua.

**Mã liên quan:** K11, K12, G5, M10, M15.

#### DEF-7 Bẫy việt vị

**Bối cảnh:** CM A có bóng cách gôn B 40 m, bị CM B ép 1.5 m (che tầm nhìn). ST và LW A đứng ở vạch việt vị.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| Hàng thủ B (4 người) | Dâng 3–5 m đồng loạt đúng lúc CM A chuẩn bị chuyền | chạy nhẹ | Chỉ khi người cầm bóng đang bị ép |
| CM B | Ép CM A | nước rút | — |
| GK B | Lên cao 18–20 m | chạy nhẹ | — |

**Kết quả kỳ vọng:** Việt vị ~40 %; đường chuyền bị ép hỏng ~30 %; một người A thoát ~20 % (rất nguy hiểm vì hàng thủ đang dâng); còn lại A giữ bóng.

**Sai nếu thấy:** chỉ 1–2 hậu vệ dâng nên vạch lệch, không ai việt vị; B dâng khi người cầm bóng đang thoải mái.

**Mã liên quan:** P1, X9, M12.

#### DEF-8 Chặn căng ngược

**Bối cảnh:** LW A dẫn bóng tới đường biên ngang, trong vòng cấm, cách cột gần 7 m. CAM A đang chạy tới khu chấm penalty; ST A ở cột gần; RW A ở cột xa.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| RB B | Theo LW, chặn hướng chuyền về | nước rút | — |
| GK B | Che cột gần | đứng | — |
| CB B gần | Kèm ST ở cột gần | chạy nhẹ | — |
| DM B | Lùi về khu 10–12 m, chặn đường căng ngược, theo CAM | nước rút | — |
| CB B xa, LB B | Kèm RW ở cột xa | chạy nhẹ | — |
| CM B | Rìa vòng cấm | chạy nhẹ | — |

**Kết quả kỳ vọng:** Căng ngược bị chặn ~50 %; CAM sút ~30 %; LW sút góc hẹp ~10 %; ra biên ngang ~10 %.

**Sai nếu thấy:** hàng thủ B lùi hết về khu 5.5 m bỏ trống khu chấm penalty; DM đứng ở 25 m.

**Mã liên quan:** M15, R17.

#### DEF-9 Đối thủ đổi cánh: cả khối dịch theo

**Bối cảnh:** A đổi cánh từ trái sang phải, bóng tới RB A ở biên phải cách gôn B 45 m. B 4-4-2 khối giữa đang dồn về cánh trái của A.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| LM B | Ép RB A | nước rút | — |
| LB B | Giữ RW A | chạy nhẹ | — |
| Hàng thủ và tiền vệ B | Dịch ngang 10–15 m theo bóng | chạy nhẹ; nước rút với người gần bóng | — |
| RB B (phía xa) | Thu vào trung tâm | chạy nhẹ | — |

**Kết quả kỳ vọng:** B dịch xong trong 2–3 s (~65 %); A có 1–2 s trống ở cánh phải.

**Sai nếu thấy:** B dịch tức thời trước khi bóng tới; hoặc B không dịch, RB A dẫn tự do 20 m; hàng thủ B tách thành hai mảnh.

**Mã liên quan:** M12, M13, N24.

#### DEF-10 Kèm người chạy chỗ từ tuyến hai

**Bối cảnh:** LW A có bóng ở biên trái cách gôn B 22 m. CAM A bắt đầu chạy muộn từ 25 m vào khu chấm penalty. DM B đứng ở 18 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| DM B | Theo CAM vào vòng cấm, đứng phía khung thành | nước rút | Thường ~70 % (R17, M15) |
| CB B | Giữ ST | chạy nhẹ | — |
| CM B | Lấp chỗ DM ở rìa vòng cấm | chạy nhẹ | — |

**Kết quả kỳ vọng:** CAM bị kèm ~65 %; CAM trống ~35 %.

**Sai nếu thấy:** DM đứng nhìn bóng để CAM chạy qua; CB rời ST để kèm CAM.

**Mã liên quan:** M15, R17, X7.

#### DEF-11 Trung vệ bị kéo ra ngoài: DM lấp chỗ

**Bối cảnh:** ST A dạt ra hành lang trái của A (phía phải B), cách gôn B 25 m, CB phải B theo ra. Khe trung lộ trống; CAM A đang chạy vào.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CB phải B | Theo ST ra hành lang, làm chậm | nước rút | — |
| DM B | Lùi vào vị trí CB phải (R20) | nước rút | — |
| CB trái B | Dịch vào giữa | chạy nhẹ | — |
| LB B (phía xa) | Thu vào | chạy nhẹ | — |
| CM B | Lấp chỗ DM | chạy nhẹ | — |

**Kết quả kỳ vọng:** Hàng thủ B vẫn có 4 người trước vòng cấm; DM chặn được CAM A ~60 %.

**Sai nếu thấy:** CB ra biên mà không ai lấp; DM và CB trái cùng lấp, bỏ trống trước vòng cấm; CM đứng yên.

**Mã liên quan:** R20, X8, M12.

#### DEF-12 Phòng ngự 1 đánh 1 ở biên

**Bối cảnh:** LW A (rê 85) đối mặt RB B ở cánh trái của A, cách gôn B 22 m. CB phải B bọc lót cách 12 m. RM B đang lùi về.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| RB B | Lùi, nghiêng người ép ra biên, không xoạc | chạy nhẹ (lùi) | Chờ ~75 %; tắc khi LW chạm dài ~25 % |
| CB phải B | Bọc lót sau 6–9 m | chạy nhẹ | (M11) |
| RM B | Lùi kẹp LW | nước rút | — |

**Kết quả kỳ vọng:** LW qua người ~40 % (chỉ số rê cao); bị kẹp mất bóng ~35 %; tạt ~25 %.

**Sai nếu thấy:** RB lao vào xoạc; CB đứng ở trung tâm cách 20 m; RM B đi bộ.

**Mã liên quan:** M10, M11, logic.md 16.2.

#### DEF-13 Tiền đạo đối phương lùi xuống nhận bóng

**Bối cảnh:** ST A lùi từ 20 m về 32 m (tính từ gôn B) để nhận bóng. CB trái B đứng gần ST. CB phải B và DM B ở gần.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CB trái B | Theo sát nếu CB phải và DM che được chỗ trống; không theo nếu là người cuối cùng | nước rút | Thường ~60 % theo |
| CB phải B | Thu vào giữa | chạy nhẹ | — |
| DM B | Kẹp ST từ phía trước | nước rút | — |
| FB B | Thu vào | chạy nhẹ | — |

**Kết quả kỳ vọng:** ST A bị ép quay lưng, nhả về (~55 %); W A chạy vào khoảng trống CB bỏ lại ~25 %.

**Sai nếu thấy:** CB theo ST mà không ai lấp; ST xoay người thoải mái vì không ai theo.

**Mã liên quan:** X7, R17.

#### DEF-14 Chống bật tường

**Bối cảnh:** CAM A chuyền vào chân ST ở rìa vòng cấm rồi chạy vượt lên. CM B đang kèm CAM.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CM B | Theo người chạy, đứng giữa CAM và khung thành | nước rút | Thường ~70 % theo người |
| CB B | Tì ST | chạy nhẹ | — |
| DM B | Chặn đường trả lại | chạy nhẹ | — |

**Kết quả kỳ vọng:** Bật tường thất bại ~55 %.

**Sai nếu thấy:** CM B đứng nhìn bóng; CM B và DM B cùng theo CAM.

**Mã liên quan:** M15, H4.

#### DEF-15 Đẩy hàng lên khi đối thủ chuyền về

**Bối cảnh:** CM A chuyền về CB A ở cách gôn A 30 m. Hàng thủ B đứng ở cách gôn B 30 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| Hàng thủ B | Dâng lên 5–10 m | chạy nhẹ | — |
| ST B | Ép CB nhận bóng | nước rút | — |
| Tiền vệ B | Dâng theo | chạy nhẹ | — |

**Kết quả kỳ vọng:** Khối B ngắn lại 8–10 m; A mất thời gian và không gian.

**Sai nếu thấy:** hàng thủ B đứng nguyên; ST ép một mình mà khối không theo.

**Mã liên quan:** M12, M13, M14.

#### DEF-16 Tín hiệu pressing: chạm bóng hỏng

**Bối cảnh:** LCM A nhận bóng quay lưng, chạm bóng dài 2 m, ở cách gôn A 48 m. CM B cách 6 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CM B | Lao vào ngay | nước rút | — |
| CM B còn lại / CAM B | Chặn đường chuyền về | nước rút | — |
| DM B | Chặn đường vào trung lộ | chạy nhẹ | — |

**Kết quả kỳ vọng:** B giành bóng ~45 %; A thoát ~40 %; phạm lỗi ~15 %.

**Sai nếu thấy:** CM B đứng chờ; 4 người B cùng lao vào.

**Mã liên quan:** D6, M10, R15.

#### DEF-17 Trung vệ đối phương dẫn bóng vào trung lộ

**Bối cảnh:** CB trái A dẫn bóng không bị ép tới cách gôn A 45 m. B 4-3-3 khối giữa; ST B đứng sau lưng CB A.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CM B gần | Bước ra ép khi CB còn cách 10 m, chặn đường vào CM A | nước rút ngắn | — |
| DM B | Che chỗ CM bỏ | chạy nhẹ | — |
| ST B | Ép từ phía sau | nước rút | — |
| W B | Chặn đường ra LB A | chạy nhẹ | — |

**Kết quả kỳ vọng:** CB A phải chuyền ngang / về (~50 %) hoặc qua khe (~30 %); B giành bóng ~20 %.

**Sai nếu thấy:** không ai bước ra, CB A dẫn tự do 30 m; hoặc 3 người cùng bước ra.

**Mã liên quan:** M10, M11, U3.

---

## 9. Bóng không chủ, bóng hai (LB)

#### LB-1 Bóng phá ra rìa vòng cấm, trung lộ

**Bối cảnh:** CB B đánh đầu phá quả tạt, bóng rơi ở trung lộ cách gôn B 20 m. LCM A cách điểm rơi 4 m; DM B cách 6 m; RCM A cách 10 m. Hàng thủ B vẫn trong vòng cấm.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| LCM A | Tới điểm rơi; sút một chạm nếu bóng xuống thuận, khống chế nếu bóng nảy cao | nước rút | ~40 % sút một chạm; ~45 % khống chế rồi chơi tiếp; ~15 % đánh đầu chuyền lại vào vòng cấm |
| DM B | Tranh bóng / chặn cú sút | nước rút | — |
| RCM A | Người thứ hai, lệch về phía khung thành A (che phản công) | nước rút | (B2) |
| Hàng thủ B | Dâng ra khỏi vòng cấm ngay, đẩy A ra sau vạch việt vị | nước rút | — |
| ST, W A | Lùi khỏi vị trí việt vị hoặc chờ bóng bật | chạy nhẹ | — |

**Kết quả kỳ vọng:** A có bóng ~55 %; sút một chạm ~30 % (thường bị chặn); B có bóng và phản công ~30 %.

**Sai nếu thấy:** không người A nào tranh bóng; 5 người A cùng lao vào; hàng thủ B ở lại trong vòng cấm.

**Mã liên quan:** B1, B2, B4, A3, C10, N43.

#### LB-2 GK đẩy bóng ra trước mặt

**Bối cảnh:** GK B đẩy cú sút ra trước mặt, bóng cách gôn B 7 m, lệch phải 3 m. ST A (người sút) cách 5 m, LW A cách 8 m, CAM A cách 12 m; CB B cách 3 m, LB B cách 6 m. GK đang nằm sau khi đổ người.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| ST A | Lao vào đá bồi một chạm | nước rút | — |
| LW, CAM A | Ập vào; CAM dừng ở 10–12 m chờ bóng bật | nước rút | (B3) |
| CB B | Lao vào phá một chạm | nước rút | (C2) |
| LB B | Che khung thành / phá | nước rút | — |
| GK B | Bật dậy sau ~0.7 s, chụp bóng nếu gần nhất | — | (G7) |

**Kết quả kỳ vọng:** A đá bồi ~45 % (bàn ~25 %); B phá ~45 %; GK chụp được ~10 %.

**Sai nếu thấy:** mọi người đứng nhìn bóng lăn; hậu vệ khống chế bóng trong khu 5.5 m; GK bắt ngay lập tức không cần thời gian bật dậy.

**Mã liên quan:** S17, B1, B2, B3, C2, G7, N43.

#### LB-3 GK đẩy bóng ra hai bên

**Bối cảnh:** GK B đẩy cú sút sang biên phải, bóng lăn tới cách gôn B 8 m, lệch phải 20 m. RW A cách bóng 10 m; LB B cách 7 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| LB B | Tới bóng; phá ra biên / qua vạch khi bị ép, hoặc che bóng ra ngoài | nước rút | — |
| RW A | Tới bóng; tới trước thì tạt hoặc căng ngược | nước rút | — |
| A, B trong vòng cấm | Lấy lại vị trí: A vào các điểm tạt, B kèm người | chạy nhẹ | — |
| GK B | Bật dậy, về vị trí | chạy nhẹ | — |

**Kết quả kỳ vọng:** B lấy được ~55 %; A tạt lại ~35 %; bóng ra biên ngang (phạt góc) ~10 %.

**Sai nếu thấy:** chỉ một người chạy; người trong vòng cấm đứng yên.

**Mã liên quan:** S15, B1, B2, B10.

#### LB-4 Bóng trúng cột dội ra

**Bối cảnh:** Cú sút của CAM A trúng cột trái, dội ra cách gôn B 9 m, trung lộ. GK B đổ người sang phải (sai hướng). ST A cách bóng 4 m; CB B cách 3 m; CAM A cách 12 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| ST A | Đá bồi một chạm | nước rút | — |
| CAM A | Theo cú sút | nước rút | — |
| CB B | Phá một chạm | nước rút | — |
| GK B | Bật dậy | — | — |

**Kết quả kỳ vọng:** B phá ~50 %; A đá bồi ~50 % (khoảng 2/3 thành bàn vì GK chưa về).

**Sai nếu thấy:** GK có bóng ngay; mọi người đứng nhìn.

**Mã liên quan:** S18, B1, B2, B3, C2.

#### LB-5 Tranh chấp 50-50 giữa sân

**Bối cảnh:** Đường chuyền bị chạm, bóng lăn chậm ở chấm giữa sân. CM A cách 7 m, CM B cách 7 m; DM A cách 15 m; CAM B cách 12 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CM A, CM B | Tới bóng, tranh chấp | nước rút | — |
| DM A | Người thứ hai, lệch phía khung thành nhà | nước rút | — |
| CAM B | Người thứ hai | nước rút | — |
| Người còn lại | Giữ đội hình, dịch theo bóng | chạy nhẹ | — |

**Kết quả kỳ vọng:** Tranh chấp ngang: bóng bật ra lần nữa ~30 %; A có bóng ~35 %; B có bóng ~35 %.

**Sai nếu thấy:** cả hai đứng chờ bóng; 3 người mỗi đội cùng lao vào bóng ở giữa sân.

**Mã liên quan:** B1, B2, B5, B8.

#### LB-6 Bóng bổng rơi giữa hai người

**Bối cảnh:** GK B phát bóng dài, bóng rơi ở trung lộ cách gôn A 45 m. ST B và CB A cách điểm rơi 2 m. CM, DM hai đội ở quanh 8–12 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CB A | Tranh không chiến, đánh đầu về phía trước hoặc ra biên | nước rút | — |
| ST B | Tranh không chiến, đánh đầu chuyền xuống | nước rút | — |
| DM A | Đứng trước điểm rơi đón bóng hai | chạy nhẹ → nước rút | — |
| CAM, CM B | Đón bóng hai | nước rút | — |
| CB A còn lại | Bọc lót sau 6–8 m | chạy nhẹ | — |

**Kết quả kỳ vọng:** CB A thắng không chiến ~55 %; bóng hai thuộc đội có người đứng đúng chỗ ~60 %; cả hai trượt và bóng nảy qua ~10 % (A5), khi đó CB bọc lót xử lý.

**Sai nếu thấy:** không ai bọc lót phía sau; tất cả đứng chờ bóng rơi.

**Mã liên quan:** A2, A3, A5, B1, B2.

#### LB-7 Chuyền hỏng ra khoảng trống

**Bối cảnh:** LB A chuyền dọc biên cho LW nhưng quá mạnh, bóng lăn ra khoảng trống ở biên trái cách gôn B 35 m. LW A cách 9 m; RB B cách 7 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| RB B | Tới bóng, chắn người | nước rút | — |
| LW A | Đuổi | nước rút | — |
| LB A | Theo lên | chạy nhẹ | — |
| CB phải B | Bọc lót | chạy nhẹ | — |

**Kết quả kỳ vọng:** RB B lấy ~55 %; LW lấy ~30 %; ra biên ~15 %.

**Sai nếu thấy:** LW đứng ở điểm cũ chờ; bóng tự dừng lại dưới chân LW.

**Mã liên quan:** P5, B1, B10.

#### LB-8 Tắc bóng bật ra

**Bối cảnh:** DM B tắc CAM A ở trung lộ cách gôn B 35 m; bóng bật ra 4 m sang phải. CAM A và DM B phản ứng chậm (~0.5 s). RCM A cách bóng 6 m; CM B cách 8 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| RCM A | Tới bóng (B1) | nước rút | — |
| CM B | Tới bóng | nước rút | — |
| CAM A, DM B | Đứng dậy, tham gia sau ~0.5 s | chạy nhẹ → nước rút | — |

**Kết quả kỳ vọng:** Người thứ ba tới trước (thường RCM A) ~55 %.

**Sai nếu thấy:** người vừa tắc / bị tắc phản ứng ngay lập tức; bóng tự gắn vào chân DM B.

**Mã liên quan:** D4, B1, B2.

#### LB-9 Cú sút bị chặn ở rìa vòng cấm

**Bối cảnh:** CM A sút từ 20 m, CB B chặn, bóng bật ra 6 m về phía sân, cách gôn B 25 m. CM A cách bóng 5 m; CB B (vừa chặn) 3 m; DM B 6 m; CAM A 8 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CM A | Theo bóng, sút lại hoặc chơi tiếp | nước rút (phản xạ nhanh nhất) | — |
| CAM A | Người thứ hai | nước rút | — |
| DM B | Lao vào phá hoặc giữ bóng | nước rút | — |
| CB B | Phản ứng chậm hơn (~0.35 s) | — | — |

**Kết quả kỳ vọng:** A lấy lại ~50 %; B lấy ~50 % và có thể phản công.

**Sai nếu thấy:** CB B có bóng ngay sau khi chặn; chỉ một người chạy tới bóng.

**Mã liên quan:** S11, B1, B2.

#### LB-10 Bóng hai sau phạt góc rơi ở góc vòng cấm

**Bối cảnh:** B phá quả phạt góc của A, bóng rơi ở góc vòng cấm phải, cách gôn B 17 m, lệch phải 18 m. RB A cách 6 m; LM B cách 5 m. Hai CB A vẫn trong vòng cấm B; DM A ở 30 m. B để W nhanh ở giữa sân.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| RB A | Tới bóng; lấy được thì tạt lại / chuyền về DM | nước rút | — |
| LM B | Tới bóng; lấy được thì chuyền ngay cho W ở giữa sân | nước rút | — |
| DM A | Lùi về giữa sân che W B | nước rút | — |
| CB A (2) | Rời vòng cấm B, chạy về | nước rút | — |
| Hàng thủ B | Dâng ra khỏi vòng cấm | nước rút | — |

**Kết quả kỳ vọng:** A lấy lại và duy trì sức ép ~50 %; B lấy được ~50 %, trong đó khoảng một nửa thành phản công 1v1 hoặc 2v2 (xem CTR-2).

**Sai nếu thấy:** không ai che W B ở giữa sân; hai CB A đứng lại trong vòng cấm B sau khi bóng đã ra.

**Mã liên quan:** B1, B2, C10, M5.

#### LB-11 Người dẫn bóng chạm bóng hỏng

**Bối cảnh:** RW A dẫn bóng tốc độ, chạm dài 5 m, ở biên phải cách gôn B 30 m. LB B cách bóng 4 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| LB B | Lao vào bóng | nước rút | — |
| RW A | Đuổi theo | nước rút | — |
| RB A, RCM A | Lại gần tranh bóng hai | chạy nhẹ → nước rút | — |

**Kết quả kỳ vọng:** LB B lấy bóng ~60 %; RW lấy lại ~30 %; ra biên ~10 %.

**Sai nếu thấy:** bóng dính trong chân RW dù vừa chạm dài; LB B đứng chờ.

**Mã liên quan:** D6, B1.

#### LB-12 Bóng lăn ra gần vạch: che bóng ra ngoài

**Bối cảnh:** Đường chọc khe quá mạnh, bóng lăn về đường biên ngang của B, gần góc khu 5.5 m. CB B và ST A cùng đuổi, CB B đi trước 1 m. GK B ở vạch.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CB B | Che bóng, để bóng lăn ra ngoài (phát bóng lên) | nước rút → chạy nhẹ | Thường ~60 % che; ~30 % phá; ~10 % để GK nhặt |
| ST A | Đuổi, cố móc bóng lại | nước rút | — |
| GK B | Ra nhặt nếu bóng trong vòng cấm và gần | nước rút | — |

**Kết quả kỳ vọng:** Phát bóng lên cho B ~60 %; B phá / GK nhặt ~30 %; ST A móc lại được ~10 %.

**Sai nếu thấy:** CB B dừng lại quá sớm để ST A cướp; bóng ra ngoài mà không ai đuổi.

**Mã liên quan:** B6, B10, D8.

---

## 10. Thủ môn (GK)

#### GK-1 Tiền đạo chạm bóng dài: GK lao ra phá chân

**Bối cảnh:** ST A thoát xuống, dẫn bóng ở trung lộ cách gôn B 16 m rồi chạm dài: bóng lăn tới cách gôn B 12 m, ST còn cách bóng 4 m. GK B đứng cách vạch 6 m. CB B đuổi sau ST 3 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| GK B | Lao ra ôm / phá bóng trước ST (G5); không kịp thì dừng lại, đứng vững, thu hẹp góc | nước rút | Thường ~60 % lao ra; ~40 % dừng và chắn |
| ST A | Đuổi, cố chạm trước GK: sút một chạm hoặc lốp | nước rút | — |
| CB B | Đuổi, chạy về che khung thành phía sau GK | nước rút | — |

**Kết quả kỳ vọng:** GK ôm / phá được ~45 %; ST chạm trước rồi sút / lừa ~35 % (bàn ~20 %); va chạm thành phạm lỗi, penalty ~10 %; ST không kịp dứt điểm, CB về kịp ~10 %.

**Sai nếu thấy:** GK đứng trên vạch khi bóng lăn dài về phía mình; GK lao ra nửa đường rồi đứng lại (dễ bị lốp); GK dùng tay ngoài vòng cấm.

**Mã liên quan:** G5, G6, P9, D5.

#### GK-2 Tạt vào khu 5.5 m đông người: bắt hay đấm

**Bối cảnh:** Quả tạt bổng từ biên trái của A rơi ở cách gôn B 5 m, lệch trái 2 m (trong khu 5.5 m). ST A và CB B cùng tranh; quanh đó còn 3 người chen nhau. GK B đứng ở giữa khung thành, cách vạch 1 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| GK B | Ra đón vì bóng trong tầm (G4): bắt dính khi không bị cản, đấm ra xa và ra biên khi đông | nước rút | ~45 % bắt; ~40 % đấm; ~15 % ở lại khi không với tới |
| CB B | Che người cho GK, không chắn đường ra của GK | nước rút | — |
| ST A | Tranh với GK, đánh đầu nếu tới trước | nước rút | — |
| Hậu vệ B còn lại | Một người lùi về vạch vôi che khung thành khi GK ra | nước rút | — |

**Kết quả kỳ vọng:** GK bắt ~35 %; đấm ra 12–20 m (bóng hai) ~35 %; ST A đánh đầu ~15 %; phạm lỗi với GK ~10 %; GK hụt, khung thành trống ~5 %.

**Sai nếu thấy:** GK đứng yên trên vạch khi bóng rơi vào khu 5.5 m; GK đấm bóng vào trung lộ ngay chân người A; GK ra hụt mà không ai che vạch vôi.

**Mã liên quan:** G4, A1, A6, B1, B2.

#### GK-3 Tạt về cột xa ngoài tầm với

**Bối cảnh:** RW A tạt bổng từ biên phải, cách gôn B 22 m. Bóng bay về cột xa, điểm rơi cách gôn B 7 m, lệch trái 9 m. LW A ở đó, RB B kèm.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| GK B | Ở lại, dịch ngang 2–3 m theo đường bóng về phía cột xa, đứng vững chờ cú đánh đầu | chạy nhẹ | Thường ~85 % ở lại; hiếm ~15 % ra đón (chỉ khi bóng bay chậm và thấp) |
| RB B | Tranh không chiến với LW, đứng phía khung thành | nước rút | — |
| CB B | Dịch theo, che khu giữa | chạy nhẹ | — |

**Kết quả kỳ vọng:** RB B phá ~60 %; LW A đánh đầu ~40 %, GK cứu khoảng 60 % số cú đánh đầu đó.

**Sai nếu thấy:** GK lao ra điểm rơi cách 9 m rồi không tới (khung thành trống); GK đứng nguyên ở cột gần.

**Mã liên quan:** G4, A1, A3, A6.

#### GK-4 Chọc khe sau hàng thủ dâng cao, GK tới trước

**Bối cảnh:** B dâng cao, hàng thủ B cách gôn B 35 m. CM A chọc khe dài, bóng sẽ dừng cách gôn B 20 m (ngoài vòng cấm 3.5 m), trung lộ. GK B đứng cách vạch 12 m, cách điểm bóng tới 8 m; ST A cách bóng 14 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| GK B | Lao ra phá bằng chân ra biên hoặc chuyền cho CB (ngoài vòng cấm không dùng tay) | nước rút | Thường ~70 % phá ra biên / lên trên; ~25 % chuyền cho CB; hiếm ~5 % khống chế dẫn bóng |
| ST A | Đuổi, ép GK | nước rút | — |
| CB B | Quay về, sẵn sàng nhận hoặc che khung thành | nước rút | — |

**Kết quả kỳ vọng:** GK phá / chuyền thành công ~75 %; ST tới trước ~15 %; GK ra hụt, khung thành trống ~10 %.

**Sai nếu thấy:** GK bắt bóng bằng tay ngoài vòng cấm; GK đứng chờ trong vòng cấm để ST tới trước; GK cố dẫn bóng khi ST đang lao tới 3 m.

**Mã liên quan:** G5, K11, C1.

#### GK-5 Chọc khe chéo, tiền đạo tới trước: không lao ra liều

**Bối cảnh:** ST A nhận đường chọc khe chéo, sẽ khống chế ở cách gôn B 14 m, lệch trái 12 m, quay mặt khung thành. GK B đang ở giữa khung thành, cách vạch 4 m. CB B đuổi sau ST 3 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| GK B | Dịch về phía cột gần, tiến ra 2–3 m thu hẹp góc, dừng lại đứng vững trước khi ST sút | chạy nhẹ → đứng | Thường ~75 % thu hẹp và đứng; ~25 % lao ra cản khi ST khống chế lỗi |
| ST A | Sút góc xa hoặc chuyền ngang cho người tới | — | — |
| CB B | Đuổi, chặn đường chuyền ngang | nước rút | — |

**Kết quả kỳ vọng:** Bàn ~25 %; GK cứu ~45 %; chệch / chuyền ngang bị cắt ~30 %.

**Sai nếu thấy:** GK lao ra xoạc khi ST khống chế tốt (dễ bị qua người hoặc phạm lỗi penalty); GK đứng giữa khung thành để lộ cột gần.

**Mã liên quan:** G6, S3, D5.

#### GK-6 Sút xa từ 28 m

**Bối cảnh:** CM A sút từ cách gôn B 28 m, lệch phải 6 m; bóng cong về góc trái, cao 1.5 m. GK B đứng cách vạch 2 m, lệch nhẹ về cột gần. ST, LW A ở 12–16 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| GK B | Đổ người; bắt dính khi bóng gần người, đẩy ra ngoài cột / qua xà khi bóng vào góc | — | Không đẩy bóng vào trung lộ trừ khi buộc phải |
| ST, LW A | Theo cú sút, ập vào chờ bóng bật ra | nước rút | — |
| Hậu vệ B | Quay người theo, sẵn sàng phá bóng bật ra | nước rút | — |

**Kết quả kỳ vọng:** Vào ~8 %; GK bắt ~40 %; đẩy ra biên / phạt góc ~45 %; đẩy ra trước mặt ~7 % (xem LB-2).

**Sai nếu thấy:** GK không di chuyển; GK luôn đẩy bóng ra trước mặt; không người A nào theo cú sút.

**Mã liên quan:** S14, S15, S16, S17.

#### GK-7 GK ôm bóng khi đội đang dẫn cuối trận

**Bối cảnh:** A dẫn 1-0, phút 87. GK A vừa bắt dính quả tạt. B dồn 7 người lên phần sân A; cầu thủ A đã về sau bóng.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| GK A | Ôm bóng 4–6 s (không quá 6 s), chờ đội hình ổn định, rồi lăn cho CB hoặc đá dài ra hành lang, xa khung thành | đi bộ | Thường ~55 % đá dài ra biên / góc xa; ~40 % lăn cho CB; hiếm ~5 % ném nhanh phản công khi có 2v1 rõ |
| CB A | Tách ra, nhận nếu không bị ép | chạy nhẹ | — |
| W, ST A | Đứng ở hành lang làm điểm nhận bóng dài | chạy nhẹ | — |
| ST B | Đứng gần, không cản GK | chạy nhẹ | — |

**Kết quả kỳ vọng:** A làm trận đấu chậm lại, bóng ra xa khung thành nhà (~80 %).

**Sai nếu thấy:** GK ôm bóng quá 6 s; GK đá vào trung lộ nơi có 3 người B; GK ném nhanh cho CB đang bị kèm.

**Mã liên quan:** G1, G3, C6, logic.md 7.5 (protect_lead).

#### GK-8 Sau pha cứu thua, bóng bị tạt lại ngay

**Bối cảnh:** GK B đẩy cú sút ra biên phải (S15). RW A lấy được bóng ở cách gôn B 10 m, lệch phải 20 m, và tạt ngay trong 1.5 s. GK B vừa đổ người ở cột trái.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| GK B | Bật dậy sau ~0.7 s, về giữa khung thành, lệch cột gần | nước rút | — |
| Hậu vệ B | Một người lùi về vạch vôi che khung thành khi GK chưa về | nước rút | — |
| ST, LW A | Ập vào cột gần và cột xa | nước rút | — |

**Kết quả kỳ vọng:** GK về kịp ~60 %; A đánh đầu vào khung thành khi GK chưa ổn định ~25 % (bàn khoảng một nửa); B phá ~15 %.

**Sai nếu thấy:** GK đứng dậy và về vị trí ngay lập tức như chưa đổ người; không hậu vệ nào che vạch vôi khi GK còn nằm.

**Mã liên quan:** G7, S15, B3.

#### GK-9 GK đứng cao khi đội nhà tấn công: quét bóng phá dài

**Bối cảnh:** A đang tấn công, hàng thủ A ở cách gôn A 50 m. GK A đứng ở cách gôn A 20 m. B phá dài, bóng rơi ở cách gôn A 28 m, trung lộ. ST B đuổi, cách điểm rơi 10 m; GK A cách 8 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| GK A | Lao ra, đánh đầu hoặc đá bóng ra biên / chuyền cho CB (ngoài vòng cấm không dùng tay) | nước rút | Thường ~70 % quét; ~30 % lùi về nếu tính ra ST tới trước |
| CB A | Quay về, chạy song song ST B | nước rút | — |
| ST B | Đuổi; tới trước thì lốp hoặc dẫn qua GK | nước rút | — |

**Kết quả kỳ vọng:** GK quét được ~70 % (chuyền cho CB ~40 %, phá ra biên ~30 %); ST B tới trước ~20 % (cơ hội lốp vào khung thành trống); CB đuổi kịp ~10 %.

**Sai nếu thấy:** GK đứng trên vạch khi hàng thủ ở giữa sân (sau lưng trống 40 m); GK bắt bóng bằng tay ngoài vòng cấm; GK lao ra khi ST đã gần bóng hơn hẳn.

**Mã liên quan:** G5, X5, M5.

---

## 11. Bóng chết (SP)

#### SP-1 Phạt góc tấn công: tạt cột gần

**Bối cảnh:** Phạt góc cho A ở cánh trái. LW A (chân phải) đá xoáy vào trong. A (corners = 3): ST, 2 CB và RW trong vòng cấm; CAM ở rìa vòng cấm; RCM ra gần cột cờ làm phương án ngắn; LB, RB, DM ở lại (cách gôn A 50–60 m). B: 4 người kèm 4 người đánh đầu, 4 người phòng ngự khu vực (cột gần, giữa khu 5.5 m, khu cột gần, khu cột xa), 1 người ở rìa vòng cấm, ST B nhanh ở lại giữa sân.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| LW A (người đá) | Tạt mạnh vào khu cột gần, cách vạch 5–7 m | đứng | Thường ~60 % cột gần; ~25 % khu giữa / cột xa; ~15 % đá ngắn cho RCM |
| CB trái A (đánh đầu tốt nhất) | Từ chấm penalty chạy chéo vào cột gần, đánh đầu chạm nối hoặc đánh thẳng | nước rút khi bóng rời chân | — |
| ST A | Chạy vào khu 5.5 m chờ cú chạm nối | nước rút | — |
| CB phải A, RW A | Tấn công khu giữa và cột xa | nước rút | — |
| CAM A | Rìa vòng cấm, đón bóng phá ra | chạy nhẹ | — |
| LB, RB, DM A | Ở lại, bám ST B (2v1) | chạy nhẹ | — |
| Người kèm của B | Theo người, luôn đứng phía khung thành | nước rút | — |
| Người khu vực của B | Bước về phía điểm rơi | chạy nhẹ | — |

**Kết quả kỳ vọng:** Bóng vượt người đứng cột gần ~70 %. Người A chạm bóng trước ~30 % (khoảng 1/10 số lần chạm thành bàn, tức ~3 % mỗi quả phạt góc); B phá ~50 %; GK bắt / đấm ~20 %.

**Sai nếu thấy:** cả 10 người A vào vòng cấm khi không thua cuối trận; người kèm của B đứng sau lưng người đánh đầu (phía sân); cầu thủ dịch chuyển tức thời vào vị trí; người đá còn chờ lâu sau khi mọi người đã vào vị trí.

**Mã liên quan:** T3, A1, A3, A6, K8, logic.md 17.4.

#### SP-2 Phạt góc tấn công: tạt cột xa và khu giữa

**Bối cảnh:** Phạt góc cho A ở cánh phải. RW A (chân phải) đá xoáy ra ngoài, nhắm khu chấm penalty / cột xa (cách vạch 9–13 m). CB phải A (không chiến 85) xuất phát ở rìa vòng cấm. B xếp như SP-1.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| RW A (người đá) | Tạt vòng ra ngoài vào khu 10–12 m | đứng | Thường ~55 % khu giữa / cột xa; ~30 % cột gần; ~15 % ngắn |
| CB phải A | Chạy đà từ rìa vào điểm rơi, đánh đầu chúc xuống | nước rút | — |
| ST, CB trái A | Chạy cắt đường của người kèm, kéo người kèm khỏi CB phải | nước rút | — |
| CAM A | Rìa vòng cấm | chạy nhẹ | — |
| Người kèm CB phải A | Theo đường chạy, đứng phía khung thành | nước rút | — |
| GK B | Thường ở lại (bóng xa khung thành); ra nếu bóng rơi trong 6 m | — | — |

**Kết quả kỳ vọng:** CB phải A thắng không chiến ~35 % (đánh đầu trúng đích khoảng 40 %); B phá ~55 %; bóng trôi qua tất cả ~10 % (A5), cuộc đua ở phía bên kia.

**Sai nếu thấy:** người đánh đầu tốt nhất của A đứng yên ở điểm rơi từ trước (dễ bị kèm); GK B lao ra khu 12 m rồi hụt.

**Mã liên quan:** T3, A1, A5, K8, logic.md 17.4.

**Biến thể:**

| Thay đổi | Quyết định đổi thế nào |
|---|---|
| A thua 0-1 phút 90+ | GK A lên vòng cấm; 7–8 người vào; chỉ 1–2 người ở lại |
| A dẫn 1-0 phút 88 | Đá ngắn và giữ bóng ở góc cờ (~50 %); chỉ 2–3 người vào vòng cấm |
| B mạnh hơn rõ về không chiến | Đá ngắn tăng lên ~40 % (SP-3) |

#### SP-3 Phạt góc đá ngắn

**Bối cảnh:** Phạt góc cho A ở cánh trái. B mạnh hơn về không chiến. LB A ra gần cột cờ cách 8 m; chỉ 1 người B (RW B) ra theo. Trong vòng cấm: 4 người A, 6 người B.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| LW A (người đá) | Đá ngắn cho LB, rồi chạy vào trong nhận lại (2v1) | chạy nhẹ | Thường ~65 % ngắn khi có 2v1; ~35 % tạt thẳng |
| LB A | Chuyền trả LW đang chạy vào, hoặc dẫn vào góc vòng cấm tạt từ góc tốt hơn | chạy nhẹ | ~40 % trả lại; ~35 % tạt / căng ngược; ~25 % chuyền về CAM |
| CAM A | Rìa vòng cấm lệch trái, làm đường căng ngược | chạy nhẹ | — |
| RW B | Chặn đường tạt; người thứ hai của B ra hỗ trợ | nước rút | — |
| Hàng thủ B | Dâng ra 5–6 m khi bóng ra xa cột cờ (đẩy A ra khỏi khu 5.5 m) | chạy nhẹ | — |

**Kết quả kỳ vọng:** A tạo được quả tạt / căng ngược từ góc tốt hơn ~50 %; luân chuyển ra ngoài giữ bóng ~30 %; mất bóng ~20 %.

**Sai nếu thấy:** đá ngắn khi B đã có 2 người ra chặn; B để A 2v0 ở góc cờ; người trong vòng cấm đứng yên chờ.

**Mã liên quan:** T3, K3, K8.

#### SP-4 Phòng ngự phạt góc và phản công

**Bối cảnh:** Phạt góc cho A ở cánh phải. B phòng ngự. A có 5 người trong vòng cấm. B có ST rất nhanh và LW.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| 4 CB / người cao của B | Kèm từng người đánh đầu, đứng phía khung thành, theo đường chạy | nước rút khi bóng bay | — |
| 4 người khu vực của B | Cột gần, giữa khu 5.5 m, khu cột gần, khu cột xa; bước về điểm rơi | chạy nhẹ | — |
| 1 người B ở rìa | Đón bóng phá ra, chặn cú sút xa | chạy nhẹ | — |
| ST B | Ở lại giữa sân, chờ phản công, đứng ngang hai người A ở lại | đi bộ → nước rút khi B có bóng | — |
| GK B | Ra bắt / đấm nếu bóng rơi trong khu 5.5 m | nước rút | — |
| Sau khi phá | Hàng thủ B dâng ra 10–15 m ngay; người có bóng tìm ST B | nước rút | — |

**Kết quả kỳ vọng:** B phá thành công ~60 %; trong đó khoảng 1/4 thành phản công (xem CTR-2); A đánh đầu ~25 %; GK bắt ~15 %.

**Sai nếu thấy:** người kèm đứng phía sân; cả 10 người B ở trong vòng cấm (không ai chờ phản công); hàng thủ B ở lại vạch 5.5 m sau khi bóng đã ra 25 m.

**Mã liên quan:** T3, A3, A4, A6, C10, logic.md 17.4.

#### SP-5 Đá phạt trực tiếp 20 m trung lộ

**Bối cảnh:** A được đá phạt cách gôn B 20 m, lệch trái 2 m. Người đá của A sút phạt 85. B dựng hàng rào 4 người cách bóng 9.15 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| Người đá A | Sút cong qua hàng rào vào góc GK không thấy rõ | đứng → chạy đà | Thường ~80 % sút (F1 × F8); ~10 % chuyền ngắn; hiếm ~10 % treo |
| Người A thứ hai | Đứng cách bóng 8–12 m, lệch về trung lộ: phương án chuyền ngắn | đứng | — |
| 3 người A | Đứng ngang hàng thủ B (11–14 m), lao vào khi bóng rời chân | nước rút | — |
| 2–3 người A | Ở lại phía sau | chạy nhẹ | — |
| Hàng rào B (4) | Che góc gần; nhảy lên khi người đá chạm bóng | đứng | — |
| GK B | Đứng lệch về phía không bị hàng rào che, nhìn thấy bóng | đứng | — |
| Hậu vệ B | Kèm 3 người chờ đá bồi | chạy nhẹ | — |

**Kết quả kỳ vọng:** Trong các cú sút: bàn ~10 %; trúng hàng rào bật ra ~30 % (xem SP-15); GK cứu ~35 %; chệch ~25 %.

**Sai nếu thấy:** hàng rào đứng gần hơn 9.15 m; GK đứng sau hàng rào ở góc bị che; không người A nào chờ bóng bật ra.

**Mã liên quan:** T4, F1, F8, logic.md 17.1, 25.13.

**Biến thể:**

| Thay đổi | Quyết định đổi thế nào |
|---|---|
| Người đá sút kém (< 65) | Sút giảm còn ~50 %; ngắn và treo tăng |
| Cách gôn 30 m | Treo ~45 %, ngắn ~33 %, sút ~22 % (F3) |
| A đang dẫn, phút 85 | Ngắn tăng (~25 %), sút giảm (F14) |

#### SP-6 Đá phạt 24 m lệch hẳn sang trái: treo là chính

**Bối cảnh:** A được đá phạt cách gôn B 24 m, lệch trái 20 m (ngoài góc vòng cấm). Người đá chân phải, sút 80, chuyền dài 82. CB A không chiến tốt hơn CB tốt nhất của B. B dựng hàng rào 3–4 người; một người A đứng cách bóng 8–12 m, lệch vào trung lộ.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| Người đá A | Treo xoáy vào trong, vào khoảng giữa hàng thủ và GK (cột gần / chấm penalty / cột xa) | đứng → chạy đà | Thường ~60 % treo (F7, F10, F11); ~30 % chuyền ngắn; hiếm ~10 % sút (góc hẹp) |
| CB A, ST A | Đứng ngang hàng thủ B, chạy vào khi bóng rời chân | nước rút | — |
| Người A đứng gần | Nhận chuyền ngắn, triển khai như bóng sống hoặc tạt từ góc tốt hơn | chạy nhẹ | — |
| Hàng thủ B | Đứng ngang 16–18 m giữ vạch việt vị, lùi theo bóng | chạy nhẹ (lùi) | — |
| GK B | Đứng giữa khung thành, nhích về cột gần; ra nếu bóng rơi trong 6 m | đứng | — |

**Kết quả kỳ vọng:** Nếu treo: người A chạm bóng trước ~30 %, việt vị ~10 %, B phá / GK bắt ~60 %. Nếu chuyền ngắn: A giữ bóng gần như chắc chắn.

**Sai nếu thấy:** người đá sút từ góc hẹp như từ trung lộ; bóng treo luôn rơi vào cùng một điểm; hàng thủ B lùi sâu vào khu 5.5 m (dễ bị đánh đầu sát khung thành).

**Mã liên quan:** T4, T5, F2, F7, F10, F11, A1, P1, logic.md 25.13.

**Biến thể:**

| Thay đổi | Quyết định đổi thế nào |
|---|---|
| Cùng 24 m nhưng lệch trái 8 m (trung lộ) | Sút ~55 %, treo ~25 %, ngắn ~20 % (F2) |
| B thắng không chiến rõ | Treo giảm (F11 × 0.7), ngắn tăng |
| A thua, phút 85 | Treo và sút tăng, ngắn giảm (F13) |

#### SP-7 Đá phạt xa 40 m bên phải: treo vào vòng cấm

**Bối cảnh:** A được đá phạt cách gôn B 40 m, lệch phải 20 m. B không dựng hàng rào (hoặc 1 người); hàng thủ B đứng ngang cách gôn B 18 m. 5 người A đứng ngang vạch.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| Người đá A | Treo vào khoảng giữa hàng thủ và GK (cách gôn 8–11 m) | đứng → chạy đà | Thường ~60 % treo (F5, F7); ~40 % chuyền ngắn rồi tấn công vị trí; không sút |
| 5 người A | Đứng ngang vạch, chạy vào đúng lúc bóng rời chân | nước rút | — |
| Hàng thủ B | Lùi theo bóng, giữ một vạch; có thể bước lên 2 m trước khi đá để bẫy việt vị | chạy nhẹ | — |
| GK B | Ra nếu bóng rơi trong 6 m | — | — |

**Kết quả kỳ vọng:** Người A chạm bóng trước ~30 %; việt vị ~15 %; B phá / GK bắt ~55 %.

**Sai nếu thấy:** người A chạy vào trước khi bóng rời chân (việt vị); hàng thủ B đứng sâu sát vạch vôi.

**Mã liên quan:** T5, F5, F7, A1, A3, P1.

#### SP-8 Đá phạt nhanh ở phần sân nhà

**Bối cảnh:** CM A bị phạm lỗi ở cách gôn A 30 m. B chưa về vị trí, 3 người B còn ở gần bóng. LB A trống cách 10 m; DM A cách 12 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| Người gần bóng nhất của A | Đá nhanh cho người trống trong 12 m | đứng (≤ 1 s) | Thường ~65 % đá nhanh; ~20 % để CB / GK đá dài; ~15 % chờ dàn xếp (khi đang dẫn) |
| LB, DM A | Mở góc nhận | chạy nhẹ | — |
| Người B gần bóng | Lùi ra 9.15 m, không đứng chắn bóng | chạy nhẹ | — |

**Kết quả kỳ vọng:** A khởi động lại trong 1–3 s và giữ bóng (~80 %).

**Sai nếu thấy:** A dàn xếp hàng rào và xếp người như đá phạt gần vòng cấm; người B đứng ngay trước bóng không lùi.

**Mã liên quan:** T8, F6, logic.md 17.1 (đá nhanh).

#### SP-9 Ném biên ở sân nhà dưới áp lực

**Bối cảnh:** Ném biên cho A ở biên trái, cách gôn A 20 m. B pressing: 3 người B gần bóng. LB A ném; CB trái, LCM, LW A ở gần.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| LB A (ném) | Ném cho người trống có thể quay mặt hoặc trả ngay; ném dọc biên cho LW khi không ai trống | đứng | Thường ~50 % ngắn cho CB / LCM; ~40 % dọc biên cho LW; hiếm ~10 % ném về GK (không bắt bằng tay) |
| CB trái A | Lùi chéo nhận, chuyền tiếp về GK / CB kia | chạy nhẹ | — |
| LCM A | Chạy lại gần rồi quay ra (tách người kèm) | chạy nhẹ | — |
| LW A | Chạy dọc biên tranh bóng | nước rút | — |
| 3 người B | Kèm sát 3 người nhận | chạy nhẹ | — |

**Kết quả kỳ vọng:** A giữ bóng ~60 %; tranh chấp ở biên ~30 %; mất bóng ~10 %.

**Sai nếu thấy:** ném vào trung lộ trước khung thành nhà; 8 người tụ quanh quả ném; người nhận đứng yên chờ.

**Mã liên quan:** T1, U13, 25.12 (không dịch chuyển > 12 đv khi ném biên).

#### SP-10 Ném biên ở giữa sân

**Bối cảnh:** Ném biên cho A ở biên phải, giữa sân. RB A ném. RW A, RCM A, ST A ở gần; LB B, LW B, CM B kèm.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| RB A (ném) | Ném vào chân người vừa tách người; ném dọc biên cho người chạy sau | đứng | Thường ~60 % ngắn vào chân; ~30 % dọc biên; ~10 % về CB |
| RCM A | Chạy lại gần để nhận | chạy nhẹ → nước rút ngắn | — |
| RW A | Chạy dọc biên vào khoảng trống | nước rút | — |
| ST A | Lùi về hành lang trong làm điểm nhận thứ ba | chạy nhẹ | — |
| Người khác của A | Giữ đội hình | chạy nhẹ | — |

**Kết quả kỳ vọng:** A giữ bóng ~75 %.

**Sai nếu thấy:** người nhận đứng yên chờ; mọi người chạy dồn về phía người ném.

**Mã liên quan:** T1, M1, M2.

#### SP-11 Ném biên ngắn ở 1/3 cuối

**Bối cảnh:** Ném biên cho A ở biên trái, cách gôn B 20 m. LB A ném; LW, LCM, ST A ở gần, bị kèm sát.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| LB A (ném) | Ném ngắn cho LW rồi vào sân nhận lại; hoặc ném vào ST quay lưng để nhả | đứng → nước rút | Thường ~55 % ngắn cho LW; ~30 % cho ST; ~15 % dọc biên |
| LW A | Nhận, trả LB, hoặc xoay người tạt | chạy nhẹ | — |
| ST A | Lùi về nhận ném, nhả bóng (H1) | chạy nhẹ | — |
| Người A trong vòng cấm | Vào các điểm tạt | nước rút | — |

**Kết quả kỳ vọng:** Quả tạt hoặc cú sút trong 5 s ~30 %; giữ bóng ~40 %; mất bóng ~30 %.

**Sai nếu thấy:** LB ném rồi đứng ngoài sân; tất cả người A dồn về biên.

**Mã liên quan:** T1, H1, K3.

#### SP-12 Ném biên dài vào vòng cấm

**Bối cảnh:** Ném biên cho A ở biên phải, cách gôn B 12 m. RB A ném dài tốt. A xếp như phạt góc: CB A ở cột gần để chạm nối, ST và CB kia ở khu 5.5 m, RW ở cột xa. B kèm người.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| RB A (ném) | Ném dài vào khu 5.5 m, cột gần | đứng | Thường ~60 % ném dài; ~40 % ném ngắn |
| CB A cột gần | Chạm nối về sau | nước rút | — |
| ST, CB kia A | Ập vào khu 5.5 m | nước rút | — |
| GK B | Ra bắt khi bóng rơi trong khu 5.5 m | nước rút | — |
| Hậu vệ B | Kèm, đánh đầu phá ra biên | nước rút | — |

**Kết quả kỳ vọng:** Chạm nối / đánh đầu ~25 %; B phá ~60 %; GK bắt ~15 %.

**Sai nếu thấy:** bóng ném dài từ giữa sân (sai vị trí); không ai ở cột gần; GK đứng yên khi bóng rơi trong khu 5.5 m.

**Mã liên quan:** T1, A1, A3, A6, G4.

#### SP-13 Penalty và bóng bật ra

**Bối cảnh:** Penalty cho A. ST A (sút 85) đá. GK B trên vạch. Mọi người khác đứng ngoài vòng cấm và vòng cung, sau vạch chờ.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| ST A | Sút vào 1 trong 4 điểm nhắm | đứng → chạy đà | — |
| GK B | Đổ người theo phán đoán | — | — |
| Người A chờ | Lao vào khi bóng rời chân | nước rút | — |
| Người B chờ | Lao vào khi bóng rời chân, ưu tiên che khung thành | nước rút | — |

**Kết quả kỳ vọng:** Bàn ~75 %; GK cứu ~15 % (bắt dính ~5 %, đẩy ra ~10 % thành cuộc đua đá bồi như LB-2); trượt / trúng cột ~10 %.

**Sai nếu thấy:** người chờ vào vòng cấm trước khi bóng rời chân; bóng đẩy ra mà không ai chạy; cầu thủ dịch chuyển tức thời ra ngoài vòng cấm khi xếp người.

**Mã liên quan:** T6, S17, B1, B3, logic.md 17.2.

#### SP-14 Việt vị rồi đá phạt nhanh

**Bối cảnh:** ST B vừa bị thổi việt vị. A được đá phạt gián tiếp ở cách gôn A 30 m. 4 cầu thủ tấn công của B còn ở phần sân A, đang quay về; hàng thủ B dâng cao ở giữa sân.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CB A (gần bóng) | Đá nhanh cho FB / DM trống; dài vào khoảng trống sau hàng thủ B khi W A đang chạy | đứng (≤ 1–2 s) | Thường ~75 % ngắn nhanh; ~15 % dài; ~10 % chờ |
| FB, DM A | Mở góc | chạy nhẹ | — |
| W A | Chạy vào khoảng trống sau hàng thủ B | nước rút | — |
| ST B | Lùi xa khỏi bóng, không cản | chạy nhẹ | — |

**Kết quả kỳ vọng:** A khởi động lại trong 1–3 s (~70 %); có cơ hội phản công khi B chưa về (~20 %).

**Sai nếu thấy:** A dàn xếp chậm như đá phạt gần vòng cấm; ST B đứng ngay trước bóng; đội hình A nhảy tức thời về vị trí.

**Mã liên quan:** T8, F6, F15, P1, L1. Lưu ý: logic.md 25.13 (F15) hiện chỉ cho chuyền ngắn ở đá phạt gián tiếp; phương án dài ~15 % ở đây là đề xuất để thực tế hơn.

#### SP-15 Đá phạt trúng hàng rào bật ra

**Bối cảnh:** Cú đá phạt từ 20 m (như SP-5) trúng hàng rào; bóng bật ngược ra 8 m, tới cách gôn B 27 m, trung lộ. Người đá A cách bóng 6 m; CM A ở rìa cách 5 m; DM B cách 7 m; các người trong hàng rào quay lưng về bóng.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CM A | Tới bóng, sút lại một chạm nếu thuận; không thì giữ và chuyền | nước rút | ~35 % sút lại; ~65 % giữ bóng |
| Người đá A | Người thứ hai | nước rút | — |
| Hàng rào B | Quay người, 1–2 người lao ra bóng | nước rút | — |
| DM B | Tới bóng | nước rút | — |
| ST B | Sẵn sàng phản công nếu B có bóng | nước rút | — |

**Kết quả kỳ vọng:** A lấy lại ~50 % (sút lại ~25 %); B lấy ~50 %, phản công nếu A dồn nhiều người.

**Sai nếu thấy:** người trong hàng rào có bóng ngay lập tức (hàng rào "giữ" bóng); mọi người đứng nhìn bóng.

**Mã liên quan:** T4, B1, B2, S11.

---

## 12. Bối cảnh trận đấu (CTX)

Các tình huống ở đây dùng lại một vị trí bóng quen thuộc để thấy **tỉ số, phút, thẻ, thể lực và chiến thuật** đổi quyết định thế nào.

#### CTX-1 Dẫn 1-0 phút 85: giữ bóng ở góc cờ

**Bối cảnh:** A dẫn 1-0, phút 85 (protect_lead). RW A có bóng ở biên phải, cách gôn B 25 m. Trong vòng cấm B chỉ có ST A với 4 hậu vệ B. B dồn người, LB B áp sát RW.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| RW A | Dẫn bóng về góc cờ, che bóng, câu ném biên / phạt góc | chạy nhẹ | Thường ~55 % giữ ở góc cờ; ~25 % trả về RB / CM; hiếm ~10 % tạt; ~10 % cắt vào sút |
| RB A | Không chồng biên; đứng sau làm đường về | chạy nhẹ | — |
| CM, DM A | Ở trước hàng thủ, ít người lên | chạy nhẹ | — |
| ST A | Giữ CB, không vào vòng cấm một mình chờ tạt | chạy nhẹ | — |
| CB A | Lùi thấp hơn bình thường, không dâng quá giữa sân | chạy nhẹ | — |
| LB B | Ép RW, tránh phạm lỗi tạo phạt góc | nước rút | — |

**Kết quả kỳ vọng:** A giữ bóng ở góc 2–4 nhịp rồi được ném biên / phạt góc hoặc mất bóng ra biên (~70 %). B cướp được và tấn công với 6–7 người ~30 %.

**Sai nếu thấy:** FB A chồng biên và 5 người A vào vòng cấm như đang thua; A phá bóng mọi lúc dù không bị ép; GK A câu giờ quá 6 s.

**Mã liên quan:** C6, V3, R8, M5, logic.md 7.5 (protect_lead).

**Biến thể:**

| Thay đổi | Quyết định đổi thế nào |
|---|---|
| Bóng ở CB A cách gôn A 30 m, bị ép | Ngưỡng phá bóng thấp hơn (C6): phá ra biên ~50 % |
| A dẫn 2-0 | Giữ bóng ít căng thẳng hơn; vẫn tấn công khi có 2v1 rõ |
| Phút 60 thay vì 85 | Như tình huống bình thường, chỉ giảm nhẹ độ mạo hiểm |

#### CTX-2 Thua 0-1 phút 85: dồn người

**Bối cảnh:** A thua 0-1, phút 85 (chase_game gần all_out). CB A có bóng ở giữa sân. B 5-4-1 khối thấp, hàng thủ cách gôn B 14 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CB A | Đưa bóng ra biên nhanh hoặc treo thẳng vào vòng cấm | chạy nhẹ | ~45 % ra FB / W; ~35 % treo dài vào vòng cấm (L4); ~20 % cho CM |
| FB A (hai bên) | Dâng ngang tiền đạo, tạt sớm | nước rút | — |
| CM, CAM A | Vào vòng cấm / rìa vòng cấm (5–6 người trong và quanh vòng cấm) | nước rút | — |
| DM A | Lên rìa 25 m, sẵn sàng sút xa | chạy nhẹ | — |
| CB A còn lại | Ở giữa sân, bám ST B (1v1) | chạy nhẹ | — |
| GK A | Đứng cao 25–30 m | chạy nhẹ | — |

**Kết quả kỳ vọng:** Số quả tạt và cú sút từ rìa mỗi lần vào 1/3 cuối tăng rõ so với lúc 0-0. B phản công 1v1 / 2v1 khi cướp được (~25 % số lần A mất bóng).

**Sai nếu thấy:** A vẫn luân chuyển 10 đường chuyền ngang ở phần sân mình; chỉ 2 người A trong vòng cấm; GK A đứng trên vạch khi hàng thủ ở giữa sân.

**Mã liên quan:** L4, K7, M4, logic.md 7.5 (chase_game, all_out_attack).

#### CTX-3 Hoà phút 90

**Bối cảnh:** 1-1, phút 90. CM A có bóng ở giữa sân. B cũng muốn thắng, đội hình B hơi dâng.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CM A | Đưa bóng lên nhanh hơn bình thường nhưng không phất liều | chạy nhẹ | ~50 % chuyền tiến; ~30 % luân chuyển; ~20 % chuyền dài cho W chạy |
| FB A | Một FB dâng, FB kia ở lại | chạy nhẹ / nước rút | — |
| CB, DM A | Ở lại, bám ST B | chạy nhẹ | — |
| ST, W A | Chạy sau lưng hàng thủ B nhiều hơn | nước rút | — |

**Kết quả kỳ vọng:** Hai đội đẩy cao nhẹ; trận mở hơn, nhiều tình huống chuyển trạng thái. A vẫn giữ 3 người phía sau.

**Sai nếu thấy:** A đá như đang thua (cả hai FB và DM dâng hết); hoặc A đá như đang dẫn (giữ bóng ở phần sân nhà).

**Mã liên quan:** logic.md 7.5 (hoà muộn), M5, X5.

#### CTX-4 Đội A còn 10 người (CB bị thẻ đỏ)

**Bối cảnh:** Phút 35, CB trái A bị thẻ đỏ, 0-0. DM A lùi vào làm CB. A còn: GK, LB, CB, DM (làm CB), RB, CM, CAM, LW, RW, ST. A có bóng ở CB phải, cách gôn A 35 m. B 4-3-3 khối giữa.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CB phải A | Chuyền an toàn, giữ bóng lâu hơn; chuyền dài khi không có đường ngắn | chạy nhẹ | ~60 % ngắn an toàn; ~25 % dài; ~15 % dẫn |
| CM A | Làm mỏ neo thay DM, không dâng quá bóng | chạy nhẹ | — |
| CAM A | Lùi sâu hơn, nối CM với ST | chạy nhẹ | — |
| LW, RW A | Khi mất bóng thì lùi về ngang hàng tiền vệ (thành 4-4-1) | nước rút | — |
| FB A | Ít dâng; chỉ một FB lên khi chắc ăn | chạy nhẹ | — |

**Kết quả kỳ vọng:** A ít người tấn công hơn (3–4 người), dựa vào phản công; khối phòng ngự thấp hơn và gọn hơn; pressing giảm.

**Sai nếu thấy:** A vẫn dâng hai FB và giữ pressing cao như đủ người; vị trí CB bị đuổi bỏ trống không ai lấp; cầu thủ bị thẻ đỏ vẫn ở trên sân.

**Mã liên quan:** logic.md 16.2 (thẻ đỏ, vá đội hình), 7.5 (playerDeficit), R20.

#### CTX-5 Đội B còn 10 người: A áp đảo

**Bối cảnh:** Phút 60, 0-0, B còn 10 người (thiếu một CM), lùi về 4-4-1. A có bóng ở DM, trung lộ, cách gôn B 45 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| DM A | Luân chuyển, đổi cánh sang phía B thiếu người | chạy nhẹ | ~50 % đổi cánh; ~35 % ngắn; ~15 % vào CAM |
| FB A (hai bên) | Dâng cao cùng lúc | chạy nhẹ | — |
| CB A | Đứng ở giữa sân, cả hai | chạy nhẹ | — |
| CAM A | Đứng khe giữa hai tuyến nơi B thiếu người | chạy nhẹ | — |
| Khối B | Lùi thấp, thu hẹp, bỏ cánh | chạy nhẹ | — |

**Kết quả kỳ vọng:** A kiểm soát bóng phần lớn thời gian; B dựa vào phản công qua ST.

**Sai nếu thấy:** A vội vàng phất dài dù có thời gian; khối B vẫn pressing cao như đủ người.

**Mã liên quan:** K2, K7, N32, logic.md 7.5 (playerDeficit).

#### CTX-6 Cầu thủ cạn thể lực

**Bối cảnh:** Phút 80, LW A còn 30 % thể lực (không có thay người). A vừa mất bóng ở 1/3 cuối; RB B dẫn bóng lên ở cánh trái của A.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| LW A | Lùi về nhưng chậm hơn rõ; không phản pressing | chạy nhẹ (nước rút ngắn khi rất cần) | — |
| LB A | Không dâng chồng biên lần tới; ở lại vì LW không về kịp | chạy nhẹ | — |
| LCM A | Dịch sang che khoảng trống LW để lại | nước rút | — |
| RB B | Khai thác cánh trái của A | chạy nhẹ | — |

**Kết quả kỳ vọng:** Tốc độ tối đa của LW giảm; số lần nước rút ít hơn; đồng đội bù đắp. Cánh trái A bị khai thác nhiều hơn.

**Sai nếu thấy:** LW mệt vẫn nước rút như phút 10; hoặc LW đứng yên hoàn toàn; đồng đội không bù chỗ.

**Mã liên quan:** logic.md 18 (thể lực), R19.

#### CTX-7 Đối thủ có tiền đạo rất nhanh: hàng thủ lùi thấp hơn

**Bối cảnh:** CM B có bóng ở giữa sân. ST B (tốc độ 95) đứng ngang hàng thủ A. A thường đá với hàng thủ cách gôn A 35 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| Hàng thủ A | Lùi về cách gôn A 25–28 m, chừa ít khoảng trống sau lưng | chạy nhẹ (lùi) | — |
| CB A gần ST B | Bám phía khung thành, cách 3–5 m; không bước lên bẫy việt vị khi CM B thoải mái | chạy nhẹ | — |
| DM A | Ép CM B, chắn đường chuyền vào ST | nước rút | — |
| GK A | Đứng cao 12–15 m sẵn sàng quét | chạy nhẹ | — |

**Kết quả kỳ vọng:** ST B ít có bóng sau lưng hàng thủ; đổi lại B có nhiều khoảng trống ở giữa sân hơn.

**Sai nếu thấy:** A vẫn đứng hàng cao ở giữa sân và bị ST B thắng tốc độ liên tục; hàng thủ A lùi sâu tới khu 5.5 m.

**Mã liên quan:** X5, X6, X9, G5.

#### CTX-8 Cùng một quả phát bóng lên, B phòng ngự theo 3 chiến thuật

**Bối cảnh:** Phát bóng lên của A. A 4-3-3. Tình huống chuẩn: B chiến thuật cân bằng, khối giữa 4-3-3.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| ST B | Đứng giữa hai CB A ở cách gôn A 25 m, ép khi bóng tới CB | chạy nhẹ → nước rút | — |
| W B | Đứng ở hành lang trong, chặn đường ra FB | chạy nhẹ | — |
| Tiền vệ B | Ở cách gôn A 40–45 m, kèm vùng | chạy nhẹ | — |
| Hàng thủ B | Ở cách gôn B 30 m | chạy nhẹ | — |

**Kết quả kỳ vọng:** A thường đi ngắn (~70 %) và qua được tuyến đầu.

**Sai nếu thấy:** cả 3 chiến thuật cho ra cùng một hình dạng phòng ngự.

**Mã liên quan:** M10, M14, logic.md 7.2, 7.3.

**Biến thể:**

| Thay đổi | Quyết định đổi thế nào |
|---|---|
| B pressing cao (độ sâu 8–10) | Như DEF-1: 3 người ép, tiền vệ kèm người, hàng thủ ở giữa sân; A đá dài ~45 % |
| B "Xe buýt" (park_the_bus) | ST B ở giữa sân, cả đội ở 1/3 cuối của mình; A đi ngắn ~95 % |
| B "Dâng cao" (high_line) | Hàng thủ ở giữa sân; A tìm đường dài cho W / ST chạy (L1) nhiều hơn |

#### CTX-9 Cùng một vị trí bóng, A tấn công theo 3 lối chơi

**Bối cảnh:** CB phải A có bóng ở cách gôn A 30 m, không bị ép. B khối giữa. Tình huống chuẩn: A cân bằng.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CB phải A | Ngắn cho DM / RB, hoặc dẫn lên | chạy nhẹ | ~70 % ngắn; ~20 % dẫn; ~10 % dài |
| FB A | Dâng vừa phải | chạy nhẹ | — |
| ST, W A | Một người chạy sau, một người lùi nhận | chạy nhẹ / nước rút | — |

**Kết quả kỳ vọng:** Bóng lên Z2 qua chuyền ngắn.

**Sai nếu thấy:** ba lối chơi cho cùng một tỉ lệ chuyền dài.

**Mã liên quan:** L3, U3, logic.md 7.2, 7.3.

**Biến thể:**

| Thay đổi | Quyết định đổi thế nào |
|---|---|
| A kiểm soát bóng (short_passing) | ~85 % ngắn; FB bó vào trong (MID-8); chờ khối B dịch |
| A long_ball | ~40 % dài vào ST / khe biên; tiền vệ dâng để tranh bóng hai |
| A phản công (counter_attack) | Khi vừa cướp bóng thì chuyền thẳng / dài ngay; khi đã ổn định thì ngắn, nhịp chậm, khối lùi |

#### CTX-10 Thua 0-2 phút 65: dồn toàn lực

**Bối cảnh:** A thua 0-2, phút 65 (all_out_attack). A có bóng ở CAM, cách gôn B 30 m. B lùi thấp, để ST và một W ở giữa sân.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CAM A | Sút khi có khe, chọc khe nhiều hơn | chạy nhẹ | ~35 % chọc / chuyền quyết định; ~25 % sút; ~40 % luân chuyển |
| FB A | Cả hai dâng | nước rút | — |
| CB A | Đứng ở giữa sân, 2v2 với ST và W B | chạy nhẹ | — |
| DM A | Rìa vòng cấm 25 m | chạy nhẹ | — |

**Kết quả kỳ vọng:** Nhiều cú sút hơn mức bình thường; B có cơ hội phản công 2v2 rõ hơn.

**Sai nếu thấy:** A chơi chậm; hoặc A dâng cả CB vào vòng cấm khi chưa tới 10 phút cuối.

**Mã liên quan:** L4, K7, logic.md 7.5 (all_out_attack).

#### CTX-11 Dẫn 3-0 phút 70

**Bối cảnh:** A dẫn 3-0, phút 70. CM A có bóng ở giữa sân. B dồn lên.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CM A | Giữ nhịp, luân chuyển, không mạo hiểm | chạy nhẹ | ~75 % an toàn; ~15 % chuyền tiến; ~10 % dài |
| Đồng đội A | Di chuyển mở góc, ít nước rút | chạy nhẹ | — |
| Khối A khi mất bóng | Lùi về khối giữa, pressing ít | chạy nhẹ | — |

**Kết quả kỳ vọng:** A kiểm soát nhịp, ít nước rút để giữ sức; vẫn phản công khi B dâng quá cao.

**Sai nếu thấy:** A đứng yên chuyền cho nhau (không ai di chuyển); A vẫn pressing tầng cao như phút 5.

**Mã liên quan:** R8, V3, logic.md 7.5 (protect_lead).

#### CTX-12 Cầu thủ đã có thẻ vàng phải phòng ngự 1 đánh 1

**Bối cảnh:** CB A đã có thẻ vàng. ST B dẫn bóng ở trung lộ, cách gôn A 30 m, đối mặt CB A cách 4 m. CB còn lại của A cách 10 m.

| Vị trí | Quyết định | Tốc độ | Tỉ lệ / phương án khác |
|---|---|---|---|
| CB A (thẻ vàng) | Lùi, giữ khoảng cách, chỉ tắc đứng khi chắc chắn; không xoạc | chạy nhẹ (lùi) | Tắc ~15 % (thay vì ~25 %); phạm lỗi thấp hơn khoảng 30 % |
| CB A còn lại | Bọc lót gần hơn | chạy nhẹ | — |
| DM A | Lùi về kẹp | nước rút | — |

**Kết quả kỳ vọng:** CB A ít ra chân hơn; ST B có thêm thời gian để sút hoặc chuyền.

**Sai nếu thấy:** CB có thẻ vàng vẫn xoạc từ sau lưng; tỉ lệ phạm lỗi không đổi.

**Mã liên quan:** D5, logic.md 16.2 (thẻ vàng × 0.7).

---

## Dùng để kiểm tra

Mỗi mã (KO-1 … CTX-12) có thể trở thành một **scenario test** theo ba bước:

1. **Dựng (setup).** Đặt 22 cầu thủ theo **Bối cảnh**: toạ độ (quy từ "cách gôn … m, lệch … m"), người cầm bóng, chiến thuật, tỉ số, phút, thể lực, thẻ. Những người không được nhắc đặt theo đội hình mặc định đã dịch theo bóng.
2. **Chạy vài nhịp.** Chạy 2–6 giây mô phỏng (khoảng 5–15 tick), nhiều lần với seed khác nhau (ví dụ 50–200 lần) vì quyết định là xu hướng.
3. **So sánh.**
   - Với **Kết quả kỳ vọng**: tần suất mỗi kết cục nằm gần tỉ lệ thô đã ghi (sai lệch ±15 điểm % là chấp nhận được).
   - Với **Tỉ lệ / phương án khác** trong bảng: tần suất quyết định của từng vị trí.
   - Với **Sai nếu thấy**: không được xảy ra, hoặc chỉ cực hiếm (dưới 2 % số lần chạy). Đây là phần nên kiểm tra chặt nhất.
   - Với cột **Tốc độ**: người được ghi "nước rút" phải đạt tốc độ cao; người được ghi "chạy nhẹ" không đứng yên.

Bảng **Biến thể** cho thêm các test con: đổi đúng một yếu tố và kiểm tra quyết định dịch đúng hướng (ví dụ CTX-8: pressing cao phải làm tỉ lệ đá dài của A tăng so với khối giữa).
