<!--
  Chế độ Story (logic.md 1.8). Định dạng đầy đủ và ví dụ: story.sample.md.
  Tóm tắt:
    # Chương N: Tên chương
    ## Màn M: Tên màn                (một màn = một trận)
    ```man   … thiết lập trận (doi_thu, ten_doi, quoc_gia, suc_manh, so_do, mục tiêu, thuong, the, cau_thu, ma)
    ```sao   … ngôi sao của đối thủ (ten, vi_tri, suc_manh, skill, gioi_thieu), giới thiệu lúc vào trận
    ### Mở đầu / ### Thắng / ### Thua   – mỗi dòng là một lần bấm:
      [Cảnh: …]          thẻ cảnh (nơi chốn, thời gian)
      **Tên:** lời thoại  một câu thoại
      dòng thường         lời dẫn truyện
      {doi_nha}           thay bằng tên đội của người chơi
      {hlv}               thay bằng tên manager (tên người chơi đặt khi tạo đội; mặc định Huy)
    cau_thu: <tên>        cầu thủ đặc biệt gia nhập đội lần đầu đạt mục tiêu (S13)

  Cốt truyện: {hlv}, nhân viên văn phòng hai mươi tám tuổi, bỏ việc để làm huấn luyện viên.
  Anh là HLV trưởng và người tuyển trạch của {doi_nha}, một câu lạc bộ nhỏ ở thị trấn Đá Bạc,
  tỉnh Lam Giang. Anh không đá bóng: mọi trận đấu được kể từ đường biên, phòng thay đồ và
  những chuyến đi tìm cầu thủ.
  5 chương × 10 màn. Màn 10 mỗi chương thưởng một cầu thủ đặc biệt:
    Chương 1 Tiago Marlen · Chương 2 Dario Brask · Chương 3 Oren Kastell
    Chương 4 Caio Venturim · Chương 5 Isagi Yoichi
  Chương 1, Màn 1 là trận của phần hướng dẫn: giữ dễ (suc_manh 40, chỉ cần thắng).
-->

# Chương 1: Từ bàn giấy đến đường biên

## Màn 1: Lá đơn nghỉ việc

```man
doi_thu: tu_sinh
ten_doi: Thiếu niên Bến Ngự
quoc_gia: vietnam
suc_manh: 40
so_do: 4-4-2
ket_qua: thang
thuong: 500000
ma: c1-m01
```

```sao
ten: Nguyễn Văn Tí
vi_tri: ST
suc_manh: 46
skill: dribble-magic
gioi_thieu: "Tí Lém", cậu nhóc mười lăm tuổi của phường Bến Ngự, rê bóng như con sóc. Cả xóm gọi là thần đồng.
```

### Mở đầu
[Cảnh: Văn phòng công ty vận tải Hưng Thịnh – sáu giờ chiều thứ Sáu]
Bàn làm việc đã dọn trống. Trong thùng các-tông chỉ còn cuốn sổ chiến thuật dày cộm và tờ giấy báo trúng tuyển khoá đào tạo huấn luyện viên.
**Chị Ngân:** Em chắc chưa, {hlv}? Tháng sau công ty định đưa em lên trưởng nhóm đấy.
**{hlv}:** Em chắc rồi chị. Mười năm qua em ghi sổ hàng hoá. Giờ em muốn ghi sơ đồ chiến thuật.
**Khánh:** Ông điên thật rồi. Nhưng mà… điên kiểu này tôi thích.
[Cảnh: Sân cỏ thị trấn Đá Bạc – sáng Chủ nhật]
Tối qua, ông Trịnh Văn Đạt, chủ tịch {doi_nha}, gọi điện: HLV cũ bỏ đi, trận giao hữu từ thiện với đội thiếu niên Bến Ngự không có ai cầm quân.
**Ông Đạt:** Thằng Khánh bảo cậu mê chiến thuật lắm. Giao hữu thôi, thua cũng chẳng ai trách.
**Thu Hà:** Em là Mai Thu Hà, phụ trách số liệu của đội. Em đã ghi lại năm trận gần nhất của Bến Ngự: họ dồn hết bóng cho Tí Lém.
**{hlv}:** Vậy cho hai người kèm Tí, còn lại đẩy cao. Lần đầu tiên tôi đứng ở đường biên… phải làm cho đàng hoàng.

### Thắng
Tiếng còi mãn cuộc. {hlv} đứng lặng ở đường biên, tay vẫn nắm chặt cuốn sổ.
**Ông Đạt:** Được đấy. Cậu có muốn ở lại Đá Bạc thêm một thời gian không?
**Thu Hà:** Đội cần một người như anh, thầy {hlv} ạ.
Lần đầu tiên có người gọi anh là "thầy". {hlv} biết mình sẽ không quay lại văn phòng nữa.

### Thua
Bọn nhóc Bến Ngự ăn mừng như vô địch. {hlv} lật cuốn sổ, gạch đi một mũi tên vẽ sai.
**Thu Hà:** Thua một trận giao hữu thôi, thầy. Mình đá lại, em có thêm số liệu rồi.

## Màn 2: Bài thi chứng chỉ

```man
doi_thu: tu_sinh
ten_doi: U19 Lam Giang
quoc_gia: vietnam
suc_manh: 43
so_do: 4-3-3
ket_qua: thang
ghi_ban_toi_thieu: 2
thuong: 600000
ma: c1-m02
```

```sao
ten: Đinh Quang Vũ
vi_tri: CAM
suc_manh: 50
skill: eagle-eye
gioi_thieu: Số 10 của U19 Lam Giang. Một đường chuyền xuyên tuyến của cậu là cả hàng thủ đứng nhìn.
```

### Mở đầu
[Cảnh: Trung tâm huấn luyện tỉnh Lam Giang – khoá đào tạo huấn luyện viên]
Ba tháng học: sơ đồ, thể lực, tâm lý, cách đọc một trận đấu từ băng ghế. {hlv} là học viên lớn tuổi nhất lớp, cũng là người ghi chép nhiều nhất.
**Thầy Sĩ:** Bài thi cuối khoá không nằm trên giấy. Mỗi học viên dẫn dắt một đội thật trong chín mươi phút.
**Thầy Sĩ:** {hlv}, cậu dẫn {doi_nha} gặp U19 Lam Giang. Bọn trẻ chạy không biết mệt đâu.
**{hlv}:** Thưa thầy, tiêu chí chấm là gì ạ?
**Thầy Sĩ:** Thắng thôi chưa đủ. Tôi muốn thấy đội của cậu biết tấn công. Ghi ít nhất hai bàn.
**Thu Hà:** Đinh Quang Vũ, số 10 của họ, thích lùi sâu nhận bóng. Chặn được cậu ta là cắt được nguồn chuyền.
{hlv} vẽ lên bảng trắng: hai tiền vệ đá ép, hai cánh dâng cao. Tay anh hơi run, nhưng nét bút thì chắc.

### Thắng
**Thầy Sĩ:** Đạt. Cậu nhìn trận đấu như người ngồi trên khán đài, nhưng quyết định nhanh như người đứng dưới sân. Giữ lấy cái đó.
{hlv} nhận tấm chứng chỉ huấn luyện viên đầu tiên trong đời. Anh chụp ảnh gửi mẹ, kèm một dòng: "Con làm được rồi."
**Ông Đạt:** Có chứng chỉ rồi thì về Đá Bạc thử việc nhé. Ban lãnh đạo muốn xem cậu thật sự.

### Thua
**Thầy Sĩ:** Thắng hay thua không quan trọng bằng việc cậu chưa dám tấn công. Thi lại.
{hlv} ghi vào sổ: "Đừng sợ mất bóng. Sợ thì không bao giờ ghi bàn."

## Màn 3: Trận thử việc

```man
doi_thu: tu_sinh
ten_doi: Xi Măng Núi Hồng
quoc_gia: vietnam
suc_manh: 46
so_do: 4-4-2
ket_qua: thang
thuong: 700000
ma: c1-m03
```

```sao
ten: Hà Văn Tảng
vi_tri: CB
suc_manh: 54
skill: tank-tackle
gioi_thieu: Trung vệ cao một mét tám lăm của Xi Măng Núi Hồng, vào bóng như máy ủi.
```

### Mở đầu
[Cảnh: Phòng họp câu lạc bộ {doi_nha} – mái tôn dột]
Ban lãnh đạo có ba người, ngồi quanh một cái bàn nhựa. Hai trong số đó không tin một gã nhân viên văn phòng có thể dẫn dắt đội bóng.
**Ông Bính:** Cậu chưa từng làm bóng đá chuyên nghiệp ngày nào. Cầu thủ sẽ nghe cậu à?
**{hlv}:** Họ không cần tôi giỏi hơn họ trên sân. Họ cần tôi nhìn ra cách để họ đá hay hơn.
**Ông Đạt:** Vậy thì chứng minh đi. Giao hữu với Xi Măng Núi Hồng, đội mạnh nhất vùng mỏ. Thắng thì hợp đồng một năm.
[Cảnh: Đêm trước trận]
{hlv} và Thu Hà ngồi xem băng hình tới khuya. Hà Văn Tảng, trung vệ của đối thủ, thắng gần hết các pha tranh chấp tay đôi.
**Thu Hà:** Anh ta mạnh nhưng xoay người chậm. Bóng bổng thì chịu, bóng sệt sau lưng thì không.
**{hlv}:** Vậy ta chuyền sệt, nhanh, chạy chỗ liên tục. Không cho anh ta thời gian quay người.

### Thắng
**Ông Đạt:** Hợp đồng một năm. Lương không cao đâu, cậu biết rồi đấy.
**{hlv}:** Em biết. Em chỉ cần một đội bóng.
Ông Bính không nói gì. Nhưng lúc ra về, ông bắt tay {hlv} lâu hơn bình thường.

### Thua
**Ông Bính:** Tôi đã nói rồi mà.
**Ông Đạt:** Một trận chưa nói lên gì. Cậu đá lại đi, tôi sẽ thuyết phục họ thêm một lần.

## Màn 4: Mười bốn con người

```man
doi_thu: tu_sinh
ten_doi: Lâm Nghiệp Khe Mây
quoc_gia: vietnam
suc_manh: 48
so_do: 5-4-1
ket_qua: khong_thua
thuong: 800000
ma: c1-m04
```

```sao
ten: Lục Văn Đá
vi_tri: GK
suc_manh: 55
skill: iron-grip
gioi_thieu: Thủ môn của Lâm Nghiệp Khe Mây, tay to như cái nia. Người ta bảo ghi bàn vào lưới anh ta khó hơn lên rừng chặt gỗ.
```

### Mở đầu
[Cảnh: Sân tập {doi_nha} – ngày đầu tiên chính thức]
Sân đất pha cỏ, khung thành gỉ sét. Phòng thay đồ có một cái quạt trần kêu cót két.
Danh sách đội hình vỏn vẹn mười bốn cái tên. Một nửa ban ngày đi làm thợ mỏ, tối mới ra sân.
**Lực:** Tôi là Phan Văn Lực, đội trưởng, ba mươi tư tuổi, đá trung vệ. HLV mới thì tôi gặp nhiều rồi. Thầy ở được bao lâu?
**{hlv}:** Lâu đến khi đội này lên hạng.
**Lực:** …Câu đó mấy ông trước cũng nói.
**Ông Đạt:** Quỹ lương tháng này… tôi phải bán bớt mấy cây keo ở vườn mới đủ.
**Thu Hà:** Trận đầu gặp Lâm Nghiệp Khe Mây. Họ đá năm hậu vệ, rất lì. Không thua đã là khởi đầu tốt.
{hlv} nhìn mười bốn con người trước mặt. Không ai là ngôi sao. Nhưng ai cũng còn ở lại, dù chẳng có lý do gì để ở.

### Thắng
**Lực:** Không thua. Lâu lắm rồi đội này mới không thua trận ra quân.
**{hlv}:** Đây mới là bắt đầu thôi, anh Lực.
Tối đó, mười bốn người ngồi ăn bánh đa trộn ở quán đầu dốc. Lần đầu tiên họ cười với nhau.

### Thua
**Lực:** Thấy chưa. Lại như mọi năm.
**{hlv}:** Chưa đâu anh. Cho tôi thêm một trận.

## Màn 5: Chuyến đi lên bản

```man
doi_thu: tu_sinh
ten_doi: Tuyển Bản Mường Lạn
quoc_gia: vietnam
suc_manh: 50
so_do: 4-3-3
ket_qua: thang
thuong: 900000
the: training_card_s
ma: c1-m05
```

```sao
ten: Lò Văn Sơn
vi_tri: RW
suc_manh: 56
skill: lightning-dribble
gioi_thieu: Mười bảy tuổi, đá chân đất, chạy nhanh như gió núi. Chưa học bóng đá một ngày nào.
```

### Mở đầu
[Cảnh: Đèo Mây Trắng – xe khách chiều thứ Bảy]
Bốn tiếng xe khách, hai tiếng xe ôm. Thu Hà nghe nói ở bản Mường Lạn có giải bóng đá mùa lúa mới, cả vùng kéo về xem.
**Thu Hà:** Thầy đi tuyển trạch mà mang cả đội theo à?
**{hlv}:** Ban tổ chức mời {doi_nha} đá trận giao hữu khai mạc. Vừa cho đội cọ xát, vừa có cớ ngồi xem cả giải.
[Cảnh: Bãi đất bên suối, bản Mường Lạn]
Cầu thủ của bản đá chân đất. Có một cậu bé gầy nhom bên cánh phải, mỗi lần chạm bóng là cả bản hò reo.
**Ông trưởng bản:** Thằng Sơn đấy, Lò Văn Sơn. Nó chăn trâu, chạy theo trâu từ bé nên nhanh thế.
**{hlv}:** Hà, ghi lại cho anh: tốc độ, hướng chạy, chân thuận. Anh muốn biết mọi thứ về cậu bé đó.
**Thu Hà:** Thầy định… đưa cậu ấy về Đá Bạc?
**{hlv}:** Nếu đội mình thắng, ít nhất cậu ấy sẽ chịu nghe mình nói.

### Thắng
Sau trận, Sơn ngồi bên bờ suối, chân rớm máu vì đá trên đất.
**{hlv}:** Em có muốn đá bóng thật không? Có giày, có sân, có người dạy?
**Sơn:** Em… phải hỏi bố mẹ. Nhà em chỉ có em đi làm nương.
Một tuần sau, Sơn xuống Đá Bạc với một cái ba lô và đôi giày {hlv} gửi lên. {doi_nha} có thành viên thứ mười lăm.

### Thua
**Ông trưởng bản:** Đội thị trấn mà thua đội bản à? Thôi, ở lại ăn cơm rồi đá lại cho vui.
{hlv} gật đầu. Anh còn chưa nói được câu nào với cậu bé chân đất.

## Màn 6: Derby khai mạc

```man
doi_thu: tu_sinh
ten_doi: Bến Thủy FC
quoc_gia: vietnam
suc_manh: 52
so_do: 4-4-2
ket_qua: thang
thuong: 1000000
ma: c1-m06
```

```sao
ten: Cao Bá Hùng
vi_tri: ST
suc_manh: 58
skill: shoot-thunder
gioi_thieu: Đội trưởng Bến Thủy, sút xa như búa bổ. Năm ngoái ghi ba bàn vào lưới {doi_nha}.
```

### Mở đầu
[Cảnh: Sân vận động Đá Bạc – vòng 1 giải Hạng Ba]
Khán đài gỗ có chừng ba trăm người. Phần lớn là người nhà cầu thủ, và một ông cụ năm nào cũng mang theo cái trống.
**Khánh:** Ông {hlv}! Tôi kéo cả phòng kế toán xuống cổ vũ đây! Băng rôn tự in đấy nhé!
**{hlv}:** Khánh? Ông xin nghỉ phép à?
**Khánh:** Nghỉ cả ngày. Derby mà, sao bỏ được.
**Lực:** Bến Thủy với Đá Bạc ghét nhau từ thời ông bà. Thua trận này thì cả tháng không dám ra chợ.
**Thu Hà:** Cao Bá Hùng sút mạnh nhưng ít chuyền. Khoá anh ta lại là Bến Thủy hết bài.
**{hlv}:** Anh Lực, anh theo Hùng. Đừng cho anh ta quay mặt về khung thành.

### Thắng
Ông cụ đánh trống tới mức thủng cả mặt trống. Khánh khóc như con nít.
**Lực:** Mười năm rồi… mười năm rồi mới thắng Bến Thủy trên sân nhà.
**Khánh:** Tôi quyết định rồi: tôi lập hội cổ động viên {doi_nha}! Hội trưởng là tôi!

### Thua
**Khánh:** Không sao, ông {hlv}! Tuần sau tôi lại đến, băng rôn vẫn còn!
Ở góc sân, Lực ngồi lặng thinh. Derby thua thì đau hơn mọi trận khác.

## Màn 7: Gió biển Hải Đông

```man
doi_thu: tu_sinh
ten_doi: Cảng Hải Đông
quoc_gia: vietnam
suc_manh: 55
so_do: 4-3-3
ket_qua: khong_thua
thuong: 1100000
ma: c1-m07
```

```sao
ten: Vi Văn Mạnh
vi_tri: LW
suc_manh: 60
skill: crescent-shot
gioi_thieu: Cầu thủ chạy cánh của Cảng Hải Đông. Cứa lòng từ biên trái là thủ môn chỉ biết đứng nhìn.
```

### Mở đầu
[Cảnh: Xe khách đường dài – ba giờ sáng]
Đội không có tiền thuê xe riêng. Mười lăm người chen nhau trên chuyến xe khách đêm, túi đồ chất dưới chân.
**Sơn:** Thầy ơi, biển có to không ạ? Em chưa thấy biển bao giờ.
**{hlv}:** To lắm. Nhưng hôm nay em đừng nhìn biển. Nhìn bóng.
[Cảnh: Sân Cảng Hải Đông – gió biển thổi ngang]
**Thu Hà:** Gió thổi từ biển vào, bóng bổng sẽ bị kéo về phía khán đài. Họ quen rồi, mình thì chưa.
**{hlv}:** Vậy thì đá sệt. Hiệp một giữ chắc, hiệp hai mới tính.
**Lực:** Sân khách, gió ngược, ngồi xe cả đêm. Lấy được một điểm là tốt rồi thầy.
**{hlv}:** Một điểm là tối thiểu. Nhưng đừng nói với các cậu ấy đó là tối đa.

### Thắng
Trên chuyến xe về, cả đội ngủ gục. Chỉ có Sơn dán mặt vào cửa kính nhìn biển đến khi trời sáng.
**Thu Hà:** Sau bảy vòng, {doi_nha} đứng thứ ba. Thầy có tin nổi không?
**{hlv}:** Tin chứ. Anh chỉ chưa tin là nhanh vậy.

### Thua
Gió biển thắng. {hlv} ghi vào sổ: "Tập bóng sệt trong gió. Thứ Ba, thứ Năm."
**Lực:** Đá lại thôi thầy. Gió không thổi mãi một chiều.

## Màn 8: Trận cầu dưới mưa

```man
doi_thu: tu_sinh
ten_doi: Đường Sắt Ga Mới
quoc_gia: vietnam
suc_manh: 57
so_do: 4-5-1
ket_qua: thang
giu_sach_luoi: co
thuong: 1200000
ma: c1-m08
```

```sao
ten: Trần Đức Toàn
vi_tri: CM
suc_manh: 62
skill: eagle-eye
gioi_thieu: Nhạc trưởng ba mươi hai tuổi của Đường Sắt Ga Mới, đọc trận đấu như đọc lịch tàu chạy.
```

### Mở đầu
[Cảnh: Sân Đá Bạc – mưa như trút nước]
Sân đất biến thành ruộng bùn. Trọng tài đi kiểm tra hai lần rồi vẫn cho đá.
**Ông Đạt:** Mưa thế này, bóng lăn không nổi. Đá kiểu gì đây cậu?
**{hlv}:** Kiểu của người miền núi, chú ạ. Ai chịu bẩn hơn thì thắng.
**Thu Hà:** Đường Sắt Ga Mới đá năm tiền vệ, kiểm soát bóng rất tốt. Trên sân bùn, kiểm soát bóng là thứ đầu tiên bị cuốn trôi.
**Lực:** Hàng thủ cứ để tôi. Hôm nay không bàn nào lọt lưới cả.
**{hlv}:** Tôi tin anh. Nhưng giữ sạch lưới là việc của mười một người, không phải một.
Sơn run cầm cập dưới mưa. {hlv} cởi áo khoác khoác lên vai cậu.

### Thắng
Mười một cầu thủ lấm bùn từ đầu tới chân, ôm nhau giữa sân như một khối đất sét.
**Lực:** Sạch lưới. Trên sân bùn. Thầy ơi, chụp ảnh lại đi!
Bức ảnh đội bóng lấm lem ấy sau này được treo ở phòng thay đồ, ngay dưới cái quạt trần cót két.

### Thua
**Lực:** Lọt lưới rồi. Lỗi của tôi.
**{hlv}:** Không phải lỗi của ai. Mình làm lại, cả mười một người.

## Màn 9: Giải bóng đá bãi biển

```man
doi_thu: tu_sinh
ten_doi: Sóng Biển Hải Đông
quoc_gia: vietnam
suc_manh: 59
so_do: 3-4-3
ngoi_sao: Tiago Marlen
ket_qua: thang
thuong: 1300000
ma: c1-m09
```

### Mở đầu
[Cảnh: Bãi biển Hải Đông – giải bóng đá bãi biển mùa hè]
Giải Hạng Ba nghỉ hai tuần. {hlv} không nghỉ. Anh xách cuốn sổ quay lại Hải Đông, lần này chỉ đi cùng Thu Hà.
**Thu Hà:** Dân chài kể có một hậu vệ người Brazil đá giải bãi biển ở đây, tạt bóng cong như cầu vồng.
**{hlv}:** Một cầu thủ Brazil đá bãi biển ở một thị trấn chẳng ai biết tên? Phải có câu chuyện gì đó.
[Cảnh: Khán đài tạm dựng bằng tre]
Tiago Marlen, hai mươi sáu tuổi. Từng đá hạng hai ở quê nhà, sang châu Á thử việc rồi bị bỏ rơi khi câu lạc bộ phá sản.
**Tiago:** Bóng đá chuyên nghiệp? Không, cảm ơn. Ở đây có biển, có cá nướng, không ai nói dối tôi.
**{hlv}:** Cuối tuần này, đội của anh đá giao hữu sân cỏ với {doi_nha}. Xem đội tôi đá một trận đi, rồi hãy nói "không".
**Tiago:** Ha! Được. Nếu đội của anh thắng nổi đội tôi.

### Thắng
**Tiago:** Đội của anh… chuyền bóng có mục đích. Lâu lắm rồi tôi mới thấy một đội nhỏ đá như vậy.
**{hlv}:** Hành lang cánh phải của đội tôi đang có một khoảng trống. Nó vừa đúng cỡ một người biết tạt bóng như anh.
Tiago cười, không trả lời. Nhưng anh xin số điện thoại của Thu Hà, "để hỏi lịch thi đấu".

### Thua
**Tiago:** Đấy, tôi đã bảo mà. Về đi, ông HLV văn phòng.
{hlv} không về. Anh thuê thêm một đêm nhà nghỉ và hẹn đá lại.

## Màn 10: Ngôi đầu lượt đi

```man
doi_thu: tu_sinh
ten_doi: Hoàng Gia Đông Sơn
quoc_gia: vietnam
suc_manh: 62
so_do: 4-3-3
ket_qua: thang
thuong: 1500000
the: training_card_m
cau_thu: Tiago Marlen
ma: c1-m10
```

```sao
ten: Kiều Gia Bảo
vi_tri: CAM
suc_manh: 68
skill: kaiser-shot
gioi_thieu: Viên ngọc trẻ của Hoàng Gia Đông Sơn, được mua về với giá bằng cả mùa giải của {doi_nha}.
```

### Mở đầu
[Cảnh: Vòng cuối lượt đi – sân Đông Sơn, khán đài xi măng sơn mới]
Hoàng Gia Đông Sơn là đội bóng mới thành lập và giàu nhất tỉnh. Họ đang bằng điểm với {doi_nha} trên đỉnh bảng Hạng Ba.
**Lã Tuấn:** Cậu là gã kế toán làm HLV đấy à? Hôm nay tôi cho đội hình dự bị ra sân. Lương của chúng nó vẫn cao hơn cả đội nhà cậu.
**{hlv}:** Tôi không đếm lương, anh Tuấn. Tôi đếm điểm.
**Lã Tuấn:** Vậy cứ đếm đi. Sau chín mươi phút, con số sẽ không đẹp lắm đâu.
**Thu Hà:** Thắng trận này, {doi_nha} đứng đầu bảng sau lượt đi. Lần đầu tiên trong lịch sử câu lạc bộ.
Ở góc khán đài, một người đàn ông da ngăm đội mũ lưỡi trai ngồi lặng lẽ. Là Tiago.
**Tiago:** Tôi chỉ đến xem thôi. Đừng hiểu lầm.
**{hlv}:** Cả đội nghe đây. Hôm nay ta không đá cho bảng xếp hạng. Ta đá cho người đội mũ lưỡi trai kia thấy ta là ai.

### Thắng
**Lã Tuấn:** …Hừm. Lượt về, cậu sẽ không may mắn vậy đâu.
Tiago bước xuống từ khán đài, đi thẳng đến đường biên, chìa tay ra.
**Tiago:** HLV {hlv}. Cái khoảng trống bên cánh phải ấy… vẫn còn chứ?
**{hlv}:** Nó chờ anh từ hôm ở bãi biển.
Tiago Marlen gia nhập {doi_nha}. Ở Đá Bạc, người ta bắt đầu tin giấc mơ thăng hạng là có thật.

### Thua
**Lã Tuấn:** Tiền vẫn là tiền, cậu kế toán ạ.
Tiago đứng dậy, chần chừ một lúc rồi lại ngồi xuống. Anh vẫn muốn xem thêm một trận nữa.

# Chương 2: Mùa giải thăng hạng

## Màn 1: Chiếc xe tải của ông chủ tịch

```man
doi_thu: tu_sinh
ten_doi: Gạch Men Tân Phú
quoc_gia: vietnam
suc_manh: 60
so_do: 4-4-2
ket_qua: thang
thuong: 1500000
ma: c2-m01
```

```sao
ten: Bùi Đức Mạnh
vi_tri: ST
suc_manh: 66
skill: shoot-thunder
gioi_thieu: Tiền đạo cao to của Gạch Men Tân Phú, sút căng tới mức lưới rách hai lần trong một mùa.
```

### Mở đầu
[Cảnh: Văn phòng câu lạc bộ – đầu lượt về]
Hoá đơn tiền điện, tiền nước, tiền thuê sân tập. Ông Đạt cộng đi cộng lại vẫn thiếu.
**Ông Đạt:** Tôi bán chiếc xe tải rồi. Đủ trả lương cho các cậu đến hết mùa.
**{hlv}:** Chú… đó là chiếc xe chú chở vật liệu kiếm sống mà.
**Ông Đạt:** Ba mươi năm nay tôi chở gạch, chở cát. Năm nay tôi muốn chở một giấc mơ. Đừng để nó đổ giữa đường.
**Tiago:** Ông già này… điên y như anh, {hlv}.
**Thu Hà:** Gạch Men Tân Phú đá phòng ngự phản công. Bùi Đức Mạnh chỉ cần một cơ hội.
**{hlv}:** Thì đừng cho anh ta cơ hội nào. Tiago, dâng cao nhưng nhớ đường về.

### Thắng
Ông Đạt đứng trên khán đài, không vỗ tay, chỉ gật đầu thật chậm.
**Ông Đạt:** Bán xe tải là đáng.
**Lực:** Từ giờ đến cuối mùa, trận nào cũng đá như hôm nay. Vì ông ấy.

### Thua
**Ông Đạt:** Không sao. Xe bán rồi thì không mua lại được, nhưng trận đấu thì đá lại được.
{hlv} cúi đầu. Anh thấy mình nợ ông già một lời hứa.

## Màn 2: Đầu gối của Lực

```man
doi_thu: tu_sinh
ten_doi: Thép Trắng Lũng Vân
quoc_gia: vietnam
suc_manh: 61
so_do: 4-3-3
ket_qua: thang
thuong: 1600000
ma: c2-m02
```

```sao
ten: Đoàn Văn Khải
vi_tri: RW
suc_manh: 66
skill: dribble-magic
gioi_thieu: Cầu thủ chạy cánh lắt léo của Thép Trắng Lũng Vân. Thích nhất là rê qua những trung vệ già.
```

### Mở đầu
[Cảnh: Phòng y tế – thực ra là một cái giường gấp sau phòng thay đồ]
**Bác sĩ Tâm:** Sụn đầu gối của anh Lực mòn nhiều rồi. Đá thêm thì được, nhưng mỗi trận là một lần đánh cược.
**Lực:** Tôi đá được. Tôi đá được mà thầy.
**{hlv}:** Anh Lực, tôi cần anh đến cuối mùa. Không phải chỉ trận này.
**Lực:** Ba mươi bốn tuổi rồi, thầy. Tôi không còn nhiều cuối mùa nữa đâu.
**Thu Hà:** Thép Trắng có Đoàn Văn Khải, thích rê thẳng vào trung vệ chậm. Họ sẽ nhắm vào anh Lực.
{hlv} nhìn bảng đội hình rất lâu. Rồi anh viết tên Lực vào, kèm một dòng nhỏ: "Thay ra phút 60."
**Lực:** Sáu mươi phút. Đủ để tôi dạy thằng Khải một bài.

### Thắng
Phút 60, Lực rời sân trong tiếng vỗ tay. Anh ngồi xuống cạnh {hlv}, đặt túi đá lên đầu gối.
**Lực:** Mấy ông HLV trước cứ để tôi đá đến khi gục. Thầy là người đầu tiên nghĩ đến ngày mai của tôi.
**{hlv}:** Ngày mai của anh cũng là ngày mai của đội.

### Thua
**Lực:** Tại tôi chậm. Tại cái đầu gối chết tiệt.
**{hlv}:** Không. Tại tôi chưa có phương án khi anh rời sân. Lần sau sẽ có.

## Màn 3: Đêm cúp dưới ánh đèn

```man
doi_thu: tu_sinh
ten_doi: Hải Long Vịnh Bắc
quoc_gia: vietnam
suc_manh: 64
so_do: 4-3-3
ket_qua: khong_thua
thuong: 1800000
ma: c2-m03
```

```sao
ten: Mạc Đăng Quang
vi_tri: ST
suc_manh: 70
skill: kaiser-shot
gioi_thieu: Vua phá lưới Hạng Nhất mùa trước. Người ta nói anh ta chỉ cần nửa mét để dứt điểm.
```

### Mở đầu
[Cảnh: Cúp Quốc gia, vòng 1/32, lượt đi – sân Hải Long Vịnh Bắc, dưới ánh đèn]
Lần đầu tiên {doi_nha} đá dưới đèn pha. Sơn cứ ngước lên nhìn mãi.
**Sơn:** Thầy ơi, sáng như ban ngày ấy.
**{hlv}:** Đẹp nhỉ. Nhớ lấy cảm giác này, Sơn. Rồi một ngày sân nhà mình cũng sẽ có.
**Thu Hà:** Hải Long đá Hạng Nhất, hơn ta ở mọi chỉ số. Họ coi trận này là một buổi tập.
**{hlv}:** Càng tốt. Người ta xem nhẹ mình thì mình có chín mươi phút để làm họ hối hận.
[Cảnh: Điện thoại rung trong túi áo]
**Lã Tuấn:** Nghe nói cậu bốc thăm trúng Hải Long. Chia buồn trước nhé.
{hlv} tắt máy. Trên bảng trắng, anh chỉ viết một chữ: "Lì."
**Lực:** Lượt đi trên sân khách. Không thua là mang được hy vọng về Đá Bạc.

### Thắng
Hải Long Vịnh Bắc rời sân trong im lặng. Một đội Hạng Ba vừa đứng vững trước họ.
**Khánh:** Báo tỉnh đăng rồi! "Hiện tượng Đá Bạc"! Có cả ảnh ông nữa, mỗi tội hơi mờ!
**{hlv}:** Đừng đọc báo nhiều, Khánh. Mục tiêu của ta vẫn là giải vô địch, không phải cúp.

### Thua
**Mạc Đăng Quang:** Cố lên nhé, đội phủi.
{hlv} nuốt cục tức xuống. Anh muốn đá lại ngay.

## Màn 4: Ngày hội tuyển quân

```man
doi_thu: tu_sinh
ten_doi: Học viện Ánh Dương
quoc_gia: vietnam
suc_manh: 63
so_do: 4-3-3
ket_qua: thang
ghi_ban_toi_thieu: 3
thuong: 1900000
ma: c2-m04
```

```sao
ten: Huỳnh Tấn Phát
vi_tri: CAM
suc_manh: 69
skill: lightning-dribble
gioi_thieu: Học viên xuất sắc nhất Học viện Ánh Dương, được ba câu lạc bộ Hạng Nhất để mắt.
```

### Mở đầu
[Cảnh: Sân Đá Bạc – ngày tuyển quân mở]
Băng rôn của Khánh treo khắp thị trấn: "{doi_nha} tuyển cầu thủ trẻ. Không cần kinh nghiệm, chỉ cần đam mê."
Hơn hai trăm thanh thiếu niên kéo đến. Có đứa đi giày vải, có đứa đi chân đất như Sơn ngày trước.
**Thu Hà:** Em lập bảng chấm điểm rồi: tốc độ, chuyền bóng, đọc tình huống, thái độ. Thái độ nhân hệ số hai.
**{hlv}:** Thái độ nhân hệ số ba.
**Thầy Sĩ:** Nghe nói cậu tự tổ chức tuyển trạch. Tôi đến xem học trò làm việc.
**{hlv}:** Thầy ở lại xem trận giao hữu với Học viện Ánh Dương nhé. Em muốn các bạn trẻ thấy {doi_nha} tấn công thế nào.
**Thầy Sĩ:** Vậy thì ghi nhiều bàn vào. Bọn trẻ nhớ bàn thắng lâu hơn nhớ chiến thuật.

### Thắng
Bảy cầu thủ trẻ được giữ lại. Đứa nhỏ nhất mười bốn tuổi, đứng xem từ đầu đến cuối mà không chớp mắt.
**Thầy Sĩ:** Cậu không chỉ huấn luyện một đội bóng nữa, {hlv}. Cậu đang xây một câu lạc bộ.
**{hlv}:** Em học của thầy cả mà.

### Thua
**Thầy Sĩ:** Ba bàn mà cũng không ghi nổi thì bọn trẻ học được gì?
{hlv} gãi đầu. Ngày tuyển quân phải tổ chức thêm một buổi nữa.

## Màn 5: Chuỗi trận không thắng

```man
doi_thu: tu_sinh
ten_doi: Cao Su Đồi Đỏ
quoc_gia: vietnam
suc_manh: 66
so_do: 5-4-1
ket_qua: khong_thua
thuong: 2000000
the: training_card_s
ma: c2-m05
```

```sao
ten: Mai Xuân Trường
vi_tri: CDM
suc_manh: 70
skill: tank-tackle
gioi_thieu: Lá chắn thép của Cao Su Đồi Đỏ. Ba trận liền chưa ai đi bóng qua được anh ta.
```

### Mở đầu
[Cảnh: Phòng thay đồ – sau ba trận không thắng]
Hoà, thua, rồi lại thua. {doi_nha} tụt xuống thứ tư. Trên mạng, người ta bắt đầu gọi {hlv} là "ông kế toán hết phép".
**Khánh:** Tôi chặn hết mấy tài khoản chửi ông rồi. Còn khoảng… ba trăm cái nữa.
**Tiago:** Ở Brazil, thua ba trận là HLV phải đi bằng cửa sau.
**{hlv}:** Ở đây thì không. Ở đây ta đi cùng một cửa.
**Thu Hà:** Thầy ơi, số liệu cho thấy ta không chơi tệ. Ta tạo nhiều cơ hội hơn đối thủ, chỉ là chưa ghi được.
**{hlv}:** Vậy trận này ta không cần đẹp. Ta cần chặn chuỗi trận này lại. Không thua là đủ.
Đêm đó {hlv} không ngủ. Anh ngồi ở sân tập vắng, nhìn khung thành gỉ sét cho đến khi trời sáng.

### Thắng
Không thua. Chưa phải chiến thắng, nhưng {doi_nha} đã ngừng rơi.
**Lực:** Có lúc phải đứng vững trước, rồi mới bước tiếp được.
**{hlv}:** Câu đó hay đấy anh Lực. Tôi ghi vào sổ.

### Thua
**Khánh:** Thôi, bốn trận. Tôi chặn thêm năm trăm tài khoản nữa vậy.
{hlv} xé trang sổ cũ và bắt đầu vẽ lại từ đầu.

## Màn 6: Bài học của thầy Sĩ

```man
doi_thu: tu_sinh
ten_doi: Thủy Điện Thác Bạc
quoc_gia: vietnam
suc_manh: 65
so_do: 4-4-2
ket_qua: thang
cach_biet: 2
thuong: 2000000
ma: c2-m06
```

```sao
ten: Lý Hoàng Nam
vi_tri: LM
suc_manh: 70
skill: arc-cross
gioi_thieu: Cánh trái của Thủy Điện Thác Bạc. Mỗi đường tạt của anh ta như được đặt bằng tay.
```

### Mở đầu
[Cảnh: Quán trà đá trước cổng trung tâm huấn luyện tỉnh]
**Thầy Sĩ:** Cậu biết vì sao đội cậu không thắng không?
**{hlv}:** Em đã xem lại mọi băng hình, thầy ạ. Đội em không dứt điểm được.
**Thầy Sĩ:** Sai. Vì cậu sợ. Từ khi đứng đầu bảng, cậu dạy cầu thủ cách giữ, không còn dạy cách giành.
{hlv} im lặng rất lâu. Ông già nói đúng.
**Thầy Sĩ:** Trận tới gặp Thủy Điện Thác Bạc. Thắng thôi chưa đủ, phải thắng cho ra thắng. Cách biệt hai bàn.
[Cảnh: Buổi tập chiều hôm đó]
**{hlv}:** Từ hôm nay, mọi bài tập đều kết thúc bằng một cú sút. Không có ngoại lệ.
**Sơn:** Kể cả bài chạy bền ạ?
**{hlv}:** Kể cả bài chạy bền. Chạy xong thì sút.

### Thắng
Cách biệt hai bàn. {doi_nha} trở lại top hai.
Tối đó, {hlv} nhận một tin nhắn ngắn của thầy Sĩ: "Được. Đừng quên cảm giác này."
**Tiago:** Đây mới là đội bóng tôi đã chọn!

### Thua
**Thầy Sĩ:** Vẫn còn sợ. Tôi thấy rõ từ trên khán đài.
{hlv} gật đầu. Anh sẽ không sợ lần nữa.

## Màn 7: Hàng thủ không có Lực

```man
doi_thu: tu_sinh
ten_doi: Sương Mù Cao Nguyên
quoc_gia: vietnam
suc_manh: 67
so_do: 4-3-3
ket_qua: thang
giu_sach_luoi: co
thuong: 2100000
ma: c2-m07
```

```sao
ten: Lâm Phúc Khang
vi_tri: ST
suc_manh: 72
skill: lightning-dribble
gioi_thieu: Mũi khoan tốc độ của Sương Mù Cao Nguyên, chạy trên dốc như chạy trên đường bằng.
```

### Mở đầu
[Cảnh: Bệnh viện tỉnh – buổi sáng]
Đầu gối của Lực cuối cùng cũng không chịu nổi. Bác sĩ cho nghỉ bốn tuần.
**Lực:** Bốn tuần… là hết mùa giải rồi còn gì.
**{hlv}:** Không. Bốn tuần là đủ để anh quay lại cho trận cuối. Còn bây giờ, tôi cần anh làm một việc khác.
**Lực:** Việc gì?
**{hlv}:** Ngồi cạnh tôi ở băng ghế. Chỉ cho hai cậu trung vệ trẻ biết lúc nào phải lùi, lúc nào phải dâng. Anh nhìn thấy những thứ tôi không thấy.
[Cảnh: Sân Sương Mù Cao Nguyên – sương phủ trắng]
**Thu Hà:** Hai trung vệ của ta, một đứa mười chín, một đứa hai mươi. Tổng số trận chuyên nghiệp: mười một.
**Lực:** Đủ rồi. Tôi đá trận đầu tiên năm mười tám tuổi. Bọn nhóc này giỏi hơn tôi hồi đó.

### Thắng
Sạch lưới. Hai trung vệ trẻ chạy về phía băng ghế, ôm chầm lấy Lực trước cả khi ôm nhau.
**Lực:** Hôm nay tôi không ra sân, mà vui hơn cả lúc được ra sân.
**{hlv}:** Vì hôm nay anh là thầy của chúng nó.

### Thua
**Lực:** Lỗi của tôi. Tôi chỉ sai một lần.
**{hlv}:** Còn có lần sau, anh Lực. Ta làm lại.

## Màn 8: Trận cầu sáu điểm

```man
doi_thu: tu_sinh
ten_doi: Phù Sa Châu Thổ
quoc_gia: vietnam
suc_manh: 68
so_do: 3-5-2
ket_qua: thang
thuong: 2200000
ma: c2-m08
```

```sao
ten: Thạch Minh Luân
vi_tri: CM
suc_manh: 73
skill: eagle-eye
gioi_thieu: Đội trưởng Phù Sa Châu Thổ, người có nhiều đường chuyền quyết định nhất giải.
```

### Mở đầu
[Cảnh: Bảng xếp hạng dán ở quán cà phê đầu thị trấn]
{doi_nha} thứ hai. Phù Sa Châu Thổ thứ ba, kém đúng ba điểm. Thắng là bứt lên, thua là bị đuổi kịp.
**Khánh:** Hội cổ động viên giờ có năm trăm thành viên! Tôi đặt may năm trăm cái áo, nợ nhà may ba tháng.
**Ông Đạt:** Lần đầu tiên tôi phải đi mượn thêm ghế nhựa cho khán đài.
**Thu Hà:** Phù Sa đá ba trung vệ, hai cánh dâng rất rộng. Khoảng trống nằm ngay sau lưng hai cầu thủ chạy cánh của họ.
**{hlv}:** Tiago, Sơn. Trận này là của hai em. Cứ chạy vào khoảng trống đó cho đến khi họ phải lùi.
**Tiago:** Cuối cùng anh cũng cho tôi đá như ở Brazil rồi.

### Thắng
Sáu điểm. {doi_nha} bỏ xa nhóm bám đuổi. Thị trấn Đá Bạc đốt pháo hoa như đêm giao thừa.
**Khánh:** Tôi trả được nợ nhà may rồi! Áo bán hết sạch!
**{hlv}:** Còn hai trận. Đừng ai đốt pháo nữa, để dành.

### Thua
**Ông Đạt:** Bị đuổi kịp rồi. Nhưng chưa bị vượt.
{hlv} bật lại băng hình ngay trên xe buýt về.

## Màn 9: Người khổng lồ ở nhà thi đấu futsal

```man
doi_thu: tu_sinh
ten_doi: Tia Chớp Thành Nam
quoc_gia: vietnam
suc_manh: 70
so_do: 4-4-2
ngoi_sao: Dario Brask
ket_qua: thang
thuong: 2300000
ma: c2-m09
```

### Mở đầu
[Cảnh: Nhà thi đấu futsal Thành Nam – mười giờ đêm]
Mạng lưới của Thu Hà báo về: có một trung vệ châu Âu cao gần hai mét đang đá futsal phong trào ở Thành Nam.
**Thu Hà:** Dario Brask, hai mươi chín tuổi. Từng đá cho một đội hạng nhất châu Âu, rồi đứt dây chằng. Câu lạc bộ không gia hạn hợp đồng.
**{hlv}:** Một trung vệ thuận chân trái, vào bóng như xe tăng… mà không ai muốn anh ta?
**Thu Hà:** Ai cũng sợ cái đầu gối.
[Cảnh: Hành lang nhà thi đấu, sau trận futsal]
**Dario:** HLV một đội Hạng Ba? Anh đi nhầm chỗ rồi. Tôi không còn đá sân lớn nữa.
**{hlv}:** Vậy sao cuối tuần này anh lại nhận lời đá khách mời cho Tia Chớp Thành Nam, gặp đúng đội của tôi?
**Dario:** …Vì tôi muốn biết cái đầu gối này còn chịu nổi chín mươi phút không.
**{hlv}:** Vậy ta cùng tìm câu trả lời. Đội tôi sẽ không nương tay đâu.

### Thắng
**Dario:** Đội của anh tấn công không ngừng. Tôi phải chạy suốt chín mươi phút, mà đầu gối vẫn ổn.
**{hlv}:** Tôi biết. Thu Hà đếm rồi: anh thắng mười bốn pha tranh chấp, không khập khiễng lần nào.
**Dario:** Anh đếm cả cái đó à? …Lần đầu tiên có người nhìn tôi mà không nhìn vào cái đầu gối.

### Thua
**Dario:** Thấy chưa? Đầu gối vẫn ổn. Đội của anh thì chưa.
{hlv} mỉm cười. Anh không buồn: anh vừa thấy một trung vệ thật sự.

## Màn 10: Trận quyết định thăng hạng

```man
doi_thu: tu_sinh
ten_doi: Hoàng Gia Đông Sơn
quoc_gia: vietnam
suc_manh: 72
so_do: 4-3-3
ket_qua: thang
thuong: 2500000
the: training_card_m
cau_thu: Dario Brask
ma: c2-m10
```

```sao
ten: Đặng Phi Long
vi_tri: ST
suc_manh: 78
skill: shoot-thunder
gioi_thieu: Tiền đạo đắt giá nhất giải Hạng Ba. Cú sút sấm sét của anh ta từng làm rung cả xà ngang sân Đông Sơn.
```

### Mở đầu
[Cảnh: Vòng cuối giải Hạng Ba – sân Đá Bạc, ba nghìn khán giả]
Hai đội bằng điểm. Đội thắng lên Hạng Nhì. Hoà thì Hoàng Gia Đông Sơn lên nhờ hiệu số.
Khán đài gỗ không đủ chỗ. Người ta trèo lên cả mái tôn nhà văn hoá để xem.
**Lã Tuấn:** Lượt đi tôi cho cậu ăn may với đội dự bị. Hôm nay Đặng Phi Long ra sân. Hết may rồi.
**{hlv}:** Lượt đi anh cho đội dự bị ra sân vì anh xem thường chúng tôi. Hôm nay anh không còn lý do đó nữa.
**Lực:** Thầy… đầu gối tôi ổn rồi. Cho tôi đá trận cuối. Chỉ trận này thôi.
**{hlv}:** Tôi để dành anh bốn tuần cho đúng hôm nay đấy, anh Lực.
Trên khán đài khách, một người đàn ông cao gần hai mét ngồi khoanh tay. Là Dario Brask.
**Dario:** Tôi chỉ muốn xem ai thắng thôi.

### Thắng
Tiếng còi mãn cuộc vang lên. {doi_nha} lên Hạng Nhì. Ông Đạt ngồi sụp xuống bậc khán đài, ôm mặt khóc.
**Lã Tuấn:** Cậu thắng rồi, kế toán. Nhưng tôi có cách khác để đi lên. Hẹn gặp ở trên kia.
Dario bước xuống, đặt bàn tay to lớn lên vai {hlv}.
**Dario:** Hạng Nhì sẽ cần một trung vệ biết vào bóng. Đầu gối tôi… sẵn sàng rồi.
Dario Brask gia nhập {doi_nha}. Lực bảo đó là món quà lên hạng đẹp nhất anh từng thấy.

### Thua
**Lã Tuấn:** Tiền vẫn thắng, cậu kế toán. Như mọi khi.
Dario đứng dậy rời khán đài. Ở cửa ra, anh quay lại nhìn {hlv} một lần.
**{hlv}:** Đá lại. Lần này ta không để mất một mét cỏ nào.

# Chương 3: Hạng Nhì khắc nghiệt

## Màn 1: Sân khách mười nghìn chỗ

```man
doi_thu: tu_sinh
ten_doi: Than Cẩm Sơn
quoc_gia: vietnam
suc_manh: 66
so_do: 4-4-2
ket_qua: thang
thuong: 2500000
ma: c3-m01
```

```sao
ten: Nông Đức Tài
vi_tri: CB
suc_manh: 72
skill: tank-tackle
gioi_thieu: Trung vệ thợ mỏ của Than Cẩm Sơn. Đá như đào than: chậm, chắc và không bao giờ bỏ cuộc.
```

### Mở đầu
[Cảnh: Sân vận động Cẩm Sơn – mười nghìn chỗ ngồi]
Lần đầu tiên {doi_nha} bước ra một sân vận động thật sự. Khán đài bê tông, cỏ tự nhiên, đèn pha bốn góc.
**Sơn:** Thầy ơi… nhiều người quá.
**{hlv}:** Họ đến xem đội của họ, Sơn. Nhưng chín mươi phút nữa, họ sẽ nhớ tên em.
**Dario:** Hạng Nhì đá rắn hơn. Trung vệ ở đây không ngại va chạm.
**Thu Hà:** Than Cẩm Sơn thắng cả năm trận sân nhà mùa trước. Họ rất ít khi để lọt lưới ở đây.
**Lực:** Tôi đá Hạng Nhì đúng một mùa, mười năm trước. Lần này tôi muốn ở lại lâu hơn.
**{hlv}:** Ta không lên đây để du lịch. Ta lên đây để đi tiếp.

### Thắng
**Ông Đạt:** Thắng trận ra mắt Hạng Nhì! Tôi phải gọi báo cho cả họ hàng!
**Thu Hà:** Đài truyền hình tỉnh xin phỏng vấn thầy đấy.
**{hlv}:** Em trả lời đi. Em hiểu đội này rõ hơn ai hết.

### Thua
Khán giả Cẩm Sơn hát vang. {doi_nha} rời sân trong im lặng.
**Dario:** Chào mừng đến Hạng Nhì. Giờ thì ta học.

## Màn 2: Bản hợp đồng tài trợ

```man
doi_thu: tu_sinh
ten_doi: Dệt Kim Phương Đông
quoc_gia: vietnam
suc_manh: 68
so_do: 4-3-3
ket_qua: thang
ghi_ban_toi_thieu: 2
thuong: 2600000
ma: c3-m02
```

```sao
ten: Quách Thiện
vi_tri: RW
suc_manh: 73
skill: arc-cross
gioi_thieu: Cầu thủ chạy cánh phải của Dệt Kim Phương Đông. Mỗi đường tạt là một lần thủ môn phải đoán.
```

### Mở đầu
[Cảnh: Tầng mười hai, công ty vận tải Hưng Thịnh – nơi {hlv} từng làm việc]
Hai năm sau ngày nghỉ việc, {hlv} quay lại tầng mười hai. Lần này trong bộ đồ thể thao của {doi_nha}.
**Chị Ngân:** Giờ chị là giám đốc rồi đấy. Em đến đây để… xin việc lại à?
**{hlv}:** Em đến xin chị một thứ khác: tên công ty in trên ngực áo đội em.
**Chị Ngân:** Hưng Thịnh tài trợ cho một đội Hạng Nhì? Hội đồng quản trị sẽ hỏi chị lấy gì đảm bảo.
**{hlv}:** Chị đến xem trận gặp Dệt Kim Phương Đông. Nếu đội em ghi từ hai bàn trở lên, chị sẽ có câu trả lời.
**Khánh:** Ông dám ra điều kiện với sếp cũ à? Tôi phục ông thật.
**Chị Ngân:** Hai bàn. Chị nhớ đấy.

### Thắng
**Chị Ngân:** Ngày xưa em nộp báo cáo tồn kho chậm nhất phòng. Hôm nay đội em ghi bàn nhanh nhất giải.
Bản hợp đồng tài trợ ba năm được ký ngay trong phòng thay đồ, trên cái bàn nhựa cũ.
**Ông Đạt:** Tôi mua lại được xe tải rồi! …À không, mua xe buýt cho đội trước đã.

### Thua
**Chị Ngân:** Một bàn chưa đủ thuyết phục hội đồng, em ạ. Chị cho em thêm một cơ hội.
{hlv} gật đầu. Ở văn phòng hay ở sân cỏ, cơ hội thứ hai đều quý như nhau.

## Màn 3: Học viện đầu tiên

```man
doi_thu: tu_sinh
ten_doi: Học viện Rồng Vàng
quoc_gia: vietnam
suc_manh: 69
so_do: 4-3-3
ket_qua: thang
thuong: 2700000
ma: c3-m03
```

```sao
ten: Tô Hoài Bắc
vi_tri: CAM
suc_manh: 74
skill: dribble-magic
gioi_thieu: Viên ngọc mười tám tuổi của Học viện Rồng Vàng, được gọi là "cậu bé không biết mất bóng".
```

### Mở đầu
[Cảnh: Bãi đất trống sau sân vận động Đá Bạc]
Tiền tài trợ đầu tiên không đi vào lương. {hlv} dùng nó để san phẳng bãi đất sau sân, trồng cỏ, dựng hai khung thành nhỏ.
**{hlv}:** Từ hôm nay, đây là học viện {doi_nha}. Ba mươi em nhỏ, mỗi chiều tập hai tiếng.
**Thầy Sĩ:** Cậu biết Học viện Rồng Vàng ở tỉnh bên không? Họ có ba trăm học viên, sân tập như châu Âu.
**{hlv}:** Em biết. Tuần này đội một gặp họ, để khánh thành học viện của mình.
**Thầy Sĩ:** Cậu định cho ba mươi đứa nhỏ xem đội cậu thua à?
**{hlv}:** Em định cho chúng xem đội em không bao giờ cúi đầu.
**Thu Hà:** Ba mươi đứa nhỏ được phát áo rồi. Đứa nào cũng đòi ngồi hàng đầu.

### Thắng
Ba mươi đứa trẻ tràn xuống sân sau tiếng còi mãn cuộc, xin chữ ký từng người. Có đứa xin cả chữ ký của {hlv}.
**Sơn:** Thầy ơi, ngày xưa em cũng đứng ngoài nhìn như tụi nhỏ. Giờ tụi nhỏ nhìn em.
**{hlv}:** Thì đừng bao giờ để tụi nhỏ thất vọng, Sơn.

### Thua
Mấy đứa nhỏ vẫn vỗ tay, dù đội nhà thua.
**Thầy Sĩ:** Bọn trẻ không cần cậu thắng. Nhưng cậu cần thắng cho chúng xem. Đá lại.

## Màn 4: Những người săn tài năng

```man
doi_thu: tu_sinh
ten_doi: Biên Phòng Tây Bắc
quoc_gia: vietnam
suc_manh: 70
so_do: 5-4-1
ket_qua: thang
cach_biet: 2
thuong: 2800000
ma: c3-m04
```

```sao
ten: Hà Quang Lĩnh
vi_tri: GK
suc_manh: 76
skill: iron-grip
gioi_thieu: Thủ môn của Biên Phòng Tây Bắc, giữ sạch lưới tám trận liên tiếp.
```

### Mở đầu
[Cảnh: Khán đài sân Đá Bạc – hàng ghế VIP mới lắp]
Ba người đàn ông mặc vest ngồi hàng ghế VIP, tay cầm sổ. Họ không đến xem {doi_nha}. Họ đến xem Sơn.
**Thu Hà:** Hai đội Hạng Nhất và một đội ở giải Vô địch Quốc gia. Đều hỏi giá Sơn.
**Sơn:** Thầy ơi… em có phải đi không?
**{hlv}:** Em muốn đi không?
**Sơn:** Em muốn ở lại. Nhưng nhà em cần tiền, bố em vừa ốm.
{hlv} không trả lời ngay. Anh nhớ những năm mình gác đam mê lại để đi làm nuôi gia đình.
**{hlv}:** Hôm nay em đá cho tốt. Chuyện còn lại, thầy và ông Đạt lo. Em không phải chọn giữa gia đình và bóng đá.
**Thu Hà:** Biên Phòng Tây Bắc giữ sạch lưới tám trận. Muốn thắng cách biệt hai bàn, ta phải vượt qua thủ môn giỏi nhất giải.

### Thắng
Sơn chạy như gió núi suốt chín mươi phút. Ba người mặc vest rời khán đài từ phút tám mươi.
**Ông Đạt:** Tôi ký hợp đồng mới cho Sơn rồi: lương gấp ba, cộng tiền chữa bệnh cho bố nó. Tiền tài trợ của cô Ngân đấy.
**Sơn:** Thầy ơi… em ở lại! Em ở lại với {doi_nha}!

### Thua
**Sơn:** Em xin lỗi thầy. Em mải nghĩ chuyện nhà.
**{hlv}:** Không sao. Chuyện nhà em, thầy lo. Chuyện sân cỏ, ta làm lại.

## Màn 5: Phong bì dưới gầm bàn

```man
doi_thu: tu_sinh
ten_doi: Ngân Hà Phương Nam
quoc_gia: vietnam
suc_manh: 72
so_do: 4-4-2
ket_qua: thang
thuong: 3000000
the: training_card_m
ma: c3-m05
```

```sao
ten: Châu Khải Minh
vi_tri: CAM
suc_manh: 77
skill: kaiser-shot
gioi_thieu: Số 10 điệu nghệ của Ngân Hà Phương Nam, đá hay nhất khi bị la ó nhiều nhất.
```

### Mở đầu
[Cảnh: Quán cà phê vắng – tối thứ Năm]
Một người đàn ông lạ đặt chiếc phong bì dày cộm lên bàn, đẩy về phía {hlv}.
**Người lạ:** Thứ Bảy gặp Ngân Hà Phương Nam. Thua cách biệt một bàn thôi. Không ai biết đâu.
**{hlv}:** Tôi biết. Ba mươi đứa nhỏ ở học viện cũng sẽ biết. Cất đi.
[Cảnh: Phòng thay đồ – sáng thứ Bảy]
Tin đồn lan nhanh hơn {hlv} tưởng. Báo mạng giật tít: "HLV {doi_nha} bị nghi dàn xếp tỉ số?"
**Khánh:** Ông đừng lo. Hội cổ động viên tin ông. Tôi in sẵn băng rôn: "BÓNG ĐÁ SẠCH – ĐÁ BẠC".
**Dario:** Ở châu Âu tôi từng thấy chuyện này. Cách duy nhất để bịt miệng họ là thắng.
**{hlv}:** Không chỉ thắng. Thắng sạch, đá đẹp, để ai xem cũng hiểu đội này không bán.

### Thắng
Chiến thắng được đăng trên trang nhất báo tỉnh, kèm bức ảnh băng rôn của Khánh.
**Thu Hà:** Ban tổ chức giải đã vào cuộc. Người đưa phong bì bị bắt rồi, thầy ạ.
**{hlv}:** Vậy thì từ giờ ta chỉ cần lo một việc: bóng đá.

### Thua
Một tin nhắn lạ gửi đến: "Thua thì vẫn thua, sao không nhận tiền?"
{hlv} xoá tin nhắn. Rồi anh gọi cả đội ra sân tập lúc năm giờ sáng.

## Màn 6: Chuyến xe đêm xuyên miền Trung

```man
doi_thu: tu_sinh
ten_doi: Cát Trắng Miền Trung
quoc_gia: vietnam
suc_manh: 73
so_do: 3-5-2
ket_qua: khong_thua
thuong: 3000000
ma: c3-m06
```

```sao
ten: Ông Văn Thìn
vi_tri: CM
suc_manh: 77
skill: tank-tackle
gioi_thieu: Tiền vệ đánh chặn của Cát Trắng Miền Trung, chạy mười hai cây số mỗi trận.
```

### Mở đầu
[Cảnh: Xe buýt của câu lạc bộ – mười bốn tiếng trên quốc lộ]
Chiếc xe buýt mới mua bằng tiền tài trợ, sơn màu của {doi_nha}. Ông Đạt tự tay lái chặng đầu.
**Ông Đạt:** Ngày xưa tôi lái xe tải chở gạch. Giờ chở cả một đội bóng. Đời lạ thật.
**Tiago:** Ở Brazil tôi từng đi xe buýt hai mươi tiếng để đá một trận. Mười bốn tiếng thì nhằm nhò gì.
**Thu Hà:** Cát Trắng đá trên sân pha cát, nắng gió. Sau mười bốn tiếng ngồi xe, chân ta sẽ nặng.
**{hlv}:** Vậy hôm nay ta không cần thắng. Ta cần mang một điểm về. Giữ cự ly, đừng đua tốc độ với họ.
**Lực:** Không thua ở một sân khách đường xa mới là đội mạnh thật sự. Hồi tôi còn trẻ, đội tôi chưa làm được lần nào.

### Thắng
**Lực:** Một điểm sau mười bốn tiếng ngồi xe. Tôi già rồi mà vẫn muốn nhảy cẫng lên.
Trên chuyến xe về, cả đội hát vang những bài hát quê của Sơn. Dario học thuộc được nửa bài.
**{hlv}:** Ghi lại đi Hà. Đội này đã biết đi đường xa.

### Thua
Mười bốn tiếng đường về, không ai nói câu nào.
**{hlv}:** Lần sau ta xuất phát sớm một ngày. Ta sai ở khâu chuẩn bị, không phải ở cầu thủ.

## Màn 7: Bị dẫn trước

```man
doi_thu: tu_sinh
ten_doi: Hổ Xám Tây Nguyên
quoc_gia: vietnam
suc_manh: 72
so_do: 4-3-3
ket_qua: thang
nguoc_dong: co
thuong: 3100000
ma: c3-m07
```

```sao
ten: Đàm Khắc Vũ
vi_tri: ST
suc_manh: 78
skill: lightning-dribble
gioi_thieu: Mũi nhọn của Hổ Xám Tây Nguyên, thường ghi bàn ngay trong mười lăm phút đầu.
```

### Mở đầu
[Cảnh: Phòng họp chiến thuật – đêm trước trận]
**Thu Hà:** Hổ Xám có một thói quen lạ: họ ghi bàn sớm, rồi lùi hết về phòng ngự.
**{hlv}:** Vậy nếu họ ghi trước, ta đừng hoảng. Họ lùi về là lúc ta dâng lên.
**Thầy Sĩ:** Cậu đang dạy cầu thủ cách bị dẫn trước đấy à?
**{hlv}:** Em dạy họ cách không sợ bị dẫn trước, thầy ạ. Đội nào muốn lên Hạng Nhất cũng phải biết lội ngược dòng.
**Thầy Sĩ:** Vậy trận này, tôi muốn xem đội cậu lội ngược dòng thật.
**Dario:** Để họ ghi trước? Thầy điên rồi. Nhưng… tôi tin thầy.
Mục tiêu nghe thật liều lĩnh. Nhưng {hlv} muốn đội mình học bài học khó nhất: đứng dậy sau cú ngã.

### Thắng
Bị dẫn trước, rồi lội ngược dòng. Khán đài Đá Bạc như nổ tung.
**Thầy Sĩ:** Tôi dạy hai mươi khoá huấn luyện viên. Chưa học trò nào dám đặt mục tiêu như thế. Cậu là người đầu tiên làm được.
**{hlv}:** Tại thầy dạy em đừng sợ mà.

### Thua
**Dario:** Bị dẫn trước thì dễ. Lật ngược mới khó.
**{hlv}:** Thế nên ta mới tập. Làm lại.

## Màn 8: Mùa đông ở Đá Bạc

```man
doi_thu: tu_sinh
ten_doi: Băng Giá Hoàng Liên
quoc_gia: vietnam
suc_manh: 75
so_do: 4-5-1
ket_qua: thang
giu_sach_luoi: co
thuong: 3200000
ma: c3-m08
```

```sao
ten: Vũ Thanh Bình
vi_tri: LW
suc_manh: 80
skill: crescent-shot
gioi_thieu: Cầu thủ chạy cánh trái của Băng Giá Hoàng Liên. Cứa lòng vào góc xa là thương hiệu của anh ta.
```

### Mở đầu
[Cảnh: Sân Đá Bạc – sương muối phủ trắng mặt cỏ]
Nhiệt độ năm độ. Dario và Tiago mặc ba lớp áo vẫn run. Sơn thì đi dép lê ra sân như ngày thường.
**Tiago:** Ở Brazil chưa bao giờ lạnh thế này! Chân tôi thành đá rồi!
**Sơn:** Trên bản em còn lạnh hơn nữa cơ. Anh chạy nhiều vào là ấm.
**Thu Hà:** Băng Giá Hoàng Liên quen đá trời lạnh. Họ cứa lòng từ cánh trái rất nguy hiểm.
**Lực:** Mùa này là mùa cuối của tôi ở Hạng Nhì. Tôi muốn thêm một trận sạch lưới.
**Dario:** Anh Lực, hôm nay anh chỉ huy, tôi làm bức tường. Không bóng nào qua được.
**{hlv}:** Hai người là hàng thủ tốt nhất tôi từng có. Giữ sạch lưới, rồi ta về uống trà gừng.

### Thắng
Sạch lưới. Lực và Dario đập tay nhau, hai bàn tay đỏ lựng vì lạnh.
**Lực:** Thầy biết không, tôi định giải nghệ cuối mùa này. Nhưng giờ… tôi muốn đá thêm một năm. Lên Hạng Nhất.
**{hlv}:** Vậy thì ta cùng lên, anh Lực.

### Thua
**Lực:** Lọt một bàn. Lạnh quá, tôi chậm mất nửa nhịp.
**Dario:** Không phải anh. Tôi cũng chậm. Làm lại thôi.

## Màn 9: Người gác đền bị lãng quên

```man
doi_thu: tu_sinh
ten_doi: Waldbach 09
quoc_gia: germany
suc_manh: 77
so_do: 4-4-2
ngoi_sao: Oren Kastell
ket_qua: thang
ghi_ban_toi_thieu: 2
thuong: 3300000
ma: c3-m09
```

### Mở đầu
[Cảnh: Tập huấn mùa đông ở Đức – chuyến đi do Hưng Thịnh tài trợ]
Lần đầu tiên {doi_nha} ra nước ngoài. Mười ngày tập huấn ở một thị trấn nhỏ phía nam nước Đức, tuyết phủ trắng mái nhà.
**Chị Ngân:** Hưng Thịnh trả tiền chuyến này, nhưng chị không trả vé về cho đứa nào thua giao hữu đâu nhé.
**Thu Hà:** Trận giao hữu cuối gặp Waldbach 09, đội hạng năm của Đức. Thủ môn của họ… thầy xem số liệu này đi.
**{hlv}:** Oren Kastell, ba mươi tuổi. Từng bắt chính ở hạng hai, rồi câu lạc bộ phá sản. Từ đó trôi dạt xuống hạng năm.
**Thu Hà:** Tỉ lệ cứu thua của anh ta cao hơn mọi thủ môn hạng hai. Ở hạng năm thì chẳng ai để ý.
[Cảnh: Sân tập phủ tuyết – trước trận]
**Oren:** Một đội bóng từ Việt Nam? Các anh đi xa thế chỉ để thua tôi à?
**{hlv}:** Chúng tôi đi xa thế để tìm một thủ môn. Hôm nay đội tôi sẽ thử ghi hai bàn vào lưới anh.
**Oren:** Hai bàn? Cả mùa này chưa ai ghi nổi hai bàn vào lưới tôi trong một trận.

### Thắng
**Oren:** Hai bàn… Đội anh chuyền nhanh đến mức tôi không kịp đọc hướng sút.
**{hlv}:** Anh vẫn cứu được những cú mà thủ môn khác không chạm nổi. Thu Hà đếm rồi.
**Oren:** Ai cũng quên tôi. Còn anh thì đếm từng pha cứu thua của tôi. …Cho tôi suy nghĩ.

### Thua
**Oren:** Thấy chưa? Không ai qua được tôi.
**{hlv}:** Chưa qua được thôi. Còn một ngày nữa mới về nước, ta đá lại.

## Màn 10: Lên Hạng Nhất

```man
doi_thu: tu_sinh
ten_doi: Phong Vân Kinh Bắc
quoc_gia: vietnam
suc_manh: 78
so_do: 4-3-3
ket_qua: thang
thuong: 3500000
the: training_card_l
cau_thu: Oren Kastell
ma: c3-m10
```

```sao
ten: Vương Đình Kiên
vi_tri: ST
suc_manh: 84
skill: kaiser-shot
gioi_thieu: Vua phá lưới Hạng Nhì, được gọi là "cỗ máy dứt điểm" của Phong Vân Kinh Bắc.
```

### Mở đầu
[Cảnh: Vòng cuối Hạng Nhì – sân Đá Bạc mới nâng cấp, tám nghìn chỗ]
Thắng là lên Hạng Nhất. Hoà là đá play-off. Thua là ở lại.
**Thu Hà:** Vương Đình Kiên ghi hai mươi hai bàn mùa này. Mười lần sút thì sáu lần trúng đích.
**Lực:** Thầy, cho tôi kèm cậu ta. Tôi chỉ cần chín mươi phút cuối cùng ở Hạng Nhì.
**{hlv}:** Anh Lực, Dario, hai người là bức tường. Nhưng bức tường nào cũng cần một người đứng sau nó.
Đúng lúc đó, điện thoại của {hlv} rung. Tin nhắn của Oren Kastell: "Tôi vừa hạ cánh. Nếu đội anh lên Hạng Nhất hôm nay, tôi ký."
**{hlv}:** Các cậu nghe rồi đấy. Có một thủ môn đang ngồi trên khán đài chờ chúng ta.
**Sơn:** Vậy thì thắng thôi thầy!

### Thắng
{doi_nha} lên Hạng Nhất. Thị trấn Đá Bạc thức trắng đêm, tiếng trống của ông cụ năm nào vang tới sáng.
Oren Kastell bước xuống từ khán đài, lấy trong túi ra một đôi găng tay cũ, đưa cho {hlv}.
**Oren:** Tôi giữ đôi găng này từ ngày bị bỏ rơi. Giờ nó là của {doi_nha}.
Oren Kastell gia nhập {doi_nha}. Hàng thủ có Dario, khung thành có Oren: Hạng Nhất, {doi_nha} đến đây.

### Thua
**Oren:** Tôi vẫn sẽ chờ. Nhưng đừng bắt tôi chờ lâu.
{hlv} tập trung cả đội giữa sân. Ta đá lại, và lần này cho Oren thấy.

# Chương 4: Hạng Nhất và giấc mơ V-League

## Màn 1: Ống kính truyền hình

```man
doi_thu: tu_sinh
ten_doi: Hải Âu Vịnh Ngọc
quoc_gia: vietnam
suc_manh: 72
so_do: 4-4-2
ket_qua: thang
thuong: 3500000
ma: c4-m01
```

```sao
ten: Lạc Văn Hào
vi_tri: RM
suc_manh: 78
skill: lightning-dribble
gioi_thieu: Cầu thủ chạy cánh nhanh nhất Hạng Nhất, từng bị bắt việt vị mười lần trong một trận.
```

### Mở đầu
[Cảnh: Sân Đá Bạc – xe truyền hình trực tiếp đỗ ngoài cổng]
Lần đầu tiên trận đấu của {doi_nha} được truyền hình trực tiếp toàn quốc. Bình luận viên gọi họ là "câu chuyện cổ tích của bóng đá Việt".
**Phóng viên:** HLV {hlv}, anh từng là nhân viên văn phòng. Anh có sợ người ta nói anh chỉ gặp may?
**{hlv}:** Ba mùa giải liền thì không còn là may nữa, chị ạ.
**Khánh:** Hội cổ động viên lên hai nghìn người rồi! Tôi bỏ việc công ty để làm hội trưởng toàn thời gian!
**{hlv}:** Ông cũng bỏ việc à, Khánh?
**Khánh:** Ông dạy tôi đấy chứ ai!
**Thu Hà:** Cả nước đang xem, thầy ạ. Đừng để họ chuyển kênh.

### Thắng
Bình luận viên hét khản cổ. Trên mạng, cái tên {doi_nha} được tìm kiếm nhiều thứ ba cả nước trong ngày.
**Ông Đạt:** Ba đội ở giải Vô địch Quốc gia gọi đến hỏi mua cầu thủ của ta. Tôi bảo: không bán.
**{hlv}:** Chú nói đúng. Ta không bán giấc mơ.

### Thua
**Phóng viên:** Anh nghĩ sao về nhận định "cổ tích đã kết thúc"?
**{hlv}:** Cổ tích không kết thúc ở trang đầu của một chương mới. Hẹn trận sau.

## Màn 2: Mạng lưới tuyển trạch

```man
doi_thu: tu_sinh
ten_doi: Sư Tử Đồng Bằng
quoc_gia: vietnam
suc_manh: 74
so_do: 4-3-3
ket_qua: thang
ghi_ban_toi_thieu: 2
thuong: 3700000
ma: c4-m02
```

```sao
ten: Thái Bảo Lâm
vi_tri: CDM
suc_manh: 79
skill: eagle-eye
gioi_thieu: Tiền vệ trụ của Sư Tử Đồng Bằng, chuyền dài bốn mươi mét như đặt bằng tay.
```

### Mở đầu
[Cảnh: Phòng phân tích – một căn phòng nhỏ treo kín bản đồ Việt Nam]
Trên bản đồ có hai mươi chiếc đinh ghim đỏ. Mỗi chiếc là một học trò cũ của thầy Sĩ, giờ làm huấn luyện viên ở khắp các tỉnh.
**Thầy Sĩ:** Hai mươi người này sẽ là đôi mắt của cậu. Cậu không thể tự mình đi khắp nước tìm cầu thủ.
**{hlv}:** Em cảm ơn thầy. Tháng nào em cũng sẽ đọc hết báo cáo của họ.
**Thu Hà:** Em làm phần mềm chấm điểm rồi: báo cáo nào có cầu thủ trên bảy điểm sẽ tự báo về điện thoại thầy.
**{hlv}:** Hà này, nếu không có em, đội này vẫn còn đang đá sân đất.
**Thu Hà:** Em biết mà. Thầy nhớ tăng lương cho em đấy.
**Thầy Sĩ:** Trận gặp Sư Tử Đồng Bằng, ba học trò của tôi sẽ ngồi khán đài. Cho họ thấy đội cậu tấn công thế nào.

### Thắng
Ba huấn luyện viên tỉnh gửi báo cáo ngay trong đêm. Một báo cáo có dòng in đậm: "Cầu thủ chạy cánh người Brazil, bị lãng quên ở Đất Mũi."
**{hlv}:** Hà, lưu cái này lại. Ưu tiên số một.
**Thu Hà:** Em lưu rồi. Anh ta tên là Caio Venturim.

### Thua
**Thầy Sĩ:** Học trò tôi báo cáo: "Đội {doi_nha} đá chưa dứt khoát." Cậu nghe có quen không?
{hlv} gật đầu. Câu đó nghe quen thật.

## Màn 3: Lã Tuấn trở lại

```man
doi_thu: tu_sinh
ten_doi: Hoàng Gia Đông Sơn
quoc_gia: vietnam
suc_manh: 75
so_do: 4-3-3
ket_qua: khong_thua
thuong: 3800000
ma: c4-m03
```

```sao
ten: Đặng Phi Long
vi_tri: ST
suc_manh: 81
skill: shoot-thunder
gioi_thieu: Vẫn là cú sút sấm sét ấy, giờ đã ở Hạng Nhất. Anh ta chưa quên trận thua ở Đá Bạc.
```

### Mở đầu
[Cảnh: Sân Đông Sơn – khán đài mới xây, mái che kính]
Hoàng Gia Đông Sơn đã mua lại suất Hạng Nhất của một câu lạc bộ giải thể. Họ có sân mới, cầu thủ mới, và vẫn là Lã Tuấn.
**Lã Tuấn:** Lại gặp nhau rồi, cậu kế toán. Tôi đã bảo hẹn gặp ở trên này mà.
**{hlv}:** Anh đi thang máy, chúng tôi leo cầu thang. Nhưng giờ thì ta đứng cùng một tầng.
**Lã Tuấn:** Đẹp lời đấy. Đặng Phi Long đã chờ trận này cả năm rồi.
**Dario:** Phi Long à? Tôi cũng chờ.
**Thu Hà:** Hoàng Gia mạnh hơn ta về đội hình. Lấy một điểm trên sân họ là kết quả tốt.
**{hlv}:** Không thua. Rồi về sân nhà, ta tính tiếp.

### Thắng
**Lã Tuấn:** …Cậu biết không, mùa trước chủ tịch suýt sa thải tôi vì thua cậu. Năm nay cũng vậy.
**{hlv}:** Anh Tuấn, anh là HLV giỏi. Anh chỉ cần tin cầu thủ của mình hơn tin tiền.
Lã Tuấn không đáp. Nhưng lần đầu tiên, anh ta chủ động bắt tay {hlv}.

### Thua
**Lã Tuấn:** Tiền vẫn thắng, như tôi đã nói.
**{hlv}:** Chưa hết mùa đâu, anh Tuấn.

## Màn 4: Cánh phải không có Sơn

```man
doi_thu: tu_sinh
ten_doi: Mía Đường Tân Hưng
quoc_gia: vietnam
suc_manh: 76
so_do: 5-4-1
ket_qua: thang
thuong: 4000000
ma: c4-m04
```

```sao
ten: Hứa Văn Tài
vi_tri: CB
suc_manh: 81
skill: tank-tackle
gioi_thieu: Thủ lĩnh hàng thủ năm người của Mía Đường Tân Hưng, vào bóng rất rát mà chưa từng nhận thẻ đỏ.
```

### Mở đầu
[Cảnh: Sân bay – sáng sớm]
Sơn được gọi lên đội tuyển U23 quốc gia. Cả đội ra sân bay tiễn, Khánh mang theo băng rôn.
**Sơn:** Thầy ơi, em đi rồi đội làm sao?
**{hlv}:** Đội vẫn là đội, Sơn. Em đi để học thêm, rồi về dạy lại bọn nhỏ ở học viện.
**Sơn:** Em hứa. Thầy giữ chỗ cánh phải cho em nhé.
[Cảnh: Phòng thay đồ – trước trận]
**Thu Hà:** Mía Đường Tân Hưng đá năm hậu vệ. Không có tốc độ của Sơn, ta rất khó xuyên phá.
**Tiago:** Thì để tôi tạt bóng. Họ lùi càng thấp, đường cong của tôi càng có chỗ.
**{hlv}:** Đúng. Hôm nay ta không đi xuyên qua họ. Ta bay qua đầu họ.

### Thắng
Ở trại tập trung U23, Sơn xem trận qua điện thoại, hét to đến nỗi cả phòng phải bịt tai.
Tin nhắn của Sơn: "Thầy ơi, đội mình đá hay quá! Em sẽ về sớm!"
**{hlv}:** Em cứ học cho xong. Cánh phải vẫn để dành cho em.

### Thua
**Tiago:** Không có thằng nhóc, đội mình hụt hẳn một chân.
**{hlv}:** Thì ta tập chạy bằng chân còn lại. Làm lại.

## Màn 5: Khủng hoảng chấn thương

```man
doi_thu: tu_sinh
ten_doi: Thép Đỏ Thái Hưng
quoc_gia: vietnam
suc_manh: 78
so_do: 4-4-2
ket_qua: khong_thua
thuong: 4200000
the: training_card_m
ma: c4-m05
```

```sao
ten: Nghiêm Xuân Bách
vi_tri: CM
suc_manh: 82
skill: dribble-magic
gioi_thieu: Tiền vệ kỹ thuật của Thép Đỏ Thái Hưng, rê bóng trong một mét vuông.
```

### Mở đầu
[Cảnh: Phòng y tế mới của câu lạc bộ – bảy cái giường, bảy cầu thủ chấn thương]
Ba trận trong tám ngày. Lịch thi đấu Hạng Nhất không thương ai.
**Bác sĩ Tâm:** Bảy ca chấn thương, thầy ạ. Tôi chưa bao giờ thấy nhiều thế này.
**Thu Hà:** Quãng chạy của cả đội giảm mười hai phần trăm so với đầu mùa. Các cậu ấy kiệt sức rồi.
**{hlv}:** Lỗi của tôi. Tôi bắt họ chạy như hồi Hạng Ba, mà Hạng Nhất thì khác.
**Oren:** Thầy à, ở Đức chúng tôi có câu: đội mệt thì phải đá thông minh. Hôm nay ta đừng đua, ta giữ.
**{hlv}:** Oren nói đúng. Hôm nay mục tiêu là không thua. Giữ sức, giữ đội hình, giữ niềm tin.

### Thắng
Một điểm quý như vàng. Các cầu thủ nằm vật ra sân, không còn sức đứng dậy ăn mừng.
**{hlv}:** Tuần sau cả đội nghỉ hai ngày. Không ai được ra sân tập, kể cả tôi.
**Thu Hà:** Thầy mà nghỉ được hai ngày, em đi bằng đầu.

### Thua
**Oren:** Không sao. Mệt mà thua là bình thường. Mệt mà bỏ cuộc mới đáng xấu hổ.
{hlv} gật đầu, rồi lập lại lịch tập từ đầu.

## Màn 6: Hai nghìn người hát

```man
doi_thu: tu_sinh
ten_doi: Tàu Ngầm Vịnh Xanh
quoc_gia: vietnam
suc_manh: 79
so_do: 3-5-2
ket_qua: thang
cach_biet: 2
thuong: 4300000
ma: c4-m06
```

```sao
ten: Bạch Quốc Thịnh
vi_tri: CAM
suc_manh: 83
skill: crescent-shot
gioi_thieu: Nhạc trưởng của Tàu Ngầm Vịnh Xanh, cứa lòng từ ngoài vòng cấm như vẽ.
```

### Mở đầu
[Cảnh: Khán đài B sân Đá Bạc – khán đài của hội cổ động viên]
Khánh đứng trên bục, cầm loa. Sau lưng ông là hai nghìn người mặc áo {doi_nha}, mỗi người cầm một tờ giấy chép lời bài hát.
**Khánh:** Hôm nay ta tập bài mới! Bài này tôi viết về ông {hlv}, ai hát sai lời phạt hít đất!
**{hlv}:** Khánh, ông viết bài hát về tôi à?
**Khánh:** Về ông, về ông Đạt, về chiếc xe tải bị bán, về Sơn chân đất. Về tất cả chúng ta.
**Thu Hà:** Tàu Ngầm Vịnh Xanh đá ba trung vệ. Ta cần thắng cách biệt hai bàn để vượt lên vị trí thứ hai.
**{hlv}:** Hai nghìn người hát cho ta. Ta trả họ hai bàn thắng cách biệt.

### Thắng
Hai nghìn người hát bài của Khánh từ phút đầu tiên đến phút cuối cùng. Không ai hát sai lời.
**Khánh:** Ông {hlv}! Tôi khóc rồi đây này! Hội trưởng khóc thì hội viên cũng được khóc!
**{hlv}:** Cảm ơn ông, Khánh. Từ ngày đầu tiên, ông là người duy nhất không bảo tôi điên… à không, ông có bảo, nhưng vẫn đi theo tôi.

### Thua
Bài hát vẫn vang lên sau tiếng còi mãn cuộc, chậm hơn, buồn hơn, nhưng không dừng.
**Khánh:** Hát tiếp đi các bạn! Đội mình rồi sẽ thắng!

## Màn 7: Trận cuối của Lực

```man
doi_thu: tu_sinh
ten_doi: Sơn Cước Mây Ngàn
quoc_gia: vietnam
suc_manh: 80
so_do: 4-3-3
ket_qua: thang
giu_sach_luoi: co
thuong: 4500000
ma: c4-m07
```

```sao
ten: Lương Đức Phong
vi_tri: ST
suc_manh: 85
skill: kaiser-shot
gioi_thieu: Tiền đạo số một của Sơn Cước Mây Ngàn. Mùa này đã ghi bàn vào lưới mọi đội Hạng Nhất, trừ {doi_nha}.
```

### Mở đầu
[Cảnh: Phòng thay đồ – trận đấu cuối cùng của Phan Văn Lực]
Ba mươi bảy tuổi, hai mươi năm sự nghiệp. Đầu gối không cho phép nữa: Lực tuyên bố giải nghệ sau trận này.
**Lực:** Thầy biết không, cái ngày thầy đến, tôi đã nghĩ thầy ở không quá ba tháng.
**{hlv}:** Còn tôi đã nghĩ anh sẽ là người đầu tiên đuổi tôi đi.
**Lực:** Ha. Thầy cho tôi đá thêm ba năm, lên hai hạng. Tôi còn đòi gì nữa.
**Dario:** Anh Lực, hôm nay anh đeo băng đội trưởng. Tôi lo hàng thủ, anh chỉ cần chỉ huy.
**Oren:** Một trận sạch lưới cho anh. Tôi hứa.
**{hlv}:** Cả đội nghe đây. Hôm nay ta tiễn một người đã ở lại khi không còn ai ở lại. Không để một quả bóng nào lọt lưới.

### Thắng
Phút 85, {hlv} thay Lực ra. Tám nghìn khán giả đứng dậy vỗ tay suốt hai phút.
Lực cởi băng đội trưởng, quấn lên tay Dario, rồi đi thẳng đến băng ghế, ôm {hlv} thật lâu.
**Lực:** Mùa sau tôi về học viện dạy bọn nhỏ đá trung vệ. Thầy nhận tôi chứ?
**{hlv}:** Học viện để sẵn một cái còi cho anh từ lâu rồi.

### Thua
**Lực:** Lọt một bàn. Thôi, trận cuối cũng không trọn vẹn được.
**Oren:** Không. Tôi đã hứa. Thầy, cho chúng tôi đá lại trận này.

## Màn 8: Đêm trước nước rút

```man
doi_thu: tu_sinh
ten_doi: Bình Minh Đảo Ngọc
quoc_gia: vietnam
suc_manh: 81
so_do: 4-3-3
ket_qua: thang
thuong: 4600000
ma: c4-m08
```

```sao
ten: Âu Dương Hải
vi_tri: LW
suc_manh: 84
skill: shoot-thunder
gioi_thieu: Cầu thủ chạy cánh trái của Bình Minh Đảo Ngọc, sút bằng cả hai chân mạnh như nhau.
```

### Mở đầu
[Cảnh: Sân tập vắng – mười giờ đêm]
Còn ba vòng. {doi_nha} đứng thứ hai, kém đội đầu bảng một điểm, hơn đội thứ ba hai điểm. Hai đội đầu lên thẳng giải Vô địch Quốc gia.
{hlv} ngồi một mình trên băng ghế. Thu Hà mang ra hai cốc trà nóng.
**Thu Hà:** Thầy đang nghĩ gì vậy?
**{hlv}:** Anh nghĩ về cái thùng các-tông hôm rời văn phòng. Trong đó chỉ có cuốn sổ và một tờ giấy báo trúng tuyển. Giờ anh có một đội bóng.
**Thu Hà:** Thầy có cả một thị trấn, thầy ạ.
**{hlv}:** Ừ. Vì thế anh sợ làm họ thất vọng hơn bao giờ hết.
**Thu Hà:** Trận này gặp Bình Minh Đảo Ngọc. Họ đang cần điểm để trụ hạng, sẽ đá như trận cuối cùng.

### Thắng
Ba điểm. {doi_nha} vẫn đứng thứ hai, khoảng cách với đội thứ ba nới rộng.
**Thu Hà:** Báo cáo từ mạng lưới tuyển trạch, thầy ạ. Caio Venturim… đội của anh ta gặp ta ở vòng sau.
**{hlv}:** Vậy thì anh ta sẽ được thấy ta tận mắt.

### Thua
**Thu Hà:** Rơi xuống thứ ba rồi, thầy.
**{hlv}:** Vẫn còn hai vòng. Đá lại, đừng để mất thêm điểm nào.

## Màn 9: Cánh chim cuối bản đồ

```man
doi_thu: tu_sinh
ten_doi: Bão Lửa Đất Mũi
quoc_gia: vietnam
suc_manh: 83
so_do: 4-3-3
ngoi_sao: Caio Venturim
ket_qua: thang
thuong: 4800000
ma: c4-m09
```

### Mở đầu
[Cảnh: Sân Bão Lửa Đất Mũi – cực nam đất nước]
Caio Venturim, hai mươi bảy tuổi, thuận chân trái. Sang Việt Nam ba năm, bị đẩy xuống băng ghế dự bị, rồi bị cho mượn đến tận Đất Mũi.
**Tiago:** Caio! Tôi biết cậu ta. Hồi nhỏ chúng tôi đá cùng một giải trẻ ở Brazil. Cậu ta là thiên tài thật sự.
**{hlv}:** Vậy sao một thiên tài lại ở cuối bản đồ?
**Tiago:** Vì cậu ta không chịu đá cánh phải như HLV muốn. Cậu ta chỉ đá cánh trái, cắt vào trong, cứa lòng. HLV nào cũng bảo cậu ta ích kỷ.
**Thu Hà:** Số liệu nói khác: khi được đá cánh trái, cứ hai trận anh ta có một bàn thắng hoặc một kiến tạo.
**{hlv}:** Một cầu thủ biết chính xác mình giỏi nhất ở đâu. Đó không phải ích kỷ, đó là hiểu mình.
[Cảnh: Đường hầm, trước giờ bóng lăn]
**Caio:** Tiago? Cậu đá cho đội này à? HLV của cậu là gã từng làm kế toán đúng không?
**Tiago:** Gã kế toán đó là người đầu tiên cho tôi đá đúng vị trí. Xem đội tôi đá đi, Caio.

### Thắng
**Caio:** Cánh trái của đội anh… đang trống.
**{hlv}:** Nó trống vì tôi chờ một cầu thủ biết cắt vào trong và cứa lòng. Không phải cánh phải. Đúng cánh trái.
**Caio:** Anh là HLV đầu tiên nói với tôi câu đó. Vòng cuối, nếu đội anh lên hạng… gọi cho tôi.

### Thua
**Caio:** Thấy chưa, Tiago? Đội nhỏ thì mãi là đội nhỏ.
**Tiago:** Chưa xong đâu, Caio. Thầy, cho chúng tôi đá lại.

## Màn 10: Giấc mơ hạng đấu cao nhất

```man
doi_thu: tu_sinh
ten_doi: Thiên Long Thủ Phủ
quoc_gia: vietnam
suc_manh: 84
so_do: 4-3-3
ket_qua: thang
thuong: 5000000
the: training_card_l
cau_thu: Caio Venturim
ma: c4-m10
```

```sao
ten: Ngô Hải Triều
vi_tri: CAM
suc_manh: 88
skill: kaiser-shot
gioi_thieu: Đội trưởng Thiên Long Thủ Phủ, cựu tuyển thủ quốc gia, đã thăng hạng ba lần với ba đội khác nhau.
```

### Mở đầu
[Cảnh: Vòng cuối giải Hạng Nhất – sân Đá Bạc, mười hai nghìn chỗ, chật kín]
Thắng là lên giải Vô địch Quốc gia. Không thắng thì Hoàng Gia Đông Sơn của Lã Tuấn sẽ vượt lên.
Ông Đạt mặc lại chiếc sơ mi trắng của ngày đầu tiên gặp {hlv}. Ông bảo đó là áo may mắn.
Tin nhắn của Lã Tuấn: "Đội tôi đang thắng ở Đông Sơn. Đến lượt cậu."
**Lực:** Tôi không còn ra sân nữa mà hồi hộp hơn cả hồi còn đá. Thầy cố lên.
**Thu Hà:** Ngô Hải Triều là cựu tuyển thủ quốc gia. Anh ta biết cách chơi những trận như thế này hơn bất kỳ ai.
**{hlv}:** Còn ta biết cách chơi cho nhau. Đó là thứ ta luôn có, từ ngày đội chỉ có mười bốn người.
Ở khán đài khách, một người đàn ông da ngăm đội mũ lưỡi trai ngồi lặng lẽ. Lần này là Caio Venturim.
**Tiago:** Thầy ơi, nhìn kìa! Lại là chiêu mũ lưỡi trai của tôi!
**{hlv}:** Thì ta làm như lần trước. Đá cho người đội mũ lưỡi trai thấy ta là ai.

### Thắng
{doi_nha} lên giải Vô địch Quốc gia. Từ sân đất Hạng Ba đến hạng đấu cao nhất, chỉ trong ba mùa giải.
Caio đi thẳng vào phòng thay đồ, nơi cả đội đang ướt sũng nước ngọt và nước mắt.
**Caio:** Tiago bảo ở đây người ta để tôi đá cánh trái. Còn giữ chỗ không?
**{hlv}:** Cánh trái đã chờ cậu từ hôm ở Đất Mũi.
Caio Venturim gia nhập {doi_nha}. Ở Đông Sơn, Lã Tuấn tắt điện thoại, mỉm cười một mình.

### Thua
Tin nhắn của Lã Tuấn: "Hẹn gặp ở giải Vô địch Quốc gia. À quên, chỉ mình tôi thôi."
{hlv} cất điện thoại. Mùa giải chưa kết thúc cho đến khi anh nói nó kết thúc. Đá lại.

# Chương 5: Đỉnh cao

## Màn 1: Bốn mươi nghìn khán giả

```man
doi_thu: tu_sinh
ten_doi: Đại Bàng Kinh Kỳ
quoc_gia: vietnam
suc_manh: 78
so_do: 4-3-3
ket_qua: khong_thua
thuong: 5000000
ma: c5-m01
```

```sao
ten: Kha Vĩnh Phúc
vi_tri: CB
suc_manh: 84
skill: eagle-eye
gioi_thieu: Trung vệ đội trưởng của Đại Bàng Kinh Kỳ, ba lần vô địch quốc gia.
```

### Mở đầu
[Cảnh: Sân vận động Kinh Kỳ – bốn mươi nghìn chỗ]
Vòng 1 giải Vô địch Quốc gia. Đối thủ là nhà đương kim vô địch, trên sân của họ.
**Sơn:** Thầy… bốn mươi nghìn người. Em đếm không xuể.
**{hlv}:** Đừng đếm, Sơn. Ngày đầu ở Đá Bạc chỉ có ba trăm người, và em vẫn đá như có ba vạn.
**Caio:** Bóng đá vẫn là bóng đá. Mười một người, một quả bóng, hai khung thành.
**Oren:** Tôi từng bắt chính ở sân năm mươi nghìn chỗ. Tin tôi đi, khi bóng lăn, chẳng ai nghe thấy tiếng khán đài nữa.
**Thu Hà:** Đại Bàng Kinh Kỳ chưa thua trận sân nhà nào trong hai mùa. Không thua đã là một cột mốc.
**{hlv}:** Vậy ta bắt đầu bằng một cột mốc.

### Thắng
Không thua nhà vô địch trên sân của họ. Báo chí cả nước chạy cùng một dòng tít: "Tân binh không biết sợ".
**Ông Đạt:** Tôi ngồi khán đài VIP mà chân run như hồi lần đầu lái xe tải.
**{hlv}:** Chú quen dần đi. Chú sẽ còn ngồi đó nhiều lắm.

### Thua
**Kha Vĩnh Phúc:** Chào mừng đến giải Vô địch Quốc gia, tân binh.
{hlv} bắt tay anh ta, mỉm cười: "Hẹn gặp lại, đội trưởng."

## Màn 2: Chiến thắng đầu tiên trên đỉnh

```man
doi_thu: tu_sinh
ten_doi: Thần Tài Sông Hàn
quoc_gia: vietnam
suc_manh: 80
so_do: 4-4-2
ket_qua: thang
thuong: 5300000
ma: c5-m02
```

```sao
ten: Lữ Thành Công
vi_tri: ST
suc_manh: 86
skill: lightning-dribble
gioi_thieu: Tiền đạo tốc độ của Thần Tài Sông Hàn, bản hợp đồng kỷ lục của mùa giải.
```

### Mở đầu
[Cảnh: Phòng họp báo – trước trận sân nhà đầu tiên ở giải Vô địch Quốc gia]
**Phóng viên:** Anh {hlv}, đội anh có tổng giá trị đội hình thấp nhất giải. Anh có nghĩ mình trụ hạng được không?
**{hlv}:** Tôi không đếm giá trị đội hình. Tôi đếm số người đã ở lại khi đội còn đá sân đất. Con số đó cao nhất giải.
**Chị Ngân:** Hưng Thịnh gia hạn tài trợ năm năm. Em cứ lo đá, chị lo phần tiền.
**Khánh:** Hội cổ động viên giờ có mười nghìn người, có chi hội ở ba thành phố lớn và… một người ở Brazil, là mẹ của Tiago.
**Tiago:** Mẹ tôi thức ba giờ sáng để xem đấy. Thắng trận này cho bà ấy ngủ ngon nhé.
**{hlv}:** Ta thắng trận đầu tiên ở hạng đấu cao nhất. Cho mẹ Tiago, cho ông Đạt, cho tất cả.

### Thắng
Chiến thắng đầu tiên ở giải Vô địch Quốc gia. Ở Brazil, mẹ của Tiago gửi một tin nhắn thoại chỉ toàn tiếng hét.
**Tiago:** Bà ấy bảo: "Cảm ơn ông HLV văn phòng!"
**{hlv}:** Nói với bác là con cảm ơn bác đã sinh ra một hậu vệ biết tạt bóng.

### Thua
**Phóng viên:** Anh vẫn nghĩ mình trụ hạng được chứ?
**{hlv}:** Tôi nghĩ mình thắng được trận sau. Mỗi lần một trận thôi.

## Màn 3: Cúp Quốc gia – lần cuối với Lã Tuấn

```man
doi_thu: tu_sinh
ten_doi: Hoàng Gia Đông Sơn
quoc_gia: vietnam
suc_manh: 82
so_do: 4-3-3
ket_qua: thang
thuong: 5600000
ma: c5-m03
```

```sao
ten: Đặng Phi Long
vi_tri: ST
suc_manh: 86
skill: shoot-thunder
gioi_thieu: Lần thứ ba đối đầu {doi_nha}. Cú sút sấm sét của Phi Long giờ là mạnh nhất Hạng Nhất.
```

### Mở đầu
[Cảnh: Cúp Quốc gia, vòng 1/8 – sân Đông Sơn]
Lã Tuấn ở lại Hạng Nhất thêm một mùa. Nhưng ở Cúp Quốc gia, hạng đấu không còn ý nghĩa.
**Lã Tuấn:** Cậu biết không, cả mùa hè tôi chỉ nghĩ đến một trận. Trận này.
**{hlv}:** Tôi cũng vậy, anh Tuấn. Anh là đối thủ khiến tôi giỏi lên nhiều nhất.
**Lã Tuấn:** Đừng có tâng bốc tôi. …Mà nói thật, tôi cũng vậy.
**Dario:** Phi Long. Lại là anh ta. Hôm nay tôi không cho anh ta chạm bóng trong vòng cấm.
**Thu Hà:** Hoàng Gia dồn toàn lực cho trận này, họ không giữ sức cho giải Hạng Nhất. Đây là trận chung kết của họ.
**{hlv}:** Thì ta tôn trọng họ bằng cách đá như một trận chung kết.

### Thắng
**Lã Tuấn:** Được rồi. Tôi chịu thua cậu thêm một lần. Từ giờ tôi không gọi cậu là kế toán nữa.
**{hlv}:** Thế anh gọi tôi là gì?
**Lã Tuấn:** HLV {hlv}. Đi tiếp đi. Vô địch cúp này cho tôi đỡ nhục.

### Thua
**Lã Tuấn:** Cuối cùng cũng thắng được cậu một lần!
**{hlv}:** Chúc mừng anh, anh Tuấn. Nhưng cúp còn dài, và tôi muốn đá lại.

## Màn 4: Đất khách Hàn Quốc

```man
doi_thu: tu_sinh
ten_doi: Daegeum Tigers
quoc_gia: south-korea
suc_manh: 83
so_do: 4-4-2
ket_qua: thang
ghi_ban_toi_thieu: 2
thuong: 5900000
ma: c5-m04
```

```sao
ten: Baek Seung-ho
vi_tri: CM
suc_manh: 88
skill: tank-tackle
gioi_thieu: Tiền vệ trụ của Daegeum Tigers, được báo chí Hàn Quốc gọi là "máy cày giữa sân".
```

### Mở đầu
[Cảnh: Sân bay quốc tế – chuyến bay sang Hàn Quốc]
Đứng thứ hai sau lượt đi, {doi_nha} giành suất dự vòng loại Cúp CLB Đông Á. Lần đầu tiên câu lạc bộ đá một trận quốc tế chính thức.
**Ông Đạt:** Sáu mươi hai tuổi tôi mới làm hộ chiếu. Cả đời chưa bao giờ nghĩ sẽ cần đến nó.
**Thu Hà:** Daegeum Tigers chạy rất nhiều, pressing từ phút đầu. Họ thắng chủ yếu nhờ thể lực.
**{hlv}:** Vậy ta chuyền một chạm, chuyền nhanh hơn họ chạy. Và ta cần ghi hai bàn trên đất khách: mang lợi thế về nhà là đi được nửa đường.
**Sơn:** Thầy ơi, ở đây lạnh như trên bản em!
**Caio:** Lạnh thì sút cho nóng người. Tôi có cảm giác hôm nay là ngày của cánh trái.

### Thắng
Hai bàn trên đất Hàn. Báo chí Hàn Quốc gọi {doi_nha} là "đội bóng thị trấn nhỏ đá như một dàn nhạc".
**Thu Hà:** Lượt về chỉ còn là thủ tục thôi, thầy ạ. Ta vào vòng bảng rồi.
**{hlv}:** Đừng nói chữ "thủ tục". Tôn trọng đối thủ đến phút cuối cùng.

### Thua
**Ông Đạt:** Hộ chiếu làm rồi, phải đá cho đáng chứ.
{hlv} xem lại băng hình ngay trên máy bay. Lần sau, mọi thứ phải khác.

## Màn 5: Gió biển Nhật Bản

```man
doi_thu: tu_sinh
ten_doi: Shiokaze Minato FC
quoc_gia: japan
suc_manh: 85
so_do: 4-3-3
ket_qua: khong_thua
thuong: 6200000
the: training_card_m
ma: c5-m05
```

```sao
ten: Mizuhara Sota
vi_tri: RW
suc_manh: 90
skill: crescent-shot
gioi_thieu: Cầu thủ chạy cánh phải của Shiokaze Minato, ứng viên Cầu thủ hay nhất Nhật Bản mùa này.
```

### Mở đầu
[Cảnh: Cúp CLB Đông Á, vòng bảng – sân Shiokaze Minato, Nhật Bản]
Đối thủ đầu tiên ở vòng bảng là đội đứng thứ ba Nhật Bản, trên sân của họ, trước ba mươi nghìn khán giả ngồi ngay ngắn.
**Sơn:** Thầy ơi, khán giả ở đây không la ó. Đội mình chuyền hay họ cũng vỗ tay.
**{hlv}:** Đó là văn hoá bóng đá, Sơn. Một ngày nào đó, khán đài Đá Bạc cũng sẽ như vậy.
**Thu Hà:** Shiokaze chuyền chính xác chín mươi phần trăm. Họ không mất bóng, họ chỉ chờ ta mất bóng.
**Oren:** Mizuhara thích cứa lòng vào góc xa. Tôi đã xem mười trận của cậu ta. Cứ để cậu ta sút, tôi chờ.
**{hlv}:** Mang về một điểm từ Nhật Bản là kết quả lịch sử. Hôm nay không thua là đủ.

### Thắng
Một điểm trên đất Nhật. Ba mươi nghìn khán giả đứng dậy vỗ tay cho cả hai đội.
**Mizuhara Sota:** HLV, đội của anh… rất khó chịu. Theo nghĩa tốt nhất.
**{hlv}:** Cảm ơn. Đó là lời khen hay nhất tôi từng nhận.

### Thua
Khán giả vẫn vỗ tay tiễn {doi_nha} rời sân.
**Oren:** Lần sau, tôi sẽ đoán đúng góc của cậu ta. Đá lại thôi.

## Màn 6: Bán kết của hai học trò

```man
doi_thu: tu_sinh
ten_doi: Phượng Hoàng Cố Đô
quoc_gia: vietnam
suc_manh: 86
so_do: 4-3-3
ket_qua: thang
thuong: 6500000
ma: c5-m06
```

```sao
ten: Tôn Thất Khiêm
vi_tri: CAM
suc_manh: 90
skill: eagle-eye
gioi_thieu: Nhạc trưởng của Phượng Hoàng Cố Đô. Người ta bảo anh ta thấy đường chuyền trước khi đồng đội kịp chạy.
```

### Mở đầu
[Cảnh: Bán kết Cúp Quốc gia – sân trung lập]
Còn hai trận nữa là đến chiếc cúp. Và một giấc mơ mà {hlv} chưa dám nói thành lời.
**Thầy Sĩ:** Cậu biết vì sao tôi đến xem trận này không?
**{hlv}:** Vì thầy muốn thấy học trò vào chung kết?
**Thầy Sĩ:** Vì HLV của Phượng Hoàng Cố Đô cũng là học trò của tôi. Hai học trò đối đầu nhau. Tôi ngồi giữa khán đài, không cổ vũ ai cả.
**{hlv}:** Vậy em sẽ cố cho thầy một trận đấu đẹp.
**Thu Hà:** Tôn Thất Khiêm điều phối mọi đợt tấn công của họ. Muốn thắng, phải bóp nghẹt khu trung tuyến.
**Dario:** Bóp nghẹt là việc của tôi.

### Thắng
{doi_nha} vào chung kết Cúp Quốc gia. Thầy Sĩ đứng dậy giữa khán đài, vỗ tay cho cả hai học trò.
**Thầy Sĩ:** Cậu học được điều tôi chưa từng dạy: làm cho người khác tin.
**{hlv}:** Thầy dạy em đấy chứ. Thầy chỉ không nói ra thôi.

### Thua
**Thầy Sĩ:** Hôm nay học trò kia thắng. Ngày mai thì chưa biết.
{hlv} cúi chào thầy rồi quay về phòng thay đồ. Đá lại.

## Màn 7: Cuộc đua vô địch

```man
doi_thu: tu_sinh
ten_doi: Đại Bàng Kinh Kỳ
quoc_gia: vietnam
suc_manh: 87
so_do: 4-3-3
ket_qua: thang
thuong: 6800000
ma: c5-m07
```

```sao
ten: Mộc Gia Hưng
vi_tri: ST
suc_manh: 91
skill: kaiser-shot
gioi_thieu: Vua phá lưới giải Vô địch Quốc gia hai mùa liền, mũi nhọn của Đại Bàng Kinh Kỳ.
```

### Mở đầu
[Cảnh: Sân Đá Bạc – mười lăm nghìn chỗ sau lần nâng cấp thứ ba]
Lượt về gặp nhà vô địch. Thắng trận này, {doi_nha} chỉ còn kém họ hai điểm. Cuộc đua vô địch chính thức bắt đầu.
**Khánh:** Vé bán hết trong mười phút! Có người xếp hàng từ năm giờ sáng!
**Chị Ngân:** Em biết không, cả công ty chị xin nghỉ chiều nay. Chị duyệt hết.
**{hlv}:** Chị Ngân… ngày xưa em xin nghỉ một buổi chiều mà phải viết ba lá đơn.
**Chị Ngân:** Ngày xưa em chưa dẫn dắt đội bóng đứng thứ hai cả nước.
**Thu Hà:** Lần trước ta không thua họ trên sân khách. Lần này họ sẽ không xem thường ta nữa.
**{hlv}:** Tốt. Ta cũng chẳng muốn bị xem thường thêm lần nào.

### Thắng
Đánh bại nhà vô địch. Khoảng cách trên bảng xếp hạng thu hẹp lại còn hai điểm.
**Kha Vĩnh Phúc:** Lần trước tôi chào mừng anh đến giải đấu. Lần này tôi phải chào mừng anh đến cuộc đua.
**{hlv}:** Cảm ơn đội trưởng. Cuộc đua còn dài.

### Thua
**Mộc Gia Hưng:** Tân binh thì vẫn là tân binh.
{hlv} lặng lẽ ghi tên anh ta vào sổ. Lần sau sẽ khác.

## Màn 8: Lá thư từ châu Âu

```man
doi_thu: tu_sinh
ten_doi: Hải Vương Vịnh Biếc
quoc_gia: vietnam
suc_manh: 89
so_do: 4-4-2
ket_qua: thang
thuong: 7200000
ma: c5-m08
```

```sao
ten: Mẫn Đức Cường
vi_tri: GK
suc_manh: 92
skill: iron-grip
gioi_thieu: Thủ môn số một đội tuyển quốc gia, bức tường cuối cùng của Hải Vương Vịnh Biếc.
```

### Mở đầu
[Cảnh: Văn phòng câu lạc bộ – một lá thư viết bằng tiếng Anh]
Một câu lạc bộ châu Âu gửi lời đề nghị: họ muốn Sơn. Phí chuyển nhượng bằng mười năm ngân sách của {doi_nha}.
**Sơn:** Thầy… em không biết phải làm sao.
**{hlv}:** Em còn nhớ hôm bên bờ suối không? Thầy hỏi em có muốn đá bóng thật không.
**Sơn:** Em nhớ. Em bảo phải hỏi bố mẹ.
**{hlv}:** Lần này em không cần hỏi ai. Em hỏi chính mình: em muốn đi xa đến đâu?
**Sơn:** Em muốn… một ngày nào đó được đá ở châu Âu. Nhưng em muốn vô địch với {doi_nha} trước.
**Ông Đạt:** Vậy thì cuối mùa hẵng đi. Họ chờ được thì chờ. Còn ta, ta còn một mùa giải để đi cùng nhau.
**Thu Hà:** Trận này gặp Hải Vương Vịnh Biếc. Thủ môn của họ là số một đội tuyển, rất khó ghi bàn.

### Thắng
Sơn chạy khắp sân như ngày đầu ở bản Mường Lạn. Cuối trận, cậu chạy đến ôm {hlv}.
**Sơn:** Thầy ơi, em sẽ đi châu Âu. Nhưng sau khi ta nâng cúp. Em hứa.
**{hlv}:** Thầy sẽ tiễn em ra sân bay. Lần này thầy mang băng rôn.

### Thua
**Sơn:** Em mất tập trung. Lá thư cứ hiện ra trong đầu.
**{hlv}:** Gác nó lại sau trận. Bây giờ chỉ có quả bóng thôi. Làm lại.

## Màn 9: Đôi mắt nhìn thấu sân cỏ

```man
doi_thu: tu_sinh
ten_doi: Hoshizora FC
quoc_gia: japan
suc_manh: 90
so_do: 4-3-3
ngoi_sao: Isagi Yoichi
ket_qua: thang
thuong: 7600000
ma: c5-m09
```

### Mở đầu
[Cảnh: Cúp CLB Đông Á, lượt cuối vòng bảng – sân Đá Bạc]
Thắng là vào tứ kết. Đối thủ là Hoshizora FC, nhà vô địch Nhật Bản, với số 10 mà cả châu Á đang nhắc tên: Isagi Yoichi.
**Thu Hà:** Thầy xem đoạn băng này đi. Isagi không chạy nhiều, nhưng lúc nào cũng đứng đúng chỗ bóng sắp đến. Như thể nhìn thấy trước.
**{hlv}:** Cậu ta đọc trận đấu… như một huấn luyện viên.
**Caio:** Tôi từng gặp cậu ta ở một giải trẻ. Đường chuyền của cậu ta xuyên qua cả hàng thủ như không có ai.
**Isagi:** HLV {hlv}? Tôi đã xem băng hình đội anh. Anh dùng khoảng trống rất lạ. Tôi muốn hiểu anh nghĩ gì.
**{hlv}:** Tôi cũng muốn hiểu cậu nghĩ gì. Có lẽ chín mươi phút là đủ.
**Dario:** Thầy, đây là đối thủ mạnh nhất từ trước đến nay. Tim tôi đập nhanh hơn cả hôm lên Hạng Nhì.
**{hlv}:** Tốt. Nghĩa là ta vẫn còn đang leo.

### Thắng
{doi_nha} đánh bại nhà vô địch Nhật Bản. Isagi đứng giữa sân rất lâu, nhìn về phía băng ghế của {hlv}.
**Isagi:** Đội của anh… ai cũng biết người khác sẽ chạy đi đâu. Tôi chưa từng thấy điều đó ở một đội không có siêu sao.
**{hlv}:** Đội tôi có ngôi sao. Chỉ là không ai đứng một mình.
**Isagi:** …Tôi sẽ đến xem trận chung kết Cúp Quốc gia của anh.

### Thua
**Isagi:** Một đội thú vị. Nhưng chưa đủ.
{hlv} ghi vào sổ ba chữ: "Chưa đủ – lúc này." Rồi gạch chân hai chữ cuối.

## Màn 10: Chung kết – Tấm vé đến Siêu cúp REDLOCK

```man
doi_thu: tu_sinh
ten_doi: Đại Bàng Kinh Kỳ
quoc_gia: vietnam
suc_manh: 92
so_do: 4-3-3
ket_qua: thang
thuong: 8000000
the: training_card_l
cau_thu: Isagi Yoichi
ma: c5-m10
```

```sao
ten: Mộc Gia Hưng
vi_tri: ST
suc_manh: 96
skill: kaiser-shot
gioi_thieu: Vua phá lưới, nhà vô địch, và là người duy nhất còn đứng giữa {doi_nha} với Siêu cúp REDLOCK.
```

### Mở đầu
[Cảnh: Chung kết Cúp Quốc gia – sân vận động quốc gia, năm mươi nghìn khán giả]
Nhà vô địch Cúp Quốc gia năm nay nhận tấm vé cuối cùng dự Siêu cúp REDLOCK, nơi quy tụ những câu lạc bộ mạnh nhất châu lục.
Bốn năm trước, {hlv} ngồi ở tầng mười hai, vẽ sơ đồ chiến thuật lên mặt sau tờ hoá đơn. Hôm nay, tờ hoá đơn ấy được đóng khung treo trong phòng thay đồ.
**Ông Đạt:** Cậu có nhớ ngày đầu tiên không? Mười bốn cầu thủ, một cái quạt trần, và một ông già bán cây keo trả lương.
**{hlv}:** Em nhớ từng ngày, chú ạ.
**Lực:** Hôm nay tôi dẫn ba mươi đứa nhỏ ở học viện lên xem. Đứa nào cũng đòi mặc áo số của thầy… mà thầy làm gì có số áo.
**{hlv}:** Thì in chữ "HLV" thôi, anh Lực.
Trên khán đài, một chàng trai Nhật Bản đội mũ lưỡi trai ngồi lặng lẽ. Lần này, cả đội không cần ai nhắc cũng biết đó là ai.
**Tiago:** Thầy ơi, lại là chiêu mũ lưỡi trai!
**{hlv}:** Cả đội nghe đây. Từ sân đất Đá Bạc đến đây, ta chưa bao giờ đá vì chiếc cúp. Ta đá vì nhau. Hôm nay cũng vậy.

### Thắng
{doi_nha} vô địch Cúp Quốc gia. Tấm vé dự Siêu cúp REDLOCK thuộc về một câu lạc bộ đến từ thị trấn nhỏ tên là Đá Bạc.
Isagi Yoichi bước xuống sân giữa cơn mưa pháo giấy, đi thẳng đến chỗ {hlv}.
**Isagi:** Tôi muốn thấy thứ bóng đá mà anh nhìn thấy. Ở Siêu cúp REDLOCK, hãy để tôi khoác áo {doi_nha}.
**{hlv}:** Chào mừng cậu, Isagi. Ở đội này, không ai đứng một mình.
Isagi Yoichi gia nhập {doi_nha}. Đêm đó, Thu Hà gửi {hlv} một đoạn băng: một tiền đạo sút như sấm sét, rê bóng như tia chớp. Người ta gọi anh ta là Loki. Mùa sau, giấc mơ còn lớn hơn nữa.

### Thua
**Mộc Gia Hưng:** Đến được đây là giỏi rồi, đội bóng thị trấn.
Isagi đứng dậy rời khán đài. Ở cửa ra, cậu dừng lại, quay đầu nhìn {hlv} một lần.
**{hlv}:** Ta đá lại. Từ Đá Bạc đến đây, chưa bao giờ ta bỏ cuộc.
