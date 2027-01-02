# B4F – Kế hoạch phát triển engine trận đấu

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

## Phase 0 – Lưới an toàn (P0) — ✅ Đã xong (2026-12-16)

**Mục đích:** trước khi sửa engine phải đo được trận "trông có giống bóng đá không" và phát hiện được khi một thay đổi làm hỏng hành vi.

### Cách dùng

| Lệnh (trong `apps/server`) | Tác dụng |
|---|---|
| `npm run sim:batch` | Chạy 200 trận (seed 20261216), in bảng chỉ số, so với baseline, ghi `tmp/sim-report-<ngày>.json` |
| `npm run sim:batch -- --matches 40` | Chạy nhanh. Các tuỳ chọn khác: `--seed`, `--workers`, `--out`, `--no-compare`, `--tolerance`, `--fail-on-diff` |
| `npm run sim:baseline` | Ghi lại `test/fixtures/sim-baseline.json`. Chỉ chạy khi thay đổi hành vi là **có chủ ý** |
| `npm run test:determinism` | Test tất định và replay |
| `npm run test:match` | Toàn bộ test của engine trận đấu |

200 trận mất khoảng 75 giây với 7 worker, mỗi trận khoảng 2 giây.

### 0.1 Bộ chạy trận hàng loạt (batch sim) — ✅
- `scripts/sim-batch.js` là CLI chạy song song nhiều tiến trình con.
- Thư mục `src/modules/match/simulation-lab/` chứa:
  - `sim-roster.ts`: sinh đội giả lập theo seed, đủ 6 sơ đồ, chỉ số 68–82, skill phân theo vai trò. Một nửa số trận dùng chiến thuật mặc định, nửa còn lại dùng chiến thuật ngẫu nhiên.
  - `sim-runner.ts`: `replayMatch` chạy trận **giống hệt `MatchService.getNextTick`** (mỗi lần 1 frame, frame mới dựng từ toàn bộ frame trước, lệnh HLV áp ngay trước frame được đóng dấu), và có `hashMatchSnapshot`.
  - `sim-metrics.ts`: tính chỉ số chỉ từ snapshot (đúng những gì client thấy), gộp kết quả, kiểm tra mục tiêu và so với baseline.
  - `sim-batch.ts`: sinh trận thứ i của một batch.
- Các chỉ số mục tiêu (gợi ý, chỉnh sau):

| Chỉ số | Khoảng mục tiêu | Baseline hiện tại |
|---|---|---|
| Bàn thắng / trận | 2.2 – 3.2 | **0.145** ❌ |
| Cú sút / đội | 9 – 16 | **0.155** ❌ |
| Tỉ lệ sút trúng đích | 30 – 45 % | 85.5 % ❌ (mẫu quá nhỏ) |
| Tỉ lệ chuyền thành công | 75 – 88 % | **63.2 %** ❌ (148 lần cắt bóng / trận) |
| Việt vị / trận | 1 – 5 | **0** ❌ |
| Phạm lỗi / trận | 10 – 25 | **0.115** ❌ |
| Thẻ vàng / trận | 2 – 5 | 0.045 ❌ |
| Thẻ đỏ / trận | ≤ 0.2 | 0.005 ✅ |
| Tỉ lệ hoà | 20 – 32 % | **87.5 %** ❌ |
| Kích hoạt skill / trận | không skill nào bằng 0 | Chỉ DRIBBLE_MAGIC 0.12 và LIGHTNING_DRIBBLE 0.085 có kích hoạt. **4/6 skill không bao giờ kích hoạt** ❌ |
| Khoảng cách sút theo vai trò | ST < W < CM < DM/FB < CB | ST 9.5 m, W 12.8 m, CM 18.4 m (quá ít cú sút để kết luận) |
| Bù giờ trung bình | hiệp 1: 1–3', hiệp 2: 3–6' | chưa có (Phase 2.7) |
| Tỉ lệ trận `requiresWinner` phải đá hiệp phụ / luân lưu | ~20–30 % / ~10–15 % | chưa có (Phase 2.8) |
| Tỉ lệ sút luân lưu thành công | 70 – 80 % | chưa có (Phase 2.8) |

### 0.2 Test tất định và replay — ✅
- File `test/match-determinism.test.js` có 5 test, đều xanh:
  1. Cùng seed và cùng đội hình thì chuỗi hash từng frame giống hệt nhau.
  2. Khác seed thì ra trận khác.
  3. Chèn lệnh đổi chiến thuật ở frame 120: frame 0–119 **giống hệt**, frame 120 đã mang chiến thuật mới, chiến thuật đối thủ không đổi. Test này chứng minh mục tiêu "không tính trước".
  4. Chạy qua `MatchService` thật (Redis giả lập có round-trip JSON như production), gọi `updateTactics` ở frame 120. Replay từ replay log mà service ghi lại cho ra hash **khớp từng frame** với trận live.
  5. Frame cuối trận lưu `replayLog` vào DB cùng lúc với trạng thái FINISHED.
- **Replay log (thay cho `match_commands`):**
  - Cột JSON `matches.replay_log` gồm `{version, simulationSeed, homeTeamId, homeLineup, awayLineup, commands[]}`. Migration là `1787318400000-AddMatchReplayLog`.
  - Mỗi lệnh có dạng `{type, frameId, side, payload}`, trong đó `frameId` là frame đầu tiên chịu tác dụng của lệnh.
  - Code dùng chung nằm ở `match-commands.util.ts` (`applyMatchCommand`, `applyMatchCommandsForFrame`), nên server và replay áp lệnh cùng một cách.
  - Replay log được ghi vào Redis khi bắt đầu hoặc reset trận, cập nhật mỗi lần đổi chiến thuật, và lưu vào DB khi đổi chiến thuật và khi kết thúc trận. Trận khôi phục giữa chừng (Redis mất dữ liệu) thì không có replay (`null`).
  - Phase 2.1 đã thêm hàng đợi lệnh (`commandQueue` trong runtime). Các mục 2.2–2.8 thêm loại lệnh `substitution`, `formation`… vào cùng bảng.

### 0.3 Chụp mốc chuẩn (baseline) — ✅
- File `test/fixtures/sim-baseline.json` (commit `c9b0edc`) gồm chỉ số gộp và hash frame cuối của từng trận trong 200 trận.
- `npm run sim:batch` tự so với baseline:
  - Báo **"Hash mọi trận GIỐNG HỆT"** khi hành vi không đổi. Đây là điều kiện bắt buộc cho các refactor ở Phase 4.
  - Liệt kê các chỉ số lệch quá ±15 %.
  - Có `--fail-on-diff` để dùng trong CI.
- Đã kiểm tra: chạy lại ở tiến trình khác vẫn ra hash giống hệt baseline.

### Phát hiện từ baseline (ảnh hưởng thứ tự Phase 1)
1. **Engine gần như không sút:** trung bình 0.31 cú sút và 0.145 bàn mỗi trận, 87.5 % số trận hoà, hầu hết 0–0. Ngay cả fixture có sẵn trong `test/match-flow.test.js` cũng chỉ có 0–1 cú sút. Đây là vấn đề lớn nhất, nên đưa **1.3 (tầm sút)** lên làm đầu tiên và mở rộng thành "vì sao không sút" (mục 1.0).
2. **Bóng chủ yếu được giải quyết bằng cắt bóng:** 148 lần cắt bóng và 177 lần rê bóng mỗi trận, chỉ 2.9 lần tắc bóng, gần như không có phạm lỗi, không có việt vị. Đây là bằng chứng cho mục 1.5 (cắt bóng theo vị trí neo) và 1.6.
3. **Skill:** charge của skill rê bóng và Eagle Eye có lên 100 nhưng hầu như không được dùng. Skill sút không bao giờ nạp vì không có cú sút. Tank Tackle không bao giờ kích hoạt. Những điểm này xác nhận mục 1.2.
4. **Thời gian:** một trận trung bình có **~591 frame** (không phải 900). Đồng hồ trận (0–360 s) tăng đúng bằng `durationMs` của mỗi frame, và auto-tick cũng đợi đúng `durationMs`. Đã sửa lại mục 2.7 và mục 10 cho đúng.
5. **Hiệu năng runtime:** mỗi tick server ghi **toàn bộ timeline** vào Redis. Cuối trận timeline khoảng 50 MB JSON, nên mỗi tick cuối trận phải serialize khoảng 50 MB, và engine cũng nhận toàn bộ lịch sử. → **Đã xử lý ở 1.7**: Redis còn ~100 KB mỗi tick, socket còn ~1.9 KB (binary).

---

## Phase 1 – Sửa logic sai (P0)

> Thứ tự làm đề xuất (theo baseline Phase 0): **1.0 → 1.3 → 1.5 → 1.6 → 1.2 → 1.4 → 1.1** (1.7 ✅ đã xong).
>
> **Tiến độ (2026-12-16):** ✅ 1.0 · ✅ 1.1 · ✅ 1.2 · ✅ 1.3 · ✅ 1.4 · ✅ 1.5 · ✅ 1.6 · ✅ 1.7 · 🟡 1.8 (còn khoảng cách, chuyển sang Phase 7).
>
> **Mốc cuối Phase 1** (200 trận, baseline đã được ghi lại):
>
> | Chỉ số | Phase 0 | Sau 1.0 / 1.3 / 1.5 | **Cuối Phase 1** | Mục tiêu |
> |---|---|---|---|---|
> | Bàn thắng / trận | 0.145 | 0.975 | **1.6** | 2.2 – 3.2 |
> | Cú sút / đội | 0.155 | 6.8 | **6.8** | 9 – 16 |
> | Sút trúng đích | 85.5 % | 43.2 % | **46.9 %** | 30 – 45 % |
> | Thành bàn / cú sút | 46.8 % | 7.1 % | **11.6 %** | ~10 % |
> | Chuyền thành công | 63.2 % | 83.8 % | **83.1 %** ✅ | 75 – 88 % |
> | Tỉ lệ hoà | 87.5 % | 43.5 % | **33.5 %** | 20 – 32 % |
> | Tranh chấp / trận | — | ~22 | **~34** | — |
> | Phạm lỗi / trận | 0.115 | 0.5 | **7.6** | 10 – 25* |
> | Thẻ vàng / trận | 0.045 | 0.26 | **1.2** | 2 – 5* |
> | Thẻ đỏ / trận | 0.005 | 0 | **0.015** | ≤ 0.2 |
> | Skill / trận (cả 6 skill) | 4/6 không bao giờ | 2/6 không bao giờ | **cả 6 đều có** (0.5 – 2.1) ✅ | không skill nào bằng 0 |
>
> \* Mục tiêu theo bóng đá thật. Engine chỉ có ~300 đường chuyền mỗi trận (thực tế ~900), nên số sự kiện chỉ bằng ~1/3. Tỉ lệ "lỗi / tranh chấp" (~22 %) và "thẻ / lỗi" (~16 %) đã sát thực tế.

**Mốc kiểm tra sau 1.0 + 1.5 + 1.3** (200 trận, so với baseline Phase 0; baseline đã được ghi lại):

| Chỉ số | Phase 0 | Hiện tại | Mục tiêu |
|---|---|---|---|
| Bàn thắng / trận | 0.145 | **0.975** | 2.2 – 3.2 |
| Cú sút / đội | 0.155 | **6.8** | 9 – 16 |
| Sút trúng đích | 85.5 % | **43.2 %** ✅ | 30 – 45 % |
| Tỉ lệ thành bàn / cú sút | 46.8 % | **7.1 %** ✅ (thực tế ~10 %) | — |
| Chuyền thành công | 63.2 % | **83.8 %** ✅ | 75 – 88 % |
| Cắt bóng / trận | 148 | **50** | — |
| Tỉ lệ hoà | 87.5 % | **43.5 %** | 20 – 32 % |
| Khoảng cách sút (m) | ST 9.5 · W 12.8 | ST 21.1 · W 21.9 · CM 20.4 · FB 17.1 ✅ | ST < W ≈ CM < FB; CB chỉ sút trong 11 m |
| Cầm bóng trong vòng cấm / trận | 3.7 | 1.9 | (xem 1.8) |
> Mỗi việc: chạy `npm run sim:batch` trước và sau, đưa bảng so sánh vào PR, rồi chạy `npm run sim:baseline` khi đã chấp nhận thay đổi.

### 1.0 Vì sao engine gần như không sút (mới, từ baseline) — ✅ Đã xong
- Trong batch, ghi lại ở mỗi frame có người cầm bóng trong 1/3 sân cuối: điểm của lựa chọn `shoot` so với các lựa chọn khác, và lý do lựa chọn `shoot` bị loại (xG < 0.075, tầm sút, kém hơn chuyền / dẫn 8 điểm, bị chặn…). Dữ liệu này đã có sẵn trong `snapshot.tactical.attackingDecision.scores`.
- Thêm vào `sim-metrics.ts`: số lần người cầm bóng vào vòng cấm, số lần có lựa chọn sút hợp lệ, phân bố lý do bị loại.
- **Hoàn thành khi:** biết được cổng nào đang chặn cú sút, có đề xuất sửa kèm số liệu. Phần sửa tự nó nằm ở 1.3.
- **Kết quả:**
  - Batch có thêm bảng "phễu tấn công": quyết định theo vùng (≤16.5 / 16.5–25 / 25–35 m), số quyết định sút và lý do loại phương án sút.
  - Tìm ra 5 cổng chặn:
    1. Điểm sút cùng thang ~40 trong khi chuyền/dẫn bóng ~80–90, lại thêm luật "phải hơn 8 điểm".
    2. Ngưỡng xG ≥ 0.075.
    3. Cú sút bị che thì bị huỷ thành rê bóng.
    4. `pressure` bão hoà ở 1/3 cuối sân, khiến AI chuyền về liên tục.
    5. Ít người vào vòng cấm.
  - Cổng 1–3 đã sửa ở 1.3, cổng 4 ở 1.8, cổng 5 còn lại ở 1.8.

### 1.1 Thẻ đỏ phải đuổi người (L24.1-1) — ✅ Đã xong
- **Hiện trạng:** `match-tackle.util.ts` trả về `"red"` nhưng cầu thủ vẫn ở lại trên sân.
- **Cách làm:**
  1. Thêm `sentOff: boolean` (hoặc `status: "on" | "off" | "subbed"`) cho cầu thủ trong snapshot.
  2. Khi có thẻ đỏ (hoặc 2 thẻ vàng): đánh dấu `sentOff`, gỡ cầu thủ khỏi `projectPlayers`, utility AI, phòng ngự và tranh chấp. Nếu cầu thủ đó đang giữ bóng thì đối phương được hưởng đá phạt.
  3. **Sơ đồ 10 người:** chọn cách bỏ bớt slot theo vai trò bị mất: mất CB thì một DM/CM lùi xuống, mất tiền đạo thì bỏ một slot trên. Ghi bảng ánh xạ "sơ đồ thiếu người" cho cả 6 sơ đồ.
  4. Đội thiếu người tự động hạ `defensiveLine` và `pressingIntensity` một bậc, qua match flow.
  5. Thủ môn bị đuổi: nếu còn quyền thay người thì thay thủ môn dự bị (cần Phase 2.1), nếu không thì đưa một cầu thủ trên sân vào khung thành.
- **Test:** ép thẻ đỏ ở tick T. Sau T đội đó chỉ còn 10 người, không ai chạy vào slot đã trống, và thống kê `redCards` khớp.
- **Đã làm:** `applySendOffs` chạy ở đầu mỗi tick.
  - Cầu thủ bị thẻ đỏ rời sân, nên mọi AI, pressing và tranh chấp đều không còn thấy anh ta.
  - Mất thủ môn: CB gần nhất vào gôn, một DM/CM lấp chỗ CB.
  - Mất hậu vệ: DM/CM gần nhất lùi vào lấp chỗ.
  - Match flow nhận `playerDeficit`: đội thiếu người pressing ít hơn và đá chặt hơn.
  - Test: `match-send-off.test.js`.
  - Chưa làm: thay thủ môn dự bị (cần thay người, Phase 2.2; đã đặc tả ở logic.md 7.9 RV7, làm ở bước 44.3) và hiển thị danh sách bị đuổi trên UI.

### 1.2 Hợp nhất điều kiện kích hoạt skill (L24.1-2, L24.1-3) — ✅ Đã xong
- **Hiện trạng:** hàm `tryActivateSkill` trong `match-skills.util.ts:64` không được gọi. Mỗi skill lại tự kiểm tra rải rác bằng `isSkillReady`. Ở `match-simulation.util.ts:5079`, nhánh Eagle Eye bị chặn khi có `forcedSelection`.
- **Cách làm:**
  1. Biến `tryActivateSkill` thành **cổng duy nhất**: kiểm tra charge, vai trò được phép, phase, ngưỡng tình huống, rồi trả về `{skill, reason}`.
  2. Mọi chỗ đang gọi `isSkillReady` hoặc `getPassSkill`… đều phải đi qua cổng này.
  3. **Eagle Eye:** cho skill chạy *sau* khi utility AI đã chọn người nhận. Nếu skill sẵn sàng và phase là build_up, nâng cấp đường chuyền đã chọn: tăng tỉ lệ thành công, cho phép đường chuyền dài hoặc chuyển cánh, rồi dùng quỹ đạo skill. Không bỏ qua `forcedSelection`.
  4. Ghi sự kiện `skill_activated` vào snapshot để frontend hiển thị và Phase 0 đếm được.
- **Test:** cả 6 skill đều có ít nhất một lần kích hoạt trong batch 200 trận. Không skill nào kích hoạt khi cầu thủ có vai trò không được phép.
- **Đã làm:**
  - `tryActivateSkill` là cổng duy nhất (sở hữu, charge = 100, đúng tình huống, vai trò được phép); `getChargedSkill` gọi qua cổng này.
  - Eagle Eye **nâng cấp đường chuyền AI đã chọn** nếu đường chuyền đáng giá.
  - Skill rê bóng nổ cả trong tranh chấp bắt buộc.
  - Skill sút và Tank Tackle có thêm nạp thụ động.
  - Đội giả lập chỉ nhận skill mà vai trò được dùng.
  - Test: `match-skills.test.js`.
  - Không ghi sự kiện mới, vì `highlight.skill` / `SKILL_USED` đã đủ cho frontend và bộ đo.
- **Kết quả (lần / trận):** Tank 2.1 · Lightning 1.1 · Thunder 0.8 · Magic 0.8 · Kaiser 0.6 · Eagle Eye 0.5.

### 1.3 Thống nhất tầm sút (L24.1-4, L23-15) — ✅ Đã xong
- **Hiện trạng:** utility AI dùng đơn vị toạ độ, còn `resolveDebugShotAction` dùng mét. Cổng sút ở luồng chính là `d ≤ max(maxShotDistance, 46)`, nên CB vẫn sút được.
- **Cách làm:**
  1. Chọn **mét** làm đơn vị duy nhất. Thêm hàm `distanceToGoalMeters(pos, side)` dùng chung.
  2. Dùng một bảng duy nhất `SHOT_RANGE_BY_ROLE` (m): ST 24–28, W 20–24, CM 18–22, DM/FB 14–18, CB 0–11 (chỉ sút khi cầm bóng sau phạt góc hoặc tình huống cố định). Cộng thêm `longShots` tối đa +4 m.
  3. Bỏ ngưỡng sàn `46` ở luồng chính và để utility AI là nơi quyết định duy nhất.
  4. Giữ logic "có đường chuyền tốt hơn" nhưng đặt nó trong utility AI, không để ở `resolveDebugShotAction`.
- **Test:** trong batch sim, khoảng cách sút trung bình xếp đúng thứ tự vai trò, và CB sút ngoài 11 m dưới 1 % số lần.
- **Đã làm:**
  - `match-pitch.util.ts`: khung thành ở y = 4 / 96, khoảng cách tính bằng mét.
  - `match-shot-range.util.ts`: một bảng tầm sút theo mét, dùng chung cho AI và engine.
  - xG hiệu chỉnh theo bóng đá thật (`estimateShotExpectedGoal`).
  - Điểm sút cùng thang với chuyền/dẫn bóng. Bỏ luật "phải hơn 8 điểm"; ngưỡng xG còn 0.015.
  - Cú sút bị che thành **BLOCK**: tính là cú sút, bóng bật ra thành bóng lỏng.
  - Xác suất ghi bàn neo vào xG của AI. Sai số ngắm tăng theo khoảng cách.
  - Sửa lỗi thống kê có từ trước: cứu thua sau phạt góc trước đây bị tính là cú sút của đội thủ môn.
  - Test: `match-shooting.test.js`.
- **Kết quả:** CB sút trong lối chơi thường ngoài 11 m: 0 lần. Mọi cú sút của CB đều là đánh đầu từ phạt góc.

### 1.4 Chuẩn hoá vai trò và hằng số sân (L24.1-8) — ✅ Đã xong
- Tạo `match-roles.util.ts` chứa một hàm `normalizeRole(position)` duy nhất cho mọi module. LWB/RWB phải thành FB (hoặc WB riêng), không thành ST.
- Tạo `match-pitch.constant.ts` chứa `OWN_GOAL_Y`, `OPP_GOAL_Y`, vạch vòng cấm, vạch giữa sân. Thay hết các số rời rạc (92, 96, 100, 4…) trong movement, defensive AI và tackle.
- **Test:** unit test bảng ánh xạ vai trò, đồng thời grep để chắc không còn số ma liên quan tới khung thành.
- **Đã làm:**
  - `match-roles.util.ts` có một bảng; 6 module gọi về bảng này.
  - Lỗi đã sửa: AI phòng ngự coi LCM/RCM là ST; movement/engine coi LWB/RWB là ST; AI tấn công/cấu trúc coi LM/RM là CM.
  - Khung thành dùng `match-pitch.util.ts` (96 / 4) trong AI tấn công, AI phòng ngự, run timing.
  - `ownGoalY` (92 / 8) của movement đổi tên thành `keeperBaseLineY`, vì đó là vạch đứng của thủ môn.
  - Test: `match-roles.test.js`. Test này cũng kiểm tra các module không còn bảng riêng.

### 1.5 Cắt bóng theo vị trí thực (L24.1-9) — ✅ Đã xong
- `resolveDebugPassInterception` phải dùng **vị trí hiện tại** của hậu vệ (`player.x/y` trong snapshot trước), không dùng anchor đội hình. Cộng thêm tầm với dựa trên `speed` và `anticipation` theo thời gian bóng bay.
- **Test:** hậu vệ đứng chắn trên đường chuyền thì tỉ lệ cắt bóng cao. Hậu vệ có anchor nằm trên đường chuyền nhưng thực tế đứng xa thì tỉ lệ thấp.
- **Chẩn đoán:**
  - Quyết định cắt bóng *đã* dùng vị trí thực; chỉ điểm bóng rơi dùng anchor.
  - Lỗi thật nằm ở công thức rủi ro:
    - Người kèm đứng sát người nhận bị coi là "đứng trên đường chuyền".
    - Chuyền ngắn chạm trần rủi ro 72 %, nên bị cắt ~60 %.
    - Chuyền dài bị nhân hệ số < ngưỡng, nên gần như không bao giờ bị cắt.
- **Đã làm:** `match-pass-interception.util.ts`.
  - Bóng sệt: so thời gian bóng bay với thời gian hậu vệ chạy tới (vị trí và vận tốc thực, thời gian phản ứng, tầm với).
  - Đoạn cuối đường bóng là tranh chấp lúc nhận bóng.
  - Bóng bổng chỉ tranh chấp ở điểm rơi.
  - Người cắt được là hậu vệ thắng tranh chấp, bóng nằm ở điểm cắt thực.
  - Test: `match-pass-interception.test.js`.
- **Kết quả:** chuyền ngắn 87 %, về 87 %, dài 74 %, chuyển cánh 82 %, chọc khe 37 %, tổng 84 %.

### 1.6 Rê bóng không skill có kết quả thật (L24.1-5) — ✅ Đã xong
- Tách thành một bước `resolveDribbleDuel(attacker, defender)` dùng `dribbling`, `agility`, `balance` (của người rê) đấu với `tackling`, `positioning`, `strength` (của người phòng ngự). Có 3 kết quả: vượt qua, mất bóng, phạm lỗi.
- Bước tắc bóng hiện tại chỉ áp dụng khi người phòng ngự chủ động tắc. Hai bước không được trùng nhau.
- **Test:** tỉ lệ rê thành công nằm trong khoảng 45–65 % và tăng theo chênh lệch chỉ số.
- **Chẩn đoán:**
  - Mỗi trận chỉ 3.6 pha vào bóng: hậu vệ áp sát 39 lần nhưng chờ mãi.
  - ~50 lần mỗi trận người chuyền bị dí trong 2.5 đv mà engine không bao giờ xét tranh chấp lúc chuyền.
  - Lỗi mỗi pha tắc khi đứng chỉ 4.5 %, còn thẻ mỗi lỗi lại ≥ 24 %.
- **Đã làm:** dùng lại mô hình tắc bóng, thêm `forceChallenge`.
  - Tranh chấp bắt buộc khi rê qua người, khi dẫn bóng vào hậu vệ đối mặt (≤ 6 đv), khi người pressing đã ở ≤ 3.2 đv.
  - **Tranh chấp lúc ra chân:** người pressing ≤ 3 đv có 50 % kịp vào bóng trước khi chuyền.
  - Công thức thành công riêng cho tranh chấp bắt buộc: khoảng 50/50, chênh lệch chỉ số có trọng số lớn.
  - Hiệu chỉnh lỗi / thẻ (`TACKLE_BALANCE`); cầu thủ có thẻ vàng thận trọng hơn.
  - Test: `match-duels.test.js`.
- **Kết quả:**
  - Ngang chỉ số: người dẫn bóng giữ bóng ~50 %, giỏi hơn ~70 %, kém hơn ~35 %.
  - Mỗi trận ~34 tranh chấp, 7.6 lỗi, 1.2 thẻ vàng. Tank Tackle bắt đầu kích hoạt.

### 1.8 Tạo cơ hội: vào vòng cấm, bớt chuyền về (mới) — 🟡 Làm được phần lớn, phần còn lại chuyển sang Phase 7
- **Chẩn đoán:**
  - Ở 25–35 m mỗi trận có ~23 lần chuyền về, 8 lần chuyền lên và 0.5 lần chuyền vào vòng cấm.
  - Khi bóng ở trong 30 m, **43 % thời gian không có đồng đội nào trong vòng cấm** (trung bình 1.2 người). Thực tế thường có 2–4 người.
  - Số người phòng ngự trong vòng cấm cũng thấp.
- **Đã làm:**
  - Thêm `closePressure`: chỉ đối thủ trong 7 đv mới tính là áp sát.
  - Dùng `closePressure` cho thưởng "giải toả áp lực" (+22), thưởng/phạt chuyền về, quyền chuyền thay vì dẫn bóng, và cho xG.
  - Kết quả: số lần cầm bóng sát vòng cấm tăng 20 → 27 mỗi trận, số cú sút ở đó tăng gần gấp đôi.
- **Đã làm thêm:**
  1. `applyMatchAttackingFlow` không còn làm rơi `playersInBox` / `width`.
  2. Run timing có **tấn công vòng cấm**: 1–4 người theo `playersInBox`, chiếm cột gần / cột xa / chấm penalty / rìa vòng cấm, đứng sâu nhất có thể mà không việt vị.
  3. Hàng thủ (`getShapeTarget`) tính từ vạch vôi thật và luôn đứng phía khung thành so với bóng, nên lùi vào vòng cấm khi bóng tới.
  4. **Giá trị cơ hội của đường chuyền:** xG của người nhận dứt điểm tại điểm nhận × xác suất chuyền thành công. Chuyền vào vòng cấm được chọn 35 % khi có phương án (trước là 8 %).
  5. Trần mềm cho điểm phương án.
- **Kết quả:** khi bóng trong 30 m, có đồng đội trong vòng cấm 57 % thời gian (trước 43 %); bàn thắng 0.975 → 1.6.
- **Còn lại (Phase 7):**
  - Cầm bóng *trong* vòng cấm vẫn chỉ ~2.4 lần mỗi trận. Nguyên nhân: hậu vệ kèm người phía khung thành, còn tiền đạo đứng sau vạch an toàn việt vị 1.35 đv, nên cả hai chỉ "trườn" vào từng chút trong khi đợt tấn công đã kết thúc.
  - Cần mô hình chạy cắt mặt / chạy vào khi bóng được tạt (thời điểm chạy theo đường chuyền), và cho hậu vệ giữ vạch thay vì lùi theo người.
  - Cú sút / đội vẫn ~6.8 (mục tiêu 9–16).
- **Hoàn thành khi:**
  - Khi bóng trong 30 m, trung bình ≥ 2 đồng đội trong vòng cấm.
  - Cầm bóng trong vòng cấm ≥ 10 lần mỗi trận.
  - Đạt các mục tiêu Bàn thắng / trận (2.2–3.2), Cú sút / đội (9–16), Tỉ lệ hoà (20–32 %).

### 1.7 Tối ưu runtime: Redis, socket, HTTP — ✅ Đã xong (2026-12-16)

| Hạng mục | Trước | Sau |
|---|---|---|
| Redis `runtime` mỗi tick | Toàn bộ timeline, đến ~50 MB JSON cuối trận | ~90–120 KB, **không tăng theo số frame**. Gồm snapshot cuối + lịch sử nhẹ (tối đa ~36 frame, dưới 4 KB) |
| Lineup trong Redis | Lưu thêm một bản sao 22 cầu thủ mỗi tick | `null` = dùng cầu thủ của snapshot cuối. Chỉ lưu khi giao bóng hoặc sau lệnh HLV |
| Replay log | — | Key riêng `match:{id}:replay`, chỉ ghi khi giao bóng / có lệnh HLV |
| Một trận chạy qua `MatchService` (round-trip JSON) | ~130 s | **~2.5 s** |
| Socket `match:snapshot` | ~85 KB JSON, không nén | **~1.9 KB**: binary MessagePack + snapshot gọn + permessage-deflate |
| `GET :id` | Trả cả timeline (tới ~50 MB) | Chỉ snapshot cuối (bản gọn) |
| Kết quả mô phỏng | — | **Không đổi**: hash 200 trận giống hệt baseline |

- **Code:**
  - `match-history.util.ts` (lịch sử nhẹ + cắt chính xác).
  - `match-client-snapshot.util.ts` (snapshot gọn, có cờ `MATCH_SNAPSHOT_DEBUG`).
  - `socket-wire.adapter.ts` và `web/src/lib/socketWire.ts` (định dạng truyền `msgpack` | `json`).
  - `generateNextMatchTick` nhận lịch sử nhẹ, và `frameId` lấy từ frame cuối.
- **Test:** `test/match-determinism.test.js` có 7 test:
  - Lịch sử nhẹ cho kết quả giống hệt timeline đầy đủ.
  - Lịch sử luôn giữ đủ chuỗi kiểm soát bóng.
  - Cả trận chạy qua service thì cache Redis dưới 400 KB, socket gửi bản gọn, và replay khớp từng frame.
  - Cache kiểu cũ được nâng cấp và cho kết quả giống hệt.
- **Lưu ý triển khai:**
  - Frontend và backend phải deploy **cùng lúc** vì định dạng socket đổi sang binary.
  - Nếu cần quay lại JSON, đặt `SOCKET_WIRE_FORMAT=json` (backend) và cho web build lại với `VITE_SOCKET_WIRE_FORMAT=json`.
  - Docker compose truyền chung một biến cho cả hai phía.
- **Kafka: không dùng ở bước này.**
  - Tick của một trận là vòng đọc-sửa-ghi trên một trạng thái nhỏ, đòi hỏi độ trễ thấp và chỉ một nơi ghi. Redis hợp với việc này. Kafka là log sự kiện, không phải nơi lưu trạng thái, nên sẽ thêm độ trễ và thêm broker phải vận hành mà không làm tick nhẹ hơn.
  - Kafka chỉ đáng gắn khi:
    1. Chạy nhiều instance server: phân vùng theo `matchId` để mỗi trận chỉ có một worker tick. Hiện timer auto-tick nằm trong bộ nhớ của một process.
    2. Cần luồng sự kiện trận cho EXP, xếp hạng, thống kê, chống gian lận PvP (Phase 6).
  - Khi đó dùng topic `match-events` (key = `matchId`), còn Redis vẫn giữ trạng thái live.

---

## Phase 2 – Mở rộng can thiệp của HLV (P1)

**Nguyên tắc chung:** mọi lệnh HLV đi qua **một hàng đợi lệnh**. Lệnh được kiểm tra hợp lệ ngay khi nhận, nhưng **chỉ áp dụng ở đầu tick kế tiếp** (hoặc tại lần bóng chết tiếp theo, tuỳ loại), rồi được ghi vào replay log (`matches.replay_log`, Phase 0.2).

### 2.1 Hàng đợi lệnh HLV (nền tảng) — ✅ Đã xong (2026-12-17)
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

**Đã làm:**

| Hạng mục | Cách làm |
|---|---|
| Gửi lệnh | `POST /api/v1/matches/:id/commands` với body `{type, payload}`, hoặc socket `match:command` với `{matchId, type, payload}` (kết quả trả trong ack). `PATCH /:id/tactics` là alias của lệnh `tactics` và vẫn trả `{teamId, side, ...tactics}` như cũ |
| Hàng đợi | `commandQueue` nằm trong runtime state ở Redis: `pending` (đã nhận, chưa áp) và `lastAcceptedFrame` (cho giới hạn tần suất). Reset trận thì hàng đợi được tạo mới |
| Thời điểm áp | Mỗi loại lệnh khai báo `applyAt` và `isDue` trong `MATCH_COMMAND_TIMING` (`match-commands.util.ts`). `tactics`: tick kế tiếp. Các loại sau (vd. thay người chờ bóng chết) chỉ cần thêm một dòng vào bảng |
| Áp lệnh | `getNextTick` rút các lệnh đến hạn (`takeDueMatchCommands`), đóng dấu `frameId` là frame đang sinh, áp vào lineup rồi mới sinh frame. Chỉ lệnh **đã áp** mới vào replay log (Redis + DB), nên replay vẫn khớp từng frame |
| Kiểm tra khi nhận | Trận tồn tại và đang đá, user sở hữu một đội trong trận, `type` hợp lệ, `payload` dùng được, giới hạn tần suất. Lệnh bị từ chối không vào hàng đợi |
| Giới hạn tần suất | Mỗi đội 1 lệnh mỗi loại trong 5 frame (`MATCH_COMMAND_COOLDOWN_FRAMES`), tính theo frame lúc nhận. Hai đội tính riêng |
| Lỗi trả về | HTTP 429 khi quá tần suất, 404 khi không có trận, 400 cho lý do khác. Body có `message`, `reason` (`rate_limited`, `unsupported_type`, `invalid_payload`, `not_your_match`, `not_in_progress`, `match_not_found`) và `retryAfterFrames` |
| Socket phản hồi | `match:command_accepted` và `match:command_rejected` gửi riêng cho HLV (room `user:<id>`). `match:command_applied` gửi cho room trận, **trước** snapshot của frame đó, gồm `commandId`, `type`, `side`, `frameId`, `minute`, `clockLabel` (không gửi payload) |
| Khoá | Nhận lệnh, auto-tick và `POST next-tick` dùng chung khoá theo trận, nên một lệnh không bị mất khi tick ghi đè runtime |

- **Code:** `match-commands.util.ts` (hàng đợi, bảng thời điểm, giới hạn tần suất), `match.service.ts` (`submitCommand`, `stepNextTick`, áp lệnh trong `getNextTick`), `match.gateway.ts` (socket `match:command`), `match.controller.ts`.
- **Test:** `test/match-commands.test.js` (7 test): lệnh chờ tới tick kế tiếp và được đóng dấu đúng frame, giới hạn tần suất theo đội và loại, thứ tự áp, chạy qua service (nhận → áp ở frame kế tiếp → replay khớp hash), các lý do từ chối và gói socket, alias `PATCH /tactics`, ack của socket. `test/match-tactics.test.js` sửa theo cách mới (lệnh vào hàng đợi, chưa đổi lineup ngay).
- **Frontend:** chưa đổi. Màn trận vẫn gọi `PATCH /tactics` nên vẫn chạy. Lắng nghe `command_*` và hiển thị tick áp dụng thuộc Phase 5.
- **Engine:** không đổi, nên batch sim không đổi kết quả.

### 2.2 Thay người (đã chốt: theo luật FIFA/IFAB)
- **Giờ chính thức:** mỗi đội 5 lượt thay, dùng trong tối đa 3 lần dừng trận. Thay người ở giờ nghỉ giữa hiệp không tính vào 3 lần này.
- **Hiệp phụ:** mỗi đội được thêm 1 lượt thay (tổng 6) và thêm 1 lần dừng trận. Thay người trước hiệp phụ và ở giờ nghỉ giữa hai hiệp phụ không tính là lần dừng trận.
- Ghi vào snapshot: `subsUsed`, `subsAllowed` (5 hoặc 6), `subWindowsUsed`, `subWindowsAllowed` (3 hoặc 4).
- Cầu thủ đã bị thay ra không được vào sân lại.
- Dự bị lấy từ đội hình của user (cần lưu `bench` vào trận khi tạo trận).
- Người vào sân kế thừa slot của người ra, xuất hiện ở đường biên gần slot đó, với thể lực 100 và charge 0.
- AI đội máy: **không có ngưỡng cứng.** Ở mỗi lần bóng chết, mỗi cầu thủ có một xác suất bị thay, tăng theo độ mệt, số phút đã đá, thẻ vàng (nguy cơ thẻ thứ hai), thế trận theo tỉ số và chất lượng người dự bị hợp ô đó (logic.md 7.9 HM2–HM6). Cách viết cũ "thể lực dưới 35 % sau phút 60" được thay bằng công thức xác suất này.
- Đặc tả đầy đủ: logic.md 7.9. Kế hoạch làm: Phase 44. Engine chưa có hiệp phụ, nên dòng "Hiệp phụ" ở trên chưa được làm.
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

### 2.6 Nối `playersInBox` và `attackingWidth` vào vị trí đứng (L24.1-7) — ✅ Đã xong (2026-12-17)
- Gửi đủ 9 tham số chiến thuật vào movement thay vì 8 trường core.
- `attackingWidth` quyết định khoảng cách theo trục x giữa W và FB khi tấn công (hẹp / thường / rộng tương ứng ±8–12 đơn vị).
- `playersInBox` quyết định số cầu thủ được phép vào vòng cấm khi tạt hoặc cut-back (2 / 3 / 4–5).
- **Test:** đổi `attackingWidth` thì độ rộng trung bình đội hình khi tấn công thay đổi có ý nghĩa thống kê. Đổi `playersInBox` thì số người trong vòng cấm lúc tạt thay đổi.

**Chẩn đoán trước khi sửa** (6 trận mỗi mức): `width` và `playersInBox` đã có trong chiến thuật engine (flow không làm rơi), nhưng:
- `attackingWidth` không chỗ nào dùng tới vị trí đứng: độ rộng đội khi có bóng 63.8 / 64.5 / 65.6 đv ở mức 1 / 5 / 10.
- `playersInBox` có đổi số người được giao giữ vị trí trong vòng cấm (0.56 → 1.85 người/frame), nhưng đích bị kẹp ở vạch việt vị (~20 đv) nên số người thực sự trong vòng cấm không đổi.

**Đã làm** (chi tiết luật ở logic.md 7.6):

| Hạng mục | Cách làm |
|---|---|
| Độ rộng | W / FB của đội có bóng, khi đang giữ đội hình hoặc chạy dọc hành lang cánh, bị dời đích theo trục x: rộng ra biên tới +10 (W) / +8 (FB) đv, hẹp vào trung lộ tới −10 / −8 đv. **Mức 5 không dời ai.** Không áp cho pha chạy vào vòng cấm, chạy chéo, cắt vào trong, underlap, người nhận, đuổi bóng, bóng chết |
| Người vào vòng cấm trước khi tạt | `2 + 3 × playersInBox` người (làm tròn theo xác suất: 2 / 3,3 / 5), trước là `1 + 3 × playersInBox` (1–4). Thêm vị trí giữa vòng 5m50 |
| Người vào vòng cấm khi tạt / cut-back | Ở frame bóng vừa đi, cùng số người đó lao vào các vị trí cột gần / cột xa / chấm phạt đền / rìa vòng cấm / 5m50, **không bị kéo về vạch việt vị** (việt vị đã xét lúc chuyền). Chọn người theo vai trò và khả năng kịp tới (cách vòng cấm ≥ 18 đv thì không được chọn) |

- **Code:** `match-tactics-shape.util.ts` (mới: `applyAttackingWidth`, `assignDeliveryBoxRuns`, `isInPenaltyArea`), `match-attacking-runs.util.ts` (`getBoxRunnerCount`, `BOX_ATTACK_BALANCE`), `match-simulation.util.ts` (đích di chuyển và frame chuyền; cờ `afterRelease` trên đích).
- **Test:** `test/match-tactics-shape.test.js` (5 test):
  - Mức 5 không dời ai, rộng dời ra, hẹp dời vào, đơn điệu theo mức, không vượt biên.
  - Số người trung bình 2 / 3,33 / 5.
  - Sau quả tạt: mức cao có nhiều runner hơn, không chọn người ở xa, không chọn người chuyền hay người nhận, mỗi vị trí một người.
  - Trận thật: độ rộng khi có bóng ở mức 10 hơn mức 1 ≥ 8 đv.
  - Cùng một quả tạt sinh lại với mức 1 và mức 10 (so cặp): mức 10 thêm ≥ 0,5 runner mỗi quả tạt.
- **Đo được:** độ rộng đội khi có bóng ở nửa sân đối phương **55 / 63 / 70 đv** (≈ 37 / 43 / 47 m) ở mức 1 / 5 / 10; FB cách trục giữa 20.5 → 31.4 đv, W 23.4 → 29.9 đv. Cùng một quả tạt, mức 10 có thêm ~0,9 người lao vào vòng cấm.
- **Batch 200 trận** (so với HEAD, chỉ có thay đổi 2.6): bàn 1.600 → 1.615 / trận, cú sút 11.67 → 11.60, sút trúng đích 56.2 → 56.0 %, chuyền thành công 81.3 → 81.1 %, hoà 37.5 → 35.5 %. **Phạt góc 1.34 → 1.14 / trận (−15 %)**, theo dõi ở Phase 7.
- **Còn mở:** số người **đã ở trong** vòng cấm lúc bóng tới gần như không đổi theo `playersInBox`. Bóng chỉ bay khoảng 1 giây nên chỉ người đứng sát vòng cấm mới kịp vào. Trước quả tạt, người tấn công phải đứng ngang vạch việt vị, mà khi bóng còn cách khung thành ≤ 34 đv hàng thủ thường đứng ~20 đv, ngoài vòng cấm (15.7 đv). Khi bóng dạt biên ở 1/3 cuối chỉ ~0,3 người tấn công đứng trong vòng cấm. Muốn sửa phải để hàng thủ lùi vào vòng cấm khi bóng ở vị trí tạt (logic.md 24.1-11, Phase 7), đụng tới AI phòng ngự.

### 2.7 Thời lượng trận & bù giờ (đã chốt; L24.1-6)
- **Định hướng:** giống chế độ tự động đá của FIFA Online 4 mobile. Trận chạy liên tục, đồng hồ rút gọn, người chơi xem và chỉ đạo, **không có nút tạm dừng**.
- **Đã chốt:** giữ tỉ lệ 4 s thật cho 1 phút trận (360 s hoạt động = 90').
- **Cập nhật 2026-12-17 (người dùng yêu cầu):** rút còn **5 phút** bóng lăn (300 s = 90', khoảng 3,3 s thật cho 1 phút trận). Tốc độ mất thể lực nhân 1,2 để cuối trận vẫn mệt như trước; số pha bóng mỗi trận giảm theo.
- **Cách engine đang chạy (đo ở Phase 0):**
  - Mỗi frame có `durationMs` riêng (thời gian diễn hoạt, khoảng 400–1 350 ms).
  - Đồng hồ trận tăng đúng bằng `durationMs`, trừ các frame đóng băng đồng hồ.
  - Auto-tick cũng đợi đúng `durationMs` trước frame kế tiếp.
  - Một trận trung bình có **~591 frame**. Các hằng số của engine (tốc độ chạy, thể lực, charge) được tính theo thời gian, không theo số frame.
- **Tốc độ phát `playbackSpeed`** (1 hoặc 2) lưu trong runtime state:
  - Auto-tick đợi `durationMs / playbackSpeed`, và frontend phát animation nhanh tương ứng.
  - Engine, đồng hồ trận và kết quả **không đổi**, nên replay vẫn khớp.
  - x2 chỉ có ở trận PvE và PvP async. PvP realtime luôn ở x1. Xem lý do ở mục 10.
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

### 4.0 Kiểm kê lại (2026-12-21, chỉ đọc)

Danh sách 4.1 viết khi `match-simulation.util.ts` còn 12 858 dòng; nay là **18 677** dòng (`match-attacking-ai` 4 511, `match-movement` 3 210, `match-defensive-ai` 2 390). Quét bằng `tsc --noUnusedLocals` (hàm / hằng không export) và một script đếm tên export trên toàn bộ server, test, scripts và web (export không ai nhắc tới).

- **Còn nguyên và không ai gọi (gốc):** `simulateMatch` (135 dòng), `playSimpleAction` (297), `pushActionFrames` (39), `resolveDebugPossessionTempoAction` (297), `getAttackingTarget` (78), `getDefensiveTarget` (79), `getPressTarget` bản trong MSU (15), `getRoleMoveFactor` (22), `createSeededRandom` (8), `MATCH_DURATION_TICKS`, `ACTIONS_PER_HALF`; movement: `createIntervalLoop`, `createAccumulatorLoop` (kéo theo `updateSimulation`, `applySameTargetOffsets`).
- **Chỉ được gọi từ code chết (xoá theo):** `makeAction`, `finishAction`, `finalizeRatings`, `evaluateAttackingCombinationWindow`, `carryBallTarget`, `repositionBallTarget`.
- **Mới phát hiện, ngoài danh sách cũ:** `isEagleEyeWorthyPass`, `movePlayerForTick` (37), `buildKickoffPath`, `BALL_CONTROL_DISTANCE`, hai biến `direction` không dùng (MSU); `passBall`, `getWideLaneDirection` (movement); `retreatTarget`, `isNumber` (defensive AI); `bestPassScore`, `bestCarryScore` (attacking AI, tính thuần không có tác dụng phụ).
- **Cần xem kỹ trước khi xoá:** `goal_reset`: không chỗ nào tạo ra matchStep này, nhưng nhánh xử lý (MSU) và kiểu ở web vẫn còn; replay cũ trong DB có thể có. `normalPresserLimit` / `activePressPresserLimit`: chỉ khai báo trong mặc định của defensive AI, không ai đọc. `savePlayerStats` (match.repository): không ai gọi.
- **Ngoài engine (không thuộc 4.1, để sau):** import thừa ở `player.controller`, `campain.controller`, vài entity; DTO interface không dùng (auth, gacha, match, player).
- Ước tính lượt đầu gỡ ~1 350 dòng; xoá xong chạy lại `tsc --noUnusedLocals` vì sẽ lộ thêm hàm phụ chỉ phục vụ code chết.
- **Thứ tự:** chờ agent giai đoạn B của style cầu thủ (Phase 35) xong, vì nó đang sửa MSU, attacking AI, movement. Sau đó 4.1, rồi mới 4.2. Mỗi bước kiểm tra bằng `tsc`, `node --test test/match-*.test.js` và `sim:batch`: hash phải **GIỐNG HỆT** baseline.

### 4.1 Xoá code chết (L24.2)

> ✅ **Xong 2026-12-21.** Gỡ **1 826 dòng** (MSU 18 677 → **17 068**, movement −143, skills −25, defensive AI −12, attacking AI −8, play style −4) bằng cách xoá theo cây cú pháp TypeScript (`rmdecl.js` trong scratchpad, xoá đúng từng khai báo theo tên), lặp `tsc --noUnusedLocals` và quét tên export tới khi sạch. Mọi khai báo còn lại giống hệt HEAD trừ 8 chỗ chủ ý (2 import, `MatchStep`, nhánh `goal_reset` trong `projectPlayers`, 4 biến thừa). Kiểm tra: `tsc` server + web 0 lỗi; `node --test test/match-*.test.js` 447/447, các test khác 73/73; `sim:batch` hash **GIỐNG HỆT** baseline; batch `--player-styles --styles mix,mix` 200/200 hash giống bản chụp trước khi xoá. Ngoài engine: bỏ import thừa (`campain.controller`, `player.controller`, `tourment.entity`, `campain-match.entity`, `player-admin.entity`, `match.service`), biến `userName` (auth), `key` (gacha). Giữ lại `savePlayerStats` và `FIRST/SECOND_HALF_STOPPAGE` (xem logic.md 24.2). Còn lại ngoài engine: DTO interface không dùng (auth, gacha, match, player), `teamFormationRepository` inject mà không đọc (team.repository).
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

> ✅ **Xong 2026-12-21.** MSU 17 068 dòng → **77 dòng**. File này giờ chỉ là barrel: re-export đúng 57 tên public cũ (55 export + `KEEPER_SWEEP_BALANCE`, `KEEPER_CLAIM_BALANCE`; type dùng `export type`). 28 file import không phải sửa. Chỉ sửa `test/match-roles.test.js`: test đọc mã nguồn `normalizeRole`, nay trỏ sang `match-geometry.util.ts`.

- **Cách tách:** script dùng TypeScript compiler API (`gen.js`, `tickgen.js` trong scratchpad). Dựng đồ thị phụ thuộc của 410 khai báo top-level: không có vòng nào. Gán mỗi khai báo vào một module theo chủ đề. Module chỉ được import module đứng trước nó trong thứ tự tách, nên đồ thị import giá trị không có vòng; module mới không import barrel hay `match-tick.ts`. Hằng đọc giá trị lúc nạp file (`MATCH_CLOCK_SECONDS`, `SHOT_CADENCE_TICKS`, `FORMATION_LAYOUTS`…) chỉ đọc hằng cùng file hoặc util cũ đã nạp xong.
- **Chép nguyên văn:** chỉ thêm `export`, dòng import, re-export và comment đầu file. Script đối chiếu với a4ba634: 410/410 khai báo giống hệt (225 chỉ thêm `export`), comment đứng trước giữ nguyên, không thiếu, không trùng.
- **`generateNextMatchTick`** (2 852 dòng, chỉ có `const`, không `let`, không gán lại biến): còn ~45 dòng điều phối **21 bước** theo đúng thứ tự cũ. 4 hàm `read*` (input, đồng hồ, người cầm bóng + quyết định, nhịp) trả về state `as const`. 17 hàm `resolve*Tick` trả về khung, hoặc `undefined` để đi tiếp. Script đối chiếu: 88/88 câu lệnh của thân hàm cũ nằm trong các bước, giống hệt và đúng thứ tự; kiểu input và kiểu trả về không đổi. Bước bóng lỏng gọi lại `generateNextMatchTick` (sút một chạm) nên ở cùng file `match-tick.ts`, để không có vòng import.

| File | Dòng | Nội dung |
|---|---|---|
| `match-simulation.util.ts` | 77 | Barrel re-export |
| `match-types.ts` | 592 | Type snapshot, lineup, render player, position state |
| `match-constants.ts` | 58 | Hằng đồng hồ, sân, thời lượng khung |
| `match-random.util.ts` | 13 | LCG theo tick + playerId |
| `match-geometry.util.ts` | 145 | Khoảng cách, hướng tấn công, `clamp` / `lerp`, `normalizeRole` |
| `match-player.util.ts` | 244 | Style đang dùng, thiên hướng AI, chân thuận, charge skill |
| `match-lineup.util.ts` | 714 | Sơ đồ, chọn đội hình, thẻ đỏ, giao bóng, chiến thuật đội |
| `match-clock.util.ts` | 208 | Đồng hồ, phút hiển thị, vòng đời hiệp |
| `match-stats.util.ts` | 181 | Thống kê trận, highlight |
| `match-ball.util.ts` | 469 | Đường bóng, bóng lăn, vị trí dẫn bóng, tốc độ hiển thị, đua bóng |
| `match-keeper.util.ts` | 257 | Thủ môn: đứng giữ bóng, bắt bóng bổng, bắt dính, khung phản xạ |
| `match-offside.util.ts` | 554 | Việt vị, chạy sai thời điểm, đứng onside |
| `match-setpiece-setup.util.ts` | 942 | Hàng rào, vai trò phạt góc, chỗ đứng khi bóng chết |
| `match-shot.util.ts` | 1 117 | Vùng nhắm, độ chính xác, sai số, tốc độ, độ khó cứu, xG, quỹ đạo sút |
| `match-pass-flight.util.ts` | 684 | Khung bóng bay, bóng bổng rơi, cắt bóng, thủ môn lao ra |
| `match-pass.util.ts` | 1 777 | Quyết định chuyền, đánh giá đường chuyền, combination, Eagle Eye, chọc khe |
| `match-loose-ball.util.ts` | 852 | Tranh bóng lỏng, bóng bổng rơi, chạm bóng đầu tiên |
| `match-duel.util.ts` | 730 | Tắc bóng, rê bóng, qua người |
| `match-shot-action.util.ts` | 1 010 | Sút hay chuyền, `resolveDebugShotAction` |
| `match-setpiece.util.ts` | 1 463 | Penalty, đá phạt, phạt góc, bóng ra ngoài |
| `match-projection.util.ts` | 1 212 | `projectPlayers`, độ gấp, tốc độ khi tham gia |
| `match-decision.util.ts` | 846 | Utility AI tấn công / phòng ngự, nhịp, target chạy chỗ |
| `match-snapshot.util.ts` | 817 | `buildSnapshot`, thời lượng khung, chạy đà, position state |
| `match-tick-context.ts` | 262 | Input và state chung của các bước tick |
| `match-tick-restart.ts` | 1 376 | Bước bóng chết: giao bóng, hết hiệp, bàn thắng, việt vị, đá phạt, penalty, phạm lỗi, phạt góc, thủ môn giữ bóng, bóng ra ngoài |
| `match-tick-action.ts` | 809 | Bước người cầm bóng: phá bóng, sút, dẫn / rê |
| `match-tick-pass.ts` | 565 | Bước chuyền |
| `match-tick.ts` | 477 | `generateNextMatchTick` điều phối + bước bóng lỏng |

- **Kiểm tra sau từng bước (24 bước):** `tsc` server 0 lỗi; `sim:batch` hash **GIỐNG HỆT** baseline; batch `--player-styles --styles mix,mix` 200/200 hash giống bản chụp trước khi tách. Cuối cùng: `node --test test/match-*.test.js` 447/447, test khác 73/73, `tsc` web 0 lỗi, `tsc --noUnusedLocals` không có lỗi mới ở module match, nạp barrel qua ts-node đủ 43/43 tên giá trị.
- **Còn lại:** không file nào quá 2 000 dòng (lớn nhất `match-pass.util.ts` 1 777). Vẫn còn hàm dài, chưa tách nhỏ (ngoài phạm vi 4.2): `resolveDebugShotAction` 780 dòng, `projectPlayers` 717, `resolveDebugPassingAction` 568, bước `resolveCarryTick` ~510. Vòng import chỉ-type có từ trước: `match-history.util` `import type` từ barrel; không ảnh hưởng runtime.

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

### 7.1 Đợt 1 (2026-12-16): việt vị + các vấn đề thấy trên UI — ✅

Công cụ mới: bộ vẽ vị trí cầu thủ từ snapshot ra PNG (dùng trong scratchpad) để kiểm tra bằng mắt đội hình, phạt góc, đá phạt.

| Vấn đề (người dùng báo) | Nguyên nhân tìm ra | Đã sửa |
|---|---|---|
| Việt vị không bao giờ có | Engine lặng lẽ đổi đường chuyền sang người đứng đúng luật; người chạy luôn căn thời điểm hoàn hảo | Giữ lựa chọn của AI và thổi việt vị; thêm sai số chạy sớm theo rủi ro và khả năng đọc tình huống. **~1 lần / trận** |
| Cầu thủ dính nhau, RB và RW chạy chung một đường | (a) 63 % thời gian người tấn công đi theo hệ mục tiêu thứ hai; (b) người hỗ trợ đứng ngang bóng lệch ra biên, nên đứng ngay cạnh tiền vệ cánh; (c) run timing dùng `pressure` bão hoà nên huỷ pha chạy | Giữ ý định qua frame (75 % thời gian có ý định AI); hỗ trợ chéo phía trong; khoảng cách tối thiểu 9.5; run timing dùng `closePressure`. Chung hành lang 31 % → 21 %, khoảng cách tới đồng đội gần nhất p25 6.4 → 8.1 |
| Chuyền lúc quá gần, lúc quá xa | Chuyền < 5 m chiếm 12–15 % | Phạt chuyền < 8 m khi không bị áp sát; giảm thưởng chuyển cánh. Trung vị 16 m, < 5 m còn 10 % |
| Sút quá khó vào, chưa theo góc sút | xG chưa theo góc nhìn khung thành; sai số ngắm không phụ thuộc góc; **47 % cú sút bị chặn chắc chắn**, tính hai lần với xG | xG theo góc nhìn cột dọc; sai số tăng khi sút xiên; chặn theo xác suất; P(bàn) neo theo P(trúng đích) × P(không bị chặn). Bàn / cú sút ≈ xG, **10.5 %** |
| Đội thua chưa dâng lên | Flow chỉ thúc từ phút ~70, không đổi số người vào vòng cấm | Khẩn cấp ≥ 0.18 ngay khi bị dẫn, tăng từ phút 40; `boxPresenceDelta` thêm người vào vòng cấm. Đội thua sút 1.97 so với 1.40 / 100 frame có bóng |
| Phạt góc / đá phạt kỳ lạ | Người ở lại phòng ngự bị kẹp lên vạch vôi; người kèm đứng sai phía; đá phạt xa luôn do người gần nhất đá nhanh; sút phạt 32 % vào lưới | Viết lại vai trò phạt góc; đá phạt dàn xếp từ < 55 m do chuyên gia đá; đá phạt tạt xếp như phạt góc; sút phạt ~6–11 %, có trúng hàng rào và đi chệch |

**Mốc 200 trận (baseline đã ghi lại):**

| Chỉ số | Cuối Phase 1 | **Sau đợt 1** | Mục tiêu |
|---|---|---|---|
| Bàn thắng / trận | 1.6 | **1.5** | 2.2 – 3.2 |
| Bàn / cú sút | 11.6 % | **10.5 %** ✅ | ~10 % |
| Việt vị / trận | 0 | **0.9** | 1 – 5 |
| Chuyền thành công | 83 % | **85 %** ✅ | 75 – 88 % |
| Phạm lỗi / thẻ vàng mỗi trận | 7.6 / 1.2 | 6.4 / 1.06 | (thang engine ~1/3) |
| Tỉ lệ hoà | 33.5 % | 35 % | 20 – 32 % |

### 7.2 Còn lại cho đợt sau

1. **Tạo cơ hội trong vòng cấm:** cầm bóng trong vòng cấm chỉ ~2 lần / trận và cú sút trung bình từ ~21 m. Cần chạy cắt mặt / chạy vào cột gần đúng lúc tạt, và tạt / cut-back nhiều hơn (hiện < 1 % đường chuyền).
2. **Độ rộng khi có bóng:** ~56 đv (≈ 38 m), thực tế 50–60 m. Tiền vệ cánh phía xa bóng nên giữ biên hoặc vào cột xa, hậu vệ cánh phía xa nên khép vào; hiện đôi khi cả hai dồn vào một half-space.
3. **Hai hệ mục tiêu:** khi hết ý định AI, movement (`getTacticalTarget`) vẫn điều khiển ~25 % thời gian. Nên dần đưa về một hệ duy nhất.
4. Thẻ đỏ còn hiếm (~0.02 / trận, thực tế ~0.1).

- Sau mỗi PR thuộc Phase 1–3, chạy batch sim, so với baseline và cập nhật baseline nếu thay đổi là có chủ ý.
- Theo dõi tác động của chiến thuật: với cùng hai đội, đổi từng tham số chiến thuật phải tạo khác biệt **đo được** về kiểm soát bóng, số cú sút và PPDA. Tham số nào không tạo khác biệt là tham số "chết" cần sửa.
- Theo dõi tác động của HLV: so tỉ lệ thắng của "HLV có can thiệp hợp lý" với "không can thiệp", bằng bot HLV đơn giản. Mục tiêu là can thiệp giúp được nhưng không quyết định tất cả (gợi ý: lệch tỉ lệ thắng +5 đến +15 %).
- Sau mỗi phase, cập nhật [logic.md](logic.md) cho khớp với code.

---

## Phase 8 – Đủ mọi tình huống, đúng với thực tế

> Đặc tả: [logic.md mục 25](logic.md#25-danh-mục-tình-huống--mọi-kết-cục). Mỗi bước dưới đây hiện thực một nhóm mã case. Quy tắc: **logic viết trước, code theo sau, kiểm tra trên UI thật** rồi mới tính là xong.

### 8.0 Những gì thấy khi xem trận trên UI (2026-12-16)

| Quan sát | Nguyên nhân trong code | Bước |
|---|---|---|
| Thủ môn đẩy bóng ra, chỉ một người chạy tới | `resolveLooseBallContest` chỉ xét người gần nhất, 1 đối thủ và 1 đồng đội; không giao việc đuổi bóng cho ai khác | 8.1 |
| Chuyền xa lệch, mọi người đợi người nhận chạy từ xa tới | Người nhận được chọn cố định; đội thủ bị hãm 58–72 % tốc độ khi bóng bay | 8.1 |
| Mọi pha bóng chỉ có "thành công" hoặc "bị cắt gọn" | Không có chạm bóng bật ra, khống chế lỗi, chuyền hỏng, cột dọc, phá bóng | 8.2 – 8.4 |
| Ném biên: 20 người dịch chuyển tức thời vào một góc | `getThrowInSetupTargets` xếp cả đội vào 5 vị trí, kèm `instantSetPiece` | 8.5 |
| Từng cặp áo đỏ – trắng chồng lên nhau khắp sân | Defensive AI kèm mọi đối thủ có điểm đe doạ ≥ 0.34, không giới hạn khu vực | 8.6 |
| Hậu vệ đứng quá sâu khi tấn công, lùi về chậm | Vị trí bám sơ đồ gốc; state HOLD_LINE là tốc độ đi bộ | 8.7 |

### 8.1 Cuộc đua tới bóng – B1–B10, P7 ✅

- Module mới `match-ball-race.util.ts`: tính thời gian tới bóng cho 22 người, giao việc B1–B6, phân định B7–B9.
- Dùng ở hai chỗ: `projectPlayers` (ai chạy, tốc độ nào) và `resolveLooseBallContest` (ai được bóng).
- Khi chuyền: nếu đồng đội khác tới sớm hơn ≥ 0.35 s thì người đó nhận bóng.
- **Nghiệm thu:** thủ môn đẩy bóng ra trước mặt thì ≥ 2 người mỗi đội chạy nước rút tới bóng; người sút luôn lao theo.
- **Kết quả:** đạt, có test. Người sút lao theo khi bóng bật ra trong 30 đv; xa hơn là việc của người khác.

### 8.2 Chuyền và nhận bóng – P2, P4, P5, P6, P10 🟡

- `match-pass-interception.util.ts`: mỗi pha cắt có thêm kết quả "giữ được" hoặc "bóng văng ra".
- Chuyền hỏng theo kỹ thuật, áp lực, cự ly. Khống chế lỗi theo lực bóng, người kèm, kỹ thuật.
- **Nghiệm thu:** tỉ lệ theo logic.md 25.12; chuyền thành công vẫn trong 76–86 %.
- **Kết quả:** đủ các kết cục. Chuyền thành công 86,9 % (200 trận), cao hơn mục tiêu gần 1 điểm.

### 8.3 Sút và thủ môn – S1, S4, S11–S19, T4, T6 🟡

- Chặn bóng có 3 hướng: bật ra, ra sau vạch (phạt góc), giữ được. Cột dọc / xà ngang. Hướng thủ môn đẩy theo cú sút, không theo số tick.
- Trống phía trước thì dẫn tiếp; bóng bật ra gần khung thành thì đá bồi một chạm.
- **Nghiệm thu:** bàn thắng / cú sút vẫn ~10 %; có bàn từ đá bồi; phạt góc tăng từ các pha chặn bóng.
- **Kết quả:** S1, S4, S11–S19 có trong trận. Bàn / cú sút 13,3 % (mục tiêu ~10 %). Phạt góc 1,26 → 2,21 mỗi trận. T4, T6 chưa làm.

### 8.4 Phá bóng và không chiến – C1–C13, A1–A5, G3–G5 🟡

- Lựa chọn `clear` trong utility AI, cộng phá một chạm (C2) và phá bằng đầu (A3, A4).
- **Nghiệm thu:** 4–12 lần phá mỗi đội mỗi trận; phá từ phạt góc thật sự đưa bóng ra xa.
- **Kết quả:** C1, C3, C5, C6, A3, A4, A6, G4, G5 có trong trận; khoảng 3 lần phá mỗi đội mỗi trận, vẫn dưới mục tiêu. Chưa có A1 ngoài phạt góc, A2, A5, G3.

### 8.5 Bóng chết không dịch chuyển tức thời – T1–T3 ✅

- Ném biên: 3–4 người gần nhất mỗi đội lại gần, số còn lại giữ đội hình.
- Bỏ dịch chuyển tức thời; thời gian chuẩn bị tính theo quãng chạy.
- Phát bóng ngắn hoặc dài.
- **Nghiệm thu:** không ai di chuyển > 12 đv trong một frame ném biên.
- **Kết quả:** module `match-restart.util.ts`. Tốc độ dàn xếp tối đa 16 đv/s (trước 196). Quanh chỗ ném biên tối đa 4 người mỗi đội (trước tới 7). Còn: ngay sau quả ném, cầu thủ tấn công vẫn hơi dồn lại; ném dài hiếm.

### 8.6 Phòng ngự khu vực – M10–M15 ✅

- Chỉ kèm người trong khu vực của mình và khi nguy hiểm. Hàng hậu vệ và hàng tiền vệ thành hàng ngang, dịch theo bóng. Tiền đạo không kèm trung vệ.
- **Nghiệm thu:** nhìn UI thấy rõ 2 hàng phòng ngự; ≤ 2 cặp dính nhau ngoài vùng bóng.
- **Kết quả:** trên UI thấy rõ hai hàng ngang; 1,0 cặp dính nhau mỗi frame.

### 8.7 Hậu vệ dâng và lùi – M5, X2 🟡

- ✅ Tuyến cuối bám theo bóng (cách 25–33 đv). ✅ Tiền đạo đối phương giữ đúng vạch việt vị. ✅ Chạy nước rút khi bị vượt qua.
- Còn: đo riêng X2 với hàng thủ mới.

### 8.8 Khoá lại ✅

- Test cho từng nhóm mã case. Batch 200 trận, ghi baseline mới. Quay lại UI và so trước / sau.
- Cập nhật trạng thái 🆕 / 🟡 → ✅ trong logic.md.

---

## Phase 9 – Triển khai bóng, tiền vệ, vòng cấm đông người

> Đặc tả: [logic.md mục 26](logic.md#26-triển-khai-bóng-tiền-vệ-và-vòng-cấm-đông-người). Làm cùng đợt với Phase 8, vì dùng chung mô hình cắt bóng.

### 9.1 Nhiệm vụ tiền vệ N6 / N8 / N10 – N20–N25

- Module mới `match-midfield.util.ts`: chia nhiệm vụ, điểm đứng theo Z1 / Z2 / Z3, tìm khoảng trống.
- `match-attacking-structure.util.ts` dùng nhiệm vụ này thay cho "ai gần bóng nhất thì hỗ trợ".
- Sửa hai lệnh chạy chỗ vô điều kiện trong `createAttackingIntentions`: "người thứ ba" (N23) và hậu vệ biên chồng biên (không áp dụng ở Z1).
- **Nghiệm thu:** tiền đạo / cánh có bóng thì ≥ 85 % có tiền vệ trong 17 m.

### 9.2 Phát động từ tuyến dưới – U1–U14, L1–L4

- Module mới `match-build-up.util.ts`: điểm cộng / trừ cho từng đường chuyền theo khu vực, độ an toàn của phương án ngắn, và điều kiện phất dài.
- **Nghiệm thu:** chuyền dài ở Z1 ≤ 14 %; lên bóng bằng phối hợp ≥ 2 lần so với phất dài.

### 9.3 Tiền đạo nhận bóng và chuyền về – H1–H6, V1–V4

- Trừ điểm chuyền ngược xa, ưu tiên nhả cho tiền vệ gần, che bóng chờ hỗ trợ.
- **Nghiệm thu:** ≤ 0.3 đường chuyền về hậu vệ xa > 25 m mỗi trận.

### 9.4 Vòng cấm đông người – K1–K7

- Đo mật độ và số người chắn; đông thì trả bóng ra rìa vòng cấm thay vì sút xa.
- **Nghiệm thu:** gần như không còn sút xa khi đông; số bàn thắng không giảm.

### 9.5 Bám tiền đạo khi hàng thủ dâng cao – X5–X9

- Khi có bóng: `RestDefense` bám ngang theo tiền đạo đối phương. Khi mất bóng: `match-defensive-ai.util.ts`.
- **Nghiệm thu:** lúc đối phương phất dài, hậu vệ gần nhất cách tiền đạo ≤ 5 đv (trung vị).

### 9.6 Phá hàng thủ đã vào vị trí – K8–K12 (logic.md 26.9) ✅

- Lý do: hàng thủ mới giữ cự ly tốt, số cú sút tụt từ 11,3 xuống khoảng 6–7 vì tấn công gần như không tạt và không chọc khe.
- Tạt vào điểm, chọc khe vào khoảng trống, tiền đạo bứt tốc sau lưng hàng thủ.
- **Nghiệm thu:** 10–15 cú sút, 1,2–1,9 bàn, 1–4 lần việt vị mỗi trận; hàng thủ không bị nới lỏng.

### 9.7 Kiểm tra ✅

- Test theo mã case, batch 200 trận, quay UI và so trước / sau.
- **Kết quả (2026-12-17):** 216 test qua. Baseline mới đã ghi. Bảng trước / sau ở logic.md 26.8.
- Đạt: phất dài sau khi giành bóng, chuyền dài ở Z1, lên bóng bằng phối hợp, sút xa khi vòng cấm đông, số cú sút và bàn thắng, việt vị.
- Chưa đạt: tiền vệ ở gần tiền đạo (60 %, mục tiêu 85 %); mất bóng lại sau khi giành ở Z1 (41 %, mục tiêu 38 %); chuyền về hậu vệ xa (0,33, mục tiêu 0,3).

---

## Phase 10 – Tiền vệ theo vị trí, hỗ trợ tiền đạo

> Đặc tả: [logic.md mục 27](logic.md#27-tiền-vệ-theo-vị-trí-dm-cm-am).

### 10.1 Batch sim có DM / AM

- `sim-roster.ts`: mỗi đội một kiểu tuyến giữa (toàn CM; một DM; một AM; DM và AM), đặt qua `savedPosition`. AM đứng cao hơn ô mặc định, DM thấp hơn.
- **Nghiệm thu:** mỗi vị trí xuất hiện ở ≥ 1/3 số trận.

### 10.2 Hỗ trợ tiền đạo – N44–N48

- Khung chuyền / dẫn / sút áp mức khẩn cấp cho đồng đội. Giữ vai N8, chuyền rồi đi. Điểm đứng N10 cho AM.
- **Nghiệm thu:** ≥ 85 % tiền đạo / cánh có bóng có tiền vệ trong 17 m.

### 10.3 Xu hướng khi có bóng – R1–R9

- Điểm cộng / trừ theo vị trí trong `scoreOption` (`match-attacking-ai.util.ts`).

### 10.4 Xu hướng không bóng – R10–R14

- Chọn người vào vòng cấm và chạy sau lưng hàng thủ theo trọng số (`match-attacking-runs.util.ts`). Điểm đứng N10.

### 10.5 Xu hướng phòng ngự – R15–R20

- `match-defensive-ai.util.ts`: phân biệt AM với CM, chọn người áp sát, tắc bóng, chắn đường chuyền, phản pressing, lùi về.

### 10.6 Kiểm tra

- Test theo mã case, batch 200 trận, bảng 27.4 theo vị trí, quay UI.

---

## Phase 11 – Đổi chỉ số: finish, heading, lowPass, loftedPass

> Đặc tả: [logic.md 5.0](logic.md#50-đổi-chỉ-số-chuyền-và-dứt-điểm-2026-12-17).

### 11.1 Server, dữ liệu, UI

- Entity: thuộc tính `finish` / `lowPass` / `loftedPass` trên cột cũ, cột mới `heading`. Mọi service (player, gacha, daily login, training, match) đọc tên mới; `heading` trống thì suy ra từ finish, balance, height.
- Dữ liệu seed (`league.json`, `special_player.json`, `migrate.js`): đổi tên trường, thêm heading.
- Web: kiểu dữ liệu, thẻ cầu thủ, trang chi tiết, trang admin, điểm đội hình.

### 11.2 Engine và batch sim

- Mọi chỗ dùng `shoot` / `pass` / `longPass` chuyển sang chỉ số đúng nghĩa (bảng 5.0). Không chiến dùng `heading`.
- `sim-roster`: chỉ số theo vị trí (CB, ST đánh đầu tốt; W, CAM chuyền sệt và dứt điểm…).
- Test đổi theo.

### 11.3 Đổi tên cột DB (sau, khi tắt server)

- Migration đổi `shoot` → `finish`, `pass` → `low_pass`, `long_pass` → `lofted_pass`, rồi mới đổi tên cột trong entity. Phải chạy khi server đang tắt, vì server tự `synchronize` lúc khởi động.

### 11.4 Kiểm tra

- tsc server + web, toàn bộ test, batch 200 trận (so với baseline), xem UI thẻ cầu thủ và trang chi tiết.

## Phase 12 – Chuyền rồi chạy chỗ

> Đặc tả: [logic.md 26.10](logic.md#2610-chuyền-rồi-chạy-chỗ-không-chuyền-qua-lại-tại-chỗ).

- `match-pass-and-move.util.ts`: chọn điểm chạy mới cho người vừa chuyền (PM1, PM2).
- `createAttackingIntentions`: gắn ý định chạy chỗ cho người chuyền, không để lịch chạy (run timing) ghi đè; giữ ý định đó qua các nhịp người nhận còn cầm bóng (PM6).
- Chấm điểm đường chuyền: trừ khi trả lại cho người còn đứng chỗ cũ và khi trả lại lần thứ hai liên tiếp (PM3–PM5).
- Đo: chuỗi A→B→A→B, trả lại cho người đứng yên, tổng đường chuyền, mất bóng (mỗi 100 đường chuyền); test đơn vị cho bộ chọn điểm.
- Trạng thái: ✅ (2026-12-17). Mọi luật là tỉ lệ / điểm có trọng số; nhãn quan, thể lực, tăng tốc chỉnh độ chuẩn. Phối hợp tam giác không còn cộng điểm cho đường trả thẳng về người khởi đầu (PM7). Kết quả trong logic.md 26.10.

## Phase 13 – Còi đá phạt, sút trượt, đối mặt thủ môn

> Đặc tả: logic.md 25.9 T9–T11, 25.19, 25.20.

- T9–T11: khung chuẩn bị mang `restartHoldMs`; web cho cầu thủ tới vị trí rồi đứng yên, còi dừng trận + bảng thông báo khi phạm lỗi / việt vị / đá phạt / phạt góc / penalty, còi bắt đầu lại 0.7 s trước cú đá.
- 25.19: cú sút trượt luôn bay qua đường biên ngang (`carryMissBehindGoalLine`), nhãn "vọt xà ngang" khi điểm rơi giữa hai cột.
- 25.20: xG cơ hội rõ ràng (`CLEAR_CHANCE_BALANCE`), so người sút với thủ môn trên cùng thang (`shooterQualityWeight`).
- T12: chạy lấy đà (`getRunUpSpot`, `getRunUpMs`, `withTakerRunUp`, `highlight.runUpMs`; web `withRestartRunUp`).
- 25.19 M6: bàn thắng nằm trong lưới (`placeGoalInNet`).
- 25.28: tốc độ dẫn bóng = nước rút × (0,80 + 0,12 × rê bóng/100) (`MOVEMENT.carrySpeedShare*`).
- Đo: vị trí bóng sau cú sút trượt, tỉ lệ vào 1v1 theo cự ly, số bàn mỗi trận; batch 200 trận.

## Phase 14 – Skill rê bóng vượt qua người

> Đặc tả: logic.md 8.3, mục "skill rê bóng phải vượt qua người" (DS1–DS8). Mọi kết quả là tỉ lệ theo chỉ số.

- match-skills.util.ts: `getSkillTakeOnChance` (DS1), `getSkillDribbleEase` (DS8), `getSkillDribbleCleanness` + `resolveSkillDribbleMove` + `buildSkillDribbleTrajectory` (DS2, DS3, DS7), `getBeatenDefenderTurnSlowChance` / `getBeatenDefenderLungeMeters` (DS5), `getSkillDribbleEvadeChance` (DS6).
- Engine: khung skill chỉ khi rê thành công (DS1); người cầm bóng đứng đúng điểm đến (`exact` trong mục tiêu của khung, DS4); hậu vệ bị qua nhoài người rồi có thể mất thêm một khung quay người (DS5); người áp sát khác tắc theo tỉ lệ (DS6).
- Web: trong khung skill rê bóng, người cầm bóng chạy theo đường cong của bóng (DS4).
- Đo: vị trí người cầm bóng so với hậu vệ, giữ bóng / mất bóng 2 khung sau, hậu vệ tắc lại (mỗi lần dùng skill); test đơn vị.

## Phase 15 – Tiền đạo giữ tuyến việt vị, hồ sơ Loki

> Đặc tả: logic.md 25.26 (V1–V5, L1–L5).

- `projectPlayers`: mục tiêu từ ý định chạy chỗ và lịch chạy cũng qua kiểm tra việt vị (`applyOnsideDiscipline`); đọc tuyến là xác suất theo attackAwareness / vision và độ hăng (V2), đọc sai thì chỉ lố 1–3 m (V3).
- AI tấn công: `shootBias`, `comboBias`, `assistBias` vào tính cách người cầm bóng; xu hướng cá nhân cộng sau trần mềm (`getPersonalTasteTerm`).
- Hồ sơ Loki: comboBias 1,5, assistBias 0,6.
- Đo: vị trí việt vị của Loki / tiền đạo khác, cú sút mỗi lần chạm bóng, tỉ lệ 1-2, chuyền cho đồng đội sút; `test/match-loki-profile.test.js`.

## Phase 16 – Nhận thức tấn công / phòng ngự

> Đặc tả: logic.md 5.0, 25.27 (AA1–AA5, DA1–DA5).

- Dữ liệu: cột `attack_awareness`, `defense_awareness` (cho phép trống), `resolveAttackAwareness` / `resolveDefenseAwareness` (player-stats.util.ts), migration 1787577600000 (Loki, Isagi = 99), migrate.js + JSON seed, thẻ cầu thủ hiện chỉ số thật.
- Tấn công: anticipation / offTheBall, chạy lố lúc ra chân, đọc tuyến V2, đọc khoảng trống (AA2), chạy chỗ sau khi chuyền (AA3), quay về khi lỡ việt vị (AA5).
- Phòng ngự: chỉ số AI phòng ngự (DA1), thứ tự kèm người theo mức nguy hiểm đọc được (DA2), thấy pha chạy chỗ (DA3), tắc / xoạc (25.22 TF9).
- Đo: A/B cùng trận nhận thức 55 so với 95; `test/match-awareness.test.js`.

## Phase 17 – Tranh chấp bóng bổng, độ chính xác chuyền bổng

> Đặc tả: logic.md 25.21 (AD1–AD11, LP1–LP6).

- `match-aerial-duel.util.ts`: ai kịp tới, có tranh chấp, ai thắng, kết quả, phạm lỗi (lấy mẫu) và ước lượng cho AI.
- `match-lofted-pass.util.ts`: điểm rơi lệch, nhắm vào trong sân, khống chế bóng đang rơi, ước lượng cho AI.
- Engine: chuyền bổng (kể cả phát bóng, ném biên) giải quyết ở điểm rơi thật; phòng ngự thắng ra khung cắt bóng, tấn công thắng và phạm lỗi chơi ở khung nhận bóng; chỉ người đang ở điểm rơi mới thắng được.
- AI: ước lượng chuyền bổng dùng đúng hai mô hình trên.
- Đo: tranh chấp, tấn công thắng, phạm lỗi, thành công theo độ dài, chạm hỏng, bóng kéo ngược; `test/match-aerial-duel.test.js`.

---

## Phase 18 – EXP cầu thủ, lên cấp, tự tăng chỉ số

> Đặc tả: logic.md 5.8.

- `player-progress.util.ts`: đường cong cấp (L1–L3), EXP mỗi trận (X1–X7), trọng số OVR theo vị trí, kế hoạch tăng chỉ số và rải điểm khi lên cấp (G1–G6).
- DB: `user_players.level`, `user_players.stat_growth` (JSON), bảng `match_exp_awards` (khoá duy nhất trận + lượt đá + cầu thủ). Migration `1787664000000-AddPlayerProgress` (chưa chạy).
- `match.service`: cộng EXP khi hết trận (chỉ đội người chơi), gửi kết quả trong gói `MATCH_COMPLETED`; `buildTeamRoster` cộng tăng trưởng vào chỉ số.
- `player.service`: thẻ có cấp, EXP trong cấp, EXP cần, tăng trưởng từng chỉ số.
- Web: thanh EXP và "+N" trên hồ sơ cầu thủ, OVR ở trang CLB theo vị trí, danh sách EXP / lên cấp ở màn kết quả trận.
- Test: đường cong, +10 OVR ở cấp 30 cho mọi vị trí, trần 99, cộng một lần, phân bố tăng trưởng.

## Phase 19 – Bốn cầu thủ đặc biệt mới và ba skill mới

> Đặc tả: logic.md 8.5 (IG1–IG6, TT-CB, AC1–AC5, TV1–TV5).

- Enum skill thêm 7 Iron Grip, 8 Arc Cross, 9 Crescent Shot (chỉ nối thêm, không đổi số cũ). Migration `1787750400000-AddSpecialPlayerSkills` mở rộng ENUM của `player_skills` / `user_player_skills` (đã chạy).
- `match-skills.util.ts`: metadata, pha "save" / "cross", các hằng và hàm IG / AC / TV.
- Engine: Iron Grip ở lúc quyết định bàn thắng của cú sút; Arc Cross ở điểm rơi bóng bổng (`spreadShare`) và tranh chấp trên không (`attackBonus`); Crescent Shot ở bộ giải cú sút (góc xa, sai số, thủ môn, quỹ đạo chữ D); xu hướng `cutInsideBias`, `crossBias`.
- Dữ liệu: 4 cầu thủ trong `special_player.json` + hồ sơ AI; `migrate.js` biết 3 skill mới. Cần chạy seed (`npm run migrate`) để đưa vào DB.
- Web: tên, icon, mã IG / AC / CS, thời gian charge, vệt bóng, aura (Iron Grip hiện ở thủ môn).
- Test `match-special-skills.test.js`; đo bằng script gắn 4 cầu thủ vào đội giả lập.
- Còn mở: Arc Cross ít nổ vì hậu vệ biên hiếm khi có bóng ở vùng tạt (việc chiến thuật riêng); chưa thêm 3 skill mới vào đội hình giả lập của batch (`ROLE_SKILLS`) để không đổi baseline khi đang cân chỉnh.

## Phase 20 – Shop và thẻ huấn luyện

> Đặc tả: logic.md 5.9 (SH1–SH6).

- `shop.catalogue.ts`: 3 thẻ huấn luyện (Đồng +100 / Bạc +300 / Vàng +1 000 EXP), giá theo ngân sách đội.
- DB: `user_items` (khoá duy nhất người chơi + mã món), `shop_purchases`, `item_uses` (khoá duy nhất người chơi + mã yêu cầu). Mã món là chuỗi, không ENUM. Migration `1787836800000-AddShop` (chưa chạy).
- `player-progress.util.ts`: `applyExpGain` dùng chung cho EXP sau trận và thẻ huấn luyện.
- API `api/v1/shop`: danh mục, kho đồ, mua, dùng thẻ (transaction, UPDATE có điều kiện, mã yêu cầu chống lặp).
- Web: trang Shop trong menu, bảng chọn cầu thủ khi dùng thẻ, khối "Dùng thẻ huấn luyện" ở hồ sơ cầu thủ.
- Test: mua (trừ tiền, không đủ tiền, bấm lặp), dùng (lên cấp và tăng chỉ số như sau trận, cấp 30, trừ thẻ, cầu thủ của người khác).

## Phase 21 – Phễu tấn công: chạy vào vòng cấm và chọc khe

> Đặc tả: logic.md 25.30 (FN1–FN4).

- `match-attacking-runs.util.ts`: `FUNNEL_BALANCE`; FN1 (tạt bóng bay qua đầu: người chạy có điểm trong vòng cấm không bỏ chạy, chất lượng đường bóng tối thiểu); FN2b (chuyền được nếu đường bóng vào khoảng trống sau tuyến thông).
- `match-attacking-ai.util.ts`: FN2 `isRunTriggeredByPass` + `getRunTriggerReadChance` (đường chọc khe là tín hiệu chạy cho người chờ ở tuyến, theo xác suất đọc kịp); FN4 `deconflictIntentTargets` thử các điểm lệch hai bên tính từ điểm mong muốn.
- Test: `test/match-attacking-funnel.test.js`.
- Đo: phễu theo lượt cầm bóng, phương án AI ở 1/3 cuối, batch 200 trận A/B; test tỉ lệ và chiều tác động của chỉ số.

## Phase 22 – Một cầu thủ một phiên bản trong đội hình

> Đặc tả: logic.md 6.5 (S0–S5).

- `players.identity_key` (VARCHAR, NULL = suy từ tên) + migration `1787923200000-AddPlayerIdentityKey` (thêm cột nếu thiếu, điền từ tên); seed (`migrate.js`) ghi `identityKey` từ JSON hoặc suy ra.
- `player-identity.util.ts`: `deriveIdentityKey`, `resolveIdentityKey`, `partitionSquadByIdentity`, `findDuplicateIdentities`.
- Server: lưu đội hình từ chối hai phiên bản (`team.service`); `selectLineup` bỏ phiên bản thứ hai khi vào trận; EXP không cho người ở hàng chờ; thẻ cầu thủ có `identityKey`.
- Web (`lib/squadIdentity.ts`): trang Chiến thuật và Câu lạc bộ chặn chọn phiên bản thứ hai, tự xếp bỏ qua, hiện "Hàng chờ".
- Test: suy danh tính, lưu bị từ chối, tự xếp, chọn đội hình khi vào trận với đội hình cũ lỗi.

## Phase 23 – Chọc khe, chọc khe bổng, bóng bổng dẫn người chạy

> Đặc tả: logic.md 25.31 (TB1–TB4).

- `match-attacking-ai.util.ts`: kiểu chuyền `lob` cho AI; `LOB_THROUGH_BALANCE`, `getLobSeenChance`, `isLobOverTheTopOn` (TB2); điểm đích lob = khoảng trống sau tuyến; `predictLoftedReceiverPosition` (TB1); định giá lob (làn = cuộc đua, phá tuyến, tạo cơ hội, sai số thực hiện, `recoveryShare`).
- `match-chance-creation.util.ts`: `getThroughTarget({ lofted })` dùng thời gian bay BF10, không tính cắt bóng dưới đất.
- `match-attacking-runs.util.ts`: TB2b (`loftsInBehind`, `FUNNEL_BALANCE.loftedReleaseGap`).
- `match-simulation.util.ts`: lob đi với ý đồ "through" (người nhận chạy vào khoảng trống); nhãn TB4 (`isBehindLastDefender`).
- Test: `test/match-through-balls.test.js`; `match-loki-profile` chỉ tính việt vị lúc đồng đội cầm bóng; `match-rebound` kiểm tra tỉ lệ tranh bóng bật ra.

## Phase 24 – Áp sát người dẫn bóng: chạy chặn đường

> Đặc tả: logic.md 25.32 (PA1–PA6).

- `match-defensive-ai.util.ts`: `carrierRun` (hướng bóng đi trong nhịp, PA1), `PRESS_LEAD_BALANCE`, `getPressInterceptPoint` (PA2–PA4); `getPressTarget` nhắm điểm chặn thay vì vị trí + vận tốc × 0,55 s.
- `match-tackle.util.ts`: `CONTAINMENT_LEAD_BALANCE`, điểm chắn của pha tiếp cận để tắc dẫn trước theo nhận thức và lùi 1 đơn vị về phía khung thành (PA5).
- Test: `test/match-press-lead.test.js`. Đo: góc chạy so với điểm đánh chặn, tỉ lệ ở phía sau tiền đạo, áp sát trong 2 m, giành bóng.

## Phase 25 – Tiền đạo cánh: tạt có chủ đích, thủ môn và góc hẹp

> Đặc tả: logic.md 25.33 (WG1–WG6).

- `match-keeper-claim.util.ts` (mới): `KEEPER_CLAIM_BALANCE`, `KEEPER_SWEEP_BALANCE`, `getKeeperAerialClaimChance` (A6 / G4), `estimateKeeperSweepChance` (G5 + WG5), dùng chung cho engine và AI.
- `match-simulation.util.ts`: `resolveKeeperAerialClaim` dùng công thức chung (không đổi số); WG5 trong `resolveKeeperPassIntervention` (bóng bổng người nhận tới trước khi rơi thì không còn là thủ môn quét).
- `match-attacking-ai.util.ts`: `WING_PLAY_BALANCE`; WG1 `keepOutOfKeeperZone`; WG2 `estimateKeeperRisk` trong khả năng thành công; WG3 `getEarlyCrossPenalty` (luật đội); WG6 `getTightAngleShotPenalty` (sau trần mềm).
- Test: `test/match-wing-play.test.js`. Đo: `wide.js` (bóng bổng từ biên theo vùng, ai lấy, dẫn vào trong, góc hẹp, chuyền ngược) và batch 200 trận A/B.
- Còn mở: tấn công khoảng trống sau lưng hậu vệ biên để xuống biên ngang (WG3 chưa đủ).

## Phase 26 – Các vấn đề trong issue.md (2026-12-18)

> Nguồn: `issue.md`. Mỗi việc làm theo quy trình cũ: đo để xác nhận nguyên nhân → ghi luật vào logic.md (mục 25 mới) → code → test → đo lại (A/B cùng bản mã). Mọi luật là tỉ lệ theo chỉ số (logic.md 0.2). Nguyên nhân ghi dưới đây là **dự đoán**, phải đo trước khi sửa.

| # | Vấn đề (issue.md) | Nguyên nhân dự đoán | Hướng sửa | Đo / mục tiêu |
|---|---|---|---|---|
| 1 | Lấy bóng ở phần sân nhà chỉ phất bổng lên tiền đạo, tuyến giữa và tiền đạo ít phối hợp | Lúc vừa đoạt bóng, AI chấm điểm cao cho bóng dài (luật chuyển trạng thái, tính trực diện); tiền vệ không kịp tạo điểm nhận gần; luật bóng dài (26.4) chỉ so với chuyền ngắn khi có người trống | Khi đoạt bóng ở sân nhà: tiền vệ (connector, CAM giữa các tuyến) chủ động tạo điểm nhận; AI ưu tiên đưa bóng qua tuyến giữa bằng phối hợp; bóng dài chỉ khi phản công thật sự có lợi (sau lưng hàng thủ trống, tiền đạo một đối một) hoặc không có điểm nhận | Tỉ lệ bóng dài trong các lượt cầm bóng bắt đầu ở sân nhà; tỉ lệ lên tới 1/3 giữa và 1/3 cuối bằng phối hợp; giữ bóng; cú sút / lượt cầm bóng |
| 2 | Skill sút bị dùng ngay khi có thể, phí sức mạnh | Luật SK1 (8.2) "đầy thanh là dùng ngay" áp cho cả cú sút cơ hội thấp | Skill sút chỉ dùng khi khả năng vào **có skill** đủ cao (ngưỡng theo khoảng cách, góc, hậu vệ che) và tình huống phù hợp; chưa đủ thì giữ thanh nộ chờ cơ hội. Vẫn giữ 2–3 lần / trận nhờ thanh nạp lại. Kiểm tra lại phần đã làm dở (tăng tỉ lệ vào skill sút, Mắt Chim Ưng chuyền cho người có thế sút đẹp nhất) | Số lần dùng / trận / người (2–3); tỉ lệ vào mỗi cú sút skill (mục tiêu 35–45 %); xG lúc dùng skill |
| 3 | Cầu thủ di chuyển quá chậm khi tham gia tấn công / phòng ngự | Nhiều trạng thái di chuyển dùng tốc độ "chạy bộ"; chỉ một số trường hợp được chạy nước rút (movementUrgency) | Cầu thủ đang tham gia pha bóng (chạy chỗ nhận bóng, băng vào vòng cấm, hỗ trợ, áp sát, lùi về) chạy ở tốc độ cao; người ở xa pha bóng thì chạy vừa; tốc độ theo speed / acceleration / thể lực / workRate | Phân bố tốc độ tiền vệ, tiền đạo khi đội tấn công ở 1/3 cuối và khi phòng ngự; thời gian tới điểm hỗ trợ; thể lực cuối trận |
| 4 | Bug: bóng lăn tới một chỗ rồi bị giật ngược về phía cầu thủ lao vào lấy | Khung nhận bóng gắn bóng vào chân người nhận khi người đó còn đứng sau điểm bóng tới (BF5 đã giảm với bóng bổng, còn ở bóng sệt) | Bóng luôn "sống": không bao giờ chạy ngược hướng của chính nó nếu không có người chạm; người nhận phải tới chỗ bóng (hoặc bóng lăn tiếp tới anh ta theo đúng hướng); web không nội suy bóng lùi | Tỉ lệ khung có bóng lùi > 1 m so với hướng đang lăn; đo cả bóng sệt và bóng bổng |
| 5 | Phía trước trống vẫn chọn chuyền thay vì dẫn bóng lên | Điểm của phương án dẫn bóng không tăng đủ theo khoảng trống phía trước | Điểm dẫn bóng tăng theo khoảng trống phía trước (hành lang không có hậu vệ), mức tiến lên và người chạy kèm; chuyền chỉ thắng khi thật sự tốt hơn | Số lần dẫn bóng vào khoảng trống / trận; mét tiến lên mỗi lượt cầm bóng; mất bóng khi dẫn |
| 6 | Tấn công biên: ít tiền vệ trung tâm (CM) tới gần để nhận bóng và phối hợp | Nhiệm vụ tiền vệ (connector) không dạt sang phía bóng khi bóng ở biên | Khi bóng ở biên: một CM dạt sang hành lang trong cùng phía, cách người cầm bóng 10–15 m (điểm nhận bên trong và bật tường), người thứ hai giữ thăng bằng; theo nhận thức tấn công | Số CM trong 15 m của người cầm bóng ở biên; số lần phối hợp ở biên; tạt và chuyền ngược |
| 7 | Ít rê bóng qua người 1 đối 1, luôn chuyền (chỉ Loki có skill mới rê) | Điểm phương án rê bóng thấp, rủi ro mất bóng bị trừ nặng | Điểm rê bóng tăng theo chênh lệch rê bóng / tốc độ với hậu vệ, khoảng trống sau lưng hậu vệ, đà lao vào của hậu vệ (áp sát mạnh thì dễ vượt hơn), vùng sân (1/3 cuối rủi ro chấp nhận được) | Số pha rê qua người / đội / trận và tỉ lệ thành công (~45–55 %); ai rê (theo chỉ số) |
| 8 | Sút hoặc chuyền bổng: thủ môn phá bóng khi trên UI bóng chưa chạm tới thủ môn | Điểm chạm (savePoint / điểm thủ môn bắt, đấm) và vị trí, thời điểm động tác của thủ môn không khớp với đường bóng vẽ trên web | Điểm chạm = vị trí tay thủ môn đúng lúc bóng tới; đường bóng tới điểm chạm đúng lúc thủ môn tới đó; bóng bật ra chỉ sau điểm chạm | Khoảng cách bóng – thủ môn tại thời điểm bật ra trên web (mục tiêu ≤ 1 m) |

**Chia nhóm để chạy song song không giẫm nhau:**

| Nhóm | Vấn đề | Vùng code chính |
|---|---|---|
| A – Lối chơi tập thể | 1, 6 | nhiệm vụ tiền vệ (`match-midfield.util.ts`), cấu trúc tấn công, luật triển khai 26, chọn bóng dài |
| B – Người cầm bóng | 5, 7 | chấm điểm dẫn bóng / rê bóng trong `match-attacking-ai.util.ts` |
| C – Tốc độ và skill | 3, 2 | tốc độ di chuyển (`match-movement.util.ts`, mức khẩn trương), luật dùng skill (8.2 SK1) |
| D – Hiển thị bóng | 4, 8 | khung nhận bóng, điểm chạm thủ môn (engine) và nội suy bóng trên web |

Còn mở từ trước (chưa nằm trong issue.md): tiền đạo cánh dẫn xuống biên ngang rồi tạt / chuyền ngược (Phase 25).

**Kết quả (2026-12-18):**

| # | Trạng thái | Chi tiết |
|---|---|---|
| 1 | 🟡 một phần | logic.md 25.34 BU1–BU2. Bóng dài từ sân nhà 30 → 27 % (mục tiêu ≤ 24 %); lên 1/3 cuối bằng phối hợp 22 → 25 %, bằng bóng dài 22 → 18 %. Còn mở: mẫu phối hợp tuyến giữa sau đường chuyền ngắn đầu tiên (người thứ ba) |
| 2 | ✅ | logic.md 8.2 SK9–SK12, EE3+, EE8–EE10. Skill sút chỉ dùng khi khả năng vào có skill ≥ 0,25; Thunder (Loki) vào 41 %, Crescent (Caio) 34 %, Kaiser (Isagi) 33 %; Mắt Chim Ưng tới người sút một chạm tốt nhất, 18/22 sút một chạm. Kaiser / Crescent dưới 2 lần / trận vì cơ hội đủ tốt chỉ ~1 lần |
| 3 | ✅ | logic.md 25.36 MS1–MS7. Người chạy chỗ p50 3,2 → 4,4 m/s; áp sát 2,9 → 3,9; người ở xa giữ nguyên; thể lực cuối trận không đổi |
| 4 | ✅ | logic.md 25.37 LB1–LB4. Bóng giật lùi khi nhận chuyền sệt 22 % → 0,1 %; bóng tự do 16 % → 0 % |
| 5 | ✅ | logic.md 25.35 DR1. Phía trước trống: dẫn bóng 65 → 70 % (giữa sân), 58 → 64 % (1/3 cuối) |
| 6 | 🟡 | logic.md 25.34 WS1–WS2. CM trong 15 m khi bóng ở biên 32 → 43 % (mục tiêu 50 %); tạt 1,7 → 2,75 / trận |
| 7 | 🟡 | logic.md 25.35 DR2–DR6. Pha rê / đội / trận 3,75 → 6,3, thành công 44 → 51 %. Rê 1 đối 1 ở 1/3 cuối 17 % (mục tiêu 25–35 %): cần chỉnh điểm chuyền ở 1/3 cuối |
| 8 | ✅ | logic.md 25.37 LB5–LB7. Bóng – thủ môn lúc chạm: đẩy ra 3,7 → 1,0 m, bắt dính 2,45 → 0,58 m, đấm 4,6 → 0,5 m |

Batch 200 trận sau khi gộp (baseline mới): 2,33 bàn / trận (đạt 2,2–3,2), 5,7 cú sút / đội, trúng đích 0,545, chuyền thành công 0,80, tỉ lệ hoà 0,29 (đạt), phạm lỗi 6,0, thẻ vàng 1,3. 411/411 test trận đấu pass, tsc server và web sạch.

### 26.B Dẫn bóng vào khoảng trống, rê qua người 1 đối 1 (issue 5, 7) – logic.md 25.35

- `match-attacking-ai.util.ts`: `TAKE_ON_AI_BALANCE`; `hasOpenSpaceAhead`, `getOpenSpaceCarryBonus`, `getOpenSpaceSidePassPenalty` (DR1, trong `scoreTeamRules`, mã "DR1"); `createDribbleOption`: điểm đích sau lưng hậu vệ (DR2, `goesPast`), đà lao vào và người bọc (DR3, `getDefenderRushShare`, `isDefenderCovered`), `isOneVOne`; điểm rê 1 đối 1 và áp lực theo độ giỏi rê trong `scoreOption` (DR4).
- `match-simulation.util.ts`: `TAKE_ON_PAST_RUN_UNITS`, tham số `takeOnTarget` của `getTacklePlayerTargets` (DR5); `uncontestedTakeOnTargets` trong khung rê bóng thường (DR6).
- Test: `test/match-take-on.test.js` (5).
- Đo: `takeon.js` (tình huống trước mặt trống / 1 đối 1, đường đi của pha rê), `side.js` (theo đội chủ / khách), batch 200 trận A/B bật / tắt.
- Còn mở: rê 1 đối 1 ở 1/3 cuối (17 %, cần xem lại cách chấm chuyền ở đó cùng nhóm A); pha rê chọn khi hậu vệ còn xa (> 6 đơn vị) chưa thành tranh chấp ngay.

### 26.C2 Tốc độ khi tham gia pha bóng (issue 3) – logic.md 25.36

- `match-movement.util.ts`: `InvolvedPace`, trường `involvedPace` trên cầu thủ; MOVEMENT `involvedDriveShare`, `involvedArrivalRadius`, `involvedArrivalMomentum`, `involvedStaminaBase/Share`, `involvedTurnSmoothing`; `getPlayerMaxSpeed` (MS2, MS7a), `updatePlayerMovement` (MS3, MS7b–c).
- `match-simulation.util.ts`: `INVOLVED_PACE_BALANCE`, `getInvolvedPace` (MS1–MS2), gán `involvedPace` trong `projectPlayers` sau mức khẩn trương.
- Test: `test/match-involved-pace.test.js` (6). Sửa test do hành vi đổi: `match-restart` T1 (chỉ kiểm tra chen người ở khung chuẩn bị và quả ném gọn), `match-ball-flight` BF7 (kiểm tra mọi khung sau một bóng còn đà).
- Đo: `speed26.js` (tốc độ theo vai trò / tình huống), batch 200 trận A/B bật / tắt.
- Làm lại (phản hồi "nhanh bất thường và liên tục quá"): nước rút theo đợt có hồi sức, trạng thái `sprintBurst` mang qua nhịp (`MatchRenderPlayer`, `PositionState`, `extractPositionState`); `getInvolvedPace` trả `{ pace, burst }`; người hỗ trợ gần bóng chỉ "drive" khi đích xa; giữ 30 % đà khi tới đích chỉ cho người đang nước rút. Tiền vệ cường độ cao 27,7 % → 16,9 % (tắt MS 12,0 %), ≥ 3 người một đội cùng chạy nhanh 33,7 % → 14,5 %. Test `match-involved-pace` (8); `match-rebound` "shooter follows in" bỏ qua cả khi đồng đội chơi ngay bóng bật ra.
- Bản 3 (2026-12-22, Phase 37): bỏ nước rút theo đợt, chỉ còn một dáng chạy nhanh; `sprintBurst` → cờ `fastRun`, `getInvolvedPace` trả `{ pace: "fast" | null, running }`, MOVEMENT `fastRunShare` / `fastRunArrivalRadius` thay `involvedDriveShare` / `involvedArrivalRadius` / `involvedArrivalMomentum` / `involvedDriveArrivalRadius`.

## Phase 27 – Du đấu giao hữu theo quốc gia

> Đặc tả: logic.md 1.7 (T1–T8).

- DB (migration `1788009600000-AddGameModes`, chưa chạy, không đổi ENUM nào): `campains.mode` (varchar, mặc định `normal`), `campains.country_id`, `campains.chapter_key`; `campain_matches.stage_key`; bảng mới `generated_teams` (`key` duy nhất, `team_id`, `kind`, `country_id`, `strength`, `seed`, `spec` JSON).
- `campain/tour.config.ts`: 8 quốc gia, số đội, công thức sức mạnh và thưởng (T4, T6), tên đội / cầu thủ theo quốc gia.
- `campain/generated-team.util.ts`: sinh đối thủ cố định từ `createSimTeam` (T5), id cầu thủ dành riêng.
- `campain.service.ts` / controller: `GET /campains/team/:teamId/tour`, `POST /campains/team/:teamId/tour/:countryId` (tạo đội đối thủ và các màn khi mở nước, idempotent).
- `match.service.ts`: `buildKickoffLineups` sinh đội hình cho đội tự sinh; hoàn thành nước cuối cùng → thưởng thêm + thẻ (T6) trong cùng giao dịch với tiến độ.
- Web: `components/modes/TourPopup.tsx` thay `CampaignPopup` trên Club hub (danh sách nước → đội → `TacticsPopup`).
- Test: `test/game-modes.test.js` (sinh đội cố định, sức mạnh tăng dần, mở khoá, thưởng một lần).

## Phase 28 – Chế độ Story

> Đặc tả: logic.md 1.8 (S1–S9).

- `campain/story.parser.ts`: đọc định dạng `story.md` (S3), báo lỗi từng màn; `story.objective.ts`: kiểm tra mục tiêu (S5); `story.catalogue.ts`: nạp file (theo thời gian sửa), dùng `story.sample.md` khi `story.md` trống.
- `campain.service.ts` / controller: `GET /campains/team/:teamId/story`, `POST /campains/team/:teamId/story/:chapterKey`.
- `match.service.ts`: màn Story qua khi đạt mục tiêu (thay "thắng"), thưởng tiền + thẻ (S7).
- Web: `components/modes/StoryPopup.tsx` (chương → màn, văn bản mở đầu / thắng / thua, mục tiêu, thưởng, đá lại); nút "Story" trên Club hub.
- Test: parser (đúng / sai định dạng), mục tiêu, tiến độ.

## Phase 29 – Story kiểu visual novel và ngôi sao đối thủ (2026-12-21)

> Yêu cầu: mở màn là kể chuyện bằng lời dẫn và đối thoại, bấm chuột để chuyển câu như các game khác, xong mới vào trận; đầu trận giới thiệu cầu thủ đặc biệt của đối thủ (thường 1 người). Đặc tả: logic.md 1.8 (luật mới).

- Định dạng `story.md` mở rộng (trong các mục `### Mở đầu`, `### Thắng`, `### Thua`):
  - `[Cảnh: …]` – thẻ cảnh (nơi chốn, thời gian), một lần bấm.
  - `**Tên:** lời thoại` – một câu thoại của nhân vật, một lần bấm.
  - Dòng không có dấu hiệu gì – lời dẫn truyện, một lần bấm.
  - `{doi_nha}` – thay bằng tên đội của người chơi.
  - Khối ` ```sao ` (0–2 khối mỗi màn) – ngôi sao của đối thủ: `ten`, `vi_tri`, `suc_manh`, `skill` (slug, ví dụ `shoot-thunder`), `gioi_thieu`. Cầu thủ này có trong đội hình đối thủ với chỉ số theo `suc_manh` và skill đã khai.
- Web: hộp thoại dưới màn hình (tên người nói, lời thoại, chữ hiện dần, bấm để tiếp, nút bỏ qua); hết đoạn "Mở đầu" mới vào trận; trước khi giao bóng hiện thẻ giới thiệu ngôi sao đối thủ (bấm để bắt đầu); sau trận chạy đoạn "Thắng" / "Thua".
- Nội dung: `story.md` – 3 chương đầu (Phase 29b): người mê bóng đá không thành cầu thủ, làm nhân viên văn phòng, bỏ việc học làm HLV, nhận dẫn dắt CLB nhỏ ở tỉnh với mục tiêu thăng hạng.
- ✅ Đã làm (logic.md 1.8 S10–S12): parser (`story.parser.ts`: bước hội thoại, khối ` ```sao `, `{doi_nha}`, lỗi / cảnh báo), xếp ngôi sao vào đội tự sinh (`placeCustomStars` trong `generated-team.util.ts`; đối thủ `tour` có ngôi sao dùng bản sao riêng), `completion.storySteps`, `starCards` trong Story view; web `StoryDialogue`, `StarIntro`, Story popup và màn trận (giữ giao bóng tới khi xem xong thẻ ngôi sao). `story.md` hiện tại: 3 chương, 9 màn, 0 lỗi, 0 cảnh báo.

## Phase 30 – Các vấn đề trong issue.md (2026-12-19)

| # | Vấn đề | Hướng sửa |
|---|---|---|
| 1 | ✅ Đá phạt chuyền ngắn: người nhận không nhận được dù không gian thoáng (logic.md 25.13 F16–F18) | Đo các quả đá phạt chuyền ngắn (khoảng cách, người nhận, ai lấy được bóng, vì sao hỏng); sửa nguyên nhân (điểm chuyền, người nhận không di chuyển tới, bóng bị coi là bóng tự do…) |
| 2 | ✅ Chân thuận 5 cấp độ, ảnh hưởng độ chính xác và lực sút; cầu thủ đưa bóng về chân thuận để dứt điểm (logic.md 25.38; tuổi chỉ để hiển thị, 5.0). Migration 1788096000000 chưa chạy | Chỉ số mới: chân thuận (trái / phải) + mức chân không thuận 5 cấp có tên; sút / chuyền bằng chân không thuận giảm độ chính xác và lực theo cấp; AI đẩy bóng về chân thuận trước khi sút khi có thời gian; DB, seed, UI hiển thị |

## Phase 31 – Phần mở đầu cho tài khoản mới "Tiến đến đỉnh cao" (2026-12-21)

> Yêu cầu: tạo tài khoản xong thì xem hội thoại "Tiến đến đỉnh cao" (Isagi, Loki và các ngôi sao), rồi vào sân ở phút 90, tỉ số 2–2: phản công, Isagi chuyền Eagle Eye loại cả hàng hậu vệ, Brask dùng Tank Tackle, Loki rê bóng bằng skill qua người, thủ môn Oren bật Iron Grip với hai cánh tay hiệu ứng dang rộng cả khung thành, Loki sút Thunder Shot làm vỡ cánh tay và ghi bàn; xong thì chọn đội khởi đầu và đặt tên FC. Đặc tả: logic.md 1.9 (OB1–OB6).

- ✅ Web `apps/web/src/onboarding/`: `onboardingScript.ts` (lời thoại, tên, chú thích; người dùng sửa ở đây), `onboardingTimeline.ts` (khung hình dựng sẵn của pha bóng), `OnboardingPlay.tsx` (phát trên `MatchPitch` + `Scoreboard` của màn trận qua `useMatchMotion`), `IronGripArms.tsx` + `onboarding.css` (cánh tay Iron Grip và hiệu ứng vỡ), `OnboardingCinematic.tsx` (hội thoại → pha bóng → hội thoại kết), `onboardingSeen.ts` (đã xem, theo user id).
- ✅ Trang chọn đội: tự mở phần mở đầu lần đầu, nút "Xem lại phần mở đầu", ô "Tên đội của bạn" (`lib/teamName.ts`); bảng chi tiết CLB nay đóng được bằng nút "Đóng" (trước đó vẫn hiện lại CLB đã chọn).
- ✅ Server: `POST /api/v1/teams/club/:clubId` nhận body tuỳ chọn `{ name }` (`CreateTeamByClubBodyDTO`), `team-name.util.ts` kiểm tra và chuẩn hoá, lưu vào `teams.team_name`. Không đổi schema. Test: `node --test test/team-name.test.js`.
- `MatchView.tsx`: `MatchPitch` và `Scoreboard` được export; `MatchPitch` nhận `children` (lớp vẽ thêm trên sân). `StoryDialogue` có thêm `onSkip` (nút "Bỏ qua" / Esc bỏ cả phần mở đầu).
- Còn để ngỏ: "đã xem" chỉ lưu ở trình duyệt (đổi máy sẽ xem lại một lần); chưa có âm thanh (còi, tiếng đám đông) cho pha bóng.

### Phase 31b – Lập CLB 3 bước, lời dẫn truyện và hướng dẫn từng bước (2026-12-21)

> Yêu cầu: chọn CLB đổi thành chọn logo CLB → đặt tên CLB → đặt tên HLV (tên người chơi; "Lê Quang Huy" trong truyện thành tên này). Tạo đội xong: lời dẫn truyện nhân viên văn phòng → sảnh (chưa hiện điểm danh 7 ngày) → hướng dẫn từng bước: Story màn 1 → giải thích màn trận → đá hết trận → nhận thưởng → điểm danh nhận Loki → Đội hình, đưa Loki vào, xem chi tiết, đóng → giới thiệu Du đấu và các chế độ khác → người chơi tự chơi. Đặc tả: logic.md 1.9 (OB7–OB9, TU1–TU5).

- ✅ Server: `POST /api/v1/teams` (`CreateStarterTeamBodyDTO`, `TeamService.createStarterTeam`): logo trong `STARTER_CRESTS`, tên CLB (OB6), tên HLV (`normalizeManagerName`); đội khởi đầu chung (`starter-squad.config.ts` + `starter-squad.ts`, `PlayerService.insertStarterSquadToUser`) và đội hình 4-3-3 đã lưu. Cột mới `teams.manager_name` (VARCHAR 64, NULL được), migration `1788182400000-AddTeamManagerName` (**chưa chạy**). `{hlv}` trong `fillStoryPlaceholders` (cả tên người nói), mặc định "Huy". Test: `node --test test/team-name.test.js` (17 test, gồm parse lại `story.md`: 3 chương, 9 màn, 0 lỗi, 35 câu thoại của {hlv}).
- ✅ Web: `TeamSetupPage` thành trình 3 bước (`onboarding/crests.ts`, `teamSetup.css`, 12 huy hiệu `public/crests/*.svg`); `{hlv}` trong `lib/story.ts` và `StoryDialogue` (lấy tên HLV từ phiên đăng nhập); lời dẫn truyện `PROLOGUE_SCRIPT`; hướng dẫn `onboarding/tutorial/` (`tutorialSteps.ts` bảng 36 bước, `tutorialMachine.ts`, `TutorialProvider.tsx` lớp tối + ô sáng + bong bóng, `tutorialProgress.ts`, `tutorialSignals.ts`, `tutorial.css`). Đánh dấu `data-tutorial` trong sảnh CLB, Story, bảng đội hình trước trận, màn trận, điểm danh, Đội hình, chi tiết cầu thủ; màn trận giữ giao bóng khi hướng dẫn đang giải thích; sảnh không tự mở điểm danh khi hướng dẫn chạy.
- Còn để ngỏ: tiến độ hướng dẫn chỉ lưu ở trình duyệt; bảng chi tiết cầu thủ chưa có mục skill riêng (hướng dẫn nói về skill ở bước chỉ số).

## Phase 32 – Trận 4 phút, Story 5 chương × 10 màn và thưởng cầu thủ special (2026-12-21)

> Yêu cầu: "rút thời gian tổng trận đấu từ 5phut còn 4phut"; "5 chương story mỗi chương có 10 chap => sau chap 10 của mỗi chương nhận cầu thủ special lần lượt"; "câu chuyện là 1 nhân viên văn phòng từ bỏ công việc => trở thành hlv bóng đá => … quan trọng người chơi là hlv bóng đá không phải cầu thủ". Đặc tả: logic.md mục thời gian trận, 1.8 S13.

- ✅ `MATCH_ACTIVE_DURATION_MS` 300 000 → **240 000** (`match-flow.util.ts`); nửa hiệp 120 s, hệ số thể lực tự tính lại ×1,5. Baseline mới (`sim:baseline`): 2,04 bàn, 4,7 cú sút / đội, trình chiếu ~4,8 phút.
- ✅ `story.md` viết lại: 5 chương × 10 màn (khoá `c1-m01` … `c5-m10`), sức mạnh 40 → 92; {hlv} chỉ là HLV và nhà tuyển trạch. Màn 9 có cầu thủ special làm ngôi sao đối thủ (`ngoi_sao`), các màn khác một ngôi sao ```sao.
- ✅ Thưởng `cau_thu:` (S13): lần đầu qua màn nhận bản sao như gacha (Ch1 Tiago Marlen, Ch2 Dario Brask, Ch3 Oren Kastell, Ch4 Caio Venturim, Ch5 Isagi Yoichi), trong cùng giao dịch với tiền và thẻ; đã có phiên bản khác thì vào hàng chờ; tên lạ chỉ cảnh báo. UI: khối "Phần thưởng: cầu thủ đặc biệt", nhãn "+ tên" trong danh sách màn, dòng "Cầu thủ mới gia nhập" ở màn kết quả. Test: `game-modes`, `team-name`, `match-repository`.
- Còn để ngỏ: chưa xem trên trình duyệt; Isagi trùng quà điểm danh ngày 7 (bản thứ hai vào hàng chờ); tài khoản cũ đã qua chương 1 cũ thấy các màn mới dưới mức đã lưu là đã qua, không nhận thưởng lần đầu của chúng.

## Phase 33 – Chỉ cầu thủ special có skill (2026-12-21)

> Yêu cầu: "các cầu thủ bình thường không 1 cầu thủ nào được có skill. skill chỉ có special player mới có". Đặc tả: logic.md 8.0 (SP1–SP4), 1.7 T5.

- ✅ Kiểm tra DB: chỉ 6 thẻ special có skill (thẻ gốc và thẻ người chơi), không thẻ người chơi nào có skill ngoài thẻ gốc.
- ✅ Đội sinh tự động (du đấu / story): tỉ lệ skill 0 (`generated-team.util.ts`), bỏ qua `skillRate` còn lưu trong spec đội cũ; bỏ `ordinarySkillRate` / `bossSkillRate` / `STORY_SKILL_RATE` và trường `skillRate` của `GeneratedTeamSpec`. Ngôi sao story giữ skill.
- ✅ Phòng tập: Skill / Magic 1v1 / Lightning 1vN / Tank Tackle chỉ cho người sở hữu đúng skill (`TRAINING_SKILL_EVENTS`, lỗi 400; nút mờ "Cần skill …" ở web). Câu hướng dẫn về thanh nộ sửa theo.
- ✅ `sim:batch --skill-rate R` (mặc định 0,45 như cũ, hash baseline không đổi). Đo 200 trận không skill: **1,62 bàn** (có skill 2,04), 4,2 cú sút / đội.
- Test: `node --test test/special-only-skills.test.js` (4 test).
- Còn để ngỏ: số bàn trận giữa cầu thủ thường thấp hơn mục tiêu 2,2–3,2 (chờ người dùng quyết định cân lại).

## Phase 34 – Lối chơi HLV: 6 lối chơi của đội (2026-12-21)

> Yêu cầu: "có 6 style huấn luyện viên và 5 như trên ảnh và thêm overload" (Possession Game, Quick Counter, Long Ball Counter, Out Wide, Long Ball, Overload). Đặc tả: logic.md 7.7 (PS1–PS12).

- ✅ Trường `playStyle` (`COACH_PLAY_STYLES`, `normalizeCoachPlayStyle` trong `team-tactics.ts`), cột `teams.play_style` VARCHAR(32) NULL, migration `1788268800000-AddTeamPlayStyle` (**đã chạy** trên DB local). NULL = đá như cũ. Lưu qua `POST /api/v1/tactics`, đổi trong trận qua lệnh `tactics`, `GET` trả về. Đội mới (`createStarterTeam`) bắt đầu với `possession_game` (`NEW_TEAM_PLAY_STYLE`).
- ✅ Engine (`match-play-style.util.ts`):
  - `COACH_STYLE_TUNING`: profile và độ lệch, áp trong `getSimulationTeamAttackingTactics` / `getSimulationTeamDefensiveTactics`.
  - `PLAY_STYLE_BALANCE`: điểm PS7 và dời vị trí PS8.
  - `applyPlayStyleShape`: gọi trong vòng di chuyển ngay sau `applyAttackingWidth`.
  - Trong `match-attacking-ai.util.ts`: `scorePlayStyleRules` (gộp vào luật mục 26 trong `scoreAttackingOptions`) và `getStyleDirectPassTuning` (nới cổng chuyền thẳng và phạt U8 qua `longBallPenaltyScale` của `evaluateBuildUpPass`).
  - `AttackingTactics.playStyle` chỉ có khi đã chọn, nên đội không chọn có hash trận không đổi.
- ✅ Web: thẻ "Lối chơi HLV" trong `TacticsControls` (trang Chiến thuật, bảng đội hình trước trận, ngăn chiến thuật trong trận). Mỗi thẻ có đặc trưng, điểm mạnh, điểm yếu, và nút "Bỏ chọn". Khi đã chọn thì ẩn hai ô "Xây dựng lối chơi" / "Tạo cơ hội".
- ✅ Đo:
  - `sim:batch --styles A,B` (style / `none` / `mix`) và `--style-matrix N`, với báo cáo đặc trưng theo lối chơi và ma trận thắng (`sim-style-metrics.ts`, `sim-style-report.ts`).
  - Ma trận 360 trận: mọi lối chơi nhận ra được ở chỉ số đặc trưng; mọi cặp 0,35–0,65; điểm từng lối chơi 0,467–0,550.
  - Batch thường không lối chơi: hash giống hệt baseline. Có lối chơi (`mix`): 2,09 bàn (hôm nay 2,04).
- Test: `node --test test/match-play-style.test.js` (13 test); `match-tactics.test.js` và `team-name.test.js` cập nhật theo.
- Còn để ngỏ:
  - Đội sinh tự động (du đấu / story) chưa có lối chơi: cần gán theo seed trong `campain.respository.ts` (`ensureGeneratedTeam`) / `generated-team.util.ts`.
  - Điểm yếu "Possession khó xuyên phá khối lùi sâu" chưa hiện trong kết quả (0,50).
  - Overload thấp nhất trong batch thường (0,425).
  - Thẻ đỏ tăng 0,04 → 0,075 khi có lối chơi pressing cao.

## Phase 35 – Style cầu thủ theo vị trí và vị trí SS (2026-12-21)

> Yêu cầu: "thêm style cho mỗi cầu thủ theo vị trí (thêm vào db, UI mỗi cầu thủ có 1 style cụ thể)", danh sách style theo vị trí kèm No style, "Thêm vị trí SS", "hãy viết md cụ thể ra cho từng style và tiến hành update". Sau đó thêm hai style thủ môn. Đặc tả: logic.md 5.10 (ST1–ST8). Khác lối chơi HLV (7.7, Phase 34).

**Phase A – dữ liệu, seed, SS, giao diện (✅)**
- ✅ Spec từng style (đặc trưng, điểm mạnh, điểm yếu, hợp với, chỉ số, hiệu ứng dự kiến cho phase B): 20 style trong 10 nhóm vị trí, cộng No style.
- ✅ `players.play_style` (VARCHAR 32, NULL được), migration `1788355200000-AddPlayerPlayStyle` (đã chạy). `player-style.util.ts`: bảng style, nhóm vị trí (gồm mã cũ FB / DM / CF / AM), style chỉ hoạt động đúng vị trí (ST3), điểm hợp, mức điển hình theo vị trí, bốc thăm theo danh tính (ST4), độ mạnh (ST5), nhãn. `player-template-style.ts` đọc giá trị lưu, NULL thì suy ra.
- ✅ Seed (`migrate.js`): bản sao luật (có test đối chiếu), `syncPlayerPlayStyles` (JSON thắng, giá trị đang lưu giữ nguyên, còn lại suy ra), SS phụ cho ST / CAM hợp, `syncOwnedSecondStrikerPositions`. `special_player.json`: Loki Tiền đạo cắm, Isagi Băng khoảng trống, Oren Thủ môn giữ khung, Dario Máy quét, Tiago Hậu vệ biên tấn công, Caio Tiền đạo cánh săn bàn. Seed đã chạy (2026-12-21, sao lưu trước ở scratchpad `db-backup-before-playstyle-seed.json`): 72 thẻ có style, 4 thẻ gốc và 7 thẻ người chơi được thêm SS.
- ✅ API: `playStyle` + `playStyleName` ở `/players`, cầu thủ theo CLB, kết quả gacha, thưởng điểm danh, thưởng story (khối màn và `playerGranted`).
- ✅ Web: `lib/playerStyle.ts` (bảng, nhãn, đặc tả), `PlayerStyleBadge` / `PlayerStyleDetail`. Huy hiệu ở bảng xếp đội hình (mờ khi ô không có style đó), danh sách chọn cầu thủ (theo vị trí đang chọn), trang Cầu thủ, kết quả gacha, điểm danh, phần thưởng story. Khối style ở hồ sơ cầu thủ. Trang đội hình tính SS ↔ ST / CF / CAM là gần đúng (0,88).
- Test: `node --test test/player-style.test.js` (13 test).

**Phase B – hành vi trong engine (✅ 2026-12-21)**. Đặc tả và số đo: logic.md 5.10 PB1–PB11.
- ✅ `match-player-style.util.ts`: style hoạt động theo ô (PB1), hệ số AI profile theo e, thể lực (PB2), trọng số áp sát (PB3, `choosePrimaryPresser`), vị trí khi có bóng (PB4, cạnh lối chơi HLV), điểm móc thủ môn (PB6: G5, G6, 11.3, lốp, cứu gần), neo SS sâu hơn 6 đv (PB7).
- ✅ AI tấn công `getPlayerStyleOptionTerm` (PB5); chạy chỗ và chọn người vào vòng cấm `STYLE_RUN_BONUS` / `STYLE_BOX_WEIGHT` (PB9, `match-attacking-runs.util.ts`); hậu vệ biên ở lại / underlap / overlap (PB10, `match-movement.util.ts`); Cáo vòng cấm đọc bóng bật ra (PB11).
- ✅ Nguồn style (PB8): thẻ người chơi và ngôi sao `ngoi_sao` từ thẻ gốc (`match.service.ts`), ngôi sao ```sao và cầu thủ sinh tự động suy ra từ chỉ số (`generated-team.util.ts`, danh tính theo seed đội), đội mô phỏng chỉ với `npm run sim:batch -- --player-styles`.
- ✅ Đối thủ du đấu / story có lối chơi HLV theo seed (logic.md 1.7 T8, 7.7 PS13; `pickGeneratedCoachStyle`, `spec.coachStyle` → `teams.play_style`); đội trùm nghiêng về Kiểm soát bóng / Tấn công biên / Dồn quân.
- ✅ Trang Chiến thuật: huy hiệu style và SS (làm riêng, xem dòng dưới).
- Đo: A/B cùng seed 50–80 trận mỗi style (script `pstyle-ab.js` trong scratchpad). 15 / 20 style dịch chỉ số đặc trưng đúng hướng rõ; Cáo vòng cấm, Chạy chỗ nghi binh, Kiến tạo sáng tạo (chọc khe), hai thủ môn (quét / cứu gần) đúng hướng nhưng nhỏ hoặc sự kiện quá hiếm; **Tiền đạo cánh săn bàn chưa sút nhiều hơn**.

| Batch 200 trận | Bàn / trận | Cú sút / đội | Chuyền | Việt vị | Phạm lỗi | Thẻ đỏ | Hoà |
|---|---|---|---|---|---|---|---|
| mặc định | 2,040 | 4,74 | 0,820 | 1,22 | 4,45 | 0,04 | 0,295 (hash giống hệt baseline) |
| `--player-styles` | 2,210 | 4,72 | 0,821 | 1,23 | 4,03 | 0,06 | 0,275 |
| `--styles mix,mix` | 2,090 | 4,80 | 0,820 | 1,24 | 4,23 | 0,08 | 0,320 |
| `--player-styles --styles mix,mix` | 2,035 | 4,65 | 0,818 | 1,25 | 3,93 | 0,05 | 0,350 |

- Test: `node --test test/match-player-style.test.js` (12 test: các điểm móc, bảng chạy chỗ, nguồn style, lối chơi đối thủ, style không hoạt động không đổi trận, style hoạt động mang theo và tất định, neo SS).
- Còn để ngỏ: Tiền đạo cánh săn bàn (cần cơ chế cắt vào trong / cứa lòng riêng thay vì chỉ điểm thêm); quét bóng G5 và lốp quá hiếm để đo bằng batch; chỉ số "kéo trung vệ" của Chạy chỗ nghi binh chưa thấy; hoà 0,35 khi bật cả hai loại style.
- ✅ Người dùng chốt danh sách (2026-12-21): LM / RM giữ nguyên; SS = Hole Player, Creative Playmaker, Dummy Runner, Deep-Lying Forward (bỏ Goal Poacher); CDM = Destroyer, Anchor Man, Orchestrator (mức điển hình 79,1). Đã sửa cả ba bản (server, seed, web), test và logic.md 5.10; bốc lại style cho 6 CDM thường (sao lưu `db-backup-before-cdm-restyle.json` trong scratchpad): 2 Destroyer, 3 Anchor Man, 1 Orchestrator (Eclipse Minato).
- ✅ Popup "Đội hình đã lưu" trước trận (`TacticsPopup` trong `TacticsPage.tsx`): huy hiệu style ở từng ô trên sân và ở danh sách đội hình xuất phát, mờ khi vị trí đã lưu của ô không có style đó; nhãn vị trí lấy từ đội hình đã lưu nên SS hiện đúng. Đã chụp màn hình kiểm tra trên FE 5173. (Component `TacticsPage` trong cùng file không gắn route nào: code thừa, chưa sửa.)

## Phase 36 – Việt vị thổi khi chạm bóng; thủ môn bị đánh bại vẽ cho rõ (2026-12-21)

> Yêu cầu: (1) "sau khi cầu thủ chạm banh mới thổi việt vị → rồi mới đá phạt"; (2) "thấy thủ môn đổ người đúng hướng trái banh nhưng trái banh vẫn phụt qua và vào". Đặc tả: logic.md 25.39 (OF1–OF6), 25.40 (GK1–GK6).

- Phần engine làm **sau khi Phase 4.2 xong** (4.2 đang tách `match-simulation.util.ts`, cổng kiểm tra của nó là hash trận không đổi; mọi đổi luật ở engine trong lúc đó sẽ làm hỏng cổng ấy).
- **2026-12-22, người dùng: "làm luôn phase 36".** Phase 4.2 đã xong. `apps/web` đã xoá, nên mọi chỗ ghi "Web" ở dưới nay là `apps/mobile`: phần hẹn giờ bay người (GK3) và việc đọc `highlight.shotHeight` đã có trong `apps/mobile/src/hooks/useMatchMotion.ts`; phần engine chưa có gì. Thứ tự làm: (A) engine OF1–OF6, GK2, GK4, GK5 viết và test trên một bản sao riêng, vì Phase 38 đang đo engine trong repo; (B) nhập vào repo ngay khi Phase 38 ghi baseline, chạy toàn bộ test, batch 200 trận, ghi baseline mới; (C) mobile: OF3, GK6.
- ✅ Web, không phụ thuộc engine: GK3 hẹn giờ bay người ở mọi khung sút (`useMatchMotion`: `getUntouchedDiveTiming`, đồng hồ bóng `BallClock` tính cả gồng skill, chạy đà, thời gian bay; `KEEPER_DIVE_LEAD_MS` 250 → 336 cho đúng keyframe 58 % của hoạt ảnh 0,58 s). Đo 12 trận, chạy mã web thật trên khung engine, "lúc duỗi hết người − lúc bóng tới", trung vị trước → sau:

  | Loại | Trước | Sau |
  |---|---|---|
  | Bàn thắng | +16 ms | +16 ms |
  | Bàn thắng penalty | −752 ms | +6 ms |
  | Bàn thắng bằng skill | −1 118 ms | +1 ms |
  | Sút ra ngoài | −62 ms | +7 ms |
  | Cứu thua | +206 ms | 0 ms |
  | Cứu thua cú sút skill | −547 ms | 0 ms |

  Còn ~10 % cú sút trễ 85–135 ms: bóng tới sớm hơn 336 ms sau cú sút, thủ môn không kịp duỗi hết người (bị đánh bại vì tốc độ).
- Web đã sẵn cho GK6: trường `highlight.shotHeight` (`low` / `mid` / `high` / `over` / `chip`, thêm `over` cho bóng vọt xà) và hàm `getShotHeight`. Khi engine chưa gửi trường này, bóng vẫn vẽ như cũ.
- ✅ Engine (đã vào repo 2026-12-22): OF1–OF6 (khung chuyền bình thường → khung việt vị lúc chạm bóng → đá phạt ở chỗ chạm; cắt bóng xét trước việt vị); GK2, GK4, GK5 (độ cao cú sút, chỗ thủ môn ở khung bàn thắng, nhãn); GK7 (đổ sai hướng / sút căng, `highlight.goalReason`).
- ✅ Mobile (giai đoạn C, 2026-12-23): OF3 (còi và bảng "Việt vị" tới lúc chạm bóng theo `highlight.whistleAtMs`; trước đó bóng chạy đều theo đường bóng của khung và cầu thủ được làm nổi là người nhận bóng; sau còi bóng và mọi người đứng yên); GK6 (độ cao ở cả khung cứu thua và chặn bóng; bóng bắt dính hạ xuống tay thủ môn ở 20 % cuối đường bay); GK7 (động tác bay người theo quãng di chuyển ngang được vẽ của thủ môn, khi quãng đó ≥ 0,5 m); lý do bàn thắng viết từ `highlight.goalReason` bằng hai ngôn ngữ (`match.goalReason.*` trong `src/i18n/locales/match.ts`), hiện trên thẻ "Bàn thắng!" dưới tên người ghi bàn.
- **2026-12-22, giai đoạn A xong trên bản sao** (chưa vào repo): 492/492 test engine (33 test mới), tsc 0 lỗi. 12 trận thử: việt vị 14 → 9, cả 9 lần còi vang khi bóng cách chân ≤ 0,55 m (trước: 8,5–38 m); 5 đường chuyền bị cắt trước khi tới người việt vị nay là cắt bóng thường (OF5). Phần thủ môn chỉ đổi hình vẽ: so 4 355 khung, khác 2 khung, đều là vị trí thủ môn ở bàn thắng. Phát hiện: 35/42 bàn (83 %) bị vẽ bóng cao.
- **2026-12-22, người dùng: "làm luôn phần thủ môn đổ sai hướng"** → logic.md 25.40 GK7. Thêm hai lý do bàn thắng: `power` (bóng thấp / giữa bị nâng lên: "sút căng, vượt tầm tay") và `wrong_way` (thủ môn bay sang phía bên kia, bóng giữ độ cao thật), chọn theo tỉ lệ dựa trên khoảng cách đường bóng và chênh lệch dứt điểm – phản xạ. Làm trên bản sao trước (A2: `power`; A3: `wrong_way`), rồi mới sang giai đoạn B.
- Thứ tự giai đoạn B: Phase 38 dừng ở một mốc sạch → áp bản vá → toàn bộ test → batch 200 trận trước và sau → ghi baseline mới → Phase 38 chạy tiếp trên baseline mới. Ngưỡng kiểm "việt vị ≥ 1 / trận" của batch sẽ được xem lại theo số đo thật (OF5 làm số việt vị giảm).
- Đo: số việt vị / trận, khoảng cách bóng–chân lúc thổi; khoảng cách thủ môn–đường bóng ở bàn thắng; batch 200 trận (đổi luật việt vị nên hash đổi, cần ghi baseline mới).
- **2026-12-22, giai đoạn B: engine đã vào repo** (bản vá 19 file, commit `932aa08`). tsc 0 lỗi; toàn bộ test engine 511/511 (42 test mới: `match-offside-touch.test.js` 19, `match-shot-height.test.js` 23). GK7 trên 40 trận, 124 bàn: đổ sai hướng 22,6 %, bàn vẽ bóng cao 83 % → 60,5 % (chi tiết: logic.md 25.39, 25.40). Batch 200 trận trước → sau (seed 20261216, 2 worker): bàn 2,605 → 2,57; sút 11,43 → 11,355; trúng đích 6,945 → 6,985; chuyền thành công 0,832 → 0,832; việt vị 1,195 → 0,735; cắt bóng 22,49 → 22,655; phạm lỗi 4,09 → 4,07; thẻ vàng 0,945 → 0,945; tỉ lệ hoà 0,29 → 0,33. Seed thứ hai (20261217): bàn 2,61 → 2,615; việt vị 1,2 → 0,81; tỉ lệ hoà 0,34 → 0,27. Sàn "Việt vị / trận" trong `sim-metrics.ts` hạ 1 → 0,5 (OF5). Test có sẵn phải đổi: `match-flow.test.js` (hai test mô tả luật việt vị một khung cũ), `match-rebound.test.js` (mẫu trận 0–5 → 0–6), `match-tactics-shape.test.js` (mẫu 12 → 20 cặp quả tạt); điều kiện kiểm giữ nguyên ở hai file sau. **Lúc đó baseline chưa ghi:** ở seed mặc định tỉ lệ hoà 0,33 vượt trần 0,32. Seed thứ hai đi chiều ngược lại (0,34 → 0,27) và 64/200 trận không đổi hash cho kết quả y hệt, nên đây là dao động mẫu, không phải tác dụng của bản vá; bốn chỉ tiêu khác đã ngoài khung từ trước bản vá (sút / đội 5,7; tỉ lệ trúng đích 0,61; phạm lỗi 4,1; thẻ vàng 0,95). **Baseline mới đã ghi: 2026-12-22T10:09:55Z** (commit `932aa08`), sau khi chạy lại độc lập: tsc 0 lỗi, test engine 511/511, batch ra đúng các số "sau" (bàn 2,57; sút 11,355; chuyền 0,832; việt vị 0,735; hoà 0,33). Tỉ lệ hoà 0,33 nằm trong sai số mẫu (±0,033 với 200 trận; seed thứ hai ra 0,27). Còn lại: giai đoạn C trên mobile (OF3, GK6: giữ `whistleAtMs` và `goalReason` khi chuẩn hoá khung, còi và bảng "Việt vị" chờ tới `whistleAtMs`, động tác bay người theo quãng di chuyển thật của thủ môn).
- **2026-12-23, giai đoạn C xong trên mobile** (chưa xem trên máy thật). File đổi trong `apps/mobile/src`: `types/index.ts`, `lib/normalizeMatchSnapshot.ts`, `hooks/useMatchMotion.ts`, `match/matchEvents.ts`, `match/whistles.ts`, `match/MatchScreen.tsx`, `match/MatchPitch.tsx`, `match/PitchOverlays.tsx`, `match/PlayerToken.tsx`, `i18n/locales/match.ts`. Đo bằng mã chuyển động thật của app chạy trong Node trên khung engine của 12 trận (seed 20261216: 7 khung việt vị, 30 bàn, 48 cú sút ra ngoài, 60 pha cứu thua, 11 pha chặn bóng), trước → sau. Việt vị: còi và bảng ở đầu khung, sớm hơn lúc chạm bóng tới 748 ms → cùng lúc với nhau và đúng lúc bóng và cầu thủ dừng ở 7/7 khung; bóng cách chân lúc còi 0–3,77 m → 0–0,55 m. Bay người: theo đúng hướng thủ môn được vẽ di chuyển ở bàn "đổ sai hướng" 6/9 → 9/9, ở mọi bàn có quãng ngang ≥ 0,5 m 13/16 → 16/16; GK3 giữ nguyên (duỗi hết người − bóng tới: trung vị 5 ms, 27/28 trong ±100 ms). `goalReason` giữ ở 0/30 → 30/30 bàn. Độ cao ở khung cứu thua / chặn bóng (trung vị): bắt dính bóng cao đỉnh 0 → 2,14 m, đẩy bóng cao lúc chạm tay 0,51 → 2,25 m, chặn bóng cao đỉnh 0 → 1,18 m. Chi tiết: logic.md 25.39, 25.40. Lệnh kiểm trong `apps/mobile`: `npx tsc --noEmit` 0 lỗi; `npx expo lint` thoát 0, không in lỗi hay cảnh báo; `node scripts/check-i18n.js --strict` đạt (1 158 khoá, 0 chuỗi tiếng Việt viết cứng). Còn mở: chưa có cú lốp nào trong mẫu nên đường bóng lốp chưa đo trên khung thật; các từ mới của dòng lý do bàn thắng (góc cao, sát cột, tầm tay, đổ sai hướng, sút căng) chưa có trong `src/i18n/GLOSSARY.md`; danh sách diễn biến dưới sân chưa hiện lý do bàn thắng (sự kiện trong `useMatchSocket.ts` không mang `goalReason`).

## Phase 37 – Bỏ nước rút theo đợt; người cầm bóng đã di chuyển là chạy nhanh (2026-12-22)

> Yêu cầu: (1) "cái bức tốc nó quá nhanh nhìn mất cân bằng => bỏ cái bức tốc chừa cái chạy nhanh"; (2) "các cầu thủ cầm dẫn banh di chuyển => luôn luôn lựa chọn chạy nhanh… chỉ 1 vài case đặc biệt mới chạy chậm hay đứng im". Đặc tả: logic.md 25.36 bản 3 (MS2, MS2b, MS2c, MS3, MS5), 25.41 (CB1–CB6).

- ✅ `match-projection.util.ts`: `getInvolvedPace` trả `{ pace: "fast" | null, running }` (bỏ `burst`, bỏ dáng `"sprint"` / `"drive"`); `INVOLVED_PACE_BALANCE` bỏ các hằng số đợt nước rút / hồi sức, thêm `needReachShare`, `needReachVigour`, `arriveReachShare`, `reactBase` / `reactWorkRate` / `reactStamina` / `minReact` / `maxReact`, `secondaryNeedScale`, `secondaryReactShare`; `projectPlayers` gán `fastRunLimit` (MS2c, trừ người đua tới bóng) và `carrying` (CB1).
- ✅ `match-movement.util.ts`: `InvolvedPace = "fast"`; MOVEMENT `fastRunShare`, `fastRunArrivalRadius` (thay `involvedDriveShare`, `involvedArrivalRadius`, `involvedArrivalMomentum`, `involvedDriveArrivalRadius`), `carryStartBase`, `carryStartStats`, `carryTurnDribbling`, `carryArrivalRadius`, `carryArrivalMomentum`; `getPlayerMaxSpeed` (MS2, MS2c, CB1, CB5), `updatePlayerMovement` (MS3, CB2–CB4), `getCarryStartShare`.
- ✅ `match-types.ts`, `match-snapshot.util.ts`, `match-simulation.util.ts`: trạng thái `sprintBurst` (kiểu `SprintBurst`) thay bằng cờ `fastRun` mang qua nhịp.
- ✅ Test `match-involved-pace` viết lại: 16 ca (MS1, MS2 ×5, MS2b, MS2c, MS3, MS5, MS7, CB1–CB4).
- ✅ Test khác: `match-restart` T1 lấy mẫu ném biên trên 12 trận (6 trận dùng chung nay chỉ có 3 quả ném biên; đo 40 trận: 1,68 → 1,52 quả / trận, tức tần suất gần như không đổi); `player-style` đọc bản của mobile (`apps/mobile/src/lib/playerStyle.ts`, vì `apps/web` đã xoá); `team-name` đọc `story/story.md` (file đã dời). Hai lỗi đường dẫn này có từ trước Phase 37.
- ✅ Đo 12 trận (không bóng) và 8 trận (người cầm bóng): bảng ở logic.md 25.36 bản 3 và 25.41. Tóm tắt: tốc độ cao nhất 16,3 → 14,0 m/s, người nhanh nhất so với trung vị của khung p99 8,00 → 7,01 m/s, tiền vệ ≥ 7 m/s 6,4 → 4,1 %; khung giữ bóng ở 1–3,5 m/s 25 → 8 %, chuỗi khựng 7 / 198 → 0 / 251.
- ✅ Batch 200 trận: bàn 2,04 → 2,60 (vào khoảng mục tiêu 2,2–3,2), cú sút 9,48 → 11,25, tắc bóng 8,22 → 7,45, phạm lỗi 4,45 → 4,01; hash đổi (đổi luật), baseline mới đã lưu.
- Còn lệch: khung có ≥ 3 người một đội cùng chạy ≥ 5,5 m/s 22,5 → 23,7 % (người dẫn bóng nhanh hơn kéo đồng đội chạy theo); khung qua người vẫn 47 % ở 1–3,5 m/s (đổi hướng sát đối thủ).

## Phase 38 – Phễu tịnh tiến bóng tuyến giữa và vai trò phân phối bóng của CM (2026-12-22)

> Yêu cầu: "thêm phễu tịnh tiến bóng tuyến giữa cho đa dạng và vai trò quan trọng phân phối bóng của CM". Đặc tả: logic.md 28 (MF1–MF17). Mỗi bước đo riêng: probe 30 trận trước / sau và batch 200 trận.

- ✅ Bước 0: đo baseline (logic.md 28.1). Dẫn bóng + chọc khe chiếm 72 % số lần vào 1/3 cuối, 46 % không qua tiền vệ nào; hậu vệ có bóng chỉ 28–35 % số khung có phương án ngắn cho tiền vệ; CM 8,1 đường chuyền / người, DM 8,4.
- ✅ Bước 1: `match-midfield-routes.util.ts` (`classifyMidfieldRoute` T1–T8, `countBypassedOpponents`, `getOpponentMidfieldLineY`, `crossesMidfieldLine`) + `test/match-midfield-funnel.test.js`; chưa nơi nào gọi nên batch 200 trận giữ nguyên 200 / 200 hash; `tsc` sạch, 459 test engine qua.
- ✅ Bước 2a: MF6 (tìm tiền vệ rảnh trước, cả CAM giữa hai tuyến): `evaluateMidfieldFeed`, `getOpenBodyValue` trong file mới, gọi từ `scoreTeamRules`. Probe 30 trận: CM 8,1 → 8,9 đường chuyền / người (vượt DM 8,2), CM chiếm 25,4 → 27,4 % đường chuyền lên, FB chuyền lên cho tiền vệ 36 → 40 %. Batch 200 trận: bàn 2,60 → 2,60, sút 11,25 → 11,27, chuyền thành công 0,825 → 0,828, cắt bóng 23,1 → 23,2. Test `match-restart` "T1 in a match": một trung vệ đứng đúng đội hình cách điểm ném 21,8 đv (bán kính đo 22) làm phép đếm "≤ 4 người" hỏng ở 1 / 21 quả ném; đổi thành "không quá 5, và quá 4 là ngoại lệ (< 5 % số khung)".
- ✅ Bước 2b: MF7 (xuyên tuyến thật, nới cổng chuyền thẳng cho đường chuyền sệt vào chân): `evaluateLinePass` (điểm theo số đối thủ bị vượt và tuyến tiền vệ đối phương), `isFeetPassToFreeMan` trong `createPassOption` (phạt chuyền thẳng × 0,35, không loại). `lineBreakValue` cũ giữ nguyên (nó còn mở ngoại lệ "đường chuyền nguy hiểm"). Batch 200 trận so với baseline: bàn 2,60 → 2,73, sút 11,25 → 11,20, chuyền thành công 0,825 → 0,834, cắt bóng 23,1 → 22,8, hoà 28,5 → 23 %; 463 test engine qua.
- ✅ Bước 2c: MF8 + MF9 (đổi cánh khi cánh bóng đông, phối hợp biên): `isBallSideCrowded`, `evaluateCrowdSwitch`, `evaluateWideRun`; `evaluateBuildUpPass` nhận `isCrowdSwitch` (U8 × 0,3). Probe 30 trận: tiền vệ đổi cánh 2,9 → 4,3 / trận. Batch 200 trận so với baseline: bàn 2,60 → 2,81, sút 11,25 → 11,48, chuyền thành công 0,825 → 0,833, cắt bóng 23,1 → 22,0, hoà 28,5 → 26,5 %.
- ✅ Bước 3: MF1 + MF3 (xin bóng, góc nhận); **MF2 (so le theo tuyến đối phương) đã viết, đo rồi bỏ**. `getShowForBallChance`, `getShowForBallPoint`, `drawSupportPocket`; `getMidfieldDutyTarget` và `findSupportPocket` nhận thêm tham số tuỳ chọn; `evaluateAttackingStructure` nhận `tick`. Bản thiết kế của MF1 (0,30 + 0,30, cả N10) làm batch xấu đi (sút 11,25 → 11,09, hoà 28,5 → 32 %); chỉnh còn 0,12 + 0,40 khi chưa có phương án ngắn, chỉ N8. MF2 làm số khung có tiền vệ trống giữa hai tuyến giảm (15 → 13 %) thay vì tăng, không giảm được cảnh hai tiền vệ trùng tầng (33 %). Probe 30 trận so với bước 0: CB ở Z1 có phương án ngắn 34 → 38 %, FB ở Z2 29 → 38 %, FB chuyền lên vượt tuyến giữa 63 → 54 %. Batch 200 trận so với baseline: bàn 2,60 → 2,60, sút 11,25 → 11,43, chuyền thành công 0,825 → 0,832, cắt bóng 23,1 → 22,5, hoà 28,5 → 29,0 % (57 → 58 trận). Test `match-free-kick` "25.13: a short free kick…": quỹ đạo mới có một quả phạt ngắn 14,5 m cho trung vệ đang trống (đúng F18: chọn người trống trong 4–18 đv), vượt ngưỡng 14 m của test; đổi thành "mọi quả ≤ 19 m (tầm của F18), ít nhất 60 % số quả ≤ 14 m". `tsc` sạch, 469 test engine qua.
- ✅ Bước 4 (2026-12-23, trong patch ngoài repo): MF10 + MF13. `getRouteDrawSettings`, `drawMidfieldRoute` trong `match-midfield-routes.util.ts`; `getOptionRoute`, `pickRouteOption` trong `match-attacking-ai.util.ts`, gọi từ `selectAttackingAction`; `AttackingSituation` có thêm `possessionTicks` (tuỳ chọn). Bản theo đúng đặc tả chỉ rút 8 lần / trận (98 trên 136 quyết định ngoài Z3 nằm trong 7 khung "chuyển trạng thái"), nên lần rút đọc cửa sổ phản công riêng 3 khung: 23 lần rút, đổi lựa chọn 2,9 lần / trận. Probe 30 trận: entropy tuyến 2,25 → 2,22, dẫn bóng 40 → 38 %, vào 1/3 cuối qua một tiền vệ 46 → 52 %, CM 7,7 → 8,1 đường chuyền / người. Batch 200 trận: trung tính (sút mỗi đội 6,61 → 6,47, bàn 2,35 → 2,35). Không có điểm ý định +6 và không có "−3 cho tuyến lặp" (logic.md 28.3).
- ⬜ Bước 5: MF11 + MF12 + MF5 **không làm ở đợt này** (2026-12-23). Một lượt cầm bóng chỉ dài khoảng 4 quyết định; lên – nhả – lên 3,1 lần / trận (người thứ ba là tiền vệ 0,9); luân chuyển thêm làm ít cú sút hơn trong khi cú sút bị chặn bởi số lượt cầm bóng (logic.md 28.8, 30.6). Chờ người duyệt quyết.
- ✅ Bước 6 (2026-12-23, trong patch ngoài repo): MF15 + MF16. `getRouteTilts` (bảng `styleRouteTilts`, điểm phong cách × e × Q, kẹp ± 4), `getRouteSeenShift`; điểm nghiêng chỉ dùng trong lần rút MF10, thêm hai hạng tử ngoài bảng 28.5 (khoảng 9 điểm tính trên điểm đã nghiêng; mỗi điểm nghiêng ± 0,05 × mức theo vị trí vào xác suất thấy tuyến). Đo từng quyết định, 20 trận mỗi lối chơi: Possession Game đổi 3,35 quyết định / trận (bật tường +1,55, xoay bóng +1,10), Quick Counter 1,4, Out Wide 1,25, Long Ball 0,9, chỉ phong cách cầu thủ 0,5: đúng chiều, nhỏ; sức kéo chính vẫn là các luật PS sẵn có. `--styles none`: 200 / 200 hash giống batch thường. Không chạy lại `--style-matrix`. Chưa làm: hệ số xin bóng MF1 theo phong cách.
- 🟡 Bước 7: bảng logic.md 28.7 đã điền (2026-12-23; dẫn bóng 38 % số lần đầu vào 1/3 cuối, entropy 2,22 bit, CM 8,1 / DM 7,2 / CAM 5,9 đường chuyền mỗi người). Mã nằm trong `phase38-server.patch` ngoài repo; đưa patch vào và ghi baseline mới là bước riêng (46.12).
- Test: `node --test test/match-midfield-funnel.test.js`.

---

## Phase 39 – Áo đấu và số áo cầu thủ (2026-12-22)

> Yêu cầu: "thêm chức năng áo đấu và số áo cầu thủ". Đặc tả: logic.md 6.6 (KT1–KT9, SN1–SN8, UI1–UI6). Không đụng thư mục `apps/server/src/modules/match` và không thêm gì vào khung mô phỏng: áo và số áo đi qua một lần gọi riêng mỗi trận, client ghép theo id cầu thủ.

- ✅ Luật thuần, không phụ thuộc DB: `team/team-kit.util.ts` (5 kiểu áo, bảng 16 màu, 7 màu thủ môn, áo mặc định theo logo cho 12 logo khởi đầu và 6 CLB seed, 24 bộ dự phòng chọn theo hash tên đội, ΔE CIE76, độ tương phản WCAG, `validateTeamKits`, `resolveMatchKits`, `getGoalkeeperKit`); `player/shirt-number.util.ts` (số ưa thích theo vị trí, số trống kế tiếp, `resolveShirtNumbers`, `planShirtNumberChange`, `numberMatchLineup`); `team/match-appearance.util.ts` (`buildMatchAppearance`).
- ✅ Dữ liệu: `teams.kits` (JSON, NULL được), `user_players.shirt_number` (TINYINT UNSIGNED, NULL được), chỉ mục duy nhất `UQ_user_players_shirt_number (shirt_number, user_id)`. Migration `1788441600000-AddTeamKitsAndShirtNumbers` chỉ thêm cột, thêm chỉ mục và điền giá trị cho cột mới; `down` gỡ đúng ba thứ đó. Entity và migration vào cùng một lần.
- ✅ Đã chạy migration trên `fifam_dev` (sao lưu trước ở `db-backup-before-kits.json`, phép điền áo và số chạy thử trên bản sao lưu JSON, không chạm DB, trước khi chạy thật). Kết quả: `teams` 27 → 27, `user_players` 147 → 147, `team_formations` 44 → 44, `generated_teams` 16 → 16, `migrations` 14 → 15; đội chưa có áo 0 / 27; cầu thủ chưa có số 0 / 147 (số nằm trong 1–66); cặp (chủ, số) trùng 0; chỉ mục khoá ngoại trên `user_id` còn nguyên; không ô dữ liệu cũ nào đổi.
- ✅ API áo đấu (`team` module): `GET /api/v1/teams/:teamId/kit`, `PUT /api/v1/teams/:teamId/kit` (chỉ chủ đội; sai thì 400 kèm lý do tiếng Việt), `GET /api/v1/teams/matches/:matchId/appearance` (áo hai đội, áo hai thủ môn, số áo hai đội; đọc dòng `matches` bằng SQL thuần nên không import gì từ thư mục match). Đội mới (`createStarterTeam`, `createByClub`, đối thủ sinh tự động trong `campain.respository.ts`) được ghi áo mặc định lúc tạo.
- ✅ API số áo (`player` module): `GET /api/v1/players` trả thêm `shirtNumber` (thiếu số thì điền và lưu ngay trong lần gọi đó; lưu lỗi thì vẫn trả số tính trong bộ nhớ); `PATCH /api/v1/players/:userPlayerId/shirt-number` body `{ number }` trả `{ userPlayerId, shirtNumber, swappedWith }` (số đã có chủ thì hai người đổi số cho nhau trong một transaction có khoá dòng; 400 khi số sai, 404 khi không phải cầu thủ của mình).
- ✅ Tự gán số khi cầu thủ gia nhập: `player/shirt-number.subscriber.ts` (`afterInsert` của `user_players`, xếp hàng theo chủ, thử lại tối đa 3 lần khi trùng chỉ mục, lỗi khác chỉ ghi log để việc nhận cầu thủ không bao giờ hỏng vì số áo). Đội khởi đầu được đánh số lại một lần sau khi tạo để 11 người đá chính mặc 1–11 (`numberStarterSquad`).
- ✅ Mobile, áo đấu: `src/lib/kit.ts` (bản client của luật, chỉ để xem trước và báo lỗi sớm; server vẫn là nơi quyết định), `src/hooks/useKit.ts`, `src/components/KitShirt.tsx` (react-native-svg, không thêm thư viện), màn `/kit` (`src/features/club/KitScreen.tsx`, route `src/app/(game)/kit.tsx`), dòng "Áo đấu" ở Sảnh.
- ✅ Mobile, số áo: `src/features/players/ShirtNumberSheet.tsx` (lưới 1–99, nút ghi "Nhận số x" hoặc "Đổi số với <tên>", sau khi lưu báo rõ ai mặc số nào), dòng "Số áo" trong hồ sơ cầu thủ, `src/components/ShirtNumber.tsx` (`NumberedName`) ở danh sách cầu thủ, bảng xếp đội hình và màn trước trận.
- ✅ Mobile, trận đấu: `useMatchAppearance(matchId)` hỏi một lần mỗi trận; `PlayerToken` vẽ màu áo, hoa văn và số áo, thủ môn mặc áo thủ môn; `Scoreboard` thêm áo nhỏ cạnh tên hai đội; khi chưa có dữ liệu thì vẽ như cũ (cyan / ink, số từ khung trận).
- ✅ `apps/mobile/AGENTS.md`: thêm route `/kit` và ngoại lệ về màu (màu áo là dữ liệu đội, chỉ tô lên hình áo).
- ✅ 2026-12-22 (bổ sung, logic.md 6.6 UI6) Mobile, số áo trên sơ đồ đội hình: `src/components/LineupPitch.tsx` viết số áo **trong hình tròn** của cầu thủ (dải mực ở chân hình tròn, số trắng cỡ 12, cùng kiểu số với trận đấu; mã vị trí dời lên phần cyan, cỡ chữ giữ nguyên); chưa có số thì hiện "–"; ô trống và cầu thủ đã lưu nhưng chưa tải được thẻ không hiện số. `LineupPitch` chỉ dùng ở bảng xếp đội hình (`SquadScreen`) và màn trước trận (`PreMatchScreen`), cả hai vẽ đội của người chơi nên số lấy từ thẻ (`shirtNumber`); không màn nào vẽ đội hình đối thủ bằng sơ đồ này. Trình đọc màn hình đọc thêm "số áo x" (`squad.tokenNumberedA11y`, `squad.slotNumberedA11y`). Ô giữ nguyên kích thước 68 × 51 nên không che thêm gì ở các sơ đồ đứng sát nhau; phương án huy hiệu ở góc hình tròn bị loại vì huy hiệu của thủ môn che bảng tên trung vệ đứng ngay phía trước (3-5-2, 3-4-3, 5-4-1 trên máy rộng 360). Đo bằng số đo thật của phông: mã vị trí rộng nhất (CDM, 20,5 điểm) cách vành trong 1,5 điểm; số rộng nhất (44, 11,0 điểm) cách vành trong 1,1 điểm. `npx tsc --noEmit`, `npx expo lint`, `node scripts/check-i18n.js --strict` đều đạt. Chưa nhìn trên app thật: mới xem qua một bản dựng tĩnh HTML dùng đúng hai phông của app.

Test:

- `node --test test/kit-shirt-number.test.js`: 32 / 32 đạt (KT1–KT9, SN1–SN7, `TeamService` và `PlayerService` với kho giả, subscriber với manager giả, bản client `apps/mobile/src/lib/kit.ts` khớp màu, ngưỡng và thông báo của server).
- Bộ test cũ chạy lại: `team-name` 17 / 17, `player-style` 13 / 13, `match-squad-identity` 8 / 8, `game-modes` 31 / 31, `shop` 12 / 12, `special-only-skills` 4 / 4.
- `npx tsc --noEmit -p tsconfig.json` ở `apps/server`: 0 lỗi. `npx tsc --noEmit` ở `apps/mobile`: 0 lỗi. `npx expo lint` ở `apps/mobile`: 0 lỗi, 0 cảnh báo.
- Kiểm tra trên DB thật bằng script (phần ghi nằm trong một transaction luôn huỷ): 19 trận đã lưu, trận nào cũng đủ số cho mọi cầu thủ ra sân, số không trùng trong một đội, áo hai đội không trùng màu; đổi số, nhận số trống, 404 với cầu thủ của người khác, chỉ mục từ chối số trùng, điền số thiếu, subscriber khi lưu một và nhiều cầu thủ đều đúng; sau khi huỷ, `user_players` giống hệt trước đó.
- Route đã đăng ký: gọi không kèm token tới `GET /teams/7/kit`, `GET /teams/matches/20/appearance`, `PATCH /players/1/shirt-number` đều trả 401 (trước khi có code là 404).

Chưa kiểm tra:

- Chưa chạy app trên máy thật / giả lập (không được bật Metro): hình áo, hoa văn trên cầu thủ trong trận, màn `/kit` và bảng chọn số mới chỉ qua tsc, lint và một bản dựng tĩnh bằng HTML.
- Chưa gọi các API mới kèm token qua HTTP (backend cổng 3002 đã tắt lúc kiểm tra); luồng service đã chạy trên DB thật như trên.

Còn để ngỏ:

- Đưa `appearance` vào thẳng chi tiết trận (`GET /matches/:id`) để bớt một lần gọi: cần một dòng trong `match.controller.getById`, làm khi thư mục match rảnh.
- Cầu thủ đá chính nhưng trái vị trí lấy số trống nhỏ nhất (ví dụ thẻ CAM đá ô CM có thể nhận số 7 thay vì 10); có thể thử số ưa thích của chính thẻ trước.
- Ngưỡng đang dùng: trùng màu ΔE < 40, hoặc < 60 khi hai màu đậm cùng tông (KT5b, thêm 2026-12-23), hoa văn cần hai màu cách nhau ≥ 15, số áo cần tương phản ≥ 3. Server nhận mọi màu `#RRGGBB`, mobile chỉ đưa 16 màu.

**Cập nhật 2026-12-23, KT5b trùng tông** (logic.md 6.6): đợt rà bản web thấy áo đỏ sẫm và áo đỏ / sọc ngang đỏ không được coi là trùng (41, ngưỡng 40). Thêm luật cùng tông ở `team-kit.util.ts` và bản sao `apps/mobile/src/lib/kit.ts`. Đã chạy: `kit-shirt-number.test.js` 33/33 (thêm test KT5b và so khớp `coloursClash` của hai bản trên 16 × 16 màu); `tsc` server và mobile 0 lỗi; `expo lint` tệp `lib/kit.ts` 0 lỗi; script đọc DB: 31 đội có áo đã lưu, 0 đội áo nhà trùng áo khách theo luật mới; trận 23 và 25 giờ đội khách đổi sang áo sân khách. Chưa nhìn lại trên app.
- Đội có hơn 99 cầu thủ: người thứ 100 trở đi không có số (hiện "–").

## Phase 40 – Chỉ đạo cá nhân: kèm 1 đối 1, tiền đạo ở lại phía trên và 10 nhóm khác (2026-12-22)

> Yêu cầu: "thêm chỉnh chiến thuật hóa cá nhân => như chỉ định ai kèm 1vs1 ai, tiền đạo không cần lùi về thủ ... hãy lên kế hoạch liệt kê ra mọi cases có thể rồi tiến hành". Đặc tả: logic.md 7.8 (PI, IG, IT, DS, MM, IA, IU, IM).

Nguyên tắc làm: không chỉ đạo thì hash trận không đổi (PI1); mỗi bước engine đo A/B riêng rồi mới sang bước sau; mọi con số ở bảng IT là giá trị khởi điểm.

| Bước | Việc | Tệp chính | Trạng thái |
|---|---|---|---|
| 40.0 | Đặc tả: 12 nhóm chỉ đạo, bảng vị trí áp dụng, hiệu ứng và giá phải trả, các case của "ở lại phía trên" (DS1–DS8) và "kèm 1 đối 1" (MM1–MM16), API, giao diện, cách đo | logic.md 7.8 | ✅ |
| 40.1 | Danh mục, chuẩn hoá, kiểm tra PI10, đổi mục tiêu kèm MM1, và các hàm thuần engine sẽ gọi (bảng IT, DS, MM). `node --test test/player-instructions.test.js`: 70 / 70; server `tsc`: 0 lỗi; chưa có gì nối vào engine | `team/player-instructions.ts`, `match/match-player-instruction.util.ts`, `test/player-instructions.test.js` | ✅ |
| 40.2 | Lưu và API: cột `teams.player_instructions` (migration thêm cột, chạy sau khi sao lưu), `GET / POST /api/v1/tactics`, đưa chỉ đạo vào đội hình trận, `GET /api/v1/matches/:id` | `team.entity.ts`, `team.service.ts`, `team.repository.ts`, `match.service.ts`, `match-lineup.util.ts`, `match-types.ts` | 🟡 2026-12-23: code và test đã kiểm (`player-instructions-api` 17/17; phần đội hình trận và `GET /matches/:id` trong `player-instructions-match` 41/41; server `tsc` 0 lỗi). Chưa kiểm: migration đã chạy trên DB thật hay chưa, và API trên server đang chạy (đợt kiểm này không đụng DB, không khởi động server) |
| 40.3 | Engine lớp A – xu hướng: bảng IT vào hồ sơ AI (`aiProfileBase`), trọng số áp sát, độ liều khi tắc, hao thể lực, dời đội hình khi có bóng, trọng số vào vòng cấm. `sim:batch --instructions`. Đo IM1 + A/B từng lựa chọn | `match-player-instruction.util.ts` (mới), `match-projection.util.ts`, `match-decision.util.ts`, `match-duel.util.ts`, `match-tactics-shape.util.ts`, `simulation-lab/` | 🟡 2026-12-23: các móc lớp A có đủ ở `91aa0b9`: `player-instructions` 71/71, bộ test engine (`test/match-*.test.js`) 511/511, IM1 200/200 trận hash giống baseline. A/B 60 trận mỗi nhánh (logic.md 7.8 "Kết quả đo"): thấy đúng chiều ở `press_more`, `hold_shape`, `stay_back`, `stay_wide`, `cut_inside`, `shooting: more`, `crossing`, `edge`, `in_behind`, `come_short`, `passing: risky`; chưa thấy tác dụng ở `shooting: less`, `dribbling`, `hard`, `careful`, `into_box`, `get_forward`, `passing: safe` (để lại cho đợt cân bằng) |
| 40.4 | Engine lớp B – hỗ trợ phòng ngự: `stay_forward` (DS1–DS5), `come_back` (DS6–DS8) trong AI phòng ngự. Đo A/B | `match-defensive-ai.util.ts` | ✅ 2026-12-23, nối và đo xong: DS1–DS8 trong AI phòng ngự, logic nằm ở `match-player-instruction.util.ts`; 16 test DS (`test/player-instructions-defending.test.js`); bộ test engine 511/511; IM1 200/200 trận hash giống baseline. A/B ST 60 trận: `stay_forward` độ sâu khi mất bóng + 2,1 m, tỉ lệ khung áp sát × 0,56, quãng chạy − 10 %, thể lực cuối trận + 3,6 (độ sâu khi bóng ở nửa sân nhà chưa đo riêng); `come_back` độ sâu − 12,1 m, quãng chạy + 20 %, thể lực − 2,0 |
| 40.5 | Engine lớp C – kèm người: `man` (MM1–MM16), `tight`. Đo A/B: khoảng cách tới mục tiêu, số lần mục tiêu nhận bóng, bàn thua | `match-defensive-ai.util.ts`, `match-projection.util.ts` | ✅ 2026-12-23, nối và đo xong; cỡ hiệu ứng chưa đạt mục tiêu IM2, để cho đợt cân bằng: MM3–MM15 và `tight` trong AI phòng ngự và projection; 14 test MM / `tight` (cùng tệp test, tổng 30); bộ test engine 511/511; IM1 200/200 trận hash giống baseline. A/B CB kèm ST 60 trận: khoảng cách trung vị tới mục tiêu 9,4 → 4,6 đv (mục tiêu ≤ 4), mục tiêu có bóng 2,9 → 2,7 lần / trận và bàn thua 1,38 → 1,52 (cả hai trong sai số); `tight`: khoảng cách kèm − 0,18 đv (mục tiêu − 0,5) |
| 40.6 | Lệnh trong trận `instructions` (PI9): hàng đợi lệnh, replay log, REST alias, socket | `match-commands.util.ts`, `match.service.ts`, `match.controller.ts` | ✅ 2026-12-23, theo test: `player-instructions-match` 41/41, gồm PI9 (hàng đợi lệnh, giới hạn tần suất riêng, replay log, alias `PATCH`, từ chối theo PI10). Chưa thử qua socket / HTTP trên server đang chạy |
| 40.7 | Mobile: bảng chỉ đạo ở Đội hình (IU1–IU3), cặp kèm ở màn trước trận (IU4), thẻ "Cá nhân" trong trận (IU5), nét nối người kèm – mục tiêu (IU6); bản sao danh mục + test so hai bản | `apps/mobile/src/lib/playerInstructions.ts`, `lib/matchMarking.ts`, `components/instructions/`, `features/squad/`, `match/`, `apps/server/test/player-instructions-mobile.test.js` | 🟡 2026-12-23: code xong IU1–IU3, IU5, IU6; IU4 làm một phần (danh sách cặp kèm theo mục tiêu đã lưu và đổi mục tiêu; chưa chọn đích danh được vì trước giao bóng không có API trả đội hình đối thủ). Kiểm bằng mobile `tsc` 0 lỗi, `expo lint` sạch, `check-i18n --strict` đạt, test so hai bản danh mục 18/18. **Chưa xem chạy trên máy hay web** (BE 3002 và Expo 8081 tắt suốt buổi). Chỗ khác đặc tả: logic.md 7.8 IU, mục "Bản dựng mobile" |
| 40.8 | Đo tổng: batch 200 trận không chỉ đạo (hash), batch có rải chỉ đạo (bàn thắng 2,2–3,2), bảng IM3; ghi kết quả vào logic.md 7.8 | logic.md | 🟡 2026-12-23: batch 200 trận không chỉ đạo: hash giống baseline (sau 40.4 và sau 40.5). A/B 24 lựa chọn × 60 trận: 2,05–2,85 bàn / trận. Batch 200 trận, cả 10 cầu thủ đội nhà mang một bộ chỉ đạo trộn: 2,73 bàn / trận, điểm số đội nhà 0,41 (không chỉ đạo: 2,57 và 0,495). Kết quả ghi ở logic.md 7.8. Chưa làm: bảng IM3 cho từng lựa chọn (60 trận mỗi nhánh chưa đủ để so ± 0,08) |
| 40.9 | Giai đoạn 2 (sau đợt này): `keeper`, `duties`, chỉ đạo của đối thủ sinh tự động, chỉ đạo với cầu thủ đối phương cho cả đội, `roam` | – | ⬜ |

Thứ tự và phụ thuộc: 40.1 → 40.2 → 40.3 → 40.4 → 40.5 → 40.6 nối tiếp (cùng đụng engine, mỗi lúc chỉ một tiến trình đo). 40.7 làm song song từ khi 40.2 chốt hợp đồng API. Phần engine bắt đầu sau khi Phase 38 (phễu tuyến giữa) ghi baseline mới và Phase 36 (người dùng yêu cầu làm trước) đã vào repo, để các thay đổi không đo lẫn vào nhau.

## Phase 41 – Tên tiếng Anh cho mọi nhân vật và đội bóng (2026-12-22)

> Yêu cầu: "chuyển tất cả nhân vật, đội bóng thành tiếng anh". Đặc tả: logic.md 29.1 (EN1–EN12).

| Bước | Việc | Tệp chính | Trạng thái |
|---|---|---|---|
| 41.1 | Bảng đối chiếu tên cũ → mới: nhân vật, 50 đội, ngôi sao đối thủ, địa danh hư cấu | `story/names.md` | ✅ 25 nhân vật, 42/46 tên đội, 41/43 ngôi sao, 16 địa danh |
| 41.2 | Áp vào truyện tiếng Việt, hồ sơ cốt truyện, chương mẫu, danh sách `names` của ảnh truyện | `story/story.md`, `story/bible.md`, `story/story.sample.md`, `story/art/manifest.json` | ✅ truyện vẫn đọc ra 5 chương × 50 màn, 0 lỗi; 565 câu thoại giữ nguyên chân dung, 78 thẻ cảnh giữ nguyên ảnh nền |
| 41.3 | Du đấu: tên thành phố và bộ sinh tên cầu thủ không dấu | `campain/tour.config.ts` | ✅ 15 thành phố, 17/59 tên đội du đấu, bộ tên cầu thủ không dấu; thêm `englishName` cho từng nước |
| 41.4 | Đội khởi đầu, phần mở đầu, nhãn huy hiệu còn tên tiếng Việt | `team/starter-squad.config.ts`, `apps/mobile/src/onboarding/` | ✅ cảnh mở đầu (Steel Wall, 7 tên áo), trợ lý Hannah ở phần hướng dẫn; đội khởi đầu không có tên riêng tiếng Việt. Nhãn 12 huy hiệu là từ chung, dịch ở Phase 42 |
| 41.5 | Test: truyện đọc không lỗi, luật tên đội, khoá chương / màn không đổi; không còn tên riêng có dấu tiếng Việt trong dữ liệu | `apps/server/test/` | ✅ `story-names` 10/10, `team-name` 17/17, `game-modes` 31/31 (chạy lại độc lập: 58/58) |

Kết quả và việc còn lại (2026-12-22):
- Tên HLV mặc định "Huy" giữ nguyên (giá trị dự phòng, có test và dữ liệu đang dùng); muốn đổi thì xem `story/names.md` mục 11. → Đã bỏ ở Phase 45: không còn tên mặc định.
- Tiến độ Story không mất: khoá chương và 50 khoá màn không đổi (có test).
- EN10 chưa đúng với code: tên đã lưu của đội sinh tự động chỉ được cập nhật khi có người bắt đầu một màn của nước / chương đó. Đã thêm cập nhật tên khi spec không đổi; phần đồng bộ lúc server khởi động làm ở Phase 43.
- Đội trong truyện có `quoc_gia: vietnam` vẫn sinh cầu thủ tên Việt không dấu (EN8), nên "Red Hill Cement" có ngôi sao tên Anh giữa các đồng đội tên "Nguyen Minh Khoa". Muốn khớp hẳn cần một bộ tên riêng cho đội trong truyện; chưa làm.
- Trận đã tạo giữ đội hình đã lưu (tên cũ) cho tới khi đá lại.
- Chưa kiểm: chưa chạy với server và DB thật; chưa chạy lại script vẽ ảnh truyện với tên mới.

## Phase 42 – Màn Cài đặt và hai ngôn ngữ trên app (2026-12-22)

> Yêu cầu: "Trên UI thêm setting và ở setting có chỉnh mode tiếng việt, english (sau này sẽ có update thêm ở setting)". Đặc tả: logic.md 29.2 (LG1–LG3, LG5, LG7), 29.3 (SE1–SE3).

| Bước | Việc | Tệp chính | Trạng thái |
|---|---|---|---|
| 42.1 | Hạ tầng: từ điển theo tính năng, `t()`, lưu ngôn ngữ, ngôn ngữ mặc định theo máy, định dạng số, header `Accept-Language`, bảng thuật ngữ | `apps/mobile/src/i18n/`, `lib/apiClient.ts`, `lib/queryClient.ts`, `hooks/useSocketSession.tsx`, `app/_layout.tsx` | ✅ tsc 0 lỗi, lint 0 cảnh báo; chưa xem trên máy thật |
| 42.2 | Màn Cài đặt dựng từ danh sách mục; bánh răng ở Sảnh; nút đổi ngôn ngữ ở màn đăng nhập | `app/(game)/settings.tsx`, `features/settings/`, `features/hub/HubScreen.tsx`, `features/auth/LoginScreen.tsx` | ✅ chưa xem trên máy thật |
| 42.3 | Chuyển 1.218 chuỗi còn lại (74 tệp) vào từ điển, năm nhóm không chung tệp nguồn và không chung tệp từ điển: (1) Sảnh, mở đầu, hướng dẫn, khung app; (2) cầu thủ, chỉ số, thẻ tập; (3) đội hình, chiến thuật, style cầu thủ; (4) chợ và các chế độ chơi; (5) trận đấu và áo đấu. `ui`, `auth`, `settings` đã xong ở 42.1–42.2 | toàn bộ `apps/mobile/src` | ⏸ **Dừng theo yêu cầu người dùng (2026-12-22 16:21: "dừng các task i8n").** Lúc dừng: 1.150 khoá, không còn chuỗi tiếng Việt viết thẳng trong mã (`check-i18n --strict` qua), `tsc` 0 lỗi, `expo lint` 0 cảnh báo, hai test server đọc bản sao mobile 45/45. Chưa làm: năm agent chưa kịp rà lượt cuối (chữ đọc lúc nạp module, component ghi nhớ), chưa gộp thuật ngữ mới vào `GLOSSARY.md`, chưa ai đọc duyệt bản dịch tiếng Anh, chưa xem trên máy thật |
| 42.4 | Test hai ngôn ngữ cùng bộ khoá; script quét chuỗi tiếng Việt còn viết thẳng (`npm run check-i18n`, thêm `--strict` khi 42.3 xong); `npx expo lint`, `npx tsc --noEmit`. Hai test server đọc bản sao mobile (`player-style`, `kit-shirt-number`) nạp qua `apps/server/test/helpers/mobile-module.js`, dùng từ điển thật | `apps/mobile`, `apps/server/test` | ✅ script và hai test đã có; `--strict` qua lúc 16:40 ngày 2026-12-22 |

Thứ tự: 42.1 và 42.2 chỉ thêm tệp mới và sửa nhỏ, làm ngay. 42.3 sửa gần như mọi màn hình nên chỉ bắt đầu khi phần mobile của Phase 39 (áo đấu, số áo) đã xong; giao diện của Phase 40 (chỉ đạo cá nhân) và Phase 36 (mobile) viết sau đó, dùng từ điển ngay từ đầu.

Kết quả 42.1–42.2 (2026-12-22):
- Không thêm thư viện: từ điển là các tệp TypeScript, mỗi mục có đủ `vi` và `en`; thiếu một ngôn ngữ hoặc gọi khoá không tồn tại là lỗi biên dịch.
- Ngôn ngữ mặc định: theo ngôn ngữ của máy cho đến khi người chơi tự chọn (máy tiếng Việt → Tiếng Việt, còn lại → English); chỉ lựa chọn của người chơi mới được lưu (`b4f.settings.language`).
- Không cài `expo-localization` (module native, phải build lại app). Ngôn ngữ máy đọc qua API có sẵn của React Native; đường đọc trên Android dùng một hằng số không có trong tài liệu chính thức, nên nếu sau này build lại app thì nên chuyển sang `expo-localization`.
- Đổi ngôn ngữ: mọi truy vấn được tải lại và socket nối lại, để chữ do server viết về đúng ngôn ngữ mới (server bắt đầu đọc `Accept-Language` ở Phase 43).
- Màn Cài đặt hiện có hai loại mục: lựa chọn và thông tin. Thêm loại mới (bật / tắt, hành động) là thêm một nhánh trong danh sách mục.
- Chưa kiểm: chưa chạy app trên máy thật hay trình giả lập; vị trí nút đổi ngôn ngữ ở màn đăng nhập và hai nút trên đầu Sảnh mới chỉ qua kiểm kiểu và lint.

## Phase 43 – Chữ từ server theo ngôn ngữ và truyện tiếng Anh (2026-12-22)

> Đặc tả: logic.md 29.2 (LG4, LG6). Người dùng chốt: "Dịch luôn cả truyện".

| Bước | Việc | Tệp chính | Trạng thái |
|---|---|---|---|
| 43.1 | Server đọc ngôn ngữ từ `Accept-Language` (request và socket); kiểm kê mọi chữ server trả cho người chơi | `apps/server/src/common/`, các module | ⏸ Dừng theo yêu cầu người dùng (2026-12-22): agent bị dừng khi chưa sửa tệp nào. Server chưa đọc `Accept-Language`; mọi chữ do server trả về vẫn là tiếng Việt ở cả hai chế độ |
| 43.2 | Dịch các chữ đó: lỗi hiện cho người chơi, nhãn mục tiêu / phần thưởng, tên và mô tả do server sinh | `apps/server/src/modules/*` | ⏸ Dừng cùng 43.1. Việc đồng bộ tên đội sinh tự động lúc server khởi động (EN10) cũng chưa làm |
| 43.3 | Truyện hai bản: parser nhận tiêu đề tiếng Anh, ghép bản Anh vào thiết lập trận của bản Việt, màn thiếu bản Anh thì dùng bản Việt; từ khoá ảnh nền tiếng Anh | `campain/story.parser.ts`, `story.catalogue.ts`, `story.paths.ts`, `story/art/manifest.json` | ⏸ Dừng cùng 43.4 (không dịch truyện thì chưa cần parser hai bản) |
| 43.4 | Dịch 5 chương (mỗi chương một agent, dùng chung bảng tên 41.1 và bảng thuật ngữ) | `story/story.en.md` | ⏸ **Dừng theo yêu cầu người dùng (2026-12-22: "dừng tất cả translate english story").** Năm agent dịch đã bị dừng khi mới đọc tài liệu, chưa viết dòng nào; repo không có `story.en.md`. Truyện hiện tiếng Việt ở cả hai chế độ ngôn ngữ |
| 43.5 | Test: mọi màn của bản Việt có bản Anh; cùng số bước hội thoại hoặc lệch có chủ ý; API trả đúng bản theo header | `apps/server/test/` | ⬜ |

## Phase 44 – Thay người (2026-12-22)

> Yêu cầu: "Thay người: engine chưa có, nên chỉ đạo đặt cho cầu thủ dự bị chưa có tác dụng." Luật đã chốt ở mục 2.2 (5 lượt, 3 lần dừng, giờ nghỉ không tính). Đặc tả: logic.md 7.9 (TN, GD, RV, KH, NR, HM, TH, LA, GT, TC, DT).

Nguyên tắc làm: không thay người thì trận đá đúng như cũ (TN1: đội không có ghế cho hash giống hệt baseline; có ghế mà không ai thay thì chỉ thêm trường `substitutions`); mọi quyết định của HLV máy là xác suất, không có ngưỡng (HM2); HLV máy nằm sau một công tắc và chỉ bật sau khi đo. Engine chưa có hiệp phụ, chấn thương, bù giờ: ba thứ đó không nằm trong phase này.

| Bước | Việc | Tệp chính | Trạng thái |
|---|---|---|---|
| 44.0 | Đặc tả: luật và cửa thay người, ghế dự bị, ai ra ai vào, thủ môn, người vào kế thừa gì, người ra giữ gì, HLV máy theo xác suất, dữ liệu khung hình, lệnh và API, yêu cầu giao diện, 50 tình huống, mục tiêu đo | logic.md 7.9 | ✅ |
| 44.1 | Dữ liệu ghế dự bị: chọn 7 người cho đội có đội hình lưu (GD3), sinh 7 dự bị cho đối thủ tự động bằng dòng ngẫu nhiên riêng (GD4), cột `matches.home_bench` / `matches.away_bench` (migration thêm cột, chạy sau khi sao lưu), ghế đi theo snapshot từng khung, cờ `--subs` cho `sim:batch` (GD5) | `match-substitution.util.ts` (mới), `match-lineup.util.ts`, `match-types.ts`, `match.entity.ts`, `match.service.ts`, `campain/generated-team.util.ts`, `simulation-lab/`, `database/migrations/` | ✅ |
| 44.2 | Lệnh `substitution` và giới hạn: payload, kiểm tra lúc nhận và lúc áp (bảng LA, TN9), 5 lượt / 3 lần dừng (TN2, TN4), chế độ `dead_ball` với `getSubstitutionStoppage` (TN3), thay và huỷ lệnh đang chờ (TN7), giới hạn tần suất riêng (LA2), replay log (LA4), alias REST và `DELETE` | `match-commands.util.ts`, `match-substitution.util.ts`, `match.service.ts`, `match.controller.ts`, `match.gateway.ts` | ✅ |
| 44.3 | Engine áp lệnh ở bóng chết: đổi người trong đội hình trước khi xếp bóng chết (TN12), người vào đứng ở đường biên rồi chạy vào (KH13, TH3), giờ nghỉ (TN5), đổi thủ môn khẩn cấp khi thủ môn bị thẻ đỏ (RV7, việc "chưa làm" của mục 1.1) | `match-tick.ts`, `match-tick-context.ts`, `match-substitution.util.ts` | ✅ |
| 44.4 | Kế thừa và chỉ đạo: ô, chiến thuật đang có hiệu lực, thể lực đầy bình, charge 0, style xét theo ô mới (KH1–KH6); chỉ đạo cá nhân đã lưu của người vào (KH7); mục tiêu kèm của anh ta và của đối thủ đang kèm người ra (KH8, KH9); số áo cho người ngồi ghế (GD8) | `match-substitution.util.ts`, `match-lineup.util.ts`, `match-player-instruction.util.ts`, `match.service.ts`, `team/team.repository.ts`, `team/match-appearance.util.ts` | ✅ |
| 44.5 | Người ra: phút thi đấu (NR3), EXP theo phút (NR5), tên người ghi bàn cho mục tiêu story (NR6) | `player/player-progress.util.ts`, `match.service.ts` | ✅ |
| 44.6 | HLV máy (HM1–HM9): nhu cầu thay theo độ mệt, phút, thẻ, tỉ số; bốc người thay thế theo độ hợp ô và OVR; thay đôi, thay ba; mọi con số ở `SUBSTITUTION_BALANCE.ai`, công tắc `enabled` mặc định tắt. Trợ lý thay người cho đội có người điều khiển (LA5) | `match-substitution-ai.util.ts` (mới), `match-substitution.util.ts` | ✅ |
| 44.7 | Dữ liệu cho app: cắt gọn ghế khi gửi client (TH6), socket `match:substitution` (TH5), `match:command_cancelled`, `GET /matches/:id` thêm `substitutions` và `pendingSubstitutions` (TH7) | `match-client-snapshot.util.ts`, `match.gateway.ts`, `match.service.ts` | ✅ |
| 44.8 | Test: từng tình huống của bảng TC có test hoặc ghi rõ lý do chưa có; `getSubstitutionStoppage` khớp engine trên mọi khung của nhiều trận; trung tính (DT1, DT2); phát lại ra cùng hash (DT3); test cũ nào lệch mẫu thì ghi lại | `apps/server/test/match-substitution*.test.js` | ✅ |
| 44.9 | Đo: `sim:batch -- --subs` 200 trận theo bảng DT4 (lượt thay mỗi phe, thời điểm, thể lực cuối trận, bàn thắng 2,2–3,2); cân `SUBSTITUTION_BALANCE.ai` rồi mới bật `enabled`; ghi kết quả vào logic.md 7.9 | `simulation-lab/`, logic.md | ⬜ |
| 44.10 | Mobile: thẻ "Thay người" trong trận, xếp và huỷ lệnh, trạng thái lệnh, thông báo và hoạt cảnh ra / vào sân, công tắc trợ lý, danh sách cuối trận (GT1–GT4, GT6–GT9) | `apps/mobile/src/features/match/`, `components/TacticsControls.tsx`, `hooks/useSocketSession.tsx`, `i18n/` | 🟡 2026-12-23: code xong GT1–GT4, GT6–GT9 (`apps/mobile/src/match/MatchSubstitutions.tsx`, `SubstitutionLayer.tsx`, `MatchResult.tsx`, `lib/substitutions.ts`, `hooks/useMatchCommandFeed.ts`, `i18n/locales/substitutions.ts`). Kiểm bằng mobile `tsc` 0 lỗi, `expo lint` sạch, `check-i18n --strict` đạt, `test/substitution-mobile.test.js` 5/5 (đọc khung thật, luật so với server, bảng lý do từ chối, trạng thái lệnh). Trên server đang chạy: đã gọi thật `GET /matches/:id`, `POST …/substitutions` (từ chối `no_bench`, bật / tắt trợ lý), `DELETE …/commands/:id` và nghe socket. **Chưa xem màn hình nào chạy, và chưa có lượt thay người thật nào qua server đang chạy**: tài khoản thử chỉ có 11 thẻ nên không có ghế dự bị. Chỗ khác đặc tả: logic.md 7.9 GT, mục "Bản dựng mobile" |
| 44.11 | Để sau: hiệp phụ (lượt thứ 6, lần dừng thứ 4), bù giờ, điểm trận từng cầu thủ, người ra đi bộ ra biên trong mô phỏng | – | ⬜ |
| 44.12 | Bộ lọc lỗi HTTP (ER1, logic.md 7.9): thêm `reason` / `retryAfterFrames` vào lỗi từ chối; `stack` và nguyên văn lỗi bất ngờ chỉ gửi khi `NODE_ENV` là `development` / `test`; lỗi 5xx ghi log ở server | `src/common/filters/exception.filter.ts`, `test/exception-filter.test.js` | ✅ 2026-12-23: test 4/4; `tsc` 0 lỗi; gọi thật backend 3002 (đang `development`): từ chối thay người ở trận không có trả 404 kèm `reason: "match_not_found"`. Chưa thử với `NODE_ENV=production` trên server chạy thật (chỉ test). Còn lại: app đọc `reason` thay vì dò nguyên văn lời server |

Thứ tự và phụ thuộc: 44.1 → 44.2 → 44.3 → 44.4 → 44.5 → 44.6 nối tiếp (cùng đụng engine và hàng đợi lệnh). 44.7 chốt hợp đồng dữ liệu cho 44.10, nên mobile bắt đầu được ngay khi 44.7 xong. 44.9 cần một tiến trình đo riêng và làm sau cùng của phần server. Phần server (44.1–44.8) được dựng trên bản sao ngoài repo, đặt trên nền Phase 36, và giao dưới dạng một patch, vì engine đang được sửa bởi các việc khác; đưa patch vào repo và chạy migration là một bước riêng.

Tình trạng 2026-12-23: phần server 44.1–44.8 **đã dựng xong trên bản sao ngoài repo và nằm trong một patch chờ đưa vào repo** (`phase44-server.patch` kèm `NOTES.md`, trong thư mục `subs` của scratchpad phiên làm việc; 27 tệp, 7 tệp mới). Patch đã được đưa vào repo cùng ngày (xem đoạn "Đã vào repo" bên dưới), nên 44.1–44.8 ghi ✅. Kết quả trên bản sao:

- Nền `91aa0b9`: `tsc --noEmit` sạch; `test/match-substitution.test.js` 23/23; `test/match-substitution-service.test.js` 4/4; bộ `test/match-*.test.js` 538/538. Không test cũ nào phải sửa.
- Trung tính (DT1, DT2): 8 trận, 2 939 khung, không thay người thì từng khung giống hệt code gốc; có ghế mà không ai thay thì chỉ thêm trường `substitutions`.
- HLV máy: ba lượt đo thử 12 trận, bộ số cuối cho 2,75 lượt thay mỗi phe mỗi trận, phút trung bình 70,6 (logic.md 7.9 DT). Công tắc `SUBSTITUTION_BALANCE.ai.enabled` vẫn tắt.
- Patch áp được lên `5d66d14` (`git apply --check --directory=apps/server`). Áp thử lên bản sao của `75444b0` (cùng `apps/server` với `5d66d14`): `tsc` sạch, bộ engine cộng ba tệp test chỉ đạo cá nhân 680/680.

Đã vào repo 2026-12-23: `git apply --directory=apps/server` lên cây đang có lớp B và C của chỉ đạo cá nhân (Phase 40); 27 tệp, 7 tệp mới. Vì repo đặt `core.autocrlf=true`, `git apply` ghi các tệp ra với CRLF; 27 tệp đã được trả về LF như phần còn lại của cây. Kiểm lại trên repo sau khi áp:

- `npx tsc --noEmit -p tsconfig.json`: sạch.
- `test/match-substitution.test.js`, `test/match-substitution-service.test.js` chạy cùng bốn tệp test chỉ đạo cá nhân, `kit-shirt-number`, `team-name`, `game-modes`: 272/272.
- Bộ `test/match-*.test.js`: 538/538.
- `sim:batch` 200 trận: "Hash mọi trận GIỐNG HỆT baseline" (baseline ghi 2026-12-22T10:09:55Z), tức cả Phase 44 lẫn lớp B, C của Phase 40 không đổi trận thường.
- Migration `AddMatchBench1788700800000` đã chạy trên `fifam_dev` sau khi sao lưu bảng `matches` (23 dòng): thêm `home_bench`, `away_bench` (JSON, cho phép NULL); số dòng giữ nguyên.

Chưa kiểm: chưa có lần gọi API hay socket nào trên server đang chạy (test dùng kho dữ liệu giả); các tình huống TC 11, 29, 32, 33, 40, 41 chưa có test, TC 15, 46, 48 mới có một phần.

Còn lại: 44.9 (batch 200 trận với `--subs`, cân `SUBSTITUTION_BALANCE.ai`, rồi mới quyết định bật HLV máy; làm sau đợt cân bằng Phase 46 vì đợt đó đổi thể lực và nhịp trận); 44.10 (mobile).

## Phase 45 – Tên HLV thật thay cho "Huy" (2026-12-22)

> Yêu cầu: "Tên HLV mặc định vẫn là "Huy" => lấy tên hlv người dùng đặt khi mới tạo acc". Đặc tả: logic.md 1.9 (OB7).

Nguyên nhân: tên HLV người chơi đặt khi lập CLB không bị mất ở đường nào. "Huy" hiện ra ở những CLB có `teams.manager_name` trống (tài khoản lập trước khi có màn đặt tên), vì server và app mỗi bên có một hằng số dự phòng "Huy".

| Bước | Việc | Tệp chính | Trạng thái |
|---|---|---|---|
| 45.1 | Rà mọi đường điền `{hlv}` hoặc hiện tên HLV: truyện (lời dẫn, hội thoại trước và sau trận, giới thiệu ngôi sao), kết quả màn, phần mở đầu, hướng dẫn, dòng HLV ở Sảnh | server `campain/`, `auth/`, `team/`; app `components/StoryDialogue.tsx`, `tutorial/`, `features/hub/`, `match/` | ✅ tên đã lưu đến đủ mọi đường; "Huy" hiện ở 4 đường khi đội chưa có tên (truyện do server điền, hội thoại trong app, hướng dẫn, Sảnh); 1 đường hiện nguyên `{hlv}` (lời kết màn dạng chữ thường, chỉ dùng khi màn không có hội thoại kết) |
| 45.2 | Bỏ tên mặc định; mỗi bên một nơi quyết định: tên HLV của đội → tên tài khoản → từ chung "HLV" / "Coach" | server `team/team-name.util.ts` (`resolveManagerName`), `campain/story.parser.ts`, `campain/game-modes.service.ts`; app `lib/story.ts`, `hooks/useTeam.ts` (`useManagerName`), `i18n/locales/modes.ts` | ✅ |
| 45.3 | App: hội thoại truyện, hướng dẫn và Sảnh đọc tên qua `useManagerName()`; lời kết màn dạng chữ thường được điền `{hlv}` và `{doi_nha}` | `components/StoryDialogue.tsx`, `tutorial/TutorialProvider.tsx`, `features/hub/HubScreen.tsx`, `match/StageResultExtras.tsx` | ✅ `tsc` 0 lỗi, `expo lint` 0 cảnh báo, `check-i18n --strict` qua (1.153 khoá); chưa xem trên máy thật |
| 45.4 | Migration điền `teams.manager_name` bằng tên tài khoản cho CLB của người chơi còn trống tên; tên tài khoản không qua luật tên HLV thì để trống; `down` không làm gì (không phân biệt được tên vừa điền với tên người chơi tự đặt, khôi phục thì dùng bản sao lưu) | `database/migrations/1788614400000-BackfillTeamManagerName.ts` | ✅ đã chạy trên `fifam_dev`, điền 1 dòng |
| 45.5 | Test: đội có tên HLV; thiếu tên nhưng có tên tài khoản; thiếu cả hai; migration; bản sao ở app theo ngôn ngữ; hội thoại kết quả trận gửi đi còn nguyên `{hlv}` cho app điền | `apps/server/test/team-name.test.js`, `game-modes.test.js` | ✅ `team-name` 22/22, `game-modes` 32/32, `story-names` 10/10; `tsc` server 0 lỗi |
| 45.6 | Tài liệu | logic.md 1.9 (OB7), `story/names.md` (bảng nhân vật, mục 11), `story/story.md` (hướng dẫn đầu tệp), `story/bible.md` | ✅ |

Kết quả và việc còn lại (2026-12-22):
- Người chơi đã đặt tên HLV luôn thấy tên đó. Tài khoản cũ chưa có tên HLV thấy tên tài khoản. Từ chung chỉ hiện khi không có cả hai.
- Sảnh: có tên thì hiện "HLV <tên>"; chỉ còn từ chung thì hiện một chữ "HLV" / "Coach", không lặp hai lần.
- Từ chung phía server luôn là "HLV": server chưa đọc `Accept-Language` (43.1 dừng) và truyện chỉ có bản tiếng Việt. Hàm đã nhận tham số ngôn ngữ, khi có truyện tiếng Anh chỉ cần truyền vào. App chọn từ theo ngôn ngữ đang dùng.
- Migration trên `fifam_dev` (chỉ có 1 migration chờ chạy, đã đọc trước; bảng `teams` được sao lưu ra ngoài repo trước khi chạy): trước 27 đội, 25 trống tên, 2 có tên; sau 27 đội, 24 trống tên, 3 có tên. Trong 5 CLB của người chơi có 3 CLB trống tên: 1 được điền, 2 để trống vì tên tài khoản có chữ số hoặc dấu gạch dưới (không qua luật tên HLV); hai CLB này vẫn hiện tên tài khoản lúc hiển thị. 22 đội còn lại (16 đội sinh tự động không có tài khoản, 6 đội loại BOT) không bị đụng tới.
- Route cũ `POST /teams/club/:clubId` vẫn tạo đội không có tên HLV; app không gọi route này, và đội như vậy hiện tên tài khoản.
- Chưa kiểm: chưa xem trên app thật hay trình giả lập; server không chạy lúc làm nên chưa gọi thử API nào; việc đổi ngôn ngữ làm đổi từ chung trong app mới qua test trên Node, kiểm kiểu và lint.

## Phase 46 – Cân bằng trận đấu (2026-12-23)

> Người dùng duyệt: "Làm mục 1, 2, 3 và 6 thành một đợt cân bằng ngay sau Phase 36, trước khi chạy tiếp phễu bước 4–7". Bốn việc: ít cú sút mà quá trúng đích; ít lần vào vòng cấm; quá ít tranh chấp (tắc bóng, lỗi, thẻ vàng, phạt góc); dẫn bóng lấn át các tuyến vào 1/3 cuối. Đặc tả: logic.md 30 (BL1–BL15).

Nguyên tắc làm: mọi luật là xác suất theo chỉ số, không hạn mức, không ép lỗi; mỗi bước đổi một đòn bẩy rồi đo batch 200 trận (`sim:batch`, 2 worker); mọi con số nằm trong đối tượng cân bằng có ghi chú đo với cái gì. Engine được sửa trên một bản sao ngoài repo và giao dưới dạng một patch (engine đang được sửa bởi các việc khác); đưa patch vào repo và ghi baseline là một bước riêng.

| Bước | Việc | Tệp chính | Trạng thái |
|---|---|---|---|
| 46.0 | Đo trước khi sửa: batch 200 trận và bốn probe 30 trận (cú sút, tranh chấp, đường dẫn bóng và vòng cấm, bóng hai và lỗi theo vùng); ghi nguyên nhân có số liệu | logic.md 30.1 | ✅ |
| 46.1 | Tranh chấp với người có bóng: đón đường dẫn bóng (BL1), tranh chấp lúc nhả bóng do người kèm sát (BL2), điểm dẫn bóng tính rủi ro bị đón (BL3) | `match-challenge.util.ts` (mới), `match-tick-action.ts`, `match-tackle.util.ts`, `match-loose-ball.util.ts` | ✅ trong patch: BL1, BL2 (thêm tranh chấp ở chạm bóng đầu tiên); BL3 không code |
| 46.2 | Lỗi và thẻ (BL4); tranh bóng 50/50 (BL5) nếu số lỗi chưa vào khoảng | `match-tackle.util.ts`, `match-loose-ball.util.ts` | ✅ trong patch: BL4 (thêm lỗi sau khi bị vượt qua), BL5 |
| 46.3 | Phạt góc: tranh chấp theo xác suất và cú đánh đầu neo vào xG (BL7), rồi bóng chạm hậu vệ ra biên ngang (BL6: chắn sút, thủ môn đẩy, phá bóng, chắn tạt) | `match-setpiece.util.ts`, `match-corner-duel.util.ts` (mới), `match-rebound.util.ts`, `match-pass-flight.util.ts` | ✅ trong patch |
| 46.4 | Vào vòng cấm: người giữ điểm trong vòng cấm chạy thật (BL8); tạt / căng ngang (BL9) và bóng hai (BL10) nếu đo thấy còn thiếu | không còn tệp nào | BL8 đã thử rồi bỏ (không đổi được số người trong vòng cấm); BL9, BL10 không làm |
| 46.5 | Chọn sút: thấy cửa thì có thể sút (BL11) | `match-shot-selection.util.ts` (mới), `match-attacking-ai.util.ts` | ✅ trong patch |
| 46.6 | Kết cục cú sút: trượt theo chiều cao (BL12), lao vào chắn cú sút (BL13), cả hai nằm trong phép neo xG | `match-shot.util.ts`, `match-shot-action.util.ts`, `match-shot-selection.util.ts` | ✅ trong patch |
| 46.7 | Cân lại lần cuối (BL14): bàn thắng 2,2–3,2, tỉ lệ hoà ≤ 0,32; đo seed thứ hai (20261217); đo tuyến vào 1/3 cuối bằng probe phễu | logic.md 30.6 | ✅ đo xong; **cú sút mỗi đội không đạt** (6,3–6,5 so với 9–16), xem 30.6 |
| 46.8 | Test từng luật (xác suất đổi đúng chiều theo từng chỉ số và nằm trong khoảng kẹp); test cũ lấy mẫu cả trận bị lệch thì chỉ chỉnh mẫu, giữ khẳng định, ghi từng thay đổi và lý do; chạy cả bộ test engine và `tsc`; đóng patch | `apps/server/test/match-balance*.test.js` | ✅ trong patch: 4 tệp test mới, 5 tệp test cũ chỉnh mẫu; `tsc` sạch |
| 46.9 | Đưa patch vào repo, chạy lại bộ test, ghi baseline mới, điền bảng 28.7 của phễu | `apps/server`, `test/fixtures/sim-baseline.json` | ✅ 2026-12-23: patch áp lên `0943488` (đã có Phase 44 và lớp B, C của Phase 40), 23 tệp, giữ nguyên kiểu xuống dòng của từng tệp và khớp từng byte với bản sao làm việc; `tsc` sạch; bộ `test/match-*.test.js` 574/574; mười một tệp test ngoài engine (chỉ đạo cá nhân, hiển thị mobile, áo đấu, style, tên, chế độ chơi) 294/294; `sim:batch --save-baseline` 200 trận trên repo cho đúng số của bước s9a: bàn 2,43, cú sút mỗi đội 6,29 (lệch), trúng đích 0,430, chuyền 0,827, việt vị 0,655, lỗi 10,995, thẻ vàng 2,395, thẻ đỏ 0,110, hoà 0,320. **Baseline mới đã ghi** (baseline cũ lưu ở thư mục `balance` của scratchpad). Bảng 28.7 của phễu để Phase 38 bước 7 điền |
| 46.10 | Đợt hai, mục tiêu cú sút mỗi đội 9–16: đo lại bằng probe (lượt cầm bóng chết ở đâu, ai có mặt ở 1/3 cuối, vì sao người chạy vào bị giữ lại); **BL16 theo kịp pha bóng**; thử lại nửa căng ngang của BL9; xét lại BL10 | `match-projection.util.ts`, logic.md 30.2, 30.6 | ✅ BL16 trong patch đợt hai (người theo pha bóng chạy nhanh 12 → 51 % ở 1/3 cuối); BL9 đã thử rồi bỏ; BL10 không làm (có số đo) |
| 46.11 | Đợt hai: phễu bước 4–7 (Phase 38) trên cùng bản sao; test từng luật; cả bộ test engine và `tsc`; đo seed thứ hai; đóng patch | `match-midfield-routes.util.ts`, `match-attacking-ai.util.ts`, `test/match-involved-pace.test.js`, `test/match-midfield-funnel.test.js` | ✅ patch ngoài repo; 8 test mới, 3 tệp test cũ chỉnh mẫu trận; mọi chỉ số `SIM_TARGETS` trong khoảng ở hai seed **trừ cú sút mỗi đội: 6,29 / 6,45 → 6,47 / 6,39, không đổi** (giới hạn là số lượt cầm bóng trong 240 giây, logic.md 30.6) |
| 46.12 | Đưa patch đợt hai vào repo, chạy lại bộ test, ghi baseline mới | `apps/server`, `test/fixtures/sim-baseline.json` | ✅ 2026-12-23: `phase38-server.patch` áp lên `6f232e6`, 8 tệp, giữ kiểu xuống dòng từng tệp, khớp từng byte với bản sao làm việc; `tsc` sạch; bộ `test/match-*.test.js` 582/582; `sim:batch --save-baseline` 200 trận: bàn 2,355, cú sút mỗi đội 6,468, trúng đích 0,419, chuyền 0,822, việt vị 0,680, lỗi 10,72, thẻ vàng 2,25, thẻ đỏ 0,155, hoà 0,200, **cả 9 chỉ số đạt** (khớp hàng 2.3c của logic.md 30.6). **Baseline mới đã ghi** (baseline trước lưu ở thư mục `funnel2` của scratchpad) |
| 46.13 | Đổi khoảng mục tiêu cú sút mỗi đội của `SIM_TARGETS` từ 9–16 thành 5,5–9 (đã quyết 2026-12-23, logic.md 30.5 và cuối 30.6) | `simulation-lab/sim-metrics.ts`, logic.md | ✅ cùng lúc với 46.12 |

Thứ tự và phụ thuộc: 46.1 → 46.2 trước (tranh chấp quyết định người dẫn bóng đi được bao xa, nên đổi mọi con số phía sau); 46.3 phải sửa tỉ lệ ghi bàn của phạt góc (25,7 % mỗi quả) **trước khi** làm phạt góc nhiều lên; 46.4 trước 46.5 vì có người trong vòng cấm thì cơ cấu cú sút đổi; 46.7 làm sau cùng. Phễu tuyến giữa bước 4–7 (Phase 38) chạy tiếp sau 46.9, trên các con số mới.

## Phase 47 – Đo ma trận lối chơi HLV (2026-12-23)

> Câu hỏi: trong 6 lối chơi HLV của logic.md 7.7, có lối chơi nào áp đảo hoặc bị áp đảo không, và mỗi lối chơi có đá đúng như bảng mô tả không. Chỉ đo: không sửa engine, không cân chỉnh con số nào. Kết quả đầy đủ: logic.md 7.7, khối "Kết quả đo (2026-12-22)".

Nguyên tắc làm: giữa hai ô của ma trận chỉ có `playStyle` khác nhau (cùng hai đội hình của batch thường, mỗi cặp đá đủ hai sân và đổi đội hình cho nhau, cùng bộ seed cho mọi cặp); "không lối chơi" là mục thứ bảy; mỗi lối chơi tự gặp mình làm đối chứng, ô đó phải ra 0,5 thì mới đọc các ô khác. Runner nằm ngoài repo và gọi engine như `sim:batch`; không tệp nào dưới `apps/server` hay của app bị đổi. Engine được đo là bản chụp commit `338860e` (hash khung cuối giống hệt baseline ghi ở `932aa08` trên 48/48 trận, giống `91aa0b9` trên 112/112 trận thử), tức là số liệu **trước** Phase 46.

| Bước | Việc | Tệp chính | Trạng thái |
|---|---|---|---|
| 47.1 | Runner: 7 mục × 7 (28 ô kể cả tự gặp mình), mỗi ô trên mỗi chỉ số trận là một khối 4 trận (lối chơi của hàng trên đội X sân nhà / sân khách, rồi trên đội Y sân nhà / sân khách); ghi từng trận ra tệp, bị dừng thì chạy tiếp; trận none gặp none được so hash với baseline | ngoài repo: `C:\Users\AIO\AppData\Local\Temp\claude\s\334717801126\scratchpad\style-matrix\style-matrix.js` | ✅ |
| 47.2 | Mẫu chính: chỉ số trận 0–23 của batch thường (seed 20261216), 96 trận mỗi ô, 2 688 trận | `style-matrix\results\before\chunk-*.jsonl` | ✅ 2 688 trận, 0 trận dở dang |
| 47.3 | Đối chứng và xác nhận trên 24 cặp đội hình mới (chỉ số 24–47): 7 ô tự gặp mình (672 trận) và 6 ô của Out Wide (576 trận) | `style-matrix\results\before\confirm-*.jsonl` | ✅ 7 ô tự gặp mình, 1 344 trận: 0,503 ±0,010 |
| 47.4 | Profile từng lối chơi khi gặp đội không lối chơi (61 chỉ số; hiệu tính theo từng khối so với hai đội của trận none gặp none) và profile của đối thủ trong chính các trận đó | `style-matrix\results\report-before.md` | ✅ |
| 47.5 | Tài liệu | logic.md 7.7 (khối "Kết quả đo (2026-12-22)"), `style-matrix\NOTES.md` (cách đo, mọi bảng, từng lệnh và kết quả thật) | ✅ |
| 47.6 | Đo lại bằng cùng runner sau khi patch Phase 46 vào repo (46.9), để có số liệu "sau": lệnh ở `NOTES.md` mục 7 | cùng runner, `style-matrix\results\after\` | ⬜ |

Kết quả (2026-12-23):
- Không lối chơi nào áp đảo hay bị áp đảo: 21 cặp nằm trong 0,422–0,573 điểm mỗi trận (thắng 1, hoà 0,5), không cặp nào ra ngoài 0,35–0,65. Ma trận phẳng về mặt thống kê; ô duy nhất lệch quá 2 sai số chuẩn (out wide gặp long ball 0,422 ±0,038) không lặp lại trên đội hình mới (0,557 ±0,028; gộp 0,490 ±0,025).
- Thành tích chung (576 trận mỗi lối chơi): long ball 0,522 ±0,017, quick counter 0,519 ±0,018, không lối chơi 0,510 ±0,020, long ball counter 0,506 ±0,016, possession 0,495 ±0,017, overload 0,484 ±0,013, out wide 0,464 ±0,019. Không lối chơi nào khác đội không chọn lối chơi về kết quả.
- Out Wide là lối chơi duy nhất có dấu hiệu thấp hơn mức ngang bằng, chưa đủ để kết luận: gộp 1 152 trận 0,476 ±0,011 (2,2 sai số chuẩn dưới 0,5); bàn thắng −0,25 ±0,12 so với đội không lối chơi.
- Các "điểm yếu" ghi ở 7.7 từ ma trận 20 trận mỗi ô không lặp lại ở 96 trận mỗi ô.
- Possession Game và Long Ball đá đúng mô tả. Out Wide đúng về hình dạng và số quả tạt (+0,97 ±0,19 quyết định tạt), nhưng không có thêm cú sút hay bàn thắng. Quick Counter và Overload có đúng trạng thái pressing và vị trí (hàng thủ Quick Counter +2,1 ±0,3 m; Overload +0,33 ±0,03 người phía bóng), nhưng không đoạt bóng cao hơn hay nhiều hơn. Long Ball Counter lùi sâu (−1,6 ±0,2 m) và đánh thẳng sau khi đoạt bóng, còn "thủ chắc" thì không đo ra (bàn thua −0,05 ±0,16).
- Không lối chơi nào làm đổi khoảng cách sút, số lỗi, tỉ lệ người cầm bóng bị áp sát trong 4 m, hay thể lực cuối trận (65,7–66,1).
- Giới hạn của mẫu: một cặp 96 trận chỉ thấy được chênh lệch từ khoảng 0,08; thành tích chung khoảng 0,035. Chưa đo: số lần tắc hụt, bẫy việt vị, đội hình thật, style cầu thủ, chỉ đạo cá nhân, thay người, ma trận hai đội cùng sức mạnh, ma trận đầy đủ trên chỉ số 24–47.
- Thư mục runner là thư mục tạm: cần sao `style-matrix.js`, `extra-checks.js`, `NOTES.md` và `results\report-before.*` ra chỗ khác trước khi dọn, nếu còn muốn làm 47.6.

## Phase 48 – Đội trẻ, giới hạn 50 cầu thủ, bảng xếp hạng (2026-12-25)

> Đặc tả: logic.md 1.9 OB8, 6.7, 1.10.

| Bước | Việc | Trạng thái |
|---|---|---|
| 48.1 | Đội khởi đầu 20 người (thêm 1 LB, 1 RB); đường cũ chọn CLB cũng lấy 20 người | ✅ |
| 48.2 | Ba nhóm đội hình chính / dự bị / đội trẻ: cột `bench_player_ids`, API, ghế dự bị của trận, trang Đội hình | ✅ |
| 48.3 | Giới hạn 50 cầu thủ ở gacha và điểm danh | ✅ |
| 48.4 | Bảng xếp hạng top 10: API và màn `/leaderboard` | ✅ |
| 48.5 | Cho cầu thủ rời đội (thanh lý). Chưa có, nên đội đủ 50 người không quay gacha được nữa | ⬜ |

## Phase 49 – 10 đội mặc định, màn đầu chắc thắng, cầu thủ điểm danh mới (2026-12-25)

> Đặc tả: logic.md 1.2, 1.6, 1.8 S15–S16, 1.9 OB7–OB8, 8.0 SP1.

| Bước | Việc | Trạng thái |
|---|---|---|
| 49.1 | 10 đội mặc định × 20 cầu thủ OVR 60–65, không skill; màn chọn đội | ✅ |
| 49.2 | Story C1 Màn 1 chắc thắng (`chac_thang`) | ✅ |
| 49.3 | Hao Steven (ngày 1) và Tien Ryan (ngày 7): dữ liệu, chân dung, điểm danh, hướng dẫn | ✅ |
| 49.4 | Story C1 Màn 2 cần Hao Steven trong đội hình chính (`can_cau_thu`) | ✅ |
| 49.5 | Seed tặng Hao Steven cho tài khoản đã nhận quà ngày 1 cũ | ✅ |

## Phase 50 – Lỗi 25-12, màn thường không có ngôi sao, tự nâng chỉ số (2026-12-25)

> Đặc tả: logic.md 1.8 S15, S17–S18, 1.9 TU6, 5.8 G4–G9, 5.9 SH4/SH6.

| Bước | Việc | Trạng thái |
|---|---|---|
| 50.1 | Story C1 Màn 2 chắc thắng cách biệt ≥ 3 (`chac_thang: 3`) | ✅ |
| 50.2 | Màn 1–9 của mọi chương không có cầu thủ đặc biệt; nhân vật truyện thành cầu thủ thường (`nhan_vat`) | ✅ |
| 50.3 | Lên cấp cho điểm thay vì tự tăng chỉ số; cộng bằng tay hoặc tự động, từng người hoặc cả đội | ✅ |
| 50.4 | Hướng dẫn nâng chỉ số sau Màn 2; Màn 3 chỉ vào được khi đã nâng (`can_nang_chi_so`) | ✅ |
| 50.5 | Engine: phạm lỗi ở cơ hội rõ ràng, phạt đền chỉ trong 16m, dứt điểm gần khung thành | ✅ |
| 50.6 | Mobile: vòng cấm và chấm phạt đền vẽ đúng kích thước của engine (`PitchSurface.tsx`) | ✅ |

**Phạm lỗi, phạt đền và dứt điểm (50.5).** Phạm lỗi chặn cơ hội ghi bàn rõ ràng ở ngoài vòng cấm giờ gần như luôn là thẻ đỏ (70 trên 77 lỗi trong 500 trận); trong vòng cấm là phạt đền kèm thẻ vàng nếu có ý chơi bóng, thẻ đỏ nếu không. Hậu vệ cân nhắc rủi ro này trước khi vào bóng, tuỳ khả năng đọc tình huống, tắc bóng và độ mạo hiểm. Phạt đền chỉ được thổi khi chỗ phạm lỗi nằm trong vùng 16,5 m (trước đây 26 % số quả nằm ngoài vùng), nên còn khoảng 0,2 quả mỗi trận thay vì 0,41. Khi có cơ hội rõ ràng, cầu thủ dứt điểm ở 92–94 % số pha (trước 77–79 %) và vẫn có thể chuyền khi đồng đội có cơ hội tốt hơn hẳn. Số bàn vẫn khoảng 2,3–2,5 mỗi trận; thẻ đỏ tăng từ khoảng 0,15 lên 0,32 mỗi trận, trên mốc tham khảo 0,2 của bộ đo. Luật ở logic.md 16.3, 16.4 và 25.42; baseline mô phỏng đã ghi lại.

**Còn lại:** không. Vị trí bóng phạt đền (8,4 m thay vì 11 m) đã sửa ở Phase 55.

## Phase 51 – Bù giờ, trận chắc thắng không câu giờ (2026-12-25)

> Đặc tả: logic.md 25.43 (BG1–BG4), 25.16, 1.8 S15 (d).

| Bước | Việc | Trạng thái |
|---|---|---|
| 51.1 | Engine: đếm thời gian mất, bảng bù giờ hai hiệp, đá đủ bù giờ mới thổi | ✅ |
| 51.2 | Mobile: ô "+m:ss", trạng thái và bảng "Bù giờ N phút", phút dạng 90+2' | ✅ |
| 51.3 | Màn chắc thắng: đủ cách biệt trong 90 phút + bù giờ, bỏ đồng hồ đứng ở 90 | ✅ |
| 51.4 | Baseline mô phỏng ghi lại | ✅ |

**Kiểm tra (51.3):** 277 trận giả lập có khoá `chac_thang` đều đủ cách biệt trước phút 90:00. Hai lần đá Màn 2 qua server thật: thắng 3-0 và 4-0, bảng 2 và 3 phút, hết trận trong khoảng phút 90+4.

## Phase 52 – Lưu thành tích cầu thủ, bỏ dữ liệu thừa (2026-12-25)

> Đặc tả: logic.md 22.2 (TK1–TK7), 20.5.

| Bước | Việc | Trạng thái |
|---|---|---|
| 52.1 | Engine: đếm bàn, kiến tạo, chuyền, rê qua người, cứu thua cho từng cầu thủ; danh sách bàn thắng kèm người kiến tạo | ✅ |
| 52.2 | Hết trận: cộng dồn vào `user_players`, mỗi lượt đá một lần | ✅ |
| 52.3 | Migration `AddPlayerMatchTotals`: đếm lại trận cũ, bỏ dữ liệu AI trong khung cuối, bỏ bảng `match_events` | ✅ đã chạy trên DB dev |
| 52.4 | Redis: trận đã xong chỉ giữ 1 giờ | ✅ |
| 52.5 | Mobile: mục "Thành tích" ở màn chi tiết cầu thủ | ✅ |
| 52.6 | Số trận tham gia, tính cả dự bị (TK8); migration `AddPlayerMatchCount` đếm lại trận cũ | ✅ đã chạy trên DB dev |

**Kết quả:** DB dev từ khoảng 318 MB còn 9,2 MB. Sao lưu trước khi xoá: `apps/server/tmp/backup-2026-12-25-*.jsonl.gz` (git bỏ qua). Thống kê đội cũng được sửa hai lỗi nhỏ: đường chuyền bổng hỏng bị trừ hai lần, và quả phạt góc bị cắt được đếm thành hai đường chuyền. Baseline mô phỏng đã ghi lại.

**Còn lại:** bảng `match_player_stats` vẫn trống, để dành cho điểm trận từng cầu thủ (logic.md 7.9 NR4).

## Phase 53 – Đấu giải (2026-12-25)

> Đặc tả: logic.md 1.11 (LG1–LG15).

| Bước | Việc | Trạng thái |
|---|---|---|
| 53.1 | Luật thuần: 6 hạng, 19 đội máy mỗi hạng, lịch 38 vòng, bảng xếp hạng và cách xét khi bằng điểm, kết quả trận giữa hai đội máy | ✅ |
| 53.2 | Lưu: `league_seasons`, `league_clubs`, `league_fixtures`, `league_player_stats`; `matches.campain_id` cho phép NULL; migration `AddLeague` | ✅ đã chạy trên DB dev |
| 53.3 | Vào mùa, đá trận của vòng hiện tại, hết trận thì chốt cả vòng, hết mùa thì lên / xuống hạng | ✅ |
| 53.4 | Trận đấu giải không reset được; dữ liệu nặng của trận cũ được xoá sau mỗi vòng | ✅ |
| 53.5 | Mobile: mục "Đấu giải" ở Sảnh, màn `/league`, trước trận, kết quả trận | ✅ |

**Kết quả:** đá đủ một mùa trên server thật bằng đội mặc định: đứng đầu Hạng 5 với 75 điểm, hơn đội nhì 1 điểm, lên Hạng 4. Cả mùa 380 trận, số bàn ở lịch đấu, bảng xếp hạng và thống kê cầu thủ khớp nhau (868 bàn). Test: `apps/server/test/league.test.js`.

**Còn lại:** chưa có tiền thưởng theo thứ hạng hay cho vua phá lưới, vua kiến tạo.

## Phase 54 – 20 đội mặc định, Hạng 6 (2026-12-25)

> Đặc tả: logic.md 1.9 OB8, 1.11 LG1, LG9, LG10.

| Bước | Việc | Trạng thái |
|---|---|---|
| 54.1 | Thêm 10 đội mặc định × 20 cầu thủ OVR 60–65; 10 đội cũ giữ nguyên, không cầu thủ nào thuộc hai đội | ✅ đã nạp trên DB dev |
| 54.2 | 8 huy hiệu và bộ áo mới; màn chọn đội có 20 đội | ✅ |
| 54.3 | Hạng 6: người chơi và 19 đội mặc định còn lại, đá bằng cầu thủ thật của các đội đó | ✅ |
| 54.4 | Nâng mức đội máy từ Hạng 5 trở lên để mỗi lần lên hạng đều khó hơn | ✅ |

**Kết quả:** đá thử 4 vòng Hạng 6 trên server thật bằng một đội mới (Swift Arrows): 19 đối thủ đúng là các đội mặc định còn lại, bảng xếp hạng khớp. Test: `league.test.js`, `default-clubs.test.js`, `kit-shirt-number.test.js`, `team-name.test.js`.

**Khi cập nhật máy khác:** chạy `npm run migrate` trong `apps/server` để nạp 10 đội mới. Mùa Hạng 5 đang đá dở giữ nguyên cho tới hết.

## Phase 55 – Các điểm engine còn dở (2026-12-29)

> Đặc tả và số đo: logic.md 16.4, 25.34 (WS4), 25.35 (DR7).

| Bước | Việc | Trạng thái |
|---|---|---|
| 55.1 | Bóng phạt đền đặt đúng chấm 11 m, trùng chấm vẽ trên app | ✅ |
| 55.2 | Bóng dài từ sân nhà ≤ 24 %: đo lại được khoảng 20 % | ✅ đạt sẵn, không sửa |
| 55.3 | Rê 1 đối 1 ở 1/3 cuối 25–35 % (DR7) | ✅ 16–19 → 25–33 % |
| 55.4 | CM trong 15 m khi bóng ở biên ≥ 50 % (WS4) | 🟡 31–37 → 38–40 % |
| 55.5 | Test từng luật, baseline mô phỏng ghi lại | ✅ |

**Còn lại:** thẻ đỏ 0,32 / trận, vượt khoảng 0–0,2 của `SIM_TARGETS`; đã vậy từ baseline ngày 25-12 (0,34), do luật phạm lỗi ở cơ hội rõ ràng (50.5). Cần quyết: nới khoảng mục tiêu hay giảm số lỗi này.

## Phase 56 – Di chuyển theo ý đồ của cả đội (2026-12-29)

> Yêu cầu: cầu thủ di chuyển để kéo người kèm và mở khoảng trống, thêm bài di chuyển và chuyền cho đa dạng, thực tế.
> **Nguyên tắc thiết kế (người dùng chốt):** không lập trình kiểu mỗi cầu thủ tự hỏi "tôi nên chạy đến đâu?". AI phải hiểu trạng thái của toàn đội, vị trí bóng, vị trí đối thủ và khoảng trống rồi mới quyết định.
> Đặc tả, mã luật và số đo: logic.md 25.44–25.50.

**Luồng quyết định:** đọc sân một lần → chọn ý đồ chung → chia vai cho nhóm → chỉ số từng người quyết định làm tốt đến đâu → di chuyển.

### Đầu việc

Trạng thái: ✅ đã vào engine, có test. Kết quả đo: bảng cuối logic.md 25.50.

| Bước | Việc | Luật | Nhánh | Phụ thuộc | Trạng thái |
|---|---|---|---|---|---|
| 56.1 | Đội đọc sân, chọn ý đồ chung | TR1–TR4 | A | – | ✅ |
| 56.2 | 7 bài kéo người kèm và chuyền theo bài | MP1–MP7 | A | 56.1 | ✅ |
| 56.3 | Tấn công biên: chồng biên, bù chỗ, cột gần, cánh biết chờ | WA1–WA7 | A | 56.1 | ✅ chồng biên 44 %, mốc 50 % |
| 56.4 | Hoán đổi vị trí | RO1–RO3 | A | 56.1 | ✅ |
| 56.5 | Phòng ngự theo nhóm | DM1–DM5 | B | – | ✅ có tăng, chưa đạt mốc |
| 56.6 | Bài phối hợp khi bóng chết | BC1–BC5 | C | – | ✅ |
| 56.7 | Thích nghi trong trận | TA1–TA4 | D | 56.1 | ✅ |
| 56.8 | Ghép các nhánh, đo cả trận, chỉnh cân bằng | – | A | 56.1–56.7 | ✅ |
| 56.9 | Test từng luật, toàn bộ test server, 200 trận, ghi baseline mới | – | A | 56.8 | ✅ |
| 56.10 | Cập nhật số đo và trạng thái ở logic.md, plan.md | – | A | 56.9 | ✅ |

### Chia nhánh làm song song

Mỗi nhánh làm trên một bản sao riêng ngoài repo và có danh sách file riêng, nên ghép không đè nhau. Chỉ nhánh A ghi vào repo.

| Nhánh | File chính |
|---|---|
| A – Tấn công và ghép | `match-attacking-ai`, `match-attacking-structure`, `match-movement-play`, `match-wide-attack`, `match-rotation`, `match-team-read`, `match-decision`, `match-tick-context` |
| B – Phòng ngự | `match-defensive-ai`, `match-defensive-pairs`, `match-projection` (phần phòng ngự) |
| C – Bóng chết | `match-setpiece`, `match-setpiece-setup`, `match-restart`, module bài mới |
| D – Thích nghi | Module bộ nhớ mới; điểm nối nhỏ ở `match-team-read` và `match-tick-context` |

### Đối chiếu 10 hệ thống được đề xuất

| # | Hệ thống | Ưu tiên | Đã có trước Phase 56 | Phase 56 thêm |
|---|---|---|---|---|
| 1 | Đội hình và vị trí | Rất cao | Cấu trúc tấn công, vị trí gốc | WA6, vị trí nền theo ý đồ (TR4) |
| 2 | Theo bóng và hỗ trợ | Rất cao | Hỗ trợ quanh bóng 95 % | Giữ nguyên |
| 3 | Chuyền và nhận | Rất cao | Chọn đường chuyền theo điểm | MP5, WA5, WA7, đổi cánh (TR4) |
| 4 | Chạy chỗ tấn công | Rất cao | Chạy sau lưng, người thứ ba, một-hai | MP1–MP7, WA1–WA4 |
| 5 | Hình khối phòng ngự | Rất cao | Khối theo tuyến, dịch theo bóng | DM4 |
| 6 | Áp sát và bọc lót | Cao | Áp sát, kèm khu vực | DM1–DM3 |
| 7 | Hoán đổi vị trí | Cao | Chưa có | RO1–RO3 |
| 8 | Chuyển trạng thái | Rất cao | Đếm khung sau khi đoạt bóng | TR3 (đọc khối đối phương), DM5 |
| 9 | Bóng chết | Vừa | Xếp người, phạt góc ngắn | BC1–BC5 |
| 10 | Thích nghi chiến thuật | Cao | Theo tỉ số và thời gian | TA1–TA4 |

### Điều kiện hoàn thành

- Hành vi đạt mốc trong bảng đo cuối logic.md 25.50. Mốc nào không đạt thì ghi rõ con số và lý do.
- 200 trận cùng seed so với baseline: bàn thắng, cú sút, tỉ lệ chuyền, việt vị, phạm lỗi nằm trong `SIM_TARGETS`, hoặc không xa mục tiêu hơn trước.
- Cùng seed ra đúng cùng trận, kể cả khi phát lại từ giữa trận.
- Không có luật bật/tắt cứng: mỗi luật có xác suất từ chỉ số và có test cho cầu thủ giỏi lẫn kém.

### Còn lại sau Phase 56

- **Phòng ngự ở biên và sau khi mất bóng chưa đạt mốc** (vây hai người 10 / 15 %, che đường chuyền 29 / 35 %, áp sát sau khi mất bóng 50–54 / 60 %). Tăng xác suất không giúp thêm; cần vị trí xuất phát gần hơn, hoặc pha bóng ở biên kéo dài hơn.
- **Hậu vệ biên:** lên kịp trong 4 khung 42–45 %, mốc 50 %; cùng mở rộng khi trung vệ có bóng 42–55 %, mốc 60 %.
- **Bàn thắng** giảm khoảng 9 % (còn 2,23–2,30 mỗi trận), sát ngưỡng dưới 2,2.
- **Thẻ đỏ** 0,31–0,39 mỗi trận, vẫn trên mức tối đa 0,2 (Phase 55 chưa quyết).

## Phase 57 – Phá bóng và cắt bóng dễ theo dõi (2026-12-29)

> Yêu cầu: issue.md 29-12-2026. Luật và số đo trước khi sửa: logic.md 25.51 (CB1–CB11).

| Bước | Nội dung | Luật | Trạng thái |
|---|---|---|---|
| 57.1 | Server: một cách tính thời lượng, tốc độ và quãng lăn cho mọi cú phá bóng | CB1–CB5 | ✅ |
| 57.2 | Server: điểm chạm bóng `highlight.contact`, hậu vệ có đủ thời gian chạy tới, cắt bóng hai nhịp | CB6–CB9 | ✅ |
| 57.2b | Server: phạt góc bay như bóng bổng thường (yêu cầu thêm trong ngày) | CB11 | ✅ |
| 57.3 | App: vẽ theo điểm chạm, độ cao, nảy, vệt bóng, vòng chỗ rơi | CB3, CB5, CB6, CB8, CB10 | ✅ |
| 57.4 | Đo lại trên mã chuyển động của app, 200 trận so với baseline, test | Mốc ở 25.51 | ✅ |

## Phase 58 – Luật lợi thế (2026-12-29)

> Yêu cầu: "thêm tranh chấp phạm lỗi nhưng có lợi thế => không thổi phạm lỗi". Luật: logic.md 25.52 (LT1–LT7).

| Bước | Nội dung | Luật | Trạng thái |
|---|---|---|---|
| 58.1 | Server: xét giữ được bóng và có lợi hơn quả phạt không, cho mọi loại lỗi trong tranh chấp | LT1–LT4 | ✅ |
| 58.2 | Server: thổi lại tại chỗ phạm lỗi, thẻ rút ở lần bóng chết sau, thống kê | LT5–LT7 | ✅ |
| 58.3 | App: bảng "Lợi thế!", "Hết lợi thế", thẻ rút sau | LT4–LT6 | ✅ |
| 58.4 | Đo 200 trận, phát lại qua JSON, test | Mốc ở 25.52 | ✅ |
| 58.5 | Giảm số lỗi còn 4–6 mỗi trận bằng một nút chỉnh chung (yêu cầu thêm trong ngày) | 25.53 PL1–PL3 | ✅ |

## Phase 59 – Vào vòng cấm rồi mới sút, lợi thế tranh chấp trong 16m50 (2026-12-29)

> Luật và số đo trước khi sửa: logic.md 25.54 (VC1–VC5).

| Bước | Nội dung | Luật | Trạng thái |
|---|---|---|---|
| 59.1 | Còn khoảng trống thì đa số dẫn vào vòng cấm, theo xác suất | VC1–VC3, VC5 | ✅ |
| 59.2 | Bên phòng ngự được lợi hơn khi tranh chấp trong vòng cấm nhà | VC4 | ✅ |
| 59.3 | Đo lại vị trí cú sút, 200 trận, test | Mốc ở 25.54 | ✅ |

## Phase 60 – Thấy hậu vệ lao vào rồi mới thổi phạt (2026-12-29)

> Luật: logic.md 25.55 (FT1–FT7). Làm song song với Phase 59 bằng agent riêng.

| # | Việc | Trạng thái |
|---|---|---|
| 60.1 | Server: điểm và thời điểm va chạm (`match-foul-contact.util.ts`), khung phạm lỗi khi tắc bóng, 50/50, bóng bổng; điểm gặp của pha bước vào chặn đường dẫn (FT1–FT6) | ✅ |
| 60.2 | App: còi, bảng, thẻ và bảng lợi thế từ lúc chạm; động tác lao vào và ngã (FT3, FT5, FT7) | ✅ |
| 60.3 | Đo lại trên màn hình, 200 trận × 2, test | ✅ |

## Phase 61 – Kiểu sút theo tình huống (2026-12-30)

> Luật và số đo trước khi sửa: logic.md 25.56 (ST1–ST6).

| Bước | Nội dung | Luật | Trạng thái |
|---|---|---|---|
| 61.1 | Server: điều kiện sút căng, sút thường nhiều độ cao, cứa lòng, bỏ hai kiểu, bóng bổng thì đánh đầu | ST1–ST6 | ✅ |
| 61.2 | App: không cần sửa: app không hiện tên kiểu sút, đường cong đến từ server | ST2, ST3 | ✅ |
| 61.3 | Đo lại kiểu sút, 200 trận × 2, test | Mốc ở 25.56 | ✅ |

## Phase 62 – Tranh bóng bổng trên không (2026-12-30)

> Luật và số đo trước khi sửa: logic.md 25.57 (TC1–TC7).

| Bước | Nội dung | Luật | Trạng thái |
|---|---|---|---|
| 62.1 | Server: ai nhảy, gặp bóng ở tầm đầu, luôn tranh chấp khi cả hai ở dưới bóng, ý định đánh đầu (sút, chuyền, phá), phạt góc | TC1–TC7 | ✅ |
| 62.2 | App: độ cao bóng nối qua hai khung, cầu thủ bật nhảy | TC1, TC2, TC4 | ✅ |
| 62.3 | Đo lại, xem trên bản web, 200 trận × 2, test | Mốc ở 25.57 | ✅ |

## Phase 63 – Giữ bóng và vào vòng cấm (2027-01-01)

> Luật và số đo: logic.md 25.58 (AF1–AF11). Từ suggest.md E1, E2, E7, E8, E14, E15, E21.

| Bước | Nội dung | Luật | Trạng thái |
|---|---|---|---|
| 63.1 | Bộ đo tấn công trong `sim-batch` (không đổi hash) | – | ✅ |
| 63.2 | Giữ bóng, che bóng, ra đón bóng, một chạm | AF1–AF4 | ✅ E15 đạt; E1 chưa đạt mốc |
| 63.3 | Tiền vệ dạt biên, xuống biên ngang, trả ngược | AF5–AF7 | ✅ E14 đạt; E7 chưa đạt mốc |
| 63.4 | Chia chỗ khi tạt, đưa bóng vào vòng cấm, chọn cú sút | AF8–AF11 | 🟡 E2, E8 tăng một phần |
| 63.5 | 200 trận × 2, test | – | ✅ |

## Phase 64 – Áp sát sau khi mất bóng, vây ở biên, che đường chuyền (2027-01-01)

> Luật, số đo và hằng số: logic.md 25.59 (RP1–RP6). Nguồn: suggest.md E29–E31, "Còn lại sau Phase 56".

| Bước | Nội dung | Luật | Trạng thái |
|---|---|---|---|
| 64.1 | Số đo E29–E31, bọc lót và lượng chạy không bóng trong `sim-batch`, đo engine cũ trước | – | ✅ |
| 64.2 | Đứng sẵn gần đối phương khi đội còn giữ bóng | RP1–RP3 | 🟡 E29 59,2 / 57,9 %, mốc 60 % |
| 64.3 | Áp sát phanh muộn, ra đón người nhận cùng lúc với bóng | RP4, RP5 | 🟡 E31 34,7 / 34,4 %, mốc 35 % |
| 64.4 | Người bọc lót ở biên thành người thứ hai | RP6 | 🟡 E30 13,7 / 12,9 %, mốc 15 % |
| 64.5 | Số lỗi về 4–6, 200 trận × 2 seed, test | PL1 | ✅ |

**Còn lại sau Phase 64:** E30 dừng ở khoảng 13–14 % vì người thứ hai bắt đầu cách 12–13 m và bóng ở biên rời chân trước khi người đó tới; muốn lên nữa thì pha bóng ở biên phải kéo dài hơn (việc của phần tấn công). Chưa xem các thay đổi này trên app.

## Phase 65 – Lời hô, đổi sơ đồ, ý đồ và phản hồi cho HLV (2027-01-01)

> Luật và số đo: logic.md 7.10 (HH, DO, YD, PH). Xong plan 2.3; của plan 2.5 xong ba lời hô, chưa làm "Bình tĩnh" (không nằm trong yêu cầu E34).

| Bước | Nội dung | Luật | Trạng thái |
|---|---|---|---|
| 65.1 | Server: lệnh `shout`, hiệu lực 40 khung, chờ 80 khung, trả chiến thuật về nguyên bản, giá thể lực | HH1–HH5 | ✅ |
| 65.2 | Server: lệnh `formation`, ghép người vào ô, dời 10 khung, thiếu người, thay người giữa chừng | DO1–DO8 | ✅ |
| 65.3 | Server: ý đồ đội và bản theo dõi thay đổi, kênh riêng `match:coach`, `coach` trong GET | YD1–YD6, PH1–PH5 | ✅ |
| 65.4 | App: hàng HLV dưới sân, ba lời hô, chọn sơ đồ, bảng trước / sau, vi + en | HH, DO, YD, PH | ✅ code, chưa xem trên máy |
| 65.5 | Đo bằng cặp, hiệu chỉnh ngưỡng "Chưa rõ", test | Mốc ở 7.10 | ✅ |
| 65.6 | Lời hô "Áp sát ngay" chưa làm tăng số lần đoạt bóng | HH4 | 🟡 |

## Phase 66 – Xem trận hay hơn: tốc độ, báo trước, nhãn, âm thanh (2027-01-01)

> Luật, API và số đo: logic.md 21.4 (TD1–TD25).

| Bước | Nội dung | Luật | Trạng thái |
|---|---|---|---|
| 66.1 | Server: tốc độ x1 / x2, quyền đổi, báo cho cả phòng | TD1–TD5 | ✅ |
| 66.2 | App: nút tốc độ, đồng hồ trận đổi nhịp giữa khung, đuổi kịp server | TD1, TD3–TD6 | ✅ |
| 66.3 | App: xem lại bàn thắng | – | Đã làm rồi gỡ theo yêu cầu người dùng (2027-01-02) |
| 66.4 | Vung chân, nhìn lên, nhún trước khi nhảy; server gửi `shotStyle` | TD11–TD14 | ✅, chưa có bước chạy đà |
| 66.5 | Nhãn ngắn cạnh cầu thủ | TD15–TD17 | ✅ |
| 66.6 | Thông báo không che vòng cấm, 360x640 tới 430x932 | TD18–TD20 | ✅ |
| 66.7 | Âm thanh theo tình huống, mục Âm thanh trong Cài đặt, tôn trọng chế độ im lặng | TD21–TD25 | code ✅, **chưa nghe thử** |
| 66.8 | Xem và nghe trên điện thoại thật | TD21–TD25 | chưa làm |

## Phase 67 – Nhịp chạy không bóng và Tank Tackle (2027-01-02)

> Nguồn: issue.md 30-12-2026. Luật: logic.md 25.60 (NP1–NP3), 8.5 TT3.

| Bước | Nội dung | Luật | Trạng thái |
|---|---|---|---|
| 67.1 | Giới hạn tốc độ không bóng theo lý do chạy, tính theo m/s nhìn thấy trên màn hình | NP1, NP2 | ✅ |
| 67.2 | Bóng bổng đang bay: mỗi đội chỉ khoảng hai người chạy tới chỗ rơi | NP3 | ✅ |
| 67.3 | Tank lao vào cướp bóng, người cầm bóng không còn chạy tới đưa bóng | TT3 | ✅ |

## Phase 68 – Kiểm soát bóng ở phần sân nhà (2027-01-02)

> Nguồn: yêu cầu người dùng "mất banh ở 1/3 sân nhà hơi nhiều". Luật: logic.md 25.61 (SB1–SB9).

| Bước | Nội dung | Luật | Trạng thái |
|---|---|---|---|
| 68.1 | Người dẫn bóng thấy người tới chặn thì dừng bóng trước | SB1 | ✅ |
| 68.2 | Bớt rê, bớt dẫn vào người, bớt bật tường và chọc khe khi có đường an toàn | SB2–SB4 | ✅ |
| 68.3 | Nhả bóng sớm khi thấy người áp sát; bỏ "khoá" dẫn bóng; không chuyền cho người bị kèm | SB5–SB7 | ✅ |
| 68.4 | Ưu tiên chuyền sệt an toàn lên trên; bù số cú sút | SB8, SB9 | ✅ |

## Phase 69 – Bớt phạm lỗi, chỉ xoạc khi nguy hiểm (2027-01-02)

> Luật: logic.md 25.62 (KF1–KF4). Mục tiêu số lỗi đổi từ 4–6 xuống 2–4 mỗi trận theo yêu cầu người dùng.

| Bước | Nội dung | Luật | Trạng thái |
|---|---|---|---|
| 69.1 | Tranh chấp 1 đối 1 đứng mà không lấy được bóng thì thôi, hiếm khi thành lỗi | KF1 | ✅ |
| 69.2 | Không xoạc khi độ nguy hiểm dưới 0,6 | KF2 | ✅ |
| 69.3 | Xoạc từ sau lưng: dễ lỗi hơn, nặng hơn, gần như luôn có thẻ | KF3 | ✅ |
| 69.4 | App vẽ lỗi đứng là tì người, không phải lao người | KF4 | ✅ code, chưa xem trên máy |

## Phase 70 – Chiều cao và tranh bóng bổng (2027-01-02)

> Luật: logic.md 25.63 (JR1, AD18, AD19). Xong phần chiều cao của suggest.md E13 (thể hình chưa làm).

| Bước | Nội dung | Luật | Trạng thái |
|---|---|---|---|
| 70.1 | Chiều cao từ bảng `players` vào trận và cộng vào sức bật | JR1 | ✅ |
| 70.2 | Bóng lên phía trước: tiền đạo quay lưng, hậu vệ đối mặt bóng nên có lợi thế | AD18 | ✅ |
| 70.3 | Người chuyền cân nhắc khả năng thua trên không trước khi chuyền bổng | AD19 | ✅ |

## Phase 71 – Biết quay đầu (2027-01-02)

> Nguồn: yêu cầu người dùng. Luật: logic.md 25.64 (QD1–QD4).

| Bước | Nội dung | Luật | Trạng thái |
|---|---|---|---|
| 71.1 | Đo hai tình huống: sát biên cuối, và bị 2–3 người chặn trước mặt | – | ✅ |
| 71.2 | Nhận ra hết đường lên; quay người về khoảng trống; chuyền về / ngang an toàn được cộng điểm; không dẫn bóng qua vạch | QD1–QD4 | ✅ |
| 71.3 | Quay lưng lại hậu vệ thì không bị ép vào pha tranh chấp trực diện | QD2 | ✅ |

## Phase 72 – Nhịp thủ môn lao ra (2027-01-02)

> Nguồn: yêu cầu người dùng "trái banh bay rất chậm và thủ môn lao ra quá nhanh". Luật: logic.md 25.65 (TM1, TM2).

| Bước | Nội dung | Luật | Trạng thái |
|---|---|---|---|
| 72.1 | Đo tốc độ thủ môn và bóng ở các pha lao ra | – | ✅ |
| 72.2 | Chỉ ra đón quả bóng kịp tới; không kịp thì ở lại | TM1 | ✅ |
| 72.3 | Chạy ra 4,3–5,6 m/s theo chỉ số tốc độ, kể cả với bóng lăn chậm | TM2 | ✅ |

## Phase 73 – Chỉ số phòng ngự theo vị trí (2027-01-02)

> Nguồn: yêu cầu người dùng "thêm defensive engagement / tackling / aggression, giảm mạnh ở tiền đạo". Luật: logic.md 25.66 (DE1–DE6). `tackling` đã có sẵn (`tackle`) nên giữ nguyên.

| Bước | Nội dung | Luật | Trạng thái |
|---|---|---|---|
| 73.1 | Hai chỉ số mới `defensiveEngagement`, `aggression`; để trống trong DB thì tính từ chỉ số có sẵn và vị trí (ST thấp nhất, W, rồi AM, cao nhất DM và CB) | 5.0, DE1 | ✅ |
| 73.2 | Cắt đường chuyền, áp sát, vào bóng, đua bóng lỏng đều nhân theo mức tham gia phòng ngự | DE2–DE4 | ✅ |
| 73.3 | Quyết liệt: mức liều khi vào bóng, tranh 50/50, kèm nguy cơ phạm lỗi | DE5 | ✅ |
| 73.4 | Bóng đối phương chuyền: người ít tham gia phòng ngự xuất phát chậm hơn | DE6 | ✅ |
| 73.5 | Thẻ cầu thủ, nâng chỉ số và màn chi tiết trên app | – | ✅ code, chưa xem trên máy |

## Phase 74 – Chỉ số đá phạt (2027-01-02)

> Nguồn: yêu cầu người dùng "set piece taking, ngoại trừ penalty". Luật: logic.md 25.67 (FK2–FK6).

| Bước | Nội dung | Luật | Trạng thái |
|---|---|---|---|
| 74.1 | Chỉ số `setPieceTaking`; trống thì tính từ chuyền bổng, dứt điểm, nhãn quan, lực sút | FK2 | ✅ |
| 74.2 | Chọn người đá phạt và chất lượng cú đá phạt trực tiếp | FK2, FK3 | ✅ |
| 74.3 | Chất lượng bóng treo từ đá phạt và phạt góc | FK4 | ✅ |
| 74.4 | Người đá phạt góc là người đá tốt nhất, không còn là người gần cột cờ nhất; trung vệ và tiền đạo ưu tiên ở lại đánh đầu | FK5 | ✅ |
| 74.5 | Quả phạt góc tốt giúp người đánh đầu thắng tranh chấp: ±0,12 điểm mỗi điểm chỉ số quanh mốc 65 | FK6 | ✅ |

Penalty không dùng chỉ số này.

## Phase 75 – Giao diện Anime Football RPG (2027-01-02)

> Nguồn: yêu cầu người dùng "Anime Football RPG, xanh dương chủ đạo, hiệu ứng neon và giao diện Gacha RPG" kèm ảnh mẫu. Mô tả đầy đủ: [ui.md](ui.md). Chỉ đổi giao diện trong `apps/mobile`, không đổi API, hook hay luật chơi.

| Bước | Nội dung | Trạng thái |
|---|---|---|
| 75.1 | Bảng màu mới (xanh đêm, xanh điện, neon cyan, vàng), viền sáng, màu thẻ chế độ | ✅ |
| 75.2 | `TiltCard`, `Ground`, `Burst`; `Slab` có `glow`, `speed`, `art` | ✅ |
| 75.3 | Sảnh làm lại theo ảnh mẫu, thanh dưới có tab phát sáng | ✅ |
| 75.4 | Chợ, mở thẻ, đăng nhập, hồ sơ cầu thủ, Story, Đấu giải, xếp hạng, áo đấu, trận đấu theo bảng màu mới | ✅ |
| 75.5 | Logo, icon app, màn chờ, logo đội mặc định đổi màu | ✅ |
| 75.6 | 10 khe ảnh (`src/lib/uiArt.ts`) và file prompt `story/art/prompts/ui.md` | ✅ |
| 75.7 | Viết lại `ui.md`, phần thiết kế trong `apps/mobile/AGENTS.md` | ✅ |
| 75.8 | Thay hình tạm bằng 10 ảnh thật. Đã có: `hub-hero` (sân vận động và chân dung tạm đã gỡ) | ⏳ 1/10 |

Đã kiểm tra: `tsc`, `eslint`, `check-i18n` sạch. Xem trên bản web với dữ liệu mẫu, cỡ 390 × 844: sảnh, chợ, mở thẻ, đội hình, cầu thủ, hồ sơ, Story, thoại, Đấu giải, Du đấu, xếp hạng, áo đấu, cài đặt, điểm danh, trước trận, trận đấu, kết quả, đăng nhập; cỡ 360 × 640: sảnh, chợ, trận đấu. Đã thử đủ 10 khe bằng ảnh giả rồi gỡ ra. Chưa xem trên điện thoại thật.

## Phase 76 – Ảnh thật cho poster và thẻ chế độ (2027-01-02)

- Năm ảnh người dùng gửi đã vào `apps/mobile/assets/game/ui/`: `gacha-banner` (1535 × 672, 96 KB), `card-match` (1024 × 1024, 62 KB), `card-league` (1280 × 800, 80 KB), `card-tour` (1280 × 800, 63 KB), `card-story` (1408 × 704, 49 KB). Nén WebP 0,86 từ bản gốc khoảng 0,9–1,1 MB, đã so bằng mắt với bản gốc.
- Ảnh gốc ở thư mục gốc repo (kể cả `hub_hero.png`) đã xóa theo yêu cầu.
- Cả năm ảnh có dấu sao bốn cánh của công cụ vẽ ở góc dưới phải, giữ nguyên.
- Đã chạy: `npm run sync-assets`, `npx tsc --noEmit` sạch. **Chưa xem** các ảnh này trên bản xem trước.
- Còn thiếu: `card-pvp`, `login-hero`, `gacha-stage`, `page-ground`.

## Nhật ký test và số đo

> Xem bảng này **trước khi chạy lại**. Mỗi dòng ghi mã engine (`npm run sim:hash` trong `apps/server`). Mã hiện tại trùng với mã trong dòng thì kết quả còn đúng, không cần chạy lại để xác nhận.

**Cân bằng** (200 trận mỗi seed, `node scripts/sim-batch.js --matches 200 --seed S --no-compare`; hai số là seed 20261216 / 20261217):

| Mã engine | Nội dung | Bàn | Sút/đội | Trúng đích | Chuyền | Lỗi | Vàng | Đỏ | Việt vị | Hoà |
|---|---|---|---|---|---|---|---|---|---|---|
| (trước Phase 67) | Phase 63 + 64 | 2,33 / 2,23 | 5,69 / – | 0,450 / 0,450 | 0,843 / 0,843 | 5,41 / 5,50 | 1,54 / 1,44 | 0,135 / 0,085 | 0,73 / 0,64 | 0,26 / 0,305 |
| (giữa Phase 68) | SB1–SB7, chưa bù cú sút | 2,25 / 2,11 | 5,20 / 5,18 | 0,476 / 0,456 | 0,858 / 0,857 | 4,48 / 4,46 | 1,23 / 1,32 | 0,11 / 0,115 | 0,57 / 0,62 | 0,24 / 0,305 |
| (giữa Phase 68) | SB1–SB9 | 2,21 / 2,34 | 5,36 / 5,59 | 0,447 / 0,435 | 0,857 / 0,858 | 4,61 / 4,73 | 1,24 / 1,32 | 0,11 / 0,115 | 0,74 / 0,59 | 0,275 / 0,25 |
| (sau Phase 70) | chắn sút 1,25, lệch cao 5 | 2,24 / 2,10 | 5,45 / 5,54 | 0,453 / 0,435 | 0,855 / 0,855 | 2,80 / 2,96 | 0,83 / 0,91 | 0,155 / 0,085 | 0,76 / 0,59 | 0,27 / 0,30 |
| 8862bb302705 | Phase 70, chắn sút 1,1, lệch cao 5,5 | 2,15 / 2,22 | 5,38 / 5,51 | 0,435 / 0,445 | 0,857 / 0,854 | 2,69 / 3,00 | 0,81 / 0,91 | 0,115 / 0,11 | 0,83 / 0,59 | 0,27 / 0,255 |
| 9e75d72e93d5 | Phase 71 + 72, bản đầu | 2,035 / 2,01 | 5,16 / 5,29 | 0,458 / 0,425 | 0,866 / 0,865 | 2,72 / 2,51 | 0,87 / 0,80 | 0,075 / 0,125 | 0,63 / 0,66 | 0,325 / 0,29 |
| 28bb1680010d | không quay người trong vòng cấm | 2,045 / 2,01 | 5,30 / 5,40 | 0,451 / 0,421 | 0,865 (chung) | 2,70 / 2,56 | 0,875 / 0,785 | 0,08 / 0,115 | 0,58 / 0,67 | 0,31 / 0,275 |
| 3cc9274f227c | chỉ quay khi không có góc chuyền lên | 2,015 / 2,16 | 5,28 / 5,43 | 0,432 / 0,439 | 0,863 / 0,862 | 2,54 / 2,71 | 0,835 / 0,86 | 0,10 / 0,11 | 0,67 / 0,655 | 0,355 / 0,245 |
| d3a3997843aa | chắn sút 1,0, sút thử nhiều hơn | 1,97 / 2,10 | 5,44 / 5,57 | 0,424 / 0,425 | 0,863 / 0,861 | 2,45 / 2,72 | 0,80 / 0,845 | 0,105 / 0,125 | 0,705 / 0,655 | 0,35 / 0,25 |
| 43075a8e7202 | bản chỉnh tiếp | 1,975 / 2,12 | 5,50 / 5,54 | 0,425 / 0,432 | – | 2,53 / 2,67 | 0,86 / 0,845 | 0,11 / 0,115 | 0,68 / 0,665 | 0,32 / 0,245 |
| f0cc42c4bf98 | Phase 71 + 72 xong, `goalsPerXg` 1,12 | 2,055 / 2,255 | 5,48 / 5,54 | 0,429 / 0,435 | 0,863 (chung) | 2,49 / 2,71 | 0,865 / 0,84 | 0,105 / 0,115 | 0,64 / 0,705 | 0,32 / 0,24 |
| d528ff2bd87d | Phase 73 + 74, bản đầu | 2,20 / 2,085 | 5,49 / 5,59 | 0,455 / 0,426 | 0,861 / 0,859 | 2,76 / 2,80 | 0,88 / 0,84 | 0,085 / 0,13 | 0,63 / 0,82 | 0,30 / 0,30 |
| cfe6e7f64b60 | mức thấp nhất 0,12, `goalsPerXg` 1,2 | 2,185 / 2,385 | 5,43 / 5,52 | 0,427 / 0,446 | 0,865 / 0,863 | 2,92 / 2,84 | 1,045 / 0,915 | 0,12 / 0,12 | 0,66 / 0,655 | 0,335 / 0,24 |
| 38a249adcf4a | thêm DE6 | 2,345 / 2,285 | 5,53 / 5,48 | 0,436 / 0,442 | 0,867 / 0,865 | 2,87 / 2,64 | 0,94 / 0,815 | 0,145 / 0,085 | 0,63 / 0,695 | 0,26 / 0,23 |
| 15cc7e08990a | thêm FK5, FK6, đường cong sút theo AF11 | 2,34 / 2,23 | 5,47 / 5,58 | 0,456 / 0,436 | 0,868 / 0,866 | 2,92 / 2,71 | 1,025 / 0,91 | 0,145 / 0,115 | 0,615 / 0,65 | 0,235 / 0,275 |
| **0be549c99788** | **bản cuối: ngưỡng đá phạt trực tiếp thấp hơn 6 điểm (FK3)** | 2,30 / 2,20 | 5,48 / 5,58 | 0,452 / 0,435 | 0,868 / 0,866 | 2,97 / 2,68 | 1,045 / 0,91 | 0,15 / 0,115 | 0,615 / 0,645 | 0,235 / 0,28 |

Bản cuối: trung bình hai seed nằm trong mọi mốc (bàn 2,25, sút 5,53 mỗi đội, trúng đích 44,4 %). Riêng seed 20261216 lệch nhẹ hai mốc: sút 5,48 (mốc từ 5,5), trúng đích 45,2 % (mốc tới 45 %). Lượt seed 20261216 này đã lưu thành mốc so sánh chính thức `apps/server/test/fixtures/sim-baseline.json` (thay bản 2026-12-30). Hai mốc này đang sát biên, thay đổi sau nên để ý.

**Đo riêng từng phần:**

| Đo | Số trận | Trước | Sau |
|---|---|---|---|
| NP: khung có bóng chọc khe bổng, tỉ lệ cầu thủ chạy ≥ 5,5 m/s | 24 | 32,1 % | 6,2 % |
| NP: … một đội có từ 5 người chạy nhanh | 24 | 26,7 % | 0 % |
| TT3: quãng Tank tự chạy (trung vị); bóng đi trước khi chạm | 24 | khoảng 2 m; bóng lăn tới chân Tank | 5,4 m; ≤ 1,1 m |
| SB: mất bóng khi đang ở 1/3 sân nhà, mỗi trận | 60 | 5,6 | 4,7 |
| SB: … đối phương có bóng ngay trong 1/3 đó | 60 | 2,6 | 2,2 |
| SB: đối phương giành được bóng ở giữa sân, mỗi trận | 60 | 16,2 | 13,0 |
| SB: lượt bóng từ phần sân nhà tới 1/3 cuối | 60 | 36,2 % | 39,4 % |
| KF: lỗi mỗi trận (khung phạm lỗi) | 60 | khoảng 4,5 | 2,7 |
| KF: tắc đứng từ phía trước thành lỗi | 60 | 15 % | 7 % |
| KF: lỗi xoạc từ sau lưng nhận thẻ vàng / đỏ | 60 | 25 / 25 % | 63 / 25 % (mẫu nhỏ) |
| AD18: bóng lên trước, tiền đạo thắng trên không | 54 | 50 % | 33 % |
| AD19: số pha tranh bóng bổng mỗi trận | 54 | 6,8 | 3,7 |
| QD: sát biên cuối (1 lần mỗi trận), mất bóng trong 3 khung | 48 | 33 % | 22 % (mẫu nhỏ) |
| QD: có từ 2 người chặn trước mặt (36–39 lần mỗi trận), mất bóng trong 3 khung | 48 | 19 % | 16 % |
| QD: … dẫn bóng về hoặc ngang | 48 | 0 % | 14 % (mất 9 %) |
| QD: … dẫn bóng thẳng lên | 48 | 2 % (mất 56 %) | 1 % (mất 33 %) |
| TM: thủ môn ra bắt bóng bổng (G4), tốc độ trung vị / cao nhất 10 % | 54 | 5,4 / 8,9 m/s | 3,9 / 6,2 m/s |
| TM: … số lần mỗi trận chạy trên 2,5 m để bắt | 54 | 0,26 | 0,07 |
| TM: ra ôm bóng lăn (G5), trong lúc bóng chỉ 0–4 m/s | 54 | 5,9 m/s | 4,1 m/s |
| TM: ra ôm đường chuyền sệt (G5) | 54 | 10,7 m/s (1 lần) | không còn lần nào |
| TM: đấm bóng (A6), chạy tới điểm chạm | 54 | 7,7–8,1 m/s | 5,7 m/s (1 lần) |
| DE: tiền đạo + cầu thủ cánh giành bóng ở 1/3 sân đối phương, mỗi trận | 54 | 1,30 | 0,65 |
| DE: … chỉ tính cắt và cướp trực tiếp | 54 | 0,87 | 0,35 |
| DE: tiền đạo + cầu thủ cánh giành bóng ở giữa sân | 54 | 3,69 | 2,22 |
| DE: tiền vệ tấn công giành bóng, cả sân | 54 | 0,70 | 0,43 |
| DE: hậu vệ + tiền vệ trung tâm và phòng ngự giành bóng, cả sân | 54 | 15,54 | 17,15 |
| FK: đá phạt trong 32 m được sút thẳng, trước khi có chỉ số đá phạt → có chỉ số, chưa sửa ngưỡng | 90 | 15 / 39 quả | 11 / 45 quả |
| FK: … sau khi hạ ngưỡng (0be549c99788) | 90 | 11 / 45 quả | 12 / 46 quả |

QD đo ở mã 3cc9274f227c, TM đo ở mã 9e75d72e93d5; "trước" của cả hai là 8862bb302705. DE đo từ f0cc42c4bf98 sang 38a249adcf4a. Ba phần này chưa đo lại ở bản cuối 0be549c99788; từ 38a249adcf4a tới đó chỉ đổi phạt góc, ngưỡng đá phạt và đường cong chọn sút.

**Chỉ số E1–E31 (suggest.md) đo ở 15cc7e08990a, sau đó chỉ đổi ngưỡng đá phạt** (in sẵn trong file kết quả của `sim-batch`, mục `attack` và `defenceReport`; so với lúc xong Phase 63 / 64):

| Mục | Phase 63 / 64 | Bản cuối | Mốc |
|---|---|---|---|
| E1 quyết định mỗi lượt cầm bóng | 4,56 / 4,58 | 5,39 / 5,41 | 5–6 ✅ |
| E2 lượt cầm bóng vào vòng cấm | 16,3 / 16,2 % | 15,0 / 15,0 % | tăng, **giảm lại** |
| E3 lượt từ sân nhà tới 1/3 cuối | 33,3 / 33,5 % | 36,6 / 36,3 % | tăng ✅ |
| E7 tiền vệ trung tâm trong 15 m | 38,9 / 39,5 % | 30,7 / 32,4 % | 50 %, **giảm lại** |
| E8 cột gần có người khi tạt | 39,8 / 39,4 % | 21,7 / 22,8 % | tăng, **giảm lại** |
| E8 từ ba chỗ trở lên | 21,6 / 19,8 % | 8,2 / 9,2 % | tăng, **giảm lại** |
| E14 trả ngược mỗi trận | 1,04 / 0,92 | 0,88 / 0,76 | ~1, gần đạt |
| E15 một chạm mỗi trận | 5,63 / 5,25 | 5,09 / 5,17 | 4–6 ✅ |
| E21 tiền đạo sút từ (vạch khung thành thật) | 17,4 / 17,7 m | 18,6 / 18,7 m | 17–19 m ✅ |
| E29 có người áp sát trong 5 m sau khi mất bóng | 59,2 / 57,9 % | 53,0 / 54,2 % | 60 %, **giảm lại** |
| E30 vây hai người ở biên | 13,7 / 12,9 % | 12,3 / 12,1 % | 15 % |
| E31 che đường chuyền | 34,7 / 34,4 % | 32,8 / 33,1 % | 35 % |

Chưa tách riêng từng nguyên nhân. Nghi ngờ chính: giới hạn nhịp chạy không bóng (Phase 67) với E7, E8; tiền đạo ít tham gia phòng ngự hơn (Phase 73) với E29–E31.

Bốn dòng SB đo ở bản SB1–SB7, trước SB8, SB9 và các phase sau. "Trước" là bản trước Phase 67, nên dòng AD19 gồm cả tác dụng của NP1–NP3 và SB.

**Đã thử và bỏ:**

- Vùng cẩn thận chỉ tới 0,55 sân thay vì 2/3: mất bóng ở giữa sân tăng 13,8 → 15,1, cú sút không tăng (60 và 200 trận).
- Cơ hội sút thử xG 0,008 nâng từ 0,09 lên 0,17: trái luật BL11 (cú sút vô vọng gần như không được chọn).
- Quay người mỗi khi có 2 người chặn trước mặt, kể cả khi còn góc chuyền lên: bàn xuống khoảng 2,0. Giữ bản chỉ quay khi không còn góc chuyền lên.
- Đổi `expectedOnTargetShare`: không có tác dụng (chỉ dùng khi thiếu xG), đã trả về 0,47 và thêm `goalsPerXg`.
- Tắt giới hạn nhịp chạy để lấy lại cú sút: không đổi (10,74 so với 10,76 cú, 200 trận). Giữ bóng chắc hơn mới là lý do cú sút giảm.

**Bộ test server** (4 phần song song, `TS_NODE_TRANSPILE_ONLY=true node --test --test-concurrency=1 --test-shard=i/4 test/*.test.js`, khoảng 8 phút):

| Ngày | Lúc | Kết quả |
|---|---|---|
| 2027-01-02 | trước Phase 67 | 1207 test, 1206 đạt |
| 2027-01-02 | sau SB1–SB9, trước Phase 69 | 1167 test, 11 lỗi: 1 lỗi cũ, 3 file không nạp được vì vòng import `match-movement` ↔ `match-constants` (đã sửa), 7 ca còn lại ở Phase 67–68 |
| 2027-01-02 | 15cc7e08990a | 5 lỗi: lỗi cũ, GK1, GK5, OF4, OF6. Bốn lỗi sau đã sửa (ngưỡng FK3 và hai ca test đặt sai tình huống) |
| 2027-01-02 | **0be549c99788, bản cuối** | 1250 test, 1248 đạt. Lỗi: lỗi cũ, và TC3 tính cả khung hết hiệp (đã sửa ca test, chạy lại file: 15 / 15 đạt) |

- Lỗi cũ đã biết, không do các phase này: `snapshot, event and completed socket packets carry the snapshot simulation run` (`campaignCompletion` của null ở `match.service.ts`).

## 8. Lộ trình đề xuất

| Sprint (1–2 tuần) | Nội dung |
|---|---|
| S1 | ✅ Phase 0 (batch sim, test tất định, replay log, baseline) |
| S2 | ✅ 1.0 chẩn đoán không sút + ✅ 1.3 tầm sút + ✅ 1.5 cắt bóng + 🟡 1.8 tạo cơ hội |
| S3 | ✅ 1.6 rê bóng / tranh chấp + ✅ 1.2 cổng skill / Eagle Eye + ✅ 1.4 chuẩn hoá vai trò + ✅ 1.1 thẻ đỏ (1.7 ✅) |
| S3b | 4.1 xoá code chết + Phase 7: số cú sút, vào vòng cấm, việt vị (0 lần / trận) |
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
| 6 | Tỉ lệ thời gian | **Giữ 4 s thật / 1 phút trận** (360 s hoạt động / 90', khoảng 591 frame). Cập nhật 2026-12-17: **300 s / 90'** theo yêu cầu người dùng. Tách "thời gian trận" khỏi "tốc độ phát". Chỉ thêm x2 cho trận không có người đối diện (chi tiết ở dưới) | 2.7 |
| 7 | Chế độ bắt buộc có đội thắng | **Chỉ cup / vòng loại trực tiếp.** Các chế độ khác để mặc định cho phép hoà, xem lại khi chế độ simulation hoàn thiện | 2.8 |
| 8 | Phong cách HLV cho đội PvP | **Chưa làm.** Đội PvP async dùng AI HLV mặc định. Bổ sung style HLV ở bản cập nhật sau. Cập nhật 2026-12-21: đã có lối chơi HLV (Phase 34, logic.md 7.7); mọi trận dùng lối chơi đã lưu của từng đội, nên đội PvP async đá theo lối chơi chủ đội đã chọn | 6.1 |

### Vì sao giữ 4 s / phút (khuyến nghị)
1. **Không phải cân bằng lại.** Mọi hằng số hiện tại (tốc độ chạy, thể lực, charge skill, nhịp chuyền) đều được chỉnh theo 360 s hoạt động / 90'. Đổi tỉ lệ sẽ phải chỉnh lại gần như toàn bộ engine.
2. **Hợp với mobile.** Một trận khoảng 6,5–7 phút kể cả bù giờ, hoặc khoảng 9–10 phút nếu có hiệp phụ và luân lưu. Độ dài này vừa cho một phiên chơi tự động đá.
3. **Không tạm dừng vẫn ổn**, vì HLV không phải thao tác từng tick: lệnh thay người xếp hàng chờ tới lần bóng chết, preset chiến thuật bấm 1 lần, và có gợi ý thay người.
4. **Tách "thời gian trận" khỏi "tốc độ phát":**
   - Engine luôn tính trận theo thời gian trận (360 s / 90'). Thời gian thật giữa hai frame là `durationMs / playbackSpeed`.
   - Muốn đổi trải nghiệm chỉ cần đổi tốc độ phát, không đụng tới logic.
   - Có thể thêm **x2** cho các trận PvE hoặc PvP async, vì không có người thứ hai bị ảnh hưởng. PvP realtime luôn ở x1.
   - Không có tốc độ chậm hơn x1.
5. **Điều kiện xem lại:** sau khi có UI HLV (Phase 5), đo xem bao lâu từ lúc HLV gửi lệnh tới lúc lệnh được áp dụng, và người chơi thấy không kịp thao tác thường xuyên đến đâu. Chỉ đổi tỉ lệ nếu người chơi thử thấy không kịp thao tác.

### Còn mở (chưa cần chốt ngay)
- Chế độ nào bật `requiresWinner` ngoài cup / knock-out: chốt khi chế độ simulation hoàn thiện (Campaign boss, Tournament, PvP giải đấu).
- Style HLV (thận trọng / cân bằng / mạo hiểm…) cho đội PvP: bản cập nhật sau.
