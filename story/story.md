<!--
  Chế độ Story (logic.md 1.8). Định dạng đầy đủ và ví dụ: story/story.sample.md.
  Tóm tắt:
    # Chương N: Tên chương
    ## Màn M: Tên màn                (một màn = một trận)
    ```man   … thiết lập trận (doi_thu, ten_doi, quoc_gia, suc_manh, so_do, mục tiêu, thuong, the, cau_thu, ma)
    ```sao   … ngôi sao của đối thủ (ten, vi_tri, suc_manh, skill, gioi_thieu), giới thiệu lúc vào trận
    ### Mở đầu / ### Thắng / ### Thua   – mỗi dòng là một lần bấm:
      [Cảnh: …]                thẻ cảnh (nơi chốn, thời gian); ảnh nền tự chọn theo từ khoá (story/art/manifest.json)
      **Tên:** lời thoại        một câu thoại; chân dung tự chọn theo tên người nói
      **Tên (vui):** lời thoại  câu thoại kèm cảm xúc: bình thường, vui, cười, buồn, giận, ngạc nhiên,
                                lo lắng, suy tư, mệt (không ghi = bình thường)
      dòng thường               lời dẫn truyện
      {doi_nha}                 thay bằng tên đội của người chơi
      {hlv}                     thay bằng tên manager (tên người chơi đặt khi tạo đội; chưa có thì là tên tài khoản)
    cau_thu: <tên>              cầu thủ đặc biệt gia nhập đội lần đầu đạt mục tiêu (S13)
    chac_thang: co              người chơi chắc chắn thắng trận này (S15)
    can_cau_thu: <tên>          phải có cầu thủ này trong đội hình chính mới đá được (S16)

  Cốt truyện, hồ sơ nhân vật, bộ đếm liên tục và quy tắc viết: story/bible.md (đọc trước khi sửa).
  Ảnh nhân vật và bối cảnh: story/art (README.md trong đó).
  {hlv}, nhân viên điều phối kho vận hai mươi tám tuổi, bỏ việc đi học huấn luyện viên, về quê Silver Rock
  xin một chân hậu cần ở {doi_nha}, âm thầm góp ý chiến thuật, rồi thành huấn luyện viên trưởng.
  5 chương × 10 màn. Màn 10 mỗi chương thưởng một cầu thủ đặc biệt:
    Chương 1 Tiago Marlen · Chương 2 Dario Brask · Chương 3 Oren Kastell
    Chương 4 Caio Venturim · Chương 5 Isagi Yoichi
  Chương 1, Màn 1 là trận của phần hướng dẫn: luôn thắng (chac_thang). Màn 2 cần Hao Steven, quà điểm danh ngày 1.
  Lời "Thua" chỉ là một khoảnh khắc trước khi đá lại: không tạo sự kiện mới, không đổi sự thật của truyện.
  Trạng thái: Chương 1 đã viết lại theo story/bible.md. Chương 2–5 là bản cũ, chờ viết lại.
-->

# Chương 1: Ngày thứ Hai đầu tiên

## Màn 1: Trận cuối ở công ty

```man
doi_thu: tu_sinh
ten_doi: Harvest Freight Sales
quoc_gia: vietnam
suc_manh: 40
so_do: 4-4-2
ket_qua: thang
chac_thang: co
thuong: 500000
ma: c1-m01
```

```sao
ten: Derek Lloyd
vi_tri: ST
suc_manh: 46
skill: shoot-thunder
gioi_thieu: Trưởng phòng Kinh doanh. Sút như ký hợp đồng: mạnh, nhanh, không cần nhìn. Ba năm liền vô địch giải công ty.
```

### Mở đầu
[Cảnh: Văn phòng công ty vận tải Harvest, tầng mười hai – 17 giờ 40, thứ Sáu]
Cái thùng các-tông vẫn còn in chữ "Hàng dễ vỡ". Trong đó có một cây xương rồng sắp chết, cái cốc in logo công ty và cuốn sổ bìa xanh đã bong gáy.
**Chị Nora:** Cái cốc là tài sản công ty đấy.
**{hlv} (lo lắng):** Em để lại ạ?
**Chị Nora:** Thôi cầm đi. Sáu năm có ai kiểm kê cốc đâu.
Chị đứng thêm một lúc bên bàn anh, tay vẫn cầm tập hồ sơ, như còn định nói gì đó.
**Chị Nora:** Chị xin cho em nghỉ không lương rồi. Trên không duyệt. Sáu tuần là dài quá.
**{hlv}:** Em biết mà chị.
**Chị Nora:** Cái suất trưởng nhóm, chị đã định đề xuất em.
**{hlv} (buồn):** ...Em cũng biết.
**Chị Nora:** Ừ. Thế thôi. Tối nay đá cho tử tế. Kinh doanh nó vô địch ba năm liền rồi.
[Cảnh: Sân cỏ nhân tạo cạnh khu công nghiệp – 19 giờ, chung kết giải phong trào công ty]
Bốn cột đèn trắng gắt. Lưới chắn bóng thủng một lỗ to bằng cái mâm, chưa ai vá.
Ba năm nay, {hlv} là người vẽ sơ đồ cho đội Kho vận, lên mặt sau những tờ hoá đơn. Tối nay là tờ cuối cùng.
**Kenny (cười):** Trận cuối của ông đấy. Thua thì ông đi mà không ai nhớ.
**{hlv}:** Thắng thì có ai nhớ không?
**Kenny:** Có. Tôi. Được một tuần.
**Kenny:** Mà làm huấn luyện viên thì lương bao nhiêu?
**{hlv}:** Học xong mới biết. Chắc tầm bốn triệu.
**Kenny (ngạc nhiên):** Một tuần à?
**{hlv}:** Một tháng.
Kenny cười to hơn mức cần thiết. Mấy người đội Kinh doanh đang khởi động quay sang nhìn.
**{hlv} (suy tư):** Ông Derek chỉ sút chân phải. Mình ép ông ấy sang trái, đừng cho ông ấy kịp đặt chân.
**Kenny:** Ép trưởng phòng Kinh doanh. Tuần sau tôi còn phải xin ông ấy duyệt chi đấy.

### Thắng
Kho vận vô địch, lần đầu sau ba năm. Cả đội ngồi bệt trên cỏ nhân tạo, uống trà đá trong cốc nhựa.
Kenny dúi vào tay anh một cái còi nhựa đỏ, còn nguyên mác giá.
**Kenny (vui):** Quà chia tay. Đi làm thầy thì phải có còi. Hai mươi lăm nghìn đấy, đừng làm mất.
**{hlv} (cười):** Ông mua ở đâu thế?
**Kenny:** Cổng trường mẫu giáo. Họ chỉ còn màu đỏ.
[Cảnh: Phòng trọ – 23 giờ]
Nhóm chat công ty vẫn nhảy tin. Mười bảy tin chưa đọc. Anh chưa bị xoá khỏi nhóm.
Anh bấm "Tắt thông báo". Rồi để đó.
Mai là thứ Hai. Lần đầu tiên sau sáu năm, anh không đặt báo thức.
Điện thoại đổ chuông. Mẹ.
**Mẹ:** Con nói với bố chưa?
**{hlv}:** Chưa mẹ.
**Mẹ (lo lắng):** Học xong thì về nhà mà ở. Phòng con mẹ vẫn để nguyên.
**Mẹ:** Con ăn gì chưa?

### Thua
Phòng Kinh doanh vô địch năm thứ tư liên tiếp. Ông Derek chụp ảnh với cúp, cố tình đứng chắn trước mặt {hlv}.
**Kenny:** Thôi, mai tôi xin họ đá lại. Họ thích thắng mà, kiểu gì chả nhận.

## Màn 2: Bài thi cuối khoá

```man
doi_thu: tu_sinh
ten_doi: Blue River U19
quoc_gia: vietnam
suc_manh: 43
so_do: 4-3-3
ket_qua: thang
ghi_ban_toi_thieu: 2
can_cau_thu: Hao Steven
thuong: 600000
ma: c1-m02
```

```sao
ten: Vaughn Denham
vi_tri: CAM
suc_manh: 50
skill: eagle-eye
gioi_thieu: Số 10 của Blue River U19. Không bao giờ giữ bóng quá hai chạm, và hiếm khi chuyền hỏng.
```

### Mở đầu
[Cảnh: Trung tâm Huấn luyện Thể thao tỉnh Blue River – tuần thứ sáu của khoá huấn luyện viên]
Lớp có hai mươi hai học viên. Hai mươi mốt người từng đá chuyên nghiệp. Người còn lại ngồi bàn đầu và ghi chép nhiều nhất lớp.
**Kieran:** Anh kế toán hôm nay lại cho cả lớp mượn vở à?
**{hlv}:** Điều phối kho vận.
**Kieran:** Thì cũng là ngồi máy tính.
Kieran đá chín năm ở Hạng Nhất. Anh ta ngồi cuối lớp, gần như không mở sổ, và lần nào lên bảng cũng vẽ đúng.
**Thầy Silas:** Bài thi cuối khoá không làm trên giấy. Mỗi người cầm một đội ghép từ học viên trong lớp, chín mươi phút, gặp Blue River U19.
**Thầy Silas:** Thắng thôi chưa đủ. Tôi muốn thấy đội các anh dám đá. Hai bàn trở lên.
**Thầy Silas:** Cậu {hlv}. Đội của cậu có Kieran.
**Thầy Silas:** Tiền đạo thì lớp mình không ai đá được. Gọi cậu Hao Steven của cậu vào. Không có cậu ấy thì khỏi thi.
Cuối lớp có tiếng cười khẽ.
**Kieran (cười):** Tôi nghe anh kế toán chỉ đạo à?
**{hlv} (lo lắng):** Không cần nghe tôi. Anh cứ đứng lệch trái hơn bình thường một chút là được.
**Kieran:** ...Để xem.
**Thầy Silas:** Cậu ghi nhiều quá. Trên sân không có thời gian giở sổ đâu.
**{hlv}:** Em ghi để khỏi phải giở ạ.
Thầy Silas nhìn anh lâu hơn một chút, rít một hơi thuốc lào, rồi quay sang người khác.
[Cảnh: Nhà nghỉ cạnh trung tâm – đêm trước trận]
Băng hình năm trận của U19 mở trên laptop. Số 10 của họ, Vaughn Denham, cứ bị áp sát là chuyền ngay. Bên trái hàng thủ của họ lần nào cũng hở sau phút thứ sáu mươi.
Ứng dụng ngân hàng vẫn mở ở tab bên cạnh. Số dư: 121.400.000 đồng. Sáu tuần trước là 142 triệu.
Anh đóng tab đó lại, xem tiếp trận thứ ba.

### Thắng
**Thầy Silas:** Đạt.
Chỉ một chữ. Ông viết gì đó vào phiếu chấm, gập lại, không cho ai xem.
**Kieran:** Ăn may thôi. Bọn U19 hôm nay chân nặng.
**Kieran (suy tư):** Mà cái chỗ lệch trái ấy. Anh thấy từ bao giờ?
**{hlv}:** Từ trận thứ ba của họ.
**Kieran:** Hừ.
Anh chụp ảnh tấm chứng chỉ gửi mẹ. Mẹ trả lời bằng một cái sticker bông hoa, rồi thêm một dòng: "Bố hỏi bằng này làm được gì."
Anh gõ một câu, xoá đi, gõ lại, rồi gửi: "Làm huấn luyện viên ạ."
Mẹ thả tim. Bố không hỏi gì thêm.

### Thua
**Thầy Silas:** Chưa đạt. Từ phút sáu mươi cậu cho cả đội lùi về. Cậu sợ.
**{hlv} (buồn):** Em sợ thủng lưới thêm ạ.
**Thầy Silas:** Thì thủng. Thi lại.
{hlv} ghi vào sổ: "Sợ mất bóng thì không ghi được bàn." Rồi gạch chân hai lần.

## Màn 3: Ba lần gõ cửa

```man
doi_thu: tu_sinh
ten_doi: Red Hill Cement
quoc_gia: vietnam
suc_manh: 46
so_do: 4-4-2
ket_qua: thang
thuong: 700000
ma: c1-m03
```

```sao
ten: Harvey Stone
vi_tri: CB
suc_manh: 54
skill: tank-tackle
gioi_thieu: Trung vệ cao mét tám lăm của Red Hill Cement. Vào bóng như máy ủi, quay người như xe tải lùi.
```

### Mở đầu
[Cảnh: Thị trấn Silver Rock – chiều, xe khách dừng ở ngã ba]
Ống khói nhà máy xi măng vẫn đứng đó, cao hơn mọi thứ trong thị trấn. Năm năm rồi không có khói.
[Cảnh: Nhà bố mẹ ở Silver Rock – tối]
**Mẹ (vui):** Phòng con mẹ vẫn để nguyên. Có cái giường với cái tủ thôi, mẹ lau rồi.
Bố ngồi trước ti vi, đang thời sự. Bố gật đầu với anh một cái, như gật với người đến ghi số điện.
**Bố:** Về hẳn à?
**{hlv}:** Dạ. Con xin vào đội bóng thị trấn.
**Bố:** Ừ.
Bố vặn ti vi to lên một nấc.
[Cảnh: Văn phòng CLB {doi_nha} – lần thứ ba trong tuần]
Lần thứ nhất, ông Dalton bảo đội có thầy rồi. Lần thứ hai, ông bảo quỹ hết tiền. Lần thứ ba, {hlv} mang theo một tờ giấy in.
**{hlv} (lo lắng):** Cháu đếm rồi ạ. Mùa trước đội mất hai mươi ba quả bóng, mười một bộ áo, bốn cái băng đội trưởng. Thất thoát gần năm triệu.
**Ông Bennett (ngạc nhiên):** Ai đưa sổ kho cho cậu?
**{hlv}:** Không ai ạ. Cháu ngồi ngoài sân đếm hai tuần, với hỏi chú bảo vệ.
Ông Bennett đẩy kính lên, nhìn tờ giấy lâu hơn nhìn người.
**Ông Dalton:** Con ông Henry kế toán nhà máy đấy à? Bố cậu ngày xưa cũng đếm từng bao xi măng như thế.
**Ông Dalton:** Đội có thầy Conrad rồi. Không có ghế huấn luyện viên đâu.
**{hlv}:** Cháu không xin ghế ạ. Cháu xin làm hậu cần. Bóng, áo, nước, xe đi lại. Cháu làm kho vận sáu năm.
**Ông Bennett:** Không lương.
**Ông Dalton (suy tư):** ...Có cơm trưa thứ Bảy.
Cửa mở. Một người đàn ông to béo, áo polo đỏ dựng cổ, cái còi bạc đeo trên cổ.
**Thầy Conrad:** Thằng này là ai?
**Ông Dalton:** Hậu cần mới. Con ông Henry.
**Thầy Conrad:** Xách nước thì được. Đừng có mở mồm về chiến thuật. Thứ Bảy đá với Red Hill Cement, nước phải lạnh.
[Cảnh: Sân vận động Silver Rock – thứ Bảy, lúc khởi động]
Lúc hai đội khởi động, {hlv} để ý trung vệ số 5 của Red Hill. Anh ta thắng mọi pha tay đôi, nhưng quay người chậm như xe tải lùi.
Anh không được mở mồm. Anh lấy bút dạ, viết lên nhãn mười một chai nước: "Số 5 quay chậm. Chuyền sệt sau lưng."

### Thắng
Hết trận. Ông Dalton bắt tay thầy Conrad trước tiên. Ở Silver Rock, thắng Red Hill là chuyện cả năm mới có một lần.
Luke tìm {hlv} ở chỗ thùng nước, tay cầm cái chai rỗng. Chữ trên nhãn vẫn còn.
**Luke:** Cái này ai viết?
**{hlv} (lo lắng):** Em... viết nhầm lên chai.
**Luke:** Viết nhầm mà đúng thế à.
Luke bỏ cái chai rỗng vào thùng của {hlv}, không vứt vào sọt rác.
Chiều đó, ông Bennett đưa cho anh một cuốn sổ bìa nâu.
**Ông Bennett:** Làm hậu cần thì giữ sổ kho. Trang cuối là sổ nợ. Đọc cho biết.
Trang cuối có một con số khoanh bút đỏ: nợ 380 triệu. Anh đọc nó ba lần, như thể đọc lại thì nó sẽ nhỏ đi.

### Thua
**Ông Dalton:** Thua Red Hill thì... năm nào chả thế.
**Thầy Conrad (giận):** Nước hôm nay không đủ lạnh.
{hlv} nhìn mười một cái chai. Chưa ai kịp đọc chữ trên nhãn.

## Màn 4: Người xách nước

```man
doi_thu: tu_sinh
ten_doi: Cloud Creek Foresters
quoc_gia: vietnam
suc_manh: 48
so_do: 5-4-1
ket_qua: khong_thua
thuong: 800000
ma: c1-m04
```

```sao
ten: Logan Flint
vi_tri: GK
suc_manh: 55
skill: iron-grip
gioi_thieu: Thủ môn của Cloud Creek Foresters, bàn tay to như cái nia. Mùa trước đội anh ta chỉ thủng mười một bàn.
```

### Mở đầu
[Cảnh: Sân tập {doi_nha} – 17 giờ 30 thứ Hai]
Thứ Hai. Anh đến trước giờ tập một tiếng, bơm mười hai quả bóng, xếp mười bốn chai nước theo số áo.
Cầu thủ đến lác đác. Người còn dính bụi đá trên tóc, người đi nguyên đôi ủng bảo hộ. Một nửa làm ở mỏ đá East Ridge, số còn lại chạy xe, sửa xe, phụ hồ.
Thầy Conrad cho cả đội chạy năm vòng sân, sút cầu môn, rồi đá đối kháng. Chín năm nay, bài tập vẫn thế.
**Luke:** Ông là hậu cần mới? Thầy Conrad bảo ông là "thằng kế toán".
**{hlv}:** Kho vận ạ.
**Luke:** Ở đây thì như nhau. Ông ở được bao lâu?
**{hlv}:** Em không biết.
**Luke:** Ông hậu cần trước ở được bốn tháng. Đi Hàn Quốc.
**{hlv}:** Thế thì em không hứa.
Luke nhìn anh một lúc, rồi cúi xuống buộc lại dây giày. Không gật, cũng không lắc.
Trên bậc khán đài trên cùng, một cô gái lấy túi ni lông che cái laptop cho đỡ nắng. Màn hình nứt một đường chéo.
**Hannah:** Anh là người viết lên chai nước à?
**{hlv} (ngạc nhiên):** Sao em biết?
**Hannah:** Em nhặt vỏ chai cho mẹ em bán đồng nát.
**Hannah:** Em là Hannah. Em ghi số liệu cho đội. Không ai nhờ, và thầy Conrad cũng không đọc.
**Hannah:** Ở đây ai cầm còi cũng là thầy. Anh có còi không?
{hlv} sờ vào túi quần. Cái còi nhựa đỏ của Kenny vẫn ở đó. Anh chưa thổi lần nào.
**Hannah (vui):** Thế thì em gọi là thầy. Cuối tuần giao hữu với Cloud Creek, họ đá năm hậu vệ, lì lắm. Em gửi thầy file. Không ai nhờ, em tự làm.
**Ông Dalton:** Trận cuối trước khi vào mùa. Không thua là được.

### Thắng
Không thua. Phòng thay đồ ồn hơn mọi lần, át cả tiếng cái quạt trần cót két.
[Cảnh: Quán bánh đa trộn của chị Flora, đầu dốc]
Mười bốn cầu thủ và một người hậu cần ngồi chật hai cái bàn nhựa. {hlv} đứng dậy, định đi trả tiền cho cả bàn.
**Luke:** Ông ngồi xuống.
**Luke:** Ở đây không ai bao ai. Ông bao một lần, lần sau đứa nào cũng chờ ông bao.
**Chị Flora (cười):** Ông Luke nhà em nói thế thôi, chứ toàn ghi sổ nợ em.
Cả bàn cười. Luke cũng cười, lần đầu tiên từ chiều.
**Luke:** Chai số 4 hôm nay ghi gì đấy?
**{hlv}:** Thủ môn bên kia ra vào chậm. Sút sệt góc gần.
**Luke:** Ừ. Lần sau viết to lên. Tôi không đeo kính.

### Thua
**Luke:** Đấy. Lại như mọi năm.
**Thầy Conrad (giận):** Thứ Hai chạy thêm năm vòng.
{hlv} lặng lẽ đi nhặt mười bốn cái chai. Chưa ai mở nắp.

## Màn 5: Đường lên Moorland

```man
doi_thu: tu_sinh
ten_doi: Moorland Village XI
quoc_gia: vietnam
suc_manh: 50
so_do: 4-3-3
ket_qua: thang
thuong: 900000
the: training_card_s
ma: c1-m05
```

```sao
ten: Sonny Lowe
vi_tri: RW
suc_manh: 56
skill: lightning-dribble
gioi_thieu: Mười bảy tuổi, đá chân đất bên cánh phải. Người trong bản bảo nó chạy nhanh hơn xe máy xuống dốc.
```

### Mở đầu
[Cảnh: Đèo White Cloud – xe khách chiều thứ Bảy]
Bản Moorland mời {doi_nha} đá trận khai mạc giải bóng mừng lúa mới. Thầy Conrad bảo "đá với đội bản cho vui". Hậu cần lo xe.
Bốn tiếng xe khách. Đến khúc cua thứ ba mươi, {hlv} phải xin bác tài dừng lại để nôn.
**Hannah:** Thầy ngậm gừng đi. Em mang cả túi.
**{hlv} (mệt):** Em biết anh say xe à?
**Hannah:** Không. Em say xe. Em mang cho em.
**Hannah:** Em hỏi người quen rồi. Trong bản có một đứa đá cánh phải, mười bảy tuổi. Người ta bảo nó chạy nhanh hơn xe máy xuống dốc.
**{hlv}:** Xe máy tắt máy hay nổ máy?
**Hannah:** ...Em không hỏi.
[Cảnh: Bãi đất cạnh suối, bản Moorland]
Khung thành làm bằng tre. Khán giả ngồi trên đống rơm, trên sàn nhà sàn, có đứa ngồi cả trên lưng trâu.
Cậu bé bên cánh phải đá chân đất. Đôi giày vải của cậu đặt ngay ngắn trên một hòn đá cạnh đường biên.
**Chú Pat:** Thằng Sonny, cháu tôi. Sonny Lowe. Học hết lớp chín thì ở nhà chạy xe ôm cho tôi.
**{hlv}:** Sao em ấy không đi giày ạ?
**Chú Pat:** Giày để đi học. Nó nghỉ học rồi nhưng vẫn để dành.
{hlv} ghi câu đó vào sổ, rồi gạch đi. Có những thứ không cần ghi.
Trước giờ bóng lăn, anh viết lên nhãn chai nước của hậu vệ trái: "Số 7 bên kia không có chân trái. Đứng chặn trong, đừng lao vào."

### Thắng
Sau trận, Sonny ngồi bên bờ suối rửa chân. Gót chân rớm máu. Cậu không có vẻ gì là đau.
**{hlv}:** Em có muốn xuống Silver Rock đá không? Có sân, có giày, có người tập cùng.
**Sonny (lo lắng):** Lương bao nhiêu ạ?
{hlv} không nghĩ đó sẽ là câu hỏi đầu tiên. Rồi anh thấy hơi xấu hổ vì mình đã nghĩ thế.
**{hlv}:** Hai triệu một tháng. Ở nhà anh, ăn cơm mẹ anh nấu.
**Sonny:** Em gái em học lớp tám. Em gửi về hết được không ạ?
**{hlv}:** Được.
[Cảnh: Phòng thay đồ – thứ Hai]
**Thầy Conrad (giận):** Thằng chân đất gầy như que củi. Không nhận.
**Ông Dalton:** Cho nó tập thử. Không lương.
Tối đó, {hlv} cài một lệnh chuyển khoản tự động cho Sonny: 2.000.000 đồng, ngày mùng năm hằng tháng. Nội dung chuyển khoản anh gõ: "LUONG CLB".
[Cảnh: Nhà bố mẹ ở Silver Rock – tối]
**Mẹ (suy tư):** Thằng bé ở nhà mình thì đội trả tiền cơm cho mẹ à?
**{hlv}:** Dạ. Đội trả.
Mẹ nhìn anh một lúc, rồi xới thêm cho Sonny bát cơm thứ ba. Mẹ không hỏi nữa.
Trong danh sách của thầy Conrad, {doi_nha} vẫn có mười bốn người. Trong sổ kho của {hlv}, có mười lăm.

### Thua
**Chú Pat:** Đội thị trấn mà không thắng nổi đội bản à? Thôi, ở lại uống rượu, mai đá lại.
{hlv} nhìn sang đường biên. Đôi giày vải vẫn nằm trên hòn đá. Anh chưa nói được câu nào với chủ của nó.

## Màn 6: Bên kia sông

```man
doi_thu: tu_sinh
ten_doi: Ferryside FC
quoc_gia: vietnam
suc_manh: 52
so_do: 4-4-2
ket_qua: thang
thuong: 1000000
ma: c1-m06
```

```sao
ten: Hector Cole
vi_tri: ST
suc_manh: 58
skill: shoot-thunder
gioi_thieu: Đội trưởng Ferryside, sút xa như búa bổ. Cả sự nghiệp chưa chuyền về phía sau lần nào.
```

### Mở đầu
[Cảnh: Sân vận động Silver Rock – vòng 1 giải Hạng Ba]
Khoảng ba trăm khán giả, phần lớn là người nhà cầu thủ. Ông Cuthbert, tám mươi tuổi, năm nào cũng vác cái trống trường cũ ra ngồi hàng đầu.
**Kenny (cười):** Ông {hlv}! Quê ông đá derby thì tôi phải về chứ! Kéo được bốn người phòng kế toán đây, băng rôn tự in nhé!
Băng rôn nền đỏ chữ vàng: "SILVER ROCK VÔ ĐICH". Chữ "ĐỊCH" thiếu dấu nặng.
**{hlv}:** Thiếu dấu kìa ông.
**Kenny:** Tiết kiệm mực. In thêm dấu là thêm tiền.
**Kenny:** À, báo ông cái này. Tôi lên trưởng nhóm rồi. Tuần trước.
**{hlv} (buồn):** ...Ừ. Chúc mừng ông.
**Kenny:** Cái suất của ông đấy. Ông không lấy thì tôi lấy. Vợ tôi bầu tháng thứ tư, cần tiền.
**Kenny (suy tư):** Mà sao ông ngồi ghế hậu cần? Tôi tưởng ông về làm thầy.
**{hlv}:** Đang làm. Thầy của mười bốn chai nước.
[Cảnh: Phòng thay đồ – mười lăm phút trước giờ bóng lăn]
**Thầy Conrad:** Ferryside sợ bóng bổng. Cứ phát dài cho thằng Stork, nó đánh đầu. Hết.
[Cảnh: Hành lang sau phòng thay đồ]
**Luke:** Thằng Hector bên kia. Ông thấy gì?
**{hlv}:** Nó không bao giờ chuyền về sau. Ép nó ra biên trái, nó sẽ cố sút từ góc hẹp.
**Hannah:** Năm ngoái hắn ghi ba bàn vào lưới mình. Cả ba từ ngoài vòng cấm, cả ba bằng chân phải.
**Luke:** Ừ. Đừng nói với thầy Conrad là tôi hỏi.

### Thắng
Ông Cuthbert đánh trống tới mức thủng mặt trống. Ông vẫn đánh tiếp vào cái vành gỗ.
Người ta công kênh thầy Conrad đi một vòng sân. {hlv} ngồi ở đường biên, đếm lại mười bốn bộ áo.
Luke đi ngang qua anh, không dừng lại, chỉ vỗ vai một cái. Mạnh đến mức anh suýt rơi cái bút.
**Kenny (vui):** Ông ngồi sau băng ghế mà tôi thấy ông chỉ đạo nhiều hơn ông kia.
**{hlv} (lo lắng):** Suỵt.
**Kenny:** Tôi lập hội cổ động viên! Hội trưởng là tôi. Hội viên hiện có năm người, bốn người chưa hiểu luật việt vị.
Tám giờ tối, Kenny chạy ra bắt chuyến xe cuối về thành phố. Vợ dặn chín rưỡi phải có mặt ở nhà.

### Thua
**Kenny:** Không sao ông! Băng rôn còn đây, tuần sau tôi in thêm dấu!
Ở góc sân, Luke ngồi một mình tháo băng cổ chân. Không thắng được Ferryside thì chẳng ai muốn nói chuyện.

## Màn 7: Gió Eastport

```man
doi_thu: tu_sinh
ten_doi: Eastport Dockers
quoc_gia: vietnam
suc_manh: 55
so_do: 4-3-3
ket_qua: khong_thua
thuong: 1100000
ma: c1-m07
```

```sao
ten: Mason Vale
vi_tri: LW
suc_manh: 60
skill: crescent-shot
gioi_thieu: Cánh trái của Eastport Dockers. Lớn lên đá bóng trong gió biển, biết bóng sẽ cong về đâu trước cả quả bóng.
```

### Mở đầu
[Cảnh: Xe khách đêm đi Eastport – 2 giờ sáng]
Đội không có tiền thuê xe riêng. Mười bốn cầu thủ, một huấn luyện viên và một hậu cần chen trên chuyến xe khách đêm. Sonny đi theo, ngồi trên thùng nước.
Cả xe ngủ. Chỉ có màn hình điện thoại của {hlv} sáng ở hàng ghế cuối: một bảng tính về Eastport Dockers, đang tô màu dở.
**Hannah:** Thầy không ngủ à?
**{hlv} (mệt):** Anh ngủ rồi. Vừa dậy.
**Hannah:** Màn hình của thầy sáng từ lúc qua cầu.
Điện thoại của Hannah rung. Cô đọc, khoá màn hình, úp xuống đùi. Mặt không đổi.
**{hlv}:** Ai nhắn giờ này thế?
**Hannah:** Quảng cáo.
Ghế bên cạnh, Luke áp một chai nước đá lên đầu gối trái. Chị Flora đã cho đông đá sẵn từ chiều. Không ai hỏi, anh cũng không nói.
**Sonny:** Thầy ơi, biển có to không ạ? Em chưa thấy biển bao giờ.
**{hlv}:** To. Nhưng hôm nay em nhìn bóng thôi. Biển để mai.
[Cảnh: Sân Eastport Dockers – vòng 4, gió biển thổi ngang sân]
**Thầy Conrad:** Gió to thì bóng càng đi xa. Phát dài hết cho tao.
**Hannah (lo lắng):** Gió thổi từ biển vào, ngược chiều mình. Bóng bổng sẽ dạt hết về khán đài.
{hlv} không nói gì. Trên mười một cái nhãn chai, anh viết đúng hai chữ: "Đá sệt."

### Thắng
Trên đường về, cả đội ngủ gục. Sonny dán mặt vào cửa kính, nhìn biển cho đến khi xe rẽ vào đường núi.
**Thầy Conrad (giận):** Đứa nào bảo chúng mày đá sệt?
Cả xe im lặng.
**Luke:** Gió bảo.
Thầy Conrad quay lại, nhìn rất lâu về hàng ghế cuối, nơi {hlv} ngồi cạnh thùng nước.
**Hannah:** Sau bốn vòng, mình đứng thứ ba. Chưa bao giờ đội đứng cao thế sau bốn vòng. Em tính từ năm có số liệu, năm 2014.
Lần này {hlv} ngủ thật, đầu gục vào cửa kính, miệng hơi há.
Hannah kéo tấm rèm che nắng cho anh. Rồi cô mở lại cái email lúc đêm, đọc thêm một lần nữa, và xoá.

### Thua
Gió biển thắng. {hlv} ghi vào sổ: "Tập bóng sệt trong gió. Thứ Ba và thứ Năm." Rồi nhớ ra mình không được soạn giáo án.
**Luke:** Gió không thổi một chiều mãi đâu. Đá lại.

## Màn 8: Mười lăm phút

```man
doi_thu: tu_sinh
ten_doi: New Junction Railway
quoc_gia: vietnam
suc_manh: 57
so_do: 4-5-1
ket_qua: thang
giu_sach_luoi: co
thuong: 1200000
ma: c1-m08
```

```sao
ten: Tobias Tranter
vi_tri: CM
suc_manh: 62
skill: eagle-eye
gioi_thieu: Nhạc trưởng ba mươi hai tuổi của New Junction Railway. Ban ngày điều độ tàu ở ga, đọc trận đấu như đọc lịch tàu chạy.
```

### Mở đầu
[Cảnh: Phòng thay đồ – vòng 6, một tiếng trước trận, trời bắt đầu mưa]
Tuần trước, {hlv} làm cho thầy Conrad một bảng điểm danh: ai đến giờ nào, ai về giờ nào, tô màu đỏ những người đến muộn. Anh nghĩ thầy sẽ thấy hậu cần cũng có ích.
Thầy Conrad dùng nó thật. Quinn đến muộn mười lăm phút, ô của cậu đỏ. Áo còn dính dầu máy, tay đen đến cổ tay.
**Thầy Conrad (giận):** Mày ngồi dự bị. Bảng của thằng hậu cần ghi rõ rồi.
**Quinn (buồn):** Thầy... chủ tiệm bắt em làm xong cái xe mới cho về.
Quinn không cãi nữa. Cậu ngồi xuống góc ghế, chùi tay vào ống quần, chùi mãi không sạch.
[Cảnh: Hành lang sau phòng thay đồ]
**Luke (giận):** Cái bảng của ông làm thằng Quinn mất suất đấy.
**{hlv} (lo lắng):** Em chỉ ghi giờ thôi anh.
**Luke:** Nó không làm xong xe thì chủ trừ lương. Nó mất việc thì mẹ nó lấy gì đi chợ?
**Luke:** Bảng của ông là bảng văn phòng. Ở đây người ta đi làm xong mới đi đá.
{hlv} định nói "quy định là quy định". Đó là câu ông trưởng phòng cũ vẫn nói mỗi lần có ai xin về sớm. Anh không nói nữa.
Anh quay lại phòng thay đồ để xin cho Quinn. Thầy Conrad đang cầm một chai nước, đọc dòng chữ trên nhãn: "Số 8 New Junction không thích bị áp sát."
**Thầy Conrad (giận):** Mày viết cái gì lên chai nước của tao đây?
Ông gạt cả thùng chai vào sọt rác.
**Thầy Conrad:** Từ hôm nay mày lên khán đài mà ngồi. Băng ghế này không có chỗ cho kế toán.
[Cảnh: Sân Silver Rock – mưa như trút]
Sân đất thành ruộng. {hlv} ngồi ở hàng ghế gỗ trên cùng, ướt từ đầu xuống chân. Hannah ngồi cạnh, áo mưa trùm lên cái laptop chứ không trùm lên người.
**Hannah:** New Junction đá năm tiền vệ, giữ bóng rất giỏi. Nhưng trên sân bùn, giữ bóng là thứ đầu tiên trôi mất.
**{hlv} (buồn):** Hôm nay không có chai nào để viết.
**Hannah:** Thầy viết từ ba tuần trước rồi. Anh Luke thuộc hết.

### Thắng
Mười một người lấm bùn từ đầu đến chân, ôm nhau giữa sân như một khối đất sét. Sạch lưới.
Phút bảy mươi, Luke ra nói gì đó với thầy Conrad. Quinn được vào sân.
Sau trận, Quinn trèo lên khán đài, ngồi xuống cạnh {hlv}, nước mưa còn chảy từ tóc.
**Quinn:** Không phải lỗi anh đâu. Em trễ thật.
**{hlv}:** Lần sau trễ thì nhắn anh một câu. Anh sửa bảng.
**Quinn:** Em hết tiền điện thoại từ tuần trước.
{hlv} ngồi dưới mưa lâu hơn cần thiết.
Hannah in tấm ảnh cả đội lấm lem, lén dán vào phòng thay đồ, ngay dưới cái quạt trần cót két.
Tối đó, {hlv} xoá cột "Đến muộn" trong bảng điểm danh. Cột "Có mặt" anh vẫn giữ. Anh chưa biết sửa cột đó thế nào.

### Thua
**Luke:** Chưa được. Lỗi tôi.
Trên khán đài, {hlv} vắt nước khỏi cuốn sổ. Trang mới nhất đã nhoè hết.
Quinn đứng ở mép sân, nước mưa chảy từ tóc xuống. Không ai biết cậu đang nghĩ gì.

## Màn 9: Người tập lúc năm giờ sáng

```man
doi_thu: tu_sinh
ten_doi: Eastport Breakers
quoc_gia: vietnam
suc_manh: 59
so_do: 3-4-3
ngoi_sao: Tiago Marlen
ket_qua: thang
thuong: 1300000
ma: c1-m09
```

### Mở đầu
[Cảnh: Sân tập {doi_nha} – 5 giờ sáng]
Không được ngồi băng ghế, {hlv} ra sân lúc năm giờ sáng, trước giờ đi mỏ của mọi người. Lúc đầu chỉ có Sonny. Rồi thêm Quinn. Rồi thêm mấy đứa trẻ trong thị trấn.
Hannah gọi đó là "đội ngoài giờ". Không có tên trong danh sách nào.
Giải nghỉ hai tuần để đá Cúp. Bác tài xe khách đêm kể với Hannah: ở Eastport có một ông Tây sáng nào cũng chạy trên bãi biển, đá bóng với mấy cái chai nhựa.
[Cảnh: Bãi biển Eastport – 5 giờ sáng]
Trên cát, mười hai chai nước cắm thành hai hàng. Một người đàn ông da ngăm rê bóng qua từng chai, quay lại, làm lại. Không có ai xem.
**Hannah:** Tiago Marlen, hai mươi sáu tuổi, hậu vệ phải. Hai năm trước sang thử việc cho một đội Hạng Nhất. Bốn tháng sau đội phá sản.
**Hannah:** Người môi giới cầm tiền rồi biến mất. Giờ anh ta nướng cá ở quán bà Sadie, tối đá bóng bãi biển ăn tiền.
**{hlv}:** Sao em biết nhiều thế?
**Hannah:** Bà Sadie nói nhiều.
Điện thoại của Tiago đổ chuông. Anh ta nghe máy, giơ cao, xoay cho camera chỉ thấy biển. Nói tiếng Bồ Đào Nha, cười rất to.
Anh ta cười to suốt cuộc gọi. Tắt máy xong thì không cười nữa.
**Tiago (giận):** Các người là ai? Nhà báo? Tôi không nói chuyện với nhà báo.
**{hlv}:** Tôi làm hậu cần cho {doi_nha}. Hạng Ba.
**Tiago (cười):** Hậu cần? Người xách nước đi mời cầu thủ?
**Tiago:** Não. Cảm ơn. Đội nhỏ là phá sản. Phá sản là tôi ở đây, nướng cá.
**{hlv}:** Thế sao sáng nào anh cũng tập?
Tiago nhặt một chai lên, uống một ngụm, rồi cắm lại đúng chỗ cũ.
**Tiago:** Chiều nay đội phường tôi đá sân cỏ. Mười một người. Đội anh thắng thì nói tiếp.

### Thắng
**Tiago (suy tư):** Đội anh chuyền bóng có đầu óc. Đội nhỏ mà có đầu óc.
**Tiago:** Lương bao nhiêu?
**{hlv}:** Đội chưa nhận anh. Tôi cũng chưa được đội nhận.
**Tiago (cười):** Hai người không có việc đi mời một người không có việc.
**{hlv}:** Sáng nào anh cũng tập lúc năm giờ. Bọn tôi cũng thế. Thiếu một hậu vệ phải.
Tiago không trả lời. Anh ta xin số điện thoại của Hannah, "để xem lịch thi đấu".
**Hannah:** Bên Brazil người ta gọi huấn luyện viên là "professor". Như mình gọi "thầy" ấy.
**{hlv}:** Chữ nào anh cũng chưa quen.
Ba hôm sau, năm giờ sáng, có một người da ngăm đứng chờ ở cổng sân tập Silver Rock, vai đeo túi, tay cầm mười hai cái chai rỗng.

### Thua
**Tiago:** Thấy chưa. Về đi, người xách nước.
{hlv} không về. Anh thuê thêm một đêm nhà nghỉ, và năm giờ sáng hôm sau lại ra bãi biển.

## Màn 10: Trận nội bộ

```man
doi_thu: tu_sinh
ten_doi: Team Conrad
quoc_gia: vietnam
suc_manh: 62
so_do: 4-4-2
ket_qua: thang
thuong: 1500000
the: training_card_m
cau_thu: Tiago Marlen
ma: c1-m10
```

```sao
ten: Luke Farrell
vi_tri: CB
suc_manh: 66
skill: tank-tackle
gioi_thieu: Đội trưởng của Silver Rock. Hôm nay anh đứng ở phía bên kia.
```

```sao
ten: Duncan Doyle
vi_tri: ST
suc_manh: 68
skill: shoot-thunder
gioi_thieu: "Stork", cao mét tám tám. Chín năm nay ăn hết những quả bóng dài của thầy Conrad.
```

### Mở đầu
[Cảnh: Phòng thay đồ – tối thứ Ba, hai tuần sau]
Tiago tập cùng đội ngoài giờ đã hai tuần. Chiều nay, thầy Conrad đuổi cả Tiago lẫn Sonny ra khỏi buổi tập.
**Thầy Conrad (giận):** Đây là đội bóng, không phải trại tị nạn. Thằng Tây ba lô với thằng chân đất, ra.
Quinn đứng dậy đi theo Sonny. Rồi thêm ba đứa trẻ nữa. Phòng thay đồ chia làm hai, mỗi bên một dãy ghế.
**Thầy Conrad:** Đứa nào muốn nghe thằng xách nước thì sang bên kia mà đá.
[Cảnh: Văn phòng CLB – đêm]
**Chú Tony:** Chín năm thầy Conrad giữ đội không xuống hạng. Ông định đuổi bạn ông vì một thằng mới về ba tháng à?
**Ông Bennett:** Tôi không đếm chín năm. Tôi đếm sáu trận gần nhất. Trận nào có chữ trên chai nước thì không thua.
**Ông Dalton (mệt):** Tôi không đuổi ai cả.
**Ông Dalton:** Thứ Bảy đá nội bộ. Chín mươi phút. Bên nào thắng thì người đó cầm quân lượt về.
**{hlv} (lo lắng):** Chú ơi, cháu không định tranh ghế của thầy Conrad.
**Ông Dalton:** Cậu không tranh thì người ta đã tranh hộ cậu rồi. Cậu nhìn cái phòng thay đồ đi.
[Cảnh: Sân Silver Rock – chiều trận nội bộ]
Hai dãy ghế nhựa hai bên đường biên. Nửa thị trấn kéo đến xem, ngồi chia hai phía như hai nhà đang chia đất.
Luke đứng bên phía thầy Conrad.
**Luke:** Năm bố tôi mất, thầy Conrad xin cho tôi vào mỏ. Tôi nợ ông ấy.
**{hlv}:** Em biết.
**Luke:** Ông đá cho đàng hoàng. Đừng nương tay vì tôi.
Bên này là Sonny, Tiago, Quinn, mấy đứa trẻ của đội ngoài giờ và những người chưa chọn được bên nào. Hannah ngồi trên ghế nhựa cạnh anh, laptop mở sẵn.
{hlv} lấy cái còi nhựa đỏ của Kenny ra khỏi túi. Lần đầu tiên anh thổi nó.

### Thắng
Còi mãn cuộc. Không ai reo to. Nửa thị trấn phía bên kia vỗ tay muộn một nhịp.
Thầy Conrad đứng rất lâu giữa sân. Rồi ông tháo cái còi bạc khỏi cổ, cầm trên tay, không biết để đâu.
**Ông Dalton:** Lượt về, cậu cầm quân. Bốn triệu một tháng. Thằng Sonny với thằng Tây, ký luôn.
**Tiago (vui):** Professor. Bây giờ anh có việc rồi. Ít là bao nhiêu?
**{hlv}:** Hai triệu rưỡi. Ở phòng 204 khu tập thể xi măng. Có quạt.
**Tiago:** Quạt tốt không?
**{hlv} (cười):** Kêu to lắm.
**Tiago:** ...Tá bom. Được.
Tiago Marlen gia nhập {doi_nha}.
Luke đi qua sân, dừng trước mặt anh.
**Luke:** Thầy.
Lần đầu tiên Luke gọi anh như thế. Không có chút mỉa nào.
**Luke:** Lượt về tôi đá cho thầy.
[Cảnh: Sân Silver Rock – đêm]
Thầy Conrad ngồi một mình trên khán đài gỗ. {hlv} mang lên hai cốc trà.
**Thầy Conrad (mệt):** Chín năm tao cho chúng nó chạy năm vòng sân. Năm thứ ba tao đã chán rồi.
**Thầy Conrad:** Chán mà không biết làm gì khác. Thế là cứ chạy.
Ông đặt cái còi bạc lên bậc gỗ, giữa hai cốc trà, rồi đứng dậy về. Không ai nhặt nó lên.
[Cảnh: Nhà bố mẹ ở Silver Rock – khuya]
Bố vẫn chưa ngủ. Ti vi đã tắt.
**Bố:** Đội mấy người?
**{hlv}:** Dạ, mười sáu người, bố.
**Bố:** Ừ.
Sáu năm anh đi làm ở công ty, bố chưa hỏi câu nào về công việc của anh.
Anh mở laptop, tạo file mới cho lượt về. Gõ tên file xong mới thấy nó quen: "Kế hoạch tuần – bản 1". Ở công ty, anh đặt tên file đúng như thế suốt sáu năm.
Anh làm đến hai giờ sáng.

### Thua
Đội thầy Conrad ăn mừng như vừa giữ được nhà.
**Thầy Conrad:** Xách nước tiếp đi.
**Ông Dalton:** Ba keo. Chưa bên nào thắng hai keo thì chưa tính.

# Chương 2: Mùa giải thăng hạng

## Màn 1: Chiếc xe tải của ông chủ tịch

```man
doi_thu: tu_sinh
ten_doi: Newfield Tileworks
quoc_gia: vietnam
suc_manh: 60
so_do: 4-4-2
ket_qua: thang
thuong: 1500000
ma: c2-m01
```

```sao
ten: Magnus Burke
vi_tri: ST
suc_manh: 66
skill: shoot-thunder
gioi_thieu: Tiền đạo cao to của Newfield Tileworks, sút căng tới mức lưới rách hai lần trong một mùa.
```

### Mở đầu
[Cảnh: Văn phòng câu lạc bộ – đầu lượt về]
Hoá đơn tiền điện, tiền nước, tiền thuê sân tập. Ông Dalton cộng đi cộng lại vẫn thiếu.
**Ông Dalton:** Tôi bán chiếc xe tải rồi. Đủ trả lương cho các cậu đến hết mùa.
**{hlv}:** Chú… đó là chiếc xe chú chở vật liệu kiếm sống mà.
**Ông Dalton:** Ba mươi năm nay tôi chở gạch, chở cát. Năm nay tôi muốn chở một giấc mơ. Đừng để nó đổ giữa đường.
**Tiago:** Ông già này… điên y như anh, {hlv}.
**Hannah:** Newfield Tileworks đá phòng ngự phản công. Magnus Burke chỉ cần một cơ hội.
**{hlv}:** Thì đừng cho anh ta cơ hội nào. Tiago, dâng cao nhưng nhớ đường về.

### Thắng
Ông Dalton đứng trên khán đài, không vỗ tay, chỉ gật đầu thật chậm.
**Ông Dalton:** Bán xe tải là đáng.
**Luke:** Từ giờ đến cuối mùa, trận nào cũng đá như hôm nay. Vì ông ấy.

### Thua
**Ông Dalton:** Không sao. Xe bán rồi thì không mua lại được, nhưng trận đấu thì đá lại được.
{hlv} cúi đầu. Anh thấy mình nợ ông già một lời hứa.

## Màn 2: Đầu gối của Luke

```man
doi_thu: tu_sinh
ten_doi: Skyvale White Steel
quoc_gia: vietnam
suc_manh: 61
so_do: 4-3-3
ket_qua: thang
thuong: 1600000
ma: c2-m02
```

```sao
ten: Kyle Donovan
vi_tri: RW
suc_manh: 66
skill: dribble-magic
gioi_thieu: Cầu thủ chạy cánh lắt léo của Skyvale White Steel. Thích nhất là rê qua những trung vệ già.
```

### Mở đầu
[Cảnh: Phòng y tế – thực ra là một cái giường gấp sau phòng thay đồ]
**Bác sĩ Hart:** Sụn đầu gối của anh Luke mòn nhiều rồi. Đá thêm thì được, nhưng mỗi trận là một lần đánh cược.
**Luke:** Tôi đá được. Tôi đá được mà thầy.
**{hlv}:** Anh Luke, tôi cần anh đến cuối mùa. Không phải chỉ trận này.
**Luke:** Ba mươi bốn tuổi rồi, thầy. Tôi không còn nhiều cuối mùa nữa đâu.
**Hannah:** White Steel có Kyle Donovan, thích rê thẳng vào trung vệ chậm. Họ sẽ nhắm vào anh Luke.
{hlv} nhìn bảng đội hình rất lâu. Rồi anh viết tên Luke vào, kèm một dòng nhỏ: "Thay ra phút 60."
**Luke:** Sáu mươi phút. Đủ để tôi dạy thằng Kyle một bài.

### Thắng
Phút 60, Luke rời sân trong tiếng vỗ tay. Anh ngồi xuống cạnh {hlv}, đặt túi đá lên đầu gối.
**Luke:** Mấy ông HLV trước cứ để tôi đá đến khi gục. Thầy là người đầu tiên nghĩ đến ngày mai của tôi.
**{hlv}:** Ngày mai của anh cũng là ngày mai của đội.

### Thua
**Luke:** Tại tôi chậm. Tại cái đầu gối chết tiệt.
**{hlv}:** Không. Tại tôi chưa có phương án khi anh rời sân. Lần sau sẽ có.

## Màn 3: Đêm cúp dưới ánh đèn

```man
doi_thu: tu_sinh
ten_doi: North Bay Sea Dragons
quoc_gia: vietnam
suc_manh: 64
so_do: 4-3-3
ket_qua: khong_thua
thuong: 1800000
ma: c2-m03
```

```sao
ten: Quentin Mace
vi_tri: ST
suc_manh: 70
skill: kaiser-shot
gioi_thieu: Vua phá lưới Hạng Nhất mùa trước. Người ta nói anh ta chỉ cần nửa mét để dứt điểm.
```

### Mở đầu
[Cảnh: Cúp Quốc gia, vòng 1/32, lượt đi – sân North Bay Sea Dragons, dưới ánh đèn]
Lần đầu tiên {doi_nha} đá dưới đèn pha. Sonny cứ ngước lên nhìn mãi.
**Sonny:** Thầy ơi, sáng như ban ngày ấy.
**{hlv}:** Đẹp nhỉ. Nhớ lấy cảm giác này, Sonny. Rồi một ngày sân nhà mình cũng sẽ có.
**Hannah:** Sea Dragons đá Hạng Nhất, hơn ta ở mọi chỉ số. Họ coi trận này là một buổi tập.
**{hlv}:** Càng tốt. Người ta xem nhẹ mình thì mình có chín mươi phút để làm họ hối hận.
[Cảnh: Điện thoại rung trong túi áo]
**Tristan Lang:** Nghe nói cậu bốc thăm trúng Sea Dragons. Chia buồn trước nhé.
{hlv} tắt máy. Trên bảng trắng, anh chỉ viết một chữ: "Lì."
**Luke:** Lượt đi trên sân khách. Không thua là mang được hy vọng về Silver Rock.

### Thắng
North Bay Sea Dragons rời sân trong im lặng. Một đội Hạng Ba vừa đứng vững trước họ.
**Kenny:** Báo tỉnh đăng rồi! "Hiện tượng Silver Rock"! Có cả ảnh ông nữa, mỗi tội hơi mờ!
**{hlv}:** Đừng đọc báo nhiều, Kenny. Mục tiêu của ta vẫn là giải vô địch, không phải cúp.

### Thua
**Quentin Mace:** Cố lên nhé, đội phủi.
{hlv} nuốt cục tức xuống. Anh muốn đá lại ngay.

## Màn 4: Ngày hội tuyển quân

```man
doi_thu: tu_sinh
ten_doi: Sunlight Academy
quoc_gia: vietnam
suc_manh: 63
so_do: 4-3-3
ket_qua: thang
ghi_ban_toi_thieu: 3
thuong: 1900000
ma: c2-m04
```

```sao
ten: Finley Hughes
vi_tri: CAM
suc_manh: 69
skill: lightning-dribble
gioi_thieu: Học viên xuất sắc nhất Sunlight Academy, được ba câu lạc bộ Hạng Nhất để mắt.
```

### Mở đầu
[Cảnh: Sân Silver Rock – ngày tuyển quân mở]
Băng rôn của Kenny treo khắp thị trấn: "{doi_nha} tuyển cầu thủ trẻ. Không cần kinh nghiệm, chỉ cần đam mê."
Hơn hai trăm thanh thiếu niên kéo đến. Có đứa đi giày vải, có đứa đi chân đất như Sonny ngày trước.
**Hannah:** Em lập bảng chấm điểm rồi: tốc độ, chuyền bóng, đọc tình huống, thái độ. Thái độ nhân hệ số hai.
**{hlv}:** Thái độ nhân hệ số ba.
**Thầy Silas:** Nghe nói cậu tự tổ chức tuyển trạch. Tôi đến xem học trò làm việc.
**{hlv}:** Thầy ở lại xem trận giao hữu với Sunlight Academy nhé. Em muốn các bạn trẻ thấy {doi_nha} tấn công thế nào.
**Thầy Silas:** Vậy thì ghi nhiều bàn vào. Bọn trẻ nhớ bàn thắng lâu hơn nhớ chiến thuật.

### Thắng
Bảy cầu thủ trẻ được giữ lại. Đứa nhỏ nhất mười bốn tuổi, đứng xem từ đầu đến cuối mà không chớp mắt.
**Thầy Silas:** Cậu không chỉ huấn luyện một đội bóng nữa, {hlv}. Cậu đang xây một câu lạc bộ.
**{hlv}:** Em học của thầy cả mà.

### Thua
**Thầy Silas:** Ba bàn mà cũng không ghi nổi thì bọn trẻ học được gì?
{hlv} gãi đầu. Ngày tuyển quân phải tổ chức thêm một buổi nữa.

## Màn 5: Chuỗi trận không thắng

```man
doi_thu: tu_sinh
ten_doi: Ruby Hill Rubber
quoc_gia: vietnam
suc_manh: 66
so_do: 5-4-1
ket_qua: khong_thua
thuong: 2000000
the: training_card_s
ma: c2-m05
```

```sao
ten: Truman Maddox
vi_tri: CDM
suc_manh: 70
skill: tank-tackle
gioi_thieu: Lá chắn thép của Ruby Hill Rubber. Ba trận liền chưa ai đi bóng qua được anh ta.
```

### Mở đầu
[Cảnh: Phòng thay đồ – sau ba trận không thắng]
Hoà, thua, rồi lại thua. {doi_nha} tụt xuống thứ tư. Trên mạng, người ta bắt đầu gọi {hlv} là "ông kế toán hết phép".
**Kenny:** Tôi chặn hết mấy tài khoản chửi ông rồi. Còn khoảng… ba trăm cái nữa.
**Tiago:** Ở Brazil, thua ba trận là HLV phải đi bằng cửa sau.
**{hlv}:** Ở đây thì không. Ở đây ta đi cùng một cửa.
**Hannah:** Thầy ơi, số liệu cho thấy ta không chơi tệ. Ta tạo nhiều cơ hội hơn đối thủ, chỉ là chưa ghi được.
**{hlv}:** Vậy trận này ta không cần đẹp. Ta cần chặn chuỗi trận này lại. Không thua là đủ.
Đêm đó {hlv} không ngủ. Anh ngồi ở sân tập vắng, nhìn khung thành gỉ sét cho đến khi trời sáng.

### Thắng
Không thua. Chưa phải chiến thắng, nhưng {doi_nha} đã ngừng rơi.
**Luke:** Có lúc phải đứng vững trước, rồi mới bước tiếp được.
**{hlv}:** Câu đó hay đấy anh Luke. Tôi ghi vào sổ.

### Thua
**Kenny:** Thôi, bốn trận. Tôi chặn thêm năm trăm tài khoản nữa vậy.
{hlv} xé trang sổ cũ và bắt đầu vẽ lại từ đầu.

## Màn 6: Bài học của thầy Silas

```man
doi_thu: tu_sinh
ten_doi: Silver Falls Hydro
quoc_gia: vietnam
suc_manh: 65
so_do: 4-4-2
ket_qua: thang
cach_biet: 2
thuong: 2000000
ma: c2-m06
```

```sao
ten: Nathan Leigh
vi_tri: LM
suc_manh: 70
skill: arc-cross
gioi_thieu: Cánh trái của Silver Falls Hydro. Mỗi đường tạt của anh ta như được đặt bằng tay.
```

### Mở đầu
[Cảnh: Quán trà đá trước cổng trung tâm huấn luyện tỉnh]
**Thầy Silas:** Cậu biết vì sao đội cậu không thắng không?
**{hlv}:** Em đã xem lại mọi băng hình, thầy ạ. Đội em không dứt điểm được.
**Thầy Silas:** Sai. Vì cậu sợ. Từ khi đứng đầu bảng, cậu dạy cầu thủ cách giữ, không còn dạy cách giành.
{hlv} im lặng rất lâu. Ông già nói đúng.
**Thầy Silas:** Trận tới gặp Silver Falls Hydro. Thắng thôi chưa đủ, phải thắng cho ra thắng. Cách biệt hai bàn.
[Cảnh: Buổi tập chiều hôm đó]
**{hlv}:** Từ hôm nay, mọi bài tập đều kết thúc bằng một cú sút. Không có ngoại lệ.
**Sonny:** Kể cả bài chạy bền ạ?
**{hlv}:** Kể cả bài chạy bền. Chạy xong thì sút.

### Thắng
Cách biệt hai bàn. {doi_nha} trở lại top hai.
Tối đó, {hlv} nhận một tin nhắn ngắn của thầy Silas: "Được. Đừng quên cảm giác này."
**Tiago:** Đây mới là đội bóng tôi đã chọn!

### Thua
**Thầy Silas:** Vẫn còn sợ. Tôi thấy rõ từ trên khán đài.
{hlv} gật đầu. Anh sẽ không sợ lần nữa.

## Màn 7: Hàng thủ không có Luke

```man
doi_thu: tu_sinh
ten_doi: Highland Mist
quoc_gia: vietnam
suc_manh: 67
so_do: 4-3-3
ket_qua: thang
giu_sach_luoi: co
thuong: 2100000
ma: c2-m07
```

```sao
ten: Kane Lambert
vi_tri: ST
suc_manh: 72
skill: lightning-dribble
gioi_thieu: Mũi khoan tốc độ của Highland Mist, chạy trên dốc như chạy trên đường bằng.
```

### Mở đầu
[Cảnh: Bệnh viện tỉnh – buổi sáng]
Đầu gối của Luke cuối cùng cũng không chịu nổi. Bác sĩ cho nghỉ bốn tuần.
**Luke:** Bốn tuần… là hết mùa giải rồi còn gì.
**{hlv}:** Không. Bốn tuần là đủ để anh quay lại cho trận cuối. Còn bây giờ, tôi cần anh làm một việc khác.
**Luke:** Việc gì?
**{hlv}:** Ngồi cạnh tôi ở băng ghế. Chỉ cho hai cậu trung vệ trẻ biết lúc nào phải lùi, lúc nào phải dâng. Anh nhìn thấy những thứ tôi không thấy.
[Cảnh: Sân Highland Mist – sương phủ trắng]
**Hannah:** Hai trung vệ của ta, một đứa mười chín, một đứa hai mươi. Tổng số trận chuyên nghiệp: mười một.
**Luke:** Đủ rồi. Tôi đá trận đầu tiên năm mười tám tuổi. Bọn nhóc này giỏi hơn tôi hồi đó.

### Thắng
Sạch lưới. Hai trung vệ trẻ chạy về phía băng ghế, ôm chầm lấy Luke trước cả khi ôm nhau.
**Luke:** Hôm nay tôi không ra sân, mà vui hơn cả lúc được ra sân.
**{hlv}:** Vì hôm nay anh là thầy của chúng nó.

### Thua
**Luke:** Lỗi của tôi. Tôi chỉ sai một lần.
**{hlv}:** Còn có lần sau, anh Luke. Ta làm lại.

## Màn 8: Trận cầu sáu điểm

```man
doi_thu: tu_sinh
ten_doi: Delta Mudlarks
quoc_gia: vietnam
suc_manh: 68
so_do: 3-5-2
ket_qua: thang
thuong: 2200000
ma: c2-m08
```

```sao
ten: Lennox Thatcher
vi_tri: CM
suc_manh: 73
skill: eagle-eye
gioi_thieu: Đội trưởng Delta Mudlarks, người có nhiều đường chuyền quyết định nhất giải.
```

### Mở đầu
[Cảnh: Bảng xếp hạng dán ở quán cà phê đầu thị trấn]
{doi_nha} thứ hai. Delta Mudlarks thứ ba, kém đúng ba điểm. Thắng là bứt lên, thua là bị đuổi kịp.
**Kenny:** Hội cổ động viên giờ có năm trăm thành viên! Tôi đặt may năm trăm cái áo, nợ nhà may ba tháng.
**Ông Dalton:** Lần đầu tiên tôi phải đi mượn thêm ghế nhựa cho khán đài.
**Hannah:** Mudlarks đá ba trung vệ, hai cánh dâng rất rộng. Khoảng trống nằm ngay sau lưng hai cầu thủ chạy cánh của họ.
**{hlv}:** Tiago, Sonny. Trận này là của hai em. Cứ chạy vào khoảng trống đó cho đến khi họ phải lùi.
**Tiago:** Cuối cùng anh cũng cho tôi đá như ở Brazil rồi.

### Thắng
Sáu điểm. {doi_nha} bỏ xa nhóm bám đuổi. Thị trấn Silver Rock đốt pháo hoa như đêm giao thừa.
**Kenny:** Tôi trả được nợ nhà may rồi! Áo bán hết sạch!
**{hlv}:** Còn hai trận. Đừng ai đốt pháo nữa, để dành.

### Thua
**Ông Dalton:** Bị đuổi kịp rồi. Nhưng chưa bị vượt.
{hlv} bật lại băng hình ngay trên xe buýt về.

## Màn 9: Người khổng lồ ở nhà thi đấu futsal

```man
doi_thu: tu_sinh
ten_doi: Southfort Lightning
quoc_gia: vietnam
suc_manh: 70
so_do: 4-4-2
ngoi_sao: Dario Brask
ket_qua: thang
thuong: 2300000
ma: c2-m09
```

### Mở đầu
[Cảnh: Nhà thi đấu futsal Southfort – mười giờ đêm]
Mạng lưới của Hannah báo về: có một trung vệ châu Âu cao gần hai mét đang đá futsal phong trào ở Southfort.
**Hannah:** Dario Brask, hai mươi chín tuổi. Từng đá cho một đội hạng nhất châu Âu, rồi đứt dây chằng. Câu lạc bộ không gia hạn hợp đồng.
**{hlv}:** Một trung vệ thuận chân trái, vào bóng như xe tăng… mà không ai muốn anh ta?
**Hannah:** Ai cũng sợ cái đầu gối.
[Cảnh: Hành lang nhà thi đấu, sau trận futsal]
**Dario:** HLV một đội Hạng Ba? Anh đi nhầm chỗ rồi. Tôi không còn đá sân lớn nữa.
**{hlv}:** Vậy sao cuối tuần này anh lại nhận lời đá khách mời cho Southfort Lightning, gặp đúng đội của tôi?
**Dario:** …Vì tôi muốn biết cái đầu gối này còn chịu nổi chín mươi phút không.
**{hlv}:** Vậy ta cùng tìm câu trả lời. Đội tôi sẽ không nương tay đâu.

### Thắng
**Dario:** Đội của anh tấn công không ngừng. Tôi phải chạy suốt chín mươi phút, mà đầu gối vẫn ổn.
**{hlv}:** Tôi biết. Hannah đếm rồi: anh thắng mười bốn pha tranh chấp, không khập khiễng lần nào.
**Dario:** Anh đếm cả cái đó à? …Lần đầu tiên có người nhìn tôi mà không nhìn vào cái đầu gối.

### Thua
**Dario:** Thấy chưa? Đầu gối vẫn ổn. Đội của anh thì chưa.
{hlv} mỉm cười. Anh không buồn: anh vừa thấy một trung vệ thật sự.

## Màn 10: Trận quyết định thăng hạng

```man
doi_thu: tu_sinh
ten_doi: Eastmont Royals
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
ten: Drake Danvers
vi_tri: ST
suc_manh: 78
skill: shoot-thunder
gioi_thieu: Tiền đạo đắt giá nhất giải Hạng Ba. Cú sút sấm sét của anh ta từng làm rung cả xà ngang sân Eastmont.
```

### Mở đầu
[Cảnh: Vòng cuối giải Hạng Ba – sân Silver Rock, ba nghìn khán giả]
Hai đội bằng điểm. Đội thắng lên Hạng Nhì. Hoà thì Eastmont Royals lên nhờ hiệu số.
Khán đài gỗ không đủ chỗ. Người ta trèo lên cả mái tôn nhà văn hoá để xem.
**Tristan Lang:** Lượt đi tôi cho cậu ăn may với đội dự bị. Hôm nay Drake Danvers ra sân. Hết may rồi.
**{hlv}:** Lượt đi anh cho đội dự bị ra sân vì anh xem thường chúng tôi. Hôm nay anh không còn lý do đó nữa.
**Luke:** Thầy… đầu gối tôi ổn rồi. Cho tôi đá trận cuối. Chỉ trận này thôi.
**{hlv}:** Tôi để dành anh bốn tuần cho đúng hôm nay đấy, anh Luke.
Trên khán đài khách, một người đàn ông cao gần hai mét ngồi khoanh tay. Là Dario Brask.
**Dario:** Tôi chỉ muốn xem ai thắng thôi.

### Thắng
Tiếng còi mãn cuộc vang lên. {doi_nha} lên Hạng Nhì. Ông Dalton ngồi sụp xuống bậc khán đài, ôm mặt khóc.
**Tristan Lang:** Cậu thắng rồi, kế toán. Nhưng tôi có cách khác để đi lên. Hẹn gặp ở trên kia.
Dario bước xuống, đặt bàn tay to lớn lên vai {hlv}.
**Dario:** Hạng Nhì sẽ cần một trung vệ biết vào bóng. Đầu gối tôi… sẵn sàng rồi.
Dario Brask gia nhập {doi_nha}. Luke bảo đó là món quà lên hạng đẹp nhất anh từng thấy.

### Thua
**Tristan Lang:** Tiền vẫn thắng, cậu kế toán. Như mọi khi.
Dario đứng dậy rời khán đài. Ở cửa ra, anh quay lại nhìn {hlv} một lần.
**{hlv}:** Đá lại. Lần này ta không để mất một mét cỏ nào.

# Chương 3: Hạng Nhì khắc nghiệt

## Màn 1: Sân khách mười nghìn chỗ

```man
doi_thu: tu_sinh
ten_doi: Camberton Colliery
quoc_gia: vietnam
suc_manh: 66
so_do: 4-4-2
ket_qua: thang
thuong: 2500000
ma: c3-m01
```

```sao
ten: Tyson Nash
vi_tri: CB
suc_manh: 72
skill: tank-tackle
gioi_thieu: Trung vệ thợ mỏ của Camberton Colliery. Đá như đào than: chậm, chắc và không bao giờ bỏ cuộc.
```

### Mở đầu
[Cảnh: Sân vận động Camberton – mười nghìn chỗ ngồi]
Lần đầu tiên {doi_nha} bước ra một sân vận động thật sự. Khán đài bê tông, cỏ tự nhiên, đèn pha bốn góc.
**Sonny:** Thầy ơi… nhiều người quá.
**{hlv}:** Họ đến xem đội của họ, Sonny. Nhưng chín mươi phút nữa, họ sẽ nhớ tên em.
**Dario:** Hạng Nhì đá rắn hơn. Trung vệ ở đây không ngại va chạm.
**Hannah:** Camberton Colliery thắng cả năm trận sân nhà mùa trước. Họ rất ít khi để lọt lưới ở đây.
**Luke:** Tôi đá Hạng Nhì đúng một mùa, mười năm trước. Lần này tôi muốn ở lại lâu hơn.
**{hlv}:** Ta không lên đây để du lịch. Ta lên đây để đi tiếp.

### Thắng
**Ông Dalton:** Thắng trận ra mắt Hạng Nhì! Tôi phải gọi báo cho cả họ hàng!
**Hannah:** Đài truyền hình tỉnh xin phỏng vấn thầy đấy.
**{hlv}:** Em trả lời đi. Em hiểu đội này rõ hơn ai hết.

### Thua
Khán giả Camberton hát vang. {doi_nha} rời sân trong im lặng.
**Dario:** Chào mừng đến Hạng Nhì. Giờ thì ta học.

## Màn 2: Bản hợp đồng tài trợ

```man
doi_thu: tu_sinh
ten_doi: Orient Knitwear
quoc_gia: vietnam
suc_manh: 68
so_do: 4-3-3
ket_qua: thang
ghi_ban_toi_thieu: 2
thuong: 2600000
ma: c3-m02
```

```sao
ten: Theo Quigley
vi_tri: RW
suc_manh: 73
skill: arc-cross
gioi_thieu: Cầu thủ chạy cánh phải của Orient Knitwear. Mỗi đường tạt là một lần thủ môn phải đoán.
```

### Mở đầu
[Cảnh: Tầng mười hai, công ty vận tải Harvest – nơi {hlv} từng làm việc]
Hai năm sau ngày nghỉ việc, {hlv} quay lại tầng mười hai. Lần này trong bộ đồ thể thao của {doi_nha}.
**Chị Nora:** Giờ chị là giám đốc rồi đấy. Em đến đây để… xin việc lại à?
**{hlv}:** Em đến xin chị một thứ khác: tên công ty in trên ngực áo đội em.
**Chị Nora:** Harvest tài trợ cho một đội Hạng Nhì? Hội đồng quản trị sẽ hỏi chị lấy gì đảm bảo.
**{hlv}:** Chị đến xem trận gặp Orient Knitwear. Nếu đội em ghi từ hai bàn trở lên, chị sẽ có câu trả lời.
**Kenny:** Ông dám ra điều kiện với sếp cũ à? Tôi phục ông thật.
**Chị Nora:** Hai bàn. Chị nhớ đấy.

### Thắng
**Chị Nora:** Ngày xưa em nộp báo cáo tồn kho chậm nhất phòng. Hôm nay đội em ghi bàn nhanh nhất giải.
Bản hợp đồng tài trợ ba năm được ký ngay trong phòng thay đồ, trên cái bàn nhựa cũ.
**Ông Dalton:** Tôi mua lại được xe tải rồi! …À không, mua xe buýt cho đội trước đã.

### Thua
**Chị Nora:** Một bàn chưa đủ thuyết phục hội đồng, em ạ. Chị cho em thêm một cơ hội.
{hlv} gật đầu. Ở văn phòng hay ở sân cỏ, cơ hội thứ hai đều quý như nhau.

## Màn 3: Học viện đầu tiên

```man
doi_thu: tu_sinh
ten_doi: Golden Dragon Academy
quoc_gia: vietnam
suc_manh: 69
so_do: 4-3-3
ket_qua: thang
thuong: 2700000
ma: c3-m03
```

```sao
ten: Beckett Towne
vi_tri: CAM
suc_manh: 74
skill: dribble-magic
gioi_thieu: Viên ngọc mười tám tuổi của Golden Dragon Academy, được gọi là "cậu bé không biết mất bóng".
```

### Mở đầu
[Cảnh: Bãi đất trống sau sân vận động Silver Rock]
Tiền tài trợ đầu tiên không đi vào lương. {hlv} dùng nó để san phẳng bãi đất sau sân, trồng cỏ, dựng hai khung thành nhỏ.
**{hlv}:** Từ hôm nay, đây là học viện {doi_nha}. Ba mươi em nhỏ, mỗi chiều tập hai tiếng.
**Thầy Silas:** Cậu biết Golden Dragon Academy ở tỉnh bên không? Họ có ba trăm học viên, sân tập như châu Âu.
**{hlv}:** Em biết. Tuần này đội một gặp họ, để khánh thành học viện của mình.
**Thầy Silas:** Cậu định cho ba mươi đứa nhỏ xem đội cậu thua à?
**{hlv}:** Em định cho chúng xem đội em không bao giờ cúi đầu.
**Hannah:** Ba mươi đứa nhỏ được phát áo rồi. Đứa nào cũng đòi ngồi hàng đầu.

### Thắng
Ba mươi đứa trẻ tràn xuống sân sau tiếng còi mãn cuộc, xin chữ ký từng người. Có đứa xin cả chữ ký của {hlv}.
**Sonny:** Thầy ơi, ngày xưa em cũng đứng ngoài nhìn như tụi nhỏ. Giờ tụi nhỏ nhìn em.
**{hlv}:** Thì đừng bao giờ để tụi nhỏ thất vọng, Sonny.

### Thua
Mấy đứa nhỏ vẫn vỗ tay, dù đội nhà thua.
**Thầy Silas:** Bọn trẻ không cần cậu thắng. Nhưng cậu cần thắng cho chúng xem. Đá lại.

## Màn 4: Những người săn tài năng

```man
doi_thu: tu_sinh
ten_doi: Northwest Borderers
quoc_gia: vietnam
suc_manh: 70
so_do: 5-4-1
ket_qua: thang
cach_biet: 2
thuong: 2800000
ma: c3-m04
```

```sao
ten: Lincoln Harlow
vi_tri: GK
suc_manh: 76
skill: iron-grip
gioi_thieu: Thủ môn của Northwest Borderers, giữ sạch lưới tám trận liên tiếp.
```

### Mở đầu
[Cảnh: Khán đài sân Silver Rock – hàng ghế VIP mới lắp]
Ba người đàn ông mặc vest ngồi hàng ghế VIP, tay cầm sổ. Họ không đến xem {doi_nha}. Họ đến xem Sonny.
**Hannah:** Hai đội Hạng Nhất và một đội ở giải Vô địch Quốc gia. Đều hỏi giá Sonny.
**Sonny:** Thầy ơi… em có phải đi không?
**{hlv}:** Em muốn đi không?
**Sonny:** Em muốn ở lại. Nhưng nhà em cần tiền, bố em vừa ốm.
{hlv} không trả lời ngay. Anh nhớ những năm mình gác đam mê lại để đi làm nuôi gia đình.
**{hlv}:** Hôm nay em đá cho tốt. Chuyện còn lại, thầy và ông Dalton lo. Em không phải chọn giữa gia đình và bóng đá.
**Hannah:** Northwest Borderers giữ sạch lưới tám trận. Muốn thắng cách biệt hai bàn, ta phải vượt qua thủ môn giỏi nhất giải.

### Thắng
Sonny chạy như gió núi suốt chín mươi phút. Ba người mặc vest rời khán đài từ phút tám mươi.
**Ông Dalton:** Tôi ký hợp đồng mới cho Sonny rồi: lương gấp ba, cộng tiền chữa bệnh cho bố nó. Tiền tài trợ của cô Nora đấy.
**Sonny:** Thầy ơi… em ở lại! Em ở lại với {doi_nha}!

### Thua
**Sonny:** Em xin lỗi thầy. Em mải nghĩ chuyện nhà.
**{hlv}:** Không sao. Chuyện nhà em, thầy lo. Chuyện sân cỏ, ta làm lại.

## Màn 5: Phong bì dưới gầm bàn

```man
doi_thu: tu_sinh
ten_doi: Southern Galaxy
quoc_gia: vietnam
suc_manh: 72
so_do: 4-4-2
ket_qua: thang
thuong: 3000000
the: training_card_m
ma: c3-m05
```

```sao
ten: Milo Chase
vi_tri: CAM
suc_manh: 77
skill: kaiser-shot
gioi_thieu: Số 10 điệu nghệ của Southern Galaxy, đá hay nhất khi bị la ó nhiều nhất.
```

### Mở đầu
[Cảnh: Quán cà phê vắng – tối thứ Năm]
Một người đàn ông lạ đặt chiếc phong bì dày cộm lên bàn, đẩy về phía {hlv}.
**Người lạ:** Thứ Bảy gặp Southern Galaxy. Thua cách biệt một bàn thôi. Không ai biết đâu.
**{hlv}:** Tôi biết. Ba mươi đứa nhỏ ở học viện cũng sẽ biết. Cất đi.
[Cảnh: Phòng thay đồ – sáng thứ Bảy]
Tin đồn lan nhanh hơn {hlv} tưởng. Báo mạng giật tít: "HLV {doi_nha} bị nghi dàn xếp tỉ số?"
**Kenny:** Ông đừng lo. Hội cổ động viên tin ông. Tôi in sẵn băng rôn: "BÓNG ĐÁ SẠCH – SILVER ROCK".
**Dario:** Ở châu Âu tôi từng thấy chuyện này. Cách duy nhất để bịt miệng họ là thắng.
**{hlv}:** Không chỉ thắng. Thắng sạch, đá đẹp, để ai xem cũng hiểu đội này không bán.

### Thắng
Chiến thắng được đăng trên trang nhất báo tỉnh, kèm bức ảnh băng rôn của Kenny.
**Hannah:** Ban tổ chức giải đã vào cuộc. Người đưa phong bì bị bắt rồi, thầy ạ.
**{hlv}:** Vậy thì từ giờ ta chỉ cần lo một việc: bóng đá.

### Thua
Một tin nhắn lạ gửi đến: "Thua thì vẫn thua, sao không nhận tiền?"
{hlv} xoá tin nhắn. Rồi anh gọi cả đội ra sân tập lúc năm giờ sáng.

## Màn 6: Chuyến xe đêm xuyên miền Trung

```man
doi_thu: tu_sinh
ten_doi: Central White Sands
quoc_gia: vietnam
suc_manh: 73
so_do: 3-5-2
ket_qua: khong_thua
thuong: 3000000
ma: c3-m06
```

```sao
ten: Thane Osborne
vi_tri: CM
suc_manh: 77
skill: tank-tackle
gioi_thieu: Tiền vệ đánh chặn của Central White Sands, chạy mười hai cây số mỗi trận.
```

### Mở đầu
[Cảnh: Xe buýt của câu lạc bộ – mười bốn tiếng trên quốc lộ]
Chiếc xe buýt mới mua bằng tiền tài trợ, sơn màu của {doi_nha}. Ông Dalton tự tay lái chặng đầu.
**Ông Dalton:** Ngày xưa tôi lái xe tải chở gạch. Giờ chở cả một đội bóng. Đời lạ thật.
**Tiago:** Ở Brazil tôi từng đi xe buýt hai mươi tiếng để đá một trận. Mười bốn tiếng thì nhằm nhò gì.
**Hannah:** White Sands đá trên sân pha cát, nắng gió. Sau mười bốn tiếng ngồi xe, chân ta sẽ nặng.
**{hlv}:** Vậy hôm nay ta không cần thắng. Ta cần mang một điểm về. Giữ cự ly, đừng đua tốc độ với họ.
**Luke:** Không thua ở một sân khách đường xa mới là đội mạnh thật sự. Hồi tôi còn trẻ, đội tôi chưa làm được lần nào.

### Thắng
**Luke:** Một điểm sau mười bốn tiếng ngồi xe. Tôi già rồi mà vẫn muốn nhảy cẫng lên.
Trên chuyến xe về, cả đội hát vang những bài hát quê của Sonny. Dario học thuộc được nửa bài.
**{hlv}:** Ghi lại đi Hannah. Đội này đã biết đi đường xa.

### Thua
Mười bốn tiếng đường về, không ai nói câu nào.
**{hlv}:** Lần sau ta xuất phát sớm một ngày. Ta sai ở khâu chuẩn bị, không phải ở cầu thủ.

## Màn 7: Bị dẫn trước

```man
doi_thu: tu_sinh
ten_doi: Plateau Grey Tigers
quoc_gia: vietnam
suc_manh: 72
so_do: 4-3-3
ket_qua: thang
nguoc_dong: co
thuong: 3100000
ma: c3-m07
```

```sao
ten: Victor Darby
vi_tri: ST
suc_manh: 78
skill: lightning-dribble
gioi_thieu: Mũi nhọn của Plateau Grey Tigers, thường ghi bàn ngay trong mười lăm phút đầu.
```

### Mở đầu
[Cảnh: Phòng họp chiến thuật – đêm trước trận]
**Hannah:** Grey Tigers có một thói quen lạ: họ ghi bàn sớm, rồi lùi hết về phòng ngự.
**{hlv}:** Vậy nếu họ ghi trước, ta đừng hoảng. Họ lùi về là lúc ta dâng lên.
**Thầy Silas:** Cậu đang dạy cầu thủ cách bị dẫn trước đấy à?
**{hlv}:** Em dạy họ cách không sợ bị dẫn trước, thầy ạ. Đội nào muốn lên Hạng Nhất cũng phải biết lội ngược dòng.
**Thầy Silas:** Vậy trận này, tôi muốn xem đội cậu lội ngược dòng thật.
**Dario:** Để họ ghi trước? Thầy điên rồi. Nhưng… tôi tin thầy.
Mục tiêu nghe thật liều lĩnh. Nhưng {hlv} muốn đội mình học bài học khó nhất: đứng dậy sau cú ngã.

### Thắng
Bị dẫn trước, rồi lội ngược dòng. Khán đài Silver Rock như nổ tung.
**Thầy Silas:** Tôi dạy hai mươi khoá huấn luyện viên. Chưa học trò nào dám đặt mục tiêu như thế. Cậu là người đầu tiên làm được.
**{hlv}:** Tại thầy dạy em đừng sợ mà.

### Thua
**Dario:** Bị dẫn trước thì dễ. Lật ngược mới khó.
**{hlv}:** Thế nên ta mới tập. Làm lại.

## Màn 8: Mùa đông ở Silver Rock

```man
doi_thu: tu_sinh
ten_doi: Frostpeak Rangers
quoc_gia: vietnam
suc_manh: 75
so_do: 4-5-1
ket_qua: thang
giu_sach_luoi: co
thuong: 3200000
ma: c3-m08
```

```sao
ten: Byron Vance
vi_tri: LW
suc_manh: 80
skill: crescent-shot
gioi_thieu: Cầu thủ chạy cánh trái của Frostpeak Rangers. Cứa lòng vào góc xa là thương hiệu của anh ta.
```

### Mở đầu
[Cảnh: Sân Silver Rock – sương muối phủ trắng mặt cỏ]
Nhiệt độ năm độ. Dario và Tiago mặc ba lớp áo vẫn run. Sonny thì đi dép lê ra sân như ngày thường.
**Tiago:** Ở Brazil chưa bao giờ lạnh thế này! Chân tôi thành đá rồi!
**Sonny:** Trên bản em còn lạnh hơn nữa cơ. Anh chạy nhiều vào là ấm.
**Hannah:** Frostpeak Rangers quen đá trời lạnh. Họ cứa lòng từ cánh trái rất nguy hiểm.
**Luke:** Mùa này là mùa cuối của tôi ở Hạng Nhì. Tôi muốn thêm một trận sạch lưới.
**Dario:** Anh Luke, hôm nay anh chỉ huy, tôi làm bức tường. Không bóng nào qua được.
**{hlv}:** Hai người là hàng thủ tốt nhất tôi từng có. Giữ sạch lưới, rồi ta về uống trà gừng.

### Thắng
Sạch lưới. Luke và Dario đập tay nhau, hai bàn tay đỏ lựng vì lạnh.
**Luke:** Thầy biết không, tôi định giải nghệ cuối mùa này. Nhưng giờ… tôi muốn đá thêm một năm. Lên Hạng Nhất.
**{hlv}:** Vậy thì ta cùng lên, anh Luke.

### Thua
**Luke:** Lọt một bàn. Lạnh quá, tôi chậm mất nửa nhịp.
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
[Cảnh: Tập huấn mùa đông ở Đức – chuyến đi do Harvest tài trợ]
Lần đầu tiên {doi_nha} ra nước ngoài. Mười ngày tập huấn ở một thị trấn nhỏ phía nam nước Đức, tuyết phủ trắng mái nhà.
**Chị Nora:** Harvest trả tiền chuyến này, nhưng chị không trả vé về cho đứa nào thua giao hữu đâu nhé.
**Hannah:** Trận giao hữu cuối gặp Waldbach 09, đội hạng năm của Đức. Thủ môn của họ… thầy xem số liệu này đi.
**{hlv}:** Oren Kastell, ba mươi tuổi. Từng bắt chính ở hạng hai, rồi câu lạc bộ phá sản. Từ đó trôi dạt xuống hạng năm.
**Hannah:** Tỉ lệ cứu thua của anh ta cao hơn mọi thủ môn hạng hai. Ở hạng năm thì chẳng ai để ý.
[Cảnh: Sân tập phủ tuyết – trước trận]
**Oren:** Một đội bóng từ Việt Nam? Các anh đi xa thế chỉ để thua tôi à?
**{hlv}:** Chúng tôi đi xa thế để tìm một thủ môn. Hôm nay đội tôi sẽ thử ghi hai bàn vào lưới anh.
**Oren:** Hai bàn? Cả mùa này chưa ai ghi nổi hai bàn vào lưới tôi trong một trận.

### Thắng
**Oren:** Hai bàn… Đội anh chuyền nhanh đến mức tôi không kịp đọc hướng sút.
**{hlv}:** Anh vẫn cứu được những cú mà thủ môn khác không chạm nổi. Hannah đếm rồi.
**Oren:** Ai cũng quên tôi. Còn anh thì đếm từng pha cứu thua của tôi. …Cho tôi suy nghĩ.

### Thua
**Oren:** Thấy chưa? Không ai qua được tôi.
**{hlv}:** Chưa qua được thôi. Còn một ngày nữa mới về nước, ta đá lại.

## Màn 10: Lên Hạng Nhất

```man
doi_thu: tu_sinh
ten_doi: Northern Tempest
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
ten: Keaton Royce
vi_tri: ST
suc_manh: 84
skill: kaiser-shot
gioi_thieu: Vua phá lưới Hạng Nhì, được gọi là "cỗ máy dứt điểm" của Northern Tempest.
```

### Mở đầu
[Cảnh: Vòng cuối Hạng Nhì – sân Silver Rock mới nâng cấp, tám nghìn chỗ]
Thắng là lên Hạng Nhất. Hoà là đá play-off. Thua là ở lại.
**Hannah:** Keaton Royce ghi hai mươi hai bàn mùa này. Mười lần sút thì sáu lần trúng đích.
**Luke:** Thầy, cho tôi kèm cậu ta. Tôi chỉ cần chín mươi phút cuối cùng ở Hạng Nhì.
**{hlv}:** Anh Luke, Dario, hai người là bức tường. Nhưng bức tường nào cũng cần một người đứng sau nó.
Đúng lúc đó, điện thoại của {hlv} rung. Tin nhắn của Oren Kastell: "Tôi vừa hạ cánh. Nếu đội anh lên Hạng Nhất hôm nay, tôi ký."
**{hlv}:** Các cậu nghe rồi đấy. Có một thủ môn đang ngồi trên khán đài chờ chúng ta.
**Sonny:** Vậy thì thắng thôi thầy!

### Thắng
{doi_nha} lên Hạng Nhất. Thị trấn Silver Rock thức trắng đêm, tiếng trống của ông cụ năm nào vang tới sáng.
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
ten_doi: Jade Bay Seagulls
quoc_gia: vietnam
suc_manh: 72
so_do: 4-4-2
ket_qua: thang
thuong: 3500000
ma: c4-m01
```

```sao
ten: Hayden Lark
vi_tri: RM
suc_manh: 78
skill: lightning-dribble
gioi_thieu: Cầu thủ chạy cánh nhanh nhất Hạng Nhất, từng bị bắt việt vị mười lần trong một trận.
```

### Mở đầu
[Cảnh: Sân Silver Rock – xe truyền hình trực tiếp đỗ ngoài cổng]
Lần đầu tiên trận đấu của {doi_nha} được truyền hình trực tiếp toàn quốc. Bình luận viên gọi họ là "câu chuyện cổ tích của bóng đá Việt".
**Phóng viên:** HLV {hlv}, anh từng là nhân viên văn phòng. Anh có sợ người ta nói anh chỉ gặp may?
**{hlv}:** Ba mùa giải liền thì không còn là may nữa, chị ạ.
**Kenny:** Hội cổ động viên lên hai nghìn người rồi! Tôi bỏ việc công ty để làm hội trưởng toàn thời gian!
**{hlv}:** Ông cũng bỏ việc à, Kenny?
**Kenny:** Ông dạy tôi đấy chứ ai!
**Hannah:** Cả nước đang xem, thầy ạ. Đừng để họ chuyển kênh.

### Thắng
Bình luận viên hét khản cổ. Trên mạng, cái tên {doi_nha} được tìm kiếm nhiều thứ ba cả nước trong ngày.
**Ông Dalton:** Ba đội ở giải Vô địch Quốc gia gọi đến hỏi mua cầu thủ của ta. Tôi bảo: không bán.
**{hlv}:** Chú nói đúng. Ta không bán giấc mơ.

### Thua
**Phóng viên:** Anh nghĩ sao về nhận định "cổ tích đã kết thúc"?
**{hlv}:** Cổ tích không kết thúc ở trang đầu của một chương mới. Hẹn trận sau.

## Màn 2: Mạng lưới tuyển trạch

```man
doi_thu: tu_sinh
ten_doi: Lowland Lions
quoc_gia: vietnam
suc_manh: 74
so_do: 4-3-3
ket_qua: thang
ghi_ban_toi_thieu: 2
thuong: 3700000
ma: c4-m02
```

```sao
ten: Liam Thayer
vi_tri: CDM
suc_manh: 79
skill: eagle-eye
gioi_thieu: Tiền vệ trụ của Lowland Lions, chuyền dài bốn mươi mét như đặt bằng tay.
```

### Mở đầu
[Cảnh: Phòng phân tích – một căn phòng nhỏ treo kín bản đồ Việt Nam]
Trên bản đồ có hai mươi chiếc đinh ghim đỏ. Mỗi chiếc là một học trò cũ của thầy Silas, giờ làm huấn luyện viên ở khắp các tỉnh.
**Thầy Silas:** Hai mươi người này sẽ là đôi mắt của cậu. Cậu không thể tự mình đi khắp nước tìm cầu thủ.
**{hlv}:** Em cảm ơn thầy. Tháng nào em cũng sẽ đọc hết báo cáo của họ.
**Hannah:** Em làm phần mềm chấm điểm rồi: báo cáo nào có cầu thủ trên bảy điểm sẽ tự báo về điện thoại thầy.
**{hlv}:** Hannah này, nếu không có em, đội này vẫn còn đang đá sân đất.
**Hannah:** Em biết mà. Thầy nhớ tăng lương cho em đấy.
**Thầy Silas:** Trận gặp Lowland Lions, ba học trò của tôi sẽ ngồi khán đài. Cho họ thấy đội cậu tấn công thế nào.

### Thắng
Ba huấn luyện viên tỉnh gửi báo cáo ngay trong đêm. Một báo cáo có dòng in đậm: "Cầu thủ chạy cánh người Brazil, bị lãng quên ở South Cape."
**{hlv}:** Hannah, lưu cái này lại. Ưu tiên số một.
**Hannah:** Em lưu rồi. Anh ta tên là Caio Venturim.

### Thua
**Thầy Silas:** Học trò tôi báo cáo: "Đội {doi_nha} đá chưa dứt khoát." Cậu nghe có quen không?
{hlv} gật đầu. Câu đó nghe quen thật.

## Màn 3: Tristan Lang trở lại

```man
doi_thu: tu_sinh
ten_doi: Eastmont Royals
quoc_gia: vietnam
suc_manh: 75
so_do: 4-3-3
ket_qua: khong_thua
thuong: 3800000
ma: c4-m03
```

```sao
ten: Drake Danvers
vi_tri: ST
suc_manh: 81
skill: shoot-thunder
gioi_thieu: Vẫn là cú sút sấm sét ấy, giờ đã ở Hạng Nhất. Anh ta chưa quên trận thua ở Silver Rock.
```

### Mở đầu
[Cảnh: Sân Eastmont – khán đài mới xây, mái che kính]
Eastmont Royals đã mua lại suất Hạng Nhất của một câu lạc bộ giải thể. Họ có sân mới, cầu thủ mới, và vẫn là Tristan Lang.
**Tristan Lang:** Lại gặp nhau rồi, cậu kế toán. Tôi đã bảo hẹn gặp ở trên này mà.
**{hlv}:** Anh đi thang máy, chúng tôi leo cầu thang. Nhưng giờ thì ta đứng cùng một tầng.
**Tristan Lang:** Đẹp lời đấy. Drake Danvers đã chờ trận này cả năm rồi.
**Dario:** Drake à? Tôi cũng chờ.
**Hannah:** Royals mạnh hơn ta về đội hình. Lấy một điểm trên sân họ là kết quả tốt.
**{hlv}:** Không thua. Rồi về sân nhà, ta tính tiếp.

### Thắng
**Tristan Lang:** …Cậu biết không, mùa trước chủ tịch suýt sa thải tôi vì thua cậu. Năm nay cũng vậy.
**{hlv}:** Anh Tristan, anh là HLV giỏi. Anh chỉ cần tin cầu thủ của mình hơn tin tiền.
Tristan Lang không đáp. Nhưng lần đầu tiên, anh ta chủ động bắt tay {hlv}.

### Thua
**Tristan Lang:** Tiền vẫn thắng, như tôi đã nói.
**{hlv}:** Chưa hết mùa đâu, anh Tristan.

## Màn 4: Cánh phải không có Sonny

```man
doi_thu: tu_sinh
ten_doi: Newhope Sugar
quoc_gia: vietnam
suc_manh: 76
so_do: 5-4-1
ket_qua: thang
thuong: 4000000
ma: c4-m04
```

```sao
ten: Tyrell Hurst
vi_tri: CB
suc_manh: 81
skill: tank-tackle
gioi_thieu: Thủ lĩnh hàng thủ năm người của Newhope Sugar, vào bóng rất rát mà chưa từng nhận thẻ đỏ.
```

### Mở đầu
[Cảnh: Sân bay – sáng sớm]
Sonny được gọi lên đội tuyển U23 quốc gia. Cả đội ra sân bay tiễn, Kenny mang theo băng rôn.
**Sonny:** Thầy ơi, em đi rồi đội làm sao?
**{hlv}:** Đội vẫn là đội, Sonny. Em đi để học thêm, rồi về dạy lại bọn nhỏ ở học viện.
**Sonny:** Em hứa. Thầy giữ chỗ cánh phải cho em nhé.
[Cảnh: Phòng thay đồ – trước trận]
**Hannah:** Newhope Sugar đá năm hậu vệ. Không có tốc độ của Sonny, ta rất khó xuyên phá.
**Tiago:** Thì để tôi tạt bóng. Họ lùi càng thấp, đường cong của tôi càng có chỗ.
**{hlv}:** Đúng. Hôm nay ta không đi xuyên qua họ. Ta bay qua đầu họ.

### Thắng
Ở trại tập trung U23, Sonny xem trận qua điện thoại, hét to đến nỗi cả phòng phải bịt tai.
Tin nhắn của Sonny: "Thầy ơi, đội mình đá hay quá! Em sẽ về sớm!"
**{hlv}:** Em cứ học cho xong. Cánh phải vẫn để dành cho em.

### Thua
**Tiago:** Không có thằng nhóc, đội mình hụt hẳn một chân.
**{hlv}:** Thì ta tập chạy bằng chân còn lại. Làm lại.

## Màn 5: Khủng hoảng chấn thương

```man
doi_thu: tu_sinh
ten_doi: Thornhill Red Steel
quoc_gia: vietnam
suc_manh: 78
so_do: 4-4-2
ket_qua: khong_thua
thuong: 4200000
the: training_card_m
ma: c4-m05
```

```sao
ten: Bastian Nye
vi_tri: CM
suc_manh: 82
skill: dribble-magic
gioi_thieu: Tiền vệ kỹ thuật của Thornhill Red Steel, rê bóng trong một mét vuông.
```

### Mở đầu
[Cảnh: Phòng y tế mới của câu lạc bộ – bảy cái giường, bảy cầu thủ chấn thương]
Ba trận trong tám ngày. Lịch thi đấu Hạng Nhất không thương ai.
**Bác sĩ Hart:** Bảy ca chấn thương, thầy ạ. Tôi chưa bao giờ thấy nhiều thế này.
**Hannah:** Quãng chạy của cả đội giảm mười hai phần trăm so với đầu mùa. Các cậu ấy kiệt sức rồi.
**{hlv}:** Lỗi của tôi. Tôi bắt họ chạy như hồi Hạng Ba, mà Hạng Nhất thì khác.
**Oren:** Thầy à, ở Đức chúng tôi có câu: đội mệt thì phải đá thông minh. Hôm nay ta đừng đua, ta giữ.
**{hlv}:** Oren nói đúng. Hôm nay mục tiêu là không thua. Giữ sức, giữ đội hình, giữ niềm tin.

### Thắng
Một điểm quý như vàng. Các cầu thủ nằm vật ra sân, không còn sức đứng dậy ăn mừng.
**{hlv}:** Tuần sau cả đội nghỉ hai ngày. Không ai được ra sân tập, kể cả tôi.
**Hannah:** Thầy mà nghỉ được hai ngày, em đi bằng đầu.

### Thua
**Oren:** Không sao. Mệt mà thua là bình thường. Mệt mà bỏ cuộc mới đáng xấu hổ.
{hlv} gật đầu, rồi lập lại lịch tập từ đầu.

## Màn 6: Hai nghìn người hát

```man
doi_thu: tu_sinh
ten_doi: Blue Bay Submarines
quoc_gia: vietnam
suc_manh: 79
so_do: 3-5-2
ket_qua: thang
cach_biet: 2
thuong: 4300000
ma: c4-m06
```

```sao
ten: Tavish Blanchard
vi_tri: CAM
suc_manh: 83
skill: crescent-shot
gioi_thieu: Nhạc trưởng của Blue Bay Submarines, cứa lòng từ ngoài vòng cấm như vẽ.
```

### Mở đầu
[Cảnh: Khán đài B sân Silver Rock – khán đài của hội cổ động viên]
Kenny đứng trên bục, cầm loa. Sau lưng ông là hai nghìn người mặc áo {doi_nha}, mỗi người cầm một tờ giấy chép lời bài hát.
**Kenny:** Hôm nay ta tập bài mới! Bài này tôi viết về ông {hlv}, ai hát sai lời phạt hít đất!
**{hlv}:** Kenny, ông viết bài hát về tôi à?
**Kenny:** Về ông, về ông Dalton, về chiếc xe tải bị bán, về Sonny chân đất. Về tất cả chúng ta.
**Hannah:** Blue Bay Submarines đá ba trung vệ. Ta cần thắng cách biệt hai bàn để vượt lên vị trí thứ hai.
**{hlv}:** Hai nghìn người hát cho ta. Ta trả họ hai bàn thắng cách biệt.

### Thắng
Hai nghìn người hát bài của Kenny từ phút đầu tiên đến phút cuối cùng. Không ai hát sai lời.
**Kenny:** Ông {hlv}! Tôi khóc rồi đây này! Hội trưởng khóc thì hội viên cũng được khóc!
**{hlv}:** Cảm ơn ông, Kenny. Từ ngày đầu tiên, ông là người duy nhất không bảo tôi điên… à không, ông có bảo, nhưng vẫn đi theo tôi.

### Thua
Bài hát vẫn vang lên sau tiếng còi mãn cuộc, chậm hơn, buồn hơn, nhưng không dừng.
**Kenny:** Hát tiếp đi các bạn! Đội mình rồi sẽ thắng!

## Màn 7: Trận cuối của Luke

```man
doi_thu: tu_sinh
ten_doi: Cloudwood Mountaineers
quoc_gia: vietnam
suc_manh: 80
so_do: 4-3-3
ket_qua: thang
giu_sach_luoi: co
thuong: 4500000
ma: c4-m07
```

```sao
ten: Flynn Lawson
vi_tri: ST
suc_manh: 85
skill: kaiser-shot
gioi_thieu: Tiền đạo số một của Cloudwood Mountaineers. Mùa này đã ghi bàn vào lưới mọi đội Hạng Nhất, trừ {doi_nha}.
```

### Mở đầu
[Cảnh: Phòng thay đồ – trận đấu cuối cùng của Luke Farrell]
Ba mươi bảy tuổi, hai mươi năm sự nghiệp. Đầu gối không cho phép nữa: Luke tuyên bố giải nghệ sau trận này.
**Luke:** Thầy biết không, cái ngày thầy đến, tôi đã nghĩ thầy ở không quá ba tháng.
**{hlv}:** Còn tôi đã nghĩ anh sẽ là người đầu tiên đuổi tôi đi.
**Luke:** Ha. Thầy cho tôi đá thêm ba năm, lên hai hạng. Tôi còn đòi gì nữa.
**Dario:** Anh Luke, hôm nay anh đeo băng đội trưởng. Tôi lo hàng thủ, anh chỉ cần chỉ huy.
**Oren:** Một trận sạch lưới cho anh. Tôi hứa.
**{hlv}:** Cả đội nghe đây. Hôm nay ta tiễn một người đã ở lại khi không còn ai ở lại. Không để một quả bóng nào lọt lưới.

### Thắng
Phút 85, {hlv} thay Luke ra. Tám nghìn khán giả đứng dậy vỗ tay suốt hai phút.
Luke cởi băng đội trưởng, quấn lên tay Dario, rồi đi thẳng đến băng ghế, ôm {hlv} thật lâu.
**Luke:** Mùa sau tôi về học viện dạy bọn nhỏ đá trung vệ. Thầy nhận tôi chứ?
**{hlv}:** Học viện để sẵn một cái còi cho anh từ lâu rồi.

### Thua
**Luke:** Lọt một bàn. Thôi, trận cuối cũng không trọn vẹn được.
**Oren:** Không. Tôi đã hứa. Thầy, cho chúng tôi đá lại trận này.

## Màn 8: Đêm trước nước rút

```man
doi_thu: tu_sinh
ten_doi: Pearl Island Dawn
quoc_gia: vietnam
suc_manh: 81
so_do: 4-3-3
ket_qua: thang
thuong: 4600000
ma: c4-m08
```

```sao
ten: Heath Audley
vi_tri: LW
suc_manh: 84
skill: shoot-thunder
gioi_thieu: Cầu thủ chạy cánh trái của Pearl Island Dawn, sút bằng cả hai chân mạnh như nhau.
```

### Mở đầu
[Cảnh: Sân tập vắng – mười giờ đêm]
Còn ba vòng. {doi_nha} đứng thứ hai, kém đội đầu bảng một điểm, hơn đội thứ ba hai điểm. Hai đội đầu lên thẳng giải Vô địch Quốc gia.
{hlv} ngồi một mình trên băng ghế. Hannah mang ra hai cốc trà nóng.
**Hannah:** Thầy đang nghĩ gì vậy?
**{hlv}:** Anh nghĩ về cái thùng các-tông hôm rời văn phòng. Trong đó chỉ có cuốn sổ và một tờ giấy báo trúng tuyển. Giờ anh có một đội bóng.
**Hannah:** Thầy có cả một thị trấn, thầy ạ.
**{hlv}:** Ừ. Vì thế anh sợ làm họ thất vọng hơn bao giờ hết.
**Hannah:** Trận này gặp Pearl Island Dawn. Họ đang cần điểm để trụ hạng, sẽ đá như trận cuối cùng.

### Thắng
Ba điểm. {doi_nha} vẫn đứng thứ hai, khoảng cách với đội thứ ba nới rộng.
**Hannah:** Báo cáo từ mạng lưới tuyển trạch, thầy ạ. Caio Venturim… đội của anh ta gặp ta ở vòng sau.
**{hlv}:** Vậy thì anh ta sẽ được thấy ta tận mắt.

### Thua
**Hannah:** Rơi xuống thứ ba rồi, thầy.
**{hlv}:** Vẫn còn hai vòng. Đá lại, đừng để mất thêm điểm nào.

## Màn 9: Cánh chim cuối bản đồ

```man
doi_thu: tu_sinh
ten_doi: South Cape Firestorm
quoc_gia: vietnam
suc_manh: 83
so_do: 4-3-3
ngoi_sao: Caio Venturim
ket_qua: thang
thuong: 4800000
ma: c4-m09
```

### Mở đầu
[Cảnh: Sân South Cape Firestorm – cực nam đất nước]
Caio Venturim, hai mươi bảy tuổi, thuận chân trái. Sang Việt Nam ba năm, bị đẩy xuống băng ghế dự bị, rồi bị cho mượn đến tận South Cape.
**Tiago:** Caio! Tôi biết cậu ta. Hồi nhỏ chúng tôi đá cùng một giải trẻ ở Brazil. Cậu ta là thiên tài thật sự.
**{hlv}:** Vậy sao một thiên tài lại ở cuối bản đồ?
**Tiago:** Vì cậu ta không chịu đá cánh phải như HLV muốn. Cậu ta chỉ đá cánh trái, cắt vào trong, cứa lòng. HLV nào cũng bảo cậu ta ích kỷ.
**Hannah:** Số liệu nói khác: khi được đá cánh trái, cứ hai trận anh ta có một bàn thắng hoặc một kiến tạo.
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
ten_doi: Metro Sky Dragons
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
ten: Travis Norwood
vi_tri: CAM
suc_manh: 88
skill: kaiser-shot
gioi_thieu: Đội trưởng Metro Sky Dragons, cựu tuyển thủ quốc gia, đã thăng hạng ba lần với ba đội khác nhau.
```

### Mở đầu
[Cảnh: Vòng cuối giải Hạng Nhất – sân Silver Rock, mười hai nghìn chỗ, chật kín]
Thắng là lên giải Vô địch Quốc gia. Không thắng thì Eastmont Royals của Tristan Lang sẽ vượt lên.
Ông Dalton mặc lại chiếc sơ mi trắng của ngày đầu tiên gặp {hlv}. Ông bảo đó là áo may mắn.
Tin nhắn của Tristan Lang: "Đội tôi đang thắng ở Eastmont. Đến lượt cậu."
**Luke:** Tôi không còn ra sân nữa mà hồi hộp hơn cả hồi còn đá. Thầy cố lên.
**Hannah:** Travis Norwood là cựu tuyển thủ quốc gia. Anh ta biết cách chơi những trận như thế này hơn bất kỳ ai.
**{hlv}:** Còn ta biết cách chơi cho nhau. Đó là thứ ta luôn có, từ ngày đội chỉ có mười bốn người.
Ở khán đài khách, một người đàn ông da ngăm đội mũ lưỡi trai ngồi lặng lẽ. Lần này là Caio Venturim.
**Tiago:** Thầy ơi, nhìn kìa! Lại là chiêu mũ lưỡi trai của tôi!
**{hlv}:** Thì ta làm như lần trước. Đá cho người đội mũ lưỡi trai thấy ta là ai.

### Thắng
{doi_nha} lên giải Vô địch Quốc gia. Từ sân đất Hạng Ba đến hạng đấu cao nhất, chỉ trong ba mùa giải.
Caio đi thẳng vào phòng thay đồ, nơi cả đội đang ướt sũng nước ngọt và nước mắt.
**Caio:** Tiago bảo ở đây người ta để tôi đá cánh trái. Còn giữ chỗ không?
**{hlv}:** Cánh trái đã chờ cậu từ hôm ở South Cape.
Caio Venturim gia nhập {doi_nha}. Ở Eastmont, Tristan Lang tắt điện thoại, mỉm cười một mình.

### Thua
Tin nhắn của Tristan Lang: "Hẹn gặp ở giải Vô địch Quốc gia. À quên, chỉ mình tôi thôi."
{hlv} cất điện thoại. Mùa giải chưa kết thúc cho đến khi anh nói nó kết thúc. Đá lại.

# Chương 5: Đỉnh cao

## Màn 1: Bốn mươi nghìn khán giả

```man
doi_thu: tu_sinh
ten_doi: Capital City Eagles
quoc_gia: vietnam
suc_manh: 78
so_do: 4-3-3
ket_qua: khong_thua
thuong: 5000000
ma: c5-m01
```

```sao
ten: Fraser Kerr
vi_tri: CB
suc_manh: 84
skill: eagle-eye
gioi_thieu: Trung vệ đội trưởng của Capital City Eagles, ba lần vô địch quốc gia.
```

### Mở đầu
[Cảnh: Sân vận động Capital City – bốn mươi nghìn chỗ]
Vòng 1 giải Vô địch Quốc gia. Đối thủ là nhà đương kim vô địch, trên sân của họ.
**Sonny:** Thầy… bốn mươi nghìn người. Em đếm không xuể.
**{hlv}:** Đừng đếm, Sonny. Ngày đầu ở Silver Rock chỉ có ba trăm người, và em vẫn đá như có ba vạn.
**Caio:** Bóng đá vẫn là bóng đá. Mười một người, một quả bóng, hai khung thành.
**Oren:** Tôi từng bắt chính ở sân năm mươi nghìn chỗ. Tin tôi đi, khi bóng lăn, chẳng ai nghe thấy tiếng khán đài nữa.
**Hannah:** Capital City Eagles chưa thua trận sân nhà nào trong hai mùa. Không thua đã là một cột mốc.
**{hlv}:** Vậy ta bắt đầu bằng một cột mốc.

### Thắng
Không thua nhà vô địch trên sân của họ. Báo chí cả nước chạy cùng một dòng tít: "Tân binh không biết sợ".
**Ông Dalton:** Tôi ngồi khán đài VIP mà chân run như hồi lần đầu lái xe tải.
**{hlv}:** Chú quen dần đi. Chú sẽ còn ngồi đó nhiều lắm.

### Thua
**Fraser Kerr:** Chào mừng đến giải Vô địch Quốc gia, tân binh.
{hlv} bắt tay anh ta, mỉm cười: "Hẹn gặp lại, đội trưởng."

## Màn 2: Chiến thắng đầu tiên trên đỉnh

```man
doi_thu: tu_sinh
ten_doi: Coldriver Fortune
quoc_gia: vietnam
suc_manh: 80
so_do: 4-4-2
ket_qua: thang
thuong: 5300000
ma: c5-m02
```

```sao
ten: Corbin Lester
vi_tri: ST
suc_manh: 86
skill: lightning-dribble
gioi_thieu: Tiền đạo tốc độ của Coldriver Fortune, bản hợp đồng kỷ lục của mùa giải.
```

### Mở đầu
[Cảnh: Phòng họp báo – trước trận sân nhà đầu tiên ở giải Vô địch Quốc gia]
**Phóng viên:** Anh {hlv}, đội anh có tổng giá trị đội hình thấp nhất giải. Anh có nghĩ mình trụ hạng được không?
**{hlv}:** Tôi không đếm giá trị đội hình. Tôi đếm số người đã ở lại khi đội còn đá sân đất. Con số đó cao nhất giải.
**Chị Nora:** Harvest gia hạn tài trợ năm năm. Em cứ lo đá, chị lo phần tiền.
**Kenny:** Hội cổ động viên giờ có mười nghìn người, có chi hội ở ba thành phố lớn và… một người ở Brazil, là mẹ của Tiago.
**Tiago:** Mẹ tôi thức ba giờ sáng để xem đấy. Thắng trận này cho bà ấy ngủ ngon nhé.
**{hlv}:** Ta thắng trận đầu tiên ở hạng đấu cao nhất. Cho mẹ Tiago, cho ông Dalton, cho tất cả.

### Thắng
Chiến thắng đầu tiên ở giải Vô địch Quốc gia. Ở Brazil, mẹ của Tiago gửi một tin nhắn thoại chỉ toàn tiếng hét.
**Tiago:** Bà ấy bảo: "Cảm ơn ông HLV văn phòng!"
**{hlv}:** Nói với bác là con cảm ơn bác đã sinh ra một hậu vệ biết tạt bóng.

### Thua
**Phóng viên:** Anh vẫn nghĩ mình trụ hạng được chứ?
**{hlv}:** Tôi nghĩ mình thắng được trận sau. Mỗi lần một trận thôi.

## Màn 3: Cúp Quốc gia – lần cuối với Tristan Lang

```man
doi_thu: tu_sinh
ten_doi: Eastmont Royals
quoc_gia: vietnam
suc_manh: 82
so_do: 4-3-3
ket_qua: thang
thuong: 5600000
ma: c5-m03
```

```sao
ten: Drake Danvers
vi_tri: ST
suc_manh: 86
skill: shoot-thunder
gioi_thieu: Lần thứ ba đối đầu {doi_nha}. Cú sút sấm sét của Drake giờ là mạnh nhất Hạng Nhất.
```

### Mở đầu
[Cảnh: Cúp Quốc gia, vòng 1/8 – sân Eastmont]
Tristan Lang ở lại Hạng Nhất thêm một mùa. Nhưng ở Cúp Quốc gia, hạng đấu không còn ý nghĩa.
**Tristan Lang:** Cậu biết không, cả mùa hè tôi chỉ nghĩ đến một trận. Trận này.
**{hlv}:** Tôi cũng vậy, anh Tristan. Anh là đối thủ khiến tôi giỏi lên nhiều nhất.
**Tristan Lang:** Đừng có tâng bốc tôi. …Mà nói thật, tôi cũng vậy.
**Dario:** Drake. Lại là anh ta. Hôm nay tôi không cho anh ta chạm bóng trong vòng cấm.
**Hannah:** Royals dồn toàn lực cho trận này, họ không giữ sức cho giải Hạng Nhất. Đây là trận chung kết của họ.
**{hlv}:** Thì ta tôn trọng họ bằng cách đá như một trận chung kết.

### Thắng
**Tristan Lang:** Được rồi. Tôi chịu thua cậu thêm một lần. Từ giờ tôi không gọi cậu là kế toán nữa.
**{hlv}:** Thế anh gọi tôi là gì?
**Tristan Lang:** HLV {hlv}. Đi tiếp đi. Vô địch cúp này cho tôi đỡ nhục.

### Thua
**Tristan Lang:** Cuối cùng cũng thắng được cậu một lần!
**{hlv}:** Chúc mừng anh, anh Tristan. Nhưng cúp còn dài, và tôi muốn đá lại.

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
**Ông Dalton:** Sáu mươi hai tuổi tôi mới làm hộ chiếu. Cả đời chưa bao giờ nghĩ sẽ cần đến nó.
**Hannah:** Daegeum Tigers chạy rất nhiều, pressing từ phút đầu. Họ thắng chủ yếu nhờ thể lực.
**{hlv}:** Vậy ta chuyền một chạm, chuyền nhanh hơn họ chạy. Và ta cần ghi hai bàn trên đất khách: mang lợi thế về nhà là đi được nửa đường.
**Sonny:** Thầy ơi, ở đây lạnh như trên bản em!
**Caio:** Lạnh thì sút cho nóng người. Tôi có cảm giác hôm nay là ngày của cánh trái.

### Thắng
Hai bàn trên đất Hàn. Báo chí Hàn Quốc gọi {doi_nha} là "đội bóng thị trấn nhỏ đá như một dàn nhạc".
**Hannah:** Lượt về chỉ còn là thủ tục thôi, thầy ạ. Ta vào vòng bảng rồi.
**{hlv}:** Đừng nói chữ "thủ tục". Tôn trọng đối thủ đến phút cuối cùng.

### Thua
**Ông Dalton:** Hộ chiếu làm rồi, phải đá cho đáng chứ.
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
**Sonny:** Thầy ơi, khán giả ở đây không la ó. Đội mình chuyền hay họ cũng vỗ tay.
**{hlv}:** Đó là văn hoá bóng đá, Sonny. Một ngày nào đó, khán đài Silver Rock cũng sẽ như vậy.
**Hannah:** Shiokaze chuyền chính xác chín mươi phần trăm. Họ không mất bóng, họ chỉ chờ ta mất bóng.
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
ten_doi: Old Citadel Phoenix
quoc_gia: vietnam
suc_manh: 86
so_do: 4-3-3
ket_qua: thang
thuong: 6500000
ma: c5-m06
```

```sao
ten: Calvin Thurston
vi_tri: CAM
suc_manh: 90
skill: eagle-eye
gioi_thieu: Nhạc trưởng của Old Citadel Phoenix. Người ta bảo anh ta thấy đường chuyền trước khi đồng đội kịp chạy.
```

### Mở đầu
[Cảnh: Bán kết Cúp Quốc gia – sân trung lập]
Còn hai trận nữa là đến chiếc cúp. Và một giấc mơ mà {hlv} chưa dám nói thành lời.
**Thầy Silas:** Cậu biết vì sao tôi đến xem trận này không?
**{hlv}:** Vì thầy muốn thấy học trò vào chung kết?
**Thầy Silas:** Vì HLV của Old Citadel Phoenix cũng là học trò của tôi. Hai học trò đối đầu nhau. Tôi ngồi giữa khán đài, không cổ vũ ai cả.
**{hlv}:** Vậy em sẽ cố cho thầy một trận đấu đẹp.
**Hannah:** Calvin Thurston điều phối mọi đợt tấn công của họ. Muốn thắng, phải bóp nghẹt khu trung tuyến.
**Dario:** Bóp nghẹt là việc của tôi.

### Thắng
{doi_nha} vào chung kết Cúp Quốc gia. Thầy Silas đứng dậy giữa khán đài, vỗ tay cho cả hai học trò.
**Thầy Silas:** Cậu học được điều tôi chưa từng dạy: làm cho người khác tin.
**{hlv}:** Thầy dạy em đấy chứ. Thầy chỉ không nói ra thôi.

### Thua
**Thầy Silas:** Hôm nay học trò kia thắng. Ngày mai thì chưa biết.
{hlv} cúi chào thầy rồi quay về phòng thay đồ. Đá lại.

## Màn 7: Cuộc đua vô địch

```man
doi_thu: tu_sinh
ten_doi: Capital City Eagles
quoc_gia: vietnam
suc_manh: 87
so_do: 4-3-3
ket_qua: thang
thuong: 6800000
ma: c5-m07
```

```sao
ten: Hudson Moss
vi_tri: ST
suc_manh: 91
skill: kaiser-shot
gioi_thieu: Vua phá lưới giải Vô địch Quốc gia hai mùa liền, mũi nhọn của Capital City Eagles.
```

### Mở đầu
[Cảnh: Sân Silver Rock – mười lăm nghìn chỗ sau lần nâng cấp thứ ba]
Lượt về gặp nhà vô địch. Thắng trận này, {doi_nha} chỉ còn kém họ hai điểm. Cuộc đua vô địch chính thức bắt đầu.
**Kenny:** Vé bán hết trong mười phút! Có người xếp hàng từ năm giờ sáng!
**Chị Nora:** Em biết không, cả công ty chị xin nghỉ chiều nay. Chị duyệt hết.
**{hlv}:** Chị Nora… ngày xưa em xin nghỉ một buổi chiều mà phải viết ba lá đơn.
**Chị Nora:** Ngày xưa em chưa dẫn dắt đội bóng đứng thứ hai cả nước.
**Hannah:** Lần trước ta không thua họ trên sân khách. Lần này họ sẽ không xem thường ta nữa.
**{hlv}:** Tốt. Ta cũng chẳng muốn bị xem thường thêm lần nào.

### Thắng
Đánh bại nhà vô địch. Khoảng cách trên bảng xếp hạng thu hẹp lại còn hai điểm.
**Fraser Kerr:** Lần trước tôi chào mừng anh đến giải đấu. Lần này tôi phải chào mừng anh đến cuộc đua.
**{hlv}:** Cảm ơn đội trưởng. Cuộc đua còn dài.

### Thua
**Hudson Moss:** Tân binh thì vẫn là tân binh.
{hlv} lặng lẽ ghi tên anh ta vào sổ. Lần sau sẽ khác.

## Màn 8: Lá thư từ châu Âu

```man
doi_thu: tu_sinh
ten_doi: Azure Bay Sea Kings
quoc_gia: vietnam
suc_manh: 89
so_do: 4-4-2
ket_qua: thang
thuong: 7200000
ma: c5-m08
```

```sao
ten: Curtis Manning
vi_tri: GK
suc_manh: 92
skill: iron-grip
gioi_thieu: Thủ môn số một đội tuyển quốc gia, bức tường cuối cùng của Azure Bay Sea Kings.
```

### Mở đầu
[Cảnh: Văn phòng câu lạc bộ – một lá thư viết bằng tiếng Anh]
Một câu lạc bộ châu Âu gửi lời đề nghị: họ muốn Sonny. Phí chuyển nhượng bằng mười năm ngân sách của {doi_nha}.
**Sonny:** Thầy… em không biết phải làm sao.
**{hlv}:** Em còn nhớ hôm bên bờ suối không? Thầy hỏi em có muốn đá bóng thật không.
**Sonny:** Em nhớ. Em bảo phải hỏi bố mẹ.
**{hlv}:** Lần này em không cần hỏi ai. Em hỏi chính mình: em muốn đi xa đến đâu?
**Sonny:** Em muốn… một ngày nào đó được đá ở châu Âu. Nhưng em muốn vô địch với {doi_nha} trước.
**Ông Dalton:** Vậy thì cuối mùa hẵng đi. Họ chờ được thì chờ. Còn ta, ta còn một mùa giải để đi cùng nhau.
**Hannah:** Trận này gặp Azure Bay Sea Kings. Thủ môn của họ là số một đội tuyển, rất khó ghi bàn.

### Thắng
Sonny chạy khắp sân như ngày đầu ở bản Moorland. Cuối trận, cậu chạy đến ôm {hlv}.
**Sonny:** Thầy ơi, em sẽ đi châu Âu. Nhưng sau khi ta nâng cúp. Em hứa.
**{hlv}:** Thầy sẽ tiễn em ra sân bay. Lần này thầy mang băng rôn.

### Thua
**Sonny:** Em mất tập trung. Lá thư cứ hiện ra trong đầu.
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
[Cảnh: Cúp CLB Đông Á, lượt cuối vòng bảng – sân Silver Rock]
Thắng là vào tứ kết. Đối thủ là Hoshizora FC, nhà vô địch Nhật Bản, với số 10 mà cả châu Á đang nhắc tên: Isagi Yoichi.
**Hannah:** Thầy xem đoạn băng này đi. Isagi không chạy nhiều, nhưng lúc nào cũng đứng đúng chỗ bóng sắp đến. Như thể nhìn thấy trước.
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

## Màn 10: Chung kết – Tấm vé đến Siêu cúp B4F

```man
doi_thu: tu_sinh
ten_doi: Capital City Eagles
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
ten: Hudson Moss
vi_tri: ST
suc_manh: 96
skill: kaiser-shot
gioi_thieu: Vua phá lưới, nhà vô địch, và là người duy nhất còn đứng giữa {doi_nha} với Siêu cúp B4F.
```

### Mở đầu
[Cảnh: Chung kết Cúp Quốc gia – sân vận động quốc gia, năm mươi nghìn khán giả]
Nhà vô địch Cúp Quốc gia năm nay nhận tấm vé cuối cùng dự Siêu cúp B4F, nơi quy tụ những câu lạc bộ mạnh nhất châu lục.
Bốn năm trước, {hlv} ngồi ở tầng mười hai, vẽ sơ đồ chiến thuật lên mặt sau tờ hoá đơn. Hôm nay, tờ hoá đơn ấy được đóng khung treo trong phòng thay đồ.
**Ông Dalton:** Cậu có nhớ ngày đầu tiên không? Mười bốn cầu thủ, một cái quạt trần, và một ông già bán cây keo trả lương.
**{hlv}:** Em nhớ từng ngày, chú ạ.
**Luke:** Hôm nay tôi dẫn ba mươi đứa nhỏ ở học viện lên xem. Đứa nào cũng đòi mặc áo số của thầy… mà thầy làm gì có số áo.
**{hlv}:** Thì in chữ "HLV" thôi, anh Luke.
Trên khán đài, một chàng trai Nhật Bản đội mũ lưỡi trai ngồi lặng lẽ. Lần này, cả đội không cần ai nhắc cũng biết đó là ai.
**Tiago:** Thầy ơi, lại là chiêu mũ lưỡi trai!
**{hlv}:** Cả đội nghe đây. Từ sân đất Silver Rock đến đây, ta chưa bao giờ đá vì chiếc cúp. Ta đá vì nhau. Hôm nay cũng vậy.

### Thắng
{doi_nha} vô địch Cúp Quốc gia. Tấm vé dự Siêu cúp B4F thuộc về một câu lạc bộ đến từ thị trấn nhỏ tên là Silver Rock.
Isagi Yoichi bước xuống sân giữa cơn mưa pháo giấy, đi thẳng đến chỗ {hlv}.
**Isagi:** Tôi muốn thấy thứ bóng đá mà anh nhìn thấy. Ở Siêu cúp B4F, hãy để tôi khoác áo {doi_nha}.
**{hlv}:** Chào mừng cậu, Isagi. Ở đội này, không ai đứng một mình.
Isagi Yoichi gia nhập {doi_nha}. Đêm đó, Hannah gửi {hlv} một đoạn băng: một tiền đạo sút như sấm sét, rê bóng như tia chớp. Người ta gọi anh ta là Loki. Mùa sau, giấc mơ còn lớn hơn nữa.

### Thua
**Hudson Moss:** Đến được đây là giỏi rồi, đội bóng thị trấn.
Isagi đứng dậy rời khán đài. Ở cửa ra, cậu dừng lại, quay đầu nhìn {hlv} một lần.
**{hlv}:** Ta đá lại. Từ Silver Rock đến đây, chưa bao giờ ta bỏ cuộc.
