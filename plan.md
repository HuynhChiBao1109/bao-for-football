# REDLOCK – Kế hoạch phát triển engine trận đấu

> Tài liệu tham chiếu: [logic.md](logic.md) (mô tả hiện trạng). Các mã như `L24.1-3` trỏ tới mục tương ứng trong logic.md, ví dụ L24.1-3 là ý 3 của mục 24.1.
> Ngày lập: 2026-12-16

---

## 0. Mục tiêu & nguyên tắc

### 0.1 Mục tiêu sản phẩm
1. Mô phỏng trận 11 vs 11 thật, trong đó **skill có hiệu ứng rõ ràng** và người xem thấy được.
2. **HLV can thiệp trong trận** (chiến thuật, sơ đồ, thay người, chỉ đạo, kích hoạt skill), và mọi can thiệp **có tác dụng từ tick kế tiếp**.
3. **Không tính trước kết quả**: mỗi tick chỉ được sinh từ trạng thái của tick trước cộng với lệnh của HLV.
4. **Trải nghiệm xem trận liên tục, không tạm dừng**, tham khảo chế độ tự động đá của FIFA Online 4 mobile. Có bù giờ. Trận bắt buộc có đội thắng thì có hiệp phụ và luân lưu (xem mục 10).

### 0.2 Nguyên tắc khi làm
- **Giữ tính tất định.** Cùng seed và cùng chuỗi lệnh HLV thì phải ra cùng trận. Mọi lệnh HLV đều được ghi lại kèm số tick mà lệnh có hiệu lực, để có thể replay.
- **Không phá vòng lặp tick.** Mọi tính năng mới chỉ đọc và ghi trong `MatchSnapshot` hoặc trạng thái trận. Không có tính năng nào được chạy trước nhiều tick.
- **Có test trước, sửa sau.** Mỗi thay đổi logic phải đi kèm test ở `apps/server/test/*.test.js`, và phải giữ được bộ chỉ số cân bằng (Phase 0).
- **Thay đổi nhỏ, dễ hoàn tác.** Mỗi đầu việc là một commit hoặc PR riêng. Không trộn refactor với thay đổi hành vi.

### 0.3 Thứ tự ưu tiên

| Phase | Nội dung | Ưu tiên | Phụ thuộc |
|---|---|---|---|
| 0 | Lưới an toàn: test hồi quy, bộ chỉ số cân bằng, replay | **P0** | – |
| 1 | Sửa logic sai (thẻ đỏ, skill, tầm sút, vai trò…) | **P0** | 0 |
| 2 | Mở rộng can thiệp của HLV (thay người, sơ đồ, chỉ đạo, bù giờ) | **P1** | 0, 1 |
| 3 | Skill v2 (điều kiện, HLV kích hoạt, skill mới, chỉ số thể hình) | **P1** | 1 |
| 4 | Tách `match-simulation.util.ts` và dọn code chết | P2 (làm xen kẽ) | 0 |
| 5 | Frontend: bảng điều khiển HLV và hiển thị skill | **P1** | 2, 3 (API) |
| 6 | Metagame (EXP, gacha, campaign, PvP…) | P2 | 2 |
| 7 | Cân bằng và đo đạc | Liên tục | 0 |

---

## Phase 0 – Lưới an toàn (P0)

**Mục đích:** trước khi sửa engine phải đo được trận "trông có giống bóng đá không" và phát hiện được khi một thay đổi làm hỏng hành vi.

### 0.1 Bộ chạy trận hàng loạt (batch sim)
- Viết script `apps/server/scripts/sim-batch.ts`. Script chạy N trận (mặc định 200) theo nhiều seed, gọi `generateNextMatchTick` liên tục cho tới khi hết trận, rồi xuất JSON thống kê.
- Các chỉ số thu thập theo trung bình mỗi trận:

| Chỉ số | Khoảng mục tiêu (gợi ý, chỉnh sau) |
|---|---|
| Bàn thắng / trận | 2.2 – 3.2 |
| Cú sút / đội | 9 – 16 |
| Tỉ lệ sút trúng đích | 30 – 45 % |
| Đường chuyền / đội | 250 – 550 (theo thang tick hiện tại) |
| Tỉ lệ chuyền thành công | 75 – 88 % |
| Việt vị / trận | 1 – 5 |
| Phạm lỗi / trận | 10 – 25 |
| Thẻ vàng / trận | 2 – 5 |
| Thẻ đỏ / trận | ≤ 0.2 |
| Kích hoạt skill / trận | ghi nhận theo từng skill, không skill nào bằng 0 |
| Khoảng cách sút trung bình theo vai trò | ST < W < CM < DM/FB < CB |
| Bù giờ trung bình | hiệp 1: 1–3', hiệp 2: 3–6' |
| Tỉ lệ trận `requiresWinner` phải đá hiệp phụ / luân lưu | ~20–30 % / ~10–15 % |
| Tỉ lệ sút luân lưu thành công | 70 – 80 % |

- **Hoàn thành khi:** chạy bằng `npm run sim:batch`, xuất file vào `apps/server/tmp/sim-report-<date>.json`, và in bảng tóm tắt ra console.

### 0.2 Test tất định và replay
- Test 1: hai lần chạy cùng seed phải cho chuỗi snapshot giống hệt nhau (so hash từng tick).
- Test 2: chạy cùng seed nhưng chèn một lần đổi chiến thuật ở tick T. Mọi snapshot trước T phải giống hệt, và các tick sau T phải khác. Test này chứng minh mục tiêu "không tính trước".
- Thêm bảng hoặc cột `match_commands` lưu danh sách lệnh HLV, mỗi lệnh gồm `{tick, teamId, type, payload}`. Tác dụng: có thể replay một trận từ seed cộng danh sách lệnh.
- **Hoàn thành khi:** có `test/match-determinism.test.js`, chạy xanh.

### 0.3 Chụp mốc chuẩn (baseline)
- Chạy batch sim trên `master` hiện tại và lưu lại làm `baseline.json`.
- Thêm script so sánh, báo những chỉ số lệch quá ±15 % so với baseline. Script này dùng cho mọi PR thuộc Phase 1–3.

---

## Phase 1 – Sửa logic sai (P0)

### 1.1 Thẻ đỏ phải đuổi người (L24.1-1)
- **Hiện trạng:** `match-tackle.util.ts` trả về `"red"` nhưng cầu thủ vẫn ở lại trên sân.
- **Cách làm:**
  1. Thêm `sentOff: boolean` (hoặc `status: "on" | "off" | "subbed"`) cho cầu thủ trong snapshot.
  2. Khi có thẻ đỏ (hoặc 2 thẻ vàng): đánh dấu `sentOff`, gỡ cầu thủ khỏi `projectPlayers`, utility AI, phòng ngự và tranh chấp. Nếu cầu thủ đó đang giữ bóng thì đối phương được hưởng đá phạt.
  3. **Sơ đồ 10 người:** chọn cách bỏ bớt slot theo vai trò bị mất: mất CB thì một DM/CM lùi xuống, mất tiền đạo thì bỏ một slot trên. Ghi bảng ánh xạ "sơ đồ thiếu người" cho cả 6 sơ đồ.
  4. Đội thiếu người tự động hạ `defensiveLine` và `pressingIntensity` một bậc, qua match flow.
  5. Thủ môn bị đuổi: nếu còn quyền thay người thì thay thủ môn dự bị (cần Phase 2.1), nếu không thì đưa một cầu thủ trên sân vào khung thành.
- **Test:** ép thẻ đỏ ở tick T. Sau T đội đó chỉ còn 10 người, không ai chạy vào slot đã trống, và thống kê `redCards` khớp.

### 1.2 Hợp nhất điều kiện kích hoạt skill (L24.1-2, L24.1-3)
- **Hiện trạng:** hàm `tryActivateSkill` trong `match-skills.util.ts:64` không được gọi. Mỗi skill lại tự kiểm tra rải rác bằng `isSkillReady`. Ở `match-simulation.util.ts:5079`, nhánh Eagle Eye bị chặn khi có `forcedSelection`.
- **Cách làm:**
  1. Biến `tryActivateSkill` thành **cổng duy nhất**: kiểm tra charge, vai trò được phép, phase, ngưỡng tình huống, rồi trả về `{skill, reason}`.
  2. Mọi chỗ đang gọi `isSkillReady` hoặc `getPassSkill`… đều phải đi qua cổng này.
  3. **Eagle Eye:** cho skill chạy *sau* khi utility AI đã chọn người nhận. Nếu skill sẵn sàng và phase là build_up, nâng cấp đường chuyền đã chọn: tăng tỉ lệ thành công, cho phép đường chuyền dài hoặc chuyển cánh, rồi dùng quỹ đạo skill. Không bỏ qua `forcedSelection`.
  4. Ghi sự kiện `skill_activated` vào snapshot để frontend hiển thị và Phase 0 đếm được.
- **Test:** cả 6 skill đều có ít nhất một lần kích hoạt trong batch 200 trận. Không skill nào kích hoạt khi cầu thủ có vai trò không được phép.

### 1.3 Thống nhất tầm sút (L24.1-4, L23-15)
- **Hiện trạng:** utility AI dùng đơn vị toạ độ, còn `resolveDebugShotAction` dùng mét. Cổng sút ở luồng chính là `d ≤ max(maxShotDistance, 46)`, nên CB vẫn sút được.
- **Cách làm:**
  1. Chọn **mét** làm đơn vị duy nhất. Thêm hàm `distanceToGoalMeters(pos, side)` dùng chung.
  2. Dùng một bảng duy nhất `SHOT_RANGE_BY_ROLE` (m): ST 24–28, W 20–24, CM 18–22, DM/FB 14–18, CB 0–11 (chỉ sút khi cầm bóng sau phạt góc hoặc tình huống cố định). Cộng thêm `longShots` tối đa +4 m.
  3. Bỏ ngưỡng sàn `46` ở luồng chính và để utility AI là nơi quyết định duy nhất.
  4. Giữ logic "có đường chuyền tốt hơn" nhưng đặt nó trong utility AI, không để ở `resolveDebugShotAction`.
- **Test:** trong batch sim, khoảng cách sút trung bình xếp đúng thứ tự vai trò, và CB sút ngoài 11 m dưới 1 % số lần.

### 1.4 Chuẩn hoá vai trò và hằng số sân (L24.1-8)
- Tạo `match-roles.util.ts` chứa một hàm `normalizeRole(position)` duy nhất cho mọi module. LWB/RWB phải thành FB (hoặc WB riêng), không thành ST.
- Tạo `match-pitch.constant.ts` chứa `OWN_GOAL_Y`, `OPP_GOAL_Y`, vạch vòng cấm, vạch giữa sân. Thay hết các số rời rạc (92, 96, 100, 4…) trong movement, defensive AI và tackle.
- **Test:** unit test bảng ánh xạ vai trò, đồng thời grep để chắc không còn số ma liên quan tới khung thành.

### 1.5 Cắt bóng theo vị trí thực (L24.1-9)
- `resolveDebugPassInterception` phải dùng **vị trí hiện tại** của hậu vệ (`player.x/y` trong snapshot trước), không dùng anchor đội hình. Cộng thêm tầm với dựa trên `speed` và `anticipation` theo thời gian bóng bay.
- **Test:** hậu vệ đứng chắn trên đường chuyền thì tỉ lệ cắt bóng cao. Hậu vệ có anchor nằm trên đường chuyền nhưng thực tế đứng xa thì tỉ lệ thấp.

### 1.6 Rê bóng không skill có kết quả thật (L24.1-5)
- Tách thành một bước `resolveDribbleDuel(attacker, defender)` dùng `dribbling`, `agility`, `balance` (của người rê) đấu với `tackling`, `positioning`, `strength` (của người phòng ngự). Có 3 kết quả: vượt qua, mất bóng, phạm lỗi.
- Bước tắc bóng hiện tại chỉ áp dụng khi người phòng ngự chủ động tắc. Hai bước không được trùng nhau.
- **Test:** tỉ lệ rê thành công nằm trong khoảng 45–65 % và tăng theo chênh lệch chỉ số.

---

## Phase 2 – Mở rộng can thiệp của HLV (P1)

**Nguyên tắc chung:** mọi lệnh HLV đi qua **một hàng đợi lệnh**. Lệnh được kiểm tra hợp lệ ngay khi nhận, nhưng **chỉ áp dụng ở đầu tick kế tiếp** (hoặc tại lần bóng chết tiếp theo, tuỳ loại), rồi được ghi vào `match_commands` (Phase 0.2).

### 2.1 Hàng đợi lệnh HLV (nền tảng)
- Thêm `POST /api/v1/matches/:id/commands` và một sự kiện socket tương ứng. Lệnh có dạng `{type, payload}`.
- Các loại lệnh:

| type | Áp dụng khi | Ghi chú |
|---|---|---|
| `tactics` | tick kế tiếp | Gộp vào đây `PATCH /tactics` hiện có, giữ endpoint cũ làm alias |
| `formation` | tick kế tiếp, các anchor chuyển dần trong 8–12 tick | 2.3 |
| `substitution` | lần bóng chết kế tiếp | 2.2 |
| `instruction` | tick kế tiếp | 2.4 |
| `shout` | tick kế tiếp, kéo dài N tick | 2.5 |
| `skill_trigger` | tick kế tiếp nếu đủ điều kiện | Phase 3.2 (kích hoạt ngay) |
| `skill_policy` | tick kế tiếp | Phase 3.2 (giữ lại / ưu tiên / auto) |
| `penalty_order` | trước loạt luân lưu | 2.8, không dừng trận |

- Giới hạn tần suất: mỗi đội tối đa 1 lệnh mỗi loại trong 5 tick, để tránh spam và chiến thuật đổi giật cục.
- Phản hồi cho HLV qua socket: `command_accepted` hoặc `command_rejected`, có lý do, và `command_applied` kèm số tick.

### 2.2 Thay người (đã chốt: theo luật FIFA/IFAB)
- **Giờ chính thức:** mỗi đội 5 lượt thay, dùng trong tối đa 3 lần dừng trận. Thay người ở giờ nghỉ giữa hiệp không tính vào 3 lần này.
- **Hiệp phụ:** mỗi đội được thêm 1 lượt thay (tổng 6) và thêm 1 lần dừng trận. Thay người trước hiệp phụ và ở giờ nghỉ giữa hai hiệp phụ không tính là lần dừng trận.
- Ghi vào snapshot: `subsUsed`, `subsAllowed` (5 hoặc 6), `subWindowsUsed`, `subWindowsAllowed` (3 hoặc 4).
- Cầu thủ đã bị thay ra không được vào sân lại.
- Dự bị lấy từ đội hình của user (cần lưu `bench` vào trận khi tạo trận).
- Người vào sân kế thừa slot của người ra, xuất hiện ở đường biên gần slot đó, với thể lực 100 và charge 0.
- AI đội máy: tự thay khi thể lực dưới 35 % sau phút 60, hoặc khi có thẻ vàng và nguy cơ thẻ thứ hai cao.
- **Test:** thay người ở tick T thì cầu thủ mới có mặt ở lần bóng chết kế tiếp, thống kê ghi đúng phút vào và ra, và không thay được quá 5 lượt.

### 2.3 Đổi sơ đồ trong trận
- Cho phép chọn 1 trong 6 sơ đồ. Gán lại slot bằng thuật toán so khớp vai trò (Hungarian hoặc greedy theo `SLOT_POSITION_MAP`).
- Anchor chuyển dần (lerp) trong 8–12 tick để cầu thủ không "nhảy" vị trí.
- Khi thiếu người (Phase 1.1) thì dùng bảng sơ đồ 10 người tương ứng.

### 2.4 Chỉ đạo cá nhân (individual instructions)
- Ví dụ: "ST ở lại phía trên", "FB không dâng", "kèm chặt số 10", "W cắt vào trong", "CM sút xa nhiều hơn".
- Mỗi chỉ đạo là một tập hệ số cộng thêm vào AI profile hoặc utility weights của đúng cầu thủ đó (Logic §5.6), không tạo nhánh logic mới.
- Giới hạn tối đa 3 chỉ đạo mỗi đội tại một thời điểm.

### 2.5 Hô hào (shout) – can thiệp ngắn hạn
- Các lệnh: "Tấn công dồn dập", "Giữ bóng", "Bình tĩnh", "Pressing ngay". Mỗi lệnh tác động 30–60 tick rồi tự hết, có hồi chiêu.
- Tác động lên tham số match flow (Logic §7.5), không ghi đè chiến thuật gốc.

### 2.6 Nối `playersInBox` và `attackingWidth` vào vị trí đứng (L24.1-7)
- Gửi đủ 9 tham số chiến thuật vào movement thay vì 8 trường core.
- `attackingWidth` quyết định khoảng cách theo trục x giữa W và FB khi tấn công (hẹp / thường / rộng tương ứng ±8–12 đơn vị).
- `playersInBox` quyết định số cầu thủ được phép vào vòng cấm khi tạt hoặc cut-back (2 / 3 / 4–5).
- **Test:** đổi `attackingWidth` thì độ rộng trung bình đội hình khi tấn công thay đổi có ý nghĩa thống kê. Đổi `playersInBox` thì số người trong vòng cấm lúc tạt thay đổi.

### 2.7 Thời lượng trận & bù giờ (đã chốt; L24.1-6)
- **Định hướng:** giống chế độ tự động đá của FIFA Online 4 mobile. Trận chạy liên tục, đồng hồ rút gọn, người chơi xem và chỉ đạo, **không có nút tạm dừng**.
- **Đã chốt:** giữ tỉ lệ 4 s thật cho 1 phút trận (360 s hoạt động = 90', tức 900 tick). Tách hai khái niệm:
  - **Thời gian trận cho mỗi tick:** cố định là 6 s trận / tick. Engine và cân bằng dựa vào con số này.
  - **Thời gian thật giữa hai tick:** hằng số `MATCH_REALTIME_PER_TICK_MS`, mặc định 400 ms. Đây là chỗ chỉnh được sau. Hằng số này tách ra từ `SIM_TICK_MS` hiện có. Phải rà lại những chỗ đang dùng `SIM_TICK_MS` như "thời gian trận", vì những chỗ đó phải giữ nguyên 6 s trận / tick.
- Tốc độ phát **x2** (200 ms / tick) chỉ có ở trận PvE và PvP async. PvP realtime luôn ở x1. Xem lý do ở mục 10.
- **Bù giờ:**
  - Cộng dồn thời gian chết theo hiệp, tính theo phút trận: bàn thắng ~0.5', thay người ~0.5' mỗi lần dừng, thẻ ~0.3', chấn thương ~1', các tình huống cố định kéo dài.
  - Làm tròn lên, kẹp trong khoảng 1–6' (hiệp 1 thường 1–3'). Thông báo số phút bù khi đồng hồ chạm 45' hoặc 90'.
  - Trong thời gian bù giờ, trận chỉ kết thúc khi bóng đang ở trạng thái an toàn: không có cú sút hoặc đường chuyền đang bay, không có quả phạt đền sắp thực hiện.
  - Dùng lại enum `FIRST/SECOND_HALF_STOPPAGE` đang có sẵn nhưng chưa dùng.
- Đồng hồ hiển thị `45+2'`, `90+4'`, `105+1'`, `120+2'`.

### 2.8 Hiệp phụ & luân lưu (đã chốt)
- Thêm cờ `requiresWinner` vào trận.
  - **Đã chốt:** hiện chỉ bật cho cup và vòng loại trực tiếp. Mọi chế độ khác mặc định `false` (cho phép hoà).
  - Danh sách sẽ được xem lại khi chế độ simulation hoàn thiện. Cờ để ở cấu hình chế độ chơi, không viết cứng trong engine.
- Nếu `requiresWinner` bật và hai đội hoà sau 90' + bù giờ:
  1. Đá **hiệp phụ 2 × 15'** (cùng tỉ lệ thời gian là 60 s thật mỗi hiệp phụ), có bù giờ, có nghỉ ngắn giữa hai hiệp phụ, và đổi sân.
  2. Mở thêm 1 lượt thay và 1 lần dừng trận (2.2).
  3. Thể lực tiếp tục giảm, không hồi lại. Match flow tăng cảm giác gấp gáp ở cuối hiệp phụ 2.
  4. Vẫn hoà thì **đá luân lưu 11 m**: mỗi đội 5 lượt, sau đó đá sudden death. Thứ tự sút do AI chọn theo `finishing`, `composure` và thể lực. HLV có thể xếp lại trong khoảng chờ trước loạt sút, nhưng trận không dừng.
- **Luân lưu:**
  - Tính bằng hàm tất định `resolvePenaltyShootoutKick` dùng chung công thức penalty hiện có (Logic §17.2).
  - Mỗi lượt sút là một snapshot riêng để frontend diễn hoạt.
  - Thống kê luân lưu tách riêng, không cộng vào tỉ số chính, ví dụ `1–1 (pen 4–3)`.
- Thêm các trạng thái mới vào `EMatchStatus` hoặc matchStep: `EXTRA_TIME_FIRST`, `EXTRA_TIME_BREAK`, `EXTRA_TIME_SECOND`, `PENALTY_SHOOTOUT`.
- **Test:**
  - Trận `requiresWinner` hoà sau 90' phải vào hiệp phụ.
  - Vẫn hoà sau 120' phải vào luân lưu và luôn có đội thắng.
  - Trận không bật cờ thì kết thúc hoà bình thường.
  - Hiệp phụ phải mở lượt thay thứ 6.

---

## Phase 3 – Skill v2 (P1)

### 3.1 Khung skill dữ liệu hoá
- Mỗi skill được mô tả bằng một cấu hình gồm: `trigger` (phase, vai trò, vùng sân, ngưỡng áp lực), `chargeRules`, `effect` (hệ số lên chỉ số hoặc hành động), `duration`, `cooldown`, `presentation` (quỹ đạo, video, hiệu ứng).
- Mọi skill đi qua cổng chung đã làm ở Phase 1.2. Thêm skill mới phải là việc thêm cấu hình, không phải thêm nhánh `if`.

### 3.2 Kích hoạt skill kiểu kết hợp (đã chốt: Hybrid, mặc định AI tự kích hoạt)
- **Mặc định:** AI tự kích hoạt skill khi đủ điều kiện, qua cổng chung ở Phase 1.2. HLV không cần làm gì.
- HLV có thể can thiệp theo 3 cách, gửi bằng lệnh `skill_trigger` hoặc `skill_policy`:
  - **Kích hoạt ngay:** HLV nhấn nút khi charge đã đầy. Skill được "giữ sẵn" và nổ ở lần đầu điều kiện thoả mãn trong vòng N tick (gợi ý N = 15). Hết N tick mà chưa nổ thì huỷ và giữ nguyên charge.
  - **Giữ lại:** cấm AI tự dùng skill của một cầu thủ, để HLV dành cho thời điểm quan trọng.
  - **Ưu tiên:** AI hạ ngưỡng tình huống cho cầu thủ đó, nên skill nổ sớm hơn.
- Charge đầy thì gửi sự kiện qua socket để UI làm sáng nút.
- Lệnh của HLV luôn đi qua hàng đợi lệnh (2.1) và áp dụng theo tick, nên vẫn giữ được tính tất định.

### 3.3 Skill mới gợi ý (sau khi khung ổn định)
- Phòng ngự: *Iron Wall* (tăng tackling và strength cho cả hàng thủ trong 20 tick).
- Thủ môn: *Cat Reflex* (tăng khả năng cứu thua cho 1 cú sút).
- Tập thể: *Tiki-taka* (5 đường chuyền liên tiếp tăng độ chính xác).
- Không chỉ thêm skill tấn công. Mỗi vai trò nên có ít nhất 1 skill.

### 3.4 Dùng `height` và `bodyType` (L24.1-10)
- `height` dùng cho tranh chấp bóng bổng (tạt, phạt góc, phát bóng dài) và tầm với của thủ môn.
- `bodyType` dùng cho tăng tốc và thể lực: người gầy tăng tốc nhanh, người to tì đè tốt hơn nhưng hao thể lực nhanh hơn.

---

## Phase 4 – Tái cấu trúc & dọn code chết (P2, làm xen kẽ)

> Chỉ làm khi Phase 0 đã xanh. Mỗi bước là refactor thuần, không đổi hành vi, và batch sim phải cho ra **đúng** baseline (cùng seed thì cùng hash).

### 4.1 Xoá code chết (L24.2)
- Xoá: `simulateMatch`, `playSimpleAction`, `pushActionFrames`, `makeAction`, `finishAction`, `finalizeRatings`, `createSeededRandom`.
- Xoá: `resolveDebugPossessionTempoAction`, `evaluateAttackingCombinationWindow`, `carryBallTarget`, `repositionBallTarget`, cùng 3 hằng số nhịp không còn dùng.
- Xoá bản trùng trong MSU: `getAttackingTarget`, `getDefensiveTarget`, `getPressTarget`, `getRoleMoveFactor`.
- Xoá trong movement: `updateSimulation`, `createIntervalLoop`, `createAccumulatorLoop`, `applySameTargetOffsets`.
- Xoá: `MATCH_DURATION_TICKS`, `ACTIONS_PER_HALF`, matchStep `goal_reset`, `normalPresserLimit`, `activePressPresserLimit`, `savePlayerStats`. Kiểm tra lại trước khi xoá vì có thể dùng tới cho thống kê.

### 4.2 Tách `match-simulation.util.ts` (12 858 dòng)
Tách theo thứ tự ít phụ thuộc trước:
1. `match-types.ts`: toàn bộ type và interface của snapshot.
2. `match-random.util.ts`: LCG và hash.
3. `match-ball.util.ts`: quỹ đạo, bóng lỏng, tốc độ hiển thị.
4. `match-shot.util.ts`: sút, thủ môn, xG.
5. `match-pass.util.ts`: chuyền, cắt bóng, combination.
6. `match-setpiece.util.ts`: đá phạt, penalty, phạt góc, ném biên.
7. `match-stats.util.ts`: thống kê và rating.
8. `match-tick.ts`: chỉ còn `generateNextMatchTick` điều phối các bước.

- **Hoàn thành khi:** không file nào vượt quá ~2 000 dòng, `tsc --noEmit` sạch, toàn bộ test xanh, hash batch sim không đổi.

---

## Phase 5 – Frontend (P1, chạy song song khi đã có API)

1. **Bảng điều khiển HLV khi đang xem trận:** gồm tab Chiến thuật (9 tham số), Sơ đồ, Thay người (danh sách dự bị, thể lực, thẻ), Chỉ đạo và Hô hào. Mỗi lệnh hiển thị trạng thái *đã gửi → đã chấp nhận → đã áp dụng ở phút X*.
2. **Hiển thị skill:** thanh charge trên từng cầu thủ, popup và quỹ đạo khi skill nổ. Có thể dùng video `public/skills/animations/*.mp4` cho các skill lớn, và thay `EventPopups` chết bằng thành phần thật.
3. **Đồng hồ:** hiển thị bù giờ, cầu thủ bị đuổi (mờ hoặc rời sân), người vào sân khi thay người.
4. **Dòng sự kiện (event feed):** bàn thắng, thẻ, thay người, skill, đổi chiến thuật của cả hai đội.
5. **Overlay debug** (chỉ ở bản dev): phase chiến thuật, intent của từng cầu thủ, vùng pressing, đường việt vị. Overlay này giúp cân bằng nhanh hơn ở Phase 7.

---

## Phase 6 – Metagame (P2)

| Việc | Mô tả ngắn | Phụ thuộc |
|---|---|---|
| EXP & cấp | Cầu thủ nhận EXP sau trận theo rating và số phút. Thêm endpoint `POST /user-players/:id/allocate` để cộng điểm | – |
| Gacha theo độ hiếm | Độ hiếm quyết định tỉ lệ ra bậc cầu thủ. Công bố tỉ lệ | – |
| Campaign tăng độ khó | Màn sau có OVR và chiến thuật AI mạnh hơn; boss có skill | Phase 3 |
| Training Room | Thêm nút mở trong UI | – |
| PvP async (làm trước – đã chốt) | Người chơi đấu với **AI dùng đội hình của người kia**: sơ đồ, đội hình, dự bị và chiến thuật mặc định. Người kia không cần online. Xem chi tiết ở 6.1 | Phase 2 |
| PvP realtime (làm sau) | 2 HLV thật cùng điều khiển trong một trận. Hàng đợi lệnh (2.1) đã sẵn sàng cho việc này | PvP async |
| Shop / Tournament / League | Thiết kế riêng sau | PvP |
| `rankPoint` | Dùng cho PvP và ghép trận | PvP |

### 6.1 PvP async: đấu với AI dùng đội hình người khác
- **Đội phòng thủ ("snapshot đội"):**
  - Khi người chơi lưu đội hình PvP, chụp lại sơ đồ, 11 người đá chính, dự bị, 9 tham số chiến thuật, chỉ đạo cá nhân, chính sách skill và chỉ số cầu thủ tại thời điểm lưu.
  - Lưu vào bảng `pvp_team_snapshots`, có `version`, để trận đấu không bị ảnh hưởng khi chủ đội đổi đội hình giữa chừng.
- **AI HLV cho đội phòng thủ:**
  - Dùng lại AI đội máy, gồm match flow theo tỉ số và thời gian, tự thay người khi thể lực thấp hoặc khi có thẻ.
  - **Đã chốt:** bản đầu **không** cho chủ đội chọn phong cách HLV. Mọi đội PvP async dùng AI HLV mặc định.
  - Bản cập nhật sau sẽ thêm style HLV (thận trọng / cân bằng / mạo hiểm…). Để dễ thêm về sau, thiết kế AI HLV nhận một object `coachStyle` ngay từ đầu, bản đầu luôn truyền `"default"`.
- **Ghép trận:** theo `rankPoint` và OVR đội, giới hạn số lượt đấu mỗi ngày.
- **Kết quả:**
  - Người tấn công nhận hoặc mất `rankPoint`. Đội phòng thủ nhận một phần nhỏ khi phòng thủ thành công.
  - Chủ đội xem được nhật ký các trận bị thách đấu, và có thể replay bằng seed cộng `match_commands`.
- **Trận PvP có bật `requiresWinner` hay không** tuỳ thể thức. Trận xếp hạng thường cho phép hoà, còn vòng knock-out giải đấu bật `requiresWinner`.

---

## Phase 7 – Cân bằng & đo đạc (liên tục)

- Sau mỗi PR thuộc Phase 1–3, chạy batch sim, so với baseline và cập nhật baseline nếu thay đổi là có chủ ý.
- Theo dõi tác động của chiến thuật: với cùng hai đội, đổi từng tham số chiến thuật phải tạo khác biệt **đo được** về kiểm soát bóng, số cú sút và PPDA. Tham số nào không tạo khác biệt là tham số "chết" cần sửa.
- Theo dõi tác động của HLV: so tỉ lệ thắng của "HLV có can thiệp hợp lý" với "không can thiệp", bằng bot HLV đơn giản. Mục tiêu là can thiệp giúp được nhưng không quyết định tất cả (gợi ý: lệch tỉ lệ thắng +5 đến +15 %).
- Sau mỗi phase, cập nhật [logic.md](logic.md) cho khớp với code.

---

## 8. Lộ trình đề xuất

| Sprint (1–2 tuần) | Nội dung |
|---|---|
| S1 | Phase 0 (batch sim, test tất định, baseline) + 1.4 (chuẩn hoá vai trò và hằng số) |
| S2 | 1.1 thẻ đỏ + 1.2 cổng skill / Eagle Eye + 1.3 tầm sút |
| S3 | 1.5 cắt bóng + 1.6 rê bóng + cân bằng lại + 4.1 xoá code chết |
| S4 | 2.1 hàng đợi lệnh + 2.6 width/box + 2.7 bù giờ + Frontend 5.1 (chiến thuật) |
| S5 | 2.2 thay người + 2.3 đổi sơ đồ + 2.8 hiệp phụ / luân lưu + Frontend 5.1 (thay người, sơ đồ) + 5.3 |
| S6 | 2.4 chỉ đạo + 2.5 hô hào + Phase 3.1–3.2 + Frontend 5.2, 5.4 |
| S7 | 3.3 skill mới + 3.4 height/bodyType + 4.2 tách file |
| S8+ | Phase 6 (EXP, gacha, campaign → PvP async → PvP realtime) |

---

## 9. Rủi ro

| Rủi ro | Giảm thiểu |
|---|---|
| Sửa engine làm vỡ cân bằng (quá nhiều hoặc quá ít bàn thắng) | Có baseline (Phase 0.3) và so sánh mỗi PR |
| Lệnh HLV làm mất tính tất định | Áp dụng lệnh theo số tick, ghi `match_commands`, có test replay |
| Đổi sơ đồ hoặc thay người làm cầu thủ "nhảy" vị trí | Lerp anchor; người vào sân xuất hiện từ đường biên |
| File 12k dòng khó refactor an toàn | Tách sau khi có test, chỉ refactor thuần, so hash batch sim |
| Auto-tick 400 ms và lệnh HLV đến trễ do mạng | Lệnh luôn áp dụng ở tick *kế tiếp* tính từ lúc server nhận. UI hiển thị tick đã áp dụng |
| Không có nút tạm dừng nên HLV không kịp thao tác (1 phút trận = 4 s thật) | Dùng preset chiến thuật bấm 1 lần, thay người được xếp hàng chờ tới lần bóng chết kế tiếp. UI gọn, gợi ý thay người khi thể lực thấp |
| Luân lưu kéo dài vô hạn | Sudden death có giới hạn: sau khi cả 11 người đã sút thì quay lại người đầu. Kết quả là tất định nên luôn kết thúc |
| AI đội phòng thủ PvP quá yếu hoặc quá mạnh so với người thật | Dùng chung AI HLV của đội máy, và theo dõi tỉ lệ thắng của người tấn công (mục tiêu ~50–60 %) |

---

## 10. Quyết định đã chốt (2026-12-16)

| # | Vấn đề | Quyết định | Mục liên quan |
|---|---|---|---|
| 1 | Kích hoạt skill | **Kết hợp (Hybrid)**: mặc định AI tự kích hoạt. HLV có thể kích hoạt ngay, giữ lại hoặc ưu tiên | 3.2 |
| 2 | Thay người | **Theo luật FIFA:** 5 lượt và 3 lần dừng trận trong giờ chính thức. Hiệp phụ được thêm 1 lượt và 1 lần dừng | 2.2 |
| 3 | Thời lượng trận | **Như chế độ tự động đá của FIFA Online 4 mobile:** trận chạy liên tục, đồng hồ rút gọn, **có bù giờ**. Trận bắt buộc có đội thắng (`requiresWinner`) thì đá **hiệp phụ** rồi **luân lưu**, không có kết quả hoà | 2.7, 2.8 |
| 4 | PvP | **Làm PvP async trước** (đấu với AI dùng đội hình người kia). PvP realtime làm sau | 6, 6.1 |
| 5 | Tạm dừng trận | **Không cho tạm dừng.** Mọi can thiệp đều diễn ra khi trận đang chạy | 0.1, 2.1, 9 |
| 6 | Tỉ lệ thời gian | **Giữ 4 s thật / 1 phút trận** (900 tick / 90'). Tách "thời gian trận" khỏi "tốc độ phát". Chỉ thêm x2 cho trận không có người đối diện (chi tiết ở dưới) | 2.7 |
| 7 | Chế độ bắt buộc có đội thắng | **Chỉ cup / vòng loại trực tiếp.** Các chế độ khác để mặc định cho phép hoà, xem lại khi chế độ simulation hoàn thiện | 2.8 |
| 8 | Phong cách HLV cho đội PvP | **Chưa làm.** Đội PvP async dùng AI HLV mặc định. Bổ sung style HLV ở bản cập nhật sau | 6.1 |

### Vì sao giữ 4 s / phút (khuyến nghị)
1. **Không phải cân bằng lại.** Mọi hằng số hiện tại đều được chỉnh theo 900 tick / 90': tốc độ chạy theo tick, thể lực, charge skill, nhịp chuyền. Đổi tỉ lệ sẽ phải chỉnh lại gần như toàn bộ engine.
2. **Hợp với mobile.** Một trận khoảng 6,5–7 phút kể cả bù giờ, hoặc khoảng 9–10 phút nếu có hiệp phụ và luân lưu. Độ dài này vừa cho một phiên chơi tự động đá.
3. **Không tạm dừng vẫn ổn**, vì HLV không phải thao tác từng tick: lệnh thay người xếp hàng chờ tới lần bóng chết, preset chiến thuật bấm 1 lần, và có gợi ý thay người.
4. **Tách "thời gian trận" khỏi "tốc độ phát":**
   - Engine luôn sinh 900 tick / 90'. Thời gian thật giữa hai tick lấy từ hằng số `MATCH_REALTIME_PER_TICK_MS` (mặc định 400 ms).
   - Muốn đổi trải nghiệm chỉ cần đổi hằng số này, không đụng tới logic.
   - Có thể thêm **x2** cho các trận PvE hoặc PvP async, vì không có người thứ hai bị ảnh hưởng. PvP realtime luôn ở x1.
   - Không có tốc độ chậm hơn x1.
5. **Điều kiện xem lại:** sau khi có UI HLV (Phase 5), đo xem bao lâu từ lúc HLV gửi lệnh tới lúc lệnh được áp dụng, và người chơi thấy không kịp thao tác thường xuyên đến đâu. Chỉ đổi tỉ lệ nếu người chơi thử thấy không kịp thao tác.

### Còn mở (chưa cần chốt ngay)
- Chế độ nào bật `requiresWinner` ngoài cup / knock-out: chốt khi chế độ simulation hoàn thiện (Campaign boss, Tournament, PvP giải đấu).
- Style HLV (thận trọng / cân bằng / mạo hiểm…) cho đội PvP: bản cập nhật sau.
