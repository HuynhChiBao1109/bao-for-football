<!--
  MẪU (SAMPLE) – chế độ Story (logic.md 1.8).
  Server chỉ dùng file này khi story.md chưa có chương hợp lệ nào.
  Đây không phải câu chuyện thật của game: thay bằng câu chuyện của bạn trong story.md.

  ĐỊNH DẠNG
  # Chương N: Tên chương              ← mỗi chương một dòng "#"
  ## Màn M: Tên màn                    ← mỗi màn một dòng "##" (một trận)
  ```man                               ← khối thiết lập của màn, các dòng "khoá: giá trị"
  doi_thu: tu_sinh                     ← tu_sinh, hoặc "tour <quốc gia> <số đội>" (vd: tour vietnam 3)
  ten_doi: Red Star Academy            ← (tu_sinh) tên đội
  quoc_gia: vietnam                    ← (tu_sinh) tên cầu thủ theo nước: vietnam, thailand, japan,
                                          south-korea, netherlands, portugal, germany, brazil
  suc_manh: 58                         ← (tu_sinh) 30–99, mức chỉ số trung bình
  so_do: 4-3-3                         ← (tu_sinh) 4-4-2, 4-3-3, 3-5-2, 3-4-3, 4-5-1, 5-4-1
  ngoi_sao: Loki                       ← (tu_sinh) cầu thủ trong bảng players đá cho đối thủ, cách nhau dấu phẩy
  ket_qua: thang                       ← thang (mặc định) | khong_thua
  cach_biet: 2                         ← thắng cách biệt ít nhất N bàn
  giu_sach_luoi: co                    ← không để thủng lưới
  ghi_ban_toi_thieu: 2                 ← đội bạn ghi ít nhất N bàn
  nguoi_ghi_ban: Loki                  ← cầu thủ của bạn phải ghi bàn
  nguoc_dong: co                       ← bị dẫn trước rồi vẫn thắng
  thuong: 1500000                      ← tiền thưởng lần đầu đạt (vd 1500000, 1.5tr)
  the: training_card_s                 ← thẻ huấn luyện thưởng thêm: training_card_s / _m / _l
  nhan_vat: Leo Baxter (ST)            ← (tu_sinh, tuỳ chọn) cầu thủ thường của đối thủ mang tên này, cách nhau dấu phẩy:
                                          không skill, sức mạnh như cả đội, không có thẻ giới thiệu
  chac_thang: co                       ← (tuỳ chọn) người chơi chắc chắn thắng trận này; ghi số 1–5 thì
                                          thắng cách biệt ít nhất chừng đó bàn
  can_cau_thu: Hao Steven              ← (tuỳ chọn) phải có cầu thủ này trong đội hình chính mới đá được
  can_nang_chi_so: co                  ← (tuỳ chọn) phải nâng chỉ số cho ít nhất một cầu thủ mới đá được
  cau_thu: Tiago Marlen                ← (tuỳ chọn) cầu thủ trong bảng players gia nhập đội lần đầu
                                          đạt mục tiêu (như một lượt gacha: kèm skill của cầu thủ;
                                          đã có phiên bản khác của cầu thủ đó thì bản mới vào danh sách
                                          chờ). Tên không có trong dữ liệu chỉ bị cảnh báo, màn vẫn chơi
  ma: tran-mo-man                      ← (tuỳ chọn) mã cố định của màn, giữ tiến độ khi đổi thứ tự
  ```
  ```sao                               ← (tuỳ chọn, tối đa 2 khối mỗi màn) ngôi sao viết riêng cho truyện;
                                          trong story.md chỉ màn cuối mỗi chương có ngôi sao
  ten: Leo Baxter                      ← bắt buộc
  vi_tri: ST                           ← GK, CB, LB, RB, LWB, RWB, CDM, CM, CAM, LM, RM, LW, RW, ST
  suc_manh: 73                         ← 30–99; bỏ trống = sức mạnh đội + 8
  skill: kaiser-shot                   ← (tuỳ chọn) shoot-thunder, dribble-magic, tank-tackle,
                                          lightning-dribble, kaiser-shot, eagle-eye, iron-grip, arc-cross,
                                          crescent-shot; vị trí không dùng được skill đó thì skill bị bỏ
                                          (có cảnh báo)
  gioi_thieu: Sát thủ vòng cấm.        ← hiện trên thẻ giới thiệu lúc giao bóng
  ```
                                       ← ngôi sao thay một cầu thủ tự sinh đúng vị trí (hoặc cùng tuyến)
                                          của đối thủ; dùng được cả với "doi_thu: tour ..."

  ### Mở đầu                           ← hội thoại trước trận
  ### Thắng                            ← hội thoại khi đạt mục tiêu
  ### Thua                             ← hội thoại khi chưa đạt

  HỘI THOẠI: trong 3 phần trên, mỗi dòng không trống là một lần bấm.
  [Cảnh: Sân đất, chiều muộn]          ← thẻ cảnh (chiếm cả bề ngang); ảnh nền tự chọn theo từ khoá
                                          của bối cảnh trong story/art/manifest.json
  **Ông Ted:** Hôm nay đá cho tử tế.   ← lời thoại: tên in đậm + dấu hai chấm (bắt buộc có dấu ":");
                                          tên có trong story/art/manifest.json thì hiện chân dung
  **Hannah (vui):** Thắng rồi!         ← cảm xúc trong ngoặc sau tên: bình thường, vui, cười, buồn,
                                          giận, ngạc nhiên, lo lắng, suy tư, mệt (không ghi = bình thường)
  Gió thổi bụi đỏ qua sân.             ← dòng thường là lời kể (in nghiêng, không tên)
  {doi_nha}                            ← được thay bằng tên đội của người chơi
  Văn bản viết kiểu cũ (đoạn văn thường) vẫn chạy: mỗi dòng là một đoạn lời kể.

  Màn viết sai sẽ bị bỏ qua và hiện trong danh sách lỗi ở Story popup.
-->

# Chương 1: Mẫu – Ngày đầu tiên

## Màn 1: Trận làm quen

```man
doi_thu: tu_sinh
ten_doi: Sample White Stars
quoc_gia: vietnam
suc_manh: 52
ket_qua: thang
thuong: 1000000
```

### Mở đầu
(MẪU) Một trận giao hữu nhẹ nhàng để làm quen đội hình. Chỉ cần thắng.

### Thắng
(MẪU) Khởi đầu suôn sẻ. Màn tiếp theo đã mở.

### Thua
(MẪU) Chưa thắng được. Chỉnh lại đội hình rồi đá lại.

## Màn 2: Giữ sạch lưới

```man
doi_thu: tour vietnam 2
ket_qua: thang
giu_sach_luoi: co
thuong: 1500000
```

### Mở đầu
(MẪU) Gặp lại một đội trong chuyến du đấu Việt Nam. Lần này phải thắng mà không để thủng lưới.

### Thắng
(MẪU) Hàng thủ chắc chắn. Đi tiếp.

### Thua
(MẪU) Hoặc chưa thắng, hoặc đã để thủng lưới. Đá lại.

## Màn 3: Đối thủ mạnh hơn

```man
doi_thu: tu_sinh
ten_doi: Sample Black Tigers
quoc_gia: japan
suc_manh: 60
so_do: 4-3-3
ket_qua: thang
ghi_ban_toi_thieu: 2
thuong: 2000000
the: training_card_s
```

```sao
ten: Sato Kenji
vi_tri: ST
suc_manh: 66
skill: kaiser-shot
gioi_thieu: (MẪU) Tiền đạo cắm của Black Tigers. Chỉ cần một nhịp sơ hở là bóng nằm trong lưới.
```

### Mở đầu
[Cảnh: (MẪU) Phòng thay đồ, 15 phút trước giờ bóng lăn]
**Trợ lý:** (MẪU) Đối thủ mạnh hơn mình, thầy ạ.
**Bạn:** (MẪU) Thì {doi_nha} phải thắng, và ghi ít nhất 2 bàn.
(MẪU) Cả phòng thay đồ im lặng.

### Thắng
(MẪU) Xong chương mẫu. Thêm thẻ huấn luyện Đồng vào kho.

### Thua
(MẪU) Chưa đạt mục tiêu. Đá lại khi đã sẵn sàng.
