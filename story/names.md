# Bảng tên riêng của chế độ Story

File này là **nguồn duy nhất** cho tên riêng trong truyện (logic.md 29.1, luật EN1–EN12). Mỗi nhân vật, đội bóng, ngôi sao đối thủ và địa danh hư cấu có **một tên tiếng Anh**, dùng chung cho bản tiếng Việt lẫn bản tiếng Anh. Tên riêng không đổi theo ngôn ngữ; chỉ câu chữ và danh xưng quanh nó đổi.

Muốn đổi một tên: sửa ở bảng này trước, rồi sửa cho khớp trong `story.md`, `bible.md`, `story.sample.md`, danh sách `names` của `art/manifest.json` (tên cũ giữ lại làm tên gọi khác) và bản dịch tiếng Anh. Sau đó chạy `cd apps/server && node --test test/story-names.test.js`.

Mục lục: 1. Quy tắc · 2. Nhân vật · 3. Người nói không có tên riêng · 4. Tên giữ nguyên · 5. Đội bóng · 6. Ngôi sao đối thủ · 7. Địa danh · 8. Từ giữ tiếng Việt và gợi ý dịch · 9. Ngoài truyện · 10. Ghi chú cho người dịch · 11. Những chỗ cố ý chưa đổi

---

## 1. Quy tắc

- **Một tên, hai ngôn ngữ.** `ten_doi`, `ten` trong khối `sao`, tên người nói (`**Tên:**`) và mọi lần nhắc tên trong lời thoại đều viết đúng tên ở cột "Tên mới". Bản tiếng Anh dùng lại đúng các tên này, không dịch thêm lần nữa.
- **Danh xưng theo ngôn ngữ của câu.** Bản tiếng Việt giữ danh xưng tiếng Việt trước tên: "thầy Silas", "ông Dalton", "chị Nora", "chú Tony", "anh Luke", "bác sĩ Hart". Bản tiếng Anh viết "Coach Silas", "Mr. Dalton", "Nora" (cột "Bản tiếng Anh gọi").
- **Tên mới giữ âm đầu hoặc nét nghĩa của tên cũ** để người đã quen truyện nhận ra (Hà → Hannah, Lực → Luke, Sĩ → Silas, Tâm → Hart). Không tên nào trùng nhau, trùng cầu thủ đặc biệt (Loki, Isagi Yoichi, Oren Kastell, Dario Brask, Tiago Marlen, Caio Venturim) hay trùng sáu CLB của giải đấu (Crimson Unit, Eclipse Pulse, Vortex Crown, Nova Fang, Rift Empire, Ember Axis).
- **Tên đội** theo kiểu câu lạc bộ tiếng Anh, hợp luật tên đội của game (3–30 ký tự; chữ, số, khoảng trắng và `. ' & -`). Tên dài nhất hiện nay là 22 ký tự.
- **Nước thật, giải thật, từ chung thì không đổi:** Việt Nam, Hàn Quốc, Nhật Bản, Đức, Brazil, Sài Gòn, V-League; tên hạng đấu, cúp, phòng ban là từ chung, bản tiếng Việt giữ, bản tiếng Anh dịch (mục 8).
- **Không đổi:** `{hlv}`, `{doi_nha}`, `{manager}`, mã màn (`ma: c1-m01`), giá trị `cau_thu` / `ngoi_sao`, id và thư mục ảnh (`characters/thu-ha`, `scenes/san-da-bac`…).

---

## 2. Nhân vật

Cột "Tên cũ" liệt kê mọi cách gọi đã dùng trước khi đổi. Chữ in đậm ở cột "Bản tiếng Việt gọi" là tên người nói (nhãn `**…:**`) trong `story.md`.

| Tên cũ | Tên mới (đầy đủ) | Bản tiếng Việt gọi | Bản tiếng Anh gọi | Vai | Ghi chú |
|---|---|---|---|---|---|
| {hlv} (trước 2026-12-22 mặc định "Huy") | không đổi | **{hlv}**; người khác gọi "thầy {hlv}", "cậu", "ông"; lời kể gọi "anh" | {hlv}; "Coach {hlv}"; lời kể: "he" | Nhân vật chính | Tên do người chơi đặt. Không còn tên mặc định: đội chưa có tên HLV thì dùng tên tài khoản, xem mục 11 |
| Mai Thu Hà · Thu Hà · Hà · Trợ lý Thu Hà | **Hannah May** | **Hannah**; phần hướng dẫn: "Trợ lý Hannah" | Hannah; phần hướng dẫn: "Assistant Hannah" | Phân tích số liệu, sau là trợ lý | Hà → Hannah, Mai → May. Ảnh: `thu-ha` |
| Ông Trịnh Văn Đạt · ông Đạt · chú Đạt | **Trevor Dalton** | **Ông Dalton**; {hlv} gọi "chú" | Mr. Dalton | Chủ tịch CLB | Đạt → Dalton, Trịnh → Trevor. Luôn gọi bằng họ. Ảnh: `ong-dat` |
| Bà Liên | **Lillian Dalton** | bà Lillian | Mrs. Dalton | Vợ ông Dalton | Chỉ có trong `bible.md` |
| Trịnh Minh Phúc · Phúc | **Felix Dalton** | Felix | Felix | Con trai ông Dalton | Phúc (hạnh phúc) → Felix |
| Thầy Quách Văn Cường · thầy Cường · Cường | **Conrad Quaid** | **Thầy Conrad** | Coach Conrad; người ngang hàng gọi "Conrad" | HLV trưởng cũ | Cường → Conrad, Quách → Quaid. Ảnh: `thay-cuong` |
| Phan Văn Lực · Lực · anh Lực · ông Lực | **Luke Farrell** | **Luke**; "anh Luke"; chị Flora gọi "ông Luke nhà em" | Luke | Đội trưởng, trung vệ | Lực → Luke, Phan → Farrell. Cũng là ngôi sao của Team Conrad (C1 M10). Ảnh: `luc` |
| Chị Hoa | **Flora Farrell** | **Chị Flora** | Flora | Vợ Luke, bán bánh đa trộn | Hoa → Flora. Ảnh: `chi-hoa` |
| Bống | **Bonnie** | Bonnie | Bonnie | Con gái Luke, tám tuổi | Chỉ có trong `bible.md` |
| Trần Quốc Khánh · Khánh | **Kenny Travers** | **Kenny** | Kenny | Bạn đồng nghiệp cũ, trưởng hội cổ động viên | Khánh → Kenny, Trần → Travers. Cũng là người nói trong lời dẫn của game. Ảnh: `khanh` |
| Chị Ngân · cô Ngân | **Nora** | **Chị Nora**; ông Dalton gọi "cô Nora" | Nora | Trưởng phòng cũ, sau là giám đốc, nhà tài trợ | Ngân → Nora. Chưa có họ. Ảnh: `chi-ngan` |
| Thầy Sĩ | **Silas** | **Thầy Silas** | Coach Silas | Người thầy ở khoá huấn luyện | Sĩ → Silas. Chưa có họ. Ảnh: `thay-si` |
| Ông Bính | **Bennett** | **Ông Bennett** | Mr. Bennett | Thủ quỹ CLB | Bính → Bennett (họ). Ảnh: `ong-binh` |
| Chú Thìn | **Tony** | **Chú Tony** | Tony | Phó chủ tịch, chủ quán karaoke | Thìn → Tony. Ảnh: `chu-thin` |
| Lò Văn Sơn · Sơn · thằng Sơn | **Sonny Lowe** | **Sonny**; "thằng Sonny" | Sonny | Tiền đạo cánh phải, mười bảy tuổi | Sơn → Sonny, Lò → Lowe. Cũng là ngôi sao của Moorland Village XI (C1 M5). Ảnh: `son` |
| Chú Pản | **Pat** | **Chú Pat** | Uncle Pat | Chú của Sonny | Pản → Pat. Ảnh: `chu-pan` |
| Lã Tuấn · anh Tuấn | **Tristan Lang** | **Tristan Lang**; {hlv} gọi "anh Tristan" | Tristan Lang; {hlv} gọi "Mr. Lang" | Chủ tịch kiêm HLV Eastmont Royals | Tuấn → Tristan, Lã → Lang. Ảnh: `la-tuan` |
| Bố · ông Hiền | **Henry** (họ theo {hlv}) | **Bố**; người khác gọi "ông Henry" | Dad; người khác gọi "Henry" | Bố của {hlv}, kế toán nhà máy xi măng | Hiền → Henry. Bản tiếng Anh không viết "Mr. + họ" vì họ là của người chơi. Ảnh: `bo` |
| Khiêm | **Kieran** | **Kieran** | Kieran | Bạn cùng khoá huấn luyện (C1 M2); theo `bible.md` sau là HLV đối thủ ở Chương 5 | Khiêm → Kieran. Khác người với Calvin Thurston (mục 6). Ảnh: `khiem` |
| Nông Minh Quý · Quý · thằng Quý | **Quinn Nolan** | **Quinn**; "thằng Quinn" | Quinn | Tiền vệ, thợ sửa xe máy | Quý → Quinn, Nông → Nolan. Ảnh: `quy` |
| Đỗ Văn Tùng · Tùng | **Tucker Dodd** | Tucker | Tucker | Thủ môn, lái xe tải cho ông Dalton | Tùng → Tucker, Đỗ → Dodd. Ảnh: `tung` |
| Đoàn Văn Đức "Đức Cò" · thằng Đức Cò | **Duncan Doyle**, biệt danh **"Stork"** | Stork; "thằng Stork" | Stork | Tiền đạo cắm, cao mét tám tám | Cò → Stork (con cò: cao, gầy). Tên đầy đủ chỉ ở dòng `ten:` của C1 M10 |
| Ông Cửu | **Cuthbert** | ông Cuthbert | old Cuthbert | Người đánh trống, tám mươi tuổi | Cửu → Cuthbert |
| Lưu Quang Đức · ông Đức | **Derek Lloyd** | ông Derek | Derek; trang trọng: Mr. Lloyd | Trưởng phòng Kinh doanh (C1 M1) | Đức → Derek, Lưu → Lloyd. Là ngôi sao của Harvest Freight Sales |
| Bác sĩ Tâm | **Hart** | **Bác sĩ Hart** | Dr. Hart | Bác sĩ của đội | Tâm (trái tim) → Hart (họ). Không có ảnh |
| Bà Sáu | **Sadie** | bà Sadie | old Sadie | Chủ quán cá nướng ở Eastport | Sáu → Sadie |
| Cao Bá Hùng · thằng Hùng | **Hector Cole** | "thằng Hector" | Hector | Đội trưởng Ferryside FC | Mục 6 |
| Đoàn Văn Khải · thằng Khải | **Kyle Donovan** | "thằng Kyle" | Kyle | Tiền đạo cánh của Skyvale White Steel | Mục 6 |
| Đặng Phi Long · Phi Long | **Drake Danvers** | Drake | Drake | Tiền đạo của Eastmont Royals, ba lần gặp | Long (rồng) → Drake. Mục 6 |

Ba ngôi sao đối thủ có lời thoại (không có ảnh): **Quentin Mace** (Mạc Đăng Quang, C2 M3), **Fraser Kerr** (Kha Vĩnh Phúc, C5 M1), **Hudson Moss** (Mộc Gia Hưng, C5 M7 và M10).

---

## 3. Người nói không có tên riêng

Đây là danh từ chung: bản tiếng Việt giữ nguyên, bản tiếng Anh dịch.

| Bản tiếng Việt | Bản tiếng Anh | Ghi chú |
|---|---|---|
| **Mẹ** | Mom | Mẹ của {hlv}. Ảnh: `me` ("Mom" đã có trong `names`) |
| **Bố** | Dad | Bố của {hlv}. Ảnh: `bo` ("Dad" đã có trong `names`) |
| **Phóng viên** | Reporter | Không có ảnh |
| **Người lạ** | Stranger | Kẻ dụ bán độ ở C3 M5. Không có ảnh |
| ông Tây · thằng Tây | the foreigner | Cách người thị trấn gọi Tiago lúc chưa biết tên. Không phải tên riêng |
| mẹ Hannah · bố Hannah · mẹ Tiago · bố Luke | Hannah's mother · Hannah's father · Tiago's mother · Luke's father | Chưa có tên |

---

## 4. Tên giữ nguyên

| Tên | Vì sao |
|---|---|
| Tiago (Marlen) · Dario (Brask) · Oren (Kastell) · Caio (Venturim) · Isagi (Yoichi) · Loki | Cầu thủ đặc biệt có trong bảng players (`cau_thu`, `ngoi_sao`). Người nói viết tên gọi: **Tiago**, **Dario**, **Oren**, **Caio**, **Isagi** |
| Baek Seung-ho (C5 M4) · Mizuhara Sota (C5 M5, có lời thoại) | Ngôi sao của đội Hàn Quốc và Nhật Bản, đã viết kiểu quốc tế |
| Waldbach 09 · Daegeum Tigers · Shiokaze Minato FC · Hoshizora FC | Đội nước ngoài, đã viết kiểu quốc tế |
| Việt Nam · Hàn Quốc · Nhật Bản · Đức · Brazil · Bồ Đào Nha · châu Âu · châu Á · Đông Á · Sài Gòn | Nơi có thật. Bản tiếng Anh viết Vietnam, South Korea, Japan, Germany, Brazil, Portugal, Europe, Asia, East Asia, Saigon |
| V-League | Tên giải có thật, dùng trong tên Chương 4 |
| B4F | Tên game, tên đội trong cảnh mở đầu và tên Siêu cúp |

---

## 5. Đội bóng trong truyện

50 màn, 46 đội khác nhau (Eastmont Royals và Capital City Eagles gặp ba lần). Cột "Gọi tắt" là cách lời thoại tiếng Việt gọi đội khi không viết đủ tên; bản tiếng Anh dùng đúng cách gọi tắt đó.

| Màn | Tên cũ (`ten_doi`) | Tên mới | Gọi tắt | Cách đổi |
|---|---|---|---|---|
| C1 M1 | Phòng Kinh doanh Hưng Thịnh | **Harvest Freight Sales** | lời kể vẫn viết "Phòng Kinh doanh" (tên phòng ban) | Hưng Thịnh → Harvest; công ty vận tải → Freight; phòng Kinh doanh → Sales |
| C1 M2 | U19 Lam Giang | **Blue River U19** | – | Lam Giang (sông xanh) → Blue River |
| C1 M3 | Xi Măng Núi Hồng | **Red Hill Cement** | Red Hill | dịch nghĩa |
| C1 M4 | Lâm Nghiệp Khe Mây | **Cloud Creek Foresters** | Cloud Creek | dịch nghĩa (Foresters = người làm rừng) |
| C1 M5 | Tuyển Bản Mường Lạn | **Moorland Village XI** | bản Moorland | Mường Lạn → Moorland (giữ âm M–L); XI = đội mười một người |
| C1 M6 | Bến Thủy FC | **Ferryside FC** | Ferryside | bến đò bên sông |
| C1 M7 | Cảng Hải Đông | **Eastport Dockers** | – | Hải Đông → Eastport; Dockers = thợ cảng |
| C1 M8 | Đường Sắt Ga Mới | **New Junction Railway** | New Junction | dịch nghĩa |
| C1 M9 | Sóng Biển Hải Đông | **Eastport Breakers** | – | sóng biển → Breakers |
| C1 M10 | Đội thầy Cường | **Team Conrad** | lời kể: "đội thầy Conrad" | đội nội bộ của thầy Conrad |
| C2 M1 | Gạch Men Tân Phú | **Newfield Tileworks** | – | Tân Phú → Newfield; gạch men → Tileworks |
| C2 M2 | Thép Trắng Lũng Vân | **Skyvale White Steel** | White Steel | Lũng Vân (thung lũng mây) → Skyvale |
| C2 M3 | Hải Long Vịnh Bắc | **North Bay Sea Dragons** | Sea Dragons | dịch nghĩa |
| C2 M4 | Học viện Ánh Dương | **Sunlight Academy** | – | dịch nghĩa |
| C2 M5 | Cao Su Đồi Đỏ | **Ruby Hill Rubber** | – | Đồi Đỏ → Ruby Hill (không dùng "Red Hill" vì đã là Núi Hồng) |
| C2 M6 | Thủy Điện Thác Bạc | **Silver Falls Hydro** | – | dịch nghĩa |
| C2 M7 | Sương Mù Cao Nguyên | **Highland Mist** | – | dịch nghĩa |
| C2 M8 | Phù Sa Châu Thổ | **Delta Mudlarks** | Mudlarks | châu thổ → Delta; phù sa → Mudlarks |
| C2 M9 | Tia Chớp Thành Nam | **Southfort Lightning** | – | Thành Nam → Southfort |
| C2 M10, C4 M3, C5 M3 | Hoàng Gia Đông Sơn | **Eastmont Royals** | Royals | Đông Sơn → Eastmont; Hoàng Gia → Royals |
| C3 M1 | Than Cẩm Sơn | **Camberton Colliery** | – | Cẩm Sơn → Camberton (giữ âm C); mỏ than → Colliery |
| C3 M2 | Dệt Kim Phương Đông | **Orient Knitwear** | – | dịch nghĩa |
| C3 M3 | Học viện Rồng Vàng | **Golden Dragon Academy** | – | dịch nghĩa |
| C3 M4 | Biên Phòng Tây Bắc | **Northwest Borderers** | – | dịch nghĩa |
| C3 M5 | Ngân Hà Phương Nam | **Southern Galaxy** | – | dịch nghĩa |
| C3 M6 | Cát Trắng Miền Trung | **Central White Sands** | White Sands | dịch nghĩa |
| C3 M7 | Hổ Xám Tây Nguyên | **Plateau Grey Tigers** | Grey Tigers | Tây Nguyên → Plateau |
| C3 M8 | Băng Giá Hoàng Liên | **Frostpeak Rangers** | – | dãy Hoàng Liên → Frostpeak |
| C3 M9 | Waldbach 09 | **Waldbach 09** | – | giữ nguyên (đội Đức) |
| C3 M10 | Phong Vân Kinh Bắc | **Northern Tempest** | – | phong vân (gió mây) → Tempest; Kinh Bắc → Northern |
| C4 M1 | Hải Âu Vịnh Ngọc | **Jade Bay Seagulls** | – | dịch nghĩa |
| C4 M2 | Sư Tử Đồng Bằng | **Lowland Lions** | – | dịch nghĩa |
| C4 M4 | Mía Đường Tân Hưng | **Newhope Sugar** | – | Tân Hưng → Newhope |
| C4 M5 | Thép Đỏ Thái Hưng | **Thornhill Red Steel** | – | Thái Hưng → Thornhill (giữ âm Th) |
| C4 M6 | Tàu Ngầm Vịnh Xanh | **Blue Bay Submarines** | – | dịch nghĩa |
| C4 M7 | Sơn Cước Mây Ngàn | **Cloudwood Mountaineers** | – | sơn cước → Mountaineers; mây ngàn → Cloudwood |
| C4 M8 | Bình Minh Đảo Ngọc | **Pearl Island Dawn** | – | dịch nghĩa |
| C4 M9 | Bão Lửa Đất Mũi | **South Cape Firestorm** | – | Đất Mũi → South Cape |
| C4 M10 | Thiên Long Thủ Phủ | **Metro Sky Dragons** | – | thiên long → Sky Dragons; thủ phủ → Metro |
| C5 M1, C5 M7, C5 M10 | Đại Bàng Kinh Kỳ | **Capital City Eagles** | – | Kinh Kỳ → Capital City |
| C5 M2 | Thần Tài Sông Hàn | **Coldriver Fortune** | – | Sông Hàn → Coldriver; thần tài → Fortune |
| C5 M4 | Daegeum Tigers | **Daegeum Tigers** | – | giữ nguyên (đội Hàn Quốc) |
| C5 M5 | Shiokaze Minato FC | **Shiokaze Minato FC** | Shiokaze | giữ nguyên (đội Nhật Bản) |
| C5 M6 | Phượng Hoàng Cố Đô | **Old Citadel Phoenix** | – | cố đô → Old Citadel |
| C5 M8 | Hải Vương Vịnh Biếc | **Azure Bay Sea Kings** | – | hải vương → Sea Kings; vịnh biếc → Azure Bay |
| C5 M9 | Hoshizora FC | **Hoshizora FC** | – | giữ nguyên (đội Nhật Bản) |

Đội mẫu trong `story.sample.md`: Đội Mẫu Sao Trắng → **Sample White Stars**; Đội Mẫu Hổ Đen → **Sample Black Tigers** (gọi tắt "Black Tigers"); ví dụ trong phần hướng dẫn định dạng: Học viện Sao Đỏ → Red Star Academy, Lê Bá Kiệt → Leo Baxter, Ông Tư → Ông Ted, Thu Hà → Hannah. Sato Kenji giữ nguyên.

---

## 6. Ngôi sao đối thủ (khối `sao`)

46 khối `sao`, 43 người khác nhau. Chỉ số của ngôi sao sinh theo seed của tên (logic.md 1.8 S10) nên đổi nhẹ sau khi đổi tên; `suc_manh`, `vi_tri`, `skill` và lời giới thiệu giữ nguyên.

| Màn | Tên cũ (`ten`) | Tên mới | Vị trí | Đội |
|---|---|---|---|---|
| C1 M1 | Lưu Quang Đức | **Derek Lloyd** | ST | Harvest Freight Sales |
| C1 M2 | Đinh Quang Vũ | **Vaughn Denham** | CAM | Blue River U19 |
| C1 M3 | Hà Văn Tảng | **Harvey Stone** | CB | Red Hill Cement |
| C1 M4 | Lục Văn Đá | **Logan Flint** | GK | Cloud Creek Foresters |
| C1 M5 | Lò Văn Sơn | **Sonny Lowe** | RW | Moorland Village XI |
| C1 M6 | Cao Bá Hùng | **Hector Cole** | ST | Ferryside FC |
| C1 M7 | Vi Văn Mạnh | **Mason Vale** | LW | Eastport Dockers |
| C1 M8 | Trần Đức Toàn | **Tobias Tranter** | CM | New Junction Railway |
| C1 M10 | Phan Văn Lực | **Luke Farrell** | CB | Team Conrad |
| C1 M10 | Đoàn Văn Đức | **Duncan Doyle** | ST | Team Conrad |
| C2 M1 | Bùi Đức Mạnh | **Magnus Burke** | ST | Newfield Tileworks |
| C2 M2 | Đoàn Văn Khải | **Kyle Donovan** | RW | Skyvale White Steel |
| C2 M3 | Mạc Đăng Quang | **Quentin Mace** | ST | North Bay Sea Dragons |
| C2 M4 | Huỳnh Tấn Phát | **Finley Hughes** | CAM | Sunlight Academy |
| C2 M5 | Mai Xuân Trường | **Truman Maddox** | CDM | Ruby Hill Rubber |
| C2 M6 | Lý Hoàng Nam | **Nathan Leigh** | LM | Silver Falls Hydro |
| C2 M7 | Lâm Phúc Khang | **Kane Lambert** | ST | Highland Mist |
| C2 M8 | Thạch Minh Luân | **Lennox Thatcher** | CM | Delta Mudlarks |
| C2 M10, C4 M3, C5 M3 | Đặng Phi Long | **Drake Danvers** | ST | Eastmont Royals |
| C3 M1 | Nông Đức Tài | **Tyson Nash** | CB | Camberton Colliery |
| C3 M2 | Quách Thiện | **Theo Quigley** | RW | Orient Knitwear |
| C3 M3 | Tô Hoài Bắc | **Beckett Towne** | CAM | Golden Dragon Academy |
| C3 M4 | Hà Quang Lĩnh | **Lincoln Harlow** | GK | Northwest Borderers |
| C3 M5 | Châu Khải Minh | **Milo Chase** | CAM | Southern Galaxy |
| C3 M6 | Ông Văn Thìn | **Thane Osborne** | CM | Central White Sands |
| C3 M7 | Đàm Khắc Vũ | **Victor Darby** | ST | Plateau Grey Tigers |
| C3 M8 | Vũ Thanh Bình | **Byron Vance** | LW | Frostpeak Rangers |
| C3 M10 | Vương Đình Kiên | **Keaton Royce** | ST | Northern Tempest |
| C4 M1 | Lạc Văn Hào | **Hayden Lark** | RM | Jade Bay Seagulls |
| C4 M2 | Thái Bảo Lâm | **Liam Thayer** | CDM | Lowland Lions |
| C4 M4 | Hứa Văn Tài | **Tyrell Hurst** | CB | Newhope Sugar |
| C4 M5 | Nghiêm Xuân Bách | **Bastian Nye** | CM | Thornhill Red Steel |
| C4 M6 | Bạch Quốc Thịnh | **Tavish Blanchard** | CAM | Blue Bay Submarines |
| C4 M7 | Lương Đức Phong | **Flynn Lawson** | ST | Cloudwood Mountaineers |
| C4 M8 | Âu Dương Hải | **Heath Audley** | LW | Pearl Island Dawn |
| C4 M10 | Ngô Hải Triều | **Travis Norwood** | CAM | Metro Sky Dragons |
| C5 M1 | Kha Vĩnh Phúc | **Fraser Kerr** | CB | Capital City Eagles |
| C5 M2 | Lữ Thành Công | **Corbin Lester** | ST | Coldriver Fortune |
| C5 M4 | Baek Seung-ho | Baek Seung-ho (giữ nguyên) | CM | Daegeum Tigers |
| C5 M5 | Mizuhara Sota | Mizuhara Sota (giữ nguyên) | RW | Shiokaze Minato FC |
| C5 M6 | Tôn Thất Khiêm | **Calvin Thurston** | CAM | Old Citadel Phoenix |
| C5 M7, C5 M10 | Mộc Gia Hưng | **Hudson Moss** | ST | Capital City Eagles |
| C5 M8 | Mẫn Đức Cường | **Curtis Manning** | GK | Azure Bay Sea Kings |

Lưu ý: "Ông Văn Thìn" có họ là Ông, không phải danh xưng; tên mới là Thane Osborne. "Tôn Thất Khiêm" (Calvin Thurston) và "Khiêm" bạn cùng khoá (Kieran) là hai người khác nhau, tên mới cố ý không giống nhau.

---

## 7. Địa danh hư cấu

| Tên cũ | Tên mới | Bản tiếng Việt viết | Bản tiếng Anh viết | Ghi chú |
|---|---|---|---|---|
| Đá Bạc | **Silver Rock** | thị trấn Silver Rock, sân Silver Rock, Nhà máy Xi măng Silver Rock | Silver Rock (town), Silver Rock stadium, the Silver Rock cement plant | Quê của {hlv}, sân nhà của {doi_nha}. Dịch nghĩa (đá + bạc) |
| tỉnh Lam Giang | **Blue River** | tỉnh Blue River | Blue River province | Lam Giang = sông xanh |
| bản Mường Lạn | **Moorland** | bản Moorland | Moorland village | Quê của Sonny, vùng núi phía tây |
| đèo Mây Trắng | **White Cloud** | đèo White Cloud | White Cloud Pass | Đường lên Moorland |
| Hải Đông · cảng Hải Đông | **Eastport** | Eastport, cảng Eastport, bãi biển Eastport | Eastport, Eastport harbour, Eastport beach | Thành phố cảng phía đông |
| mỏ đá Đông Lĩnh | **East Ridge** | mỏ đá East Ridge | the East Ridge quarry | Nơi Luke làm việc |
| xóm Lò Vôi | **Limekiln** | xóm Limekiln | Limekiln Row | Nơi Tristan Lang lớn lên. Chỉ có trong `bible.md` |
| Bến Thủy | **Ferryside** | Ferryside | Ferryside | Thị trấn bên kia sông (derby) |
| Núi Hồng | **Red Hill** | Red Hill | Red Hill | Nhà máy xi măng còn chạy |
| Khe Mây | **Cloud Creek** | Cloud Creek | Cloud Creek | |
| Ga Mới | **New Junction** | New Junction | New Junction | |
| Thành Nam | **Southfort** | Southfort, nhà thi đấu futsal Southfort | Southfort | Nơi Dario dạy tiếng Anh |
| Đông Sơn | **Eastmont** | Eastmont, sân Eastmont | Eastmont | Sân của Eastmont Royals |
| Cẩm Sơn | **Camberton** | Camberton, sân vận động Camberton | Camberton | |
| Đất Mũi | **South Cape** | South Cape | South Cape | Cực nam đất nước, nơi Caio bị cho mượn |
| Kinh Kỳ | **Capital City** | sân vận động Capital City | Capital City stadium | |
| công ty vận tải Hưng Thịnh | **Harvest** (tên đầy đủ: Harvest Freight) | công ty vận tải Harvest; "Harvest tài trợ…" | Harvest Freight; gọi tắt Harvest | Công ty cũ của {hlv}, sau là nhà tài trợ |
| "Hoàng Gia Riverside" | **Royal Riverside** | "Royal Riverside" | "Royal Riverside" | Dự án bất động sản của Tristan Lang. Chỉ có trong `bible.md` |

Các tên nơi chốn chỉ xuất hiện trong tên đội (Newfield, Skyvale, North Bay, Ruby Hill, Silver Falls, Jade Bay, Thornhill, Blue Bay, Pearl Island, Coldriver, Old Citadel, Azure Bay…) xem ở mục 5.

---

## 8. Từ giữ tiếng Việt trong bản Việt và gợi ý dịch

Những từ dưới đây là từ chung hoặc chữ trên đồ vật, không phải tên riêng. Bản tiếng Việt giữ nguyên; bản tiếng Anh nên dịch thống nhất như sau.

| Bản tiếng Việt | Gợi ý bản tiếng Anh | Ghi chú |
|---|---|---|
| Hạng Ba · Hạng Nhì · Hạng Nhất | Third Division · Second Division · First Division | |
| giải Vô địch Quốc gia | the National Championship | Hạng cao nhất; tên Chương 4 gọi là V-League |
| Cúp Quốc gia | the National Cup | |
| Cúp CLB Đông Á | the East Asia Club Cup | |
| Siêu cúp B4F | the B4F Super Cup | Khớp với cảnh mở đầu của game |
| đội Kho vận · phòng Kinh doanh | the Logistics team · the Sales department | Đội phong trào ở công ty Harvest. Đội đối thủ ở C1 M1 tên là Harvest Freight Sales |
| Trung tâm Huấn luyện Thể thao tỉnh Blue River | the Blue River Provincial Sports Training Centre | |
| U19 · U21 · U23 | U19 · U21 · U23 | |
| "đội ngoài giờ" | "the after-hours squad" | Cách Hannah gọi nhóm tập thêm |
| "LUONG CLB" | "CLUB WAGES" | Nội dung chuyển khoản, viết hoa không dấu |
| băng rôn "SILVER ROCK VÔ ĐICH" | ví dụ "SILVER ROCK CHAMPOINS" | Chơi chữ: chữ "ĐỊCH" in thiếu dấu nặng. Bản tiếng Anh cần một lỗi in tương đương và sửa cả câu kể ngay sau đó |
| băng rôn "BÓNG ĐÁ SẠCH – SILVER ROCK" | "CLEAN FOOTBALL – SILVER ROCK" | C3 M5 |
| "Hiện tượng Silver Rock" | "The Silver Rock phenomenon" | Tít báo |
| "Đạt." · "Chưa đạt." | "Pass." · "Fail." | Lời chấm điểm một chữ của thầy Silas. Không liên quan đến tên cũ của ông Dalton (Đạt) |
| "professor" | "professor" | Tiago gọi {hlv}, giữ nguyên ở cả hai bản |
| "tá bom" · "cara" · "não" | giữ nguyên | Tiếng Bồ Đào Nha của Tiago |
| người Thái (hồ sơ của Sonny) | a Tai boy from the highlands | Dân tộc Thái ở vùng núi, không phải nước Thái Lan |

---

## 9. Ngoài truyện

| Nơi | Tên cũ | Tên mới | File |
|---|---|---|---|
| Lời dẫn của game | Khánh | Kenny | `apps/mobile/src/onboarding/onboardingScript.ts` |
| Cảnh mở đầu (chung kết Siêu cúp B4F) | Bức Tường Thép | **Steel Wall** | như trên |
| Áo đội B4F trong cảnh mở đầu | Duy Khang · Minh Quân · Hải Đăng · Tuấn Kiệt · Bảo Long · Gia Huy · Quốc Anh | Dorian Kell · Milan Quist · Harlan Drew · Teo Kessler · Benji Lorne · Gael Hollis · Quade Arden | như trên. Cầu thủ đặc biệt và đội Steel Wall (Sten Varg, Ivar Nord…) giữ nguyên |
| Người dẫn phần hướng dẫn | Trợ lý Thu Hà | Trợ lý Hannah (tiếng Anh: Assistant Hannah) | `apps/mobile/src/tutorial/tutorialSteps.ts` |
| Du đấu, thành phố Việt Nam | Hà Nội · Hải Phòng · Đà Nẵng · Huế · Nha Trang · Cần Thơ · Quy Nhơn · Đà Lạt | Hanoi · Haiphong · Da Nang · Hue · Nha Trang · Can Tho · Quy Nhon · Da Lat | `apps/server/src/modules/campain/tour.config.ts` |
| Du đấu, đuôi tên đội Việt Nam | Sao Đỏ · Rồng Vàng · Hổ Biển · Đại Bàng · Sấm Sét · Chiến Mã · Thần Phong · Lửa Thiêng | Red Stars · Golden Dragons · Sea Tigers · Eagles · Thunder · Stallions · Whirlwinds · Sacred Flames | như trên |
| Du đấu, thành phố nước khác | Évora · Setúbal · Köln · Hannover · Nürnberg · Belém · Goiânia · Florianópolis | Evora · Setubal · Cologne · Hanover · Nuremberg · Belem · Goiania · Florianopolis | như trên |
| Du đấu, đội cuối mỗi nước | Việt Nam / Thái Lan / Nhật Bản / Hàn Quốc / Hà Lan / Bồ Đào Nha / Đức All-Stars | Vietnam / Thailand / Japan / South Korea / Netherlands / Portugal / Germany All-Stars | như trên. Brazil All-Stars không đổi |
| Du đấu, tên cầu thủ sinh tự động | Nguyễn Minh Khoa, Gonçalo, Tomás, Simão, Vinícius… | Nguyen Minh Khoa, Goncalo, Tomas, Simao, Vinicius… (viết kiểu quốc tế, không dấu) | như trên |

---

## 10. Ghi chú cho người dịch

**Nguyên tắc**

- Tên ở các bảng trên dùng nguyên văn. Không dịch tên đội thêm lần nữa, không đổi cách viết hoa.
- Tên người nói trong bản tiếng Anh phải là một tên có trong `names` của `art/manifest.json` thì mới hiện chân dung. Đã có sẵn: Hannah, Assistant Hannah, Mr. Dalton, Dalton, Coach Conrad, Conrad, Luke, Kenny, Nora, Coach Silas, Silas, Mr. Bennett, Bennett, Tony, Sonny, Uncle Pat, Pat, Tristan Lang, Tristan, Mr. Lang, Mom, Dad, Henry, Kieran, Quinn, Tucker, Flora, Tiago, Dario, Oren, Caio. Cần nhãn khác thì thêm vào `names` trước.
- Ảnh nền chọn theo từ khoá tiếng Việt không dấu của thẻ `[Cảnh: …]` (`keywords` trong manifest). Thẻ cảnh viết bằng tiếng Anh sẽ không tìm ra ảnh nền cho đến khi manifest có thêm từ khoá tiếng Anh; việc này phải làm cùng lúc với bản dịch.
- Xưng hô tiếng Việt mang nhiều nghĩa hơn tiếng Anh. Khi một lần đổi cách gọi là một sự kiện của truyện thì phải giữ được trong bản dịch (xem Luke, Hannah, Tristan Lang bên dưới).

**Giọng từng nhân vật, mỗi người một dòng**

| Nhân vật | Giọng | Danh xưng tiếng Anh |
|---|---|---|
| {hlv} | Lịch sự kiểu văn phòng, hơi khách sáo, tự giễu, gần như không nói mình cảm thấy gì; câu ngắn khi căng thẳng | {hlv}; "Coach" khi được gọi là "thầy" |
| Hannah | Câu ngắn, luôn có con số, mỉa nhẹ; chuyện riêng thì đổi chủ đề; không bao giờ nói "em mệt" | Hannah. Cô gọi {hlv} là "thầy" nửa đùa nửa thật từ khi anh còn xách nước: dịch "Coach" |
| Ông Dalton | Cộc, giọng nông thôn, quy mọi chuyện ra tiền, hay mở đầu "nói thật nhé"; nói chữ "lương" nhỏ hẳn đi | Mr. Dalton. Ông gọi {hlv} là "cậu", gọi cầu thủ là "thằng" |
| Thầy Conrad | Quát, câu cụt, toàn lệnh ("Ra.", "Hết."), mày – tao; khi thật lòng thì nói rất chậm | Coach Conrad. Ông gọi {hlv} là "thằng kế toán", "thằng xách nước": "the accountant", "the water boy" |
| Luke | Ít chữ, cộc ("ừ", "kệ", "thôi"), nhận hết lỗi về mình, không bao giờ nói chữ "đau" | Luke. Suốt Chương 1 anh gọi {hlv} là "ông" (ngang hàng, kiểu đàn ông ở mỏ); sau trận nội bộ mới gọi "Thầy." Bản tiếng Anh giữ "Coach" cho đúng khoảnh khắc đó, trước đó không dùng |
| Kenny | Nói nhanh, to, nhiều chấm than, cái gì cũng đùa; mỗi câu đùa có một cái gai; ông – tôi với {hlv} | Kenny |
| Chị Nora | Ngắn gọn, thực tế, hay kết bằng "thôi"; quan tâm bằng việc làm | Nora |
| Thầy Silas | Cực ngắn. Khen một chữ ("Đạt."), chê thẳng ("Cậu sợ.") | Coach Silas |
| Ông Bennett | Chậm, chính xác, nhìn giấy lâu hơn nhìn người | Mr. Bennett |
| Chú Tony | Vui tính, xuề xoà, đứng về phía thầy Conrad | Tony |
| Sonny | Thực tế, không ngây thơ (câu đầu tiên: "Lương bao nhiêu ạ?"); lễ phép, ít lời, luôn có "ạ" | Sonny. Cậu gọi {hlv} là "thầy": "Coach" |
| Chú Pat | Nói thay cả nhà, thẳng, không vòng vo | Uncle Pat |
| Tiago | Tiếng Việt đơn giản, câu ngắn, xưng "tôi" với mọi người, cười to khi đang nói dối; chêm tiếng Bồ Đào Nha | Tiago. Bản tiếng Anh nên giữ tiếng Anh đơn giản, hơi vụng |
| Tristan Lang | Trơn tru, giọng doanh nhân ("dự án", "thương hiệu"), cố tình gọi {hlv} là "cậu kế toán" | Tristan Lang; {hlv} gọi "Mr. Lang". "cậu kế toán": "the accountant" ({hlv} sửa thành "điều phối kho vận": "logistics coordinator") |
| Mẹ | Lo bằng câu hỏi khác ("Con ăn gì chưa?") | Mom |
| Bố | Gần như không nói: "Ừ.", "Thế à." | Dad |
| Kieran | Tự tin, hơi trịch thượng, gọi {hlv} là "anh kế toán" | Kieran |
| Quinn | Trẻ, thật thà, không trách ai; gọi {hlv} là "anh" | Quinn |
| Dario | Điềm tĩnh, khô, ít lời; nhạy cảm chuyện cái đầu gối từng đứt dây chằng | Dario |
| Oren | Nói như kể chuyện, chậm, không lên lớp | Oren |
| Caio | Trẻ, háo hức, muốn chứng minh sau khi bị học viện loại | Caio |
| Chị Flora | Xởi lởi, nói thay chồng, thấy những gì Luke giấu | Flora |
| Bác sĩ Hart | Chuyên môn, nói thẳng con số | Dr. Hart |

**Chơi chữ và chỗ dễ nhầm**

- Băng rôn "SILVER ROCK VÔ ĐICH" (C1 M6) là một lỗi in; xem mục 8.
- "Đạt." của thầy Silas là động từ (đạt yêu cầu), không phải tên người.
- "Đức" trong "ở Đức", "nước Đức" là nước Đức (Germany). Nhân vật tên Đức cũ nay là Derek (ông Derek) và Stork.
- "Thầy" có ba nghĩa trong truyện: thầy giáo, huấn luyện viên, và cách gọi kính trọng. Ở Silver Rock "ai cầm còi cũng là thầy" (C1 M4): bản tiếng Anh dùng "Coach" và giữ câu đùa về cái còi.
- Tên màn có tên riêng đã đổi theo: "Đường lên Moorland", "Gió Eastport", "Đầu gối của Luke", "Bài học của thầy Silas", "Hàng thủ không có Luke", "Mùa đông ở Silver Rock", "Tristan Lang trở lại", "Cánh phải không có Sonny", "Trận cuối của Luke", "Cúp Quốc gia – lần cuối với Tristan Lang".

---

## 11. Những chỗ cố ý chưa đổi

| Chỗ | Hiện trạng | Vì sao, và nếu muốn đổi thì sửa ở đâu |
|---|---|---|
| Tên HLV mặc định "Huy" | Đã bỏ (2026-12-22) | Không còn tên mặc định nào. `{hlv}` lấy theo thứ tự: tên HLV người chơi đặt khi lập CLB → tên tài khoản (đội tạo trước khi có bước đặt tên HLV) → từ chung "HLV" ở bản Việt, "Coach" ở bản Anh. Luật: logic.md 1.9 OB7. Muốn đổi thứ tự hay từ chung: `resolveManagerName` trong `apps/server/src/modules/team/team-name.util.ts` và `apps/mobile/src/lib/story.ts` (từ chung của app ở từ điển `modes.coachNameFallback`), cùng các kiểm thử OB7 trong `apps/server/test/team-name.test.js`. Người viết và người dịch không viết một tên riêng nào thay cho `{hlv}` |
| Nhãn 12 huy hiệu (Thẻ đỏ, Sư tử thép, Chim ưng đêm, Vương miện, Tia sét, Sóng sông, Ngôi sao đỏ, Đèn sân, Chìa khoá đôi, Đỉnh núi, Bò tót, Phượng lửa) | Giữ tiếng Việt | Là lời mô tả hình vẽ (từ chung), thuộc phần dịch giao diện. Tiếng Anh: Red Card, Iron Lion, Night Hawk, Crown Shield, Thunder Bolt, River Waves, Red Star, Stadium Light, Twin Keys, Mountain Peak, Black Bull, Phoenix Flame (khớp với slug) |
| Ví dụ gợi ý khi đặt tên CLB và tên HLV ("Sao Đỏ Hà Nội", "Lê Quang Huy") | Giữ tiếng Việt | Là ví dụ cho tên do người chơi tự đặt, thuộc phần dịch giao diện |
| Cầu thủ sinh tự động của các đội trong truyện có `quoc_gia: vietnam` | Tên kiểu Việt không dấu (Nguyen Minh Khoa) | Theo EN8, tên sinh tự động đi theo nước. Vì vậy đội "Red Hill Cement" có ngôi sao tên Anh nhưng các cầu thủ còn lại tên Việt không dấu. Muốn khớp hẳn thì cần một bộ tên riêng cho đội trong truyện |
| Đội khởi đầu của người chơi | Không có tên riêng tiếng Việt | Cầu thủ lấy từ bảng players (đã là tên quốc tế) |
| "người Thái" trong hồ sơ của Sonny | Giữ nguyên | Tên dân tộc có thật; xem mục 8 |
| `logic.md`, `plan.md`, chú thích trong mã, `art/README.md`, `art/prompts/` | Còn nhắc tên cũ ở vài chỗ | Tài liệu và công cụ vẽ ảnh do người khác đang sửa; tên cũ vẫn tra được ở bảng này |
