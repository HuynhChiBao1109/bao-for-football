# B4F – Tài liệu logic mô phỏng bóng đá 11 vs 11

> Tài liệu này mô tả **đúng những gì code đang làm** (đọc từ `apps/server` và `apps/web`), kèm các hằng số và công thức chính.
> Những chỗ code chưa làm, code chết hoặc lệch với mục tiêu được ghi rõ ở mục **24. Vấn đề đã biết**.
> Ký hiệu: `MSU` = `apps/server/src/modules/match/match-simulation.util.ts`. Từ plan.md Phase 4.2, MSU chỉ là barrel re-export; code nằm ở các module `match-*.ts` (bảng ở mục 0.3).

---

## Mục lục

0. [Mục tiêu dự án & nguyên tắc thiết kế](#0-mục-tiêu-dự-án--nguyên-tắc-thiết-kế)
1. [Các chế độ chơi](#1-các-chế-độ-chơi)
2. [Sân bóng](#2-sân-bóng)
3. [Thời gian, tick & vòng đời trận đấu](#3-thời-gian-tick--vòng-đời-trận-đấu)
4. [Thiết kế trái banh](#4-thiết-kế-trái-banh)
5. [Thiết kế cầu thủ & chỉ số](#5-thiết-kế-cầu-thủ--chỉ-số)
6. [Đội hình & xếp cầu thủ vào vị trí](#6-đội-hình--xếp-cầu-thủ-vào-vị-trí)
7. [Chiến thuật HLV & can thiệp trong trận](#7-chiến-thuật-hlv--can-thiệp-trong-trận)
8. [Thiết kế skill cầu thủ](#8-thiết-kế-skill-cầu-thủ)
9. [Logic di chuyển](#9-logic-di-chuyển)
10. [Di chuyển khi có bóng (tấn công không bóng)](#10-di-chuyển-khi-có-bóng-tấn-công-không-bóng)
11. [Di chuyển khi mất bóng (phòng ngự, pressing, kèm người)](#11-di-chuyển-khi-mất-bóng-phòng-ngự-pressing-kèm-người)
12. [Quyết định của người cầm bóng](#12-quyết-định-của-người-cầm-bóng)
13. [Chuyền bóng & phối hợp](#13-chuyền-bóng--phối-hợp)
14. [Việt vị](#14-việt-vị)
15. [Sút bóng & thủ môn](#15-sút-bóng--thủ-môn)
16. [Rê bóng, tắc bóng, phạm lỗi, thẻ](#16-rê-bóng-tắc-bóng-phạm-lỗi-thẻ)
17. [Bóng chết & tình huống cố định](#17-bóng-chết--tình-huống-cố-định)
18. [Thể lực](#18-thể-lực)
19. [Ngẫu nhiên & tính tất định](#19-ngẫu-nhiên--tính-tất-định)
20. [Server runtime: API, auto-tick, socket, lưu trữ](#20-server-runtime-api-auto-tick-socket-lưu-trữ)
21. [Frontend: hiển thị trận đấu](#21-frontend-hiển-thị-trận-đấu)
22. [Thống kê trận](#22-thống-kê-trận)
23. [Đối chiếu yêu cầu hành vi AI](#23-đối-chiếu-yêu-cầu-hành-vi-ai)
24. [Vấn đề đã biết, code chết & việc chưa làm](#24-vấn-đề-đã-biết-code-chết--việc-chưa-làm)
25. [Danh mục tình huống & mọi kết cục](#25-danh-mục-tình-huống--mọi-kết-cục)
26. [Triển khai bóng, tiền vệ và vòng cấm đông người](#26-triển-khai-bóng-tiền-vệ-và-vòng-cấm-đông-người)
27. [Tiền vệ theo vị trí: DM, CM, AM](#27-tiền-vệ-theo-vị-trí-dm-cm-am)

---

## 0. Mục tiêu dự án & nguyên tắc thiết kế

### 0.1 Mục tiêu

- Mô phỏng trận bóng đá **11 vs 11** trên sân 2D. Cầu thủ có **kỹ năng (skill)**, mỗi skill có hiệu ứng riêng về gameplay và hình ảnh.
- Trận đấu **diễn ra theo từng tick**, không tính trước kết quả. Mỗi tick mới được sinh ra từ trạng thái của tick trước.
- **HLV (người chơi) thay đổi chiến thuật ngay trong trận**. Thay đổi có hiệu lực từ tick kế tiếp và ảnh hưởng đến quyết định, đội hình và di chuyển của cầu thủ.
- Cảm giác như **11 người cùng suy nghĩ**: mọi cầu thủ đều đánh giá ý định (intent) ở mỗi tick, không chỉ người giữ bóng.

### 0.2 Nguyên tắc kỹ thuật

| Nguyên tắc | Cách code thực hiện |
|---|---|
| Sinh từng tick | `generateNextMatchTick(previousTicks, lineups, seed)` mỗi lần trả về **đúng 1 snapshot + 1 event** |
| Tất định | Không dùng `Math.random` ở luồng chính. Mọi phép thử dùng LCG/hash theo `tick`, `playerId` và `seed` (mục 19) |
| Trạng thái nằm trong snapshot | Danh sách cầu thủ trong snapshot (vị trí, vận tốc, thể lực, chiến thuật, charge skill, …) là input của tick sau |
| HLV can thiệp | `PATCH /matches/:id/tactics` ghi đè `teamTactics` / `defensiveTactics` của các cầu thủ trong runtime state (Redis) |
| Bóng gần chỉ ảnh hưởng độ ưu tiên | Mọi cầu thủ đều có target mỗi tick. Khoảng cách tới bóng chỉ đổi trọng số và giới hạn điều chỉnh |
| **Mọi thứ là tỉ lệ, không cố định cứng** (2026-12-17) | Mọi quyết định và kết quả là một xác suất hoặc điểm có trọng số, không có "luôn luôn / không bao giờ" hay ngưỡng cứng tự quyết định. Tình huống dễ (chuyền ngắn không bị ép, bóng không ai tranh) thì **ai cũng làm được** (tỉ lệ thành công cao). **Chỉ số cầu thủ làm việc thực hiện chuẩn hơn**: chọn điểm tốt hơn, sai số nhỏ hơn, đúng lúc hơn, thành công nhiều hơn, chứ không bật/tắt hành vi. Mỗi luật trong tài liệu ghi rõ tỉ lệ gốc và chỉ số nào làm thay đổi nó; test kiểm tra tỉ lệ trên nhiều mẫu hoặc chỉ số tốt hơn thì kết quả tốt hơn |

### 0.3 Bản đồ mã nguồn

| File | Trách nhiệm |
|---|---|
| `match/match-simulation.util.ts` (77 dòng) | Barrel: re-export mọi tên public cũ. Vòng lặp tick, đội hình, chuyền, sút, việt vị, bóng chết, ball model, skill charge, `buildSnapshot`, `projectPlayers` nằm ở các module bên dưới |
| `match/match-movement.util.ts` | Hằng số `MOVEMENT`, trạng thái AI, phase chiến thuật, chọn target theo vai trò, vật lý di chuyển, ổn định target |
| `match/match-attacking-ai.util.ts` | Utility AI cho người cầm bóng (giữ, chờ, dẫn, rê, chuyền, sút) và ý định chạy chỗ của đồng đội |
| `match/match-attacking-runs.util.ts` | Thời điểm chạy chỗ, phân làn chạy, dự đoán việt vị |
| `match/match-attacking-structure.util.ts` | Cấu trúc tấn công: độ rộng, hỗ trợ, rest-defense, người xâm nhập vòng cấm |
| `match/match-defensive-ai.util.ts` | Utility AI phòng ngự: pressing, cover, kèm người, chặn đường chuyền, tắc, rút về |
| `match/match-tackle.util.ts` | Máy trạng thái tắc bóng, tắc đứng/xoạc, phạm lỗi, thẻ |
| `match/match-advantage.util.ts` | Luật lợi thế: còn giữ bóng không, đi tiếp có lợi không, thổi lại, thẻ rút sau (25.52) |
| `match/match-foul-contact.util.ts` | Phạm lỗi: chỗ và lúc va chạm, còi sau va chạm, hai người đứng đâu (25.55) |
| `match/match-shot-type.util.ts` | Kiểu sút nào hợp với tình huống: chỗ vung chân, cứa lòng, trọng số chọn (25.56) |
| `match/match-aerial-meet.util.ts` | Bóng bổng: ai nhảy, đứng đâu, gặp bóng ở độ cao nào, đánh đầu để sút hay chuyền (25.57) |
| `match/match-box-entry.util.ts` | Đường vào vòng cấm có trống không, xác suất dẫn vào rồi mới sút (25.54) |
| `match/match-dogso.util.ts` | Phạm lỗi chặn cơ hội ghi bàn rõ ràng: độ rõ của cơ hội, thẻ, mức cân nhắc của hậu vệ (16.3) |
| `match/match-skills.util.ts` | Metadata skill, công thức hiệu ứng, quỹ đạo skill |
| `match/match-flow.util.ts` | Thời lượng action, đồng hồ, thể lực, "match flow" (điều chỉnh theo tỉ số và thời gian) |
| `match/match.service.ts` | Bắt đầu/tiếp tục trận, auto-tick, đổi chiến thuật trong trận, kết thúc, campaign |
| `team/team-tactics.ts` | Kiểu và chuẩn hoá chiến thuật, tỉ lệ legacy |
| `player/player-ai.service.ts` | AI profile (tính cách) cho từng cầu thủ đặc biệt |
| `apps/web/src/MatchView.tsx`, `hooks/useMatchMotion.ts` | Vẽ sân, nội suy chuyển động giữa các snapshot |

**MSU sau khi tách (plan.md 4.2, 2026-12-21).** Code chép nguyên văn, chỉ đổi chỗ; tên hàm trong tài liệu này giữ nguyên.

| Mảng | File (`match/`) |
|---|---|
| Type snapshot, lineup, position state | `match-types.ts` |
| Hằng đồng hồ, sân, thời lượng khung | `match-constants.ts` |
| LCG (`createDeterministicSkillRandom`, mục 19) | `match-random.util.ts` |
| Khoảng cách, hướng tấn công, `clamp`, `normalizeRole` | `match-geometry.util.ts` |
| Style đang dùng, thiên hướng AI, chân thuận, charge skill | `match-player.util.ts` |
| Sơ đồ, chọn đội hình, thẻ đỏ, giao bóng, chiến thuật đội | `match-lineup.util.ts` |
| Đồng hồ, phút hiển thị, hết hiệp | `match-clock.util.ts` |
| Thống kê trận, highlight | `match-stats.util.ts` |
| Đường bóng, bóng lăn, tốc độ hiển thị, đua bóng | `match-ball.util.ts` |
| Thủ môn: giữ bóng, bắt bóng bổng, bắt dính | `match-keeper.util.ts` |
| Việt vị, chạy sai thời điểm, đứng onside | `match-offside.util.ts` |
| Hàng rào, vai trò phạt góc, chỗ đứng khi bóng chết | `match-setpiece-setup.util.ts` |
| Vùng nhắm, sai số, độ khó cứu, xG, quỹ đạo sút | `match-shot.util.ts` |
| Khung bóng bay, bóng bổng rơi, cắt bóng | `match-pass-flight.util.ts` |
| Quyết định chuyền, combination, Eagle Eye, chọc khe | `match-pass.util.ts` |
| Bóng lỏng, bóng bổng rơi, chạm bóng đầu tiên | `match-loose-ball.util.ts` |
| Tắc bóng, rê bóng, qua người | `match-duel.util.ts` |
| `resolveDebugShotAction` (sút hay chuyền, kết quả sút) | `match-shot-action.util.ts` |
| Penalty, đá phạt, phạt góc, bóng ra ngoài | `match-setpiece.util.ts` |
| `projectPlayers`, độ gấp, tốc độ khi tham gia | `match-projection.util.ts` |
| Utility AI tấn công / phòng ngự, nhịp, target chạy chỗ | `match-decision.util.ts` |
| `buildSnapshot`, thời lượng khung, chạy đà | `match-snapshot.util.ts` |
| `generateNextMatchTick` và các bước của nó (mục 3.4) | `match-tick.ts`, `match-tick-context.ts`, `match-tick-restart.ts`, `match-tick-action.ts`, `match-tick-pass.ts` |

---

## 1. Các chế độ chơi

### 1.1 Tổng quan

| Chế độ | Trạng thái | Lối vào |
|---|---|---|
| **Du đấu giao hữu theo quốc gia** (1.7) | 🆕 Thay Campaign 10 màn trên UI | Nút "Campaign" ở Club hub |
| **Story** (1.8) | 🆕 Nội dung lấy từ `story.md` (người dùng đang viết) | Nút "Story" ở Club hub |
| **Campaign vs AI** (10 màn cũ) | Dữ liệu cũ giữ nguyên, không còn hiện trên Club hub | `/match/ai` |
| **Xem trận trực tiếp** | ✅ Hoạt động (dùng cho Campaign) | `/match/live/:matchId`, mở dạng modal |
| **Training Room** (sân tập) | ⚠️ Server và client đã làm xong nhưng **không có nút mở** trong UI | Không vào được |
| **PvP** | ⛔ Placeholder ("Đang cập nhật"), không có module server | `/match/pvp` |
| **Shop** | ✅ Hoạt động (5.9) | Club hub, `/shop` |
| **Tournament** (`tourment`) | ⛔ Module rỗng. Entity chỉ có `id` và bị đặt nhầm tên class `TeamEntity` | — |
| **Đấu giải** (1.11) | 🆕 7 hạng, mỗi mùa 20 đội, 38 vòng | Mục "Đấu giải" ở Sảnh, `/league` |
| **Gacha** | ✅ Hoạt động | Club hub, `/gacha` |
| **Điểm danh 7 ngày** | ✅ Hoạt động. Tự mở khi có thể nhận thưởng | Club hub |
| **Chọn CLB khởi đầu** | ✅ Bắt buộc khi chưa có đội | `/team-setup` |
| **Đội hình / chiến thuật** | ✅ Hoạt động (`LineupPopup`) | Club hub, nút "Đội hình" |

Enum `MatchMode` phía web có `casual` và `ai_campaign`. Server trả về `mode` (mặc định `casual`) và một object `gameplay` cố định (`passSpeedScale 1.05`, `interceptionRadius 1.02`, `gkBuildUpBias 1`, `tempoScale 1.05`). Hai giá trị này **không được lưu và engine không dùng**.

### 1.2 Bắt đầu: lập CLB

Từ 2026-12-25 (1.9 OB7–OB8) người chơi chọn một trong 20 đội mặc định, rồi đặt lại tên:

1. Trang `/team-setup` 3 bước: chọn đội (20 đội, mỗi đội một huy hiệu), đặt tên CLB (điền sẵn tên đội đã chọn), đặt tên HLV.
2. `POST /api/v1/teams` `{ logo, name, managerName }` tạo đội USER (mỗi user chỉ được 1 đội) với 20 cầu thủ của đội mặc định mang huy hiệu đó (OB8) và đội hình 4-3-3 đã lưu.
3. Ngân sách khởi đầu: **360.000.000**.

Đường cũ `POST /api/v1/teams/club/:clubId` (body tuỳ chọn `{ name }`, OB6) chỉ còn nhận 20 CLB mặc định; CLB khác bị từ chối (400) và không tạo đội.

Đội BOT do migration tạo: mỗi CLB một đội BOT, đội hình 4-4-2 (formation = 1), pressure 50.

### 1.3 Campaign

- `POST /campains/team/:teamId/normal` (idempotent) tạo **10 màn** (level 1–10).
  - Đối thủ: 10 đội BOT đầu tiên theo `id`, trừ đội của user. Màn i gặp `botTeams[(i-1) % n]`.
  - Thưởng: **1.000.000 × level** (tổng 55 triệu), cộng vào `teams.budget`.
- **Không có tăng độ khó theo code.** Độ khó chỉ đến từ thứ tự đội BOT.
- Mở khoá: chỉ **thắng** mới qua màn. Hoà hoặc thua phải đá lại. Thưởng chỉ trả **một lần** (khi level thực sự tăng).
- Trạng thái thẻ màn: Locked (`level > campaignLevel`), Cleared, Retry Required, Unlocked.
- Luồng client: chọn màn → `TacticsPopup` (xem trước đội hình, cần đủ 11 người) → `POST /matches/campaign/start` → mở `/match/live/:id`.
- Khi kết thúc trận (MATCH_END), kết quả campaign `{stageCleared, unlockedLevel, rewardGranted, …}` được gắn vào event và packet `match:completed`. Overlay hiện "YOU WIN" hoặc "RETRY".

### 1.4 Training Room (sân tập, chưa mở trong UI)

- Không phải trận đấu: chỉ có một đội (của bạn), không đối thủ, không tính điểm. Mỗi request độc lập (stateless).
- `GET /training-room`: cầu thủ, vị trí lưới (`x = 12 + (i%6)·15`, `y = 18 + row·16`), snapshot rỗng.
- `POST /training-room/event` nhận `{event, selectedPlayerId, activePlayerIds, positions, tick}`.
  - Có 15 bài tập: warmup, sprint, passing, pass_normal, pass_through, pass_lob, shooting, skill, dribble_magic, dribble_lightning, tank_tackle, free_kick_pass, free_kick_through, free_kick_lob, free_kick_shoot.
  - Tốc độ bóng: skill 44, lightning 42, sút 38, tank 34, magic 32, chọc khe 28, chuyền 23, bổng 18.
  - Hệ số tốc độ người: sprint ×1.45, lightning ×2.05, magic ×1.7, tank ×1.55.
  - Tốc độ cơ bản của cầu thủ được chọn: `2.8 + pace/18`.

### 1.5 Gacha

- Mỗi lượt quay tốn **360.000**, trừ vào budget. Chỉ có quay đơn.
- Tỉ lệ "SSR" cơ bản **10%**. **Bảo hiểm cứng ở lượt 80**; từ lượt 70 hiện gợi ý "Đảm bảo tiếp theo". Bộ đếm reset khi ra SSR.
- ⚠️ **Độ hiếm chỉ là nhãn**: cầu thủ được chọn ngẫu nhiên đều trong các dòng banner cùng `bannerCode`, không phụ thuộc rarity. Quay trùng vẫn tạo bản sao mới.
- Đội đã đủ 50 cầu thủ (6.7 SG5) thì lượt quay bị từ chối và không trừ tiền. Trừ tiền và thêm cầu thủ nằm trong một transaction.
- Banner seed: `redlock-loki`, `redlock-isagi`.

### 1.6 Điểm danh 7 ngày

| Ngày | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---|---|---|---|---|---|---|
| Thưởng | Cầu thủ **Hao Steven** | 1.000.000 | 1.500.000 | 2.000.000 | 3.000.000 | 5.000.000 | Cầu thủ **Tien Ryan** |

- Mỗi ngày (theo múi giờ Asia/Bangkok) nhận tối đa 1 lần. Không cần nhận liên tục.
- Chu kỳ chỉ chạy một lần, không lặp lại.
- Đã sở hữu cầu thủ thưởng thì bỏ qua.
- **Hai cầu thủ thưởng (2026-12-25)** là cầu thủ thường: mùa `normal`, không có skill, không có banner gacha. Dữ liệu ở `reward_player.json`:

| | Hao Steven | Tien Ryan |
|---|---|---|
| Ngày | 1 | 7 |
| Vị trí / OVR ban đầu | ST / 69 | CM / 71 |
| Chiều cao, da | 1m72, trắng | 1m75, trắng |
| Quốc tịch | Anh | Anh |

- Hao Steven cần cho Story Chương 1 Màn 2 (1.8 S16). Tài khoản đã nhận quà ngày 1 cũ (Loki) được seed tặng thêm Hao Steven, một lần; Loki vẫn giữ. Loki và Isagi Yoichi vẫn có ở gacha.

### 1.7 Du đấu giao hữu theo quốc gia

> Đặc tả viết trước khi code (2026-12-18). Thay Campaign 10 màn trên Club hub: đội của bạn đi du đấu từng quốc gia, mỗi nước 5–10 đội, thắng thì nhận thưởng.

| Mã | Luật |
|---|---|
| T1 | **8 quốc gia, theo thứ tự:** Việt Nam (5 đội), Thái Lan (6), Nhật Bản (6), Hàn Quốc (7), Hà Lan (8), Bồ Đào Nha (8), Đức (9), Brazil (10). Tổng 59 đội. Cờ và tên lấy từ bảng `countries` (theo slug) |
| T2 | **Mở khoá quốc gia:** nước đầu mở sẵn; nước sau mở khi đã thắng hết các đội của nước trước (kể cả đội trùm) |
| T3 | **Trong một nước:** đá lần lượt; thắng mới mở đội kế; hoà hoặc thua thì đá lại (như Campaign cũ) |
| T4 | **Sức mạnh đối thủ** (mức chỉ số trung bình của đội): nước thứ k (0–7) có nền 56 + 4,5k. Đội thường thứ j (0 … n−2) mạnh dần tới nền + 6; đội cuối là **đội trùm** = nền + 9 (tối đa 95). Thẻ đội hiện "sức mạnh" để người chơi so với OVR đội mình |
| T5 | **Đội hình đối thủ sinh tự động, cố định** (seed theo quốc gia + số thứ tự): sơ đồ, chiến thuật, chỉ số theo vai trò như bộ đội mô phỏng (`sim-roster`), tên cầu thủ theo quốc gia, tên đội theo thành phố. Không thêm cầu thủ vào bảng `players`: mỗi đối thủ chỉ là 1 dòng `teams` (BOT, không chủ) + 1 dòng `generated_teams`; cầu thủ được sinh lúc vào trận, với id dành riêng (từ 800.000.000) để không trùng cầu thủ thật. Cầu thủ sinh tự động là cầu thủ thường nên **không có skill** (8.0 SP1, 2026-12-21; trước đó đội thường 10 %, đội trùm 35 %); đội trùm mạnh hơn nhờ chỉ số (`bossLift`) |
| T6 | **Thưởng thắng (lần đầu):** (0,8 + 0,45k) triệu × (1 + 0,12j), đội trùm × 2, làm tròn 100.000. **Xong một nước:** thêm (2 + 1,5k) triệu và 1 thẻ huấn luyện (Đồng cho 3 nước đầu, Bạc cho 3 nước giữa, Vàng cho 2 nước cuối). Mọi thưởng chỉ trả một lần |
| T8 | **Lối chơi HLV của đối thủ** (7.7, 2026-12-21): mỗi đội sinh tự động (du đấu, story) có một lối chơi, bốc từ seed của đội (`pickGeneratedCoachStyle`, dòng ngẫu nhiên riêng nên đội hình không đổi), lưu vào `spec.coachStyle` và `teams.play_style`. Đội thường: 6 lối chơi như nhau. Đội trùm (đội cuối của nước, màn cuối của chương story) nghiêng về các lối chơi thắng nhiều nhất trong ma trận 7.7: Kiểm soát bóng × 2, Tấn công biên × 1,6, Dồn quân × 1,6, ba lối chơi còn lại × 0,7. Đội tạo trước ngày này được cập nhật lần sau khi mở du đấu / story (spec đổi). Cầu thủ của các đội này có style cầu thủ (5.10 PB8) |
| T7 | **Dữ liệu:** dùng lại `campains` / `campain_matches`. Mỗi nước của một đội là một `campains` với `mode = 'tour'`, `country_id`; mỗi đối thủ là một `campain_matches` (`level` = thứ tự, `stage_key`). Campaign 10 màn cũ (`mode = 'normal'`) giữ nguyên dữ liệu, chỉ không hiện trên Club hub |
| T8 | EXP cầu thủ cộng như mọi trận (5.8) |

**Ước lượng tổng thưởng:** Việt Nam ≈ 6 triệu + 2 triệu + thẻ Đồng; Brazil ≈ 66 triệu + 12,5 triệu + thẻ Vàng; cả 8 nước ≈ 300 triệu.

### 1.8 Chế độ Story

> Đặc tả viết trước khi code (2026-12-18). Nội dung do người dùng viết trong `story.md` (đang phát triển). Code chỉ đọc file đó; khi file còn trống thì hiện chương mẫu trong `story.sample.md` (đánh dấu "Mẫu").

| Mã | Luật |
|---|---|
| S1 | **Cấu trúc:** chương → màn; mỗi màn là một trận |
| S2 | **Nguồn:** mọi thứ của Story nằm trong thư mục `story/` ở gốc repo (từ 2026-12-22): `story/story.md` (các chương), `story/story.sample.md` (chương mẫu, chỉ dùng khi `story.md` chưa có chương nào), `story/bible.md` (hồ sơ cốt truyện, server không đọc), `story/art` (ảnh, S14). Server đọc `story/story.md` (biến môi trường `STORY_FILE` nếu có; `story.md` cũ ở gốc repo vẫn được đọc nếu thư mục không có), đọc lại khi file đổi. Docker: `deployments/docker/docker-compose.yml` mount `story/` vào `/app/story` của backend (chỉ đọc), nên sửa truyện hay ảnh không cần build lại image. Màn sai định dạng bị bỏ qua và được liệt kê trong danh sách lỗi (API trả về, Story popup hiện ra) |
| S3 | **Định dạng:** `# Chương N: Tên chương`, rồi mỗi màn `## Màn M: Tên màn` kèm một khối ` ```man ` gồm các dòng `khoá: giá trị`, sau đó các phần `### Mở đầu`, `### Thắng`, `### Thua` (văn bản tự do). Hướng dẫn đầy đủ ở đầu `story/story.sample.md` |
| S4 | **Đối thủ:** `doi_thu: tour vietnam 3` (dùng lại đội du đấu thứ 3 của Việt Nam), hoặc tự sinh với `suc_manh`, `ten_doi`, `quoc_gia`, `so_do` (vd 4-3-3), `ngoi_sao` (tên cầu thủ trong bảng `players`, ví dụ cầu thủ đặc biệt, được xếp vào đúng vị trí của họ; từ 2026-12-25 chỉ dùng ở màn cuối chương, S17), `nhan_vat` (S17) |
| S5 | **Mục tiêu (v1, phải đạt tất cả):** `ket_qua: thang` (mặc định) hoặc `khong_thua`; `cach_biet: N` (thắng cách biệt ≥ N); `giu_sach_luoi: co`; `ghi_ban_toi_thieu: N`; `nguoi_ghi_ban: <tên cầu thủ của bạn>`; `nguoc_dong: co` (bị dẫn trước rồi vẫn thắng) |
| S6 | **Mở khoá:** màn đầu của chương đầu mở sẵn; đạt mục tiêu mới mở màn kế; xong chương mới mở chương kế. Chưa đạt thì đá lại. Màn đã qua vẫn đá lại được ("Đá lại") nhưng thưởng chỉ trả lần đầu |
| S7 | **Thưởng (lần đầu đạt):** `thuong: <số tiền>` vào ngân sách, `the: training_card_s / _m / _l` (tuỳ chọn) |
| S8 | **Văn bản:** "Mở đầu" hiện trước trận; sau trận hiện "Thắng" nếu đạt mục tiêu, "Thua" nếu chưa |
| S9 | **Dữ liệu:** mỗi chương của một đội là một `campains` với `mode = 'story'`, `chapter_key`; mỗi màn là một `campain_matches` với `stage_key`. Thêm màn mới vào `story.md` thì lần mở sau tự tạo thêm |
| S10 | **Ngôi sao viết trong truyện** (từ 2026-12-25 chỉ màn cuối của chương có ngôi sao, S17)**:** mỗi màn có 0–2 khối ` ```sao ` với `ten` (bắt buộc), `vi_tri` (GK, CB, LB, RB, LWB, RWB, CDM, CM, CAM, LM, RM, LW, RW, ST; viết DM/AM/CF cũng được), `suc_manh` (30–99, mặc định = sức mạnh đội + 8), `skill` (slug, ví dụ `kaiser-shot`, tuỳ chọn), `gioi_thieu`. Cầu thủ này **thay một cầu thủ tự sinh** của đội đối thủ: ưu tiên đúng vị trí, rồi cùng vai trò (thủ môn / hậu vệ / tiền vệ / tiền đạo), rồi vị trí cuối sân; ngôi sao GK chỉ thay GK. Chỉ số sinh quanh `suc_manh` (bộ sinh cầu thủ của đội tự sinh với mức `suc_manh`, seed theo tên), nên luôn giống nhau giữa các lần đá và nhỉnh hơn cả đội. Skill chỉ được giữ nếu vị trí dùng được skill đó (cùng luật với cầu thủ thường); không thì cảnh báo và bỏ skill. Thiếu `ten`, `vi_tri` sai hoặc `suc_manh` ngoài 30–99 là lỗi (màn bị bỏ qua); khối thứ 3 trở đi bị bỏ qua kèm cảnh báo. `ngoi_sao:` (cầu thủ có sẵn trong bảng `players`) vẫn dùng được; cả hai loại đều là ngôi sao. Đối thủ `tour` có khối ` ```sao ` dùng một bản sao riêng của đội du đấu cho màn đó, đội du đấu gốc không đổi |
| S11 | **Hội thoại (kiểu visual novel):** trong `### Mở đầu`, `### Thắng`, `### Thua`, mỗi dòng không trống là một bước (một lần bấm): `[Cảnh: …]` là thẻ cảnh; `**Tên:** lời thoại` (hoặc `**Tên**: …`; phải có dấu hai chấm) là lời thoại; dòng khác là lời kể (cả dòng bọc `*…*` thì bỏ dấu nghiêng). `{doi_nha}` được thay bằng tên đội của người chơi. Văn bản cũ không có cú pháp này vẫn chạy (mỗi dòng là một đoạn lời kể). Màn hình: hộp thoại ở dưới với tên người nói và huy hiệu chữ cái đầu (một màu cố định cho mỗi tên), chữ hiện dần (bấm lần đầu hiện hết, bấm lần nữa sang bước sau), lời kể in nghiêng không có tên, thẻ cảnh chiếm cả bề ngang; nút "Bỏ qua", số bước "n/N"; Space / Enter cũng chuyển bước, Esc đóng. "Mở đầu" chạy khi bấm "Bắt đầu trận" / "Đá lại"; bước cuối ("Vào trận") mở bảng chiến thuật trước trận như cũ. "Thắng" / "Thua" chạy khi hết trận, trên bảng kết quả (xem lại được) |
| S12 | **Giới thiệu ngôi sao lúc giao bóng:** trận Story còn ở phút 0 thì trước khung hình đầu tiên hiện một thẻ cho mỗi ngôi sao của đối thủ (tên, vị trí, chỉ số, tên và biểu tượng skill, `gioi_thieu`; ngôi sao lấy từ `ngoi_sao` thì chỉ số là OVR ở vị trí chính). Bấm để sang thẻ sau; thẻ cuối ("Vào trận") mới cho trận chạy. Chỉ hiện một lần mỗi lần mở trận; "Đặt lại trận" không hiện lại |
| S13 | **Thưởng cầu thủ đặc biệt (2026-12-21):** khoá `cau_thu: <tên>` trong khối ` ```man ` (tên trong bảng `players`). Lần đầu đạt mục tiêu của màn, người chơi nhận **một bản của cầu thủ đó như một lượt gacha** (`user_players` mới, EXP 0, vị trí và skill của bản gốc), trong cùng giao dịch trả tiền / thẻ nên chỉ một lần. Đã có một phiên bản của cầu thủ đó (cùng danh tính, 6.5) thì bản mới vẫn được thêm, luật một phiên bản đưa nó vào danh sách chờ; không bao giờ chặn. Tên không có trong dữ liệu: cảnh báo ở Story popup, màn vẫn chơi và trả thưởng khác, không có cầu thủ. Màn hiện "Phần thưởng: cầu thủ đặc biệt" (tên, vị trí, skill, OVR); danh sách màn có dòng "+ tên"; bảng kết quả hiện "Cầu thủ mới gia nhập". `story.md` (5 chương × 10 màn) đặt `cau_thu` ở màn 10 mỗi chương: Tiago Marlen → Dario Brask → Oren Kastell → Caio Venturim → Isagi Yoichi |
| S14 | **Chân dung và ảnh nền (2026-12-22):** `story/art/manifest.json` liệt kê nhân vật (`names`: tên người nói viết trong truyện, ví dụ `Thu Hà`, `{hlv}`), 9 cảm xúc (`binh-thuong` mặc định, `vui`, `cuoi`, `buon`, `gian`, `ngac-nhien`, `lo-lang`, `suy-tu`, `met`; có tên tiếng Việt và tên gọi khác) và bối cảnh (`keywords`). Câu thoại ghi cảm xúc trong ngoặc sau tên: `**Thu Hà (vui):** …` (viết có dấu được: `(ngạc nhiên)`); người nói là `Thu Hà`, không ghi là bình thường; cảm xúc lạ chỉ bị cảnh báo. Server gắn vào mỗi bước: câu thoại có `emotion` (khi có ghi) và `portrait` = `/story-art/characters/<nhân vật>/<cảm xúc>.<webp|png|svg>` (thiếu file cảm xúc đó thì dùng file bình thường; không có nhân vật thì `null`); thẻ cảnh có `background` = `/story-art/scenes/<bối cảnh>.<…>`, chọn bối cảnh đầu tiên trong manifest có từ khoá xuất hiện trên thẻ cảnh (so theo nguyên từ, không dấu; `a+b` là phải có cả hai). Cùng một tên mà có `.webp` / `.png` thì dùng trước `.svg` (ảnh vẽ tay thay ảnh sinh tự động mà không cần sửa gì). Ảnh phục vụ ở `/story-art` (`app.module.ts`, `STORY_ART_DIR` đổi được thư mục). Ảnh sinh bằng `node scripts/generate-story-art.js` (đọc manifest; chân dung 600 × 800 vẽ nửa người từ đầu tới giữa đùi, mắt ở y ≈ 170, mỗi cảm xúc kèm một cử chỉ tay; ảnh nền 1600 × 900). Màn hình (web `StoryDialogue`, mobile `components/StoryDialogue`): ảnh nền phủ kín phía sau, tối ở trên (thanh trên cùng) và ở dưới (hộp thoại), thẻ cảnh cho thấy ảnh rõ hơn; chân dung người đang nói đứng bên trái cột chữ (giữa màn hình khi màn hẹp), hộp thoại che từ khoảng hông trở xuống; người nói mới thì chân dung trượt vào, cùng người đổi cảm xúc thì chỉ đổi ảnh; huy hiệu tên dùng mặt của chân dung (không có chân dung thì vẫn là chữ cái đầu). Ảnh được tải trước khi bắt đầu hội thoại. Phần mở đầu cho tài khoản mới (1.9) đọc được cú pháp cảm xúc nhưng chưa có ảnh. Cầu thủ đặc biệt (`players` trong manifest) có 9 cảm xúc trong áo đấu đặc biệt ở `story/art/players/<id>/` và một ảnh thẻ vuông `apps/mobile/assets/game/player/<identity key>.svg`; mobile dùng ảnh thẻ khi cầu thủ không có ảnh tải lên (danh sách, trang cầu thủ) và ưu tiên nó khi quay gacha (ảnh của lượt quay là ảnh banner) |
| S15 | **Màn chắc thắng (2026-12-25):** khoá `chac_thang: co`, hoặc `chac_thang: N` (1–5) để thắng cách biệt ít nhất N bàn; `co` là N = 1. Người chơi luôn thắng màn đó, dù đội hình yếu. Không có kịch bản: khung hình nào làm hỏng lời hứa thì engine chạy lại đúng khung đó với hạt giống khác (`match/match-assured-win.util.ts`). (a) Đối thủ không được ghi bàn khi bàn đó xoá mất cách biệt đã hứa; với N > 1 thì N bàn được chia đều theo thời gian: bàn hứa thứ k tới hạn ở k/N của các mốc phút 55 và 75 dưới đây; (b) từ phút 55, đội người chơi chưa dẫn thì cú sút của họ được chạy lại tới khi vào; (c) từ phút 75, có bóng gần khung thành cũng có thể thành bàn; (d) **cách biệt phải có trong 90 phút + bù giờ, trọng tài không bao giờ chờ bàn thắng** (sửa ngày 2026-12-25; bản trước cho đồng hồ đứng ở 90 và đá tiếp tới khi đủ bàn). Khi một bàn hứa bị trễ (mốc k/N của phút 75): đội người chơi ép sân, mỗi khung lấy lần chạy có lợi nhất trong 7 (17 từ phút 84); cầu thủ của họ vào phong độ cao, đối thủ xuống phong độ (chỉ số tạm kéo một nửa, từ phút 78 kéo hết, về 95 và 40; thể lực giữ nguyên). Từ phút 78 còn chưa đủ thì engine chạy thử trước 12 khung với 9 hạt giống và đi theo lần có bàn. Phong độ tạm chỉ dùng trong lúc tính khung: chỉ số thật của cầu thủ không đổi, hết trễ là hết. Trận vẫn tất định theo seed; cờ `assuredWin` nằm trong replay log. Trận không có khoá này không đi qua đoạn mã đó. Dùng ở Chương 1 Màn 1 (`co`) và Chương 1 Màn 2 (`3`, tức thắng hơn 2 bàn). Đo: 277 trận giả lập có khoá (`co` và `3`) đều đủ cách biệt, và đủ trước phút 90:00; không có khoá, đội 62 gặp đội 40 thắng 19/31 |
| S16 | **Màn cần một cầu thủ (2026-12-25):** khoá `can_cau_thu: <tên>`. Bắt đầu trận khi cầu thủ đó không ở đội hình chính thì bị từ chối (400) kèm lời nhắc xếp người đó vào, và chỗ nhận nếu là quà điểm danh. Mục tiêu của màn có thêm dòng "Có <tên> trong đội hình chính". So theo tên, không phân biệt hoa thường và dấu. Màn đã qua thì đá lại không cần nữa. Dùng ở Chương 1 Màn 2: Hao Steven (`campain/story.required-player.ts`) |
| S17 | **Chỉ màn cuối chương có cầu thủ đặc biệt (2026-12-25):** màn 1–9 của mọi chương không có ` ```sao ` hay `ngoi_sao`. Nhân vật của truyện vẫn có mặt nhờ khoá `nhan_vat: Tên (VT), Tên (VT)`: cầu thủ tự sinh ở vị trí đó (hoặc gần nhất, cùng cách chọn với S10) chỉ **đổi tên**, không có skill, chỉ số như cả đội, không có thẻ giới thiệu lúc giao bóng. Lời giới thiệu cũ của họ giữ trong `story.md` dưới dạng chú thích HTML. Đội đối thủ đã sinh trước ngày này được sửa theo khi vào trận, không cần tạo lại chương (`withCurrentStoryPlayers`) |
| S18 | **Màn cần nâng chỉ số (2026-12-25):** khoá `can_nang_chi_so: co`. Khi chưa có cầu thủ nào của người chơi được cộng điểm (5.8), bắt đầu trận bị từ chối (400) kèm lời nhắc cách cộng. Mục tiêu của màn có thêm dòng "Đã nâng chỉ số cho ít nhất một cầu thủ". Tài khoản có chỉ số tăng từ luật tự tăng cũ được tính là đã nâng. Màn đã qua thì đá lại không cần nữa. Dùng ở Chương 1 Màn 3; hướng dẫn ở 1.9 TU6 |

### 1.9 Phần mở đầu cho tài khoản mới: "Tiến đến đỉnh cao"

> Làm ngày 2026-12-21. Luồng của tài khoản mới: **phần mở đầu** (hội thoại, rồi pha bóng cuối cùng của một trận chung kết; chỉ là trình diễn, engine không chạy) → **lập CLB 3 bước** (logo, tên CLB, tên HLV) → **lời dẫn truyện** (nhân viên văn phòng thành HLV) → **sảnh CLB với hướng dẫn từng bước** (TU1–TU5) → người chơi tự chơi → sau Chương 1 Màn 2 có thêm hướng dẫn nâng chỉ số (TU6).

| Mã | Luật |
|---|---|
| OB1 | **Khi nào hiện:** người chơi chưa có đội (bị `RequireStarterTeam` đưa tới `/team-setup`) và trình duyệt này chưa ghi nhận đã xem cho tài khoản đó (`localStorage` khoá `b4f-onboarding-seen:<userId>`). Xem hết hoặc bấm "Bỏ qua" đều ghi nhận. Admin không bao giờ thấy. Trang lập CLB có nút "Xem lại phần mở đầu". Tài khoản đã có đội không đi qua trang này nên không thấy |
| OB2 | **Trình tự:** hội thoại mở đầu → pha bóng phút 90 → hội thoại kết → trang lập CLB (OB7). "Bỏ qua" (hoặc Esc) ở bất kỳ bước nào đi thẳng tới trang chọn đội. Hội thoại dùng `StoryDialogue` (1.8 S11): bấm / Space / Enter để sang câu |
| OB3 | **Pha bóng (dựng sẵn, không mô phỏng):** danh sách khung hình cố định (`onboarding/onboardingTimeline.ts`), phát qua `useMatchMotion` với `skillCharge` như trận live, trên `MatchPitch` và `Scoreboard` của màn trận. Bảng tỉ số B4F 2–2 Bức Tường Thép, 90:00, "Hiệp 2". Các nhịp: (a) đối thủ dồn lên phần sân nhà, Isagi đoạt bóng gần vòng tròn giữa sân, ngừng một nhịp; (b) Isagi dẫn bóng rồi dùng **Eagle Eye** chọc khe xuyên hàng thủ, ống nhắm khoá điểm rơi trước mặt Loki; (c) Loki đón bóng trong tư thế lao tới, Dario Brask lao vào với **Tank Tackle**; (d) Loki dùng **Lightning Dribble** vượt qua Brask, đối mặt thủ môn; (e) Oren Kastell dùng **Iron Grip**: hai cánh tay phát sáng dang rộng phủ kín khung thành (OB4); (f) Loki dùng **Thunder Shot**, bóng đập vỡ hai cánh tay rồi vào lưới, 3–2, ăn mừng, hết trận, nút "Nhấn để tiếp tục". Tổng khoảng 14–15 giây (gồm thời gian tụ lực của skill). Mỗi nhịp có một dòng chú thích dưới bảng tỉ số |
| OB4 | **Hiệu ứng mới (chỉ có ở phần mở đầu):** *Cánh tay Iron Grip*: hai cánh tay lớn mọc từ vai thủ môn, bàn tay xoè che hai cột và cả miệng khung thành, viền trắng lõi sáng, quầng đỏ; hiện ra (phóng từ người thủ môn) ngay sau nhịp tụ lực của Iron Grip, sáng nhẹ lên xuống trong lúc chờ. *Vỡ*: khi bóng của Thunder Shot đi qua vạch `GRIP_IMPACT_Y` (7,6), vết nứt chạy dọc hai cánh tay từ điểm va chạm, cánh tay vỡ tan, khoảng 24 mảnh văng ra xa điểm va chạm, chớp sáng và vòng sóng xung kích, cả sân giật nhẹ một nhịp. Vẽ bằng SVG cho sân dọc; sân ngang (≥ 981px) xoay cùng hình. `prefers-reduced-motion`: không có chuyển động, cánh tay chỉ hiện ra rồi biến mất |
| OB5 | **Nơi sửa nội dung:** lời thoại, tên đội, tên cầu thủ, chú thích từng nhịp: `apps/web/src/onboarding/onboardingScript.ts` (cùng cú pháp với `story.md`: `[Cảnh: …]`, `**Tên:** …`, dòng khác là lời kể). Vị trí cầu thủ, đường bóng, thời lượng từng nhịp: `onboardingTimeline.ts` (đơn vị sân như engine: x 0–100 ngang, y 0–100 dọc, REDLOCK tấn công về y = 4) |
| OB6 | **Tên CLB:** luật (web `lib/teamName.ts` và server `team/team-name.util.ts` giống nhau): sau khi bỏ khoảng trắng thừa còn 3–30 ký tự; chỉ chữ (có dấu tiếng Việt), số, khoảng trắng và `. ' - &`; có ít nhất một chữ cái. Server chuẩn hoá (NFC, gộp khoảng trắng) rồi lưu vào `teams.team_name` (VARCHAR 191, không cần migration). Tên sai luật bị từ chối (400, câu báo lỗi tiếng Việt), không tạo đội. Đường cũ `POST /api/v1/teams/club/:clubId` (chọn CLB có sẵn) vẫn chạy: body tuỳ chọn `{ name }`, không gửi thì tên đội là tên CLB |
| OB7 | **Lập CLB 3 bước** (`/team-setup`, `TeamSetupPage`): (1) chọn **đội**: 20 đội mặc định (OB8), mỗi đội một huy hiệu; danh sách `STARTER_CLUBS` ở app `onboarding/crests.ts` và ở server `team/starter-squad.config.ts` phải giống nhau; (2) **tên CLB** (OB6); (3) **tên HLV** = tên người chơi: 2–24 ký tự sau khi bỏ khoảng trắng thừa, chỉ chữ (có dấu), khoảng trắng và `. ' -`, có ít nhất một chữ cái, không có số. Bên cạnh là ô xem trước (logo, tên CLB, "HLV …"). "Tạo đội" gọi `POST /api/v1/teams` với `{ logo, name, managerName }`; server kiểm tra cả ba trước khi ghi gì, lưu logo vào `teams.img_url` (`/crests/<slug>.svg`) và tên HLV vào `teams.manager_name` (VARCHAR 64, NULL được; migration `1788182400000-AddTeamManagerName`). **{hlv}** trong `story.md`, lời dẫn truyện và mọi hội thoại (cả tên người nói, ví dụ `**{hlv}:** …`) được thay bằng tên HLV. **Không có tên mặc định** (từ 2026-12-22; trước đó là "Huy"). Thứ tự lấy tên: (1) tên HLV của đội (`teams.manager_name`), tức tên người chơi đặt khi lập CLB; (2) đội chưa có tên HLV (tạo trước khi có bước đặt tên, hoặc qua đường cũ chọn CLB có sẵn) thì dùng **tên tài khoản** đặt lúc đăng ký (`users.userName`), viết đúng như đã đăng ký; (3) không có cả hai thì dùng từ chung **"HLV"** (tiếng Việt) / **"Coach"** (tiếng Anh) theo ngôn ngữ của đoạn chữ, không bao giờ là một tên người tự đặt ra. Mỗi phía quyết định ở đúng một chỗ: server `resolveManagerName` (`team/team-name.util.ts`; `GameModesService.getStory` đưa thêm tên tài khoản của người gọi; truyện hiện chỉ có bản tiếng Việt nên từ chung phía server là "HLV"), app `resolveManagerName` (`lib/story.ts`, từ chung ở từ điển `modes.coachNameFallback`), màn hình đọc qua hook `useManagerName()` (`hooks/useTeam.ts`) chứ không tự lấy từ session. Đoạn "Thắng" / "Thua" server gửi kèm kết quả trận còn nguyên `{hlv}` và `{doi_nha}`, app điền. Migration `1788614400000-BackfillTeamManagerName` điền `manager_name` đang trống bằng tên tài khoản cho đội của người chơi (type USER, chủ là một tài khoản có thật; không đụng đội tự sinh và đội bot) khi tên đó đúng luật tên HLV; tên tài khoản không đúng luật (có số, có `_`) thì để NULL và hiện qua bước (2); `down` không xoá tên. Sảnh CLB hiện "HLV <tên>" theo cùng thứ tự (không có tên nào thì chỉ hiện "HLV") |
| OB8 | **20 đội mặc định (2026-12-25; thay đội khởi đầu chung):** Crimson Rovers, Iron Lions, Night Hawks, Crown Athletic, Thunder City, Riverside United, Starlight FC, Floodlight Town, Summit Wanderers, Black Bulls, Phoenix Borough, Keystone Union, Anchor Bay, Gearworks FC, Oakheart Athletic, Grey Wolves, Castle Rangers, Swift Arrows, Diamond City, Moonlight Sporting. Mỗi đội có 20 cầu thủ riêng, không cầu thủ nào thuộc hai đội: 2 GK, 4 CB, 2 LB, 2 RB, CDM, 3 CM, CAM, LW, RW, 3 ST. OVR ở vị trí chính của mọi cầu thủ nằm rải rác trong 60–65, mùa `normal`, không có skill; các đội ngang sức, chỉ khác nét mạnh. Dữ liệu là `starter_clubs.json` (giải "B4F Starter League"), sinh bằng `node scripts/generate-starter-clubs.js` ở gốc repo. Các CLB này chỉ là mẫu: không có đội BOT hay thẻ của admin. Kèm theo là đội hình 4-3-3 đã lưu (`STARTER_LINEUP`), nên trận đầu tiên bắt đầu được ngay. Đội tạo trước ngày này giữ nguyên cầu thủ. Hao Steven đến từ điểm danh ngày 1 (TU2) |
| OB9 | **Lời dẫn truyện** (ngay sau khi tạo đội, trên sảnh CLB, trước hướng dẫn): `PROLOGUE_SCRIPT` trong `onboardingScript.ts`, chạy bằng `StoryDialogue`: văn phòng tầng mười hai, {hlv} hai mươi tám tuổi vẽ sơ đồ lên mặt sau tờ hoá đơn, câu hỏi của Khánh, "Tại sao lại không?", rồi câu lạc bộ ở thị trấn nhỏ ({doi_nha}). "Bỏ qua" chỉ bỏ lời dẫn, hướng dẫn vẫn chạy |
| TU1 | **Ai thấy hướng dẫn:** chỉ tài khoản vừa tạo đội qua OB7 (lúc tạo đội, `localStorage` khoá `b4f-tutorial:<userId>` được ghi `{ status: 'prologue' }`). Tài khoản cũ và admin không có khoá này nên không bao giờ thấy. Tiến độ (`prologue` → `running` + mã bước → `done`) lưu sau mỗi bước, tải lại trang thì tiếp đúng bước. "Bỏ qua hướng dẫn" (hỏi lại trước khi bỏ; Esc cũng mở câu hỏi này) hoặc xem hết đều ghi `done`. Trong lúc lời dẫn / hướng dẫn chạy, bảng điểm danh 7 ngày không tự mở; xong thì sảnh trở lại như thường |
| TU2 | **Các bước** (`onboarding/tutorial/tutorialSteps.ts`, lời của "Trợ lý Thu Hà", gọi người chơi là "thầy {hlv}"): (a) chào, giới thiệu thanh trạng thái sảnh; (b) bấm thẻ Story → "Bắt đầu trận" của màn đang mở (Chương 1, Màn 1; màn đã qua thì là "Đá lại") → xem đoạn Mở đầu và thẻ ngôi sao như thường → "Bắt đầu trận" trong bảng đội hình; (c) trên màn trận, **trước khi giao bóng** (trận giữ nguyên, đồng hồ không chạy): bảng tỉ số, sân và hai thanh thể lực / nộ, thống kê và diễn biến, nút Chiến thuật / Dừng / Đặt lại; bấm "Giao bóng" thì trận chạy tới hết, hướng dẫn không hiện gì trong lúc đó; (d) bảng kết quả: thắng thì nói về tiền thưởng và EXP, thua thì "không sao, đá lại sau"; bấm nút để về sảnh, đóng cửa sổ Story; (e) Điểm danh → "Nhận quà ngày 1" (Hao Steven) → đóng; (f) Đội hình → bấm ô ST → chọn Hao Steven (người cũ ra dự bị; kéo thả để đổi chỗ) → "Lưu đội hình" → "Chi tiết" của Hao Steven → giới thiệu vị trí / tổng chỉ số / Cấp và EXP, rồi chỉ số chi tiết và skill → "Đóng" → chiến thuật trước trận → đóng Đội hình; (g) Du đấu, Story, Gacha, Shop, PvP (sắp ra mắt), danh sách cầu thủ; (h) lời chào kết, người chơi tự chơi |
| TU3 | **Nhận biết thao tác** (không bấm hộ): bước "info" có nút "Tiếp"; bước "action" tự qua khi điều kiện đúng: một phần tử `data-tutorial="…"` xuất hiện / biến mất (cửa sổ mở / đóng, ô ST đang chọn, cầu thủ ngày 1 đã ở đội hình chính, quà ngày 1 đã nhận, bảng kết quả hiện), đổi trang (sảnh `/club` ↔ trận `/match/live/…`), hoặc tín hiệu (`lineup-saved-with-day-one` khi lưu đội hình có cầu thủ ngày 1, `lib/squadIdentity.ts`). Bước có điều kiện đã đúng sẵn thì tự bỏ qua. Bỏ qua theo dữ liệu: đã nhận quà ngày 1 → không có bước điểm danh; không có Hao Steven → không có phần Đội hình. Rời màn trận giữa chừng → quay lại bước "bấm thẻ Story"; đang ở trận khi hướng dẫn chờ ở sảnh → nhảy tới phần giải thích trận. Ở trang khác (danh sách cầu thủ…) hướng dẫn chờ. Logic chọn bước ở `tutorialMachine.ts` (hàm thuần) |
| TU4 | **Màn hình:** lớp tối với một ô sáng quanh phần tử cần chú ý (viền trắng cho bước info, viền đỏ nhấp nháy cho bước action, bấm được vào ô sáng chỉ ở bước action), bong bóng thoại của Trợ lý Thu Hà (huy hiệu chữ cái đầu, số bước "n/N", "Tiếp", "Bỏ qua hướng dẫn") đặt dưới phần tử nếu đủ chỗ, không thì phía trên, không nữa thì sát đáy màn hình; phần tử được cuộn vào tầm nhìn. Hướng dẫn tạm ẩn khi có hội thoại Story hoặc thẻ ngôi sao trên màn hình (`data-tutorial-blocker`). Không tìm thấy phần tử sau 1,6 giây thì bong bóng hiện giữa màn hình |
| TU5 | **Nơi sửa:** lời từng bước, thứ tự, điều kiện: `tutorialSteps.ts`; lời dẫn truyện: `PROLOGUE_SCRIPT` trong `onboardingScript.ts`. Đánh dấu phần tử mới bằng `data-tutorial="tên"`, không dùng bộ chọn CSS |
| TU6 | **Hướng dẫn nâng chỉ số (2026-12-25; `apps/mobile/src/tutorial/upgradeSteps.ts`):** một hướng dẫn ngắn 8 bước, tự hiện ở sảnh / Story khi đủ cả ba điều kiện: màn đang mở là màn S18, có cầu thủ còn điểm, chưa ai được cộng điểm. Vì vậy nó hiện ngay sau khi thắng Chương 1 Màn 2, kể cả với tài khoản không xem hướng dẫn đầu. Các bước: lời chào → rời Story → tab Cầu thủ → cầu thủ đầu tiên có điểm → "Cộng N điểm" → "Tự động" → "Nâng chỉ số" → lời kết. Cộng điểm xong bằng cách nào thì các bước còn lại cũng tự qua (tín hiệu `stats-upgraded`). Bỏ qua hoặc xem hết thì ghi `b4f-tutorial-upgrade:<userId>` = `done` và không hiện lại; tải lại trang giữa chừng thì bắt đầu lại từ đầu |

### 1.10 Bảng xếp hạng đội hình (2026-12-25)

> Yêu cầu: "Thêm bảng xếp hạng trên UI và sẽ show top 10 đội hình người chơi đang có ovr cao nhất".

| Mã | Luật |
|---|---|
| LB1 | Chỉ xếp đội của người chơi (`teams.type` = USER, có chủ). Đội BOT và đội tự sinh không có mặt |
| LB2 | Chỉ xếp đội đã lưu **đủ 11** cầu thủ đá chính |
| LB3 | OVR đội = trung bình OVR của 11 người (5.8 G1: chỉ số hiện tại cả phần lên cấp, tính ở **vị trí chính** của từng người, không phải ô đang đứng), làm tròn 1 chữ số. Dự bị và đội trẻ không tính |
| LB4 | Bằng OVR thì đội lập trước (id nhỏ hơn) đứng trên |
| LB5 | `GET /api/v1/teams/leaderboard` trả `{ total, top, me }`: 10 đội đầu kèm đội hình chính, và hạng của người gọi kể cả khi ngoài top 10 (null khi chưa đủ 11 người). Không trả id hay tên tài khoản của chủ đội. Tính lại ở mỗi lần gọi, chưa có cache |
| LB6 | App: mục "Bảng xếp hạng" ở Sảnh, màn `/leaderboard`; chạm một đội để xem đội hình của họ trên sân |

### 1.11 Đấu giải (2026-12-25)

> Yêu cầu: "thêm chế độ đấu giải; 1 giải gồm 20 đội (đội người dùng và 19 đội của máy) => hạng nhất lên hạng (default bao gồm 6 giải) giải hạng 5, 4, 3, 2, 1, cấp cao => hạng bét xuống hạng => thắng +3, hòa +1, thua 0 điểm như luật quốc tế. Khi tham gia, đội tham gia sẽ được phân sẵn các vòng đấu và đội đấu tiếp theo (lưu bảng xếp hạng, cầu thủ ghi bàn nhiều nhất, kiến tạo nhiều nhất)".
>
> Bổ sung cùng ngày: "hạng 6 thì sẽ là người chơi + 19 đội kia (với chỉ số không + thêm)".

| Mã | Luật |
|---|---|
| LG1 | **7 hạng**, từ thấp lên: Hạng 6, 5, 4, 3, 2, 1, Cấp cao (`division` = 6…1, Cấp cao = 0). Đội mới bắt đầu ở Hạng 6 |
| LG2 | **Mỗi mùa 20 đội:** đội người chơi và 19 đội máy của hạng đó. Đá vòng tròn hai lượt: **38 vòng**, mỗi vòng 10 trận, gặp mỗi đội một trận sân nhà và một trận sân khách. Toàn bộ 380 trận được xếp ngay khi vào mùa (thứ tự đội xáo theo seed của mùa); không đội nào đá quá 2 trận liền ở cùng một sân trong một lượt |
| LG3 | **Điểm:** thắng 3, hoà 1, thua 0 |
| LG4 | **Xếp hạng khi bằng điểm:** hiệu số, số bàn thắng, điểm đối đầu, hiệu số đối đầu, cuối cùng là bốc thăm (cố định theo seed của mùa). Đối đầu tính riêng trong nhóm các đội đang bằng nhau |
| LG5 | **Đá theo thứ tự vòng.** Người chơi đá trận của mình bằng engine như mọi trận khác (đội hình, dự bị, thay người, chiến thuật). Trận kết thúc thì 9 trận còn lại của vòng có kết quả ngay, bảng xếp hạng cập nhật, vòng kế mở ra. Mỗi vòng chỉ ghi một lần; nếu lúc hết trận chưa ghi được thì vòng được ghi khi mở lại giải |
| LG6 | **Không đá lại:** kết quả nào cũng được tính, nút đá lại bị ẩn và server từ chối reset. Thoát giữa trận thì vào lại đá tiếp |
| LG7 | **Trận giữa hai đội máy** không chạy engine mà rút số bàn theo phân phối Poisson từ chênh lệch sức mạnh d: đội mạnh 1,15 × e^(0,04d), đội yếu 1,15 × e^(−0,065d). Hệ số đo từ 450 trận engine thật. Không có lợi thế sân nhà, vì engine cũng không có |
| LG8 | **Ai ghi bàn, ai kiến tạo ở trận đội máy:** rút trong 11 người của đội đó theo vị trí và chỉ số (dứt điểm / tầm nhìn), 83 % số bàn có kiến tạo, đúng tỉ lệ engine. Vị trí lấy theo số đo: tiền đạo ghi nhiều nhất, tiền vệ cánh và tiền đạo cánh kiến tạo nhiều nhất. Đội máy là một đội cố định, nên khi gặp người chơi vẫn đúng những cầu thủ đó |
| LG9 | **Đội máy.** **Hạng 6:** đúng 19 đội mặc định (OB8) mà người chơi không chọn, đá bằng 20 cầu thủ thật của đội đó (11 chính, 7 dự bị), chỉ số như trên thẻ, không cộng thêm. Đội đã chọn nhận ra qua huy hiệu; đội cũ mang huy hiệu khác thì một đội cố định theo id nghỉ. Để tính trận giữa hai đội máy, cả 19 đội có mức 56. **Hạng 5 trở lên:** đội do bộ sinh đội tạo (OVR đội hình cao hơn mức khoảng 6–7), trung bình 59, 63, 67, 71, 75, 79 từ Hạng 5 tới Cấp cao; trong một hạng trải đều ±6. **Độ khó ước lượng:** ở Hạng 6, đội mặc định chưa nâng ngang sức mọi đội nên khoảng 4 % mùa về nhất; mức 58 thì 21 %, mức 60 thì 45 %, mức 62 thì 73 %. Ở Hạng 5: mức 62 thì 4 %, mức 64 thì 17 %, mức 66 thì 37 % |
| LG10 | **Hết mùa:** hạng 1 lên một hạng (ở Cấp cao thì là nhà vô địch, ở lại); hạng 20 xuống một hạng (ở Hạng 6 thì ở lại); còn lại đá tiếp hạng cũ. Người chơi bấm để vào mùa mới |
| LG11 | **Lưu:** `league_seasons` (mùa, hạng, vòng hiện tại, thứ hạng cuối, lên / xuống), `league_clubs` (bảng xếp hạng), `league_fixtures` (lịch, tỉ số, ai ghi bàn và kiến tạo từng trận), `league_player_stats` (bàn và kiến tạo của từng cầu thủ trong mùa). Bảng xếp hạng tính lại từ kết quả ở mỗi vòng, trong cùng transaction với kết quả |
| LG12 | **Trận của người chơi** là một dòng `matches` không gắn với chiến dịch (`campain_id` NULL). Sang vòng sau thì phần nặng của trận cũ (khung cuối, đội hình, replay) được xoá; tỉ số và người ghi bàn đã nằm ở `league_fixtures` |
| LG13 | EXP và thành tích cầu thủ (22.2) cộng như mọi trận. Chưa có tiền thưởng |
| LG14 | **API:** `GET /leagues/team/:teamId` (mùa hiện tại: bảng, lịch của đội, trận kế, 10 người ghi bàn và 10 người kiến tạo nhiều nhất, các mùa trước), `POST /leagues/team/:teamId/seasons` (vào mùa mới; đang có mùa thì trả lại mùa đó), `GET /leagues/seasons/:id/rounds/:round` (10 trận của một vòng), `POST /matches/league/start` `{ fixtureId }`. Tất cả chỉ cho chủ đội |
| LG15 | **App:** mục "Đấu giải" ở Sảnh, màn `/league`: trận kế, bảng xếp hạng, lịch từng vòng, vua phá lưới, vua kiến tạo, kết thúc mùa |

---

## 2. Sân bóng

### 2.1 Hệ toạ độ

| Trục | Ý nghĩa | Quy đổi |
|---|---|---|
| `x` 0–100 | **Chiều ngang** (biên trái → biên phải) | 100 = **68 m** |
| `y` 0–100 | **Chiều dọc**, từ khung thành này sang khung thành kia | 100 = **105 m** |

- Khoảng cách tính bằng mét: `pitchDistanceMeters = hypot(dx/100·68, dy/100·105)`. Phần sút và đá phạt dùng mét; phần AI tấn công/phòng ngự phần lớn dùng đơn vị toạ độ thô.

**Hướng tấn công**

| | Đội nhà (home) | Đội khách (away) |
|---|---|---|
| Hướng tấn công | về **y = 0** | về **y = 100** |
| `attackDirection` | −1 | +1 |
| Vị trí GK (`ownGoalY`) | 92 | 8 |

- Server **không đổi sân sau hiệp 1**. Ở hiệp 2 frontend lật trục y khi vẽ (`100 − y`).

### 2.2 Các mốc trên sân

| Mốc | Giá trị |
|---|---|
| Vạch khung thành dùng khi sút | y = 4 (home tấn công) / 96 (away tấn công) |
| Cột dọc | x = 41.5 và 58.5. Sút **trúng đích** khi x ∈ [40.5, 59.5] và bóng tới cách vạch ≤ 3.6 |
| Bàn thắng (frontend) | Home: y ≤ 5.6 và x ∈ 39.5–60.5. Away: y ≥ 94.4 |
| Vùng phạt đền (để thổi penalty, 16.4) | 16,5 m × 40,32 m: x ∈ [20,35, 79,65] và y ≤ 19,71 (home tấn công) / y ≥ 80,29 (away tấn công) |
| Chấm penalty | (50, 12) / (50, 88) |
| Mép vòng cấm khi xếp người đá penalty | y = 22.5 / 77.5 |
| Một phần ba cuối sân | y ≤ 35 (home) / y ≥ 65 (away) |
| Bóng ra ngoài | x hoặc y ≤ 4.2 hoặc ≥ 95.8 |
| Chấm phạt góc | (4 hoặc 96, 4 hoặc 96) |
| Phát bóng lên | (50, 9) / (50, 91) |
| Giao bóng | Home (50, 51) + đồng đội (54, 54). Away (50, 49) + (46, 46) |

### 2.3 Làn chiến thuật (chia theo chiều ngang)

| Nguồn | Các làn |
|---|---|
| Cấu trúc tấn công | cánh trái 8 · half-space trái 31 · trung lộ 50 · half-space phải 69 · cánh phải 92. Biên làn: < 19, < 41, ≤ 59, ≤ 81 |
| Làn chạy chỗ | left_wide 10 · left_half 34 · central 50 · right_half 66 · right_wide 90 |
| `getWideLaneX` | 10 cho LW/LM/LB/LWB, 90 cho RW/RM/RB/RWB |
| Hành lang trung tâm (phòng ngự) | x 31–69 |

### 2.4 Hiển thị (frontend)

- Mobile (≤ 980 px): sân **dọc**, tỉ lệ 10/16.
- Desktop (≥ 981 px): sân **ngang**, tỉ lệ 105/68.
- Vẽ đủ vạch sân, vòng tròn giữa sân, vòng cấm, khung thành, khán đài, khu kỹ thuật, đường hầm (có animation lúc nghỉ giữa hiệp).

---

## 3. Thời gian, tick & vòng đời trận đấu

### 3.1 Hằng số thời gian

| Hằng số | Giá trị |
|---|---|
| `SIM_TICK_MS` | **400 ms** (2.5 tick/giây) |
| `MATCH_ACTIVE_DURATION_MS` | **240.000 ms** = 4 phút bóng lăn thực tế (2026-12-21; trước đó 5 phút, và 6 phút trước 2026-12-17) |
| `MATCH_CLOCK_SECONDS` | 240 |
| Đồng hồ hiển thị | `displaySecond = second/240 × 5400` → 0:00–90:00 (thời gian thực nhân 22,5); trong bù giờ đứng ở 45:00 / 90:00, phần bù giờ đếm riêng bên cạnh (25.43 BG4) |
| `FRAMES_PER_ACTION` | 7 (số điểm trên một quỹ đạo bóng) |
| `TRANSITION_PHASE_TICKS` | 6 tick (~2.4 s) |
| `SHOT_CADENCE_TICKS` | 2 |
| `POST_CHALLENGE_CONTROL_MS` | 1600 |

- Mỗi snapshot có `durationMs` riêng; đồng hồ cộng thêm `clamp(durationMs/1000, 0.12, 3)` giây.
- **Đóng băng đồng hồ** (không cộng giờ) sau các event: FIRST_HALF_START, SECOND_HALF_START, FOUL, FREE_KICK, PENALTY, CORNER_KICK, THROW_IN, GOAL_KICK, GOAL_RESET, FIRST_HALF_END, HALF_TIME_TUNNEL.
- OFFSIDE, PASS và GOAL **không** đóng băng đồng hồ.
- Tổng thời gian trình chiếu thực tế ≈ 5–10 phút (test với seed 41337: từ 300 s đến 600 s).
- **Thể lực:** tốc độ mất thể lực được chỉnh trên trận 360 s, nên nhân thêm 360/240 = 1,5 (tự tính theo `MATCH_ACTIVE_DURATION_MS`) để tới 90:00 cầu thủ vẫn mệt như trước. Số pha bóng mỗi trận giảm theo độ dài trận (so với 5 phút ít hơn khoảng 1/5).
- **Có bù giờ từ 2026-12-25 (25.43):** `second` chạy quá 120 / 240 thêm số phút trên bảng; hiệp 2 vẫn bắt đầu lại từ 120. Enum FIRST/SECOND_HALF_STOPPAGE có định nghĩa nhưng không dùng.

### 3.2 Thời lượng snapshot (ms)

| Tình huống | ms | | Tình huống | ms |
|---|---|---|---|---|
| Còi giao bóng | 1000 | | Chuyền (mặc định) | 560 |
| Còi hết hiệp 1 | 600 | | Sút | 650 |
| Đường hầm | 1200 | | Tắc bóng | 680 |
| Giao bóng hiệp 2 | 1400 | | Bóng chết mặc định | 450 |
| Ăn mừng bàn thắng | 3000 | | Thủ môn ôm bóng | 1500 |
| Chuẩn bị phạt góc / đá góc / kết thúc góc | 560 / 500 / 460 | | Ném biên chuẩn bị / ném | 420 / 440 |
| Penalty chuẩn bị / sút | 600 / 520 | | Đá phạt nhanh | 620 |
| Đá phạt có hàng rào | `clamp(1500 + quãng di chuyển dài nhất (m)·18, 1500, 2800)` | | Skill | Thunder/Kaiser 720, Eagle 650, Magic 620, Lightning 520, Tank 720 |

Thời lượng action động (`getMatchActionDurationMs`, d = khoảng cách, đơn vị toạ độ):

| Action | Công thức | Giới hạn (ms) |
|---|---|---|
| Chuyền | `(440 + 14d) × hệ số kiểu × (skill ? 0.9 : 1)` | [420, 1350] |
| Sút | `(500 + 7d + {cứu +130, bắt +170}) × (skill ? 0.92 : 1)` | [480, 1050] |
| Dẫn bóng | `(500 + 28d) × (skill ? 0.88 : 1)` | [520, 1100] |
| Tắc | `(560 + 13d) × (skill ? 0.92 : 1)` | [560, 850] |

Hệ số theo kiểu chuyền: short 0.95, long 1.14, through 0.96, one_touch 0.78, one_two 0.82, cross 1.12, switch 1.2, cut_back 0.86, back 0.92, lob 1.16, khác 0.98.

### 3.3 Vòng đời trận

1. **Tick 0:** FIRST_HALF_START. Đội nhà giao bóng (1000 ms, có còi).
2. Khi phase = `first_half` và giây ≥ 150 (nửa `MATCH_CLOCK_SECONDS`):
   1. FIRST_HALF_END (600 ms)
   2. HALF_TIME_TUNNEL (1200 ms, cầu thủ đi vào đường hầm ở x ≈ 90–97)
   3. SECOND_HALF_START: đội khách giao bóng, cầu thủ về phần sân nhà, hồi thể lực giữa hiệp.
3. Khi phase = `second_half` và giây ≥ 300: MATCH_END (`full_time`).
4. **Bàn thắng:**
   - Tick N: GOAL (cộng tỉ số).
   - Tick N+1: GOAL_RESET (`goal_celebration`, 3000 ms; đội ghi bàn chạy về góc cờ).
   - Tick N+2: đội thủng lưới giao bóng lại.
   - Trong lúc ăn mừng không kiểm tra hết hiệp.

### 3.4 Thứ tự xử lý trong `generateNextMatchTick`

**Phần chuẩn bị (mỗi tick):**
1. Sắp xếp các tick trước, chuyển lineup sang dạng nội bộ.
2. `addTickSkillCharge`: nạp charge cho skill rê bóng.
3. Nếu chưa có tick nào → FIRST_HALF_START.
4. `nextTick = tick + 1`. `actionTick = nextTick + |seed % 997|` (offset cho mọi phép thử).
5. `advanceTackleState` cho mọi cầu thủ. Tính giây đồng hồ.

**Các nhánh, xét theo thứ tự, nhánh đầu tiên khớp sẽ trả kết quả:**
1. **Vòng đời:** hết hiệp, đường hầm, bắt đầu hiệp 2, hết trận.
2. Event trước là GOAL → ăn mừng.
3. Event trước là GOAL_RESET → giao bóng lại.
4. OFFSIDE → chuẩn bị đá phạt gián tiếp (nhanh hoặc có hàng rào).
5. FREE_KICK → thực hiện đá phạt (có thể ghi bàn).
6. PENALTY → sút penalty.
7. FOUL → penalty (nếu trong vùng cấm) hoặc chuẩn bị đá phạt trực tiếp.
8. THROW_IN / CORNER_KICK / GOAL_KICK → thực hiện quả giao bóng.
9. Đang đá phạt góc → xử lý đánh đầu, cứu thua hoặc phá bóng.
10. GOALKEEPER_SAVE và thủ môn giữ bóng → thủ môn ôm bóng 1500 ms.
11. Bóng ra ngoài → phạt góc, phát bóng lên hoặc ném biên.
12. Bóng lỏng → tranh chấp bóng lỏng.
13. **Bóng sống (open play):**
    1. Phòng ngự tính kế hoạch trước (người áp sát chính).
    2. Utility AI tấn công chọn: hold, wait, carry, dribble, pass hoặc shoot.
    3. Nếu chọn sút → `resolveDebugShotAction` (bàn thắng / cứu / trượt).
    4. Nếu dẫn hoặc rê → tính đấu 1v1, skill rê, rồi đến lượt tắc.
    5. Nếu chuyền → kiểm tra việt vị, rồi cắt bóng, rồi chuyền thành công.
14. `buildSnapshot`:
    - cập nhật số tick kiểm soát bóng và phase chiến thuật;
    - kế hoạch phòng ngự, target cho tình huống cố định;
    - `projectPlayers` (di chuyển + thể lực cả 22 người);
    - vị trí bóng, thống kê.

**Trong code (plan.md 4.2):** `generateNextMatchTick` (`match-tick.ts`) chỉ gọi các bước theo đúng thứ tự trên. Bước nào trả về khung thì dừng, trả `undefined` thì sang bước sau.

| Thứ tự trên | Hàm | File |
|---|---|---|
| Chuẩn bị 1–2 | `readTickInput` | `match-tick-context.ts` |
| Chuẩn bị 3 | `resolveFirstKickoffTick` | `match-tick-restart.ts` |
| Chuẩn bị 4–5 | `readTickClock` | `match-tick-context.ts` |
| Nhánh 1–8 | `resolveLifecycleTick`, `resolveGoalCelebrationTick`, `resolveGoalResetTick`, `resolveOffsideRestartTick`, `resolveFreeKickTick`, `resolvePenaltyTick`, `resolveFoulTick`, `resolveOutOfPlayRestartTick` | `match-tick-restart.ts` |
| Nhánh 9–11 | `resolveCornerDeliveryTick`, `resolveKeeperCollectedTick`, `resolveOutOfPlayTick` | `match-tick-restart.ts` |
| Nhánh 12 | `resolveLooseBallTick` | `match-tick.ts` |
| Nhánh 13.1–13.2 | `readTickPossession`, rồi `resolveClearanceTick` (phá bóng), `readTickTempo` | `match-tick-context.ts`, `match-tick-action.ts` |
| Nhánh 13.3–13.4 | `resolveShotTick`, `resolveCarryTick` | `match-tick-action.ts` |
| Nhánh 13.5 | `resolvePassTick` | `match-tick-pass.ts` |

---

## 4. Thiết kế trái banh

### 4.1 Trạng thái được lưu

```ts
ball = {
  x, y,                    // vị trí cuối của snapshot
  fromX?, fromY?,          // vị trí ở snapshot trước
  ownerPlayerId | null,    // null = bóng lỏng hoặc đang bay
  speed,                   // tốc độ hiển thị (cho client)
  trajectory?: {x,y}[],    // 7 điểm, client animate trong durationMs
  skillTrajectory?: EPlayerSkill | null
}
```

- **Không có độ cao (z), không có xoáy, không lưu vector vận tốc.** Bổng, cong hay chip chỉ thể hiện qua hình dạng quỹ đạo.
- Một đường chuyền hay cú sút **hoàn tất trong 1 snapshot**. Không có bóng bay qua nhiều tick.

### 4.2 Tốc độ

| Hằng số | Giá trị |
|---|---|
| `MOVEMENT.passSpeed` | 34 đơn vị/s → `PASS_SPEED_UNITS_PER_TICK` ≈ **10.61** |
| `MOVEMENT.shotSpeed` | 92 đơn vị/s → `SHOT_SPEED_UNITS_PER_TICK` ≈ **43.42** |
| `ballFriction` | 7 (dùng khi dự đoán điểm đón bóng) |
| Phát bóng lên | tối đa 10.61 đơn vị/tick |
| Ném biên | tối đa ~7.96 đơn vị/tick |

### 4.3 Quỹ đạo chuyền (`getMatchPassPresentation`)

| Nhóm kiểu chuyền | Độ cong | Kiểu tiến độ |
|---|---|---|
| Bổng: long, lob, cross, switch | `clamp(len·0.055, 0.8, 3.8)` | smoothstep |
| Nhanh: one_touch, one_two, cut_back | 0.12 | `1 − (1 − p)^1.45` |
| Còn lại | 0.34 | `1 − (1 − p)^1.22` |

- `pathBetween` dùng easing smoothstep và clamp 4–96.
- `alignBallPathEndpoint` bẻ quỹ đạo để kết thúc đúng vị trí bóng cuối cùng.

### 4.4 Gắn bóng vào chân và bóng lỏng

- **Không gắn bóng** vào người sau các event: PASS, OFFSIDE, FREE_KICK, THROW_IN, CORNER_KICK, GOAL_KICK, PENALTY, BLOCK, SHOOT, GOALKEEPER_SAVE, GOAL. Các event khác thì gắn.
- Bóng đang giữ được vẽ ở `vị trí cầu thủ + hướng chạy·0.65`.
- Chuyền "vào chân" (`feet`): bóng snap vào vị trí người nhận.
- **Bóng lỏng lăn** (`advanceLooseBall`):
  - vận tốc = vị trí hiện tại − điểm quỹ đạo trước đó;
  - nếu < 0.08 thì đứng yên;
  - nếu không, lăn thêm `clamp(speed·0.32, 0.15, 2.6)`, clamp trong 4.1–95.9.
- **Khoảng kiểm soát:** `BALL_CONTROL_DISTANCE = 2.4` (tranh chấp bóng lỏng). `MOVEMENT.ballControlRadius = 2.0` dùng khi dự đoán điểm đón bóng.
- **Tầm với người nhận mỗi tick:** `roleSpeed · clamp((speed+acc)/200, 0.72, 1.1) · 0.56 · 1.3`. roleSpeed: W/ST 10.2, CM 9, FB 8.8, khác 7.6.

### 4.5 Tranh chấp bóng lỏng (`resolveLooseBallContest`)

- Áp dụng sau PASS, FREE_KICK, THROW_IN, CORNER, GOAL_KICK, SAVE, BLOCK, SKILL_USED, TACKLE, SLIDE_TACKLE khi bóng không có chủ.
- Người nhận dự kiến: người được chuyền tới. Riêng sau SAVE hoặc va chạm: người gần nhất của cả hai đội.
- Đối thủ tranh chấp: người gần nhất; GK chỉ tính nếu cách bóng ≤ 24.
- Thứ tự thắng:
  1. Đối thủ, nếu ≤ 2.4 và gần hơn người nhận > 0.35.
  2. Người nhận, nếu ≤ 2.4.
  3. Đồng đội, nếu ≤ 2.4 và gần hơn > 0.2.
  4. Không ai thắng → bóng tiếp tục lỏng.
- Người nhận thắng → event DRIBBLE. Đối thủ thắng → INTERCEPTION (đổi quyền kiểm soát).

### 4.6 Tốc độ hiển thị (`getBallVisualSpeed`)

- Thunder 10.5, Kaiser 11, Eagle 6, Magic 5.5, Lightning 8, Tank 5.5.
- Sút, bàn thắng, cứu thua, penalty: 10.
- Chuyền: `clamp(4.6 + (dist/thời gian)·0.055, 5, 9.5)`.
- Mặc định 5.

---

## 5. Thiết kế cầu thủ & chỉ số

### 5.0 Đổi chỉ số chuyền và dứt điểm (2026-12-17)

> Đặc tả viết trước khi code (plan.md Phase 11). Thay `shoot` bằng `finish` + `heading`; thay `pass`, `longPass` bằng `lowPass` + `loftedPass`.

| Chỉ số mới | Nghĩa | Thay cho | Dùng ở (engine) |
|---|---|---|---|
| `finish` | Dứt điểm bằng chân | `shoot` | Mọi cú sút bằng chân: xG, độ chính xác, tầm sút, sút xa, sút phạt, penalty, chọn người đá penalty / đá phạt trực tiếp |
| `heading` | Đánh đầu | (trước đây suy ra từ shoot·0.48 + bal·0.32 + acc·0.2) | Không chiến cả tấn công và phòng ngự: tranh bóng bổng, phạt góc, tạt, đánh đầu phá (A3), đánh đầu ghi bàn (xG cú đánh đầu dùng heading thay finish) |
| `lowPass` | Chuyền sệt | `pass` | Chuyền ngắn, bật tường, chọc khe sệt, chuyền về, căng ngược, chuyền một chạm; độ chính xác, lỗi chuyền, kiểm soát bóng, kỹ thuật |
| `loftedPass` | Chuyền bổng | `longPass` | Chuyền dài, đổi cánh, chọc khe bổng, tạt, phạt góc, đá phạt treo, phát bóng dài, chất lượng phá bóng |
| `vision` | Không đổi | | Nhìn thấy đường chuyền (25.14), chọn phương án |
| `jumping` | Bật nhảy | (mới) | Không chiến: ai chạm bóng bổng trước. Cùng `heading` quyết định tranh chấp đầu (tấn công và phòng ngự) |
| `kickingPower` | Lực chân | (trước đây suy ra trong shotPower, longShots) | Lực và tầm cú sút (sút xa, sút căng, tầm sút tối đa), tầm chuyền bổng chính xác, độ xa của phá bóng và phát bóng, sút phạt từ xa |
| `attackAwareness` | Nhận thức tấn công (2026-12-17) | (thẻ trước đây hiện TB(finish, vision)) | Chạy chỗ không bóng: thời điểm chạy, đọc tuyến việt vị, chọn khoảng trống, chạy chỗ sau khi chuyền (25.26, 25.27) |
| `defenseAwareness` | Nhận thức phòng ngự (2026-12-17) | (thẻ trước đây hiện tackle) | Kèm ai, bám người chạy, bọc lót, cắt bóng, quyết định tắc / xoạc / lùi (25.22, 25.27) |
| `defensiveEngagement` | Tham gia phòng ngự (2027-01-02) | (mới) | Có đi giành bóng hay không: cắt đường chuyền, áp sát, vào bóng, đua bóng đối phương chuyền (25.66) |
| `aggression` | Quyết liệt (2027-01-02) | (trước đây suy ra từ tackle) | Mức liều khi vào bóng, tranh 50/50, kèm theo nguy cơ phạm lỗi (25.66) |
| `setPieceTaking` | Đá phạt (2027-01-02) | (mới) | Ai đá và đá tốt thế nào: đá phạt trực tiếp, treo bóng, phạt góc. **Không** dùng cho penalty (25.67) |
| `preferredFoot` | Chân thuận: `left` / `right` (2026-12-21) | (trước đây đoán theo vị trí trong engine) | Chân dùng để sút / chuyền; chọn phía dẫn bóng, cắt vào trong (25.38) |
| `weakFoot` | Chân không thuận, 5 cấp (2026-12-21): 1 Một chân · 2 Yếu · 3 Trung bình · 4 Khá · 5 Hai chân | (mới) | Sai số và lực của cú sút / đường chuyền bằng chân không thuận (25.38) |
| `age` | Tuổi (2026-12-21) | (mới) | **Chỉ để hiển thị trên UI.** Không dùng trong engine, AI, OVR, EXP hay bất kỳ công thức nào |

**Chỉ số dẫn xuất đổi theo:** ballControl, technique dùng lowPass; longShots = finish·0.4 + kickingPower·0.32 + loftedPass·0.12 + bal·0.16; shotPower = kickingPower·0.7 + finish·0.15 + bal·0.15; composure, confidence dùng finish; curve (thẻ) = TB(finish, loftedPass); teamwork dùng lowPass.

**Không chiến:** sức không chiến tấn công = heading·0.32 + jumping·0.26 + balance·0.16 + tốc độ, tăng tốc, thể lực; phòng ngự = heading·0.24 + jumping·0.22 + tackle·0.16 + balance·0.12 + tốc độ, tăng tốc, thể lực. Cú đánh đầu ghi bàn dùng heading cho độ chính xác.

**Lực chân:**
- Tầm sút: phần cộng thêm cho người sút xa giỏi (1.3) tính từ longShots, nên lực chân lớn thì sút được xa hơn.
- Chuyền bổng: ngưỡng bắt đầu trừ điểm vì quá xa dời thêm (kickingPower − 70)·0.3 m.
- Phá bóng và phát bóng bay xa hơn.

**Khi chưa có dữ liệu** (cầu thủ cũ, cột còn trống), với `h = clamp(50 + (height − 175)·2.2, 30, 99)`:
- `heading` = finish·0.4 + balance·0.25 + h·0.35
- `jumping` = acceleration·0.45 + balance·0.25 + h·0.3
- `kickingPower` = finish·0.45 + loftedPass·0.35 + balance·0.2
- `attackAwareness` = vision·0.45 + finish·0.25 + dribbling·0.15 + acceleration·0.15
- `defenseAwareness` = tackle·0.55 + vision·0.25 + balance·0.2
- `defensiveEngagement` = (tackle·0.45 + defenseAwareness·0.25 + stamina·0.3) × hệ số vị trí
- `aggression` = (tackle·0.5 + balance·0.3 + stamina·0.2) × hệ số vị trí
- Hệ số vị trí (tham gia / quyết liệt): tiền đạo 0,58 / 0,65; cánh 0,68 / 0,72; tiền vệ tấn công 0,85 / 0,85; tiền vệ trung tâm 1 / 1; hậu vệ biên 1,05 / 1,03; trung vệ 1,1 / 1,1; tiền vệ phòng ngự 1,12 / 1,12; thủ môn 0,8 / 0,8
- `setPieceTaking` = loftedPass·0.35 + finish·0.25 + vision·0.2 + kickingPower·0.2
- `preferredFoot`: vị trí chính bắt đầu bằng L (LB, LCB, LWB, LW, LM…) → trái, bằng R → phải, còn lại theo id (chẵn → trái, lẻ → phải) — giống cách engine vẫn đoán
- `weakFoot`: điểm = TB(dribbling, lowPass) + nhiễu cố định theo id (−12…+12); < 58 → 1, < 68 → 2, < 80 → 3, < 90 → 4, còn lại 5
- `age`: 18 + (id × 7919 mod 16), tức 18–33

Từ nay `height` có ảnh hưởng: cầu thủ cao đánh đầu và bật nhảy tốt hơn.

**Bonus của user:** `bonusPass` cộng vào lowPass, loftedPass, vision; `bonusAttack` cộng vào finish, heading, kickingPower, attackAwareness; `bonusDefense` cộng vào defenseAwareness, defensiveEngagement, aggression; `bonusPass` cũng cộng vào setPieceTaking; `bonusAgility` cộng thêm vào jumping.

**DB:** để server tự `synchronize` khi khởi động mà không mất dữ liệu, tên cột giữ nguyên ở bước này: `shoot` → thuộc tính `finish`, `pass` → `lowPass`, `long_pass` → `loftedPass`; thêm cột mới `heading`, `jumping`, `kicking_power` (cho phép trống). Đổi tên cột trong DB là bước riêng (migration, chạy khi tắt server).

### 5.1 Chỉ số gốc (`players`, mặc định 75; khi thiếu trong mô phỏng = 70)

| Nhóm | Chỉ số |
|---|---|
| Chuyền | `lowPass`, `loftedPass`, `vision` (5.0) |
| Dứt điểm | `finish`, `heading` (5.0) |
| Phòng ngự | `tackle` |
| Kỹ thuật / thể chất | `balance`, `dribbling`, `acceleration`, `speed`, `stamina` |
| Thủ môn | `gkKeeping`, `gkReflex`, `gkDiving`, `gkReach` |
| Khác | `height` (180), `bodyType` (NORMAL/FAT/THIN/LEAN/STOCKY), `season` (normal/icon/legend/big_match/CURRENT), `positions` JSON `[{position, rating 0..1}]`, `skills` |

- `height` được dùng để suy ra `heading` khi cầu thủ chưa có giá trị (5.0). `bodyType` vẫn chưa được engine dùng.
- Vị trí server: GK, LB, CB, RB, CDM, CM, AM, LM, RM, ST, RW, LW, SS. Web có thêm LWB, RWB, CAM, LMF, RMF, DMF, CMF, AMF, CF.

### 5.2 Bản sao cầu thủ của user (`user_players`)

- `exp` (tổng EXP), `level` và `stat_growth` (xem 5.8) và 5 cột bonus.
- Bonus được cộng khi vào trận (`buildTeamRoster`):

| Bonus | Cộng vào |
|---|---|
| `bonusPass` | lowPass, loftedPass, vision |
| `bonusAttack` | finish, heading |
| `bonusDefense` | tackle, stamina |
| `bonusAgility` | balance, dribbling, acceleration, speed |
| `bonusGoalkeeping` | 4 chỉ số GK |

- 5 cột bonus chỉ còn để đọc dữ liệu cũ, không có chỗ nào ghi. Điểm người chơi tự cộng nằm ở `stat_growth` (5.8 G6).

### 5.3 Chỉ số hiển thị trên thẻ (API `/players`)

finish · heading · kickingPower · lowPass · loftedPass · jumping (5.0; heading, jumping, kickingPower suy ra nếu trống) · vision · attackingAwareness = TB(finish, vision) · defensiveAwareness = tackle · duels = TB(tackle, balance) · pace = speed · stamina · balance · technique = TB(dribbling, vision) · determination = TB(stamina, balance) · strength = balance · standing/slidingTackle = tackle · dribbling · curve = TB(finish, loftedPass) · gkParrying = gkKeeping · gkReflex · gkReach. Bonus: finish, heading, kickingPower + bonusAttack; lowPass, loftedPass + bonusPass; jumping + bonusAgility.

**Điểm đội hình (`lineupRating.ts`):** tổng có trọng số theo vai trò.

| Vai trò | Trọng số |
|---|---|
| ST | finish .26, heading .08, attackingAwareness .20, pace .18, dribbling .12, technique .08, strength .08 |
| CB | defensiveAwareness .30, standingTackle .24, duels .20, strength .08, heading .08, loftedPass .10 |
| … | Đủ 11 profile theo vai trò trong file |

Nhân thêm hệ số hợp vị trí: đúng vị trí → `max(0.55, effect)`; gần đúng → 0.88; sai → 0.62.

### 5.4 Chỉ số dẫn xuất dùng trong AI

| Tên | Công thức |
|---|---|
| ballControl | drib·0.5 + bal·0.28 + pass·0.22 |
| agility | acc·0.42 + bal·0.34 + drib·0.24 |
| confidence | (vis·0.38 + bal·0.27 + drib·0.2 + shoot·0.15) × clamp(0.9 + flair·0.08 + (risk−0.5)·0.08, 0.82, 1.1) |
| composure | vis·0.44 + bal·0.32 + shoot·0.24 |
| anticipation | vis·0.5 + acc·0.28 + bal·0.12 + offBallRunBias·5 |
| offTheBall | acc·0.36 + spd·0.28 + vis·0.22 + offBallRunBias·7 |
| longShots | shoot·0.56 + longPass·0.18 + drib·0.12 + bal·0.14 |
| shotPower | shoot·0.68 + bal·0.18 + acc·0.14 |
| technique (dự phòng) | drib·0.45 + pass·0.35 + bal·0.2 |
| heading (dự phòng) | shoot·0.48 + bal·0.32 + acc·0.2 |

**Chỉ số phòng ngự** (`workRate = clamp(defensiveWorkRate·58, 25, 100)`):
- awareness = vis·0.42 + tackle·0.34 + bal·0.12 + work·0.12
- positioning = tackle·0.42 + vis·0.27 + stamina·0.16 + work·0.15
- marking = tackle·0.58 + bal·0.18 + vis·0.12 + work·0.12
- aggression = `aggression`·0.48 (trước 2027-01-02 là tackle) + work·0.32 + riskTaking·20
- teamwork = vis·0.34 + pass·0.24 + stamina·0.2 + work·0.22

### 5.5 Chỉ số nào ảnh hưởng gì

| Chỉ số | Được dùng ở |
|---|---|
| speed | Tốc độ tối đa (`clamp(speed/100, 0.78, 1.12)`), dự đoán chạy chỗ, rê bóng, tắc, không chiến, xếp người đá penalty/góc |
| acceleration | Gia tốc (`10.8·clamp(acc/100, 0.8, 1.12)`), chạy chỗ, chọc khe, rê bóng |
| stamina | Thể lực hiện tại → tốc độ, phạt khi pressing/tắc (mục 18) |
| lowPass / loftedPass / vision | Xác suất chuyền thành công (sệt / bổng), lỗi thực hiện, chọn người đá phạt, rủi ro bị cắt bóng; vision quyết định đường chuyền nhìn thấy |
| finish | Tầm sút tối đa, chất lượng sút, độ chính xác, xG, chọn người đá penalty |
| heading / jumping | Tranh chấp bóng bổng, đánh đầu ghi bàn và phá bóng |
| kickingPower | Lực và tầm sút, tầm chuyền bổng, độ xa phá bóng |
| dribbling / balance | Rê qua người, giữ bóng khi bị tắc, độ chính xác khi sút trong lúc chạy |
| tackle | Tắc bóng, cắt bóng, kèm người, chọn người đứng hàng rào |
| gk* | Cứu thua, bắt dính, đẩy bóng, penalty |

### 5.6 AI profile (tính cách cầu thủ)

`player-ai.service.ts` tra profile theo slug, rồi tên đầy đủ, rồi chữ đầu của tên.

| Tendency | Mặc định | Loki | Isagi | Tác dụng |
|---|---|---|---|---|
| defensiveWorkRate | 1 | 0.18 | 0.72 | Mức tham gia phòng ngự, khả năng được chọn pressing, tốc độ lùi về |
| stayForwardBias | 0 | 0.88 | 0.58 | Đứng cao khi mất bóng ("tiền đạo lười") |
| passBias | 1 | 0.54 | 1.04 | Thiên về chuyền |
| shootBias | 1 | 1.42 | 1.34 | Thiên về sút, tăng tầm sút |
| dribbleBias | 1 | 1.46 | 0.92 | Thiên về dẫn/rê |
| flairBias | 0 | 0.84 | 0.42 | Ngẫu hứng |
| riskTaking | 0.5 | 0.86 | 0.82 | Mạo hiểm (chuyền, sút, tắc) |
| offBallRunBias | 1 | 1.18 | 1.68 | Chạy chỗ không bóng |
| boxInfiltrationBias | 0 | 0.34 | 0.94 | Tiền vệ xâm nhập vòng cấm |
| shootSkillChargeMultiplier | 1 | 1.24 | 1.28 | Tốc độ nạp skill sút |
| dribbleSkillChargeMultiplier | 1 | 1.28 | 0.9 | Tốc độ nạp skill rê |

**Cầu thủ đặc biệt** (`special_player.json`, đều thuộc season legend):

| | Loki | Isagi Yoichi |
|---|---|---|
| Nguồn | Gacha | Gacha; thưởng Story C5 Màn 10 |
| pass / longPass / vision | 85 / 82 / 91 | 88 / 84 / 99 |
| shoot / tackle / balance | 96 / 42 / 93 | 93 / 62 / 90 |
| dribbling / acc / speed / stamina | 98 / 99 / 99 / 88 | 91 / 88 / 87 / 92 |
| Vị trí | CF 1, ST .97, LW/RW .94 | AM 1, SS .98 |
| Skill | Thunder Shot + Lightning Dribble | Kaiser Shot + Eagle Eye |

### 5.7 Chuẩn hoá vai trò (`match-roles.util.ts`, plan 1.4)

Một bảng duy nhất cho mọi module (không phân biệt hoa thường; mã lạ quy về CM):

| Nhóm | Mã vị trí |
|---|---|
| GK | GK |
| CB | CB, LCB, RCB, SW |
| FB | LB, RB, **LWB, RWB**, WB, FB |
| DM | CDM, DM, LDM, RDM |
| CM | CM, **LCM, RCM** |
| AM | CAM, AM, LAM, RAM |
| W | LW, RW, **LM, RM**, W |
| ST | ST, LST, RST, CF, SS, FW, LF, RF |

- Module nào không tách nhóm AM thì AM tính là CM: movement, engine, AI phòng ngự, run timing.
- AI tấn công tách thêm DM, nhưng DM và AM đều được tính là CM.
- **Lỗi cũ đã sửa:**
  - AI phòng ngự coi LCM/RCM là tiền đạo.
  - Movement và engine coi LWB/RWB là tiền đạo.
  - AI tấn công và cấu trúc tấn công coi LM/RM là tiền vệ trung tâm.

### 5.8 Kinh nghiệm (EXP), cấp độ và điểm nâng chỉ số (2026-12-17, đổi 2026-12-25)

> Sau mỗi trận cầu thủ được cộng EXP. **Từ 2026-12-25 lên cấp không tự tăng chỉ số nữa mà cho điểm tiềm năng; người chơi tự cộng, hoặc bấm "Tự động".** Tối đa cấp 30; cộng hết điểm ở cấp 30 thì OVR cao hơn lúc cấp 1 nhiều nhất 10 điểm (cách chia tự động cho đúng 10).

**Ai được EXP:** chỉ cầu thủ của đội người chơi (đội BOT không lên cấp, để màn chiến dịch không khó dần). Mỗi lần đá xong một trận (kể cả đá lại màn đã thua) được cộng **đúng một lần**.

| Mã | Nguồn EXP mỗi trận | EXP |
|---|---|---|
| X1 | Ra sân (có trong đội hình xuất phát hoặc trên sân lúc hết trận) | 50 |
| X2 | Kết quả: thắng / hoà / thua | +30 / +15 / 0 |
| X3 | Mỗi bàn thắng / mỗi kiến tạo | +20 / +12 |
| X4 | Thủ môn: mỗi pha cứu thua (tối đa +15) | +3 |
| X5 | Giữ sạch lưới: thủ môn / hậu vệ (CB, FB) | +20 / +12 |
| X6 | Dự bị (trong đội nhưng không ra sân) | 15 |
| X7 | Dao động ngẫu nhiên có seed (theo trận, lượt đá, cầu thủ) | ×0,9–1,1 |

Bàn thắng, kiến tạo và cứu thua đọc từ thống kê từng cầu thủ của trận; thế nào là kiến tạo: 22.2 TK3. Một cầu thủ đá chính thường được khoảng 50–80 EXP mỗi trận, nhiều hơn khi ghi bàn.

**Đường cong cấp (L1–L3):**

| Mã | Luật |
|---|---|
| L1 | EXP để lên từ cấp L lên L+1 = round(30 + 8L + 0,3L²): cấp 1 cần 38, cấp 10 cần 140, cấp 20 cần 310, cấp 29 cần 514 |
| L2 | Tổng EXP tới cấp 10 / 20 / 30 = 716 / 2 832 / 6 918, tức khoảng **11 / 41 / 99 trận** đá chính (70 EXP/trận) |
| L3 | Cấp tối đa 30. Đủ cấp 30 thì EXP không cộng thêm nữa; thẻ hiện MAX |

**Điểm và cách cộng (G1–G9):**

| Mã | Luật |
|---|---|
| G1 | **OVR** của cầu thủ = tổng có trọng số các chỉ số theo vị trí chính (vị trí đầu tiên của cầu thủ), cùng bảng trọng số với `lineupRating.ts` (ST: finish .26, attackingAwareness .20, pace .18, …). Trọng số mỗi vị trí cộng lại bằng 1 |
| G2 | Mọi chỉ số gốc có trọng số trong OVR của vị trí đó (kể cả chỉ số nằm trong chỉ số dẫn xuất, ví dụ technique = TB(dribbling, vision)) có kế hoạch **+10 khi tới cấp 30**. Vì trọng số cộng lại bằng 1, cộng đủ kế hoạch thì OVR tăng **đúng +10** |
| G3 | Chỉ số tối đa 99. Phần không cộng được vì chạm trần chuyển sang chỉ số có trọng số lớn nhất còn chỗ, để OVR vẫn tăng đủ 10 (sai lệch dưới 0,35 OVR) |
| G4 | Tổng điểm của kế hoạch là P, chia đều theo cấp: tới cấp L cầu thủ đã **nhận** round(P × (L−1)/29) điểm. Điểm chưa cộng = điểm đã nhận − tổng điểm trong `stat_growth`; số này luôn được tính ra, không lưu riêng, nên không cần migration. Cầu thủ lên cấp theo luật tự tăng cũ có 0 điểm chưa cộng |
| G5 | **Tự động:** rải điểm chưa cộng ngẫu nhiên (seed theo cầu thủ và cấp) vào các chỉ số của kế hoạch còn thiếu, ưu tiên chỉ số có trọng số lớn và còn thiếu nhiều. Trên bảng cộng điểm, "Tự động" chỉ điền sẵn, người chơi sửa được trước khi lưu. Danh sách cầu thủ có "Nâng tự động" cho cả đội, có hỏi lại |
| G6 | Phần tăng lưu trên **bản sao của người chơi** (`user_players.stat_growth`, JSON theo khoá chỉ số engine), không bao giờ sửa bảng `players` dùng chung |
| G7 | **Tự cộng:** 1 điểm = +1 một chỉ số. Giới hạn mỗi chỉ số: chỉ số quan trọng ở vị trí chính theo kế hoạch G2–G3, chỉ số khác tối đa +10, không bao giờ quá 99 |
| G8 | **API:** `POST /api/v1/players/:userPlayerId/allocate` với body `{ <chỉ số engine>: <số điểm> }`, và `POST /api/v1/players/auto-allocate` cho cả đội. Cả hai chạy trong transaction có khoá dòng, nên hai yêu cầu cùng lúc không tiêu quá số điểm. Sai số điểm, chỉ số lạ, quá giới hạn hoặc thiếu điểm thì từ chối cả yêu cầu (400) |
| G9 | Điểm đã cộng không lấy lại được. Sau khi lưu không có hoàn tác (nút "Hoàn tác" chỉ bỏ phần đang chọn) |

**Áp dụng:** khi vào trận và khi trả thẻ cầu thủ, chỉ số = gốc + bonus + tăng trưởng (tối đa 99). Lên nhiều cấp trong một trận thì nhận điểm của tất cả các cấp đó.

**Hiển thị:** thẻ cầu thủ có cấp, thanh EXP (EXP trong cấp / EXP cần), "+N" bên cạnh chỉ số đã tăng, và "N điểm chưa cộng" ở danh sách. Màn kết quả trận liệt kê EXP từng cầu thủ được cộng, ai lên cấp (cấp cũ → cấp mới) và số điểm nhận được.

**Chống cộng hai lần:** bảng `match_exp_awards` có khoá duy nhất (trận, lượt đá, cầu thủ). Lượt đá = `simulationRunId` (mỗi lần đá lại một màn có id mới). Thành tích cộng dồn của cầu thủ (22.2 TK6) ghi trong cùng transaction nên cũng chỉ cộng một lần.

### 5.9 Shop và thẻ huấn luyện (2026-12-17)

> Đặc tả viết trước khi code. Yêu cầu: mở shop, trước mắt bán thẻ huấn luyện để cộng EXP cho cầu thủ.

**Tiền dùng:** ngân sách đội (`teams.budget`), cùng loại tiền với Gacha (360 000 mỗi lượt quay) và các phần thưởng có sẵn (đăng nhập hằng ngày 1–5 triệu, thắng màn chiến dịch cấp i được i triệu). Không thêm loại tiền mới: người chơi chỉ theo dõi một con số và các nguồn thu sẵn có tự nuôi shop.

**SH1 – Danh mục:** khai báo trong code (`shop.catalogue.ts`). Mỗi món có mã (chuỗi, ví dụ `training_card_s`), loại (`training_card`), tên, mô tả, giá và thông số theo loại (thẻ huấn luyện: số EXP). Thêm món hay loại mới = thêm một mục (và một nhánh xử lý khi dùng). DB lưu mã món dạng chuỗi, không có ENUM, nên thêm món không cần migration.

| Mã | Tên | EXP | Giá | Ghi chú |
|---|---|---|---|---|
| `training_card_s` | Thẻ huấn luyện Đồng | +100 | 2 000 000 | ≈ 1,5 trận đá chính |
| `training_card_m` | Thẻ huấn luyện Bạc | +300 | 5 500 000 | rẻ hơn ~8 % mỗi EXP |
| `training_card_l` | Thẻ huấn luyện Vàng | +1 000 | 16 000 000 | rẻ hơn 20 % mỗi EXP |

Từ cấp 1 lên cấp 30 cần 6 918 EXP ≈ 7 thẻ Vàng ≈ 112 triệu, khoảng 1/3 ngân sách khởi đầu (360 triệu): đủ để đẩy nhanh vài cầu thủ chủ chốt, không đủ để nâng cả đội.

**SH2 – Kho đồ:** mỗi người chơi có số lượng từng món (`user_items`, khoá duy nhất người chơi + mã món). Số lượng không bao giờ âm.

**SH3 – Mua:** chọn món và số lượng (1–20). Trong một transaction: trừ ngân sách bằng một câu UPDATE có điều kiện `budget >= tổng tiền` (không đủ thì báo "Không đủ ngân sách", không trừ gì), cộng số lượng vào kho, ghi nhật ký mua (`shop_purchases`).

**SH4 – Dùng thẻ huấn luyện** lên một cầu thủ của chính mình, trong một transaction có khoá dòng (kho đồ và cầu thủ):
- Cầu thủ phải thuộc người chơi; thẻ phải còn ít nhất 1.
- Cầu thủ đã cấp 30: từ chối, **không** trừ thẻ.
- EXP được cộng qua **đúng hàm lên cấp dùng sau trận** (5.8: L1–L3, G4), nên lên cấp và nhận điểm y hệt như sau một trận.
- Vượt cấp 30 thì phần EXP dư bị bỏ. Màn hình báo trước "sẽ dư X EXP" và hỏi xác nhận; kết quả trả về EXP thực nhận và EXP dư.
- Trừ 1 thẻ, ghi nhật ký dùng (`item_uses`: EXP trước/sau, cấp trước/sau).

**SH5 – Chống bấm hai lần:** mỗi lần bấm Mua / Dùng, web gửi một mã yêu cầu (`requestId`, UUID). Nhật ký mua và nhật ký dùng có khoá duy nhất (người chơi, mã yêu cầu): gửi lại cùng mã thì nhận lại kết quả cũ, không trừ tiền hay thẻ lần nữa. Trừ tiền và trừ thẻ đều là UPDATE có điều kiện, nên hai yêu cầu khác mã chạy cùng lúc cũng không làm tiền hay số thẻ âm.

**SH6 – Hiển thị:** trang **Shop** trong thanh menu: số dư, danh mục (tên, EXP, giá, số đang có, chọn số lượng, nút "Mua"), kho thẻ với nút "Dùng" mở bảng chọn cầu thủ (cấp, thanh EXP; cầu thủ cấp 30 bị khoá). Trang hồ sơ cầu thủ có khối "Dùng thẻ huấn luyện". Sau khi dùng hiện +EXP, "Cấp a → b" và số điểm nhận được.

### 5.10 Style cầu thủ (`players.play_style`, 2026-12-21)

> Yêu cầu: "thêm style cho mỗi cầu thủ theo vị trí (thêm vào db, UI mỗi cầu thủ có 1 style cụ thể)"; danh sách style theo vị trí kèm "No style"; "Thêm vị trí SS"; "Hình ảnh là các đặc tả cho style => hãy viết md cụ thể ra cho từng style và tiến hành update".
>
> Đặc tả viết trước khi code.
> - **Phase A** (dữ liệu, seed, vị trí SS, giao diện, API) làm ngay.
> - **Phase B** (hành vi trong engine theo cột "Hiệu ứng dự kiến", rồi đo) làm sau, khi lối chơi HLV (7.7) xong, để hai thay đổi engine không đo lẫn vào nhau.
> - Bổ sung cùng ngày: hai style thủ môn (Thủ môn dâng cao, Thủ môn giữ khung), nên GK không còn chỉ có No style.
>
> Style cầu thủ là thuộc tính của **từng thẻ**. Nó khác lối chơi HLV (7.7, `teams.play_style`): lối chơi HLV là của cả đội. Mã luật là ST1…; tên style viết "Tiếng Việt · English".

#### Luật chung

| ID | Luật |
|---|---|
| ST1 | **Mỗi thẻ một style cố định.** Cột `players.play_style` (VARCHAR 32, NULL được, không ENUM), migration `1788355200000-AddPlayerPlayStyle`. Thẻ của người chơi (`user_players`) đọc style từ thẻ gốc; người chơi không đổi được. Giá trị là một trong 20 khoá ở dưới, hoặc `none` (cố ý không style). NULL = chưa gán, server tự suy ra (ST4) |
| ST2 | **Danh sách style theo nhóm vị trí** (bảng dưới). Mã vị trí quy về nhóm như 5.7, cộng thêm mấy mã cũ còn trong dữ liệu: FB / WB / LWB / RWB → hậu vệ biên; DM / LDM / RDM → CDM; AM / LAM / RAM → CAM; CF / LST / RST / FW / LF / RF → ST. LM / RM là nhóm riêng "tiền vệ cánh". GK có hai style thủ môn. Mã lạ: **No style** |
| ST3 | **Chỉ hoạt động đúng vị trí.** Style chỉ có tác dụng khi cầu thủ đá ở vị trí có style đó trong danh sách, tức vị trí của ô trong đội hình (vị trí HLV đặt), không phải vị trí chính của thẻ. Ở vị trí khác anh ta đá như No style, và giao diện hiện style mờ: "Không hoạt động ở vị trí X". Ví dụ: Loki (Tiền đạo cắm) chỉ có style ở ST, mất style khi đá SS hoặc LW; Dario (Máy quét) có style cả ở CB lẫn CDM |
| ST4 | **Gán style** (seed, và server khi cột còn NULL). (1) `playStyle` trong JSON thắng, kể cả `"none"`. (2) Còn lại: lấy vị trí chính (rating cao nhất, hoà thì cái đứng trước) và danh sách style của nhóm đó. Mỗi style có **điểm hợp** = trung bình có trọng số các chỉ số ở ST5 (thang 0–99). So với **mức điển hình của vị trí** (`PLAYER_STYLE_FIT_BASELINE`: điểm hợp trung bình của các cầu thủ có cùng vị trí chính trong league.json, đo ngày 2026-12-21; LM / RM và SS chưa có cầu thủ riêng nên mượn số của W, CAM, ST). Lý do: cầu thủ cùng vị trí có hình dạng chỉ số giống nhau. So điểm tuyệt đối thì cả 12 trung vệ đều ra Máy quét và cả 6 CAM đều ra Kiến tạo sáng tạo; so với mức điển hình thì trung vệ chuyền tốt hơn các trung vệ khác mới nghiêng về Build Up. Bốc thăm với trọng số `w = e^((độ hơn − độ hơn lớn nhất) / 2,5)`, với độ hơn = điểm hợp − mức điển hình. Hơn 2,5 điểm thì khả năng gấp ~2,7 lần, hơn 5 điểm thì gấp ~7,4 lần. Vậy style hợp nhất **có khả năng cao nhất, không chắc chắn**. Số ngẫu nhiên cố định theo danh tính (FNV-1a của `identityKey + ":play-style"`), nên cùng một cầu thủ luôn ra cùng style ở mọi lần seed. (3) Seed ghi `COALESCE(giá trị JSON, giá trị đang lưu, giá trị suy ra)`: JSON ghi đè, còn giá trị admin đã sửa trong DB thì seed giữ nguyên. (4) Server đọc qua `resolvePlayerStyle`: giá trị lưu hợp lệ thì dùng; `none` là không style; NULL hoặc giá trị lạ thì suy ra như bước (2), cùng công thức với seed (có test đối chiếu) |
| ST5 | **Chỉ số quyết định** mức hợp (ST4) và cũng là chỉ số quyết định làm tốt hay kém ở phase B: mỗi hệ số hành vi m của style tác dụng thành `1 + (m − 1) × e`, với `e = 0,5 + 0,5 × clamp((điểm hợp − 50) / 40, 0, 1)`. Người hợp style (điểm 90) làm đủ mức, người không hợp (≤ 50) chỉ làm một nửa. Mọi hiệu ứng chỉ là xác suất / trọng số cộng vào cơ chế sẵn có; việc thành hay hỏng vẫn do chỉ số và tình huống quyết định |
| ST6 | **Cầu thủ đặc biệt** (ghi thẳng trong `special_player.json`): Loki **Tiền đạo cắm** (tốc độ 99, tăng tốc 99, dứt điểm 96: chạy sau lưng hậu vệ), Isagi Yoichi **Băng khoảng trống** (CAM / SS, nhận thức tấn công 99, thể lực 92: xâm nhập vòng cấm), Oren Kastell **Thủ môn giữ khung** (phản xạ 96, bắt dính 95, đổ người 93: chuyên cứu thua, Iron Grip, ít mạo hiểm), Dario Brask **Máy quét** (CB / CDM, Tank Tackle), Tiago Marlen **Hậu vệ biên tấn công** (Arc Cross, chồng biên), Caio Venturim **Tiền đạo cánh săn bàn** (Crescent Shot: bó vào trong sút má ngoài) |
| ST7 | **Vị trí SS (tiền đạo lùi / hộ công).** SS đã có trong enum vị trí, danh sách vị trí đội hình của server, trọng số OVR (dứt điểm .25, nhận thức tấn công .22, rê .18, kỹ thuật .14, chuyền ngắn .11, tốc độ .10) và ô chọn vị trí trên web (ô tiền đạo cao: CAM / SS; thấp hơn: ST / SS). Bổ sung: (1) seed cho cầu thủ ST / CAM hợp làm hộ công thêm **SS phụ**. Điểm hợp SS = tầm nhìn .3 + rê .3 + dứt điểm .25 + nhận thức tấn công .15. Khả năng được SS = clamp((điểm − 82) / 12, 0, 0,75), bốc theo danh tính; rating = 0,90 + 0,07 × clamp((điểm − 80) / 15, 0, 1), làm tròn 0,01 (0,90–0,97). Với dữ liệu hiện tại: điểm của 12 ST / CAM là 84–88, nên 4 người được SS. JSON đã có SS thì giữ nguyên. Thẻ người chơi đang có của cầu thủ đó được thêm SS (chỉ thêm, không xoá gì). (2) Trang đội hình tính SS ↔ ST / CF / CAM là "gần đúng" (0,88), như CM ↔ CDM. (3) Engine: SS vẫn là vai trò ST (5.7). Phase B neo SS sâu hơn ST ~6 đv, và hành vi theo style của SS |
| ST8 | **Giao diện.** Mọi thẻ cầu thủ có huy hiệu style "Tên Việt · English", gồm danh sách Đội hình, bảng xếp đội hình, kết quả gacha và phần thưởng (điểm danh, story). Hồ sơ cầu thủ có khối style: đặc trưng, điểm mạnh, điểm yếu, hợp với, các vị trí style hoạt động. Ô xếp đội hình hiện style mờ khi vị trí của ô không có style đó. Popup "Đội hình đã lưu" trước trận (Story, Du đấu, trận AI; `TacticsPopup`) cũng có huy hiệu ở từng ô trên sân và ở danh sách đội hình xuất phát, xét theo vị trí đã lưu của ô (SS đặt ở Đội hình hiện đúng là SS). API trả `playStyle` (khoá hoặc null) và `playStyleName` cho thẻ của người chơi (`/players`), cầu thủ theo CLB (`/reference`), kết quả gacha, thưởng điểm danh và thưởng story |

**Nhóm vị trí và style** (ST2):

| Nhóm | Mã vị trí | Style |
|---|---|---|
| Trung vệ | CB, LCB, RCB, SW | Trung vệ triển khai · Build Up, Máy quét · The Destroyer |
| Hậu vệ biên | LB, RB, LWB, RWB, WB, FB | Hậu vệ biên tấn công · Offensive Fullback, Hậu vệ biên phòng ngự · Defensive Fullback, Hậu vệ biên dứt điểm · Full-back Finisher |
| Tiền vệ phòng ngự | CDM, DM, LDM, RDM | Máy quét · The Destroyer, Mỏ neo · Anchor Man, Nhạc trưởng · Orchestrator |
| Tiền vệ trung tâm | CM, LCM, RCM | Con thoi · Box-to-Box, Nhạc trưởng · Orchestrator |
| Tiền vệ tấn công | CAM, AM, LAM, RAM | Băng khoảng trống · Hole Player, Kiến tạo sáng tạo · Creative Playmaker |
| Tiền đạo cánh | LW, RW, W | Tiền đạo cánh săn bàn · Prolific Winger, Cánh tự do · Roaming Flank, Kiến tạo sáng tạo · Creative Playmaker, Chuyên gia tạt · Cross Specialist |
| Tiền vệ cánh | LM, RM | Cánh tự do · Roaming Flank, Chuyên gia tạt · Cross Specialist, Kiến tạo sáng tạo · Creative Playmaker, Băng khoảng trống · Hole Player |
| Tiền đạo | ST, CF, LST, RST, FW, LF, RF | Tiền đạo cắm · Goal Poacher, Tiền đạo mục tiêu · Target Man, Cáo vòng cấm · Fox in the Box, Chạy chỗ nghi binh · Dummy Runner, Tiền đạo lùi sâu · Deep-Lying Forward |
| Hộ công | SS | Băng khoảng trống · Hole Player, Kiến tạo sáng tạo · Creative Playmaker, Chạy chỗ nghi binh · Dummy Runner, Tiền đạo lùi sâu · Deep-Lying Forward |
| Thủ môn | GK | Thủ môn dâng cao · Offensive Goalkeeper, Thủ môn giữ khung · Defensive Goalkeeper |

**Quyết định cần người dùng xác nhận:**
- Danh sách của người dùng không có LM / RM. Ảnh đặc tả cho Roaming Flank, Cross Specialist và Hole Player dùng ở RMF / LMF; Creative Playmaker dùng ở "cánh". Prolific Winger chỉ dùng ở RWF / LWF.
- Người dùng chốt ngày 2026-12-21: LM / RM như trên (đúng); **SS: Hole Player, Creative Playmaker, Dummy Runner, Deep-Lying Forward** (không có Goal Poacher); **CDM: Destroyer, Anchor Man, Orchestrator** (không có Box-to-Box). Mức điển hình của Orchestrator ở CDM: 79,1 (trung bình 6 CDM trong league.json, cùng cách đo với ST4).

#### Đặc tả từng style

Cột "Chỉ số" là các chỉ số tính điểm hợp (ST4) và mức làm tốt (ST5), với trọng số; chiều cao dùng `heightFactor` như 5.0. Cột "Hiệu ứng dự kiến (phase B)" viết theo AI profile (5.6) và cơ chế sẵn có. Hệ số × là ở mức đủ (e = 1, ST5), và chỉ khi style hoạt động (ST3).

**Trung vệ**

| Style | Đặc trưng | Điểm mạnh | Điểm yếu | Hợp với | Chỉ số | Hiệu ứng dự kiến (phase B) |
|---|---|---|---|---|---|---|
| Trung vệ triển khai · Build Up (`build_up`) | Giữ vị trí tương đối ổn định, ưu tiên lùi nhận bóng từ GK / DM để triển khai | Thoát pressing tốt, giữ cự ly đội hình gọn, ít bỏ vị trí bừa bãi | Ít chủ động dâng cao săn bóng sớm như Destroyer | Lối chơi Kiểm soát bóng (7.7); đá cạnh một Máy quét | chuyền ngắn .35, tầm nhìn .25, chuyền bổng .20, thăng bằng .10, nhận thức phòng ngự .10 | Khi đội triển khai từ thủ môn (25.34, 26): tách rộng nhận bóng, trọng số làm điểm nhận ×1,3. passBias ×1,15, riskTaking −0,08: chuyền tiến an toàn, ít phất bừa. Khả năng bước lên áp sát người nhận giữa hai tuyến ×0,7 (giữ hàng). Chuyền vượt tuyến theo tầm nhìn |
| Máy quét · The Destroyer (`destroyer`, ở CB) | Chủ động lao lên áp sát, tranh chấp và đuổi theo người cầm bóng quyết liệt | Phá nhịp tấn công mạnh, hợp tranh chấp thể lực, bọc lót tuyến trước | Dễ hở lưng nếu mất bóng; xếp 2 Destroyer cạnh nhau rất dễ lộ khoảng trống | Đá cạnh Build Up hoặc Anchor Man; hàng thủ dâng (Phản công nhanh, Dồn quân) | tắc bóng .35, nhận thức phòng ngự .20, thể lực .20, thăng bằng .15, tăng tốc .10 | Khả năng bước lên áp sát người nhận / người cầm bóng giữa hai tuyến ×1,5. Vào bóng sớm hơn (cửa sổ tắc ×1,15), defensiveWorkRate ×1,2. Đổi lại: khi bị qua người thì khoảng trống sau lưng do cơ chế sẵn có để lại; khả năng phạm lỗi theo TF5 (lao nhanh, từ phía sau). Không giảm cho cặp hai Máy quét: điểm yếu tự hiện ra khi cả hai cùng bước lên |

**Hậu vệ biên**

| Style | Đặc trưng | Điểm mạnh | Điểm yếu | Hợp với | Chỉ số | Hiệu ứng dự kiến (phase B) |
|---|---|---|---|---|---|---|
| Hậu vệ biên tấn công · Offensive Fullback (`offensive_fullback`) | Dâng cao chồng biên, tạt vào vòng cấm | Thêm người ở biên, tạo 2 đánh 1 với tiền đạo cánh | Bị phản công vào khoảng trống sau lưng | Tiền đạo cánh cắt vào trong (Prolific Winger, Roaming Flank); lối chơi Tấn công biên | thể lực .30, tốc độ .25, chuyền bổng .25, tăng tốc .20 | Khả năng chồng biên (overlap, 7.2 compactness) ×1,4; đứng cao hơn khi có bóng (+4 đv). offBallRunBias ×1,3, crossBias ×1,25, defensiveWorkRate ×0,9 (về chậm hơn) |
| Hậu vệ biên phòng ngự · Defensive Fullback (`defensive_fullback`) | Ở lại phòng ngự, cùng hai trung vệ thành hàng ba khi đội tấn công | Rest-defence chắc, ít bị phản công sau lưng | Ít đóng góp tấn công, biên bên đó thiếu người | Đá ở cánh có tiền đạo cánh bám biên (Cross Specialist); bên kia là Offensive Fullback | tắc bóng .35, nhận thức phòng ngự .35, thăng bằng .15, đánh đầu .15 | Khả năng chồng biên ×0,35, offBallRunBias ×0,6, ở lại hàng sau (rest-defence 25.34) khi đội lên, defensiveWorkRate ×1,2 |
| Hậu vệ biên dứt điểm · Full-back Finisher (`fullback_finisher`) | Bó vào trong, xâm nhập vòng cấm và tự dứt điểm | Thêm một mũi ghi bàn bất ngờ từ tuyến dưới | Biên bị bỏ trống, phụ thuộc tiền vệ bọc lót | Đội có tiền vệ phòng ngự Mỏ neo; tiền đạo cánh bám biên | dứt điểm .30, rê .25, nhận thức tấn công .25, tăng tốc .20 | Underlap / chạy vào nửa trong ×1,4. boxInfiltrationBias +0,35 (chạy muộn vào vòng cấm, 10.3 / 25.30), shootBias ×1,2, cutInsideBias ×1,3, crossBias ×0,8 |

**Tiền vệ phòng ngự** (CDM)

| Style | Đặc trưng | Điểm mạnh | Điểm yếu | Hợp với | Chỉ số | Hiệu ứng dự kiến (phase B) |
|---|---|---|---|---|---|---|
| Máy quét · The Destroyer (`destroyer`, ở CDM) | Đập bóng, pressing rát, thu hồi bóng; áp sát nhanh, tranh chấp và phá lối chơi đối phương ở điểm nóng | Lao lên áp sát, tranh chấp rộng | Dễ hổng khoảng trống sau lưng nếu pressing hụt; nên ghép với người giữ vị trí | Đá cạnh Nhạc trưởng hoặc Mỏ neo | tắc bóng .35, nhận thức phòng ngự .20, thể lực .20, thăng bằng .15, tăng tốc .10 | Khả năng được chọn áp sát / pressing (11.x) ×1,4, defensiveWorkRate ×1,25, stayForwardBias 0. Rời vị trí che chắn khi lao lên (nhiệm vụ DM ở 27 giảm ×0,7) nên dễ hổng sau lưng |
| Mỏ neo · Anchor Man (`anchor_man`) | Giữ trụ, che chắn trước hàng thủ | Đứng thấp, ít dâng cao | Ít tham gia tấn công, đôi khi hơi "tù" khi cần dâng | Đá cạnh Con thoi / Máy quét; đội có hậu vệ biên dâng cao | nhận thức phòng ngự .40, tắc bóng .30, thăng bằng .20, đánh đầu .10 | Nhiệm vụ che chắn trước trung vệ (27) ×1,3; khoảng rời vị trí tối đa ×0,7. boxInfiltrationBias = 0, offBallRunBias ×0,6. Khả năng được chọn áp sát ×0,8 (không rời trục). Chuyền an toàn: passBias ×1,1, riskTaking −0,1 |
| Nhạc trưởng · Orchestrator (`orchestrator`, ở CDM) | Điều tiết nhịp độ, triển khai bóng từ tuyến dưới; lùi sát trung vệ nhận bóng | Lùi nhận bóng, phân phối giữa các tuyến | Tranh chấp và bao quát không gian kém hơn style thủ thuần (Mỏ neo, Máy quét): khi mất bóng, khoảng trống trước hàng thủ dễ bị khai thác | Đá cạnh Máy quét hoặc Con thoi; lối chơi Kiểm soát bóng | như ở CM | Như ở CM, điểm nhận bóng thấp hơn (giữa hai trung vệ hoặc ngay trước họ khi triển khai, 26). Nhiệm vụ che chắn (27) giữ nguyên nhưng khả năng được chọn áp sát ×0,85 |

**Tiền vệ trung tâm** (CM)

| Style | Đặc trưng | Điểm mạnh | Điểm yếu | Hợp với | Chỉ số | Hiệu ứng dự kiến (phase B) |
|---|---|---|---|---|---|---|
| Con thoi · Box-to-Box (`box_to_box`) | Di chuyển liên tục giữa hai vòng cấm, tham gia cả công lẫn thủ; chuyển trạng thái nhanh | Máy chạy giữ nhịp hai chiều | Tốn thể lực nhất; đá một mình ở trục giữa dễ lộ khoảng trống | Đá cạnh Nhạc trưởng hoặc Mỏ neo | thể lực .40, tắc bóng .20, tốc độ .15, chuyền ngắn .15, nhận thức phòng ngự .10 | offBallRunBias ×1,25, boxInfiltrationBias +0,3, defensiveWorkRate ×1,2. Chạy tham gia cả hai pha nhiều hơn (25.36 chỉ đổi người tham gia, không tăng tốc độ tối đa); thể lực hao ×1,12 (18) |
| Nhạc trưởng · Orchestrator (`orchestrator`) | Lùi sâu nhận bóng, giữ nhịp và điều phối bóng khắp sân; triển khai bóng từ tuyến dưới | Hạt nhân kiểm soát bóng, phân phối giữa các tuyến | Cần chuyền và giữ bóng tốt; tranh chấp và bao quát không gian kém hơn style thủ thuần | Đá cạnh Con thoi / Máy quét; lối chơi Kiểm soát bóng | chuyền ngắn .35, tầm nhìn .35, chuyền bổng .20, thăng bằng .10 | Lùi xuống nhận bóng khi triển khai (điểm nhận 25.34 / 26) ×1,3. passBias ×1,2, comboBias ×1,15; đổi cánh và chuyền vượt tuyến theo tầm nhìn. boxInfiltrationBias −0,2, khả năng được chọn áp sát ×0,85 |

**Tiền vệ tấn công** (CAM, và SS / LM / RM với Hole Player, Creative Playmaker)

| Style | Đặc trưng | Điểm mạnh | Điểm yếu | Hợp với | Chỉ số | Hiệu ứng dự kiến (phase B) |
|---|---|---|---|---|---|---|
| Băng khoảng trống · Hole Player (`hole_player`) | Chủ động băng lên phía trước bóng, khai thác khoảng trống giữa tuyến và xâm nhập vòng cấm khi đội có bóng; pressing tích cực | Dễ dùng, thêm mũi ghi bàn, hợp nhịp nhanh; như tiền đạo thứ hai | Dễ dâng quá cao nếu tuyến dưới giữ bóng kém; cần thể lực cao để về hỗ trợ | Đá cạnh tiền đạo lùi sâu (DLF) hoặc khi cần thêm người dứt điểm | nhận thức tấn công .30, thể lực .25, dứt điểm .20, tăng tốc .15, rê .10 | Khả năng chạy muộn vào vòng cấm (25.30, 10.3) ×1,5, offBallRunBias ×1,35, shootBias ×1,15, stayForwardBias +0,2. Khả năng tham gia pressing ×1,15; thể lực hao ×1,08 |
| Kiến tạo sáng tạo · Creative Playmaker (`creative_playmaker`) | Lùi sâu hoặc dạt nhẹ tìm khoảng trống giữa tiền vệ và hậu vệ đối phương để nhận bóng; cầm bóng, rê dắt và kiến tạo | Cầm nhịp, giữ bóng, chuyền / chọc khe mở khoá hàng thủ tốt | Ít tự băng cắt nếu không có người chạy chỗ; cần chỉ số chuyền và xử lý bóng tốt | Lối chơi kiểm soát, ban bật ngắn; ghép với ST / SS chạy chỗ nhiều (Goal Poacher, Dummy Runner) | tầm nhìn .30, rê .30, chuyền ngắn .25, thăng bằng .15 | Tìm điểm nhận giữa hai tuyến (đích dời về khe giữa tuyến tiền vệ và hậu vệ đối phương). passBias ×1,15, dribbleBias ×1,1, assistBias ×1,25, flairBias +0,15; chọc khe (25.31) theo tầm nhìn. offBallRunBias ×0,8: ít chạy sau lưng. Ở cánh: dạt vào nửa trong để nhận bóng |

**Tiền đạo cánh và tiền vệ cánh**

| Style | Đặc trưng | Điểm mạnh | Điểm yếu | Hợp với | Chỉ số | Hiệu ứng dự kiến (phase B) |
|---|---|---|---|---|---|---|
| Tiền đạo cánh săn bàn · Prolific Winger (`prolific_winger`, chỉ LW / RW) | Bám biên rộng kéo giãn hàng thủ, sẵn sàng bứt tốc dọc biên nhận bóng. Có khoảng trống ở 1/3 cuối thì bó vào trung lộ trực diện để dứt điểm hoặc cứa lòng | Thêm bàn thắng từ cánh, kéo giãn hàng thủ | Ít tạt; bị khoá chân thuận thì bế tắc | Đá cạnh hậu vệ biên tấn công (chồng biên); đá cánh ngược chân (cắt vào chân thuận) | tốc độ .25, tăng tốc .20, rê .25, dứt điểm .30 | Giữ độ rộng khi chưa vào 1/3 cuối (7.6 W ×1,2). Ở 1/3 cuối có khoảng trống: cutInsideBias ×1,4 (Q4 cắt vào chân thuận, 25.33), shootBias ×1,2, cú cứa lòng về cột xa khi chân thuận ở phía trong. crossBias ×0,85 |
| Cánh tự do · Roaming Flank (`roaming_flank`) | Xuất phát ở biên nhưng sớm chạy cong vào half-space ngay từ giai đoạn triển khai | Phối hợp, kiến tạo, dâng cao như tiền đạo thứ hai | Biên bị bỏ trống nếu hậu vệ biên không dâng | Hậu vệ biên tấn công chồng biên; tiền đạo lùi sâu | tầm nhìn .30, chuyền ngắn .25, rê .25, nhận thức tấn công .20 | Đích di chuyển khi có bóng dời vào nửa trong 6–8 đv ngay từ triển khai (đi ngược 7.6). comboBias ×1,2, assistBias ×1,15, offBallRunBias ×1,15, crossBias ×0,75, dribbleBias ×0,9 dọc biên |
| Kiến tạo sáng tạo · Creative Playmaker (`creative_playmaker`, ở cánh) | Như ở CAM nhưng xuất phát từ cánh: dạt vào trong tìm khe giữa tuyến, cầm bóng, kiến tạo | Mở khoá trung lộ từ cánh | Ít bám biên, ít tạt | Hậu vệ biên tấn công; tiền đạo chạy chỗ | tầm nhìn .30, rê .30, chuyền ngắn .25, thăng bằng .15 | Như bảng trên; đích dời vào nửa trong 4–6 đv khi đội có bóng ở nửa sân đối phương |
| Chuyên gia tạt · Cross Specialist (`cross_specialist`) | Luôn giữ vị trí sát đường biên dọc để mở rộng tối đa; chờ thời cơ tạt chuẩn vào vòng cấm, hiếm khi tự bó vào trong | Quả tạt chất lượng cho tiền đạo mục tiêu | Dễ đoán; ít dứt điểm | Tiền đạo mục tiêu / Cáo vòng cấm; lối chơi Tấn công biên | chuyền bổng .50, tốc độ .20, thể lực .15, tăng tốc .15 | Giữ sát biên (7.6 W ×1,4, không bị kéo vào trong). crossBias ×1,5 (WG3: quả tạt sớm bị trừ ít như người thích tạt), cutInsideBias ×0,5. Chất lượng quả tạt theo chuyền bổng (LP1) như cũ |
| Băng khoảng trống · Hole Player (`hole_player`, ở LM / RM) | Từ cánh băng vào khoảng trống và vòng cấm khi đội có bóng | Thêm người vào vòng cấm ở cột xa | Biên trống khi mất bóng | Tiền đạo cánh / hậu vệ biên bám biên bên kia | như ở CAM | Như ở CAM; được chọn vào vòng cấm khi tạt ở cánh xa (7.6 trọng số W +0,1) ×1,4 |

**Tiền đạo** (ST, và SS)

| Style | Đặc trưng | Điểm mạnh | Điểm yếu | Hợp với | Chỉ số | Hiệu ứng dự kiến (phase B) |
|---|---|---|---|---|---|---|
| Tiền đạo cắm · Goal Poacher (`goal_poacher`) | Dâng cao ngang hàng thủ cuối, chờ chọc khe phá bẫy việt vị | Đá trực diện, dễ có pha đối mặt | Dễ việt vị; ít tham gia triển khai | Kiến tạo sáng tạo, Nhạc trưởng, tiền đạo lùi sâu | tốc độ .30, tăng tốc .25, dứt điểm .30, nhận thức tấn công .15 | Đứng sát vạch việt vị (14). Khả năng chạy sau lưng (25.30 / 25.31) ×1,4, stayForwardBias +0,3, defensiveWorkRate ×0,75. Mất nhịp chạy nhiều hơn nên việt vị nhiều hơn (theo nhận thức tấn công) |
| Tiền đạo mục tiêu · Target Man (`target_man`) | Tì đè, làm tường, là đích đến của bóng dài và bóng bổng | Thắng tranh chấp trên không, giữ bóng cho đồng đội lên | Chậm, ít chạy sau lưng | Lối chơi Bóng dài; Chuyên gia tạt; Băng khoảng trống chạy quanh | đánh đầu .30, bật nhảy .20, thăng bằng .25, dứt điểm .10, chiều cao .15 | Trọng số làm đích của bóng dài / bóng bổng / tạt ×1,4. Giữ bóng, nhả lại (comboBias ×1,15, passBias ×1,1), dribbleBias ×0,8. Tranh chấp trên không theo đánh đầu / bật nhảy / thăng bằng như cũ (không cộng thẳng) |
| Cáo vòng cấm · Fox in the Box (`fox_in_the_box`) | Luôn có mặt trong vòng cấm, chờ bóng bật ra, dứt điểm một chạm | Bàn thắng từ bóng hai, đá bồi | Ít tham gia lối chơi, ít chạy sau lưng | Đội tạt nhiều, sút xa nhiều | dứt điểm .45, nhận thức tấn công .35, thăng bằng .10, đánh đầu .10 | Ưu tiên vị trí trong vòng cấm (7.6: luôn được tính một người giữ vị trí trong vòng cấm khi bóng ≤ 34 đv). Đá bồi / một chạm (S4 ở 25) ưu tiên +, shootBias ×1,2, chạy sau lưng ×0,7, passBias ×0,85 |
| Chạy chỗ nghi binh · Dummy Runner (`dummy_runner`) | Chạy chéo, kéo giãn trung vệ, mở khoảng trống cho đồng đội | Tạo khoảng trống cho người khác | Khó thuần, dễ "chạy loãng quang" nếu thiếu người tận dụng | Băng khoảng trống, Kiến tạo sáng tạo, Prolific Winger cắt vào | thể lực .30, tốc độ .20, tăng tốc .15, nhận thức tấn công .25, tầm nhìn .10 | Chạy chéo kéo người (10.x) ×1,4; trung vệ kèm anh ta bị kéo theo theo kèm người sẵn có. Đường chuyền tới anh ta ×0,85 (là mồi), offBallRunBias ×1,3, thể lực hao ×1,06 |
| Tiền đạo lùi sâu · Deep-Lying Forward (`deep_lying_forward`) | Lùi về nhận bóng, làm tường và phối hợp mở khoá hàng thủ | Nối tuyến, kéo trung vệ ra khỏi vị trí | Ít cầm bóng trực diện | Tiền đạo cắm, Băng khoảng trống | chuyền ngắn .30, tầm nhìn .30, thăng bằng .20, rê .20 | Đích khi có bóng lùi sâu ~8 đv (vào khe giữa tuyến), comboBias ×1,3, assistBias ×1,2, passBias ×1,15, shootBias ×0,9 |
| Kiến tạo sáng tạo / Băng khoảng trống (ở SS) | Như bảng tiền vệ tấn công | | | | | Như bảng tiền vệ tấn công, neo SS (ST7) |

**Thủ môn**

Điểm móc phase B là các cơ chế thủ môn có sẵn:
- 11.3: vị trí đứng; "chưa có sweeper keeper".
- 25.21 / 25.33 WG5:
  - G5 quét bóng chọc khe: `KEEPER_SWEEP_BALANCE`, `match-keeper-claim.util.ts`: maxDepth 24, halfWidth 27, chance 0,86;
  - A6 / G4 bắt / đấm bóng bổng: `KEEPER_CLAIM_BALANCE`.
- 25.15 / G6: ra khép góc khi đối mặt; S1 dự đoán thủ môn lao ~6 đv/s, tối đa ~12 đv.
- Mục 15: cứu thua theo phản xạ / đổ người, cú lốp khi thủ môn ra xa.
- Iron Grip IG7: lao ra bắt bóng bổng / trước tiền đạo.

AI và engine cùng dùng một công thức (WG2), nên hệ số đặt ở `match-keeper-claim.util.ts` là cả hai cùng thấy.

| Style | Đặc trưng | Điểm mạnh | Điểm yếu | Hợp với | Chỉ số | Hiệu ứng dự kiến (phase B) |
|---|---|---|---|---|---|---|
| Thủ môn dâng cao · Offensive Goalkeeper (`offensive_goalkeeper`) | Dâng cao, chủ động băng ra ngoài vòng cấm quét bóng, khép góc nhanh | Bắt chọc khe sau lưng hàng thủ rất tốt, hỗ trợ bọc lót tốt | Dễ bị phạt bởi các pha chip shot / lốp bóng nếu dâng quá cao | Pressing tầm cao, đội hình dâng cao, kiểm soát thế trận: lối chơi HLV Phản công nhanh, Dồn quân, Kiểm soát bóng (7.7); `defensiveDepth` cao, high_line | tốc độ .25, tăng tốc .25, tầm với .25, nhận thức phòng ngự .25 | Vị trí đứng (11.3) cao hơn: +2 đv khi đội có bóng, +1,5 đv khi hàng thủ dâng (defensiveLine > 0,6). Quét bóng G5: vùng của thủ môn sâu ×1,25 (24 → 30 đv, ra cả ngoài vòng cấm), khả năng 0,86 → 0,86 + 0,06 × (tốc độ − 70) / 30. Khép góc G6 nhanh hơn: tốc lao ×1,2, tối đa 12 → 14 đv. Đổi lại: khi đã ra xa, khả năng đối thủ chọn cú lốp (mục 15) ×1,3, và cú lốp qua đầu vào nhiều hơn theo khoảng cách thủ môn tới vạch. Bóng bổng A6 / G4 như cũ |
| Thủ môn giữ khung · Defensive Goalkeeper (`defensive_goalkeeper`) | Giữ vị trí gần vạch vôi, hạn chế lao ra ngoài | An toàn, ổn định, phản xạ tốt ở các cú sút cận thành / trong vòng cấm | Dễ hở khoảng trống trước chọc khe / đối mặt 1v1, ít quét bóng chủ động | Phòng ngự thấp / trung bình, phòng ngự – phản công, ưu tiên giữ sạch lưới: lối chơi HLV Phản công bóng dài, khối thủ lùi sâu (`defensiveDepth` thấp, park_the_bus / defensive) | phản xạ .40, đổ người .30, bắt dính .30 | Đứng sát vạch (11.3: 3 → 2 đv khi có bóng). Quét bóng G5: vùng ×0,8 (24 → 19 đv), khả năng −0,08. Khép góc G6 chậm hơn: tối đa 12 → 9 đv. Cứu thua cú sút ≤ 12 m (mục 15): khả năng cứu + 0,04 × (phản xạ − 70) / 30 (tối đa +0,04; vẫn là xác suất). Cú lốp ít hiệu quả (thủ môn ít khi ra xa) |

**No style:** không hệ số nào; đá đúng AI profile và chiến thuật như trước.

#### Phase B – style trong trận (2026-12-21, `match-player-style.util.ts`)

| ID | Luật |
|---|---|
| PB1 | **Style đang hoạt động** tính một lần lúc xếp đội hình. Vị trí của ô (vị trí HLV đặt, hoặc vai trò của sơ đồ) phải có style đó (ST3). Độ mạnh e = ST5 từ chỉ số của cầu thủ. Cầu thủ mang `playStyle` + `playStyleStrength` từ frame này sang frame sau; không có style thì không có hai trường này, nên trận không style **giống hệt trước** (cùng hash). Khi có, AI profile (5.6) nhận các hệ số tendency của style (bảng "Hiệu ứng dự kiến"): hệ số m thành `1 + (m − 1) × e`, phần cộng thành `a × e` (không xuống dưới 0) |
| PB2 | **Thể lực:** mức hao (`fatigueLoad`, 18) × 1,12 (Con thoi), × 1,08 (Băng khoảng trống), × 1,06 (Chạy chỗ nghi binh), theo e |
| PB3 | **Ai đi áp sát** (`choosePrimaryPresser`, 11.x): người có style được tính gần hơn `(hệ số − 1) × 6` đv: Máy quét × 1,4 (≈ 2,4 đv gần hơn ở e = 1), Mỏ neo × 0,8, Nhạc trưởng × 0,85, Trung vệ triển khai × 0,7 (ít bước lên). Vẫn là bảng xếp hạng có khoảng cách, không ép |
| PB4 | **Vị trí khi đội có bóng** (cùng điều kiện với độ rộng tấn công 7.6, ngay sau lối chơi HLV 7.7 PS8; người chạy chỗ, người nhận, người đuổi bóng, bóng chết không bị dời). Đơn vị đv, nhân e. Bóng "ở tuyến dưới" = cách vạch nhà ≤ 38 đv, "1/3 cuối" = ≥ 66 đv. Các mức dời: Tiền đạo lùi sâu lùi 8 (khi bóng không ở tuyến dưới); Tiền đạo cắm lên 3; Cáo vòng cấm lên 6 ở 1/3 cuối; Băng khoảng trống lên 3; Mỏ neo lùi 3; Nhạc trưởng lùi 3 khi triển khai; Chuyên gia tạt ra sát biên (cách trục 44); Tiền đạo cánh săn bàn rộng thêm 3 ngoài 1/3 cuối; Cánh tự do vào nửa trong 7 (không vào gần trục hơn 14); Kiến tạo sáng tạo ở cánh vào 5, ở giữa lùi 3; Hậu vệ biên tấn công lên 4; Hậu vệ biên phòng ngự lùi 5; Hậu vệ biên dứt điểm bó vào 5; Trung vệ triển khai tách rộng 3 khi triển khai; Tiền đạo mục tiêu vào trục 3 |
| PB5 | **AI tấn công** (`getPlayerStyleOptionTerm`, cộng sau soft cap như khẩu vị L1–L2). Điểm nhân e × Q(chỉ số), Q: 55 → 0, 95 → 1. Bóng dài / bổng / tạt cho Tiền đạo mục tiêu +8 × Q(đánh đầu .5, bật nhảy .3, thăng bằng .2). Chọc khe / bổng cho Tiền đạo cắm +4 × Q(tốc độ). Thủ môn chuyền cho Trung vệ triển khai +6 × Q(chuyền ngắn). Cáo vòng cấm sút trong 16,5 m +5 × Q(dứt điểm); đường chuyền tới anh ta mà điểm nhận trong 16,5 m +4 × Q(nhận thức tấn công). Tiền đạo cánh săn bàn trong 35 m: sút +3 × Q(dứt điểm), dẫn vào phía trục +2 × Q(rê). Kiến tạo sáng tạo chọc khe +5 × Q(tầm nhìn). Nhạc trưởng đổi cánh +3 × Q(chuyền bổng), chuyền ngắn / bật tường +1,5 × Q(chuyền ngắn). Không ai có style thì điểm bằng 0 |
| PB6 | **Thủ môn.** (a) G5 quét bóng (`KEEPER_SWEEP_BALANCE`): Thủ môn dâng cao có vùng sâu × 1,25 (24 → 30 đv), rộng × 1,125, khả năng 0,86 + 0,06 × (tốc độ − 70) / 30; người chậm ra xa mà thua nhiều hơn. Thủ môn giữ khung: vùng × 0,8, khả năng − 0,08. (b) G6 lao ra khép góc: tối đa 12 đv, Dâng cao 14, Giữ khung 9. (c) 11.3 vị trí khi đội có bóng: Dâng cao ra thêm 2 đv (+1,5 khi hàng thủ dâng, defensiveLine > 0,6), Giữ khung lùi 1. (d) Cú lốp: gặp Thủ môn dâng cao đã ra xa (> 12 đv, cự ly ≤ 22 m), cú sút đặt / sệt / một chạm thành cú lốp với khả năng 0,3 × e; điểm của CHIP_SHOT × 1,3. (e) Cứu thua ≤ 12 m của Thủ môn giữ khung: khả năng vào − 0,04 × Q(phản xạ) × e, không quá nửa khả năng vào. Mọi điểm móc chỉ chạy khi thủ môn có style |
| PB7 | **SS:** neo của ô SS (vị trí mặc định của ô, chưa kéo) sâu hơn ô ST 6 đv. Áp cho mọi SS, không chỉ người có style |
| PB8 | **Nguồn style:** thẻ của người chơi đọc từ thẻ gốc (`resolveTemplatePlayStyle`). Ngôi sao story từ thẻ gốc (`ngoi_sao`) giữ style của thẻ. Ngôi sao ```sao lấy style suy ra từ chỉ số ở vị trí của anh ta. Cầu thủ sinh tự động (du đấu / story) có style suy ra (ST4) với danh tính `gen-<seed đội>-<số thứ tự>`, nên mọi người chơi gặp cùng một đội. Đội mô phỏng chỉ có style khi bật `npm run sim:batch -- --player-styles` (danh tính `sim-<seed>-<số thứ tự>`); không bật thì batch giống hệt baseline |
| PB9 | **Chạy chỗ** (`evaluateRunner`, 25.30–25.31; điểm cộng vào điểm của từng trạng thái chạy, thang ×14, nhân e): Tiền đạo cắm TriggerRun +14, CurveRun +5, PrepareRun +8, OfferSupport −10; Chạy chỗ nghi binh CurveRun +10, TriggerRun +4; Tiền đạo lùi sâu OfferSupport +12, TriggerRun −6; Cáo vòng cấm PrepareRun +5 (+4 khi đã có chỗ trong vòng cấm), HoldPosition +4, OfferSupport −10; Tiền đạo mục tiêu OfferSupport +5, TriggerRun −5; Băng khoảng trống TriggerRun +7, CurveRun +5; Con thoi TriggerRun +4; Kiến tạo sáng tạo / Nhạc trưởng OfferSupport +7 / +6; Cánh tự do CurveRun +5; Hậu vệ biên tấn công TriggerRun +6; Hậu vệ biên phòng ngự TriggerRun −12, CurveRun −8; Hậu vệ biên dứt điểm CurveRun +9; Mỏ neo TriggerRun −6, CurveRun −5. (Cáo vòng cấm không còn hệ số offBallRunBias × 0,7 của bảng dự kiến: đo thấy nó làm anh ta ít vào vòng cấm hơn; việc ít chạy sau lưng do bảng này lo. Mỏ neo offBallRunBias × 0,75.) Vẫn thua các khoảng cách của nguy cơ việt vị và đường chuyền, nên chỉ nghiêng lựa chọn. **Ai vào vòng cấm** (7.6, bốc thăm có trọng số): trọng số × (1 + (hệ số − 1) × e): Cáo vòng cấm 2,5, Băng khoảng trống 1,6, Hậu vệ biên dứt điểm 1,5 (thêm +0,25 × e để được bốc dù hậu vệ biên vốn không vào), Tiền đạo mục tiêu / Con thoi 1,4, Tiền đạo cánh săn bàn 1,3, Kiến tạo sáng tạo 0,8, Tiền đạo lùi sâu 0,7, Chuyên gia tạt / Nhạc trưởng 0,6, Mỏ neo 0,3 |
| PB10 | **Hậu vệ biên không bóng** (`getFullbackSupportTarget`): mỗi ~1,8 s một số bốc cố định theo cầu thủ (không dùng dòng ngẫu nhiên chung). Hậu vệ biên phòng ngự ở lại (HOLD_DEPTH, gần vị trí nhà) với khả năng 0,6 × e; Hậu vệ biên dứt điểm underlap với khả năng 0,6 × e; Hậu vệ biên tấn công overlap với khả năng 0,5 × e kể cả khi tiền đạo cánh đang giữ biên |
| PB11 | **Cáo vòng cấm đọc bóng bật ra:** trong cuộc đua bóng lỏng (25.2–25.4, bóng bật ra, bóng hai) mà anh ta đang ở trong vòng cấm đối phương, tốc độ tính trong cuộc đua + 8 × e (chỉ trong cuộc đua, không đổi tốc độ chạy) |

**Đo phase B** (2026-12-21, trận 4 phút, seed 20261216, `--workers 2`). A/B cùng seed: một cầu thủ đội nhà ở đúng vị trí của style được style đó (bật) hoặc không (tắt), mọi thứ khác giống hệt. Script `pstyle-ab.js` trong scratchpad (đọc timeline công khai). Đơn vị: mỗi trận, của riêng cầu thủ đó; "khung" = frame mô phỏng; độ sâu = đv từ vạch nhà. Chỉ số đếm ít (cú sút ~1–2, đánh đầu ~0,2 mỗi trận) có nhiễu cỡ ±10–20 % ở 50 trận.

| Style | Trận | Chỉ số đặc trưng (tắt → bật) | Kết luận |
|---|---|---|---|
| Tiền đạo cắm | 50 | việt vị 0,28 → 0,40 (+43 %); khung chạy sau lưng 62,5 → 64,9 (+4 %); độ sâu 59,3 → 59,7 | ✅ |
| Tiền đạo mục tiêu | 50 | được chuyền bổng / dài / tạt tới 2,30 → 2,88 (+25 %); đánh đầu 0,22 → 0,10 (11 → 5 lần, quá ít để kết luận) | ✅ đích bóng bổng |
| Cáo vòng cấm | 80 | sút trong vòng cấm 1,09 → 1,14 (+5 %); bàn của đội 1,01 → 1,07 | 🟡 đúng hướng, nhỏ |
| Chạy chỗ nghi binh | 50 | khung chạy sau lưng / chéo 62,5 → 68,4 (+9 %); độ dời trung vệ đối phương 17,0 → 16,7 | 🟡 chạy nhiều hơn, chưa thấy kéo trung vệ |
| Tiền đạo lùi sâu | 50 | bật tường 0,92 → 1,30 (+41 %); số đường chuyền 4,66 → 5,40 (+16 %); sút 2,02 → 1,58 | ✅ |
| Băng khoảng trống | 50 | khung trong vòng cấm 11,0 → 12,2 (+11 %); chạy sau lưng 17,1 → 19,2 (+12 %); thể lực cuối 63,5 → 61,6 | ✅ |
| Kiến tạo sáng tạo | 50 | đường chuyền tạo cú sút 0,66 → 0,72 (+9 %); chuyền 6,9 → 7,2; chọc khe 1,36 → 1,24 | 🟡 kiến tạo ✅, chọc khe chưa tăng |
| Con thoi | 50 | khung trong vòng cấm đối phương 2,30 → 3,14 (+37 %); quãng chạy 1 081 → 1 102 m; thể lực cuối 67,0 → 65,5 | ✅ |
| Nhạc trưởng | 50 | đổi cánh 0,56 → 1,00 (+79 %); chuyền 8,7 → 9,0; số lần có bóng 8,8 → 8,5 | ✅ |
| Máy quét | 50 | tắc bóng 1,28 → 1,58 (+23 %); khung áp sát 22,9 → 24,0; phạm lỗi 0,04 → 0,16; thủng lưới 1,04 → 1,10 | ✅ (hở sau lưng thấy nhẹ) |
| Mỏ neo | 50 | khoảng cách tới hàng trung vệ khi phòng ngự 11,1 → 10,6 (−4 %); độ sâu khi có bóng 38,4 → 37,3; áp sát 22,9 → 21,8; bàn của đội 1,08 → 0,96 | ✅ (ít tấn công đúng điểm yếu) |
| Tiền đạo cánh săn bàn | 80 | sút 0,74 → 0,69; độ rộng 23,9 → 25,0 (+5 %); tạt 0,85 → 0,80 | ⚠️ rộng hơn, ít tạt, nhưng chưa sút nhiều hơn |
| Cánh tự do | 50 | độ rộng 23,9 → 22,4 (−6 %); tạt 0,90 → 0,78 (−13 %) | ✅ |
| Chuyên gia tạt | 50 | tạt 0,90 → 2,30 (+156 %); độ rộng 23,9 → 28,3 (+19 %) | ✅ |
| Hậu vệ biên tấn công | 50 | khung đứng trước bóng 26,8 → 28,7 (+7 %); tạt 0,22 → 0,38 (+73 %) | ✅ |
| Hậu vệ biên phòng ngự | 50 | độ sâu khi đội ở nửa sân đối phương 45,9 → 42,6 (−7 %); khung đứng trước bóng 26,8 → 23,3 (−13 %) | ✅ |
| Hậu vệ biên dứt điểm | 50 | khung trong vòng cấm 0,94 → 1,28 (+36 %); độ rộng 24,1 → 23,6; sút 0 → 0,06 | ✅ |
| Trung vệ triển khai | 50 | nhận bóng từ thủ môn 1,02 → 1,28 (+25 %); chuyền 4,50 → 4,70 | ✅ |
| Thủ môn dâng cao | 50 | cách vạch khi đội có bóng 3,19 → 3,62 (+13 %); khi bị tấn công gần khung thành 2,22 → 2,31; quét bóng 0,04 → 0,04, bị lốp 0 → 0 | 🟡 vị trí ✅; quét / lốp quá hiếm để đo |
| Thủ môn giữ khung | 50 | cách vạch khi đội có bóng 3,19 → 2,94 (−8 %); bàn / cú trúng đích ≤ 12 m 0,59 → 0,58 | 🟡 vị trí ✅; cứu gần: mẫu quá nhỏ |

Batch thường 200 trận (sức mạnh lệch nhau, nửa số trận chiến thuật ngẫu nhiên):

| Lệnh | Bàn / trận | Cú sút / đội | Trúng đích | Chuyền | Việt vị | Phạm lỗi | Thẻ vàng | Thẻ đỏ | Hoà | Ghi chú |
|---|---|---|---|---|---|---|---|---|---|---|
| `npm run sim:batch` | 2,040 | 4,74 | 0,573 | 0,820 | 1,22 | 4,45 | 1,10 | 0,04 | 0,295 | **Hash mọi trận giống hệt baseline** |
| `--player-styles` | **2,210** | 4,72 | 0,579 | 0,821 | 1,23 | 4,03 | 0,96 | 0,06 | 0,275 | mọi cầu thủ có style suy ra |
| `--styles mix,mix` | 2,090 | 4,80 | – | 0,820 | 1,24 | 4,23 | 0,98 | 0,08 | 0,320 | chỉ lối chơi HLV, để so |
| `--player-styles --styles mix,mix` | 2,035 | 4,65 | 0,584 | 0,818 | 1,25 | 3,93 | 0,95 | 0,05 | 0,350 | cả hai; −0,055 so với dòng trên, trong nhiễu (σ trung bình ≈ 0,1) |

---

## 6. Đội hình & xếp cầu thủ vào vị trí

### 6.1 Sáu sơ đồ (toạ độ nhìn từ đội nhà; đội khách lấy `y' = 100 − y`)

| Sơ đồ | Các vị trí (x, y) |
|---|---|
| **4-3-3** (mặc định) | GK(50,92) LB(18,77) CB(38,79) CB(62,79) RB(82,77) LCM(31,57) CM(50,53) RCM(69,57) LW(20,30) ST(50,22) RW(80,30) |
| **4-4-2** | GK LB(18,77) CB(38,79) CB(62,79) RB(82,77) LM(18,56) LCM(40,58) RCM(60,58) RM(82,56) LST(42,25) RST(58,25) |
| **3-5-2** | GK CB(28,78) CB(50,80) CB(72,78) LM(14,56) LCM(34,58) CM(50,53) RCM(66,58) RM(86,56) LST(42,24) RST(58,24) |
| **3-4-3** | GK CB(28,78) CB(50,80) CB(72,78) LM(17,56) LCM(40,58) RCM(60,58) RM(83,56) LW(20,28) ST(50,22) RW(80,28) |
| **4-5-1** | GK LB(17,76) CB(38,78) CB(62,78) RB(83,76) LM(15,48) LCM(33,57) CM(50,53) RCM(67,57) RM(85,48) ST(50,23) |
| **5-4-1** | GK LB(10,69) CB(30,79) CB(50,81) CB(70,79) RB(90,69) LM(17,50) LCM(40,57) RCM(60,57) RM(83,50) ST(50,22) |

**Vị trí cầu thủ nào được xếp vào ô nào** (`SLOT_POSITION_MAP`):

| Ô | Nhận vị trí |
|---|---|
| GK, LB, RB, CB | Đúng vị trí đó |
| LCM, CM, RCM | CM, CDM, AM |
| LM | LM, LW |
| RM | RM, RW |
| LW | LW, LM, ST |
| RW | RW, RM, ST |
| ST, LST, RST | ST, SS, AM |

### 6.2 Chọn người vào ô (`selectLineup`)

1. Ưu tiên cầu thủ đã được lưu đúng `slotId`.
2. Nếu không có, chọn tham lam theo `playerFitScore`:
   - Ô GK: `positionRating·100 + gkKeeping + gkReflex`
   - Ô khác: `positionRating·100 + shoot·0.55 + pass·0.35 + speed·0.1`
3. Vị trí neo (anchor) = toạ độ HLV đã lưu (clamp 4–96) nếu có, không thì lấy toạ độ ô.
4. Mỗi đội cần **tối thiểu 11 cầu thủ**.

### 6.3 Trình chỉnh đội hình (Club hub)

- Kéo thả cầu thủ và ô; toạ độ clamp 5–95. Cần đủ 11 người mới lưu được.
- Vai trò bị giới hạn theo toạ độ ô (`allowedRolesAtCoordinates`):

| Vùng y | Vai trò được phép |
|---|---|
| y ≥ 67 | LB (x < 30), RB (x > 70), CB |
| 43 ≤ y < 67 | LM (x < 28), RM (x > 72), CDM/CM/AM tuỳ độ cao |
| y < 43 | LW (x < 32), RW (x > 68), AM/SS hoặc ST/SS |

- Server kiểm tra: không trùng người hoặc ô, vị trí hợp lệ, user sở hữu cầu thủ, ô GK phải là GK.
- **Không đổi sơ đồ và không thay người trong trận.**

### 6.4 Đội hình giao bóng

- Mỗi đội về phần sân nhà: home `y = clamp(52 + anchorY·0.43, 52, 94)`; away `y = clamp(5 + anchorY·0.43, 6, 48)`.
- Người giao bóng: ưu tiên ST/CF/SS (0) → CAM (8) → CM/CDM (12) → tiền vệ cánh/tiền đạo cánh (18) → hậu vệ biên (32) → CB (45).

### 6.5 Một cầu thủ chỉ được chọn một phiên bản

> Đặc tả viết trước khi code (2026-12-17). Yêu cầu: các phiên bản của cùng một cầu thủ (ví dụ "Isagi Yoichi" và sau này "Isagi Yoichi Legend", hoặc cùng tên ở mùa khác) **không được cùng ra sân hay cùng ngồi dự bị**; chỉ chọn được một, người còn lại vào **hàng chờ** bên ngoài. Vẫn được sở hữu nhiều phiên bản (gacha có thể ra trùng).

**Danh tính cầu thủ (`players.identity_key`):** cầu thủ thật đứng sau tấm thẻ.

| Mã | Luật |
|---|---|
| S0 | Mặc định lấy từ tên: chữ thường, bỏ dấu và ký tự đặc biệt, nối bằng "-", bỏ ở cuối các chữ chỉ phiên bản (legend, icon, hero, prime, special, redlock, toty, tots, totw, potm, evo/evolution) và nhãn mùa ("24", "2025"). Ví dụ "Isagi Yoichi Legend" → `isagi-yoichi`. Phiên bản đặc biệt có tên khác hẳn thì ghi `identityKey` trong JSON (league.json / special_player.json); admin sửa được cột này; cột để trống thì server tự suy ra |
| S1 | **Đội hình chính (11 người):** không có hai thẻ cùng danh tính. Server từ chối khi lưu: "Chỉ được chọn một phiên bản của cùng một cầu thủ: A và B". Web không cho kéo / bấm chọn phiên bản thứ hai (báo lỗi, đánh dấu "Hàng chờ · đã chọn A") |
| S2 | **Dự bị:** những cầu thủ ngoài đội hình chính, mỗi danh tính một người: phiên bản có chỉ số cao nhất giữ chỗ. Ai trùng danh tính với người đá chính hoặc người dự bị đã giữ chỗ thì vào **hàng chờ** (web hiện riêng, ghi rõ "Đã chọn A") |
| S3 | **Tự xếp đội hình** (nút tự động ở trang Chiến thuật và Câu lạc bộ) bỏ qua phiên bản thứ hai và chọn người tốt kế tiếp |
| S4 | **Lúc vào trận (phòng hai lớp):** khi chọn 11 người (`selectLineup`), nếu đội hình đã lưu từ trước lỡ có hai phiên bản, người ở ô xét trước giữ chỗ, ô còn lại lấy người hợp nhất trong số còn lại; không bao giờ lỗi trận. Đội mô phỏng (sim) không có danh tính thì giữ nguyên cách chọn cũ |
| S5 | **EXP (5.8):** người ở hàng chờ không thuộc đội hình trận nên không nhận EXP dự bị. HLV đặt phiên bản nào lên ghế dự bị thì phiên bản đó nhận, dù phiên bản kia mạnh hơn |

**Mục tiêu:** không trận nào có hai phiên bản của một cầu thủ trên sân; lưu đội hình trùng luôn bị từ chối với thông báo rõ.

### 6.6 Áo đấu và số áo cầu thủ (2026-12-22)

> Yêu cầu: "thêm chức năng áo đấu và số áo cầu thủ". Mỗi đội có áo sân nhà và áo sân khách do HLV tự chỉnh; mỗi cầu thủ trong đội có một số áo 1–99 không trùng. Trận đấu vẽ cầu thủ bằng màu áo và số áo đó. **Chỉ là hiển thị:** engine không đọc áo hay số áo, snapshot từng khung không mang hai thông tin này, hash trận và baseline không đổi. Bản này đã cập nhật theo code thực tế (bản nháp đầu viết trước khi code).

**Áo đấu (`teams.kits`)**

Một bộ áo gồm 4 trường: `pattern`, `primary` (màu chính), `secondary` (màu phụ), `number` (màu số). Màu viết dạng `#RRGGBB`.

| `pattern` | Nhãn UI | Vẽ thế nào | Màu "chính" khi so trùng màu (KT5) |
|---|---|---|---|
| `solid` | Trơn | Cả áo màu chính, cổ và viền tay màu phụ | màu chính |
| `stripes` | Sọc dọc | Sọc dọc màu phụ trên nền màu chính | màu chính và màu phụ |
| `hoops` | Sọc ngang | Sọc ngang màu phụ trên nền màu chính | màu chính và màu phụ |
| `halves` | Hai nửa | Nửa trái màu chính, nửa phải màu phụ | màu chính và màu phụ |
| `sash` | Dải chéo | Một dải chéo màu phụ trên nền màu chính | màu chính |

| Mã | Luật |
|---|---|
| KT1 | **Mỗi đội có 2 bộ áo:** `home` (sân nhà) và `away` (sân khách). Áo thủ môn không lưu, luôn tự suy ra (KT7). Bảng màu gợi ý gồm 16 màu (`KIT_COLOURS`); server nhận mọi màu `#RRGGBB` hợp lệ, màn chỉnh áo chỉ đưa ra 16 màu này |
| KT2 | **Lưu:** cột `teams.kits` (JSON, NULL được, migration `1788441600000-AddTeamKitsAndShirtNumbers`). **NULL hoặc dữ liệu hỏng = chưa lưu: server trả áo mặc định KT3** (`resolveTeamKits`), nên đội tạo bằng seed hay bằng đường nào khác vẫn luôn có áo. Migration ghi áo mặc định cho mọi đội đang có |
| KT3 | **Áo mặc định, tất định theo đội** (`getDefaultTeamKits`): (1) lấy tên file logo (`/crests/black-bull.svg` → `black-bull`); logo thuộc bảng 20 logo đội mặc định và 6 CLB seed thì dùng bộ màu của logo đó, không phụ thuộc tên đội; (2) logo khác (cờ quốc gia của đối thủ du đấu / story, logo lạ, không có logo): băm tên đội (FNV-1a trên tên đã bỏ dấu, chữ thường, chỉ giữ chữ cái và chữ số) rồi chọn 1 trong **24 bộ áo mẫu**, nên hai đội trùng tên có cùng áo và mọi người chơi gặp cùng một đối thủ với cùng màu áo; (3) áo sân khách: bộ trơn đầu tiên trong danh sách ứng viên (trắng, mực, vàng, đỏ, xanh dương; viền bằng màu chính của áo sân nhà) **không trùng màu** với áo sân nhà (KT5); (4) màu số: trắng hoặc mực, màu nào tương phản với màu chính hơn |
| KT4 | **HLV sửa áo đội mình** (`PUT /api/v1/teams/:teamId/kit`, chỉ chủ đội). Server kiểm tra, sai thì từ chối (400) kèm lý do bằng tiếng Việt, không tự sửa âm thầm: `pattern` thuộc 5 kiểu; màu đúng dạng `#RRGGBB`; **màu số tương phản với màu chính ≥ 3,0** (tỉ lệ tương phản WCAG) để số luôn đọc được; với kiểu có hoa văn, **màu phụ cách màu chính ≥ 15** (ΔE) để hoa văn nhìn thấy; **áo sân khách không trùng màu áo sân nhà** (KT5), vì áo sân khách sinh ra để đổi khi trùng màu |
| KT5 | **Trùng màu:** khoảng cách hai màu = ΔE CIE76 trong không gian Lab. Khoảng cách hai bộ áo = khoảng cách **nhỏ nhất** giữa các màu "chính" của chúng (bảng trên). Hai bộ áo **trùng màu khi khoảng cách < 40** (`KIT_BALANCE.clashDistance`). Ví dụ: đỏ–cam 37 (trùng), trắng–xanh da trời 39 (trùng), xanh dương–xanh than 42 (trùng theo KT5b), đỏ–hồng 43 (không) |
| KT5b | **Trùng tông (2026-12-23):** hai màu đậm cùng tông trông như một đội trên chấm cầu thủ nhỏ giữa nền cỏ, dù cách nhau hơn 40 một chút (đỏ sẫm–đỏ 41, xanh dương–xanh than 42; đợt rà bản web thấy đỏ sẫm gặp áo đỏ và áo sọc ngang đỏ ở trận 23 và 25). Hai màu **cùng tông** khi cả hai có độ đậm (chroma LCh) ≥ 25 và sắc độ (hue LCh) lệch nhau ≤ 20°; hai màu cùng tông **trùng khi khoảng cách < 60** (`sameToneDistance`, `sameToneHueDegrees`, `sameToneMinChroma` trong `KIT_BALANCE`). Hai bộ áo trùng khi có **một cặp** màu chính trùng (theo KT5 hoặc KT5b). Màu gần xám (mực, xám, trắng) không có tông nên chỉ xét KT5. Trong 16 màu, luật chỉ thêm đúng hai cặp: đỏ–đỏ sẫm và xanh dương–xanh than. Áp dụng ở mọi chỗ dùng KT5: áo trong trận (KT6), áo thủ môn (KT7), áo khách mặc định (KT3) và kiểm tra khi lưu (KT4); bản sao ở app giữ khớp. Trên DB lúc đổi luật: 31 đội có áo đã lưu, không đội nào có áo nhà và áo khách trùng theo luật mới; trận 23 và 25 giờ đội khách mặc áo sân khách (mực, trắng) |
| KT6 | **Áo mặc trong một trận** (`resolveMatchKits`): đội nhà luôn mặc áo sân nhà. Đội khách mặc áo sân nhà của mình; nếu trùng màu với áo đội nhà thì đổi sang **áo sân khách**; nếu áo sân khách cũng trùng thì mặc **áo thứ ba** tự sinh: kiểu trơn, màu đầu tiên trong (trắng, mực, vàng, đỏ, xanh dương) không trùng với áo đội nhà, viền bằng màu chính của đội khách. Kết quả ghi `variant` = `home` / `away` / `third` |
| KT7 | **Áo thủ môn tự động:** kiểu trơn, màu đầu tiên trong danh sách (vàng chanh, cam, xanh chanh, hồng, xám, đen, tím) cách mọi màu "chính" của các áo cần tránh ≥ 40; không màu nào đạt thì lấy màu xa nhất. Ở màn chỉnh áo, áo cần tránh là 2 bộ áo của chính đội đó. Trong trận, áo cần tránh là 2 bộ áo hai đội đang mặc, và thủ môn đội khách còn phải khác màu thủ môn đội nhà |
| KT8 | **Đưa xuống client một lần mỗi trận:** `GET /api/v1/teams/matches/:matchId/appearance` trả `kit` (áo hai đội và hai thủ môn theo KT6, KT7) và `shirtNumbers` (SN7). Client hỏi một lần khi mở trận (`useMatchAppearance`, giữ suốt trận) rồi ghép theo id cầu thủ; `GET /api/v1/matches/:id` và các khung snapshot qua socket **không đổi**. Endpoint nằm ở module team và chỉ đọc 4 cột của dòng trận (`home_team_id`, `away_team_id`, `home_lineup`, `away_lineup`), không đụng engine. Chưa có dữ liệu (đang tải, lỗi mạng, phần mở đầu dựng sẵn) thì client vẽ như cũ: đội nhà cyan số mực, đội khách mực số trắng |
| KT9 | **Đội mới** (`POST /api/v1/teams`, `POST /api/v1/teams/club/:clubId`, đối thủ sinh tự động của du đấu / story) được ghi áo mặc định KT3 ngay lúc tạo. Đổi spec của đối thủ sinh tự động không ghi đè áo đã có |

**Số áo (`user_players.shirt_number`)**

| Mã | Luật |
|---|---|
| SN1 | **Mỗi cầu thủ một số 1–99, không trùng trong đội.** Cột `user_players.shirt_number` (TINYINT UNSIGNED, NULL được) và chỉ mục duy nhất `UQ_user_players_shirt_number (shirt_number, user_id)` (để `shirt_number` đứng trước nên MySQL giữ nguyên chỉ mục khoá ngoại của `user_id`). Cầu thủ thuộc về người chơi và mỗi người chơi có một đội, nên "trong đội" = trong các cầu thủ của cùng `user_id`. NULL = chưa có số (chỉ còn khi đội có hơn 99 cầu thủ) |
| SN2 | **Số ưa thích theo vị trí** (mã cũ quy về mã mới: AM → CAM, DM → CDM, CF → ST, FB / WB → hậu vệ biên chưa rõ cánh, LCM / RCM → CM…): bảng SN2 |
| SN3 | **Số trống kế tiếp** khi các số ưa thích đã có chủ (hoặc vị trí không có số ưa thích: SS, LM, RM…). **Cầu thủ đá chính** (đang ở đội hình đã lưu / đang ra sân) lấy số trống nhỏ nhất **từ 1**, nên 11 người ra sân mặc 1–11. **Cầu thủ khác** lấy số trống nhỏ nhất **từ 12 đến 99**; hết thì mới lấy số trống từ 1 đến 11; hết cả 99 số thì để NULL |
| SN4 | **Tự gán khi cầu thủ gia nhập** (đội khởi đầu, gacha, điểm danh, thưởng story): `ShirtNumberSubscriber` (TypeORM `afterInsert` của `user_players`) gán số theo SN2–SN3 ngay trong transaction tạo cầu thủ, nên mọi đường tạo cầu thủ qua TypeORM đều có số mà không phải sửa từng nơi. Các lượt gia nhập của cùng một người chơi được xếp hàng lần lượt (quay 10 lần nhận 10 số khác nhau). Gán số **không bao giờ làm hỏng việc nhận cầu thủ**: trùng số do hai request cùng lúc thì thử số kế tiếp (tối đa 3 lần), lỗi khác thì cầu thủ tạm chưa có số và được gán ở lần đọc danh sách kế tiếp (SN5); riêng deadlock (MySQL đã huỷ cả transaction) thì báo lỗi lên như cũ. **Đội mới lập:** sau khi tạo xong đội hình khởi đầu, cả đội được đánh số lại một lần theo SN5 để 11 người đá chính mặc 1–11, dự bị từ 12 (số của cầu thủ đã có từ trước, nếu có, được giữ) |
| SN5 | **Bù số cho cầu thủ chưa có số** (migration cho dữ liệu cũ; và mỗi lần `GET /api/v1/players` thấy còn cầu thủ thiếu số) theo `resolveShirtNumbers`: số đang có và hợp lệ thì giữ nguyên. Cầu thủ ở đội hình đã lưu xét trước, theo thứ tự ô: lượt 1 mỗi người lấy số ưa thích của **vị trí ô** (LB, RB, LW, RW rõ cánh hơn vị trí trên thẻ); lượt 2 những người còn thiếu lấy số trống nhỏ nhất từ 1 (ví dụ đội đá 3 CM: 8, 6, 10). Sau đó các cầu thủ còn lại theo id tăng dần, dùng vị trí chính của thẻ, hết số ưa thích thì từ 12. Ghi số thất bại không làm hỏng việc đọc danh sách: số vẫn hiện và được ghi ở lần đọc sau |
| SN6 | **Đổi số** (`PATCH /api/v1/players/:userPlayerId/shirt-number`, body `{ number }`): chỉ cầu thủ của mình (cầu thủ của người khác: 404), `number` là số nguyên 1–99, sai thì 400 kèm lý do. Số còn trống: nhận luôn. **Số đã có chủ: hai cầu thủ đổi số cho nhau** (không báo lỗi, không lặng lẽ bỏ qua); nếu người xin đổi chưa có số thì người đang giữ số nhận số trống kế tiếp theo vị trí của anh ta. Chạy trong một transaction có khoá dòng (`pessimistic_write`), số của hai người được xoá trước rồi mới ghi số mới để không vướng chỉ mục duy nhất. Trả về số mới và `swappedWith` (ai vừa đổi số, số mới của người đó) để UI nói rõ |
| SN7 | **Số áo trong trận** (`numberMatchLineup`): đội của người chơi dùng số đã lưu của **cả đội** (cả dự bị); ai chưa có số thì nhận số theo SN5 trong các số đội chưa dùng, không ghi xuống DB. **Đối thủ sinh tự động** không có dòng `user_players`: 11 người được đánh số theo vị trí ô như SN5 nên luôn mặc 1–11 (GK 1, RB 2, LB 3, CB 4 và 5, CDM 6, RW 7, CM 8, ST 9, CAM 10, LW 11; vị trí khác nhận số còn trống nhỏ nhất), cùng đội hình thì luôn cùng số |
| SN8 | **Vị trí tiền vệ tấn công viết là CAM** ở mọi nơi; giá trị cũ `AM` được đọc như CAM |

**SN2 – số ưa thích** (xét theo thứ tự, lấy số đầu tiên còn trống):

| Vị trí | Số ưa thích |
|---|---|
| GK | 1 |
| RB (và RWB) | 2, rồi 3 |
| LB (và LWB) | 3, rồi 2 |
| FB / WB (chưa rõ cánh) | 2, rồi 3 |
| CB | 4, rồi 5 |
| CDM | 6 |
| RW | 7, rồi 11 |
| LW | 11, rồi 7 |
| CM | 8 |
| ST (và CF) | 9 |
| CAM | 10 |
| SS, LM, RM và vị trí khác | không có: số trống kế tiếp (SN3) |

Lý do cho "rồi 3", "rồi 11": dữ liệu thẻ ghi hậu vệ biên là `FB` và hầu hết cầu thủ chạy cánh là `RW` (LW là vị trí phụ), nên người thứ hai cùng vị trí nhận số của cánh còn lại thay vì nhảy lên 12.

**API**

| Endpoint | Việc |
|---|---|
| `GET /api/v1/teams/:teamId/kit` | Áo của đội mình: `{ teamId, kits: { home, away }, goalkeeper, defaults: { home, away }, isDefault }` |
| `PUT /api/v1/teams/:teamId/kit` | Lưu `{ home, away }` (KT4), trả về như GET |
| `GET /api/v1/teams/matches/:matchId/appearance` | Áo và số áo của một trận (KT8): `{ matchId, kit: { home, away }, shirtNumbers: { home: { [id]: số }, away: { [id]: số } } }`, mỗi bên của `kit` là `{ variant, shirt, goalkeeper }`. Trận không tồn tại: 404 |
| `GET /api/v1/players` | Mỗi thẻ thêm `shirtNumber` (số hoặc null) |
| `PATCH /api/v1/players/:userPlayerId/shirt-number` | Đổi số (SN6): `{ userPlayerId, shirtNumber, swappedWith: { userPlayerId, name, shirtNumber } \| null }` |

**Giao diện (mobile)**

| Mã | Màn | Hiển thị |
|---|---|---|
| UI1 | Sảnh | Dòng "Áo đấu" (dưới PvP) mở màn `/kit` |
| UI2 | Áo đấu (`/kit`) | Chọn "Sân nhà" / "Sân khách"; áo vẽ lớn có số 10, đổi ngay theo từng lựa chọn (xem trước), kèm áo còn lại và áo thủ môn thu nhỏ; chọn kiểu áo (5 kiểu, mỗi kiểu vẽ bằng chính màu đang chọn), màu chính, màu phụ, màu số từ bảng 16 màu; màu số không đủ tương phản thì bị mờ và không chọn được; đổi màu chính làm màu số hết đọc được thì màu số đổi sang trắng hoặc mực **và màn hình nói rõ việc đó**; lỗi KT4 hiện ngay khi đang chỉnh và khoá nút lưu; nút "Lưu áo đấu" (báo "Đã lưu áo đấu.") và "Về áo mặc định" |
| UI3 | Hồ sơ cầu thủ | Dòng "Số áo" mở bảng số 1–99: số của anh ta nền cyan, số cầu thủ khác đang mặc nền xám; chọn số còn trống thì nút ghi "Nhận số x"; chọn số có chủ thì bảng nói trước "Số x đang là của <B>. Hai cầu thủ sẽ đổi số cho nhau…", nút ghi "Đổi số với <B>" và sau khi lưu báo "Đã đổi số: <A> mặc số x, <B> mặc số y." |
| UI4 | Danh sách cầu thủ, bảng xếp đội hình (ô đang chọn và danh sách bên dưới), màn trước trận | Số áo đứng trước tên; màn trước trận thay cột thứ tự 01–11 bằng số áo |
| UI5 | Trận đấu | Cầu thủ là hình tròn màu áo; áo có hoa văn thì hoa văn nằm ở vành, giữa là miếng màu chính để số đọc được; số áo bằng màu số; viền hình tròn là trắng hoặc mực (màu nào nổi hơn trên áo) để áo xanh lá không chìm vào cỏ; thủ môn mặc áo thủ môn, viền màu áo đội mình. Bảng tỉ số giữ nền cyan / mực và thêm chiếc áo nhỏ của mỗi đội cạnh tên |
| UI6 | Sơ đồ đội hình (`LineupPitch`: bảng xếp đội hình và màn trước trận) | Số áo viết **trong hình tròn của cầu thủ**: một dải mực ở chân hình tròn, chữ số trắng (cùng kiểu số với trận đấu, cỡ 12); mã vị trí dời lên phần cyan phía trên, cỡ chữ giữ nguyên. Cầu thủ chưa có số hiện "–"; ô trống, và cầu thủ đã lưu nhưng chưa tải được thẻ, không hiện số (không bịa số). Số nằm trọn trong hình tròn nên kích thước ô không đổi và không che bảng tên của cầu thủ đứng phía trước ở các sơ đồ đứng sát nhau (3-5-2, 5-4-1 trên máy rộng 360). Trình đọc màn hình đọc thêm "số áo x" |

**Mã nguồn:** server `modules/team/team-kit.util.ts` (kiểu, mặc định, kiểm tra, trùng màu, áo trong trận), `modules/team/match-appearance.util.ts` (KT8), `modules/player/shirt-number.util.ts` (số ưa thích, gán, bù, đổi, đánh số trong trận), `modules/player/shirt-number.subscriber.ts` (SN4), các hàm mới trong `team.service.ts` / `team.repository.ts` / `team.controller.ts` và `player.service.ts` / `player.repository.ts` / `player.controller.ts`. Mobile: `lib/kit.ts` (bản sao luật KT4, KT5, KT7 để báo lỗi ngay khi chỉnh; test server so khớp hai bản), `hooks/useKit.ts`, `components/KitShirt.tsx`, `components/ShirtNumber.tsx`, `features/club/KitScreen.tsx`, `features/players/ShirtNumberSheet.tsx`, `match/PlayerToken.tsx`, `match/Scoreboard.tsx`. Test: `apps/server/test/kit-shirt-number.test.js`.

**Mục tiêu:** mọi đội luôn có áo; không trận nào hai đội mặc áo trùng màu; không đội nào có hai cầu thủ trùng số; thêm tính năng này không làm đổi kết quả mô phỏng.

### 6.7 Đội hình chính, dự bị và đội trẻ (2026-12-25)

> Yêu cầu: "khi edit đội hình sẽ gồm đội hình chính, dự bị và đội trẻ. giới hạn tổng 1 đội bóng 50 cầu thủ". Luật thuần: server `team/squad-groups.ts`, app `lib/squadGroups.ts`; test `test/squad-groups.test.js`.

| Mã | Luật |
|---|---|
| SG1 | Mỗi cầu thủ thuộc đúng một nhóm: **đội hình chính** (11 ô), **dự bị** (tối đa 7, bằng `benchSize` của trận), **đội trẻ** (tất cả người còn lại, không lưu riêng). Tổng ba nhóm tối đa **50** |
| SG2 | Dự bị lưu ở `teams.bench_player_ids` (JSON, migration `1788787200000-AddTeamBenchPlayers`). NULL = HLV chưa lưu lần nào: server tự chọn theo 7.9 GD3, app hiện sẵn đúng cách chọn đó. Từ lần lưu đầu tiên, cầu thủ mới về vào đội trẻ |
| SG3 | `POST /api/v1/tactics` nhận thêm `bench: userPlayerId[]` (không gửi thì giữ nguyên). Từ chối cả lần lưu khi: quá 7 người, trùng, không thuộc đội, đang đá chính, hoặc trùng danh tính (6.5) với người trong đội hình chính / dự bị |
| SG4 | Lúc tạo trận, ghế lấy từ danh sách đã lưu, bỏ qua người đã rời đội, đang đá chính hoặc trùng danh tính; không tự điền thêm. Đội trẻ không vào sân thay người được |
| SG5 | Đủ 50 người: gacha bị từ chối và không trừ tiền; quà điểm danh là cầu thủ chưa có thì bị từ chối, quà vẫn còn để nhận sau. **Ngoại lệ:** cầu thủ thưởng của Story chỉ trao một lần nên vẫn vào đội, kể cả khi vượt 50 |
| SG6 | "Hàng chờ" của 6.5 S2 nay là một phần của đội trẻ: phiên bản thứ hai hiện mờ, ghi "Đã chọn A" |
| SG7 | EXP không đổi: đội trẻ vẫn nhận EXP dự bị như trước, trừ phiên bản trùng (6.5 S5) |
| SG8 | App: cầu thủ dự bị / đội trẻ vào thay một người đá chính thì người bị thay lấy đúng ghế vừa trống, hết ghế thì xuống đội trẻ. Mũi tên lên / xuống ở mỗi dòng chuyển nhóm. "Tự xếp" xếp cả dự bị |

---

## 7. Chiến thuật HLV & can thiệp trong trận

### 7.1 Chín tham số chiến thuật

| Trường | Nhãn UI | Giá trị | Mặc định |
|---|---|---|---|
| `mentality` | Nhịp độ | park_the_bus "Xe buýt", ultra_defensive, defensive, balanced, attacking, ultra_attacking, high_line "Dâng cao" | balanced |
| `defensiveWidth` | Phòng thủ / Rộng | 1–10 | 5 |
| `defensiveDepth` | Độ sâu | 1–10 | 5 |
| `buildUpPlay` | Xây dựng lối chơi | long_ball, short_passing, balanced, counter_attack | balanced |
| `chanceCreation` | Tạo cơ hội | như trên | balanced |
| `attackingWidth` | Tấn công / Rộng | 1–10 | 5 |
| `playersInBox` | Cầu thủ trong vòng cấm | 1–10 | 5 |
| `corners` | Đá phạt góc | 1–5 | 3 |
| `freeKicks` | Đá phạt | 1–5 | 3 |

`normalizeTeamTactics` làm tròn và clamp các giá trị; trường thiếu thì lấy giá trị hiện tại của đội.

### 7.2 Quy đổi thành số cho engine

**Hệ số mentality (M):** park_the_bus −1 · ultra_defensive −0.72 · defensive −0.38 · balanced 0 · attacking 0.38 · ultra_attacking 0.72 · high_line 0.9.

**Profile lối chơi:**

| Lối chơi | directness | tempo | compactness | risk | shooting | dribbling |
|---|---|---|---|---|---|---|
| long_ball | 1 | 0.68 | 0.24 | 0.64 | 0.58 | 0.28 |
| short_passing | 0.08 | 0.42 | 0.92 | 0.24 | 0.34 | 0.52 |
| balanced | 0.5 | 0.5 | 0.5 | 0.5 | 0.5 | 0.5 |
| counter_attack | 0.9 | 1 | 0.36 | 0.78 | 0.72 | 0.7 |

**Chiến thuật tấn công** (`getSimulationTeamAttackingTactics`). Mọi giá trị clamp 0–1. Ký hiệu: W = attackingWidth/9 (chuẩn hoá), B = playersInBox (chuẩn hoá), bu = profile buildUp, cc = profile chanceCreation, pass/shot/pressure = tỉ lệ legacy/100.

```
risk             = 0.38 + 0.26M + 0.20·cc.risk + 0.12B + 0.08·shot
tempo            = 0.40 + 0.18M + 0.28·bu.tempo + 0.08·pressure
directness       = 0.32 + 0.38·bu.directness + 0.20·cc.directness + 0.10·(1−pass)
compactness      = 0.74 − 0.40W + 0.22·bu.compactness + 0.08·pass
shootingPriority = 0.32 + 0.28·cc.shooting + 0.18B + 0.16M + 0.08·shot
dribbleFrequency = 0.34 + 0.30·cc.dribbling + 0.12M + 0.08·(1−pass)
carryDirectness  = 0.34 + 0.30·bu.directness + 0.24·cc.directness + 0.12M
riskTolerance    = 0.36 + 0.30M + 0.22·cc.risk + 0.08B
cornerCommitment = (corners−1)/4 ; freeKickCommitment = (freeKicks−1)/4
```

**Chiến thuật phòng ngự** (`getSimulationTeamDefensiveTactics`). D = độ sâu chuẩn hoá, Wd = độ rộng phòng ngự chuẩn hoá, HL = 1 nếu high_line, CA = 1 nếu buildUp là counter_attack.

```
defensiveLine     = 0.14 + 0.65D + 0.12M + 0.20HL
pressingIntensity = 0.22 + 0.48D + 0.22M + 0.12HL
compactness       = 0.84 − 0.46Wd − 0.06M
markingStyle      = man nếu D ≥ 0.75 · zonal nếu D ≤ 0.3 · còn lại hybrid
riskTolerance     = 0.26 + 0.38D + 0.28M + 0.08HL
counterPress      = 0.20 + 0.42D + 0.28M − 0.18CA
```

**Tỉ lệ legacy** (lưu ở bảng `teams`):
- passRatio: long 34, short 72, balanced 50, counter 38.
- shotRatio = `chanceAttack + 18·(idx−3)/3 + 3·(box−5)`, với chanceAttack: long 58, short 44, balanced 50, counter 64.
- pressure = `18 + 7·depth + 13·(idx−3)/3 + (high_line ? 10 : 0)`.

### 7.3 Chiến thuật tác động vào đâu

| Tham số | Tác động |
|---|---|
| risk / riskTolerance | Ngưỡng rủi ro bị cắt bóng chấp nhận được, mức độ mạo hiểm khi rê, ngưỡng tắc |
| tempo | Điểm giữ bóng/chờ, chuyền một chạm, thời điểm nhả bóng cho người chạy chỗ |
| directness | Giá trị chuyền tiến/xuyên tuyến, chuyền vượt tuyến từ hàng thủ, số người chạy sâu (+1), số runner (2 khi ≥ 0.68) |
| compactness (tấn công) | Điểm giữ bóng. FB **overlap khi < 0.62**, ngược lại underlap. Độ sâu của người hỗ trợ (8–15) |
| shootingPriority | Cộng `+8·x` vào điểm sút |
| dribbleFrequency, carryDirectness | Điểm và quãng dẫn/rê bóng |
| defensiveLine | Hàng thủ cách khung thành **17–34 đơn vị** |
| pressingIntensity | Bán kính áp sát (14 + 7·p + …), bật áp sát gắt (thêm người áp sát thứ 2), chọn phase PRESS hay BLOCK |
| compactness (phòng ngự) | Mức dồn về phía bóng và thu hẹp vào trung lộ |
| markingStyle | Ngưỡng kèm người: man 0.2 / hybrid 0.34 / zonal 0.58 |
| counterPress | Phản pressing chỉ "an toàn" khi ≥ 0.48 |
| corner/freeKickCommitment | Số người dâng lên khi đá phạt: `round(2 + c·5)` |
| attackingWidth | Ngoài compactness, dời vị trí ngang của W và FB khi đội có bóng (mục 7.6, plan 2.6) |
| playersInBox | Ngoài risk / shootingPriority, quyết định số người giữ vị trí trong vòng cấm và số người lao vào vòng cấm khi tạt hoặc cut-back (mục 7.6, 10.3) |

### 7.4 Đổi chiến thuật trong trận

1. Mở drawer "Điều chỉnh trong trận" (`TacticsControls`) → bấm **"Áp dụng ngay"**.
2. Client gọi REST **`PATCH /api/v1/matches/:matchId/tactics`**. Đây là alias của lệnh `tactics` trong hàng đợi lệnh HLV (plan 2.1). Có thể gửi thẳng `POST /api/v1/matches/:matchId/commands` với `{type: "tactics", payload}` hoặc socket `match:command`.
3. Server (`MatchService.submitCommand`):
   1. Kiểm tra trận đang IN_PROGRESS, user sở hữu một trong hai đội, loại lệnh và payload hợp lệ, giới hạn tần suất (mỗi đội 1 lệnh mỗi loại trong 5 frame). Sai thì từ chối kèm lý do (HTTP 400 / 404 / 429 và socket `match:command_rejected`).
   2. Lấy runtime lock (đợi tick đang chạy xong).
   3. Chuẩn hoá chiến thuật, đưa lệnh vào `commandQueue` trong Redis runtime, lưu chiến thuật cho đội (bảng `teams`, kèm tỉ lệ legacy). Báo `match:command_accepted`.
4. Tick kế tiếp (`getNextTick`) rút lệnh đến hạn, đóng dấu `frameId` là frame đang sinh và chạy `applyTeamTacticsToLineup`: chỉ thay `teamTactics` và `defensiveTactics` của từng cầu thủ phe đó. **Vị trí, thể lực và charge giữ nguyên.** Lệnh đã áp được ghi vào replay log; socket báo `match:command_applied` trước snapshot của frame đó. Không tua lại. UI hiện "Đã áp dụng từ nhịp mô phỏng kế tiếp."

### 7.5 Match flow: tự điều chỉnh theo tỉ số và thời gian

`resolveMatchFlow` được tính cho từng đội mỗi tick, rồi cộng các delta vào chiến thuật.

| Phase | Điều kiện | Ảnh hưởng chính |
|---|---|---|
| chase_game / all_out_attack | Đang thua. Mức khẩn `u = 0.18 + smoothStep(40,85,phút)·(0.42 + 0.2·cách biệt) (+0.2·smoothStep(30,65) nếu thua ≥ 2)`, nên **luôn ≥ 0.18 ngay từ khi bị dẫn** (Phase 7). all_out khi (phút ≥ 75 và u ≥ 0.6) hoặc (thua ≥ 2 bàn và phút ≥ 62) | risk +0.08+0.2u, tempo +0.06+0.18u, pressing +0.08+0.2u (dâng hàng thủ), shooting +0.04+0.2u, compactness −0.09u, **boxPresence +0.1+0.35u** (thêm người vào vòng cấm), movementTempo 1.02+0.08u, fatigue 1.03+0.18u |
| protect_lead | Đang dẫn, phút ≥ 58 | risk ↓, tempo ↓, compactness ↑, pressing ↓, mệt ↓, boxPresence −0.08 − 0.2·control |
| counter_attack | Vừa đoạt bóng (≤ 7 tick) và bóng đã tiến ≥ 0.42 | Tăng tốc phản công (movementTempo tối đa +0.064) |
| Hoà muộn | Phút ≥ 80 và đang hoà | Đẩy cao nhẹ |
| balanced | Còn lại | Không đổi |

- Phía phòng ngự: line += pressing·0.42, pressing += pressing, counterPress += pressing·0.82, riskTolerance += risk·0.72.
- `boxPresenceDelta` được cộng vào `playersInBox`, từ đó quyết định số người tấn công vòng cấm (mục 10).
- Thiếu người (thẻ đỏ) thì chồng thêm điều chỉnh `playerDeficit` (mục 16.2).

### 7.6 Độ rộng tấn công và số người vào vòng cấm (plan 2.6, `match-tactics-shape.util.ts`)

**Độ rộng tấn công (`attackingWidth`):**
- Áp cho W và FB của đội đang có bóng khi họ đang giữ đội hình hoặc di chuyển dọc hành lang của mình: HOLD_POSITION, MOVE_TO_SPACE, SUPPORT_ATTACK, PASS_SUPPORT, HOLD_WIDTH, OVERLAP, HOLD_DEPTH, RECOVER_SHAPE, DELAY_RUN, STAY_ONSIDE, CURVED_RUN, DROP_SHORT, CHECK_BACK_ONSIDE.
- Không áp cho: người cầm bóng, người nhận, đuổi bóng, bóng chết, chạy vào vòng cấm, chạy chéo / người thứ ba, cắt vào trong (CUT_INSIDE), underlap, và đích đã nằm trong vòng cấm.
- Độ lệch `b` từ −1 (mức 1, hẹp) qua 0 (mức 5) tới +1 (mức 10, rộng), tuyến tính hai đoạn quanh mức 5. **Mức 5 không dời ai**, nên đội để mặc định đá như cũ.
- Đích dời theo trục x ra phía biên (rộng) hoặc vào trung lộ (hẹp): W tối đa 10 đv, FB 8 đv. Đích càng gần trục giữa thì dời càng ít (đủ mức khi cách trục ≥ 12 đv). Không ai bị đẩy sát biên hơn 4 đv. Khi hẹp, vẫn giữ ít nhất một nửa khoảng cách tới trục giữa.
- Đo 6 trận mỗi mức (độ rộng đội khi có bóng ở nửa sân đối phương): mức 1 **55 đv (≈ 37 m)**, mức 5 **63 đv**, mức 10 **70 đv (≈ 47 m)**. FB 20.5 → 31.4 đv tính từ trục giữa, W 23.4 → 29.9.

**Số người vào vòng cấm (`playersInBox`, chuẩn hoá B 0–1):**
- Số người kỳ vọng = 2 + 3B, làm tròn theo xác suất (phần lẻ là xác suất được thêm 1 người): mức 1 → 2, mức 5 → 3,3, mức 10 → 5. Dùng chung cho hai lúc:
  1. **Trước khi tạt** (mục 10.3): số người được giao giữ vị trí trong vòng cấm khi bóng cách vạch vôi ≤ 34 đv. Bốc thăm một lần mỗi pha có bóng.
  2. **Khi quả tạt hoặc cut-back vừa đi** (frame chuyền): bóng đã rời chân nên việt vị đã được xét. Những người được chọn **chạy nước rút vào vị trí, không bị kéo về vạch việt vị** (`afterRelease`). Người nhận chạy tới điểm rơi và tính là một người trong vòng cấm nếu điểm rơi trong vòng cấm; vị trí gần điểm rơi (≤ 6 đv) là của người nhận.
- Ai được chọn: bốc thăm có trọng số không hoàn lại. Trọng số theo vai trò ST 1, AM 0.8, W 0.75 (+0.1 nếu ở cánh xa), CM 0.35, DM 0.12, FB 0.08 (chỉ sau quả tạt). Nhân với khả năng kịp tới: đứng cách vòng cấm ≤ 6 đv thì đủ, xa hơn giảm dần, từ 18 đv trở lên thì không được chọn (bóng chỉ bay khoảng 1 giây).
- Vị trí: cột gần (6.5 đv), cột xa (7.5), chấm phạt đền (11), rìa vòng cấm (15), giữa vòng 5m50 (4.5). Mỗi vai trò có thứ tự ưu tiên riêng; DM chỉ đứng rìa vòng cấm. Mỗi người lệch ngẫu nhiên tối đa 1.5 đv quanh vị trí, nhưng luôn nằm trong vòng cấm.
- **Đo được:** cùng một tình huống tạt, mức 10 có thêm khoảng 0,9 người lao vào vòng cấm so với mức 1. Nhưng số người **đã ở trong** vòng cấm lúc bóng tới gần như không đổi: trong khoảng 1 giây bóng bay chỉ ai đứng sát vòng cấm mới kịp vào, mà trước quả tạt người tấn công phải đứng ngang vạch việt vị, khi bóng còn ở xa thường cách khung thành ~20 đv (ngoài vòng cấm 15.7 đv). Xem 24.1-11.

### 7.7 Lối chơi HLV (`playStyle`, 2026-12-21)

> Yêu cầu: "có 6 style huấn luyện viên và 5 như trên ảnh và thêm overload". Overload: "dồn quân số về phía có bóng để tạo lợi thế quân số, ban bật ngắn và pressing tầm cao".

| Giá trị | Nhãn UI | Đặc trưng | Điểm mạnh | Điểm yếu |
|---|---|---|---|---|
| `possession_game` | Kiểm soát bóng · Possession Game | Cự ly đội hình chặt, cầu thủ chủ động di chuyển nhận bóng ngắn | Dễ áp đặt thế trận, ít mất bóng oan, hợp phối hợp nhỏ | Khó xuyên phá khối lùi sâu, chuyển trạng thái hơi chậm |
| `quick_counter` | Phản công nhanh · Quick Counter | Dâng cao, pressing cường độ cao ngay khi mất bóng, lao lên rất nhanh | Chuyển trạng thái cực gắt, trừng phạt sai lầm đối thủ | Hở sau lưng hậu vệ nếu pressing hỏng hoặc bị phá bẫy việt vị |
| `long_ball_counter` | Phản công bóng dài · Long Ball Counter | Khối phòng ngự lùi sâu giữ cự ly, đoạt bóng là đánh thẳng vào khoảng trống | Thủ chắc trước sức ép liên tục, dễ tung đường chuyền dài cho tiền đạo tốc độ | Ít chủ động cầm bóng áp đặt ở giữa sân |
| `out_wide` | Tấn công biên · Out Wide | Kéo giãn biên, chồng cánh, tạt / đột phá từ hai hành lang | Dễ mở khoá trung lộ, tận dụng cầu thủ chạy cánh và hậu vệ biên | Dễ bị bẻ gãy nếu đối thủ khoá chặt biên và phản trực diện |
| `long_ball` | Bóng dài · Long Ball | Phát triển bóng trực tiếp lên tuyến trên thay vì đan lát | Bỏ qua vùng pressing giữa sân, đơn giản hoá thoát pressing | Tỉ lệ giữ bóng thấp, phụ thuộc khả năng tranh chấp / đón bóng của tiền đạo |
| `overload` | Dồn quân · Overload | Dồn quân về phía có bóng, ban bật ngắn, pressing tầm cao | Tạo lợi thế quân số cục bộ, đoạt lại bóng ngay ở phía có bóng | Phía xa bị bỏ trống: một đường chuyển cánh nhanh là lọt; cự ly hẹp nên dễ bị kẹp |

| ID | Luật |
|---|---|
| PS1 | **Trường mới `playStyle`** (bảng `teams.play_style`, VARCHAR NULL được, migration `1788268800000-AddTeamPlayStyle`). HLV chọn ở trang Chiến thuật và đổi được trong trận (lệnh `tactics` của 7.4). **NULL = chưa chọn: đội đá đúng như trước** (dùng `buildUpPlay` / `chanceCreation`), nên đội cũ, đội mô phỏng và baseline không đổi cho tới khi HLV chọn |
| PS2 | **Chuẩn hoá:** không gửi trường thì giữ giá trị đang có; `null`, `""` hoặc `"none"` thì bỏ chọn (NULL); giá trị lạ thì giữ giá trị đang có |
| PS3 | **Lối chơi thay hai ô "Xây dựng lối chơi" / "Tạo cơ hội":** khi đã chọn, profile buildUp và chanceCreation của 7.2 lấy từ lối chơi (bảng PS4). Các thanh trượt còn lại (nhịp độ, độ sâu, độ rộng, số người vào vòng cấm, phạt góc, đá phạt) vẫn là tinh chỉnh **cộng lên trên**: lối chơi chỉ thêm độ lệch, không khoá thanh trượt nào |
| PS4 | **Profile và độ lệch** (bảng dưới): cộng vào công thức 7.2 sau khi tính từ thanh trượt, rồi clamp 0–1 |
| PS5 | **Mọi tác động là trọng số / xác suất, chỉ số cầu thủ quyết định độ chuẩn** (luật chung): lối chơi cộng điểm cho một phương án (thang 0–100 của mục 26), vẫn có nhiễu ngẫu nhiên nên không phương án nào bị ép hay bị cấm; việc thực hiện (chuyền tới, tạt trúng, không chiến, đua bóng) vẫn do các mô hình cũ theo chỉ số. Điểm cộng còn nhân với "độ hợp" của cầu thủ (Q ở PS7) |
| PS6 | **Cửa sổ vừa đoạt bóng** = `possessionTicks ≤ 7` (như `isTransition`). **Đoạt bóng cao** = lúc đó bóng ở nửa sân đối phương; **đoạt bóng sâu** = bóng ở nửa sân nhà |
| PS7 | **Điểm cộng cho phương án** (`scoreTeamRules`, mã trong `buildUpCodes`): bảng PS7 |
| PS8 | **Vị trí khi có bóng** (người không bóng đang giữ đội hình, cùng điều kiện với độ rộng tấn công 7.6: không áp cho người chạy chỗ, người nhận, người chạy vào vòng cấm): bảng PS8 |
| PS9 | **Phòng ngự** chỉ qua độ lệch của PS4 (hàng thủ, pressing, phản pressing, độ dồn về phía bóng). AI phòng ngự có sẵn làm phần còn lại, nên điểm yếu (Quick Counter hở sau lưng, Overload hở phía xa) tự hiện ra |
| PS10 | **Đội mới** (`POST /api/v1/teams`, phần lập CLB) nhận lối chơi mặc định PS12. Đội tạo trước đó giữ NULL |
| PS11 | **Đo:** `npm run sim:batch -- --styles a,b` (đội nhà a, đội khách b; `none` = chưa chọn; `mix` = chia đều 6 lối chơi), `--style-matrix N` (mỗi cặp lối chơi gặp nhau N trận mỗi sân, hai đội cùng sức mạnh). Báo cáo có chỉ số đặc trưng theo lối chơi và ma trận thắng. Mục tiêu: mỗi lối chơi nhận ra được ở chỉ số đặc trưng của nó; mọi cặp 35–65 % (hoà chia đôi); batch không chọn lối chơi giống hệt baseline (hash) |
| PS13 | **Đối thủ sinh tự động** có lối chơi theo seed (1.7 T8); đội trùm nghiêng về Kiểm soát bóng / Tấn công biên / Dồn quân |
| PS12 | **Mặc định cho đội mới: `possession_game`** (`NEW_TEAM_PLAY_STYLE`). Lý do: cùng Long Ball có điểm cao nhất trong ma trận (0,538), giữ bóng nhiều nhất và chuyền an toàn nhất (0,54 / 87 %), nên HLV mới xem trận dễ hiểu; đổi lối chơi chỉ một cú bấm ở trang Chiến thuật |

**PS4 – profile (buildUp / chanceCreation) và độ lệch** (tấn công: width, playersInBox; phòng ngự: defensiveLine, pressingIntensity, counterPress, compactness). Hệ số chuyền legacy `pass` của 7.2 cũng lấy theo lối chơi (cột "pass"):

| Lối chơi | buildUp: directness / tempo / compactness / risk / shooting / dribbling | chanceCreation (cùng thứ tự) | pass | Tấn công Δ | Phòng ngự Δ |
|---|---|---|---|---|---|
| possession_game | 0.08 / 0.40 / 0.92 / 0.22 / 0.34 / 0.50 | 0.20 / 0.45 / 0.85 / 0.30 / 0.38 / 0.52 | 72 | width −0.04 | line +0.06, press +0.04, counterPress +0.12, compact +0.04 |
| quick_counter | 0.85 / 1.00 / 0.40 / 0.72 / 0.70 / 0.66 | 0.90 / 1.00 / 0.36 / 0.78 / 0.72 / 0.70 | 40 | box +0.08 | line +0.32, press +0.30, counterPress +0.35, compact +0.04 |
| long_ball_counter | 0.95 / 0.80 / 0.30 / 0.60 / 0.66 / 0.50 | 0.92 / 0.90 / 0.30 / 0.66 / 0.70 / 0.56 | 34 | — | line −0.24, press −0.14, counterPress −0.24, compact +0.22 |
| out_wide | 0.45 / 0.55 / 0.30 / 0.45 / 0.42 / 0.60 | 0.50 / 0.60 / 0.25 / 0.50 / 0.40 / 0.62 | 50 | width +0.45, box +0.20 | compact −0.06 |
| long_ball | 1.00 / 0.68 / 0.24 / 0.64 / 0.58 / 0.28 | 0.90 / 0.66 / 0.30 / 0.60 / 0.60 / 0.32 | 30 | width +0.06, box +0.12 | line −0.04, press −0.04, counterPress −0.08 |
| overload | 0.30 / 0.62 / 0.98 / 0.42 / 0.46 / 0.56 | 0.32 / 0.66 / 0.95 / 0.50 / 0.50 / 0.58 | 62 | width −0.24, box +0.04 | line +0.10, press +0.26, counterPress +0.28, compact +0.22 |

Khi có lối chơi, phần giảm counterPress của `counter_attack` (7.2, −0.18·CA) không áp nữa: ô chọn đó đã được lối chơi thay.

**PS7 – điểm cộng cho phương án.** Q(chỉ số) = clamp((giá trị − 55) / 40, 0, 1) (55 → 0, 95 → 1). "Chuyền bổng" = long / lob / switch (không tính tạt); "về phía trước" = tiến ≥ 8 m. Mỗi phương án nhận nhiều nhất một mã lối chơi, cộng thêm vào các luật mục 26 của nó.

| Mã | Lối chơi | Khi nào | Điểm |
|---|---|---|---|
| PG1 | Possession | Chuyền sệt ≤ 22 m, khả năng tới ≥ 0,7, người nhận không bị kèm sát (≥ 3 đv) | +(4 + 5 × Q(lowPass 0,6 + vision 0,4) của người chuyền) |
| PG2 | Possession | Chuyền giữ bóng (tiến ≤ 2 m, không bổng), khả năng tới ≥ 0,8, khi bị áp sát (≥ 0,3) | +6 |
| PG3 | Possession | Chuyền về phía trước khả năng tới < 0,55 mà không tạo cơ hội (expectedChanceXg < 0,08) | −8 × (1 − khả năng tới) |
| PG4 | Possession | Chuyền bổng ≥ 28 m | −7 |
| QC1 | Quick Counter | Cửa sổ vừa đoạt bóng: chuyền về phía trước, hoặc dẫn bóng tiến lên | đoạt bóng cao: +(5 + 6 × Q(speed 0,5 + acceleration 0,5) của người nhận / người dẫn); đoạt bóng sâu: một nửa |
| LC1 | Long Ball Counter | Cửa sổ vừa đoạt bóng sâu: chuyền bổng / lob / chọc khe tiến ≥ 18 m tới ST / W / CAM có khoảng trống (≥ 5 đv) hoặc đang chạy chỗ | +(4 + 6 × Q(tốc độ người nhận)) × (0,5 + 0,5 × Q(loftedPass 0,6 + vision 0,4 của người chuyền)) |
| OW1 | Out Wide | Ngoài 1/3 sân nhà: chuyền ra biên (điểm nhận cách trục ≥ 24 đv) | +(4 + 4 × Q(dribbling 0,5 + speed 0,5) của người nhận) |
| OW2 | Out Wide | Tạt từ biên (người tạt cách trục ≥ 18 đv) | +(8 + 6 × Q(loftedPass người tạt)) × (0,6 + 0,4 × Q(heading tốt nhất trong vòng cấm)) |
| OW3 | Out Wide | 1/3 cuối: chuyền sệt vào trung lộ (cách trục < 12 đv) mà không tạo cơ hội | −2 |
| LB1 | Long Ball | Ngoài 1/3 cuối: chuyền bổng hoặc chọc khe dài ≥ 28 m, tiến ≥ 20 m, tới ST / W / CAM | +(12 + 10 × Q(heading 0,45 + jumping 0,35 + balance 0,2) của người nhận) × (0,6 + 0,4 × Q(loftedPass người chuyền)) |
| LB2 | Long Ball | 1/3 sân nhà: chuyền sệt ≤ 22 m cho GK / CB / FB / DM / CM (đan lát ở tuyến dưới) | −5, bị áp sát (≥ 0,25) −8 |
| OV1 | Overload | Chuyền sệt ≤ 16 m cho người cùng phía (lệch ngang ≤ 14 đv) | +(2 + 3 × Q(lowPass 0,6 + vision 0,4)); bật tường (one_two) thêm +2 |
| OV2 | Overload | "Dồn để cô lập": ≥ 4 đồng đội trong 22 đv quanh người cầm bóng, chuyền sang tiền đạo cánh phía xa có khoảng trống (≥ 6 đv) | +(5 + 5 × Q(dribbling 0,5 + speed 0,5) của người nhận) × (0,6 + 0,4 × Q(loftedPass 0,6 + vision 0,4 của người chuyền)) |

**PS7b – cổng chuyền thẳng của mục 26** (GK / CB / FB chuyền vượt ≥ 2 tuyến, phạt `directPassPenalty`, bị loại nếu không hơn đường chuyền ngắn tốt nhất 10 điểm; phạt U8 cho bóng dài). Lối chơi bóng dài **nới cổng**, không bỏ cổng:

| Lối chơi | Khi nào | Phạt chuyền thẳng | Ngưỡng hơn đường ngắn | Phạt U8 |
|---|---|---|---|---|
| long_ball | luôn | × 0,15 | 10 − 24 = −14 | × 0,2 |
| long_ball_counter | cửa sổ vừa đoạt bóng sâu | × 0,4 | 10 − 14 = −4 | × 0,4 |

**PS8 – vị trí khi có bóng** (A = Q(attackAwareness): cầu thủ đọc trận tốt làm đủ hơn):

| Lối chơi | Ai | Dời đích |
|---|---|---|
| overload | Mọi người không bóng trừ GK / CB; tiền đạo cánh phía xa **đứng yên** (người nhận của OV2) | Theo trục ngang về phía bóng (0,5 + 0,2 A) × (khoảng lệch − 8 đv), chỉ khi đích lệch bóng > 8 đv |
| possession_game | Mọi người không bóng trừ GK / CB, đích cách bóng > 22 đv | Kéo về phía bóng (0,25 + 0,15 A) × (khoảng cách − 22) |
| long_ball | CM / CAM / W khi bóng ở nửa sân nhà | Lên phía trước (4 + 3 A) đv, không vượt tiền đạo cao nhất (giữ cách 3 đv) |

**Đo được** (2026-12-21, trận 4 phút, `--workers 2`).

`npm run sim:batch -- --style-matrix 10 --no-compare`: 360 trận, mỗi cặp lối chơi 20 trận (10 mỗi sân), hai đội cùng sức mạnh, chiến thuật mặc định. Chỉ số / đội / trận; **đậm** = chỉ số đặc trưng của lối chơi đó (cao hoặc thấp nhất trong 6):

| Lối chơi | Điểm | Bàn / thủng | Giữ bóng | Chuyền thành công | Bóng dài | Tạt | Hàng thủ khi đối thủ ở nửa sân họ (m) | Đoạt bóng cao | Đoạt → sút (lần / giây trận) | Người phía bóng | Độ rộng (m) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| possession_game | 0,550 | 1,03 / 0,94 | **0,540** | **0,867** | 0,117 | 1,87 | 39,1 | 3,79 | 3,50 / **165,9 (chậm nhất)** | 6,06 | 10,3 |
| quick_counter | 0,475 | 0,98 / 0,97 | 0,485 | 0,801 | 0,217 | 2,34 | **41,4** | **4,50** | **4,19** / 149,4 | 5,92 | 10,9 |
| long_ball_counter | 0,467 | 0,94 / 1,08 | 0,483 | 0,799 | 0,244 | 2,11 | **35,9** | 3,94 | 3,83 / **142,6** | 5,92 | 10,7 |
| out_wide | 0,508 | 0,96 / 0,88 | 0,511 | 0,815 | 0,220 | **2,44** | 39,1 | 4,23 | 3,48 / 149,2 | 5,92 | **11,9** |
| long_ball | 0,496 | 0,92 / 1,00 | **0,478** | **0,771** | **0,289** | 2,18 | 37,9 | 4,15 | 3,59 / 143,3 | 5,85 | 11,0 |
| overload | 0,504 | 0,93 / 0,89 | 0,503 | 0,847 | 0,151 | **1,58** | 39,3 | 3,98 | 3,82 / 157,2 | **6,28** | **9,9** |

Để so, đội không chọn lối chơi (`--styles mix,none`, 120 trận, đối thủ của 6 lối chơi, sức mạnh và chiến thuật như batch thường): giữ bóng 0,50, chuyền 0,825, bóng dài 0,21, tạt 2,2, hàng thủ (mọi lúc) 31,9 m, người phía bóng 5,9, rộng 11,2 m.

Ma trận (điểm của hàng gặp cột, thắng 1, hoà 0,5): mọi cặp nằm trong 0,35–0,65.

| | possession | quick counter | lb counter | out wide | long ball | overload |
|---|---|---|---|---|---|---|
| possession_game | – | 0,600 | 0,500 | 0,625 | 0,500 | 0,575 |
| quick_counter | 0,400 | – | 0,525 | 0,475 | 0,450 | 0,500 |
| long_ball_counter | 0,500 | 0,475 | – | 0,525 | 0,350 | 0,450 |
| out_wide | 0,375 | 0,525 | 0,475 | – | 0,575 | 0,600 |
| long_ball | 0,500 | 0,550 | 0,650 | 0,425 | – | 0,350 |
| overload | 0,425 | 0,500 | 0,550 | 0,400 | 0,650 | – |

Điểm yếu thấy trong số liệu: Quick Counter thua Long Ball (0,45: bóng dài vượt qua pressing) và Possession (0,40); Long Ball Counter thua Long Ball (0,35); Overload thua Out Wide (0,40: bị kéo giãn biên) và Possession; Out Wide thua Possession (0,375). Chưa thấy trong kết quả: Possession gặp Long Ball Counter vẫn 0,50 (điểm yếu "khó xuyên phá khối lùi sâu"), Long Ball Counter gặp Quick Counter 0,475 (hàng thủ cao của Quick Counter chưa bị trừng phạt). Mỗi ô là 20 trận nên sai số khoảng ±0,11.

Batch thường (200 trận, seed 20261216, sức mạnh lệch nhau, nửa số trận chiến thuật ngẫu nhiên):

| Lệnh | Bàn / trận | Cú sút / đội | Chuyền | Hoà | Thẻ đỏ | Ghi chú |
|---|---|---|---|---|---|---|
| `npm run sim:batch` (không lối chơi) | 2,040 | 4,74 | 0,820 | 0,295 | 0,040 | **Hash mọi trận giống hệt baseline** (PS1) |
| `npm run sim:batch -- --styles mix,mix` | 2,090 | 4,80 | 0,820 | 0,320 | 0,075 | Không thấp hơn hôm nay; lệch > 15 %: thẻ đỏ 0,04 → 0,075 (8 → 15 thẻ / 200 trận, đội pressing cao), khoảng cách sút FB 20,8 → 14,7 m (ít cú sút) |

Trong batch thường Overload thấp nhất (0,425 điểm, 67 trận; ma trận cùng sức mạnh 0,504). Chưa tìm nguyên nhân, cần theo dõi khi có nhiều trận hơn.

**Kết quả đo (2026-12-22): ma trận 7 × 7 trên đội hình của batch thường.** Chỉ đo, không sửa gì; các trận chạy trong hai ngày 2026-12-22 và 2026-12-23. Engine được đo là bản chụp commit `338860e`: 48/48 trận "không lối chơi gặp không lối chơi" có hash khung cuối giống hệt baseline (`sim-baseline.json`, ghi 2026-12-22 ở `932aa08`), và 112/112 trận thử trên `91aa0b9` có hash khung cuối giống hệt bản chụp. Đây là số liệu **trước** đợt cân bằng của mục 30.

Cách đo: 7 mục (none = đội không chọn lối chơi, và 6 lối chơi), 28 ô kể cả 7 ô tự gặp mình. Hai đội hình là của batch thường (`createBatchMatchup`, seed 20261216, chỉ số trận 0–23): sơ đồ xoay vòng, sức mạnh hai đội lệch nhau, chỉ số chẵn dùng chiến thuật mặc định, chỉ số lẻ dùng thanh trượt ngẫu nhiên. Mỗi ô trên mỗi chỉ số trận là một **khối 4 trận**: lối chơi của hàng đặt lên đội X (đá sân nhà, rồi sân khách), sau đó đặt lên đội Y (sân nhà, rồi sân khách); bốn seed dùng chung cho mọi ô, nên giữa hai ô chỉ có `playStyle` khác nhau. Mẫu chính: 24 khối = 96 trận mỗi ô, 2 688 trận, trận 4 phút. Điểm: thắng 1, hoà 0,5. Sai số chuẩn tính trên 24 trung bình khối (bốn trận của một khối dùng chung hai đội hình nên không tính là bốn mẫu độc lập). Đo thêm trên 24 cặp đội hình mới (chỉ số 24–47): 6 ô của Out Wide (576 trận) và 7 ô tự gặp mình (672 trận). Tổng 3 936 trận, không trận nào dở dang.

Đối chứng (lối chơi tự gặp mình phải ra 0,5, vì "hàng" là đội X ở hai trận và đội Y ở hai trận của mỗi khối): cả 7 ô, 1 344 trận: 0,503 ±0,010 (mẫu chính 0,495 ±0,014; chỉ số mới 0,511 ±0,014). Từng ô, gộp 192 trận: none 0,456 ±0,029, possession 0,523 ±0,026, quick counter 0,536 ±0,028, lb counter 0,487 ±0,031, out wide 0,516 ±0,025, long ball 0,505 ±0,029, overload 0,497 ±0,027; không ô nào lệch quá 2 sai số chuẩn. Riêng trên mẫu chính, quick counter tự gặp mình ra 0,589 ±0,036; trên chỉ số mới là 0,484 ±0,040. Cách đo không nghiêng về phía nào.

Mẫu này thấy được gì: một ô 96 trận có sai số chuẩn khoảng 0,04, nên chỉ thấy được chênh lệch từ khoảng 0,08 trở lên; thành tích chung của một lối chơi (576 trận) thấy được khoảng 0,035–0,04. Với 21 cặp, khoảng 1 ô lệch quá 2 sai số chuẩn là do ngẫu nhiên.

Ma trận (điểm mỗi trận của hàng gặp cột; ± sai số chuẩn; 96 trận mỗi ô; trong ngoặc = tự gặp mình; **đậm** = lệch 0,5 quá 2 sai số chuẩn):

| | none | possession | quick counter | lb counter | out wide | long ball | overload |
|---|---|---|---|---|---|---|---|
| none | (0,443 ±0,045) | 0,505 ±0,043 | 0,484 ±0,035 | 0,500 ±0,051 | 0,573 ±0,038 | 0,484 ±0,033 | 0,516 ±0,037 |
| possession | 0,495 ±0,043 | (0,536 ±0,042) | 0,490 ±0,037 | 0,500 ±0,041 | 0,500 ±0,039 | 0,469 ±0,030 | 0,516 ±0,046 |
| quick counter | 0,516 ±0,035 | 0,510 ±0,037 | (0,589 ±0,036) | 0,526 ±0,046 | 0,526 ±0,051 | 0,536 ±0,039 | 0,500 ±0,039 |
| lb counter | 0,500 ±0,051 | 0,500 ±0,041 | 0,474 ±0,046 | (0,474 ±0,050) | 0,516 ±0,032 | 0,500 ±0,044 | 0,547 ±0,044 |
| out wide | 0,427 ±0,038 | 0,500 ±0,039 | 0,474 ±0,051 | 0,484 ±0,032 | (0,495 ±0,031) | **0,422** ±0,038 | 0,474 ±0,043 |
| long ball | 0,516 ±0,033 | 0,531 ±0,030 | 0,464 ±0,039 | 0,500 ±0,044 | **0,578** ±0,038 | (0,469 ±0,036) | 0,542 ±0,037 |
| overload | 0,484 ±0,037 | 0,484 ±0,046 | 0,500 ±0,039 | 0,453 ±0,044 | 0,526 ±0,043 | 0,458 ±0,037 | (0,458 ±0,039) |

Thành tích chung (gặp sáu mục còn lại, mẫu chính):

| Lối chơi | Trận | Thắng | Hoà | Thua | Điểm / trận ± sai số | Chỉ gặp 5 lối chơi khác | Bàn thắng | Bàn thua |
|---|---|---|---|---|---|---|---|---|
| long ball | 576 | 221 | 159 | 196 | 0,522 ±0,017 | 0,523 ±0,019 | 1,38 | 1,29 |
| quick counter | 576 | 203 | 192 | 181 | 0,519 ±0,018 | 0,520 ±0,021 | 1,39 | 1,23 |
| none | 576 | 217 | 154 | 205 | 0,510 ±0,020 | – | 1,28 | 1,23 |
| lb counter | 576 | 207 | 169 | 200 | 0,506 ±0,016 | 0,507 ±0,018 | 1,33 | 1,27 |
| possession | 576 | 201 | 168 | 207 | 0,495 ±0,017 | 0,495 ±0,017 | 1,15 | 1,23 |
| overload | 576 | 199 | 160 | 217 | 0,484 ±0,013 | 0,484 ±0,015 | 1,19 | 1,30 |
| out wide | 576 | 190 | 154 | 232 | 0,464 ±0,019 | 0,471 ±0,021 | 1,17 | 1,32 |

Ma trận nói gì:

- **Không lối chơi nào áp đảo, không lối chơi nào bị áp đảo.** 21 cặp nằm trong 0,422–0,573, không cặp nào ra ngoài 0,35–0,65 (mục tiêu PS11). Ma trận phẳng về mặt thống kê: độ lệch khỏi 0,5 (trung bình bình phương) là 0,032 trong khi sai số chuẩn trung bình của một ô là 0,040; tổng (độ lệch / sai số)² = 14,3, so với khoảng 21 nếu mọi cặp thật sự ngang nhau (15 cặp lối chơi gặp lối chơi: 9,9 so với 15).
- **Ô duy nhất lệch quá 2 sai số chuẩn không lặp lại trên đội hình mới:** out wide gặp long ball 0,422 ±0,038 (mẫu chính), 0,557 ±0,028 (chỉ số 24–47), gộp 192 trận 0,490 ±0,025.
- **Out Wide là lối chơi duy nhất có dấu hiệu thấp hơn mức ngang bằng, chưa đủ để kết luận:** 0,464 ±0,019 (mẫu chính), 0,489 ±0,011 (chỉ số mới), gộp 1 152 trận 0,476 ±0,011 (thấp hơn 0,5 là 2,2 sai số chuẩn). Gộp 192 trận mỗi ô: none gặp out wide 0,552 ±0,025, quick counter gặp out wide 0,565 ±0,030, possession gặp out wide 0,503 ±0,023, lb counter gặp out wide 0,513 ±0,027, out wide gặp long ball 0,490 ±0,025, out wide gặp overload 0,500 ±0,031.
- **Không lối chơi nào khác đội không chọn lối chơi về kết quả:** none 0,510 ±0,020; trên mẫu chính mọi ô none gặp một lối chơi nằm trong 2 sai số chuẩn quanh 0,5, ô sát ngưỡng nhất là none gặp out wide (0,573 ±0,038; gộp 192 trận 0,552 ±0,025, tức 2,1 sai số chuẩn). Khoảng cách giữa lối chơi cao nhất và thấp nhất là 0,058.
- **Các "điểm yếu" của ma trận 20 trận ở trên không lặp lại:** quick counter gặp long ball 0,536 ±0,039 (trước 0,45), gặp possession 0,510 ±0,037 (trước 0,40); lb counter gặp long ball 0,500 ±0,044 (trước 0,35); overload gặp out wide 0,526 ±0,043, gộp 0,500 ±0,031 (trước 0,40), gặp possession 0,484 ±0,046 (trước 0,425), gặp long ball 0,458 ±0,037 (trước 0,65); out wide gặp possession 0,500 ±0,039 (trước 0,375). Hai lần đo khác điều kiện: ma trận trước dùng hai đội cùng sức mạnh, chiến thuật mặc định, engine của 2026-12-21, sai số ±0,11 mỗi ô.
- Overload "thấp nhất trong batch thường (0,425, 67 trận)" không lặp lại ở mức đó: 0,484 ±0,013. Possession (mặc định của đội mới, PS12) ở đây là 0,495 ±0,017.
- Chiến thuật mặc định so với thanh trượt ngẫu nhiên (12 khối mỗi loại): thứ tự các lối chơi như nhau trong dao động (out wide 0,458 / 0,469, long ball 0,519 / 0,524, possession 0,514 / 0,476, quick counter 0,533 / 0,505).
- Chỉ số batch của mẫu chính, none gặp none (96 trận) → lối chơi gặp lối chơi (2 016 trận): bàn / trận 2,65 → 2,56, cú sút / đội 5,84 → 5,80, chuyền thành công 0,831 → 0,831, lỗi / trận 3,99 → 4,09, tắc bóng / trận 7,66 → 7,52, hoà 0,219 → 0,282, thẻ đỏ / trận 0,063 → 0,060.

Profile khi gặp đội không lối chơi (mỗi đội, mỗi trận; cột none = hai đội của các trận none gặp none; **đậm** = lệch cột none quá 3 sai số chuẩn, hiệu tính theo từng khối: cùng hai đội hình, cùng sân, cùng seed; đo 61 chỉ số × 6 lối chơi, 97 ô lệch quá 3 sai số chuẩn, trong đó khoảng 2 ô là do ngẫu nhiên; bảng dưới là 54 chỉ số chính):

| Chỉ số | none | possession | quick counter | lb counter | out wide | long ball | overload |
|---|---|---|---|---|---|---|---|
| Giữ bóng | 0,500 | **0,532** | **0,479** | 0,490 | 0,510 | **0,481** | 0,496 |
| Đường chuyền (thống kê trận) | 61,8 | **76,6** | **57,5** | 60,5 | 63,6 | **56,4** | **69,9** |
| Chuyền thành công | 0,831 | **0,874** | 0,814 | **0,811** | 0,823 | **0,789** | **0,854** |
| Độ dài đường chuyền (m) | 18,1 | **16,1** | 18,4 | **18,8** | **18,8** | **19,9** | **16,2** |
| Mét tiến lên mỗi đường chuyền | 7,2 | **5,2** | **7,8** | **7,9** | 7,0 | **9,0** | **6,0** |
| Tỉ lệ chuyền ≤ 15 m | 0,430 | **0,501** | 0,439 | 0,413 | 0,400 | **0,383** | **0,525** |
| Tỉ lệ chuyền ≥ 30 m | 0,106 | **0,049** | 0,121 | **0,134** | 0,121 | **0,173** | **0,070** |
| Tỉ lệ quyết định chuyền bổng (long / lob / switch) | 0,160 | **0,077** | 0,172 | **0,177** | **0,187** | **0,213** | **0,109** |
| Chọc khe + lob (quyết định) | 12,58 | **11,39** | 12,32 | **13,78** | 12,26 | 13,58 | 12,94 |
| Bật tường (quyết định) | 9,17 | **12,66** | 8,21 | **7,74** | 9,21 | **6,66** | **12,50** |
| Chuyển cánh (quyết định) | 3,46 | **1,90** | 3,08 | 3,46 | **4,74** | 3,32 | **2,72** |
| Quyết định dẫn bóng + rê | 36,9 | 36,0 | 35,0 | **32,1** | 36,0 | **31,7** | **33,1** |
| Rê qua người (quyết định) | 8,07 | 8,68 | **6,44** | 7,24 | 7,48 | 7,15 | 8,28 |
| Lần đưa bóng vào 1/3 cuối | 11,80 | 11,16 | 12,08 | 12,24 | 11,77 | **13,70** | 10,96 |
| Vào 1/3 cuối ở cánh (x < 19 hoặc > 81) | 0,292 | 0,254 | 0,248 | **0,234** | **0,353** | **0,223** | **0,217** |
| Vào 1/3 cuối ở trung lộ (x 41–59) | 0,289 | 0,286 | 0,320 | **0,345** | **0,236** | 0,328 | 0,282 |
| Điểm vào 1/3 cuối cách trục dọc (m) | 13,9 | 13,3 | **12,8** | **12,3** | **15,3** | **12,5** | 12,8 |
| Vào 1/3 cuối bằng đường chuyền | 0,658 | 0,655 | 0,672 | **0,708** | 0,639 | 0,682 | 0,671 |
| Tạt (quyết định) | 2,07 | 2,14 | 2,13 | 2,11 | **3,04** | 2,09 | **1,43** |
| Tạt đi được (bóng sống) | 1,68 | 1,68 | 1,72 | 1,63 | **2,43** | 1,63 | **1,14** |
| Cú sút | 5,84 | **5,03** | 6,17 | 5,58 | 5,47 | 6,23 | 5,27 |
| Sút trúng đích | 3,51 | 3,09 | 3,71 | 3,48 | 3,21 | 3,83 | 3,18 |
| Khoảng cách sút (m) | 20,8 | 21,2 | 20,8 | 20,9 | 20,7 | 21,0 | 21,3 |
| Tỉ lệ sút ≤ 16,5 m | 0,312 | 0,286 | 0,292 | 0,308 | 0,305 | 0,308 | 0,292 |
| Tỉ lệ sút > 25 m | 0,293 | 0,302 | 0,279 | 0,302 | 0,270 | 0,309 | 0,296 |
| Bàn / cú sút | 0,226 | 0,236 | 0,218 | 0,237 | 0,196 | 0,209 | 0,219 |
| Bàn thắng | 1,32 | 1,19 | 1,34 | 1,32 | 1,07 | 1,30 | 1,16 |
| Bàn thua | 1,32 | 1,28 | 1,21 | 1,27 | 1,25 | 1,42 | 1,23 |
| Hàng thủ cách vạch khung thành (m) | 32,1 | 32,7 | **34,2** | **30,5** | 32,8 | 32,3 | 32,2 |
| Hàng thủ khi đối thủ cầm bóng ở nửa sân họ (m) | 39,3 | 39,9 | **41,7** | **37,2** | 40,3 | 39,4 | **40,4** |
| Khung phòng ngự ở trạng thái phản pressing | 0,012 | **0,032** | **0,037** | **0,003** | 0,014 | **0,007** | **0,041** |
| Khung phòng ngự ở trạng thái lùi về | 0,205 | **0,178** | **0,098** | 0,218 | 0,201 | 0,219 | **0,137** |
| Người áp sát thứ hai / khung phòng ngự | 0,22 | **0,26** | **0,37** | **0,08** | 0,22 | **0,15** | **0,35** |
| Hậu vệ gần bóng nhất (m) | 6,27 | 6,23 | 6,15 | 6,40 | 6,24 | 6,34 | 6,15 |
| Hậu vệ gần bóng nhất, bóng ở nửa sân đối thủ (m) | 6,93 | 6,87 | **6,57** | **7,28** | 6,95 | 7,01 | 6,67 |
| Tỉ lệ khung người cầm bóng bị áp sát trong 4 m | 0,328 | 0,335 | 0,327 | 0,330 | 0,331 | 0,324 | 0,333 |
| PPDA (đường chuyền của đối thủ / một hành động phòng ngự, trong 60 % sân phía họ) | 8,49 | 8,46 | 8,16 | 9,14 | 7,78 | 7,95 | 8,91 |
| Lần đoạt bóng (bóng sống) | 17,44 | 16,35 | 17,45 | 17,89 | 17,18 | 18,26 | 16,73 |
| Điểm đoạt bóng cách vạch khung thành nhà (m) | 31,5 | 30,7 | 32,5 | 30,7 | 31,8 | 32,7 | 30,1 |
| Đoạt bóng ở nửa sân đối thủ | 0,239 | 0,225 | 0,260 | 0,214 | 0,242 | 0,259 | 0,220 |
| Đoạt bóng ở 1/3 sân nhà | 0,542 | 0,556 | 0,525 | 0,579 | 0,538 | 0,535 | 0,579 |
| Mét tiến lên trong 5 giây sau khi đoạt bóng | 22,90 | **21,14** | 24,36 | **25,44** | 23,03 | **25,27** | 22,48 |
| Lần đoạt bóng dẫn tới cú sút | 4,41 | **3,73** | 4,66 | 4,22 | 4,25 | 4,83 | 3,82 |
| Đoạt bóng → sút (giây đồng hồ trận) | 155,3 | 175,3 | 149,0 | 153,8 | 162,1 | 147,3 | 159,1 |
| Cắt đường chuyền | 3,76 | 3,75 | 3,69 | 4,03 | 4,11 | 3,93 | 3,68 |
| Tắc bóng thành công | 3,83 | 3,25 | 3,92 | 4,04 | 4,16 | 4,31 | 3,51 |
| Phạm lỗi | 1,99 | 1,98 | 2,21 | 1,92 | 2,17 | 2,10 | 2,02 |
| Thẻ vàng | 0,42 | 0,50 | 0,51 | 0,54 | 0,59 | 0,49 | 0,43 |
| Thẻ đỏ | 0,031 | 0,042 | 0,083 | 0,042 | 0,021 | 0,052 | 0,031 |
| Việt vị (của mình) | 0,38 | 0,30 | 0,31 | 0,39 | 0,42 | 0,43 | 0,43 |
| Người phía bóng | 5,85 | **6,02** | 5,85 | 5,89 | 5,85 | 5,84 | **6,18** |
| Độ rộng khi có bóng (m) | 11,2 | **10,5** | 11,1 | **11,0** | **11,9** | 11,0 | **10,1** |
| Thể lực cuối trận (trung bình 10 cầu thủ) | 65,8 | 66,0 | **66,1** | 65,8 | 65,7 | 65,7 | 66,0 |
| Thể lực mất đi | 11,3 | 11,0 | **10,9** | 11,3 | 11,4 | 11,4 | 11,1 |

Profile nói gì so với bảng mô tả ở đầu mục (lối chơi | đội không lối chơi của cùng khối; trong ngoặc là hiệu ± sai số chuẩn):

- **Possession Game: đúng mô tả.** Giữ bóng 0,532 | 0,500 (+0,032 ±0,005), 76,6 | 61,8 đường chuyền, chuyền thành công 0,874 | 0,831, đường chuyền dài 16,1 | 18,1 m, bật tường 12,7 | 9,2, chuyền bổng 0,077 | 0,160, chuyển cánh 1,90 | 3,46, độ rộng 10,5 | 11,2 m, người phía bóng 6,02 | 5,85. "Chuyển trạng thái hơi chậm" có thật: tiến 21,1 | 22,9 m trong 5 giây sau khi đoạt bóng, đoạt bóng → sút chậm hơn 22,6 ±7,8 giây đồng hồ trận. Ít cú sút hơn: 5,03 | 5,84 (−0,81 ±0,25); bàn thắng −0,14 ±0,12, trong dao động. "Khó xuyên phá khối lùi sâu" không thấy ở kết quả: gặp lb counter 0,500 ±0,041.
- **Quick Counter: cách bố trí đúng mô tả, tác động lên quả bóng thì chưa đo ra.** Hàng thủ 34,2 | 32,1 m (+2,1 ±0,3), khi đối thủ cầm bóng ở nửa sân họ 41,7 | 39,3 m; khung phản pressing 0,037 | 0,012, khung lùi về 0,098 | 0,205; người áp sát thứ hai 0,37 | 0,22; hậu vệ gần bóng nhất khi bóng ở nửa sân đối thủ 6,57 | 6,93 m. Nhưng đội không đoạt bóng cao hơn hay nhiều hơn: số lần đoạt bóng +0,01 ±0,36, điểm đoạt bóng +1,1 ±0,9 m, tỉ lệ đoạt bóng ở nửa sân đối thủ +0,022 ±0,016, PPDA −0,20 ±0,46, tỉ lệ khung người cầm bóng bị áp sát trong 4 m −0,001 ±0,009. Chuyển trạng thái nhanh đi đúng chiều nhưng nằm trong sai số: +1,38 ±0,76 m trong 5 giây sau khi đoạt bóng, đoạt bóng → sút −6,8 ±4,4 giây, lần đoạt bóng dẫn tới cú sút +0,25 ±0,19; dấu hiệu rõ duy nhất khi tấn công là mét tiến lên mỗi đường chuyền +0,6 ±0,2. Đối thủ của nó đoạt bóng sâu hơn (tỉ lệ đoạt bóng ở 1/3 sân nhà của đối thủ +0,037 ±0,011). Điểm yếu "hở sau lưng hậu vệ" không thấy: chọc khe + lob của đối thủ +0,02 ±0,40, việt vị của đối thủ −0,02 ±0,08, bàn của đối thủ −0,11 ±0,14. Pressing không tốn thêm thể lực: cuối trận 66,1 | 65,8 (+0,3 ±0,1), đối thủ còn 65,5. Thẻ đỏ 0,083 | 0,031 (+0,052 ±0,031, 1,7 sai số chuẩn).
- **Long Ball Counter: khối lùi sâu và những pha đánh thẳng sau khi đoạt bóng đúng mô tả; "thủ chắc" không đo ra.** Hàng thủ 30,5 | 32,1 m (−1,6 ±0,2), 37,2 | 39,3 m khi đối thủ ở nửa sân họ; người áp sát thứ hai 0,08 | 0,22; tiến 25,4 | 22,9 m trong 5 giây sau khi đoạt bóng (+2,51 ±0,79); chọc khe + lob +1,20 ±0,31; chuyền ≥ 30 m 0,134 | 0,106; vào 1/3 cuối qua trung lộ 0,345 | 0,289 và bằng đường chuyền 0,708 | 0,658. Bàn thua −0,05 ±0,16, cú sút của đối thủ −0,06 ±0,24: không thấy lợi về phòng ngự, trong khi đối thủ vào 1/3 cuối nhiều hơn (+0,98 ±0,28 lần). "Ít chủ động cầm bóng" gần như không thấy: giữ bóng −0,010 ±0,006, đường chuyền −1,3 ±0,9.
- **Out Wide: hình dạng và số quả tạt đúng mô tả; chúng không thành cú sút hay bàn thắng.** Độ rộng 11,9 | 11,2 m, vào 1/3 cuối ở cánh 0,353 | 0,292, điểm vào cách trục dọc 15,3 | 13,9 m, chuyển cánh 4,74 | 3,46, quyết định tạt 3,04 | 2,07 (+0,97 ±0,19), tạt đi được 2,43 | 1,68. Cú sút −0,38 ±0,33, bàn thắng −0,25 ±0,12, bàn / cú sút 0,196 | 0,226 (−0,024 ±0,019). "Dễ mở khoá trung lộ" không thấy: vào 1/3 cuối qua trung lộ 0,236 | 0,289, tỉ lệ sút ≤ 16,5 m không đổi (−0,007 ±0,020). Không rê nhiều hơn đội không lối chơi (−0,59 ±0,26). Thẻ vàng +0,18 ±0,08.
- **Long Ball: đúng mô tả.** Đường chuyền dài 19,9 | 18,1 m, chuyền ≥ 30 m 0,173 | 0,106, chuyền bổng 0,213 | 0,160, tiến 9,0 | 7,2 m mỗi đường chuyền, chuyền thành công 0,789 | 0,831, giữ bóng 0,481 | 0,500, 56,4 | 61,8 đường chuyền, vào 1/3 cuối 13,7 | 11,8 lần (+1,90 ±0,30). "Bỏ qua vùng pressing giữa sân" thấy được ở đối thủ: họ đoạt bóng sâu hơn 2,3 ±0,7 m, tỉ lệ đoạt bóng của họ ở nửa sân của đội bóng dài giảm từ 0,239 xuống 0,188. Cú sút +0,39 ±0,22, bàn thắng −0,02 ±0,13.
- **Overload: dồn về phía bóng, đội hình hẹp, ban bật ngắn đúng mô tả; pressing tầm cao không đoạt được bóng ở cao hơn.** Người phía bóng 6,18 | 5,85 (+0,33 ±0,03), độ rộng 10,1 | 11,2 m, chuyền ≤ 15 m 0,525 | 0,430, bật tường 12,5 | 9,2, 69,9 | 61,8 đường chuyền, chuyền thành công 0,854 | 0,831, quyết định tạt 1,43 | 2,07. Trạng thái pressing có (phản pressing 0,041 | 0,012, lùi về 0,137 | 0,205, người áp sát thứ hai 0,35 | 0,22), nhưng điểm đoạt bóng không cao hơn: −1,4 ±0,7 m, đoạt bóng ở nửa sân đối thủ −0,019 ±0,012, ở 1/3 sân nhà +0,038 ±0,014, số lần đoạt bóng −0,71 ±0,40. Ít cú sút hơn (−0,57 ±0,24) và ít lần đoạt bóng dẫn tới cú sút hơn (−0,58 ±0,20). Điểm yếu "phía xa bị bỏ trống" không thấy: chuyển cánh của đối thủ +0,09 ±0,19, bàn của đối thủ −0,09 ±0,13; đối thủ quyết định tạt nhiều hơn một chút (+0,52 ±0,18). "Dễ bị kẹp" có dấu hiệu yếu: tắc bóng thành công của đối thủ +0,43 ±0,24, lỗi của đối thủ +0,39 ±0,20, đường chuyền bị đối thủ cắt +0,52 ±0,24 (mỗi số khoảng 2 sai số chuẩn).
- **Điều không lối chơi nào làm đổi:** khoảng cách sút (20,7–21,3 m, đội không lối chơi 20,8 m) và tỉ lệ sút gần / sút xa; số lỗi (1,92–2,21, so với 1,99); tỉ lệ khung người cầm bóng bị áp sát trong 4 m (0,324–0,335, so với 0,328); thể lực cuối trận (65,7–66,1, so với 65,8).

Chưa đo: số lần vào bóng và số lần tắc hụt (khung hình chỉ phân biệt tắc thành công với pha rê qua người, nên bảng chỉ có tắc bóng thành công); bẫy việt vị; chênh lệch nhỏ hơn khoảng 0,08 ở một cặp hoặc 0,035 ở thành tích chung; đội hình thật, style cầu thủ, chỉ đạo cá nhân, thay người, đổi lối chơi giữa trận; ma trận hai đội cùng sức mạnh (điều kiện của ma trận 20 trận ở trên) không chạy lại; ma trận đầy đủ trên chỉ số 24–47 (mới có 6 ô của Out Wide và 7 ô tự gặp mình).

Đo lại: runner nằm ngoài repo, `C:\Users\AIO\AppData\Local\Temp\claude\s\334717801126\scratchpad\style-matrix\style-matrix.js`; `NOTES.md` cùng thư mục ghi cách đo, mọi bảng (kể cả hiệu ± sai số của từng chỉ số và profile của đối thủ) và từng lệnh để chạy lại trên một commit khác. Thư mục đó là thư mục tạm, cần sao ra chỗ khác nếu muốn giữ.

### 7.8 Chỉ đạo cá nhân (`teams.player_instructions`, 2026-12-22)

> Yêu cầu: "thêm chỉnh chiến thuật hóa cá nhân => như chỉ định ai kèm 1vs1 ai, tiền đạo không cần lùi về thủ ... hãy lên kế hoạch liệt kê ra mọi cases có thể rồi tiến hành".
>
> Đặc tả viết trước khi code. Chỉ đạo cá nhân là **lớp thứ tư** của chiến thuật: chiến thuật đội (7.1) → lối chơi HLV (7.7) → style cầu thủ (5.10) → chỉ đạo của HLV cho **từng cầu thủ trong đội hình xuất phát**. Mã luật: PI (luật chung), DS (hỗ trợ phòng ngự), MM (kèm 1 đối 1), IT (bảng hiệu ứng), IA (API), IU (giao diện), IM (đo).

#### Luật chung

| Mã | Luật |
|---|---|
| PI1 | **Không chỉ đạo = đá đúng như cũ.** Cầu thủ không có chỉ đạo không bị đụng tới: không hàm nào đổi giá trị, không bốc thêm số ngẫu nhiên. Trận không có chỉ đạo cho ra hash giống hệt baseline |
| PI2 | **Mọi chỉ đạo là xu hướng, không phải luật cứng** (luật chung của dự án). Chỉ đạo cộng / nhân vào trọng số và chi phí của cơ chế có sẵn (xu hướng 5.6, chi phí chọn người áp sát 11.1, vị trí đội hình 7.6); không phương án nào bị cấm hay bị ép. Việc thành hay hỏng vẫn do chỉ số và tình huống |
| PI3 | **Việc dễ thì ai cũng làm được; chỉ số làm cho chuẩn hơn.** Ở lại phía trên, lùi về, bám biên, sút nhiều hơn: ai cũng làm đủ. Việc cần kỹ năng thì chỉ số quyết định độ chuẩn: kèm người sát tới đâu và có bị cắt đuôi không (MM4, MM5), còn sức để áp sát / lùi về không (PI6) |
| PI4 | **Chỉ đạo nào cũng có giá.** Mỗi lựa chọn có cột "Giá phải trả" ở bảng IT (thể lực, khoảng trống bỏ lại, lỗi và thẻ, bớt người ở đầu kia sân). Mục tiêu cân bằng IM3: không chỉ đạo nào tự nó làm đội thắng nhiều hơn rõ rệt |
| PI5 | **Xếp chồng với style cầu thủ:** style (5.10) áp trước, chỉ đạo nhân / cộng tiếp lên kết quả. Hai thứ cùng chiều thì cộng dồn, ngược chiều thì bù trừ; giá trị cuối vẫn bị kẹp trong khoảng của từng xu hướng (ví dụ `shootBias` 0,65–1,8) |
| PI6 | **Mệt thì hết sức làm thêm.** Phần "làm thêm" của các chỉ đạo tốn sức (`press_more`, `come_back`, `get_forward`, `man`, `tight`) nhân với `f = clamp((thể lực − 25) / 20, 0, 1)`: thể lực ≥ 45 làm đủ, ≤ 25 không còn làm thêm |
| PI7 | **Chỉ hoạt động đúng vị trí** (như ST3 của style): mỗi nhóm chỉ đạo chỉ có ở một số vị trí (bảng IG). Vị trí xét theo ô trong đội hình. Chỉ đạo của nhóm không có ở vị trí đang đá được giữ nguyên trong dữ liệu nhưng không có tác dụng; giao diện hiện mờ "Không áp dụng ở vị trí X" |
| PI8 | **Lưu theo cầu thủ, không theo ô:** `teams.player_instructions` (JSON, NULL được, migration `1788528000000-AddTeamPlayerInstructions`), dạng `{ "<userPlayerId>": { ... } }`. Đổi sơ đồ, đổi ô, cho ra ghế dự bị rồi đưa vào lại: chỉ đạo vẫn còn. Chỉ cầu thủ đang ở đội hình xuất phát mới mang chỉ đạo vào trận. Khoá của cầu thủ không còn thuộc đội bị xoá khi lưu |
| PI9 | **Đổi trong trận:** lệnh HLV mới `instructions` (7.4), áp từ nhịp mô phỏng kế tiếp, ghi vào replay log. Vị trí, thể lực, charge giữ nguyên |
| PI10 | **Kiểm tra khi lưu, sai thì từ chối kèm lý do bằng tiếng Việt, không tự sửa âm thầm:** nhóm / lựa chọn lạ; `man` thiếu mục tiêu; mục tiêu là thủ môn; quá **4** lệnh kèm 1 đối 1 trong đội hình xuất phát (khối phòng ngự cần đủ người giữ hàng; cầu thủ dự bị không tính, vì chỉ đạo của họ chưa vào trận); quá **2** người kèm cùng một mục tiêu; cặp trái nhau: `forwardRuns: stay_back` cùng `boxRuns: into_box` |
| PI11 | **Bóng chết không đổi:** phạt góc, đá phạt, ném biên, phát bóng vẫn xếp người theo mục 17. Chỉ đạo chỉ tác dụng trong bóng sống (riêng nhóm `duties` là chọn người đá, giai đoạn 2) |
| PI12 | **Đối thủ sinh tự động** (du đấu, story, campaign) chưa có chỉ đạo ở giai đoạn 1. Engine không phân biệt hai đội, nên giai đoạn 2 chỉ cần sinh chỉ đạo theo seed cho đội trùm |

#### IG – Các nhóm chỉ đạo và vị trí áp dụng

Mỗi nhóm chọn một trong: lựa chọn trái / **Mặc định** (không gửi khoá) / lựa chọn phải. W = LW, RW, LM, RM; ST = ST, CF, SS; FB = LB, RB, LWB, RWB.

| Nhóm (`khoá`) | Nhãn UI | Lựa chọn | GK | CB | FB | CDM | CM | CAM | W | ST |
|---|---|---|---|---|---|---|---|---|---|---|
| `defensiveSupport` | Hỗ trợ phòng ngự | `stay_forward` Ở lại phía trên · `come_back` Lùi về phòng ngự | – | – | – | – | – | ✓ | ✓ | ✓ |
| `marking` | Kèm người | `tight` Kèm sát trong khu vực · `man` Kèm 1 đối 1 (kèm `markTarget`) | – | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `pressing` | Áp sát | `press_more` Áp sát quyết liệt · `hold_shape` Giữ vị trí | – | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `tackling` | Tắc bóng | `hard` Vào bóng quyết liệt · `careful` Giữ chân | – | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `forwardRuns` | Dâng lên khi tấn công | `stay_back` Ở lại · `get_forward` Dâng cao | – | – | ✓ | ✓ | ✓ | ✓ | – | – |
| `boxRuns` | Vào vòng cấm khi tạt | `into_box` Xâm nhập vòng cấm · `edge` Đứng rìa vòng cấm | – | – | ✓ | ✓ | ✓ | ✓ | ✓ | – |
| `runType` | Kiểu chạy chỗ | `in_behind` Chạy sau lưng hàng thủ · `come_short` Lùi nhận bóng | – | – | – | – | – | – | ✓ | ✓ |
| `width` | Bám biên / bó vào | `stay_wide` Bám biên · `cut_inside` Bó vào trong | – | – | ✓ | – | – | – | ✓ | – |
| `shooting` | Dứt điểm | `more` Sút nhiều hơn · `less` Hạn chế sút | – | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `dribbling` | Rê dắt | `more` Rê nhiều hơn · `less` Hạn chế rê | – | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `passing` | Chuyền bóng | `safe` Chuyền an toàn · `risky` Chuyền mạo hiểm | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `crossing` | Tạt bóng | `more` Tạt nhiều hơn · `less` Hạn chế tạt | – | – | ✓ | – | – | – | ✓ | – |
| `keeper` (giai đoạn 2) | Thủ môn | `sweeper` Dâng cao bọc lót · `on_line` Giữ khung thành | ✓ | – | – | – | – | – | – | – |
| `duties` (giai đoạn 2) | Nhiệm vụ bóng chết | `penalty` · `free_kick` · `corner` (nhiều lựa chọn; mỗi nhiệm vụ một người trong đội) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |

CB không có `forwardRuns` (trung vệ vốn ở lại, mục 10 M5); ST không có `boxRuns` (tiền đạo vốn vào vòng cấm).

#### IT – Hiệu ứng và giá phải trả (giá trị khởi điểm, cân chỉnh lại khi đo)

"×" nhân vào xu hướng 5.6, "+" cộng. "Đội hình" = dời đích của người không bóng đang giữ đội hình khi đội có bóng, cùng điều kiện với độ rộng tấn công 7.6 (không áp cho người đang chạy chỗ, người nhận, người vào vòng cấm, bóng chết). "Thể lực" = hệ số hao thể lực (mục 18), chỉ tính ở pha chỉ đạo đang tác dụng.

| Lựa chọn | Cơ chế | Giá phải trả |
|---|---|---|
| `stay_forward` | DS1–DS5. `defensiveWorkRate` × 0,45, `stayForwardBias` + 0,6. Thể lực × 0,94 khi đội mất bóng | Khối phòng ngự thiếu một người: tuyến đầu không ai che đường chuyền vào tiền vệ trụ đối phương |
| `come_back` | DS6–DS8. `defensiveWorkRate` × 1,35 (phần di chuyển chỉ đọc tới 1,2), `stayForwardBias` về 0. Thể lực × 1,08 khi đội mất bóng | Đoạt được bóng thì anh ta đang ở sâu: phản công thiếu điểm nhận phía trên; mau mệt |
| `tight` | Kèm theo khu vực như cũ nhưng sát hơn: mức bám (`tightness`) + 0,25 × f, khoảng cách kèm 2,6 → 2,6 − 0,8 × Qm đv, chi phí được chọn làm người kèm − 1,5. Thể lực × 1,03 | Dễ bị kéo khỏi vị trí; bị vượt qua thì hở sau lưng |
| `man` | MM1–MM16. Thể lực × 1,08 khi đội mất bóng và lệnh đang hoạt động | Ô của anh ta trong hàng bị bỏ trống khi mục tiêu kéo anh ta đi; mau mệt |
| `press_more` | Chi phí được chọn làm người áp sát − 2,4 đv × f (như Máy quét, 5.10 PB3); tầm được chọn làm người áp sát thứ hai rộng thêm 3 đv × f so với mức engine đang dùng (15 đv; trung vệ vốn không làm người áp sát thứ hai); `defensiveWorkRate` × 1,15. Thể lực × 1,06 khi đội mất bóng | Rời vị trí nhiều hơn, khoảng trống sau lưng; mau mệt |
| `hold_shape` | Chi phí làm người áp sát + 2,4 đv; không làm người áp sát thứ hai. Thể lực × 0,97 | Người cầm bóng ở khu vực anh ta có nhiều thời gian hơn |
| `hard` | Độ liều khi tắc (`riskTaking` riêng cho pha tắc, 16.2 / 25.22) + 0,25; độ hăng (`aggression`) + 8 | Phạm lỗi và thẻ nhiều hơn; lao vào hụt thì bị qua người |
| `careful` | Độ liều khi tắc − 0,25; độ hăng − 8 | Ít đoạt bóng hơn, đối thủ dẫn bóng lâu hơn |
| `stay_back` | `offBallRunBias` × 0,6; `boxInfiltrationBias` về 0; đội hình: lùi 5 đv về phía khung thành nhà khi bóng đã qua 1/3 sân nhà; `defensiveWorkRate` × 1,1. Thể lực × 0,96 | Tấn công thiếu một người hỗ trợ / chồng biên |
| `get_forward` | `offBallRunBias` × 1,35; `boxInfiltrationBias` + 0,2; đội hình: lên 4 đv khi bóng đã qua 1/3 sân nhà; `defensiveWorkRate` × 0,9. Thể lực × 1,05 | Mất bóng thì vị trí của anh ta trống; về chậm hơn |
| `into_box` | `boxInfiltrationBias` + 0,5; trọng số được chọn vào vòng cấm khi tạt (7.6) × 1,6 và không thấp hơn trọng số gốc + 0,3 (FB và CDM có trọng số gốc gần 0, chỉ nhân thì không thấy gì) | Ít người ở tuyến hai đón bóng bật ra; hở khi bị phản công |
| `edge` | `boxInfiltrationBias` về 0; trọng số vào vòng cấm × 0,4; nếu được chọn thì ưu tiên vị trí "rìa vòng cấm" | Trong vòng cấm ít người đón quả tạt |
| `in_behind` | `offBallRunBias` × 1,35; `comboBias` × 0,9; đội hình: lên 3 đv (ngoài pha triển khai ở sân nhà) | Ít lùi về làm tường; dễ việt vị hơn nếu đọc tuyến kém (25.26 V2) |
| `come_short` | `offBallRunBias` × 0,8; `comboBias` × 1,25; `passBias` × 1,1; đội hình: lùi 7 đv (ngoài pha triển khai ở sân nhà) | Ít người đe doạ sau lưng hàng thủ; ít cú sút hơn |
| `stay_wide` | `cutInsideBias` × 0,6 (sàn của xu hướng này); `crossBias` × 1,2; đội hình: W đứng cách trục giữa ít nhất 42 đv, FB ra biên thêm 3 đv | Trung lộ thiếu người; ít cú sút của chính anh ta |
| `cut_inside` | `cutInsideBias` × 1,4; `crossBias` × 0,8; `shootBias` × 1,08; đội hình: vào trong 6 đv, không vào quá 14 đv tính từ trục giữa | Biên thiếu chiều rộng, hậu vệ biên phải dâng thay |
| `shooting: more` / `less` | `shootBias` × 1,25 / × 0,75 | Sút từ vị trí kém hơn / bỏ lỡ thời điểm sút |
| `dribbling: more` / `less` | `dribbleBias` × 1,25 / × 0,75 | Mất bóng nhiều hơn / ít qua người |
| `passing: safe` | `passBias` × 1,12; `riskTaking` − 0,15 | Ít đường chuyền xuyên tuyến, ít cơ hội |
| `passing: risky` | `riskTaking` + 0,15; `assistBias` × 1,15; `passBias` × 0,95 | Chuyền hỏng nhiều hơn |
| `crossing: more` / `less` | `crossBias` × 1,4 / × 0,6 | Tạt khi vòng cấm chưa đủ người / ít bóng vào vòng cấm |

#### DS – Hỗ trợ phòng ngự: "tiền đạo không cần lùi về thủ"

Hôm nay (11.1, 25.10 M14): khi đội mất bóng, tiền đạo đứng theo vị trí nhà cộng 14–24 % độ lệch dọc của bóng, có thể được chọn làm người áp sát, người cắt bóng; tiền đạo cánh phía bóng lùi về ngang hàng tiền vệ khi bóng vào sâu.

**Lệnh quyết định trực tiếp, không qua xu hướng.** Engine có sẵn công tắc "tiền đạo lười" (`shouldStayHighOutOfPossession`: `stayForwardBias` ≥ 0,45 và `defensiveWorkRate` ≤ 0,55), nhưng nó tắt ngay sau khi mất bóng và khi bóng vào sâu sân nhà, không áp cho CAM. Vì vậy DS1–DS8 đọc thẳng chỉ đạo ở cả hai nhánh mất bóng (AI phòng ngự và AI di chuyển); các xu hướng ở bảng IT chỉ lo phần còn lại (tốc độ lùi, khả năng được chọn áp sát). Nhóm này đo một lần ở bước 40.4, không đo riêng phần xu hướng.

**Hiện thực (2026-12-23):** chỉ cần móc ở AI phòng ngự. Trong bóng sống mọi cầu thủ của đội mất bóng đều nhận việc từ kế hoạch phòng ngự (đo 3 trận: 11 660 khung-cầu thủ, không khung nào thiếu việc), nên nhánh AI di chuyển không chạy tới.

| Mã | Tình huống | `stay_forward` |
|---|---|---|
| DS1 | Đối thủ cầm bóng, bóng sống | Đứng cao chờ phản công: ngang hậu vệ áp chót của đối phương (không việt vị), không thấp hơn vạch giữa sân. Chiều ngang: giữ làn của mình, lệch 12 % về phía bóng. Không lùi theo bóng |
| DS2 | Bóng ở gần anh ta (≤ 9 đv) | Vẫn áp sát như mọi người (việc dễ, ai cũng làm): chi phí áp sát bình thường. Xa hơn: chi phí được chọn làm người áp sát, bọc lót, cắt bóng + 8 đv, nên gần như luôn là người khác |
| DS3 | Vừa mất bóng (phản pressing) | Chỉ tham gia khi bóng trong 9 đv; không chạy về |
| DS4 | Đội đoạt lại bóng | Anh ta là điểm nhận cao nhất: các luật chuyền dài / phản công có sẵn (7.7 QC1, LC1, LB1, mục 26) tự chấm điểm cao cho người đứng cao và trống; không thêm luật mới |
| DS5 | Đội thiếu người, đang giữ tỉ số, bóng trong vòng cấm nhà | Vẫn ở lại: đó là lệnh của HLV. Muốn anh ta về thì đổi lệnh trong trận (PI9) |

| Mã | Tình huống | `come_back` |
|---|---|---|
| DS6 | Đối thủ cầm bóng, bóng sống | ST: lùi về đứng trước hàng tiền vệ 6 đv, che đường chuyền vào tiền vệ trụ đối phương. W: lùi vào ngang hàng tiền vệ ở cánh của mình, **cả khi bóng ở cánh kia**. CAM: nhập hẳn vào hàng tiền vệ |
| DS7 | Đối thủ vào khu vực của anh ta | Được chọn làm người kèm theo khu vực như một tiền vệ (bỏ ngoại lệ "tiền đạo không kèm" M14 cho riêng anh ta) |
| DS8 | Mệt (PI6) | Lùi về ít dần: vị trí nội suy giữa vị trí thường và vị trí lùi theo f |

#### MM – Kèm 1 đối 1: "chỉ định ai kèm ai"

**Mục tiêu (`markTarget`)** viết theo một trong ba cách:

| Cách | Dữ liệu | Dùng khi |
|---|---|---|
| Theo vị trí | `{ by: "position", position: "ST" }` | Lưu sẵn ở trang Đội hình, chưa biết đối thủ: "kèm tiền đạo của họ" |
| Ngôi sao | `{ by: "star" }` | "Kèm cầu thủ nguy hiểm nhất của họ" |
| Đích danh | `{ by: "player", playerId, position }` | Màn trước trận (đã thấy đội hình đối thủ) và trong trận |

| Mã | Luật |
|---|---|
| MM1 | **Đổi mục tiêu thành một cầu thủ cụ thể lúc giao bóng** (và lúc lệnh trong trận được áp), ghi `markTargetId` vào cầu thủ trong đội hình trận, nên trận tất định và replay đúng. Theo vị trí: cầu thủ đối phương đá đúng mã vị trí đó; không có thì cùng nhóm (ST ↔ SS ↔ CF; LW ↔ LM; RW ↔ RM; CAM; CM; CDM; LB ↔ LWB; RB ↔ RWB; CB); có nhiều người thì lấy người có vị trí nhà **gần ô của người kèm nhất**. Ngôi sao: thẻ special trước, rồi OVR cao nhất, hoà thì id nhỏ hơn; không tính thủ môn. Đích danh: đúng `playerId`; không có trong đội hình thì lùi về cách "theo vị trí" với `position` đã ghi. Không tìm được ai: lệnh **không hoạt động** trong trận đó, giao diện báo "Không có mục tiêu". `markTargetId` là `userPlayerId` của đối thủ (id engine dùng); `playerId` trong mục tiêu đích danh là id thẻ (`players.id`), server nhận cả hai. Hai giới hạn của PI10 được xét lại ở bước này (đội hình có thể đổi sau khi lưu): lệnh thứ 5, và người kèm thứ 3 của một mục tiêu, không hoạt động |
| MM2 | **Ai kèm được:** mọi cầu thủ không phải thủ môn, kể cả tiền đạo (ví dụ ST kèm tiền vệ trụ của họ). Không kèm thủ môn. Tối đa 2 người kèm một mục tiêu, tối đa 4 lệnh mỗi đội (PI10) |
| MM3 | **Lệnh hoạt động khi:** đối thủ cầm bóng hoặc bóng lỏng, bóng sống, mục tiêu còn trên sân, và mục tiêu ở **trong tầm bám** của người kèm (MM7). Đội mình có bóng: người kèm đá vai trò tấn công bình thường. Vừa mất bóng: tìm lại mục tiêu ngay, không đợi hết cửa sổ phản pressing |
| MM4 | **Đứng ở đâu:** phía khung thành nhà so với mục tiêu, cách `2,6 − 1,0 × Qm` đv (Qm = Q của chỉ số kèm người: tắc 0,42 + nhận thức phòng ngự 0,30 + thăng bằng 0,16 + chăm chỉ 0,12; người kèm giỏi đứng sát 1,6 đv, người kèm kém 2,6 đv). Mệt (PI6) thì nới thêm tới 1,5 đv |
| MM5 | **Đọc hướng chạy là theo chỉ số:** người kèm đoán vị trí mục tiêu trước `0,55 × (0,35 + 0,65 × nhận thức phòng ngự)` giây. Nhận thức thấp thì luôn chậm một nhịp khi mục tiêu đổi hướng. Tốc độ chạy theo là tốc độ thật của anh ta (25.36: bám mục tiêu là lý do chạy nhanh "ở pha bóng" khi mục tiêu cách bóng ≤ 25 m hoặc đang chạy về khung thành, còn lại là lý do phụ). Mục tiêu nhanh và khéo hơn sẽ cắt đuôi được: không có phép bám dính |
| MM6 | **Mục tiêu cầm bóng:** người kèm là ứng viên áp sát số một: chi phí được chọn làm người áp sát chính − 6 đv (vẫn so chi phí, nên nếu đồng đội khác ở gần hơn hẳn thì người đó áp sát, người kèm bọc phía khung thành). Tắc hay không vẫn theo mô hình tắc bóng và chỉ số |
| MM7 | **Tầm bám** (tính theo độ sâu của mục tiêu, đo từ khung thành nhà của người kèm): CB / FB bám tới **58 đv** (qua vạch giữa sân một chút: trung vệ không theo "số 9 ảo" về tận sân bên kia); CDM / CM / CAM tới **78 đv**; W / ST tới **90 đv**. Mục tiêu ra ngoài tầm: người kèm trở lại việc theo khu vực như không có lệnh; mục tiêu quay vào trong tầm 4 đv thì bám lại (khoảng trễ chống giật) |
| MM8 | **Vạch việt vị:** mục tiêu đứng dưới hàng thủ (vị trí việt vị, không phải người đang được chuyền tới) thì người kèm **đọc bẫy việt vị với xác suất** `0,55 + 0,40 × nhận thức phòng ngự` mỗi nhịp quyết định (như 25.27 DA3): đọc đúng thì dừng ngang hàng thủ, đọc sai thì chạy theo và phá bẫy việt vị của đội mình |
| MM9 | **Bóng vào khu vực của chính người kèm** (anh ta là người gần người cầm bóng nhất theo luật thường): vẫn có thể bỏ mục tiêu để áp sát, nhưng chi phí + 2 đv khi mục tiêu đang ở chỗ khác. Bóng bổng vượt tuyến (11.1 X6) và bóng lỏng ngay cạnh: luật thường thắng lệnh kèm |
| MM10 | **Mục tiêu không còn ai khác kèm:** luật kèm theo khu vực bỏ qua mục tiêu đã có người kèm theo lệnh (mỗi đối thủ tối đa 1 người kèm, 2 nếu có lệnh kèm đôi). Người kèm theo lệnh không được chọn làm người bọc lót, người lấp hàng hay người che chắn |
| MM11 | **Ô bị bỏ trống là có thật:** ô của người kèm trong hàng hậu vệ / tiền vệ vẫn giữ chỗ, không ai dồn sang. Trung vệ bị kéo ra thì luật lấp hàng có sẵn (11.1 R20) cho tiền vệ trụ lùi vào. Đây là giá của lệnh: đối thủ có thể dùng mục tiêu làm mồi kéo người kèm để mở khoảng trống |
| MM12 | **Kèm đôi** (2 lệnh cùng một mục tiêu): người thứ nhất (xếp theo thứ tự trong đội hình) đứng phía khung thành (MM4); người thứ hai đứng **phía bóng**, cách mục tiêu 2,2 đv trên đường chuyền tới anh ta |
| MM13 | **Mục tiêu rời sân** (thẻ đỏ) hoặc người kèm rời sân: lệnh hết tác dụng, không chuyển sang người khác |
| MM14 | **Bóng chết:** xếp người theo mục 17; cặp kèm nối lại khi bóng sống (PI11) |
| MM15 | **Kết hợp với `stay_forward`:** lệnh kèm thắng khi đang hoạt động (mục tiêu trong tầm bám); mục tiêu ngoài tầm thì `stay_forward` quyết định |
| MM16 | **Hệ quả tự nhiên, không viết thêm luật:** mục tiêu bị kèm sát nên các mô hình có sẵn tự giảm đường chuyền tới anh ta (khả năng tới, "người nhận bị kèm sát", 13.2) và tăng cắt bóng; đổi lại khoảng trống người kèm bỏ lại được đồng đội của mục tiêu dùng |

#### IA – Dữ liệu và API

```ts
type PlayerInstructions = {
  defensiveSupport?: "stay_forward" | "come_back";
  marking?: "tight" | "man";
  markTarget?:
    | { by: "position"; position: string }
    | { by: "star" }
    | { by: "player"; playerId: number; position?: string };
  pressing?: "press_more" | "hold_shape";
  tackling?: "hard" | "careful";
  forwardRuns?: "stay_back" | "get_forward";
  boxRuns?: "into_box" | "edge";
  runType?: "in_behind" | "come_short";
  width?: "stay_wide" | "cut_inside";
  shooting?: "more" | "less";
  dribbling?: "more" | "less";
  passing?: "safe" | "risky";
  crossing?: "more" | "less";
};
```

| Endpoint | Việc |
|---|---|
| `GET /api/v1/tactics/:teamId` | Thêm `instructions: { [userPlayerId]: PlayerInstructions }` (đội chưa có: `{}`) |
| `POST /api/v1/tactics` | Nhận thêm `instructions`. Không gửi trường: giữ nguyên. Gửi thì từng khoá cầu thủ có trong body **thay** chỉ đạo của cầu thủ đó (`null` hoặc `{}` = xoá); cầu thủ không nhắc tới giữ nguyên. Kiểm tra PI10 trên kết quả sau khi gộp |
| `GET /api/v1/matches/:id` | Thêm `instructions` của đội mình, đã đổi mục tiêu thành cầu thủ cụ thể: `{ [userPlayerId]: PlayerInstructions & { markTargetId?: number \| null } }` (`null` = không có mục tiêu, MM1) |
| `PATCH /api/v1/matches/:matchId/instructions` | Body `{ userPlayerId, instructions }`: alias của lệnh HLV `{ type: "instructions", payload }` (hàng đợi lệnh 7.4, giới hạn tần suất riêng cho loại lệnh này). Thay toàn bộ chỉ đạo của một cầu thủ đang trên sân; mục tiêu kèm được đổi lại theo MM1. Chỉ đổi trong trận, không ghi vào `teams` |

Engine: mỗi cầu thủ trong đội hình trận (`MatchRenderPlayer`) mang `instructions` (đã bỏ nhóm không áp dụng ở vị trí, PI7) và `markTargetId`; hồ sơ AI (`aiProfile`) đã nhân các xu hướng của bảng IT, hồ sơ trước chỉ đạo giữ ở `aiProfileBase` để lệnh trong trận tính lại từ gốc. Cầu thủ không có chỉ đạo không có ba trường này (PI1). Hàm thuần ở `match-player-instruction.util.ts`; danh mục, chuẩn hoá và kiểm tra ở `team/player-instructions.ts`; bản sao danh mục cho client ở `apps/mobile/src/lib/playerInstructions.ts`, có test so hai bản.

#### IU – Giao diện (mobile)

| Mã | Màn | Hiển thị |
|---|---|---|
| IU1 | Đội hình (bảng xếp đội hình) | Chạm cầu thủ → bảng ô (`SlotSheet`) có dòng "Chỉ đạo cá nhân" kèm số chỉ đạo đang bật → mở bảng chỉ đạo: chỉ các nhóm của vị trí ô đó (IG), mỗi nhóm một thanh ba nấc (trái / Mặc định / phải), dưới thanh là một dòng tác dụng và một dòng giá phải trả (IT). Nhóm đã lưu nhưng không áp dụng ở vị trí: hiện mờ (PI7) |
| IU2 | Chọn mục tiêu kèm | Chọn "Kèm 1 đối 1" → chọn mục tiêu: "Ngôi sao của họ", hoặc một vị trí của đối phương (ST, SS, CAM, LW, RW, LM, RM, CM, CDM, LB, RB, CB). Đội khách giữ nguyên trục ngang của sơ đồ (6.1), nên LB của ta đứng đối diện **LW** của họ: danh sách đánh dấu vị trí "cùng cánh với anh ta" để HLV không cử người kèm sang cánh bên kia. Lỗi PI10 hiện ngay tại chỗ |
| IU3 | Cầu thủ trên sân đội hình | Chấm nhỏ trên thẻ cầu thủ khi có chỉ đạo; biểu tượng riêng cho kèm 1 đối 1 và ở lại phía trên |
| IU4 | Trước trận (đã biết đội hình đối thủ) | Danh sách các cặp kèm: "<người kèm> → <tên mục tiêu đã đổi theo MM1>", chạm để chọn đích danh một cầu thủ đối phương; lệnh không có mục tiêu ghi rõ |
| IU5 | Trong trận (ngăn "Điều chỉnh trong trận") | Thẻ "Cá nhân": 11 cầu thủ của mình kèm các chỉ đạo đang bật; chạm → bảng chỉ đạo như IU1, mục tiêu kèm chọn từ 10 cầu thủ đối phương trên sân; "Áp dụng ngay" gửi lệnh (PI9), báo "Đã áp dụng từ nhịp mô phỏng kế tiếp" hoặc lý do bị từ chối |
| IU6 | Trong trận (sân) | Khi đội mình mất bóng: một nét đứt mảnh nối người kèm với mục tiêu của anh ta, để HLV thấy lệnh đang chạy |

Bản dựng mobile (2026-12-23), những chỗ làm khác bảng trên:

- IU1: chỉ đạo sửa ở Đội hình là một phần của đội hình đang sửa, lưu cùng lúc khi bấm "Lưu đội hình" (`POST /api/v1/tactics` gửi kèm `instructions` của những cầu thủ có thay đổi). Bảng chỉ đạo mở thay cho bảng ô, không chồng hai bảng.
- IU2: phần chọn mục tiêu hiện ngay dưới thanh "Kèm người" khi chọn "Kèm 1 đối 1"; lệnh chỉ được ghi khi đã có mục tiêu. App tự kiểm PI10 trước (lời của app, đủ hai ngôn ngữ); lý do server từ chối khi lưu hiện nguyên văn ở chân màn Đội hình.
- IU3: dấu nằm trong dải số áo ở chân đĩa cầu thủ, không ra ngoài đĩa: vòng tròn bên trái = kèm 1 đối 1, tam giác bên phải = ở lại phía trên, chấm bên trái = chỉ có chỉ đạo khác. Dấu tính theo chỉ đạo có tác dụng ở vị trí ô (PI7).
- IU4: trước khi giao bóng không có API nào trả đội hình đối thủ, nên màn trước trận liệt kê các lệnh kèm theo mục tiêu đã lưu ("Ngôi sao của họ", "Vị trí ST của họ"), ghi rõ lệnh bị tắt vì giới hạn PI10 (lệnh thứ năm, người kèm thứ ba), chạm để đổi mục tiêu và lưu ngay. Chọn đích danh cầu thủ đối phương làm trong trận (IU5).
- IU5: thẻ "Cá nhân" nằm trong bảng "Chiến thuật" của trận, cạnh thẻ "Đội". Lệnh gửi mục tiêu `by: "player"` với mã thẻ của đối thủ lấy từ đội hình trận. Lỗi giới hạn tần suất (HTTP 429) server trả bằng tiếng Anh, nên app tự báo "mỗi 5 nhịp một lệnh"; các lý do khác hiện nguyên văn. Từ 2026-12-23 lỗi HTTP có thêm `reason` / `retryAfterFrames` (xem ER1).
- IU6: nét nối chỉ vẽ cho đội của người dùng, lấy `markTargetId` từ `GET /api/v1/matches/:id`; ẩn khi ăn mừng bàn thắng, nghỉ giữa hiệp và hết trận.

#### IM – Đo và mục tiêu

| Mã | Việc |
|---|---|
| IM1 | `npm run sim:batch` không chỉ đạo: **hash mọi trận giống hệt baseline** (PI1) |
| IM2 | `npm run sim:batch -- --instructions <tệp>`: gắn chỉ đạo cho đội nhà. Đo A/B cùng seed, 24 trận mỗi nhánh, một lựa chọn mỗi lần, theo bảng dưới. Mỗi lựa chọn phải thấy được ở chỉ số của chính nó |
| IM3 | **Không chỉ đạo nào là lựa chọn luôn đúng:** điểm số (thắng 1, hoà 0,5) của đội có chỉ đạo lệch không quá ± 0,08 so với nhánh không chỉ đạo (trừ khi chỉ đạo đánh đúng điểm mạnh đối thủ, ví dụ kèm ngôi sao). Batch 200 trận có rải chỉ đạo ngẫu nhiên: bàn thắng trong 2,2–3,2 |

| Lựa chọn | Chỉ số của cầu thủ mang chỉ đạo | Mục tiêu |
|---|---|---|
| `stay_forward` (ST) | Độ sâu trung bình (đv từ khung thành nhà) khi đối thủ cầm bóng ở nửa sân nhà; quãng chạy khi đội mất bóng; thể lực cuối trận | Cao hơn ≥ 8 đv; quãng chạy − ≥ 10 %; thể lực + ≥ 2 |
| `come_back` (ST, W) | Như trên | Thấp hơn ≥ 6 đv; thể lực thấp hơn |
| `man` | Khoảng cách trung vị tới mục tiêu khi đối thủ cầm bóng và mục tiêu trong tầm bám; số lần mục tiêu nhận bóng | ≤ 4 đv (không lệnh: > 10 đv); nhận bóng − ≥ 15 % |
| `tight` | Khoảng cách tới đối thủ đang kèm | Giảm ≥ 0,5 đv |
| `press_more` / `hold_shape` | Tỉ lệ khung là người áp sát | × ≥ 1,3 / × ≤ 0,75 |
| `hard` / `careful` | Số pha tắc và số lỗi | Tắc + ≥ 15 %, lỗi tăng / lỗi − ≥ 20 % |
| `get_forward` / `stay_back` (FB) | Độ cao trung bình khi đội cầm bóng ở 1/3 cuối | + ≥ 3 đv / − ≥ 3 đv |
| `into_box` / `edge` (CM) | Số lần được chọn vào vòng cấm khi tạt | × ≥ 1,3 / × ≤ 0,6 |
| `in_behind` / `come_short` (ST) | Độ cao trung bình khi đội cầm bóng | + ≥ 2 đv / − ≥ 4 đv |
| `stay_wide` / `cut_inside` (W) | Độ lệch trục giữa trung bình khi đội cầm bóng | + ≥ 3 đv / − ≥ 3 đv |
| `shooting` | Cú sút mỗi lần chạm bóng | + ≥ 12 % / − ≥ 12 % |
| `dribbling` | Pha rê mỗi lần chạm bóng | + ≥ 12 % / − ≥ 12 % |
| `passing` | Tỉ lệ chuyền tới; tỉ lệ đường chuyền tiến ≥ 8 m | `safe`: tới cao hơn; `risky`: chuyền tiến nhiều hơn |
| `crossing` | Số quả tạt | + ≥ 20 % / − ≥ 20 % |

**Kết quả đo (2026-12-23): A/B từng lựa chọn, 60 trận mỗi nhánh; chỉ đọc chiều và cỡ, không cân chỉnh số nào.** Engine được đo: `91aa0b9` cộng lớp B và lớp C (plan.md 40.4, 40.5), **trước** đợt cân bằng của mục 30 và trước tính năng thay người. Lệnh: `sim:batch --matches 60 --instructions <tệp>`; chỉ đạo gắn cho mọi cầu thủ đội nhà đá vị trí ghi trong ngoặc, nhánh đối chứng (`--instructions-control`) là đúng 60 trận ấy không có chỉ đạo. Số sau "±" là sai số chuẩn của chênh lệch theo từng cặp trận. IM1: batch 200 trận không chỉ đạo cho hash mọi trận giống hệt baseline, chạy lại sau lớp B và sau lớp C.

| Lựa chọn (vị trí) | Chỉ số của cầu thủ mang chỉ đạo: đối chứng → có chỉ đạo | Đọc |
|---|---|---|
| `stay_forward` (ST) | Độ sâu khi đội mất bóng 63,8 → 65,9 m từ khung thành nhà (+ 2,1 ± 0,5); tỉ lệ khung là người áp sát 0,101 → 0,057; quãng chạy khi mất bóng − 10 %; thể lực cuối trận 62,5 → 66,1 | Đúng chiều. Độ sâu tăng ít vì tiền đạo không lệnh vốn đã đứng cao; chỉ số "bóng ở nửa sân nhà" của bảng trên chưa đo riêng |
| `come_back` (ST) | Độ sâu khi đội mất bóng 63,8 → 51,7 m (− 12,1 ± 0,5); quãng chạy + 20 %; tỉ lệ khung đang kèm một đối thủ 0 → 0,39 (DS7); thể lực 62,5 → 60,6 | Đúng chiều, đạt cỡ |
| `man` (CB kèm ST) | Khoảng cách trung vị tới mục tiêu 9,4 → 4,6 đv; mục tiêu có bóng 2,94 → 2,67 lần / trận (− 0,27 ± 0,22); tỉ lệ khung đang kèm một đối thủ 0,47 → 0,84; thể lực 66,3 → 65,3 | Bám sát rõ rệt nhưng chưa tới ≤ 4 đv; số lần mục tiêu có bóng giảm chưa rõ (trong sai số) |
| `tight` (CB) | Khoảng cách tới đối thủ đang kèm 8,11 → 7,94 đv (− 0,18 ± 0,10); tỉ lệ khung đang kèm 0,467 → 0,481 | Đúng chiều, nhỏ hơn mục tiêu − 0,5 đv |
| `press_more` / `hold_shape` (CM) | Tỉ lệ khung là người áp sát 0,068 → 0,089 (× 1,31) / 0,029 (× 0,42) | Đúng chiều, đạt cỡ |
| `hard` / `careful` (CB) | Pha tắc / cầu thủ / trận 0,71 → 0,72 / 0,72; lỗi 0,047 → 0,042 / 0,036 (trong sai số); 57 / 56 trong 60 trận giữ nguyên tỉ số | Chưa thấy tác dụng |
| `get_forward` / `stay_back` (FB) | Độ cao khi bóng ở 1/3 cuối 51,9 → 52,3 m (+ 0,4 ± 0,9) / 49,5 m (− 2,4 ± 0,9) | `stay_back` đúng chiều; `get_forward` chưa thấy |
| `into_box` / `edge` (CM) | Lần vào vòng cấm / quả tạt của đội 0,24 → 0,23 (− 0,01 ± 0,03) / 0,22 → 0,20 (− 0,025 ± 0,013) | `edge` đúng chiều, nhỏ; `into_box` chưa thấy |
| `in_behind` / `come_short` (ST) | Độ cao khi đội cầm bóng 61,8 → 62,6 m (+ 0,8 ± 0,5) / 61,2 m (− 0,6 ± 0,5) | Đúng chiều, nhỏ |
| `stay_wide` / `cut_inside` (W) | Độ lệch trục giữa khi đội cầm bóng 19,5 → 21,5 m (+ 2,0 ± 0,2) / 18,6 m (− 0,9 ± 0,2); `stay_wide`: tỉ lệ quyết định tạt × 3,75 | Đúng chiều |
| `shooting: more` / `less` (ST) | Quyết định sút / quyết định khi cầm bóng 0,072 → 0,088 (× 1,22) / 0,072 (× 1,01) | `more` đúng chiều; `less` chưa thấy tác dụng |
| `dribbling: more` / `less` (W) | Quyết định rê 1 đối 1 / quyết định khi cầm bóng 0,098 → 0,088 / 0,109 (ngược chiều, khoảng 2 sai số chuẩn); phần quyết định dẫn bóng, giữ bóng 0,558 → 0,583 / 0,541 (đúng chiều); pha rê / cầu thủ / trận 13,7 → 13,8 / 13,7 | Chưa rõ: `dribbleBias` của engine tác động chủ yếu vào dẫn bóng, không vào pha rê 1 đối 1 |
| `passing: safe` / `risky` (CM) | Chuyền xuyên tuyến, dài, bổng / quyết định chuyền 0,355 → 0,350 / 0,377 (+ 0,021 ± 0,014) | `risky` đúng chiều, nhỏ; `safe` chưa thấy |
| `crossing: more` / `less` (W) | Quả tạt / cầu thủ / trận 0,70 → 2,00 (× 2,9) / 0,60 (− 0,09 ± 0,07) | `more` rất mạnh; `less` đúng chiều, nhỏ |

- **Bàn thắng:** 2,05–2,85 bàn / trận ở 24 nhánh (đối chứng 2,40; batch 200 trận không chỉ đạo 2,57). Batch 200 trận trong đó cả 10 cầu thủ đội nhà mang một bộ chỉ đạo trộn (ST `stay_forward`, W `come_back`, CB `man` + `hard`, CDM `tight`, CM `press_more`, FB `get_forward`, ...): 2,73 bàn / trận, 200 / 200 trận đá hết.
- **Điểm số (IM3) chưa đọc được cho từng lựa chọn:** nhánh đối chứng là 60 trận đầu của batch, ở đó đội nhà tình cờ chỉ đạt 0,41 điểm / trận trong khi cả 200 trận là 0,495; các nhánh có chỉ đạo nằm trong 0,38–0,55, tức quanh mức của 200 trận. Cần nhiều trận hơn mới so được ± 0,08. Bộ chỉ đạo trộn ở trên, 200 trận: điểm số đội nhà 0,41 so với 0,495 (− 0,08 ± 0,04 theo cặp trận): chỉ đạo dồn dập không phải là lợi thế tự có (PI4).
- **Di chuyển:** không thấy cầu thủ đứng yên hay nhảy vị trí vì chỉ đạo. Khung "đứng yên khi đích còn xa hơn 4 đv": 0–3 khung trên 28–54 nghìn khung-cầu thủ mỗi nhánh (đối chứng 0–5). Bước dài nhất trong một khung (39–98 đv) có ở cả hai nhánh; soi lại trận có bước dài nhất thì đó là các khung xếp người khi bóng chết (đá phạt, ném biên, phát bóng, phạt đền; mỗi khung 2,3–5,4 giây). Trong bóng sống, 6 trận: tốc độ lớn nhất của trung vệ kèm 1 đối 1 là 10,3 m/s (đối chứng 10,6 m/s). Với ST `stay_forward` cùng W và CAM `come_back`, 6 trận: sáu khung nhanh nhất (tới 15,6 m/s; đối chứng 13,2 m/s) đều là pha rê, nhận bóng hoặc đuổi bóng, loại khung nhanh có ở cả hai nhánh; không khung nào đứng yên.
- **Chưa thấy tác dụng ở 60 trận:** `shooting: less`, `dribbling` (cả hai chiều), `hard`, `careful`, `into_box`, `get_forward`, `passing: safe`. Đây là các giá trị khởi điểm của bảng IT; để lại cho đợt cân bằng.

**Hiện thực lớp B và C (2026-12-23): những điểm bảng DS và MM chưa nói rõ.**

- `stay_forward`: W và CAM được xếp ra khỏi khối như tiền đạo, nên không làm người kèm theo khu vực (25.10 M14). "Ở lại phía trên" là một việc giữ vị trí có độ ưu tiên `stayForwardJobPriority`; việc chấm điểm hành động vẫn chạy như với mọi việc khác, không có gì bị ép.
- DS3: anh ta chỉ là người áp sát thứ hai khi bóng trong 9 đv. `come_back` với CAM: nhập hàng tiền vệ và không đứng chờ làm điểm nhận sau khi mất bóng (27.2 R19), nhưng 12 nhịp đầu vẫn chỉ chạy chậm như R19 quy định.
- MM: việc kèm theo lệnh được giao sau người áp sát, bóng bổng vượt tuyến và người cắt bóng (MM9), trước người bọc lót và kèm theo khu vực (MM10). + 2 đv của MM9 áp cho cả người áp sát thứ hai. MM8: "hàng thủ" là đồng đội lùi sâu nhất trong số những người còn lại (không tính thủ môn), ngưỡng "dưới hàng thủ" là `ignoreOffsideBy` của engine. MM7: "đang bám" đọc từ việc của khung trước. MM14: khi một vị trí bóng chết (hoặc một lệnh khác của khung) đang điều anh ta đi thì việc bám mục tiêu không phải lý do chạy nhanh.
- Số mới trong `PLAYER_INSTRUCTION_BALANCE`: `stayForwardJobPriority` 0,5; `markJobPriority` 1; `markRunSpeed` 3 (mục tiêu chạy về phía khung thành nhanh hơn mức này thì việc là "theo người chạy"); `markInPlayMeters` 25 (MM5).

#### Giai đoạn 2 (đã liệt kê, chưa làm ở đợt này)

| Việc | Ghi chú |
|---|---|
| `keeper` | Dùng lại các móc của style thủ môn (5.10 PB6): `sweeper` như Thủ môn dâng cao, `on_line` như Thủ môn giữ khung |
| `duties` | Người đá phạt đền / đá phạt / phạt góc theo chỉ định (`choosePenaltyTaker`, `chooseFreeKickTaker`, phạt góc) |
| Chỉ đạo của đối thủ sinh tự động | Đội trùm story / du đấu có chỉ đạo theo seed (PI12), ví dụ kèm ngôi sao của người chơi |
| Chỉ đạo với cầu thủ đối phương cho cả đội | "Luôn áp sát anh ta", "ép sang chân không thuận" (25.38) |
| Tự do vị trí (`roam`) | Cần cơ chế vùng hoạt động riêng (9.6), chưa có móc sẵn |

### 7.9 Thay người (`snapshot.substitutions`, 2026-12-22)

> Yêu cầu: "Thay người: engine chưa có, nên chỉ đạo đặt cho cầu thủ dự bị chưa có tác dụng." Luật đã chốt ở plan 2.2 (theo IFAB: 5 lượt thay trong tối đa 3 lần dừng trận, giờ nghỉ không tính lần dừng).
>
> Đặc tả viết trước khi code. Mã luật: TN (luật chung), GD (ghế dự bị), RV (ai ra, ai vào), KH (người vào kế thừa gì), NR (người ra giữ gì), HM (HLV máy), TH (khung hình và dữ liệu gửi app), LA (lệnh và API), GT (giao diện), TC (bảng tình huống), DT (đo). Engine **chưa có hiệp phụ**, nên lượt thay thứ 6 và lần dừng thứ 4 của plan 2.2 không nằm trong đợt này; khi có hiệp phụ chỉ cần đổi hai con số `subsAllowed`, `subWindowsAllowed`. Engine cũng chưa có chấn thương và bù giờ: không có luật nào ở đây dựa vào hai thứ đó.

#### TN – Luật chung

| Mã | Luật |
|---|---|
| TN1 | **Không thay người = đá đúng như cũ.** Trận không có ghế dự bị (đội mô phỏng 11 người, trận tạo trước bản này) không có trường `substitutions` và cho hash giống hệt baseline. Trận có ghế dự bị nhưng không ai thay và HLV máy tắt: mọi kết cục, vị trí, thể lực, sự kiện giống hệt từng khung; khác duy nhất là snapshot có thêm trường `substitutions` (nên hash của khung khác). Phe không được HLV máy điều khiển không bốc thêm số ngẫu nhiên nào |
| TN2 | **Giới hạn:** mỗi đội 5 lượt thay (`subsAllowed`) trong tối đa 3 lần dừng trận (`subWindowsAllowed`). Thay ở giờ nghỉ giữa hiệp không tính lần dừng, vẫn tính lượt. Hai con số nằm ở `SUBSTITUTION_BALANCE.limits` |
| TN3 | **Chỉ thay khi bóng chết.** Lần dừng mà engine nhận: bóng ra ngoài (trước ném biên, phát bóng, phạt góc), sau còi phạt lỗi (trước đá phạt), sau còi việt vị, sau bàn thắng (hai khung liền nhau: khung ăn mừng `GOAL_RESET`, lúc hai đội được xếp lại và bóng về giữa sân, rồi khung giao bóng ngay sau nó), giờ nghỉ. **Không** phải lần dừng: bóng sống, thủ môn ôm bóng, khung đã xếp xong bóng chết (bóng sắp được đá), từ lúc thổi phạt đền tới khi quả phạt đền được đá, trước giao bóng đầu trận, sau còi mãn cuộc. Một hàm thuần `getSubstitutionStoppage(snapshot)` trả lời câu này cho cả hàng đợi lệnh lẫn HLV máy; có test so nó với engine trên mọi khung của nhiều trận |
| TN4 | **Một lần dừng = một cửa.** Mọi lượt thay của một đội áp trong cùng một lần dừng chỉ tính 1 lần dừng, dù mấy người. Bàn thắng kéo dài hai khung liền nhau: thay ở cả hai khung vẫn là một lần dừng (luật máy: khung áp lệnh cách khung áp lệnh trước của chính đội đó không quá 1 khung). Hai đội cùng thay trong một lần dừng: mỗi đội tính lần dừng của riêng mình |
| TN5 | **Giờ nghỉ:** lệnh được áp ở khung mở đầu hiệp hai, người mới ra sân cùng đội theo đội hình giao bóng. Không tính lần dừng |
| TN6 | **Lệnh của HLV nằm chờ tới lần dừng kế tiếp.** Không tua lại, không dừng trận hộ: bóng sống bao lâu thì chờ bấy lâu. Hết lần dừng trong hiệp một: lệnh vẫn được nhận và chờ tới giờ nghỉ |
| TN7 | **Trước khi được áp, lệnh huỷ được và thay được:** lệnh mới nhắc cùng người ra hoặc cùng người vào với một lệnh đang chờ sẽ thay lệnh đó. Đã áp thì không hoàn tác |
| TN8 | **Đã ra là không vào lại.** Người đã vào sân có thể bị thay ra sau đó (tốn thêm một lượt) |
| TN9 | **Xét hai lần:** lúc nhận (sai thì từ chối kèm lý do, bảng LA) và lúc áp (trận đã đổi: người ra vừa bị thẻ đỏ, hết lượt, trận kết thúc). Lệnh không còn hợp lệ lúc áp thì bị bỏ, không ghi replay log, HLV nhận `match:command_rejected` kèm lý do; các lệnh khác trong cùng lần dừng vẫn áp |
| TN10 | **Tất định:** lệnh của người được ghi vào replay log với khung đã áp. Quyết định của HLV máy và việc đổi thủ môn khẩn cấp (RV7) nằm trong engine, dùng số ngẫu nhiên tất định (mục 19). Phát lại từ seed + đội hình + ghế dự bị + log lệnh ra đúng trận đó |
| TN11 | **Không thêm khung, không cộng giờ.** Sự kiện của khung áp lệnh vẫn là sự kiện bóng chết sẵn có (ném biên, đá phạt...), nên dòng sự kiện, thống kê và đồng hồ không lệch. Thời lượng khung bóng chết vẫn do engine tính như cũ từ quãng chạy về vị trí, trong khoảng ngắn nhất / dài nhất của từng loại bóng chết (`RESTART_BALANCE.setupMs`); người vào chạy từ đường biên nên khung đó có thể dài hơn một chút, không bao giờ vượt mức dài nhất. Thời gian mất vì thay người được cộng vào bù giờ cuối hiệp (25.43 BG1), không cộng vào khung |
| TN12 | **Thứ tự trong một lần dừng:** (1) lệnh của HLV người, theo thứ tự nhận; (2) đổi thủ môn khẩn cấp RV7; (3) HLV máy. Xong cả ba mới xếp bóng chết, nên người đá và người đứng chắn được chọn trong số người trên sân sau khi thay |

#### GD – Ghế dự bị

| Mã | Luật |
|---|---|
| GD1 | Ghế dự bị của trận **chốt lúc tạo trận**, cùng lúc với đội hình xuất phát, lưu ở `matches.home_bench` / `matches.away_bench` (JSON, NULL được; migration `AddMatchBench`). Trận tạo trước bản này (NULL): không có thay người, đá như cũ |
| GD2 | Tối đa **7 người** (`benchSize`); đội không đủ thì ít hơn. Đội đúng 11 người: ghế trống, mọi lệnh thay bị từ chối `no_bench` |
| GD3 | **Đội của người chơi và CLB BOT có đội hình lưu:** lấy từ dự bị theo 6.5 S2 (ngoài 11 người đá chính, mỗi danh tính một người, không trùng danh tính với người đá chính; hàng chờ không được ngồi ghế). Đợt này server tự chọn 7 người: (1) thủ môn có OVR cao nhất trong số còn lại, nếu có; (2) mỗi tuyến hậu vệ, tiền vệ, tiền đạo một người có OVR cao nhất; (3) các chỗ còn lại theo OVR, hoà thì id nhỏ hơn. HLV đã lưu ghế dự bị ở trang Đội hình thì dùng đúng danh sách đó (6.7 SG4) |
| GD4 | **Đối thủ sinh tự động** (du đấu, story, campaign): sinh thêm 7 dự bị từ seed của đội bằng **dòng ngẫu nhiên riêng**, nên 11 người đá chính không đổi một chỉ số nào: 1 GK, 2 hậu vệ, 2 tiền vệ, 2 tiền đạo, sức mạnh thấp hơn đội hình chính `benchStrengthDrop` = 3 điểm. Id nằm trong khối 100 id của đội (`800_000_000 + generatedTeamId × 100 + 20..26`), không đụng các id của ngôi sao |
| GD5 | **Đội mô phỏng** (`sim:batch`): mặc định không có ghế, baseline không đổi. Cờ `--subs` cho mỗi đội 7 dự bị và bật HLV máy cho cả hai phe |
| GD6 | **Dự bị bị bán / xoá:** ghế lấy từ danh sách cầu thủ đang sở hữu lúc tạo trận, nên người đã bán trước đó không có mặt. Trận đã tạo thì ghế là bản chụp (như đội hình xuất phát hôm nay): bán sau đó không đổi trận; EXP cuối trận chỉ cộng cho cầu thủ còn thuộc đội |
| GD7 | Người ngồi ghế không hao thể lực, không nhận thẻ, không tích charge |
| GD8 | **Số áo:** `GET /matches/:id` (6.6) trả số áo cho cả người ngồi ghế, để người vào sân có số ngay. Người ngồi ghế được đánh số **sau** cả đội hình xuất phát (`numberMatchLineup(lineup, squad, bench)`), nên số của 11 người đá chính giống hệt khi không có ghế. Đối thủ sinh tự động không có số lưu: số được tính từ đội hình lưu của trận, mà sau trận `home_lineup` là đội hình cuối trận, nên app giữ bảng số đã lấy lúc vào trận, không gọi lại sau trận |

#### RV – Ai ra, ai vào

| Mã | Luật |
|---|---|
| RV1 | **Người ra:** đang trên sân và chưa bị thẻ đỏ. Người vừa nhận thẻ đỏ ở chính pha dẫn tới lần dừng này không thay được: đội thiếu người |
| RV2 | **Người vào:** đang ngồi ghế, chưa vào sân lần nào. Người đã bị thay ra hoặc bị đuổi: không |
| RV3 | **Đội thiếu người** (thẻ đỏ) vẫn thay được, quân số không tăng: 1 ra, 1 vào. Ô đã bỏ trống vì thẻ đỏ không lấp lại được bằng thay người |
| RV4 | **Ô thủ môn chỉ nhận thủ môn** chừng nào trên ghế còn thủ môn; ghế hết thủ môn thì cầu thủ khác mới được vào ô thủ môn. Thủ môn dự bị chỉ vào ô thủ môn (anh ta là bảo hiểm cho ô đó) |
| RV5 | Ngoài RV4, người vào ô nào cũng được. Đá trái vị trí thì chỉ số bị trừ theo độ hợp vị trí như khi xếp đội hình; app cảnh báo, server không cấm |
| RV6 | **Không đổi ô khi thay:** người vào nhận đúng ô của người ra. Đổi sơ đồ, hoán đổi ô là việc của plan 2.3 |
| RV7 | **Thủ môn bị thẻ đỏ** (plan 1.1 mục 5). Ngay ở lần dừng đó, nếu đội còn lượt thay, còn lần dừng và còn thủ môn dự bị: thủ môn dự bị vào thẳng ô thủ môn, một cầu thủ khác rời sân nhường chỗ; tốn 1 lượt và 1 lần dừng; làm được cả khi lần dừng là phạt đền (ngoại lệ duy nhất của TN3). Đây là "việc dễ, ai cũng làm": **mọi đội đều làm tự động**, kể cả đội có người điều khiển và khi HLV máy tắt. Ai rời sân là xác suất, trọng số theo vị trí: W 1,0 · ST 0,9 · CAM 0,8 · CM 0,5 · CDM 0,25 · FB 0,12 · CB 0,04; nhân `(1 + 0,6 × độ mệt)` và × 1,3 nếu đang có thẻ vàng. Thiếu một trong ba điều kiện: như hôm nay (CB gần nhất vào gôn, DM / CM lấp chỗ CB) |
| RV8 | RV7 không làm được vì hết lần dừng: tới giờ nghỉ, HLV (hoặc HLV máy) vẫn đưa được thủ môn dự bị vào thay người đang đứng trong gôn; đó là lệnh thường với người ra là người ở ô thủ môn |

#### KH – Người vào kế thừa gì

| Mã | Thứ | Lấy từ đâu |
|---|---|---|
| KH1 | Ô, vị trí hiển thị, vị trí nhà | Của người ra, đúng như đang dùng lúc đó (kể cả ô đã đổi vì thẻ đỏ) |
| KH2 | Chiến thuật đội, lối chơi HLV | Của đội, bản đang có hiệu lực (gồm các lệnh `tactics` đã áp trong trận) |
| KH3 | Chỉ số, chân thuận, skill | Của chính anh ta |
| KH4 | Thể lực | **Đầy bình của chính anh ta** = chỉ số thể lực gốc (trần ở mục 18). Plan 2.2 ghi "thể lực 100": hiểu là đầy bình, không phải con số 100. Không có điểm cộng "vừa vào sân" nào khác |
| KH5 | Charge skill | 0 (plan 2.2), tích lại từ đầu |
| KH6 | Style cầu thủ | Của chính anh ta, xét lại theo ô mới (5.10 ST3) |
| KH7 | Chỉ đạo cá nhân | Của chính anh ta trong `teams.player_instructions` (PI8: lưu theo cầu thủ). **Đây là lúc chỉ đạo đặt cho dự bị có tác dụng.** Lọc theo ô mới (PI7). Chỉ đạo của người ra **không** truyền sang người vào. Muốn khác thì gửi lệnh `instructions` sau khi anh ta đã vào sân |
| KH8 | Mục tiêu kèm của anh ta | Đổi thành một cầu thủ cụ thể lúc vào sân theo MM1, trên đội hình đối phương lúc đó. Hai giới hạn PI10 xét lại: lệnh kèm thứ 5 của đội, người kèm thứ 3 của một mục tiêu không hoạt động |
| KH9 | Đối thủ đang kèm người ra | Lệnh `man` của đối phương nhắm vào người ra được xét lại theo MM1 ngay ở khung đó: mục tiêu "theo vị trí" và "ngôi sao" chọn lại trên đội hình mới (thường chính là người vào, cùng ô); "đích danh" lùi về vị trí đã ghi; không tìm được ai thì lệnh không hoạt động. MM13 ("không chuyển sang người khác") chỉ còn áp cho thẻ đỏ |
| KH10 | Nhiệm vụ bóng chết | Engine chọn người đá phạt, phạt đền, phạt góc ở từng quả theo chỉ số (mục 17); chưa có nhiệm vụ chỉ định (7.8 `duties`, giai đoạn 2), nên không có gì để kế thừa. Người vào được xét như mọi người từ quả kế tiếp, kể cả vai trò khi phòng ngự phạt góc |
| KH11 | Thẻ | Sạch. Thẻ của người ra đi theo người ra |
| KH12 | Số áo, tên | Của chính anh ta (6.6), có sẵn nhờ GD8 |
| KH13 | Vị trí lúc vào | Điểm trên đường biên dọc gần ô nhất, ngang vị trí nhà của ô; từ đó chạy vào vị trí (TH3). Giờ nghỉ và khung ăn mừng sau bàn thắng: engine xếp lại cả hai đội, anh ta đứng theo đội hình giao bóng như mọi người. Khung giao bóng sau bàn thắng: anh ta đứng luôn vào chỗ người ra đang đứng trong đội hình giao bóng (`entry` = chỗ đó), không chạy từ đường biên. Thủ môn vào theo RV7: bắt đầu ở vị trí nhà của ô thủ môn |
| KH14 | Trạng thái tức thời | Không bóng, vận tốc 0, không skill đang chạy, không trạng thái tắc bóng |

#### NR – Người ra giữ gì

| Mã | Thứ | Luật |
|---|---|---|
| NR1 | Thống kê | Bàn, kiến tạo, chuyền, rê qua người, cứu thua của người đã ra vẫn nằm trong `matchStats.players` (22.2 TK1), không mất. Thống kê đội (mục 22) tính như cũ |
| NR2 | Thẻ | Ghi trong hồ sơ rời sân `off[]`. Thẻ vàng của người đã ra không liên quan người vào |
| NR3 | Phút thi đấu | `made[]` ghi giây vào và giây ra theo đồng hồ trận (`snapshot.second`). Thời gian đá = ra − vào; người đá chính vào ở giây 0, người còn trên sân ra ở giây kết thúc trận. Đồng hồ trận ngắn hơn 90 phút thật, nên đổi ra phút bằng đúng thang của đồng hồ hiển thị (`getMinutesPlayed`: cả trận = 90 phút; bù giờ không tính cho ai, kể cả thay người trong bù giờ hiệp 1: mốc là 45:00). Cầu thủ bị thẻ đỏ không có trong bảng này (engine không ghi giây nhận thẻ) |
| NR4 | Điểm trận | Engine **chưa có** điểm trận cho từng cầu thủ; khi có thì tính trên phút đã đá. Chưa làm ở đợt này |
| NR5 | EXP (5.8) | Vào sân là "đã đá". EXP ra sân và thưởng kết quả tính theo phút: `tỉ lệ = clamp(phút / 45, 0, 1)`; EXP ra sân = EXP dự bị + (EXP ra sân − EXP dự bị) × tỉ lệ; thưởng thắng / hoà × tỉ lệ; thưởng bàn, kiến tạo, cứu thua giữ đủ; thưởng giữ sạch lưới chỉ cho người đá từ 45 phút. Người đá trọn trận nhận đúng như cũ. Lý do: không để 5 dự bị vào sân phút 89 lấy đủ EXP |
| NR6 | Mục tiêu story theo tên người ghi bàn | Đọc tên cả ở những người đã rời sân |
| NR7 | Rời sân | Rời mô phỏng ngay ở khung áp lệnh, như cầu thủ bị đuổi: không AI, không tranh chấp, không tính việt vị. Đoạn đi ra đường biên là hoạt cảnh của app (TH4) |

#### HM – HLV máy

Mọi con số nằm ở `SUBSTITUTION_BALANCE.ai`. Các giá trị dưới đây là giá trị sau ba lượt đo thử 12 trận (DT, 2026-12-23); cân lại lần nữa khi chạy batch 200 trận (DT4).

| Mã | Luật |
|---|---|
| HM1 | **Điều khiển phe nào:** phe không có người điều khiển (đối thủ sinh tự động, CLB BOT), và phe có người điều khiển đã bật "Trợ lý thay người" (LA5). Mỗi phe mang cờ `auto` trong snapshot. Công tắc tổng `SUBSTITUTION_BALANCE.ai.enabled`: tắt thì không phe máy nào được bật `auto` lúc giao bóng. RV7 không phụ thuộc công tắc này |
| HM2 | **Xét ở mỗi lần dừng** mà phe đó còn lượt thay và còn lần dừng (hoặc là giờ nghỉ). **Không có ngưỡng:** mỗi cầu thủ trên sân có một xác suất bị thay ở lần dừng này. Luật "thể lực dưới 35 % sau phút 60" của plan 2.2 được viết lại thành HM3–HM5. Sau bàn thắng HLV máy chỉ xét **một lần**, ở khung ăn mừng; khung giao bóng ngay sau đó chỉ dành cho lệnh của HLV người (TN4) |
| HM3 | **Nhu cầu thay** của cầu thủ: `nhu cầu = 1,0 × M^1,6 × T × (1 + 0,5 × V × U) + 0,45 × C`. **M** = `clamp(độ mệt / 0,30, 0, 1)` với độ mệt = `1 − (thể lực − sàn) / (trần − sàn)` (sàn, trần ở mục 18). Chia cho `fatigueFull` = 0,30 vì đo trên engine hôm nay một cầu thủ đá trọn trận chỉ mệt tới khoảng 0,25–0,31 (thể lực ~74 xuống ~58–60): HLV máy coi mức đó là "hết sức"; nếu đọc thẳng thang 0–1 thì gần như không bao giờ thay. **T** thời điểm = `0,10 + 0,90 × smoothStep(38, 68, phút)`: phút 20 vẫn có thể thay nhưng hiếm. **C** nguy cơ thẻ = 0 nếu không có thẻ vàng; có thì `(0,35 + 0,65 × độ hăng) × smoothStep(25, 70, phút)`, × 1,25 cho CB, FB, CDM; "độ hăng" là `aiProfile.tendencies.riskTaking` của cầu thủ (0–1, thiếu thì 0,5). **V × U** thế trận: U = `smoothStep(50, 80, phút)` khi tỉ số không hoà; V = 1 cho ST, W, CAM khi đang thua (cần chân mới ở tuyến trên), 1 cho CB, FB, CDM khi đang dẫn (giữ tỉ số), 0,4 cho CM ở cả hai, còn lại 0 |
| HM4 | **Người thay thế:** trong số dự bị được phép vào ô đó (RV4), bốc theo trọng số `độ hợp ô² × (OVR / 100)³`: người hợp nhất dễ được chọn nhất, không chắc chắn. **Lợi ích** = `clamp(0,25 + 0,75 × (OVR vào × độ hợp vào) / OVR ra, 0,3, 1,25)`, cả hai OVR tính ở vị trí của ô: dự bị kém hơn nhiều thì xác suất thay nhỏ đi nhưng không về 0. Độ hợp ô của người ra coi là 1: đội hình trong trận không mang danh sách vị trí đá được của anh ta (chỉ số của anh ta đã bị trừ sẵn nếu đang đá trái vị trí) |
| HM5 | **Xác suất thay ở một lần dừng** = `clamp(0,16 × nhu cầu × lợi ích × cửa, 0, 0,85)`. **cửa** = 2,5 ở giờ nghỉ (không tốn lần dừng); 0,6 khi chỉ còn 1 lần dừng mà phút < 75 (giữ cửa cuối); còn lại 1 |
| HM6 | **Thay đôi, thay ba:** khi lần dừng này đã có ít nhất một người được thay, những người còn lại được xét thêm một lượt với xác suất × 1,6 (cửa đã mở, thay thêm không tốn lần dừng). Không quá số lượt còn lại. Đo với × 2,5 thì hay ra cảnh thay 4 người một lúc, nên hạ xuống |
| HM7 | **Thủ môn:** nhu cầu × 0,05 và phải có thủ môn dự bị; gần như không bao giờ thay thủ môn vì mệt |
| HM8 | **Người vừa vào sân** có độ mệt gần 0 nên xác suất gần 0; không có luật cấm riêng |
| HM9 | **Số ngẫu nhiên:** `createDeterministicSkillRandom(tick + 613, id cầu thủ)` cho từng cầu thủ, thêm dòng riêng cho việc bốc người thay thế. Phe có `auto` tắt không bốc số nào (TN1) |

#### TH – Khung hình và dữ liệu gửi app

```ts
type MatchSubstitutions = { home: MatchSubstitutionSide; away: MatchSubstitutionSide };
type MatchSubstitutionSide = {
  auto: boolean;                 // HLV máy / trợ lý đang điều khiển việc thay người
  assistant?: boolean;           // có khi HLV của phe này đã tự gạt công tắc trợ lý (LA5)
  subsUsed: number;
  subsAllowed: number;           // 5
  subWindowsUsed: number;
  subWindowsAllowed: number;     // 3
  lastWindowFrameId: number | null;
  bench: MatchBenchPlayer[];     // người còn ngồi ghế
  off: MatchDepartedPlayer[];    // người đã bị thay ra
  made: MatchSubstitutionRecord[];
};
type MatchSubstitutionRecord = {
  frameId: number; minute: number; second: number;
  offId: number; onId: number; role: string;
  window: number | null;         // lần dừng thứ mấy; null = giờ nghỉ
  by: "coach" | "assistant" | "ai" | "keeper";
  exit: { fromX: number; fromY: number; toX: number; toY: number };
  entry: { x: number; y: number };
};
```

| Mã | Luật |
|---|---|
| TH1 | Snapshot mang `substitutions` khi trận có ghế dự bị (TN1). Trạng thái đi theo snapshot từ khung này sang khung sau như đội hình, nên server khởi động lại giữa trận không mất |
| TH2 | **Khung áp lệnh** thêm một bản ghi vào `made[]` có `frameId` của chính khung đó. Không có giá trị `EMatchEvent` mới (TN11) |
| TH3 | **Người vào không dịch chuyển tức thời:** anh ta xuất phát ở `entry` (trên đường biên, vận tốc 0) rồi chạy về vị trí theo luật di chuyển thường của khung bóng chết (không nhanh hơn tốc độ chạy về vị trí của mọi người); engine lấy vị trí ban đầu từ `entry`, không từ vị trí nhà. Snapshot của khung áp lệnh là **cuối** khung đó, nên ở đó anh ta đã chạy được một đoạn: app vẽ từ `made[].entry` tới vị trí trong snapshot. Ngoại lệ: giờ nghỉ và khung ăn mừng sau bàn thắng xếp lại cả hai đội; khung giao bóng sau bàn thắng thì `entry` là chỗ của người ra (KH13) |
| TH4 | **Người ra:** app vẽ anh ta đi từ `exit.from` tới `exit.to` (điểm trên đường biên dọc gần nhất) trong khoảng 2,5 giây rồi mờ dần. Server không mô phỏng đoạn này (NR7) |
| TH5 | **Socket `match:substitution`**, phát vào phòng trận trước snapshot của khung đó, mỗi lượt thay một tin, cho cả lệnh của người, HLV máy và RV7: `{ matchId, simulationRunId, frameId, minute, clockLabel, side, by, window, role, off: { id, name }, on: { id, name }, subsUsed, subsAllowed, subWindowsUsed, subWindowsAllowed }` (`role` = ô mà người vào nhận) |
| TH6 | **Gửi cho client** (`toClientMatchSnapshot`): giữ `auto`, bốn con số, `made`, `off` (id, tên, ô, thẻ, giây vào / ra) và `bench` rút gọn: `userPlayerId`, `playerId`, tên, `slug`, vị trí, các vị trí đá được, OVR, thể lực. **Bỏ:** chỉ số chi tiết, hồ sơ AI, skill, chỉ đạo đã lưu của người ngồi ghế. Hai đội thấy ghế của nhau, như bảng đội hình trước trận |
| TH7 | `GET /api/v1/matches/:id` thêm `substitutions` (như TH6) và `pendingSubstitutions` của đội mình: `[{ commandId, offUserPlayerId, onUserPlayerId }]` |
| TH8 | Tua lại: `made` nằm trong mọi snapshot về sau, nên khung nào cũng biết ai đã ra, ai đã vào |

#### LA – Lệnh và API

```ts
type SubstitutionCommandPayload =
  | { offUserPlayerId: number; onUserPlayerId: number }   // một cặp ra / vào
  | { assistant: boolean };                              // bật / tắt trợ lý (LA5)
```

| Endpoint | Việc |
|---|---|
| `POST /api/v1/matches/:matchId/commands` | `{ type: "substitution", payload }`; socket `match:command` cũng nhận |
| `POST /api/v1/matches/:matchId/substitutions` | Alias cho một cặp: body `{ offUserPlayerId, onUserPlayerId }` |
| `DELETE /api/v1/matches/:matchId/commands/:commandId` | Huỷ một lệnh thay người đang chờ của đội mình. Đã áp hoặc không có: `command_not_found` |
| `GET /api/v1/matches/:id` | TH7 |

| Mã | Luật |
|---|---|
| LA1 | **Thời điểm áp:** `MATCH_COMMAND_TIMING.substitution = { applyAt: "dead_ball" }` (loại lệnh đầu tiên dùng chế độ này). Lệnh đến hạn khi `getSubstitutionStoppage` trả về một lần dừng **và** đội còn lần dừng, hoặc đó là giờ nghỉ, hoặc đội vừa áp lệnh ở khung liền trước (TN4) |
| LA2 | **Giới hạn tần suất:** không dùng luật "1 lệnh mỗi 5 khung" (một lần dừng cần gửi được vài cặp liền nhau). Thay bằng: số lệnh đang chờ + số lượt đã dùng không quá 5; mỗi đội tối đa 20 lệnh `substitution` được nhận trong một trận, tính cả lệnh bị thay và bị huỷ (`rate_limited`) |
| LA3 | **Thay lệnh đang chờ** (TN7): `match:command_accepted` kèm `replacedCommandIds`. **Huỷ:** `match:command_cancelled` `{ commandId }` |
| LA4 | **Replay:** chỉ lệnh đã áp vào replay log, kèm `frameId`. Replay log có thêm `substitutions` lúc giao bóng (ghế hai đội, cờ `auto`). `replayMatch` phát lại ra cùng hash (TN10) |
| LA5 | **Trợ lý thay người:** `{ assistant: true }` giao việc thay người của đội mình cho HLV máy từ lần dừng kế tiếp; `false` lấy lại. Mặc định tắt. Lệnh của HLV vẫn được nhận khi trợ lý bật và áp trước (TN12) |
| LA6 | **Cùng lần dừng với `tactics` / `instructions`:** các lệnh áp theo thứ tự nhận, như hôm nay. `tactics` áp cho những người đang trên sân; người vào sau nhận chiến thuật đang có hiệu lực (KH2). `instructions` chỉ dành cho người đang trên sân: nhắc người còn ngồi ghế thì bị từ chối như hôm nay; chỉ đạo cho dự bị đặt ở trang Đội hình (theo anh ta vào sân, KH7) hoặc gửi sau khi anh ta đã vào. `instructions` nhắc người đã bị thay ra trước khi lệnh được áp: không có tác dụng |
| LA7 | Lệnh bị bỏ lúc áp (TN9) báo qua `match:command_rejected` với `commandId` của lệnh đó; lệnh đã áp báo `match:command_applied` như các loại lệnh khác, cộng `match:substitution` (TH5) |

Lý do từ chối mới (thêm vào bộ có sẵn `match_not_found`, `not_in_progress`, `not_your_match`, `unsupported_type`, `invalid_payload`, `rate_limited`); thông báo bằng tiếng Việt:

| Lý do | Khi nào |
|---|---|
| `no_bench` | Trận không có ghế dự bị (GD1, GD2) |
| `player_not_on_pitch` | Người ra không ở trên sân (đã bị thay, không thuộc đội) |
| `player_sent_off` | Người ra đã nhận thẻ đỏ (RV1) |
| `player_not_on_bench` | Người vào không ngồi ghế: đã vào sân, đã bị thay ra, không thuộc ghế của trận (RV2) |
| `no_substitutions_left` | Đã dùng + đang chờ = 5 (TN2) |
| `no_windows_left` | Hết 3 lần dừng và giờ nghỉ đã qua (TN6) |
| `keeper_required` | Ô thủ môn cần thủ môn khi ghế còn thủ môn (RV4) |
| `keeper_only_in_goal` | Thủ môn dự bị vào ô không phải thủ môn (RV4) |
| `command_not_found` | Huỷ lệnh không còn chờ |
| `match_ended` | Lệnh còn chờ khi trận kết thúc (chỉ báo lúc áp) |

#### GT – Giao diện (mobile; đợt này chỉ là yêu cầu, làm ở bước 44.9)

| Mã | Màn | Hiển thị |
|---|---|---|
| GT1 | Trong trận, ngăn "Điều chỉnh trong trận" | Thẻ "Thay người": đầu thẻ ghi "Lượt 2/5 · Lần dừng 1/3"; danh sách người trên sân (thể lực hiện tại, thẻ, số áo) và ghế dự bị (thể lực, vị trí, OVR). Chọn một người trên sân thì mỗi dự bị hiện độ hợp với ô đó, cùng màu với trang Đội hình |
| GT2 | Xếp lệnh | Chạm người trên sân → chạm người dự bị → "Thay ở lần bóng chết tới". Xếp được nhiều cặp; app ghi rõ các cặp áp trong cùng một lần dừng chỉ tính 1 lần dừng |
| GT3 | Trạng thái của lệnh | "Đang chờ bóng chết" kèm nút Huỷ → "Đã vào sân phút 63" hoặc "Không thực hiện: <lý do>". Nguồn: `match:command_accepted`, `match:command_applied`, `match:command_rejected`, `match:command_cancelled`, và `pendingSubstitutions` khi mở lại app |
| GT4 | Trên sân | Bảng thông báo thay người của cả hai đội (từ `match:substitution`); người ra đi ra đường biên (TH4), người vào chạy từ biên vào; mũi tên xanh / đỏ cạnh tên trong danh sách cầu thủ |
| GT5 | Trang Đội hình (đã làm 2026-12-25, mục 6.7) | 7 ô dự bị do HLV xếp; GD3 dùng lựa chọn của HLV. Chỉ đạo cá nhân cho dự bị (đã lưu được từ 7.8) ghi chú "Có tác dụng khi vào sân" |
| GT6 | Công tắc "Trợ lý tự thay người" | Gửi LA5; hiện rõ trạng thái đang bật |
| GT7 | Hết lượt / hết lần dừng | Nút mờ kèm lý do. Hết lần dừng trong hiệp một: "Sẽ thay ở giờ nghỉ" |
| GT8 | Cảnh báo trước khi xếp lệnh | Đá trái vị trí (RV5); ô thủ môn (RV4); người ra đang có thẻ vàng thì ghi chú để HLV biết |
| GT9 | Cuối trận | Danh sách thay người kèm phút; EXP ghi rõ phần tính theo phút (NR5) |

Bản dựng mobile (2026-12-23), những chỗ làm khác bảng trên:

- GT1: thẻ "Thay người" là thẻ thứ ba của bảng "Chiến thuật" trong trận, cạnh "Đội" và "Cá nhân". Đầu thẻ ghi hai con số riêng, "Lượt thay đã dùng 2/5" và "Lần dừng đã dùng 1/3" (quy tắc giao diện không dùng dấu chấm giữa). Độ hợp tính bằng đúng hàm của trang Đội hình (`positionFit`), không phải `getSlotFit` của HLV máy; dưới 88% thì chữ nhạt như trang Đội hình. Chọn người dự bị trước thì mỗi ô trên sân hiện độ hợp của anh ta. Đội không có ai trên ghế (đội chỉ có 11 thẻ): thẻ chỉ ghi lý do, không có danh sách và công tắc.
- GT2: nút gửi nằm ở chân bảng, phía trên là cặp đang chọn; chạm lại để bỏ chọn. Đã chọn ô trên sân thì người dự bị không được vào ô đó (RV4) bị mờ kèm lý do.
- GT3: "Đã vào sân phút N" đọc từ `substitutions.made` của khung đang chiếu, nên khớp với sân và còn đủ khi mở lại app; danh sách gồm cả lượt của trợ lý và RV7 (có ghi chú). `match:command_applied` tới trước khung một nhịp nên app chỉ dùng nó để ẩn nút Huỷ. Lệnh bị bỏ lúc socket rớt: app nhận ra khi lần đọc `GET /matches/:id` sau đó không còn thấy lệnh trong `pendingSubstitutions` lẫn `made`, và ghi "Không thực hiện" với lời chung. Lệnh còn chờ khi hết trận ghi "Không thực hiện" với lý do `match_ended` (TC10).
- LA / GT3, lời từ chối: app có lời riêng (hai ngôn ngữ) cho từng mã lý do. Trước 2026-12-23 bộ lọc lỗi của server trả HTTP dạng `{ status_code, message, data }`, không có `reason`, nên với lỗi HTTP app dò mã theo nguyên văn lời server (`src/i18n/serverRefusals.ts`, test giữ khớp); mã hay lời app không biết thì hiện nguyên văn lời server. Nay lỗi HTTP có `reason` (ER1); app nên đọc `reason` trước rồi mới dò nguyên văn (chưa làm).
- **ER1, dạng lỗi HTTP (2026-12-23, `src/common/filters/exception.filter.ts`):** mọi lỗi trả `{ status_code, message, data: null }`; lỗi từ chối có mã thì thêm `reason` (chuỗi) và `retryAfterFrames` (số) khi có, ở mọi môi trường. `stack` và nguyên văn của lỗi bất ngờ (không phải lỗi HTTP, ví dụ lỗi SQL) chỉ gửi khi `NODE_ENV` là `development` hoặc `test`; môi trường khác, hoặc không đặt `NODE_ENV`, lỗi bất ngờ trả "internal server error" và được ghi log ở server. Test: `apps/server/test/exception-filter.test.js`.
- GT4: bảng thông báo đọc từ `made` của khung đang chiếu (bản ghi có `frameId` của khung đó), đặt ở chân sân vì đầu sân là bảng của trọng tài trong cùng khung, hiện khoảng 3,5 giây. `match:substitution` chỉ dùng để đọc lại `GET /matches/:id` (KH7: danh sách "Cá nhân" có người mới). Người ra: áo và số của anh ta đi từ `exit.from` tới `exit.to` trong 2,5 giây rồi mờ trong 0,4 giây, kèm mũi tên đỏ. Người vào là cầu thủ của khung, ở vị trí khung đưa, mang mũi tên xanh trong lúc người kia đi ra. Thay ở giờ nghỉ (`window = null`): chỉ có bảng, không ai đi ra hay chạy vào.
- GT6: công tắc ghi "Đang giao cho trợ lý…" / "Đang lấy lại việc thay người…" cho tới khi khung báo `auto` đúng như vừa đặt.
- GT7: thêm trường hợp hết lượt vì lệnh đang chờ ("đã dùng X, đang chờ Y; huỷ một lệnh đang chờ để đổi người").
- GT8: cảnh báo trái vị trí khi độ hợp dưới 88%; thay ô thủ môn khi ghế hết thủ môn thì báo cầu thủ đó sẽ đứng trong khung thành; lệnh trùng cầu thủ với lệnh đang chờ thì báo nó thay cho lệnh kia (TN7).
- GT9: danh sách của cả hai đội, có dấu màu đội. Phút đã đá = hiệu các phút hiển thị trong `made[].minute`, lệch server (tính theo giây) tối đa 1 phút; ghi chú "EXP tính theo phút" hiện ở người đá dưới 45 phút.
- Số áo (GD8): lấy một lần khi mở trận (`GET /teams/matches/:id/appearance`), giữ suốt phiên; tắt app mở lại thì hỏi lại.

#### TC – Bảng tình huống

| # | Tình huống | Kết cục | Luật |
|---|---|---|---|
| 1 | Lệnh gửi khi bóng đang sống | Nằm chờ; áp ở lần dừng kế tiếp | TN6 |
| 2 | Lệnh gửi đúng lúc bóng chết (khung mới nhất là một lần dừng) | Áp ngay ở khung kế tiếp | TN3 |
| 3 | Hai, ba lệnh đến hạn trong cùng một lần dừng | Tốn 2, 3 lượt và 1 lần dừng | TN4 |
| 4 | Sau bàn thắng: một lệnh áp ở khung ăn mừng (bóng về giữa sân), lệnh gửi trong lúc ăn mừng áp ở khung giao bóng | Vẫn 1 lần dừng; người vào ở khung giao bóng đứng sẵn trong đội hình (KH13) | TN4 |
| 5 | Hai đội cùng thay trong một lần dừng | Mỗi đội tốn lần dừng của mình | TN4 |
| 6 | Lệnh gửi trong hiệp một khi đội đã hết 3 lần dừng | Được nhận, áp ở giờ nghỉ | TN6 |
| 7 | Lệnh gửi trong hiệp hai khi đội đã hết 3 lần dừng | Từ chối `no_windows_left` | LA |
| 8 | Lệnh thứ 6 (đã dùng + đang chờ = 5) | Từ chối `no_substitutions_left` | TN2 |
| 9 | Lệnh đang chờ khi còi hết hiệp một, hoặc gửi trong giờ nghỉ | Áp ở khung mở đầu hiệp hai, không tính lần dừng | TN5 |
| 10 | Lệnh đang chờ khi còi mãn cuộc | Bị bỏ, báo `match_ended`, không ghi log | TN9 |
| 11 | Trọng tài thổi phạt đền khi lệnh đang chờ | Chờ qua quả phạt đền; áp ở lần dừng sau đó (ví dụ khung ăn mừng nếu thành bàn) | TN3 |
| 12 | Người ra nhận thẻ đỏ trước khi lệnh được áp | Lệnh bị bỏ `player_sent_off`; người dự bị vẫn dùng được cho lệnh khác; đội thiếu người | RV1, TN9 |
| 13 | Người ra nhận thẻ vàng trước khi lệnh được áp | Vẫn thay; thẻ đi theo người ra | NR2 |
| 14 | Thủ môn bị thẻ đỏ, đội còn lượt, còn lần dừng, còn thủ môn dự bị | Thủ môn dự bị vào gôn, một cầu thủ khác rời sân theo xác suất | RV7 |
| 15 | Như 14 nhưng lỗi trong vòng cấm | Đổi thủ môn trước quả phạt đền | RV7 |
| 16 | Thủ môn bị thẻ đỏ, thiếu một điều kiện | CB gần nhất vào gôn như hôm nay; tới giờ nghỉ có thể thay thủ môn dự bị vào ô đó | RV7, RV8 |
| 17 | Lệnh "thủ môn ra, thủ môn dự bị vào" đang chờ thì thủ môn bị thẻ đỏ | Lệnh bị bỏ (12); RV7 tự đưa thủ môn dự bị vào | TN12 |
| 18 | Đưa cầu thủ thường vào ô thủ môn khi ghế còn thủ môn | Từ chối `keeper_required` | RV4 |
| 19 | Ghế hết thủ môn, thay thủ môn bằng cầu thủ thường | Được; anh ta đá ô thủ môn với chỉ số của mình | RV4 |
| 20 | Thủ môn dự bị vào ô ngoài khung thành | Từ chối `keeper_only_in_goal` | RV4 |
| 21 | Người vào đã vào sân, hoặc đã bị thay ra | Từ chối `player_not_on_bench` | RV2, TN8 |
| 22 | Người ra đã rời sân vì lệnh khác, HLV máy hoặc RV7 trước khi lệnh được áp | Lệnh bị bỏ `player_not_on_pitch` | TN9 |
| 23 | Lệnh mới có cùng người ra với lệnh đang chờ | Thay lệnh cũ | TN7 |
| 24 | Lệnh mới có cùng người vào với lệnh đang chờ | Thay lệnh cũ | TN7 |
| 25 | Huỷ lệnh đang chờ | Gỡ khỏi hàng đợi; lượt đang chờ được trả lại | LA3 |
| 26 | Huỷ lệnh đã áp | `command_not_found`; không hoàn tác | TN7 |
| 27 | Đội 10 người thay người | Vẫn 10 người | RV3 |
| 28 | Người vào sân rồi bị thay ra | Được, tốn thêm lượt; anh ta không vào lại | TN8 |
| 29 | Người vào sân nhận thẻ đỏ | Đội thiếu người như mọi thẻ đỏ; lượt đã dùng không trả lại | – |
| 30 | Trận không có ghế (đội 11 người, trận cũ) | Từ chối `no_bench` | GD2 |
| 31 | Dự bị bị bán giữa lúc lưu đội hình và lúc tạo trận | Không có trên ghế; ghế lấy người kế tiếp | GD6 |
| 32 | Dự bị bị bán khi trận đang đá | Vẫn dùng được trong trận; không nhận EXP | GD6 |
| 33 | HLV mất kết nối | Lệnh đã nhận vẫn áp; không ai thay hộ, trừ khi trợ lý đã bật; RV7 vẫn chạy | HM1 |
| 34 | Server khởi động lại giữa trận | Trạng thái thay người nằm trong snapshot; lệnh đang chờ nằm trong runtime như mọi lệnh HLV | TH1 |
| 35 | `tactics` và `substitution` trong cùng lần dừng | Người vào nhận chiến thuật mới | LA6, KH2 |
| 36 | `instructions` cho người còn ngồi ghế | Từ chối như hôm nay; đặt ở trang Đội hình hoặc gửi sau khi vào sân | LA6 |
| 37 | Người vào có chỉ đạo đã lưu không hợp ô mới | Chỉ đạo đó không có tác dụng ở trận này | KH7, PI7 |
| 38 | Người vào có lệnh kèm 1 đối 1 đã lưu | Mục tiêu được chọn lúc vào sân; vượt giới hạn thì không hoạt động | KH8 |
| 39 | Đối thủ đang kèm 1 đối 1 người bị thay ra | Mục tiêu chọn lại, thường là người vào | KH9 |
| 40 | Người ra là người lẽ ra đá quả bóng chết này | Thay trước, chọn người đá sau | TN12 |
| 41 | Ghi bàn rồi bị thay ra | Bàn vẫn tính; mục tiêu story theo tên vẫn đọc được | NR1, NR6 |
| 42 | Phát lại trận có thay người | Cùng hash từng khung | TN10 |
| 43 | HLV máy: cầu thủ rất mệt ở phút 70 | Xác suất cao ở mỗi lần dừng, không chắc chắn | HM3–HM5 |
| 44 | HLV máy: cầu thủ còn sung sức ở phút 20 | Xác suất rất nhỏ, công thức không cấm | HM3 |
| 45 | HLV máy: ghế chỉ còn người kém hoặc trái vị trí | Lợi ích thấp nên ít thay; không ai được phép vào ô thì không thay | HM4 |
| 46 | Trợ lý bật và HLV gửi lệnh trong cùng lần dừng | Lệnh của HLV áp trước; trợ lý xét trên số lượt còn lại | TN12, LA5 |
| 47 | Gửi lệnh cho đội đối thủ | Từ chối `not_your_match` như hôm nay | – |
| 48 | Trận kết thúc | `matches.home_lineup` lưu những người có mặt cuối trận như hôm nay; `latest_snapshot.substitutions` giữ người đã ra và phút; EXP theo NR5 | NR3, NR5 |
| 49 | Chấn thương | Engine chưa có chấn thương: không có tình huống | – |
| 50 | Hiệp phụ, luân lưu | Engine chưa có: không có tình huống | – |

#### DT – Đo và mục tiêu

| Mã | Việc |
|---|---|
| DT1 | `npm run sim:batch` mặc định (không ghế): **hash mọi trận giống hệt baseline** (TN1) |
| DT2 | Trung tính khi có ghế: cùng seed, một nhánh có ghế + HLV máy tắt, một nhánh không ghế: từng khung giống nhau sau khi bỏ trường `substitutions` |
| DT3 | Phát lại: mọi trận có thay người (lệnh của người và HLV máy) phát lại ra cùng hash |
| DT4 | `npm run sim:batch -- --subs`, 200 trận, so với nhánh không thay cùng seed, theo bảng dưới |

| Chỉ số | Mục tiêu |
|---|---|
| Lượt thay mỗi phe máy mỗi trận | 3,0–4,5 (bóng đá thật với luật 5 lượt: khoảng 4) |
| Lần dừng dùng mỗi phe | 1,8–3,0; không trận nào quá 3; không trận nào quá 5 lượt |
| Thời điểm thay | ≥ 65 % số lượt trong phút 55–85; ≤ 8 % trước giờ nghỉ; 5–20 % ở giờ nghỉ |
| Thể lực trung bình của 10 cầu thủ ngoài thủ môn, phút 75–90 | Cao hơn nhánh không thay ≥ 4 điểm |
| Bàn thắng mỗi trận | Trong 2,2–3,2; tỉ lệ bàn sau phút 75 không tăng quá 3 điểm phần trăm |
| Sút, chuyền, lỗi, việt vị mỗi trận | Lệch không quá 5 % so với nhánh không thay |
| RV7 | Mọi trận thủ môn bị đuổi mà đủ ba điều kiện đều có thủ môn dự bị vào ở chính lần dừng đó |

**Đã kiểm 2026-12-23, trên bản sao ngoài repo** (phần server của Phase 44 chưa nằm trong `apps/server`; xem plan.md Phase 44):

- **DT1, DT2:** 8 trận trọn vẹn, seed 20261223 (4 trận cầu thủ thường, 4 trận có skill 0,45 và style), 2 939 khung, so từng khung với code gốc ở commit `91aa0b9`. Không ghế: giống hệt cả 2 939 khung, không khung nào có trường `substitutions`. Có ghế 7 người mỗi đội, HLV máy tắt, không lệnh nào: giống hệt cả 2 939 khung sau khi bỏ trường `substitutions`, không lượt thay nào được dùng. Chưa chạy `sim:batch` 200 trận với baseline.
- **DT3:** các test phát lại (lệnh của người, HLV máy, trợ lý) ra cùng hash từng khung.
- **DT4:** chưa chạy.

**Đo thử 2026-12-23** (chưa phải DT4): 6 cặp đấu × 2 nhánh = 12 trận trong một tiến trình, seed 20261223, không skill, hai phe đều do HLV máy thay ở nhánh bật. Ba lượt, mỗi lượt đổi vài con số của `SUBSTITUTION_BALANCE.ai`; lượt 3 là bộ số đang nằm trong code (HM3–HM6). Mẫu 6 trận mỗi nhánh rất nhỏ: chỉ đủ để thấy hướng, không đủ để kết luận về bàn thắng.

| Chỉ số | Nhánh tắt | Lượt 1 | Lượt 2 | Lượt 3 (đang dùng) |
|---|---|---|---|---|
| `perStoppage` · `companionBoost` · T | – | 0,11 · 2,5 · 40–72 | 0,12 · 1,4 · 38–68 | 0,16 · 1,6 · 38–68 |
| Lượt thay mỗi phe mỗi trận (ít nhất–nhiều nhất) | 0 | 3,33 (0–5) | 2,5 (0–5) | 2,75 (1–5) |
| Phe không thay lượt nào (trên 12) | 12 | 1 | 2 | 0 |
| Lần dừng dùng mỗi phe | 0 | 1,67 | 1,42 | 1,5 |
| Phút thay trung bình | – | 75,8 | 73,1 | 70,6 |
| Số lượt theo phút: 0–45 · 45–60 · 60–75 · 75–90+ | – | 0 · 3 · 16 · 21 | 0 · 3 · 13 · 14 | 0 · 4 · 13 · 16 |
| Thay ở giờ nghỉ | – | 0 | 0 | 0 |
| Thể lực trung bình ngoài thủ môn, phút 75–90 | 67,97 | 69,67 | 69,2 | 69,54 |
| Độ mệt trung bình, phút 75–90 | 0,224 | 0,178 | 0,184 | 0,177 |
| Bàn thắng mỗi trận (sau phút 75) | 1,5 (0) | 1,5 (0,17) | 1,83 (0,5) | 1,83 (0,5) |
| Độ hợp ô trung bình của người vào (số lượt đúng vị trí / tổng) | – | 0,75 (23/40) | 0,73 (17/30) | 0,77 (21/33) |
| Thể lực của người ra so với đầy bình | – | 88 % | 89 % | 89 % |

Đọc kết quả so với bảng mục tiêu:

- **Lượt thay** 2,75 mỗi phe, dưới mục tiêu 3,0–4,5; **lần dừng** 1,5, dưới mục tiêu 1,8–3,0. Tăng `perStoppage` kéo cả hai lên; chưa tăng tiếp vì mẫu quá nhỏ để cân theo.
- **Thời điểm:** lượt 3 có 33/33 lượt thay nằm trong phút 55–85 (mục tiêu ≥ 65 %), không lượt nào trước giờ nghỉ (mục tiêu ≤ 8 %); không trận nào quá 5 lượt hay quá 3 lần dừng.
- **Giờ nghỉ:** 0 lượt trong cả ba lượt đo, mục tiêu 5–20 %. Đã soi riêng 12 phe ở khung giờ nghỉ với bộ số lượt 3: HLV máy có xét, cầu thủ dễ bị thay nhất của mỗi phe có xác suất 0,03–0,10, kỳ vọng 0,23–0,46 lượt mỗi phe (cả 12 phe khoảng 3,6 lượt), nhưng không số ngẫu nhiên nào rơi dưới xác suất. Ba lượt đo dùng chung seed nên số ngẫu nhiên ở giờ nghỉ của ba lượt là một (hiệp một giống hệt nhau), không phải ba mẫu độc lập. Mẫu này chưa nói được gì về giờ nghỉ; xem lại ở DT4 và cân `window.halfTime` (đang 2,5) nếu vẫn thấp.
- **Thể lực phút 75–90:** chỉ cao hơn nhánh tắt 1,2–1,7 điểm, mục tiêu "≥ 4 điểm" **không đạt được với engine hôm nay**: cả trận một cầu thủ chỉ mất khoảng 15 điểm thể lực (~74 xuống ~58–60), nên thay 3 trong 10 người không thể nâng trung bình 4 điểm. Mục tiêu này cần viết lại theo độ mệt (ví dụ độ mệt trung bình giảm ≥ 0,04; lượt 3 giảm 0,047) hoặc chờ engine hao thể lực mạnh hơn.
- **DT4 (batch 200 trận) chưa chạy**; công tắc `SUBSTITUTION_BALANCE.ai.enabled` vẫn **tắt** cho tới khi chạy xong.

#### Để sau (đã liệt kê, chưa làm ở đợt này)

| Việc | Ghi chú |
|---|---|
| Hiệp phụ | Lượt thứ 6, lần dừng thứ 4 (plan 2.2), khi engine có hiệp phụ |
| ~~Bù giờ, thời lượng thay người~~ | Đã làm ngày 2026-12-25: mục 25.43 |
| Điểm trận từng cầu thủ, bảng `match_player_stats` | NR4 |
| Đổi ô, đổi sơ đồ khi thay | Plan 2.3 |
| Người ra đi bộ ra biên trong mô phỏng | Đợt này là hoạt cảnh của app (TH4) |
| Chấn thương buộc thay người | Chưa có chấn thương trong engine |

### 7.10 Lời hô, đổi sơ đồ trong trận và điều HLV được báo lại (2027-01-01)

> Yêu cầu: suggest.md mục 4, E33, E34, E41, E42. Luật đã chốt ở plan 2.1, 2.3, 2.5 và mục 10 (trận không bao giờ dừng vì một lệnh).
>
> Mã luật: HH (lời hô), DO (đổi sơ đồ), YD (ý đồ của đội), PH (phản hồi sau thay đổi). Trận không có hai lệnh mới cho hash giống hệt baseline; có lệnh thì phát lại từ seed + log lệnh ra đúng trận đó, kể cả chạy tiếp từ khung lưu JSON.

#### HH – Lời hô

| Mã | Luật | Trạng thái |
|---|---|---|
| HH1 | Ba lời hô: `push_up` "Dồn lên", `keep_ball` "Giữ bóng", `press_now` "Áp sát ngay". Lệnh `shout` đi qua hàng đợi 2.1, có hiệu lực ở khung kế tiếp, ghi vào replay log | ✅ |
| HH2 | Kéo dài 40 khung (`durationFrames`, khoảng 9,5 phút trận) rồi tự hết | ✅ |
| HH3 | Mỗi đội một lời hô trong 80 khung (`cooldownFrames`, khoảng 19 phút trận), bất kể lời nào. Hô sớm: 429 `rate_limited` kèm `retryAfterFrames` | ✅ |
| HH4 | Tác dụng là **delta đặt lên trên** chiến thuật của HLV trong lúc chạy một khung: mạo hiểm, nhịp, trực diện, sút, pressing, chiều cao hàng thủ, cự ly, người trong vòng cấm, tốc độ chạy. Kèm chỉ đạo chung bằng đúng các nhóm của 7.8 (`push_up`: dâng cao + sút nhiều; `keep_ball`: sút ít, rê ít, chuyền an toàn, cân nhắc như lối chơi Kiểm soát bóng; `press_now`: áp sát + kèm sát). Chỉ đạo cá nhân HLV đã đặt cho một người luôn thắng lời hô. AI vẫn tự cân nhắc, không hành động nào bị ép | ✅ |
| HH5 | Ghi khung ra thì chiến thuật, chỉ đạo, hồ sơ AI trở lại **đúng bản của HLV**; thứ duy nhất còn lại là thể lực. Cái giá: hao thể lực × 1,35 (`push_up`), × 0,95 (`keep_ball`), × 1,6 (`press_now`); `keep_ball` mất lãnh thổ và cú sút | ✅ |

Đo bằng cặp: từ cùng một khung, 40 khung tiếp theo được đá hai lần, có và không có lời hô (`node scripts/sim-coach.js --matches 80 --seed 20261217`, 319 cặp mỗi lời; `se` = số lần sai số chuẩn).

| Lời hô | Đúng hướng mong muốn | Cái giá | Không đổi rõ |
|---|---|---|---|
| Dồn lên | Hàng thủ 33,2 → 36,3 m (5,9 se); bóng ở phần sân đối phương 49,9 → 53,2% (2,4 se); sút 0,70 → 0,82 (2,0 se); người trong vòng cấm 0,54 → 0,65 (2,0 se) | Thể lực mất 1,78 → 2,46 (19 se) | Bàn thua, sút phải nhận |
| Giữ bóng | Kiểm soát 50,0 → 53,8% (3,6 se); đường chuyền 6,8 → 8,3 (7,9 se); chuyền chính xác 79,8 → 84,8% (4,3 se) | Sút 0,70 → 0,50 (−3,8 se); lãnh thổ 49,9 → 46,4% (−2,4 se) | Thể lực chỉ đỡ 0,12 |
| Áp sát ngay | Người gần nhất cách người cầm bóng 6,04 → 5,45 m (−3,9 se); sút phải nhận 0,67 → 0,53 (−2,8 se); hàng thủ +3,2 m (5,8 se) | Thể lực mất 1,78 → 3,01 (33 se) | **Số lần đoạt bóng 2,58 → 2,59 (0,2 se)**; kiểm soát bóng −2,0 điểm (−2,0 se) |

Seed 20261216 (240 cặp) cùng hướng ở số đo chính: hàng thủ +3,1 m, khoảng cách áp sát −0,65 m, kiểm soát +3,1 điểm; cú sút của "Dồn lên" và cú sút phải nhận của "Áp sát ngay" ở seed này không khác rõ (0,4 và 0,8 se). 40 khung **sau** khi hết hiệu lực (seed 20261216, 150 cặp): thể lực mất thêm +0,04 / −0,03 / +0,01, tức là hết. Hàng thủ sau "Dồn lên" còn cao hơn 2,6 m (3,1 se) và cú sút còn +0,20 (2,4 se): chiến thuật đã trả về đúng từng con số (test), phần này là thế trận đang có nối tiếp và nhiễu mẫu, chưa tách được.

#### DO – Đổi sơ đồ

| Mã | Luật | Trạng thái |
|---|---|---|
| DO1 | Lệnh `formation` với một trong sáu sơ đồ. Áp ở khung kế tiếp; nếu khung vừa rồi có người bị đuổi thì đợi một khung | ✅ |
| DO2 | **Ai vào ô nào:** ghép cả mười người sao cho tổng chi phí nhỏ nhất: đúng nghề (CB, FB, CM, W, ST), gần bên cũ, chỉ số hợp tuyến. CDM và CAM vào ô tiền vệ giữa thì vẫn đá như CDM, CAM. Thủ môn giữ nguyên | ✅ |
| DO3 | **Không ai nhảy chỗ:** vị trí nhà dời đều trong 10 khung (`shiftFrames`, khoảng 2,4 phút trận); người chạy tới bằng tốc độ bình thường | ✅ |
| DO4 | Đổi lại đúng sơ đồ lúc giao bóng thì trả về đúng các ô HLV đã tự kéo lúc đó | ✅ |
| DO5 | Thiếu người: bảng riêng cho 10 người (4-4-1, 4-3-2, 3-5-1, 3-4-2, 4-4-1 hai cánh thấp, 5-3-1); dưới 10 người bỏ dần, giữ hàng thủ và một người phía trên. Bị đuổi giữa lúc đang dời thì chốt chỗ ngay | ✅ |
| DO6 | Style và chỉ đạo cá nhân được xét lại theo ô mới; cái không dùng được thì cất đi, về ô cũ thì có lại. Lệnh kèm người giữ nguyên mục tiêu | ✅ |
| DO7 | Người vào thay giữa lúc đang dời thì đi tiếp đoạn đường của người ra | ✅ |
| DO8 | **Chỉ đổi trận này.** Khác với lệnh `tactics` (7.4: áp dụng trong trận là lưu luôn cho đội, giữ nguyên như cũ), sơ đồ đã lưu **không** bị đổi: nó gắn với 11 ô và toạ độ HLV đã xếp, ghi đè sẽ làm mất bản xếp đó. App nói rõ điều này ngay dưới tiêu đề | ✅ |

Đo: 10 trận × 5 sơ đồ, 15 khung sau lệnh: tốc độ p99 9,33 m/s, lớn nhất 11,6 m/s (8.184 mẫu); đá thường p99 9,54, lớn nhất 18,9 m/s (39.600 mẫu). Cả hai đều gồm các khung chạy về vị trí bóng chết. Hàng thủ đúng 3 / 4 / 5 người sau khi đổi (test).

#### YD – Ý đồ của đội

| Mã | Luật | Trạng thái |
|---|---|---|
| YD1 | Nguồn là `attackingIntent.teamIdea` của engine (25.48), đọc từ khung đã sinh. Engine không đọc ngược lại | ✅ |
| YD2 | Chỉ hiện khi cùng một ý đồ đã giữ 3 khung, và dòng đang hiện đứng ít nhất 8 khung mới nhường chỗ | ✅ |
| YD3 | Mất bóng dưới 5 khung thì giữ dòng; từ 5 khung thì bỏ | ✅ |
| YD4 | Câu chữ: "Đang phản công", "Đang dồn biên trái / phải", "Đang chuyển bóng sang cánh trái / phải", "Đang kéo giãn hàng thủ đối phương", "Đang dồn người vào vòng cấm", "Đang giữ bóng chờ cơ hội" | ✅ |
| YD5 | **Chỉ HLV của chính đội đó nhận được**, qua phòng `user:<id>`, không bao giờ qua phòng trận. Chỉ gửi khi nội dung đổi, ngay trước snapshot của khung đó; app hiện khi khung đó lên màn hình | ✅ |
| YD6 | Trạng thái nằm trong Redis runtime, nên `GET /matches/:id` trả lại đúng bản cuối (`coach`) sau khi kết nối lại hoặc server khởi động lại | ✅ |

Đo 10 trận: ý đồ thô đổi sau trung vị 3 khung, dòng trên màn hình đứng trung vị 9 khung (khoảng 6 giây), ngắn nhất 5; có dòng ở 51% số khung (phần lớn còn lại là lúc đối phương có bóng); khoảng 30 tin mỗi đội mỗi trận (không tính tin do lệnh).

#### PH – Phản hồi sau thay đổi

| Mã | Luật | Trạng thái |
|---|---|---|
| PH1 | Mở khi một lệnh `tactics`, `formation`, `shout` của đội được áp. Nói ngay đội đang đổi gì; với chiến thuật là tối đa 3 khác biệt lớn nhất của số engine. Áp lại đúng chiến thuật cũ thì không có gì để báo | ✅ |
| PH2 | So **cùng độ dài** trước và sau: 10 phút bóng sống mỗi bên, ít nhất 5. Đầu trận hoặc cuối trận không đủ 5 phút: "Chưa rõ", nói rõ vì quá ngắn | ✅ |
| PH3 | Số liệu thật: kiểm soát bóng, tỉ lệ bóng ở phần sân đối phương, cú sút, cú sút phải nhận. "Tốt hơn" / "Kém hơn" chỉ khi chênh lệch vượt 2 lần độ lệch thường thấy của hai khoảng 10 phút liền nhau **khi không ai đổi gì**; còn lại "Chưa rõ hiệu quả" | ✅ |
| PH4 | Câu chữ là điều quan sát được: app ghi "chưa chắc do thay đổi này mà ra" | ✅ |
| PH5 | Thay đổi mới thay bản theo dõi cũ | ✅ |

Chuẩn: 80 trận, 560 cặp khoảng 10 phút không có thay đổi: độ lệch chuẩn kiểm soát 21 điểm %, lãnh thổ 27,5 điểm %, hiệu số cú sút 1,58. Kiểm lại ở seed khác (20261217, 420 cặp, không ai đổi gì): báo nhầm "tốt hơn" hoặc "kém hơn" ở 13,1% (chiến thuật, sơ đồ), 13,8% (dồn lên), 2,2% (giữ bóng), 5,7% (áp sát). Sau lời hô thật (30 trận, 60 lần mỗi lời): "Dồn lên" 9 tốt hơn, 3 kém hơn, 48 chưa rõ; "Giữ bóng" 0 / 2 / 58; "Áp sát ngay" 1 / 1 / 58. **Giới hạn:** tác dụng của một lời hô nhỏ hơn nhiều so với dao động tự nhiên của 10 phút bóng, nên phần lớn là "Chưa rõ" kèm số liệu; đó là câu trả lời đúng, không phải lỗi.

#### API và socket

| Cái gì | Nội dung |
|---|---|
| `POST /api/v1/matches/:id/commands` (và socket `match:command`) | `{type: "formation", payload: {formation: "4-4-2"}}` (nhận cả "442" và số `ETeamFormation` 1–6); `{type: "shout", payload: {shout: "push_up" \| "keep_ball" \| "press_now"}}` |
| Trả về, `match:command_accepted` (user) | Như các lệnh khác; `payload` của sơ đồ: `{formation: số, startFormation: số \| null}`; `applyAt: "next_tick"` |
| Từ chối, `match:command_rejected` (user) | `invalid_payload` (sai tên; sơ đồ đang đá rồi), `rate_limited` (429, `retryAfterFrames`) |
| `match:command_applied` (phòng trận) | Như cũ: chỉ loại lệnh, đội và khung, **không** có payload |
| `match:coach` (mới, chỉ phòng `user:<id>`) | `{matchId, simulationRunId, frameId, coach}` |
| `GET /api/v1/matches/:id` | Thêm `coach`: cùng dạng; `null` với người không dẫn đội nào trong trận hoặc trận không còn runtime |

`coach` = `{side, formation: 1–6 | null, idea: {kind, flank: -1 | 0 | 1} | null, shout: {kind, fromFrame, untilFrame} | null, shoutReadyFrame: số | null, review: {id, type, effects?, formation?: {from, to}, shout?, frameId, clockLabel, status: "running" | "done", minutes, before, after, verdict?: "better" | "worse" | "unclear", reason?: "short" | "close"} | null}`; `before` / `after` = `{possession, territory, shots, shotsAgainst}` (hai số đầu 0–1).

#### App

- Một hàng cao 52 điểm giữa sân và dòng sự kiện (`MatchCoachBar`): trái là ý đồ hoặc phản hồi, phải là nút "Hô đội"; chạm là mở ba lời hô (hai chạm, nút cao 44 điểm), không che sân. Chiều cao cố định nên sân không nhảy; đổi lại khung sân mất 52 điểm chiều cao.
- Thẻ "Đội" của bảng chiến thuật có thêm "Thay đổi gần nhất" (bảng trước / sau) và "Sơ đồ trong trận" (sáu ô + nút xác nhận).

#### File và test

Server: `match-shout.util.ts`, `match-formation-change.util.ts`, `match-coach-orders.util.ts`, `match-coach-view.util.ts`, `simulation-lab/sim-coach-metrics.ts`, `scripts/sim-coach.js`. Hook: `match-tick.ts`, `match-commands.util.ts`, `match.service.ts`, `match.controller.ts`, `match-client-snapshot.util.ts`; một dòng ở `match-projection.util.ts` (nhân tốc độ chạy với `player.shoutTempo ?? 1`).
App: `lib/coachReport.ts`, `hooks/useMatchCoach.ts`, `match/MatchCoach.tsx`, `i18n/locales/coach.ts`; vài dòng ở `MatchScreen.tsx`.
Test: `match-shout`, `match-formation-change`, `match-coach-view`, `coach-mobile`.

Sửa kèm: nhận một lệnh khác loại làm mất bộ đếm `acceptedSubstitutions` của hàng đợi (`enqueueMatchCommand`); nay giữ nguyên.

---

## 8. Thiết kế skill cầu thủ

### 8.0 Ai có skill (2026-12-21)

> Yêu cầu: "các cầu thủ bình thường không 1 cầu thủ nào được có skill. skill chỉ có special player mới có".

| ID | Luật |
|---|---|
| SP1 | **Chỉ cầu thủ special có skill.** Cầu thủ thường không bao giờ có skill: cầu thủ các giải trong seed, 20 đội mặc định, cầu thủ thưởng điểm danh (Hao Steven, Tien Ryan), cầu thủ sinh tự động của đối thủ du đấu / story. Special là: thẻ trong `special_player.json` (Loki, Isagi Yoichi, Oren Kastell, Dario Brask, Tiago Marlen, Caio Venturim), và ngôi sao của đối thủ trong story (khối ```sao, hoặc `ngoi_sao` là một thẻ special), chỉ có ở màn cuối mỗi chương (1.8 S17) |
| SP2 | **Nguồn duy nhất là thẻ gốc.** Thẻ của người chơi chép skill từ thẻ gốc (`player_skills`) khi nhận (gacha, điểm danh, thưởng story `cau_thu`). Seed bỏ mọi skill của cầu thủ trong giải (`skills: []`) và đồng bộ lại `user_player_skills`. Đội sinh tự động dùng tỉ lệ skill 0; `skillRate` còn lưu trong spec của đội tạo trước ngày này bị bỏ qua, nên đội cũ cũng hết skill |
| SP3 | **Phòng tập:** bài Skill (Thunder Shot), Magic 1v1, Lightning 1vN, Tank Tackle chỉ dành cho cầu thủ sở hữu đúng skill đó. Với cầu thủ khác nút bị mờ ("Cần skill …") và server trả lỗi 400 |
| SP4 | **Bộ đo:** đội mô phỏng (`sim:batch`) vẫn mặc định 45 % cầu thủ có skill để đo cân bằng skill; `--skill-rate 0` đo trận giữa hai đội toàn cầu thủ thường. Đo 200 trận 4 phút (seed 20261216): có skill 2,04 bàn, 4,7 cú sút / đội; không skill **1,62 bàn**, 4,2 cú sút / đội, 0,19 bàn / cú sút. Trận thật giờ gần mức không skill, thấp hơn mục tiêu 2,2–3,2 |

### 8.1 Danh sách

| ID | Skill | Slug | Mã UI | Loại |
|---|---|---|---|---|
| 1 | **Thunder Shot** (`SHOOT_THUNDER`) | shoot-thunder | TS | Sút |
| 2 | **Magic Dribble** (`DRIBBLE_MAGIC`) | dribble-magic | MD | Rê |
| 3 | **Tank Tackle** (`TANK_TACKLE`) | tank-tackle | TT | Tắc |
| 4 | **Lightning Dribble** (`LIGHTNING_DRIBBLE`) | lightning-dribble | LD | Rê |
| 5 | **Kaiser Shot** (`KAISER_SHOT`) | kaiser-shot | KS | Sút |
| 6 | **Eagle Eye** (`EAGLE_EYE`) | eagle-eye | EE | Chuyền |
| 7 | **Iron Grip** (`IRON_GRIP`) – chụp cản phá | iron-grip | IG | Thủ môn (8.5) |
| 8 | **Arc Cross** (`ARC_CROSS`) – tạt bóng bổng | arc-cross | AC | Tạt (8.5) |
| 9 | **Crescent Shot** (`CRESCENT_SHOT`) – cắt vào trong, sút má ngoài | crescent-shot | CS | Sút (8.5) |

### 8.2 Thanh nộ (charge), tần suất và cổng kích hoạt

> Cập nhật 2026-12-17 theo yêu cầu: "tần suất skill phải ít nhất 2 lần 1 trận (trong điều kiện lý tưởng có thể 3-4), có thể sài là sài ngay và điều kiện nạp lại thanh nộ". Áp dụng cho cả 9 skill.

**Cổng duy nhất** (`tryActivateSkill`): skill nổ khi cầu thủ sở hữu skill, thanh nộ = 100, đúng tình huống (shoot / dribble / tackle / build_up / save / cross) và vai trò được phép (`attackRole`). Thứ tự khi có nhiều skill: sút Kaiser > Thunder > Crescent · rê Lightning > Magic.

| Mã | Luật |
|---|---|
| SK1 | **Có thể dùng là dùng ngay** (2026-12-18: với skill sút chỉ khi cơ hội đủ tốt, SK9; với skill rê khi là pha 1 đối 1 có khoảng trống, SK10): thanh đầy và tình huống hợp lệ thì AI chọn ngay hành động của skill, không còn thêm phép thử *có dùng hay không*, không bị việc đang làm dở (dẫn bóng đã cam kết, "dẫn thêm rồi sút", ngưỡng xG thấp) giữ lại. Tình huống hợp lệ: cú sút trong cửa sổ của skill · có hậu vệ trước mặt để vượt (rê) · bóng bổng từ biên (Arc Cross) · đường chuyền đưa đồng đội vào cơ hội (Eagle Eye). **Kết quả** (vào lưới, cứu, cướp, qua người…) vẫn là xác suất theo chỉ số |
| SK2 | **Nạp theo thời gian:** mỗi giây trình chiếu thật (theo độ dài từng khung; trước đây theo tick 0,4 s nên thanh nạp chậm hơn ~35 % so với ghi) cộng một lượng theo skill (bảng dưới) |
| SK3 | **Nạp theo tham gia:** mỗi khung làm đúng việc của skill thì cộng thêm, và cộng theo sự kiện (bảng dưới) |
| SK4 | **Hồi chiêu:** dùng xong thanh về −15 (hiển thị 0), phải nạp lại từ dưới 0: không thể dùng hai lần liền nhau |
| SK5 | **Mục tiêu:** người giữ skill đá đủ trận 5 phút đúng vị trí dùng **ít nhất 2 lần/trận**, thuận lợi 3–4 lần |
| SK6 | **AI biết thanh đã đầy** (khi chưa có tình huống SK1 thì vẫn ưu tiên tạo ra nó): cú sút đạt SK9 +50 điểm · pha rê đạt SK10 +40 · bóng bổng từ biên +45 · Eagle Eye: EE7, EE10; cầu thủ chạy cánh có skill sút đầy thì cắt vào trong nhiều hơn (+1,0 cho làn cắt vào) |
| SK7 | **Hiệu quả skill rê** giảm vì dùng 2–4 lần/trận: giá trị skill khi vượt người Magic 5 (7), Lightning 10 (14) |
| SK8 | **Skill sút vào nhiều hơn (2026-12-17, yêu cầu "tăng cao tỉ lệ vào của skills shoot"):** mục tiêu ~35–45 % số cú sút skill thành bàn ở cự ly đẹp, Thunder mạnh nhất rồi Crescent / Kaiser. Cú sút skill trúng đích cộng khả năng vào: Thunder 0,30, Crescent 0,40 (2026-12-18, trước 0,20: Crescent không có phần cộng chung nên yếu hơn hẳn; cú cứa lòng má ngoài từ rìa vòng cấm giữ đủ phần cộng tới 28 m, các skill khác tới 20 m), Kaiser 0,18; phần thưởng skill trong xG 0,6; trần Thunder 0,85, các skill khác 0,80; thủ môn đọc kém (mũ góc trống Thunder 0,25, Kaiser 0,35, Crescent 0,35); sai số ×0,5 (Crescent ×0,6). **Khoảng cách vẫn quan trọng:** phần cộng nhân (36 + 4 − khoảng cách)/20, giới hạn 0,35–1 (đủ trong ~20 m, còn 35 % từ 33 m trở ra). Iron Grip vẫn cản được (Thunder trừ 0,15, Kaiser 0,10 vào xác suất cứu) |
| SK9 | **Skill sút dùng có chiến lược (2026-12-18, issue.md mục 2: "chỉ sử dụng khi có cơ hội tốt để ghi bàn… tỉ lệ vào không quá thấp"):** thanh đầy chưa phải lý do để sút. Trước mỗi cú sút trong cửa sổ của skill, AI và engine cùng ước lượng **khả năng vào có skill** G = xG cú sút thường + tỉ lệ trúng đích của skill (Thunder 0,84, Kaiser 0,90, Crescent 0,75, đo thật) × (1 − khả năng bị chặn) × hệ số cự ly SK8 × phần cộng của skill (Thunder 0,6 × 0,24 + 0,30 = 0,44, Kaiser 0,6 × 0,22 + 0,18 = 0,31 cộng phần thủ môn bị đóng băng KS5 (tỉ lệ trúng đích × (1 − khả năng bị chặn) × (1 − G) × 0,17 × hệ số cự ly: cú sút xa dễ cứu, thủ môn không bị đóng băng), Crescent 0,40 với hệ số cự ly đủ tới 28 m; khả năng bị chặn = độ che của hậu vệ × 1,4 × 0,4 / 0,5 / 1, tối đa 0,75). Chỉ khi **G ≥ 0,25** thì dùng skill (AI chọn ngay cú sút đó như SK1, cộng điểm SK6). G thấp hơn (sút xa, góc hẹp, bị che, thủ môn đứng tốt) thì **giữ thanh**: AI không bị ép sút, nếu vẫn tự chọn sút thì là cú sút thường và thanh vẫn đầy, chờ cơ hội sau (cắt vào trong, vào gần hơn, nhận bóng trong vòng cấm). G được hiệu chỉnh theo khả năng vào thật của engine (đo từng cú sút skill: khả năng trúng đích × khả năng vào khi trúng). Kết quả: không còn cú sút skill tuyệt vọng từ xa (> 28 m G chỉ còn ~0,10–0,18); mục tiêu 2–3 lần/trận nhờ nạp lại, 35–45 % thành bàn. Thay cho KS1 |
| SK10 | **Skill rê dùng đúng lúc (2026-12-18):** AI chỉ ép pha rê có skill (SK1) và cộng điểm SK6 khi là **1 đối 1 có khoảng trống**: có hậu vệ trước mặt (duelOpportunity ≥ 0,5) và sau lưng anh ta không có hậu vệ thứ hai gần điểm vượt (≥ 5 đv). Bị kẹp hai người thì không ép, nhưng nếu AI vẫn tự chọn rê thì skill vẫn nổ như cũ (không chặn) |
| SK11 | **Đồng đội tìm người có skill sút đầy (2026-12-18):** đường chuyền đưa một đồng đội đang đầy thanh skill sút tới điểm mà cú sút skill của anh ta đạt SK9 (G tính bằng xG cú sút của người nhận tại điểm nhận, ≤ 36 m, Crescent phải đúng hành lang / cánh) được +8 × khả năng tới chân (nhỏ có chủ ý: ở +18 / +20 cùng SK12, đội giữ / dẫn bóng ở 1/3 cuối nhiều hơn và tiền đạo đứng sau hàng thủ nhiều hơn, bài kiểm tra V1–V5 của Loki 0,12 → 0,15). Nhờ vậy cơ hội tốt đến với người có skill nhiều hơn thay vì anh ta tự sút xa |
| SK12 | **Tự tạo cơ hội cho skill (2026-12-18):** người cầm bóng đầy thanh skill sút mà chưa có cú sút đạt SK9: pha dẫn bóng tới điểm mà cú sút skill của anh ta đạt SK9 (xG tại điểm đó tính như cú sút thường của anh ta, cùng độ che của hậu vệ; Crescent phải đúng hành lang / cánh) được +8 × (1 − rủi ro mất bóng khi dẫn) |

| Skill | Nạp thời gian (/s) | Nạp tham gia (/khung) | Nạp theo sự kiện | Tình huống nổ |
|---|---|---|---|---|
| Thunder / Kaiser / Crescent | 2,2 × shootMult | +4 khi cầm bóng ở 1/3 cuối | +25 / 22 / 22 mỗi cú sút | cú sút ≤ 36 m, góc ≥ 0,15 (Crescent ≥ 0,05, từ hành lang / cánh), hậu vệ che ≤ 85 %, **và khả năng vào có skill ≥ 0,25 (SK9)**; Crescent không cần người hướng thẳng khung thành (TV7) |
| Magic | 1,5 × dribbleMult | +3 khi cầm bóng | +15 mỗi pha rê / tranh chấp | AI chọn rê qua người hoặc bị ép tranh chấp |
| Lightning | 2,0 × dribbleMult | +3 khi cầm bóng | +15 mỗi pha rê / tranh chấp | như Magic, **thêm** (LD1): đang dẫn bóng mà có hậu vệ áp sát thì bứt tốc qua |
| Tank Tackle | 0,8 | +0,5 khi áp sát người cầm bóng đối phương (≤ 6 đv) | +25 mỗi pha vào bóng | pha vào bóng (TT1) và khi đối phương nhận bóng ngay trước mặt (TT2, tới trong ≤ 0,8 s, luôn lao vào khi đầy) |
| Eagle Eye | 2,2 (mỗi lần dùng cần có người ở thế sút một chạm, EE8) | +2 khi cầm bóng ở nửa sân tấn công | +18 mỗi quyết định chuyền | có người tấn công với cú sút một chạm đẹp (EE7, EE8): chuyền ngay cho người đẹp nhất với xác suất 0,60–0,90, người đó sút một chạm (EE3, EE9); chưa có ai thì giữ bóng chờ (EE10) |
| Iron Grip | 2,0 | +2 khi đối phương cầm bóng ở 1/3 sân nhà | +20 mỗi cú sút trúng đích phải đối mặt | **mọi** cú sút trúng đích; thêm (IG7) khi thủ môn lao ra bắt bóng bổng (bắt dính chắc chắn) hoặc lao ra trước tiền đạo |
| Arc Cross | 2,0 | +3 khi cầm bóng ở biên nửa sân tấn công | +12 mỗi bóng bổng | bóng bổng từ biên (≥ 14 đv khỏi trục), người chuyền ≤ 75 m tới khung thành, bóng rơi ≤ 52 m trước khung thành; thêm (AC6) **phạt góc**: người có Arc Cross là người đá phạt góc của đội, quả treo có skill được +8 điểm trong tranh chấp |

**Giao diện:** mỗi cầu thủ có skill có thanh nộ dưới tên (đầy thì sáng lên), khi nổ có pha "tụ lực" rồi hiệu ứng skill; Iron Grip hiện ở thủ môn (kể cả khi bắt bóng bổng).

**Kết quả đo (2026-12-17, ≤ 12 trận mỗi lượt, số lần dùng / trận của người giữ skill):**

| Skill | Trước (đo cũ) | Đội giả lập thường, mỗi skill một người đúng vị trí (10 trận) | Đội người dùng (team 7: Oren GK, Dario LB, Tiago RB, Caio LW, Loki ST, Isagi CAM; 10 trận) |
|---|---|---|---|
| Thunder | 0,5 (batch, cả giải) | 2,7 (5 bàn / 27) | Loki 4,2 (13 bàn / 42) |
| Magic | 1,5 | 2,8 (giữ bóng 24 / 28) | – |
| Tank Tackle | 1,2 | 3,1 (cướp 11, húc bật 19) | Dario 3,8 |
| Lightning | 1,5 | 2,7 | Loki 3,9 |
| Kaiser | 0,4 | 2,0 (người đá cánh / tiền đạo phải) | Isagi 1,8 (3 bàn) |
| Eagle Eye | 0,12 | 2,7 | Isagi 2,8 |
| Iron Grip | 0,56–1,05 | 2,8 (cứu 26, thua 2) | Oren 2,2 |
| Arc Cross | 0,1–0,95 | 2,0 | Tiago 2,4 |
| Crescent | 0,4–0,75 | 1,1 (cầu thủ cánh trái giả lập thường) | Caio 2,4 (2 bàn) |

**Cân bằng** (cùng đội hình giả lập, cả hai đội cộng lại): tắt skill 1,83 bàn/trận, 12,7 cú sút, 0,145 bàn/cú sút; bật skill 2,40 bàn/trận, 16,8 cú sút, 0,143 bàn/cú sút, 7,7 cứu thua. Số bàn tăng do nhiều cú sút hơn, không phải do mỗi cú sút dễ vào hơn; Iron Grip không làm thủ môn bất khả chiến bại (bị thủng 2–5 lần khi dùng). Còn mở: Crescent trên một cầu thủ chạy cánh trái bình thường chỉ ~1,1 lần/trận vì cầu thủ cánh ít khi có bóng trong 36 m (Caio với hồ sơ riêng đạt 2,4).

**Kết quả đo SK9–SK12, EE3+/EE8–EE10 (2026-12-18, 12 trận mỗi lượt, cùng bản chụp code; "khả năng vào lúc dùng" = khả năng vào thật engine tính cho cú sút đó, chưa trừ Iron Grip):**

| | Trước (dùng ngay khi đầy) | Sau (SK9–SK12) |
|---|---|---|
| Loki – Thunder (team 7) | 4,9 lần/trận, vào 47 %, khả năng vào lúc dùng 0,34, 23/58 cú dưới 0,25 | 3,8 lần, vào 41 %, 0,42, không cú nào dưới 0,15, không cú nào > 28 m |
| Isagi – Kaiser (team 7) | 1,75 lần, vào 24 %, 0,22 | 1,5 lần, vào 33 % (các lượt 33–62 %) |
| Caio – Crescent (team 7) | 1,8 lần, vào 14 %, 0,09, trung bình 27,7 m | 1,25 lần, vào 20 % lượt cuối (3 lượt: 12/35 = 34 %), 0,40; cú > 28 m đều trúng đích, 4 lần bị Iron Grip đối phương cứu |
| Thunder (đội giả lập thường) | 3,4 lần, vào 24 %, 37 % số lần từ > 28 m | 1,9 lần, vào 61 % |
| Kaiser / Crescent (đội thường, RW / LW) | 1,25 / 1,0 lần, vào 10 % / 8 % | 1,0 / 0,8 lần: hai vị trí này hầu như không có cơ hội tốt, trước đây chỉ có cú sút xa vô vọng |
| Eagle Eye – Isagi (team 7) | 1,1 lần, 7/13 sút một chạm | 1,9 lần, **100 % tới tiền đạo** (ST / W / CAM, theo EE2), 18/22 sút một chạm ngay, 5 bàn |
| Eagle Eye (đội thường) | 1,9 lần, 7/23 sút một chạm, 10 mất bóng | 2,1 lần, 22/25 sút một chạm |

Cùng bản chụp, đội thường, cả hai đội: tắt skill 2,42 bàn/trận (10,5 cú sút); tắt SK9 (dùng ngay) 2,83 bàn, 15,75 cú sút, 0,180 bàn/cú; **SK9 bật 3,33 bàn, 13,6 cú sút, 0,245 bàn/cú**: ít cú sút skill hơn nhưng nhiều bàn hơn. Giới hạn còn lại: tần suất skill sút giờ do số cơ hội tốt quyết định, không do thanh nộ (thanh đầy chờ sẵn); người giữ skill ở cánh / tuyến hai có ~1 cơ hội đạt SK9 mỗi trận.

### 8.3 Hiệu ứng

**Công thức hiệu ứng** (`resolveSkillActivation`, trong đó attackScore = shoot + dribbling):

| Skill | attackBonus | defensePenalty | Thành công rê/tắc |
|---|---|---|---|
| Thunder | 28 + shoot·0.16 | (reflex·0.18 + diving·0.14 + reach·0.1)·0.55 | — |
| Magic | 12 + drib·0.1 | tackle·0.28 | tỉ lệ theo chỉ số hai người, xem DS1, DS8 bên dưới |
| Lightning | 24 + drib·0.16 + spd·0.12 | 18 + tackle·0.36 | tỉ lệ theo chỉ số hai người, xem DS1, DS8 bên dưới |
| Tank | 0 | 24 + tP·0.18 (tP = tackle·0.48 + defenseScore·0.08) | tP + r·30 > drib·0.62 + spd·0.24 |
| Kaiser | 32 + shoot·0.2 | (reflex·0.16 + diving·0.1 + reach·0.08)·0.62 | — |
| Eagle Eye | 24 + attackScore·0.18 + spd·0.08 | tackle·0.2 | — |

**Cập nhật 2026-12-17 (đặc tả viết trước khi code).** Đo 100 trận trên engine hiện tại:

| Skill | Mỗi trận | Kết quả |
|---|---|---|
| Thunder Shot | 0.53 cú sút | Vào 11 %, chệch 38 %, bị cứu 51 % |
| Kaiser Shot | 0.50 cú sút | Vào 28 % |
| Eagle Eye | 1.82 đường chuyền | 0.5 % dẫn tới cú sút trong 3 nhịp |

Skill sút khó vào vì chịu đủ các luật mới: hậu vệ che góc (25.17) và thủ môn che góc (25.15), cộng với việc nổ cả ở cú sút từ xa, xG thấp. Eagle Eye nổ ở bất kỳ đường chuyền dài, chọc khe hay đổi cánh nào, kể cả khi người nhận không có cơ hội.

| Mã | Luật |
|---|---|
| KS1 | (Thay bằng SK9 ở 8.2.) Skill sút chỉ nổ khi cú sút đáng dùng: trong 30 m và xG của cú sút (chưa tính skill) ≥ 0.05. Nếu không thì sút thường và giữ nguyên charge |
| KS2 | **Sút xuyên người:** khả năng bị hậu vệ chặn × 0.4 (Thunder) / × 0.5 (Kaiser) |
| KS3 | **Thủ môn khó đọc:** ảnh hưởng của vị trí thủ môn (25.15) giảm mạnh: hệ số góc trống lấy mũ 0.25 (Thunder) / 0.3 (Kaiser) |
| KS4 | **Chính xác:** sai số hướng sút × 0.5, nên phần lớn cú sút skill trúng đích. (2026-12-18) Xác suất trúng đích engine dùng để "neo" khả năng vào cũng tính sai số nhỏ này; trước đó nó ghi ~0,67 trong khi cú sút skill trúng đích thật 0,84–0,95, nên Thunder / Kaiser vào 52–61 %, cao hơn mục tiêu |
| KS5 | Mục tiêu: Thunder vào 35–45 %, Kaiser 40–50 % số lần dùng. Khi AI chọn sút, engine "neo" khả năng vào theo xG AI tính (xG đó không biết skill): Thunder được cộng thêm 0.3 vào khả năng vào khi trúng đích (trần 0.75); Kaiser cộng 0.12 và giữ cơ chế "đóng băng thủ môn" |
| EE1 | **Eagle Eye chỉ nổ khi thấy một đường chuyền để tiền đạo sút ngay:** có đồng đội ST / W / CAM không việt vị mà tại điểm nhận (≤ 20 m trước khung thành) cú sút một chạm có xG ≥ 0.15 (đã tính hậu vệ che góc và thủ môn). Điểm nhận là chân người đó hoặc trước mặt 3 đv: anh ta phải tới bóng trước, không chuyền vào vùng thủ môn lao ra (cách vạch < 10 đv, hoặc thủ môn gần hơn) |
| EE2 | Khi nổ, skill "nhìn thấy" đường chuyền đó và thay cho đường chuyền AI định chọn. Bóng tới đúng chỗ, không bị cắt, không chuyền hỏng |
| EE3 | Người nhận **sút một chạm**, không khống chế (cộng 40 điểm cho lựa chọn sút). Chỉ khi không có cách sút nào mới xử lý bình thường. Không chọn điểm nhận mà một hậu vệ tới trước |
| EE4 | Không có cơ hội như vậy thì skill không nổ và giữ nguyên charge |
| EE5 | Mục tiêu: ≥ 70 % số lần dùng dẫn tới cú sút ngay sau đó |
| EE7 | **Chuyền cho người có vị trí sút đẹp nhất (2026-12-17):** khi thanh đầy, mỗi lần cầm bóng engine tìm người tấn công (ST / W / CAM, không việt vị) có cú sút một chạm tốt nhất sau đường chuyền (xG một chạm cao nhất: góc, khoảng cách, khoảng trống trước hậu vệ, khả năng dứt điểm, thủ môn). Có người như vậy thì người cầm bóng chuyền ngay với xác suất 0,70 + 0,10 × (vision − 70)/30 + 0,05 × (attackAwareness − 70)/30 + 0,15 × (xG − 0,10)/0,30, giới hạn 0,60–0,90; không thì chờ nhịp sau (giữ thanh). Đường chuyền đi tới đúng người đó (EE2) và người nhận sút một chạm (EE3). EE6 (nâng cấp mọi đường chuyền vào cơ hội) bỏ, vì Eagle Eye luôn tìm đúng người đẹp nhất |
| EE8 | **Vùng tìm** (cập nhật 2026-12-18): điểm nhận ≤ 26 m trước khung thành (trước 20 m), xG một chạm ≥ 0,05 (trước 0,15). Điểm nhận: chân anh ta, trước mặt 3 đv, hoặc **vào khoảng trống sau lưng hàng thủ** 6 / 9 đv về phía khung thành (anh ta chạy tới trong lúc bóng bay, tối đa 10 đv). Hậu vệ phải xa điểm nhận hơn anh ta ít nhất 0,5 đv (EE9 quyết định pha tranh bóng). **Không bao giờ chuyền cho người việt vị:** skill chuyền ngay lập tức (không có nhịp lấy đà), nên việt vị xét đúng chỗ anh ta đứng lúc chuyền; người đã việt vị thì không được chọn |
| EE9 | **Bóng rơi đúng đường chạy:** trong nhịp bóng bay, người nhận chạy thẳng tới điểm rơi (không lùi về đón bóng giữa đường như bóng sệt). Ở điểm rơi anh ta giữ quyền ưu tiên 0,6 s (bóng thường 0,2 s) và tới muộn tối đa 0,6 s vẫn nhận được: hậu vệ phải tới sớm hơn rõ ràng mới cắt được |
| EE10 | **Chờ đúng lúc:** khi phép thử EE7 trượt, người cầm bóng **giữ bóng** nhịp này (giữ / dẫn), không chuyền đi chỗ khác, rồi xét lại nhịp sau. Thanh đầy mà chưa ai ở thế sút, bóng trong 45 m trước khung thành: giữ / dẫn bóng được +15 điểm để chờ một pha chạy |
| EE3+ | (2026-12-18) Bóng Eagle Eye tới trong 26 m: người nhận **luôn sút một chạm** (AI chọn cú sút tốt nhất), kể cả khi hậu vệ đã kịp áp vào che khung thành trong lúc bóng bay (khả năng bị chặn của engine quyết định bóng có qua người hay không; skill sút xuyên người tốt hơn, KS2); không bị luật "khống chế bước một" của bóng bổng (LP3) vì cú sút chính là chạm bóng. Chỉ khi ngoài tầm sút tuyệt đối mới xử lý bình thường |


**Thunder Shot:**
- Luôn là POWER_SHOT, đường bóng thẳng.
- Giảm ảnh hưởng áp lực (khoảng cách +1.8, điểm áp lực ×0.68).
- **Sút xuyên được làn bị chặn** (ngưỡng chặn 3.1 trong 13 thay vì 4.1 trong 17).
- Chất lượng sút +0.07, bonus bàn thắng 0.16+.
- Trần xác suất ghi bàn tới **0.72** (gần), 0.42 (> 28 m), 0.22 (> 38 m).
- Tỉ lệ thủ môn bắt dính ×0.55. Tầm sút +4.5 m.

**Kaiser Shot:**
- KAISER_SHOT: bóng nhanh nhất (×1.34), khó cứu nhất (+0.2 độ khó), đường bóng thẳng.
- Áp lực +1.2 / ×0.76. Trần xác suất 0.68 / 0.38 / 0.2.
- Tỉ lệ bắt dính ×0.45.
- **Đóng băng thủ môn:** nếu trượt lần thử bàn thắng mà bóng vẫn trúng đích, có thêm cơ hội 0.08–0.34 ghi bàn (thủ môn không phản ứng).

**Magic Dribble / Lightning Dribble:**
- Chỉ dùng khi AI chọn "dribble" và có đối thủ đối mặt hoặc áp sát (`canUseSkill`).
- Thoát một người áp sát khác: tỉ lệ theo chỉ số, khoảng 72 % (Magic) / 84 % khi ngang tài (DS6).
- Tỉ lệ qua người: theo chỉ số hai người và độ dễ của tình huống (DS1, DS8).
- Lightning tăng tốc người cầm bóng **×1.5**.

**Cập nhật 2026-12-17: skill rê bóng phải vượt qua người (đặc tả viết trước khi code).** Lỗi thấy trên UI: dùng skill rê bóng mà không qua được người. Đo 40 trận:

| | Magic | Lightning |
|---|---|---|
| Người cầm bóng đi được trong khung skill | 1.6 m | 2.4 m |
| Kết thúc vẫn đứng trước mặt hậu vệ | 55 % | 34 % |
| Qua hậu vệ ≥ 2 m | 21 % | 39 % |
| Chính hậu vệ đó tắc lại trong 2 khung sau | 26 % | 23 % |
| Khung "qua người" nhưng thực ra rê hỏng | 13/42 | 0/70 |

Nguyên nhân: skill chỉ đổi hình vẽ đường bóng, còn điểm đến vẫn là điểm dẫn bóng ngắn AI đã chọn (2–3 m), không tính vị trí hậu vệ. Đường bóng Magic đổi bên ngẫu nhiên ở từng điểm nên bóng giật qua lại. Hậu vệ bị qua vẫn chạy theo và tắc tiếp như chưa có gì. Khi rê hỏng mà hậu vệ không kịp tắc, khung hình vẫn ghi "dùng skill qua người".

**Nguyên tắc (luật chung của dự án):** mọi kết quả là **tỉ lệ**, không có "luôn luôn" hay "không bao giờ". Chỉ số hai người quyết định tỉ lệ; tình huống dễ (hậu vệ ở xa, đang chạy sai hướng, đang lồm cồm đứng dậy) thì ai cũng gần như làm được, chỉ số tốt làm pha bóng gọn hơn (vượt xa hơn, thường xuyên hơn).

Chỉ số dùng: người rê = rê bóng (dribbling) 45 %, tăng tốc 25 %, thăng bằng 15 %, tốc độ 15 % (Lightning cộng thêm phần tốc độ trên 70). Hậu vệ = tắc bóng 45 %, tăng tốc 25 %, thăng bằng 15 %, tốc độ 15 %.

| Mã | Luật |
|---|---|
| DS1 | **Tỉ lệ qua người** theo đường cong chữ S của chênh lệch chỉ số, cộng giá trị skill (Magic +7, Lightning +14 điểm), nằm trong 15–95 %. Ngang tài ngang sức, hậu vệ đã đứng vững: Magic ~60 %, Lightning ~68 %. Hơn 15 điểm: ~77 % / ~84 %. Kém 15 điểm: ~40 % / ~50 %. Khung "dùng skill qua người" chỉ có khi qua được; rê hỏng thì hậu vệ được tắc như bình thường, nếu hậu vệ không với tới thì chỉ là pha dẫn bóng thường và giữ nguyên charge |
| DS8 | **Tình huống dễ:** độ dễ 0–0.9: hậu vệ cách bóng 3.5 m trở xuống là 0, xa 8 m là gần tối đa; hậu vệ đang chạy ngược hướng người rê, hoặc đang hồi phục sau pha tắc, cũng dễ. Tỉ lệ cuối = tỉ lệ DS1 + (1 − tỉ lệ DS1) × độ dễ. Người rê kém (~35 %) gặp hậu vệ ở xa vẫn qua được > 80 % |
| DS2 | **Điểm đến ở sau lưng hậu vệ**, mức "gọn" 0–1 = chênh lệch chỉ số (một nửa) + may rủi (một nửa) + độ dễ. Gọn càng cao càng vượt xa: Magic 1.6–4 m, Lightning 2.6–5.8 m về phía khung thành, lệch sang một bên 1.3–2.3 m. Bên vượt: bên AI định dẫn tới, nếu không rõ thì bên người cầm bóng đang lệch, cuối cùng là phía có khoảng trống (không ra sát đường biên). Một lần đi tối đa 7.5 m (Magic) / 10 m (Lightning); hậu vệ ở xa hơn thì chỉ áp sát rồi vượt sang bên cạnh anh ta |
| DS3 | **Đường đi vòng qua người**, rộng hơn điểm đến 0.4 m, mượt, không giật qua lại. Magic: giả động tác sang bên kia một chút rồi mới vòng qua. Lightning: bứt tốc ngay từ đầu |
| DS4 | Hết khung skill, người cầm bóng **đứng đúng điểm đến**, bóng ở chân. Trên giao diện người cầm bóng chạy theo đường cong của bóng, không chạy thẳng xuyên qua hậu vệ |
| DS5 | **Hậu vệ bị bỏ lại:** trong khung skill nhoài người 0.5–1.4 m (nhanh hơn thì nhoài xa hơn) về chỗ bóng vừa ở. Tỉ lệ mất thêm khung kế tiếp để quay người: 60 % khi ngang tài, cộng chênh lệch (rê bóng / tăng tốc / thăng bằng người rê so với thăng bằng / tăng tốc / tốc độ hậu vệ), cộng độ dễ, trong khoảng 15–92 %. Trong lúc quay người anh ta không tắc, không áp sát |
| DS6 | Hậu vệ bị qua không tắc được trong khung skill. Một đối thủ khác đang áp sát vẫn có thể tắc: tỉ lệ thoát Magic 72 % / Lightning 84 % khi ngang tài, cộng chênh lệch chỉ số người rê với người áp sát, trong khoảng 45–95 % |
| DS7 | Hậu vệ đã ở sau lưng người cầm bóng (không còn ai để qua): skill là một cú bứt tốc về phía trước theo hướng AI chọn, xa 2–3.5 m (Magic) / 3.5–6 m (Lightning) theo mức gọn |

**Mục tiêu:** trong số lần qua được, ≥ 85 % kết thúc ở sau hậu vệ ≥ 2 m; chính hậu vệ đó tắc lại trong 2 khung sau ≤ 10 %; mất bóng trong 2 khung sau ≤ 15 %; tỉ lệ qua người tăng theo chỉ số người rê và giảm theo chỉ số hậu vệ; không còn khung "qua người" nào là rê hỏng.

**Kết quả đo (40 trận, sau khi sửa):**

| | Magic trước → sau | Lightning trước → sau |
|---|---|---|
| Tỉ lệ qua người khi skill nổ | 44 % → 70 % | 100 % (luôn qua) → 84 % |
| Theo chỉ số: kém hơn / ngang / hơn | — → 46 / 69 / 77 % | — → 60 / 85 / 85 % |
| Hậu vệ đã đứng vững / tình huống dễ | — → 57 / 94 % | — → 76 / 95 % |
| Kết thúc ở sau hậu vệ ≥ 2 m | 21 % → 90 % | 39 % → 99 % |
| Kết thúc vẫn trước mặt hậu vệ | 55 % → 1 % | 34 % → 1 % |
| Người cầm bóng đi được trong khung | 1.6 → 5.1 m | 2.4 → 7.0 m |
| Chính hậu vệ đó tắc lại trong 2 khung | 26 % → 0 % | 23 % → 0 % |
| Mất bóng trong 2 khung sau | 21 % → 12 % | 23 % → 13 % |

**Tank Tackle:**
- Tầm tắc +0.45 m, mức dứt khoát +0.08, lỗi −0.045.
- Thành công +0.12 (trần 0.91), giữ được bóng sau tắc +0.2.

**Eagle Eye:**
- Chuyền bổng hoặc chọc khe cho ST/W đang không việt vị, tới ngay sau hàng thủ (+12 với ST, +10 với W).
- Tỉ lệ hoàn thành 0.98 và **không bị cắt**. Điểm ứng viên = lineBreak·0.42 + goalThreat·0.3 + lane·0.12 + (ST 0.18 / W 0.1).
- ⚠️ Ở luồng chính, nhánh này gần như không chạy được (mục 24).

### 8.4 Quỹ đạo và hình ảnh skill

| Skill | Quỹ đạo |
|---|---|
| Thunder | Zigzag `sin(5πp + φ)·(1−p)·1.8` theo x, đích x = 50 ± 5 (chỉ ở luồng legacy) |
| Magic | Cong ngang `sin(πp)·6`, đổi dấu ngẫu nhiên |
| Lightning | ≥ 6 bước, bứt tốc `1 − (1−p)^1.45`, vòng né `sin(πp)·±4.8` + cú chạm đầu `sin(2πp)·(1−p)·1.15` |
| Eagle Eye | Bẻ ngang `arc·5` + "quét" `sin(2πp)·2.5` và vồng `arc·7.5` theo y |

- Frontend: overlay "Skill activated", thanh rage theo `skillCharges`, class CSS cho từng skill (thunder/magic/lightning/tank/kaiser/eagle).
- ⚠️ Video `public/skills/animations/*.mp4` chưa được dùng. Mọi skill dùng chung ảnh `1.jpg`.
- ⚠️ `SKILL_META.triggerThreshold` và danh sách vai trò được phép (`tryActivateSkill`) **không có ai gọi**. Hiện chỉ charge quyết định skill có kích hoạt hay không.

### 8.5 Bốn cầu thủ đặc biệt mới và ba skill mới (2026-12-17)

> Đặc tả viết trước khi code. Yêu cầu: thêm thủ môn (chụp cản phá), trung vệ (xe tăng cướp bóng), hậu vệ phải (tạt bóng bổng), tiền đạo cánh trái (cắt vào trong, sút má ngoài, bóng cong hình trái chuối). Tên là tên tự đặt, người dùng có thể đổi. Mọi hiệu ứng là **tỉ lệ theo chỉ số** (mục 0.2): skill làm việc khó dễ hơn, không biến nó thành chắc chắn.

| Cầu thủ | Vị trí | Chỉ số nổi bật | Skill |
|---|---|---|---|
| **Oren Kastell** (Đức) | GK | gkReflex 96, gkKeeping 95, gkDiving 93, gkReach 92 | Iron Grip (7) |
| **Dario Brask** (Croatia) | CB (CDM) | tackle 96, defenseAwareness 95, heading 90, jumping 89, balance 92 | Tank Tackle (3) |
| **Tiago Marlen** (Bồ Đào Nha) | RB (RM, RW) | loftedPass 95, vision 88, stamina 96, speed 93 | Arc Cross (8) |
| **Caio Venturim** (Brazil) | LW (LM, ST) | dribbling 95, kickingPower 93, finish 92, attackAwareness 92 (< 99 của Loki / Isagi) | Crescent Shot (9) |

**Iron Grip – thủ môn chụp cản phá**

| Mã | Luật |
|---|---|
| IG1 | **Nạp:** thụ động 2.0/s + 20 mỗi cú sút trúng đích anh ta phải đối mặt (đầy sau ~50 s) |
| IG2 | **Khi nổ:** cú sút trúng đích có chút nguy hiểm (khả năng vào ≥ 0,04 hoặc sút trong 24 m), đủ charge. Cú sút quá dễ thì giữ skill lại. (Bản đầu dùng 0,08 / 20 m: với đội mạnh của người dùng thủ môn chỉ đối mặt ~1,75 cú trúng đích/trận nên chỉ nổ 0,56 lần/trận) |
| IG3 | **Cứu bàn:** cú sút lẽ ra thành bàn được cứu với xác suất 0,12 + (chất lượng thủ môn − 75)/60, giới hạn 0,08–0,45 (thủ môn 88 ≈ 0,34, thủ môn 95 ≈ 0,45). Không bao giờ chắc chắn. *(2026-12-17: hạ từ 0,30 / 0,15–0,70: với tần suất ≥ 2 lần mỗi trận, batch 200 trận cho thấy Iron Grip một mình làm giảm 0,2 bàn mỗi trận (1,75 → 1,55), mạnh hơn nhiều so với mức skill sút cộng thêm; giảm hiệu quả mỗi lần, không giảm tần suất)* |
| IG4 | **Bắt dính:** khi đã cứu, xác suất bắt dính tăng thêm (1 − p) × (0,35 + (gkKeeping − 75)/80), giới hạn 0,2–0,65 |
| IG5 | **Gặp skill sút:** Thunder trừ 0,15, Kaiser trừ 0,10 vào xác suất cứu; cứu thành công thì Kaiser không "đóng băng" được thủ môn |
| IG6 | **Hình ảnh:** vầng sáng ở thủ môn, nhãn "… dùng Iron Grip cứu thua" |

Mục tiêu: thủ môn đá chính kích hoạt ~0,5–1 lần/trận; khi skill nổ, số bàn thua từ những cú sút đó giảm ~40–60 %.

**Tank Tackle cho trung vệ / hậu vệ biên (TT1)**: dùng được ở CB, LB, RB, DM. Sau 25.22 hậu vệ ít khi lao vào nên skill gần như không nổ (Dario đá LB: 0,69 pha vào bóng/trận, skill 0,25/trận). Khi đủ charge, người có Tank **sẵn sàng bước lên hơn**: cơ hội lao vào của TF2 được cộng 0,25 (trước là 0,05), tầm vào bóng dài thêm 1,6 m (trước 0,45 m) và người áp sát được coi là đủ gần để tranh chấp xa thêm 2,5 đơn vị. Tank nạp thụ động 1.2/s (trước 0.8/s) + 25 mỗi pha vào bóng. Vẫn là xác suất và vẫn tính đủ nguy cơ phạm lỗi, góc vào bóng như mọi pha tắc.

**TT3 – Tank tự lao vào lấy bóng (2027-01-02):** người có bóng giữ bóng tại chỗ, Tank chạy tới, húc qua và ra cùng bóng (hoặc hất bóng lên trước). Chỉ lao vào người đang dẫn trong 8 m, người đang nhận trong 9 m; xa hơn là pha tắc thường và skill còn nguyên. Chạy bằng 108 % nước rút, tối đa 9 m/s; chạm không sớm hơn 260 ms. File `match-tank-charge.util.ts`, test `match-tank-charge.test.js`.

**TT2 – Tank khi đối thủ nhận bóng:** đo đội người dùng, Dario chỉ lao vào ~0,5 pha/trận (đội áp đảo, ít phải phòng ngự) nhưng là người áp sát gần nhất ở ~7 lần đối thủ nhận bóng/trận. Khi Tank đầy và anh ta tới được chỗ bóng trong ≤ 0,8 s lúc đối thủ nhận bóng (không phải thủ môn):
- có 55 % là anh ta lao vào (không thì giữ skill);
- lao vào thì cướp gọn với xác suất 0,45 + (tackle − (rê bóng + thăng bằng)/2 của người nhận)/120, giới hạn 0,25–0,75; còn lại bóng bị húc bật ra (tranh chấp, ai cũng có thể lấy);
- dùng hết charge, nhãn "… dùng Tank Tackle …", hình ảnh Tank trên người cướp.

**Arc Cross – tạt bóng bổng**

| Mã | Luật |
|---|---|
| AC1 | **Nạp:** thụ động 2.0/s + 12 mỗi đường chuyền bổng / tạt |
| AC2 | **Khi nổ:** bóng bổng từ biên (cách trục giữa ≥ 14 đơn vị) ở nửa sân tấn công (người chuyền cách khung thành ≤ 62 m), bóng rơi trong ≤ 40 m trước khung thành: tạt từ đáy, tạt sớm và chuyền chéo từ cánh đều tính, đủ charge |
| AC2b | **Tạt sớm:** đo 10 trận, hậu vệ phải chuyền ~3 lần/trận và gần như luôn từ xa hơn 40 m, nên skill gần như không nổ. Cầu thủ có xu hướng `crossBias` > 1 được tạt từ nửa sân tấn công, nhắm cả người đang chạy tới (sâu hơn 8 đơn vị) và quý quả tạt hơn: quả tạt, hoặc bóng dài rơi trong 28 m trước khung thành, được +18 × (bias − 1) điểm. Tiago Marlen có crossBias 1,9 và chạy lên nhiều (offBallRunBias 1,7) |
| AC3 | **Độ chính xác:** sai số điểm rơi (25.21 LP1) nhân (0,55 − 0,25 × loftedPass/100): loftedPass 95 → ×0,31 |
| AC4 | **Tranh chấp:** bóng xoáy vào đường chạy, người tấn công được cộng thêm 0,6 vào logit thắng tranh chấp trên không (25.21 AD3). Hậu vệ vẫn có thể thắng |
| AC5 | **Hình ảnh:** vệt cong sau bóng, nhãn "… dùng Arc Cross" |

Mục tiêu: hậu vệ phải đá chính kích hoạt ~1–2 lần/trận; quả tạt có skill tới chân / đầu đồng đội ~65–75 % (tạt thường ~45–55 %).

**Crescent Shot – cắt vào trong, sút má ngoài (bóng hình trái chuối)**

Cầu thủ chạy cánh trái thuận chân trái: cắt vào trong nhưng không đổi sang chân phải mà sút bằng **má ngoài chân trái**. Bóng xoáy ngược chiều kim đồng hồ nên cong về bên trái: hướng ra ngoài cột xa rồi bẻ ngược vào góc xa. Đá cánh phải thuận chân phải thì đối xứng.

| Mã | Luật |
|---|---|
| TV1 | **Khi nổ:** cú sút từ hành lang trong hoặc cánh (cách trục giữa ≥ 3 đơn vị), ≤ 30 m, góc sút ≥ 0,22; bóng cong vòng qua người nên che tới 75 % khung thành vẫn dùng được (KS1 cho skill khác là 60 %), đủ charge |
| TV2 | **Nạp:** riêng 2.0/s × shootMult (Caio 2,0 → đầy sau ~25 s) + 22 mỗi cú sút |
| TV3 | **Hiệu ứng:** luôn nhắm góc xa; sai số ×0,6; thủ môn đọc kém hơn (mũ góc trống 0,4); bắt dính ×0,6; cú sút trúng đích được cộng 0,05 khả năng vào. Vẫn là xác suất |
| TV4 | **Quỹ đạo:** cong hình chữ D, phình ra phía ngoài cột xa rồi bẻ vào, độ phình = khoảng cách × 0,22 (4,5–7,5 đơn vị). **Điểm nhắm** (2026-12-18): vì bóng bẻ vào trong, điểm nhắm lùi vào trong cột xa 2,5 đv trước khi tính sai số (trước đây nhắm sát cột 1–2 đv nên 7/11 cú cứa đi chệch ra ngoài cột xa, trúng đích 36 % so với ~58 % engine ghi nhận) |
| TV5 | **AI:** xu hướng `cutInsideBias` cộng điểm cho làn cắt vào trong (+0,5 × (bias − 1)); Caio có bias 1,7 |
| TV6 | **Khi skill đã đầy, AI biết:** làn cắt vào trong được +0,4 và cú sút từ vị trí dùng được Crescent được +16 điểm; Caio có shootBias 1,8 (vẫn so với chuyền / dẫn bóng như thường). Đo với đội người dùng: Caio chỉ sút ~0,94 lần/trận vì Loki, Isagi sút nhiều, nên trước đó skill chỉ nổ 0,38 lần/trận |

Mục tiêu: kích hoạt ~0,4–0,8 lần/trận; cú sút Crescent vào lưới ~25–35 %.

**Kết quả đo (2026-12-17).** Mục tiêu: mỗi skill đặc trưng hiện ~0,8–1,2 lần/trận khi cầu thủ đá đủ trận đúng vị trí, thành công vẫn là xác suất.

Đội như của người dùng (Oren GK, Dario **LB**, Tiago RB, Caio LW, Loki ST, Isagi CAM; skill là số như từ DB), 20 trận:

| Skill | Trước | Sau | Kết quả khi nổ |
|---|---|---|---|
| Iron Grip | 0,56 | 1,05 | 18 lần cứu (17 bắt dính), 3 lần vẫn thủng lưới ✅ |
| Tank Tackle (Dario, LB) | 0,25 | 1,25 | 13 lần cướp gọn, 7 lần húc bóng bật ra ✅ |
| Arc Cross | 0,25 | 0,95 | 4 lần hậu vệ vẫn thắng tranh chấp ✅ |
| Crescent Shot | 0,38 | 0,65–0,75 | Caio chỉ sút ~1,15 lần/trận (Loki, Isagi sút nhiều hơn); ~70 % cú sút của Caio dùng được skill 🟡 |

Đội giả lập bình thường có 4 cầu thủ này (không có Loki / Isagi), 16 trận: Iron Grip 1,0 (thủ môn phải đối mặt 3,75 cú trúng đích/trận), Tank 0,8, Crescent 1,3 (Caio là người sút chính, vào lưới 3/21), Arc Cross 0,2 (RB chỉ có ở 11/16 trận và ít khi có bóng ở vùng tạt). Không skill nào áp đảo: cứu, cướp, vào lưới vẫn phụ thuộc chỉ số và có tỉ lệ thất bại rõ ràng.

Bộ cầu thủ giả lập của batch (`ROLE_SKILLS`) chưa có 3 skill mới, nên baseline chỉ đổi theo Tank Tackle (TT1, TT2 áp dụng cho mọi người có Tank).

---

## 9. Logic di chuyển

### 9.1 Nguyên tắc

Mỗi snapshot, **cả 22 cầu thủ đều được tính target**. Thứ tự ưu tiên trong `projectPlayers`:

1. **Vòng đời trận:** giao bóng, ăn mừng (đội ghi bàn chạy về góc cờ, tốc độ ×2.8), đường hầm, hết trận.
2. `tackleState.recovery`: đứng lại (TACKLE_RECOVERY).
3. `tackleState.approach`: lao vào tắc (TACKLE_APPROACH).
4. Thủ môn đang cứu thua: đổ người / bắt bóng.
5. **Target tình huống cố định**, hoặc khi bóng sống là **ý định tấn công** do utility AI tạo (cấu trúc + chạy chỗ). Các target này ghi đè các bước sau đối với đội đang cầm bóng.
6. Người cầm bóng: `getTacticalTarget`.
7. Người nhận đường chuyền: chuyền vào chân thì đứng chờ; còn lại chạy tới điểm đón (`predictBallIntercept`).
8. Người đứng hàng rào.
9. **Hậu vệ có nhiệm vụ** từ Defensive AI (mục 11): HOLD_LINE, TRACK_RUNNER, MARK_MAN, PRESS_BALL, COVER_SPACE, BLOCK_LANE, INTERCEPT, RETREAT.
10. Cầu thủ tấn công có `runTiming`: HOLD_POSITION, PASS_SUPPORT, DELAY_RUN, DIAGONAL_RUN, THIRD_MAN_RUN, ATTACK_SPACE_BEHIND, CURVED_RUN, CHECK_BACK_ONSIDE, RECEIVE_PASS, DROP_SHORT.
11. Người được chỉ định áp sát (`pressId`).
12. Các cầu thủ tấn công còn lại: `getTacticalTarget`, sau đó `getOffsideAwareTarget` (trừ CB và GK).
13. Các cầu thủ phòng ngự còn lại: `getTacticalTarget`.

### 9.2 Phase chiến thuật (`resolveTacticalPhase`)

| Phase | Điều kiện |
|---|---|
| `TRANSITION_WON_BALL` / `TRANSITION_LOST_BALL` | Bóng mới đổi chủ ≤ 6 tick (~2.4 s) |
| `IN_POSSESSION_ATTACK` | Có bóng, bóng đã qua giữa sân ≥ 6 đơn vị, người cầm bóng không phải GK/CB |
| `IN_POSSESSION_BUILDUP` | Có bóng, các trường hợp còn lại |
| `DEFENSIVE_PRESS` | Mất bóng và (mức nguy hiểm < 0.72 hoặc pressing > 0.68) |
| `DEFENSIVE_BLOCK` | Mất bóng, bóng gần khung thành nhà, pressing thấp |

- Mức nguy hiểm: `danger = clamp((ballY − 50)/42, 0, 1)` với đội nhà, đối xứng với đội khách.
- Vùng triển khai bóng: first_phase (tiến < 38) / progression (< 68) / final_third.

### 9.3 Trạng thái AI và intent

**PlayerAIState (40 trạng thái):**
- Cơ bản: IDLE, HOLD_POSITION, MOVE_TO_SPACE, PRESS_BALL, SUPPORT_ATTACK, MARK_OPPONENT, RECEIVE_PASS, DRIBBLE, PASS_SUPPORT, ATTACK_SPACE.
- Tấn công biên: OVERLAP, UNDERLAP, CUT_INSIDE, HOLD_WIDTH, HOLD_DEPTH.
- Phòng ngự: COVER_SPACE, MARK_MAN, TRACK_RUNNER, RECOVER_SHAPE, HOLD_LINE, RECOVER_DEFENSE, BLOCK_LANE, INTERCEPT, RETREAT.
- Chạy chỗ và việt vị: STAY_ONSIDE, CHECK_BACK_ONSIDE, CURVED_RUN, DELAY_RUN, ATTACK_SPACE_BEHIND, RUN_ON_SHOULDER, DIAGONAL_RUN, THIRD_MAN_RUN, BACK_POST_RUN, DROP_SHORT.
- Thủ môn: KEEPER_DIVE, KEEPER_CATCH, KEEPER_HOLD.
- Tắc bóng: TACKLE_APPROACH, TACKLE_COMMIT, TACKLE_RECOVERY.

**Tốc độ chạy phụ thuộc vào state** (không phụ thuộc intent):

| Tốc độ | State |
|---|---|
| **Nước rút 11.2** | PRESS_BALL, RECEIVE_PASS, MOVE_TO_SPACE, ATTACK_SPACE(+_BEHIND), RUN_ON_SHOULDER, CURVED/DIAGONAL/THIRD_MAN/BACK_POST_RUN, OVERLAP, UNDERLAP, CUT_INSIDE, TRACK_RUNNER, TACKLE_APPROACH/COMMIT |
| **Đi bộ 4.2** | IDLE, HOLD_POSITION, HOLD_LINE, HOLD_DEPTH, TACKLE_RECOVERY |
| **Chạy nhẹ 8.4** | Các state còn lại (COVER_SPACE, MARK_MAN, PASS_SUPPORT, RECOVER_SHAPE, RETREAT, BLOCK_LANE, DROP_SHORT, DRIBBLE, …) |

**Intent** (`PlayerMoveIntent`) quyết định mức tiêu hao thể lực và dữ liệu debug. Bảng `PLAYER_SPEED_UNITS_PER_TICK` chỉ dùng cho bước dẫn bóng:

| Intent | anchor | kickoff | cover | cover_space | hold_depth / line | hold_width | mark | track | recover | support / pass_support | chase | run | attack_space | overlap | underlap | cut_inside | press |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| đơn vị/tick | 1.25 | 2.6 | 2.8 | 2.95 | 1.7 | 2.15 | 3.1 | 3.7 | 3.45 | 3.6 | 4.1 | 4.6 | 4.8 | 4.85 | 4.75 | 4.7 | 4.75 |

**Giữ ý định qua các frame (Phase 7):**
- Ở những frame không có quyết định mới của người cầm bóng (bóng đang bay, vừa nhận bóng, tranh chấp…), đội có bóng **giữ ý định tấn công của frame trước** cho tới khi hết hạn (`expiresAtTick`), thay vì chuyển sang mục tiêu của movement (`getTacticalTarget`).
- Trước đây 63 % thời gian cầu thủ tấn công đi theo hệ mục tiêu thứ hai, nên hai hệ thay nhau điều khiển và cầu thủ dồn cục. Giờ con số này còn 25 %.

### 9.4 Vật lý di chuyển (`updatePlayerMovement`)

**Hằng số `MOVEMENT`:**

| walk | jog | sprint | Hệ số khi có bóng | accel | braking | turnSmoothing | arrivalRadius | stopRadius |
|---|---|---|---|---|---|---|---|---|
| 4.2 | 8.4 | 11.2 | 0.88 | 10.8 | 14 | 0.52 | 6.2 | 0.5 |

**Từng bước:**
1. Cách target < 0.5: snap vào target, giảm tốc `v·max(0, 1 − 14·dt)`.
2. `maxSpeed = stateSpeed × clamp(speed/100, 0.78, 1.12) × clamp(stamina/100, 0.72, 1.05) × (có bóng ? 0.88 : 1) × multiplier`.
3. Giảm tốc khi gần đích: `arrivalScale = clamp(dist/6.2, 0.15, 1)`.
4. Đổi hướng:
   - `severity = (1 − dot(hướng cũ, hướng mới))/2`
   - tốc độ × (1 − 0.3·severity)
   - phanh tối đa 0.68
   - làm mượt `clamp(0.52 − 0.14·severity, 0.32, 0.62)`
5. Giới hạn gia tốc: `accel × multiplier × dt × (1 − 0.34·severity)`. Vị trí clamp 0–100.
6. Bước tích phân mỗi snapshot: `dt = clamp(durationMs·0.72/1000, 0.24, 0.9)` khi bóng sống, ngược lại 0.4.

**Multiplier tốc độ** = 1.3 (tempo chung) × `flow.movementTempo` × các hệ số tình huống:

| Tình huống | Hệ số |
|---|---|
| Lightning Dribble | ×1.5 |
| Lùi về tránh việt vị | ×1.3 |
| Đội ghi bàn ăn mừng | ×2.8 |
| Thủ môn đang cứu thua | ×1.15 |
| Đuổi bóng lỏng | ×1.5 |
| Người nhận đường chuyền | ×1.08 |
| Đội thủ khi bóng đang bay | 0.58 (đang áp sát) / 0.72 |
| Đang áp sát | 0.78 |

**Phản xạ:**
- Đội thủ ở snapshot ngay sau khi mất bóng: vận tốc ×0.12 (mô phỏng độ trễ phản ứng).
- Người nhận bóng vào chân: vận tốc = 0.

### 9.5 Ổn định target (`stabilizeMovementDecision`)

Mục tiêu: chuyển động liên tục, mượt, không giật.

- **Trạng thái cam kết cao** (DRIBBLE, RECEIVE, PRESS, OVERLAP, UNDERLAP, CUT_INSIDE, các kiểu chạy, DROP_SHORT, HOLD_WIDTH, RECOVER_DEFENSE): giữ nguyên state thì `target = lerp(target cũ, target mới, 0.78 cho PRESS/RECEIVE/DRIBBLE, 0.52 cho còn lại)`.
- **Vùng neo chiến thuật** (`getTacticalAnchorZone`):
  - Tâm = vị trí nhà + dịch ngang theo bóng + dịch dọc theo phase.

    | Phase | Dịch dọc |
    |---|---|
    | ATTACK | CB +6.5, FB +7.2, DM +5.2, CM +4.8 |
    | BUILDUP | CB/FB +2, DM/CM +1.5 |
    | PRESS | CB +2.5, FB/DM/CM +2, W/ST +1 |
    | LOST | FB/DM/CM −1.5, W/ST −2.5 |
    | BLOCK | ST −1.5, W/CM −1 |

  - Khi có bóng, tâm bị kéo về target theo độ linh hoạt: CB 0.52–0.72, FB 0.72, DM 0.66, CM 0.82, W/ST 0.86, GK 0.18.
  - Nửa bề ngang vùng: GK 5, CB 7, FB/W 8, DM/CM 10, ST 9. Nửa chiều sâu: GK 3, CB 5, FB 7, DM/CM 8, W 10, ST 9. Khi có bóng nhân 1.3 (ngang) và 1.45 (dọc).
- **Chế độ chỉnh nhỏ:** khi đã ở trong vùng và ổn định, bước = `0.22·(target − vị trí) + vector giãn cách + vector mở đường chuyền + dao động ±0.3`, độ dài 0.45–1.8.
- **Hoà trộn:**
  - Trọng số cơ bản: vùng 0.24 · đội hình 0.34 · ý định vai trò 0.30 · hành động với bóng (0.7 khi áp sát/nhận/rê/chạy; 0.28 khi cách bóng ≤ 12; giảm dần theo khoảng cách).
  - Các state hỗ trợ tấn công dùng 0.10 / 0.16 / 0.46 thay cho ba trọng số đầu.
- **Giới hạn điều chỉnh mỗi tick:** độ liên quan = độ gần bóng·0.64 + cùng cánh 0.22 + có đối thủ trong 10 0.18 + …

  | State | Giới hạn |
  |---|---|
  | Hỗ trợ khi có bóng | 5.2–9.5 |
  | Chạy vào khoảng trống | 2.4–5.2 |
  | Hỗ trợ / overlap / cut | 1.8–4.6 |
  | Kèm / theo / cover / giữ vị trí | 1.15–3.8 |
  | Còn lại | 0.5–2.5 |

- **Vùng chết (dead zone):** PRESS 0.75 · HOLD_LINE/COVER/RECOVER/MARK/TRACK/HOLD_DEPTH 1.25 · hỗ trợ/chạy 1.7 · còn lại 3. Ở trong vùng thì đứng yên; target mới cách target cũ < 0.75·r thì giữ target cũ.
- **Giãn cách:**
  - Khoảng cách tối thiểu: CB 8.5, CM/DM 9, W/FB 10, còn lại 8 (đẩy ra 0.82 phần thiếu).
  - Tránh đứng ngay trước hoặc sau người cầm bóng (bước ngang 0.65, lùi 0.25).

### 9.6 Vùng hoạt động theo vai trò (đội nhà; đội khách lấy `100 − y`)

| Vai trò | y min–max | x |
|---|---|---|
| GK | 88–96 | 40–60 |
| CB | 32–88 | vị trí nhà ±16 (trong 22–78) |
| FB | 14–86 | 5–34 / 66–95 |
| DM | 28–78 | 18–82 |
| CM | 16–76 (dâng thêm `round(boxInfiltrationBias·14)`, tối thiểu 10) | 18–82 |
| W | 12–62 | 5–38 / 62–95 |
| ST | 8–45 | 30–70 |

### 9.7 Lựa chọn biến thể có tính tất định

`getTacticalVariant(tick, id, n, holdSeconds)` đổi lựa chọn mỗi `round(holdSeconds·2.5)` tick, lệch pha theo `id`. Nhờ vậy cầu thủ lúc thì bám biên, lúc thì cắt vào trong, mà không cần dùng ngẫu nhiên.

---

## 10. Di chuyển khi có bóng (tấn công không bóng)

### 10.1 Cấu trúc tấn công (`evaluateAttackingStructure`)

Phân vai trò theo thứ tự ưu tiên (Phase 9: tiền vệ được chia việc trước, không còn "ai gần bóng nhất thì hỗ trợ"):

| Vai trò cấu trúc | Số lượng | Ai | Target |
|---|---|---|---|
| **RestDefense** | GK + tất cả CB (tối đa 4) | GK, CB. DM **không** còn thuộc nhóm này: DM là mỏ neo N6 | Vạch sau bóng 25–33 đv, bám ngang theo tiền đạo đối phương (26.7, X5) |
| **WidthProvider** trái/phải | 1 + 1 | W 32, FB 28, CM/AM 10, ±20 nếu đúng cánh | x = 8 / 92 |
| **BallSupport** | N8 (Kết nối); N6 cũng vào nhóm này khi áp lực ≥ 0.62; hậu vệ biên phía bóng nếu còn chỗ (tối đa 2) | `assignMidfieldDuties` | Bảng ở mục 26.3 + tìm khoảng trống |
| **DepthSupport** | N6 (Mỏ neo); hậu vệ biên phía xa | `assignMidfieldDuties` | N6: bảng 26.3. Hậu vệ biên xa: Z1 giữ rộng, Z2–Z3 thu vào làm người thứ ba |
| **Runner** | 1 (2 khi chuyển trạng thái hoặc directness ≥ 0.68) | ST 32, W 28, AM 20 | x 37/63, trước bóng 19 (25 khi chuyển trạng thái) |
| **ForwardOption** | N10 (Phía xa); nếu không có thì 1 ST/W | `assignMidfieldDuties` | Bảng 26.3; tiền đạo thứ hai: half-space, trước bóng 12 |
| **BoxOccupier** | Số còn lại | ST/AM | x 35–65, trước bóng 17 |

- Khoảng cách tối thiểu giữa đồng đội 9.5. Mỗi làn tối đa: cánh 2, half-space 2, trung lộ 3.
- Cảnh báo debug: ZONE_CONGESTION, TEAMMATE_SPACING, SHAPE_MISSING.

**Ý định từ utility AI** (`createAttackingIntentions`, ghi đè target):
- Người nhận: RECEIVE (ưu tiên 100).
- Người vừa chuyền one-two: chạy trả bóng (+18).
- **Đội hình tính theo điểm bóng sẽ tới:** khi quyết định là chuyền, cả đội nhận vị trí mới theo đích của đường chuyền ngay lúc bóng rời chân, và người vừa chuyền cũng có việc mới (N20, N22).
- **FB cùng cánh:** OVERLAP nếu người cầm bóng ở biên (cách trung tâm ≥ 22) và compactness < 0.62, không thì UNDERLAP. Đích ở trước bóng 12 đv (Z2) hoặc 16 đv (Z3). **Không áp dụng** ở Z1, khi GK / CB có bóng, hoặc khi bóng ở trung lộ: lúc đó hậu vệ biên là điểm thoát bóng ngắn.
- **THIRD_MAN_RUN:** ưu tiên N10, rồi W, rồi ST (trước bóng 17, hoặc 25 khi chuyển trạng thái). N6 và N8 **không bao giờ** chạy người thứ ba; không áp dụng ở Z1.
- **N6, N8, hậu vệ biên đang hỗ trợ** đi theo nhiệm vụ của mình, không theo bộ lập lịch chạy chỗ (10.3), trừ khi đang việt vị.
- **Nước rút hỗ trợ (`isUrgent`):** tiền đạo / cánh có bóng mà N6 / N8 cách hơn 17 m, hoặc người cầm bóng bị ép ≥ 0.66.

### 10.2 Hành vi theo vai trò (khi không có target ghi đè)

**GK:** HOLD_DEPTH, cách vạch 3, nhích ngang theo bóng 0.08.

**CB:**
- Lúc triển khai từ sân nhà: tách rộng ±6.5 (khi GK hoặc CB có bóng), đứng gần làm điểm chuyền.
- Ngoài ra **cả hàng thủ dâng lên**: `push = clamp(14 + tiến·0.38 + ổn định·0.24, 10, 34)`. Vạch hàng thủ trong khoảng y 38–78 (home).
- CB gần bóng có thể dâng lên hỗ trợ nếu không có đối thủ quanh bóng (≥ 3.5).

**DM:** Lúc triển khai làm "pivot" cạnh bóng (±7). Lúc tấn công đứng **sau bóng 7 (rest defense)**, kéo ngang 0.28.

**FB:**
- Cánh xa: HOLD_DEPTH và **thu vào trong** 0.28 (rest defense).
- Winger cùng cánh đang bám biên → **UNDERLAP** vào half-space.
- Ngược lại → **OVERLAP** ra biên.
- **Khi chính FB cầm bóng:**
  - bị kẹp biên (x ≤ 12 / ≥ 88 hoặc ≥ 2 đối thủ trong 8) → underlap vào trong, không chạy tiếp ra biên;
  - winger đã vào trong và chưa ở 1/3 cuối → overlap;
  - còn lại → hỗ trợ hoặc underlap.

**CM:**
- **Xâm nhập** khi đang tấn công và đến chu kỳ: số tick hoạt động trong chu kỳ 8 = `round(1 + boxInfiltrationBias·4)`. Chạy vào khe giữa hai CB đối phương, trước bóng `9 + offBallRunBias·5`, cách vạch việt vị 1.8.
- Không xâm nhập thì PASS_SUPPORT:
  - first_phase: cạnh người cầm bóng;
  - progression: cùng cánh ±9–12; cánh xa kéo vào 50 ± 15;
  - 1/3 cuối: "nhịp người thứ ba" lên trước bóng 10, còn lại đứng sau 7–9.

**W:**
- Phối hợp tuyến trên (khi ST/W/CM cầm bóng và bóng đã tiến ≥ 56): người gần nhất làm "tường" (DROP_SHORT), người thứ hai chạy **THIRD_MAN_RUN** sang phía đối diện.
- Cánh xa ở 1/3 cuối: **BACK_POST_RUN** hoặc ATTACK_SPACE. Cánh xa ở chỗ khác: DIAGONAL_RUN hoặc HOLD_WIDTH.
- Sát biên → **CUT_INSIDE**.
- Biến thể cùng cánh: DROP_SHORT / CUT_INSIDE / HOLD_WIDTH / ATTACK_SPACE.
- **Khi chính W cầm bóng:**
  - sát biên hoặc bị ≥ 2 người áp sát → chuyền hỗ trợ hoặc cắt vào half-space (32/68);
  - ở 1/3 cuối và gần trung lộ → tấn công kênh 40/60;
  - thỉnh thoảng giữ độ rộng; mặc định cắt vào trong.

**ST:**
- Lùi nhận bóng (DROP_SHORT) khi bị ép hoặc theo biến thể.
- Các kiểu chạy khác: BACK_POST_RUN, CURVED_RUN, RUN_ON_SHOULDER, ATTACK_SPACE.
- Độ sâu chạy: back post 18, on shoulder 15, cong 13, khác 16. **Luôn dừng trước vạch việt vị 1.5.**
- Kênh chạy: khe lớn nhất giữa các CB hoặc cột xa (x 61/39), x trong 28–72.

**Chọn điểm tốt nhất** (`getCoordinatedAttackingTarget`, cho FB/W/ST/CM): chấm 6 điểm ứng viên theo khoảng trống so với đồng đội và đối thủ, độ thông thoáng đường chuyền, khoảng cách lý tưởng tới người cầm bóng (14; 18–22 khi chạy), độ tiến lên và độ lệch so với target gốc.

### 10.3 Thời điểm chạy chỗ (`evaluateAttackingRunTiming`)

**Thời điểm nhả bóng:** `clamp(0.2 + (1−tempo)·0.19 + (1−composure)·0.12 − áp lực·0.1, 0.16, 0.62)` giây.

**Độ cao hàng thủ đối phương:** người thủ áp chót cách khung thành ≥ 28 → high; ≤ 19 → deep; còn lại balanced.

**Số người được chạy sâu:** `clamp(1 + (high +1 / deep −1) + (vừa đoạt bóng & directness ≥ 0.58 ? 1 : 0), 1, 3)`, mỗi người một làn riêng.

**Chất lượng người chạy:** (anticipation·0.3 + offTheBall·0.32 + accel·0.22 + composure·0.16)/100.

**Kiểu chạy ưa thích:**

| Vai trò | Kiểu chạy |
|---|---|
| ST | BehindLine / CrossFace |
| W, FB | Wide / Diagonal |
| CM, DM | HalfSpace / ThirdMan |
| Gặp hàng thủ lùi sâu | FB chạy Wide, còn lại DropShort |

**Các state ứng viên:** HoldPosition, OfferSupport, PrepareRun, TriggerRun, CurveRun, CheckBack, AbortRun.
- Chấm điểm theo khoảng trống, độ tiến, chất lượng làn, timing, vai trò, mối đe doạ, trừ rủi ro việt vị.
- Rủi ro việt vị > 0.56 với TriggerRun hoặc PrepareRun → −100.
- Việt vị ≥ 4 tick liên tục → buộc CheckBack hoặc AbortRun.
- **Độ bám:** giữ state tối thiểu 2 tick; muốn đổi phải hơn 5.5 điểm.

**Tín hiệu gửi cho người cầm bóng:** RequestRun / TriggerRun (bóng có thể chuyền), HoldRun / DelayPass (chờ).

**Tấn công vòng cấm (plan 1.8, 2.6, `BOX_ATTACK_BALANCE`):**
- Khi bóng cách vạch vôi ≤ 34 đv, có `2 + 3 × playersInBox` người (làm tròn theo xác suất, bốc một lần mỗi pha có bóng, 2–5) nhận một vị trí trong vòng cấm. Trước plan 2.6 là `1 + 3 × playersInBox` (1–4).
- Thứ tự ưu tiên người nhận: ST/CF/SS → AM → tiền vệ cánh phía xa → tiền vệ cánh → CM.
- Thứ tự vị trí: cột gần (6.5 đv) → cột xa (7.5) → chấm penalty (11) → rìa vòng cấm (15) → giữa vòng 5m50 (4.5). Cột gần là cột phía bóng.
- Khi quả tạt / cut-back đã đi, số người lao vào vòng cấm cũng theo `playersInBox` và không bị giới hạn bởi vạch việt vị nữa (mục 7.6).
- Họ đứng sâu nhất có thể nhưng **không vượt vạch an toàn việt vị** (trạng thái PrepareRun → `DELAY_RUN`).
- Điểm chọn trạng thái: +30 cho việc giữ vị trí trong vòng cấm, −16 cho việc lùi về (CheckBack / OfferSupport).

### 10.4 Di chuyển tránh việt vị (`getOffsideAwareTarget`)

Vạch an toàn = vạch việt vị hiệu lực − (ST 0.9, W 1.3, khác 2).

1. Đang việt vị → lùi về (CHECK_BACK_ONSIDE hoặc DROP_SHORT).
2. Target sẽ việt vị và chưa sẵn sàng nhận → kéo về vạch an toàn: RUN_ON_SHOULDER (ST), CURVED_RUN (W), THIRD_MAN_RUN (CM), STAY_ONSIDE.
3. Gần vạch → `lerp(target, vạch an toàn, 0.58)` (DELAY_RUN / DIAGONAL_RUN).
4. Đang là người nhận và hợp lệ → ATTACK_SPACE_BEHIND hoặc DIAGONAL_RUN.

---

## 11. Di chuyển khi mất bóng (phòng ngự, pressing, kèm người)

Có hai lớp. **Defensive Utility AI** (`match-defensive-ai.util.ts`) giao nhiệm vụ cho gần như mọi hậu vệ. **Movement AI** (`match-movement.util.ts`) xử lý người không có nhiệm vụ, người áp sát và giai đoạn chuyển trạng thái.

### 11.1 Defensive Utility AI

**Cấu hình:**
- Thời gian dự đoán: người 0.55 s, bóng 0.42 s.
- Ngưỡng áp sát gắt 0.82. Tầm tắc 2.35, ngưỡng xác suất tắc 0.61.
- Kèm cách 2.6. Hành lang trung tâm 31–69. Nhiễu quyết định tối đa 0.055.

**Phase phòng ngự:**
- **counter_press:** vừa mất bóng và an toàn (counterPress ≥ 0.48, bóng chưa quá gần khung thành < 0.82, ≥ 2 hậu vệ trong 12 quanh bóng).
- **retreat:** vừa mất bóng nhưng không an toàn; hoặc bóng rất gần khung thành (> 0.78) mà pressing < 0.72.
- **settled:** còn lại.

**Kích hoạt pressing (press triggers):**

| Trigger | Điều kiện |
|---|---|
| poor_touch | Bóng cách chân > 2.15 hoặc bóng lỏng |
| back_to_goal | Đang quay lưng về khung thành |
| touchline_trap | x ≤ 9 hoặc ≥ 91 |
| isolated_carrier | Không có đồng đội trong 13, có ≥ 1 hậu vệ trong 11 |
| risky_pass | Đường chuyền rủi ro |
| turnover | Vừa mất bóng |

**Đánh giá mối đe doạ:**
`gần khung thành·0.28 + ở trung lộ·0.18 + khoảng trống·0.16 + khả năng nhận bóng·0.2 + khả năng chạy·0.12 + 0.16 (người cầm bóng) + 0.1 (trong vòng cấm)`.

**Người áp sát chính:**
- Chi phí = khoảng cách + chi phí vai trò (CB 0.8, FB 0.25) + độ lệch vị trí nhà·0.025 − 0.4 (nếu đứng phía khung thành) − (aggression + stamina)·0.2.
- Phải ở trong `14 + 7·pressing + 3·độ tiến của bóng`. Nếu không ai đủ điều kiện thì **không áp sát** (giữ khối).

**Người áp sát thứ hai:** chỉ khi áp sát gắt (pressing ≥ 0.82 − risk·0.06, có ≥ 1 trigger, không ở phase retreat). Là người không phải CB gần nhất, trong 11.

**Vị trí áp sát:** đứng phía khung thành cách 1.4 (người chính) hoặc 3.2 (người phụ), lệch ra phía biên để **ép người cầm bóng ra biên**.

**Cover:** người gần vị trí nhà của người áp sát nhất (CB/DM/FB được ưu tiên −2.4), đứng sau và hơi lệch về phía khung thành.

**Cắt bóng:** bóng lỏng hoặc đang lăn nhanh > 2.4 → hậu vệ rảnh gần nhất lao tới điểm dự đoán.

**Kèm người:**
- Duyệt mối đe doạ theo điểm giảm dần. Ngưỡng: man 0.2 / hybrid 0.34 / zonal 0.58 (hoặc runThreat ≥ 0.72 thì luôn kèm).
- Chi phí chọn người kèm = khoảng cách + vai trò (FB kèm người ở biên −3; CB/DM kèm trung lộ −2.4; ST +4) − (marking + awareness)·2.2.
- runThreat ≥ 0.54 hoặc receiveThreat ≥ 0.78 → **TrackRunner**, không thì **MarkOpponent**. Đứng phía khung thành cách 2.6.
- **Mỗi đối thủ tối đa 1 người kèm.**

**Người còn lại:**
- FB phía bóng khi bóng ở biên (x ≤ 24 / ≥ 76) → BlockLane chặn đường tạt.
- DM/CM → BlockLane đường chuyền vào mối đe doạ chưa ai kèm.
- Còn lại → Retreat hoặc HoldShape.

**Vị trí đội hình (`getShapeTarget`):**
- Hàng thủ cách khung thành **17 + defensiveLine·17**, dịch ±7 theo bóng.
- Dồn ngang: `(ballX − 50)·(0.18 + compactness·0.24)`.
- Thu vào trong: `(50 − homeX)·compactness·0.16`.

**Điểm utility:**

| Hành động | Điểm |
|---|---|
| HoldShape | 0.45 + compactness·0.24 + (CB/FB 0.18) + độ lệch·0.18 − 0.7 nếu là người áp sát |
| TrackRunner | runThreat·0.78 + threat·0.58 + awareness·0.17 + speed·0.13 (+0.62 nếu được ưu tiên) |
| MarkOpponent | threat·0.62 + marking·0.3 + (man 0.22 / khác 0.08) (+0.58) |
| PressBall | 0.5 + pressing·0.45 + trigger/3·0.34 + độ gần·0.34 + (chính 0.54 / phụ 0.18) + aggression·0.1 − nguy hiểm vòng cấm·(CB 0.28) |
| Cover | 0.38 + nguy hiểm trung lộ·0.3 + teamwork·0.22 + positioning·0.2 + 0.75 nếu là người cover |
| BlockLane | 0.36 + nguy hiểm trung lộ·0.32 + receiveThreat·0.46 + (DM 0.28, CM 0.15) |
| Tackle | Chỉ khi ≤ 2.35 và xác suất ≥ ngưỡng: 0.82 + p·0.94 + … |
| Intercept | Bóng đang lăn: 0.61 + reach·0.72 + awareness·0.22 |
| Retreat | 0.28 + độ tiến·0.32 + độ lệch·0.2 + 0.92 nếu ở phase retreat |

- Áp dụng cho mọi hành động: +0.075 nếu giữ hành động hiện tại; −0.28 nếu chuyển trạng thái bị cấm; mệt → −(1 − stamina)·0.2 cho Press/Track/Tackle.
- Nhiễu và độ rung target giảm dần theo chỉ số "mental".

**Độ sâu hàng thủ (`getShapeTarget`, `DEFENSIVE_LINE_BALANCE`, plan 1.8):**
- Đo từ vạch vôi thật. Khi ổn định: `13 + defensiveLine·17` đv, cộng tối đa +7 khi bóng ở phần sân đối phương.
- Hàng thủ luôn ở **phía khung thành so với bóng** một khoảng 9 đv, giảm dần xuống 4 đv khi bóng vào vòng cấm.
- Sâu nhất là 7 đv trước khung thành.
- Phần lớn thời gian hậu vệ đang kèm người (`MarkOpponent`), nên vị trí thực còn phụ thuộc người tấn công.

### 11.2 Movement AI phòng ngự

**Phản pressing (TRANSITION_LOST_BALL, ~6 tick):**
- **2–3 người gần nhất** (3 nếu ≤ 3 tick) áp sát gắt, trong bán kính 32.
- Chi phí = khoảng cách + rủi ro vị trí (CB 11, FB 5, DM 3) + phạt tiền đạo lười `(1 − workRate)·(18 ST/W | 8) + stayForward·8`.
- Người cover phản pressing đứng cạnh và sau bóng (trong 38; CB chỉ cover khi nguy hiểm ≤ 0.65).
- Những người còn lại **RECOVER_DEFENSE**: lùi về nhanh theo workRate, đứng phía khung thành so với bóng.

**Người áp sát được chỉ định (DEFENSIVE_PRESS):**
- 1 người; 2 người nếu bóng ở phần sân nhà và nguy hiểm ≥ 0.42.
- Phạt theo vai trò: CB 10 (khi rất nguy hiểm) / 28; FB 7 / 12; DM 3; ST/W 2; CM 0. Như vậy **CM/DM/ST áp sát trung lộ, FB/W áp sát biên**.

**Áp sát khẩn cấp:** bóng vào vùng trách nhiệm của cầu thủ.
- CB: nguy hiểm ≥ 0.54, trong 15, bóng ở trung lộ.
- FB: ≥ 0.42, trong 14, cùng cánh.
- DM/CM: trong 12–16.
- GK: trong 10.

**Hàng thủ (CB/FB) di chuyển như một khối:**
- Độ sâu hàng thủ hoà trộn giữa vị trí nhà, vị trí bóng và độ lùi theo tốc độ tấn công của đối phương; giới hạn cách khung thành 15–42.
- Dịch ngang chung: `clamp((ballX − 50)·0.22, ±6.5)`.
- **CB theo người chạy:** ST đối phương đã vượt hoặc đang băng qua vạch → TRACK_RUNNER.
- **Bước lên áp sát:** chỉ người gần bóng nhất trong hàng thủ (CB ≤ 28, FB ≤ 24), khi bóng vào vùng trách nhiệm, hoặc khi bóng ở trung lộ giữa các tuyến mà có người cover phía sau, không có người chạy nguy hiểm và không có đồng đội khác ở gần.
- Ngoài ra: HOLD_LINE / RECOVER_SHAPE, hoặc MARK_MAN nếu đối thủ đứng giữa các tuyến (trong 18).
- FB cánh xa thu vào 0.16. FB đứng thấp hơn CB 1.5. Khoảng cách giữa các hậu vệ được hiệu chỉnh ±3.

**Tiền vệ:**
- Kèm theo ưu tiên (`getMarkPriority`): **người cầm bóng 5 > người chạy sau hàng thủ 4 > giữa các tuyến 3 > tự do ở trung lộ 2 > cùng cánh 1**.
- Phạt 9 cho mỗi đồng đội đã nhắm cùng đối thủ (tránh kèm trùng).
- Không kèm thì COVER_SPACE / RECOVER_SHAPE: đứng chắn giữa người cầm bóng và đối thủ ở trung lộ nhất, bù khoảng trống với tiền vệ bên cạnh.

**Tiền đạo cánh:** theo FB đối phương. Cùng cánh thì thu vào half-space 28/72 và chắn.

**Tiền đạo:** chắn đường chuyền vào tuyến giữa (đứng trước bóng 14 phía khung thành nhà, x 32–68), **không lùi hẳn về hàng thủ**.

**"Tiền đạo lười"** (stayForward ≥ 0.45 và workRate ≤ 0.55): đứng cao chờ phản công.

### 11.3 Thủ môn

- Có bóng: HOLD_DEPTH, cách vạch 3. Lúc chuyển trạng thái kéo vào giữa 0.45.
- Mất bóng: đứng x = `50 + (ballX − 50)·0.13` (42–58), sát vạch.
- Đuổi bóng lỏng trong 18; áp sát khẩn cấp trong 10. Không bao giờ phản pressing.
- Cứu thua: lao tới `lerp(GK, bóng, 0.82 nếu bắt / 0.68 nếu đổ người)`.
- Chưa có hành vi "sweeper keeper".

---

## 12. Quyết định của người cầm bóng

`resolveAttackingUtilityDecision` → `runAttackingUtilityAi` là **nơi duy nhất quyết định** người cầm bóng làm gì.

### 12.1 Đánh giá tình huống

- **Áp lực:** `clamp01(Σ đối thủ trong 18: (18 − gap)/18 · (1 + tốc độ áp sát) / 1.75)`.
- **Hướng người:** `bodyAlignment = (dot(hướng mặt, hướng khung thành) + 1)/2`.
- Đang chuyển trạng thái: ≤ 7 tick. Có cơ hội đá một chạm: event trước là PASS.

### 12.2 Các lựa chọn

| Lựa chọn | Khi nào được tạo |
|---|---|
| `hold` (giữ bóng), `wait` (chờ người chạy), `carry_ball` (dẫn bóng) | Luôn có |
| `dribble` (rê qua người) | Có đối thủ gần (W ≤ 16, khác ≤ 13) và hết cooldown |
| `pass` × kiểu chuyền | Mỗi đồng đội không phải GK, không việt vị, rủi ro việt vị dự đoán ≤ 0.56, rủi ro bị cắt chấp nhận được |
| `shoot` × kiểu sút | Trong tầm, góc và tầm nhìn đủ (mục 15) |

**Kiểu chuyền:**

| Kiểu | Điều kiện |
|---|---|
| short | ≤ 31 |
| long | ≥ 24 |
| through | Người nhận đang chạy và đủ tốc độ, có tín hiệu TriggerRun/CurveRun, rủi ro việt vị ≤ 0.42 |
| one_touch | Có cơ hội một chạm, ≤ 25 |
| one_two | 5–22 và không quá lùi |
| switch | Chuyển cánh: lệch ngang ≥ 34 và dài ≥ 30 |
| cross | Bóng ở cao (y ≥ 68 / ≤ 32), ở biên, người nhận ở trung lộ |
| cut_back | Sát đường biên ngang, người nhận ở trung lộ, chuyền ngược |
| back | Chuyền về |

### 12.3 Chấm điểm (0–100)

- **hold:** `28 + (1−p)·10 + (1−tempo)·7 + compactness·3`.
- **wait:** `24 + (1−p)·10 + số người đang chạy + tín hiệu DelayPass·3`.
- **carry_ball:** `8 + khoảng trống·21 + độ tiến·18 + kỹ thuật·20 + nguy hiểm·10 + … − áp lực·23 − rủi ro mất bóng·18`.
  - Thiên hướng dẫn theo vai trò: GK .04, CB .48, FB .72, DM .62, CM .86, AM .98, W 1, ST .76.
- **dribble:** `12 + xác suất thành công·27 + cơ hội đấu 1v1·14 + giá trị thoát·10 + …`.
  - Xác suất thành công = `0.36 + chất lượng rê·0.48 − chất lượng hậu vệ·0.24 − áp lực·0.13`.
- **pass:** `8 + (hoàn thành·0.58 + làn·0.42)·18 + độ tiến·(10 + directness·8) + giữ bóng·10 + giải toả áp lực·10 + hỗ trợ·9 + chuyển cánh·8 + lợi thế người nhận·7 + phá tuyến·(11 + directness·7) + tạo cơ hội·14 + kết nối tuyến giữa·12 + timing·8 + …`.
  - Cộng thêm: phối hợp đang diễn ra +24; áp lực ≥ 0.66 thì +22; đường chuyền nguy hiểm +10.
  - Trừ: rủi ro bị cắt·24, rủi ro việt vị·40, phạt chuyền vượt tuyến, phạt chuyền lùi khi không bị ép.
- **shoot:** `3 + xG·112 + tầm nhìn·8 + chân thuận·4 + … + 18 nếu xG ≥ 0.4 + shootingPriority·8 − phạt khoảng cách·24 − bị chặn·18 − góc xấu·12 − áp lực·15 − xG thấp·22`. Ngoài tầm tối đa thì nhân 0.1.

**Chuyền vượt tuyến từ GK/CB/FB** (bỏ qua ≥ 2 tuyến) chỉ được phép khi người nhận rất thoáng (≥ 0.68), hoàn thành ≥ 0.64, đối thủ dâng cao, người nhận đang TriggerRun an toàn, và không có điểm chuyền an toàn ở tuyến giữa (hoặc directness ≥ 0.7). Nếu không đủ điều kiện, bị phạt khoảng 18 điểm.

**Độ dài đường chuyền (Phase 7):**
- Chuyền < 8 m khi không bị áp sát (và không phải one-two) bị trừ tới 14 điểm (`comfortablePassMeters`, `tooShortPassPenalty`).
- Thưởng chuyển cánh giảm (`2 + switchValue·4`, trước là `5 + switchValue·7`).
- Người hỗ trợ (`BallSupport`) đứng **chéo phía trong** khi bóng ở gần biên (hậu vệ cánh chạy chồng trong thay vì đứng cạnh tiền vệ cánh), và lùi chéo 6 đv ở các vị trí khác.
- Khoảng cách tối thiểu giữa đồng đội 9.5 đv (trước 7.2).
- Đo 15 trận: độ dài trung vị 16 m (thực tế ~16–18 m); chuyền < 5 m 10 % (trước 12–15 %); hậu vệ cánh và tiền vệ cánh chung hành lang 21 % (trước 31 %).

**Bổ sung (plan 1.3 / 1.8):**
- **Giá trị cơ hội của đường chuyền:**
  - `receiverShotXg` = xG nếu người nhận dứt điểm một chạm ngay tại điểm nhận. Dùng cùng hàm xG: góc sút, đường sút bị che, người kèm trong 7 đv, khả năng dứt điểm, đánh đầu nếu là quả tạt.
  - `expectedChanceXg = completion × receiverShotXg`.
  - Điểm cộng thêm: `28·(1 − e^(−expectedChanceXg/0.06))`, tức 0.1 xG ≈ +23, 0.01 ≈ +4.
- **Áp lực sát người `closePressure`** (đối thủ trong 7 đv) thay cho `pressure` (18 đv, luôn bão hoà ở 1/3 cuối sân) ở các chỗ sau:
  - thưởng giải toả +22;
  - thưởng/phạt chuyền về;
  - quyền chuyền thay vì dẫn bóng;
  - phá cam kết hành động;
  - áp lực trong xG.
- **Trần mềm:** điểm trên 85 tăng chậm dần, tiệm cận 100 (`softCapOptionScore`), thay cho cắt cứng ở 100. Nhờ vậy hai phương án tốt không bị bằng điểm nhau.

**Bổ sung (Phase 8–9):**
- **Đường chuyền dùng đúng mô hình sẽ phân xử nó:** `deliveryChance = (1 − khả năng bị cắt) × (1 − khả năng chuyền hỏng)`, và `completion = deliveryChance × (0.78 + 0.22 × đánh giá chung)`. Trước đây AI và engine dùng hai mô hình khác nhau nên người cầm bóng liên tục chọn đường chuyền chắc chắn bị cắt.
- **Giá của việc mất bóng:** trừ `khả năng bị cắt × (62 ở khung thành nhà → 26 ở khung thành đối phương)`. Quả tạt và căng ngược chỉ chịu 35 % vì bị phá ra vẫn còn bóng hai.
- **Luật toàn đội (`scoreTeamRules`, mục 26):** phất dài (U8, L1–L3), chuyền trong vùng trước khung thành nhà (U1), đưa bóng vào tiền vệ (U2), chuyền ngược xa (V1–V4), nhả bóng (H1), che bóng (H3), vòng cấm đông (K1–K3). Mã đã áp dụng được ghi trong `pass.buildUpCodes`.
- **Chống chuyền qua lại (N26):** trả bóng ngay cho người vừa chuyền mà không tiến lên thì trừ 9. Chuyền < 8 m cho người cũng đang bị kèm vẫn bị trừ dù người cầm bóng đang bị ép.
- **Dẫn tiếp thay vì sút (S1, `evaluateCarryToShoot`):** so xG hiện tại với xG sau khi dẫn × khả năng giữ được bóng. Trống ≥ 9 đv phía trước, cách khung thành 9–38 m và không bị ép thì điểm cú sút giảm, điểm dẫn bóng tăng.
- **Phá bóng (`evaluateClearance`, 25.7):** xét sau khi AI chọn, trước khi thực hiện. Phá khi `phương án ngắn tốt nhất` dưới ngưỡng và áp lực trên ngưỡng của từng mã C1–C6.
- **Một chạm (`getFirstTouchPlayChance`, N40–N43):** bỏ qua nhịp khống chế. Trước đây chuyền một chạm, sút một chạm và đánh đầu từ quả tạt không bao giờ xảy ra trong bóng sống.

### 12.4 Loại bỏ và chọn

- **Loại cú sút** khi:
  - xG < 0.075;
  - vừa nhận bóng mà không phải "cơ hội rõ ràng" (cơ hội rõ ràng = xG ≥ 0.42, tầm nhìn ≥ 0.58, góc ≥ 0.46);
  - không phải cơ hội rõ ràng và không hơn `max(chuyền, dẫn) + 8`.
- Nhiễu ±2.2.
- **Cổng chuyền và dẫn:** chuyền chỉ được chọn khi bị áp lực ≥ 0.66, hoặc là đường chuyền nguy hiểm / phối hợp, hoặc hơn lựa chọn dẫn tốt nhất 8 điểm (1.5 nếu là chuyền luân chuyển an toàn).
- **Cam kết:** dẫn/rê/giữ/chờ được giữ tối thiểu 2 tick. Đổi lựa chọn phải hơn 5 điểm. Rê xong có cooldown 5 tick.
- **Lỗi thực hiện:** `0.04 + (1 − kỹ năng liên quan)·0.38 + mệt·0.2 + áp lực·0.3 + độ khó` (through/cross/switch +0.08; một chạm/đánh đầu/sút xa +0.09).

### 12.5 Từ quyết định đến hành động

| Lựa chọn AI | Hành động |
|---|---|
| pass | Chuyền (mục 13) |
| carry_ball, dribble | Dẫn bóng; tính 1v1, skill rê, rồi đến lượt tắc (mục 16) |
| wait | Đổi hướng hoặc lùi lại một chút |
| hold, hoặc sút bị huỷ | Giữ bóng sát chân |
| shoot | Sút (mục 15) |

---

## 13. Chuyền bóng & phối hợp

### 13.1 Thực hiện đường chuyền (`resolveDebugPassingAction`)

- **Target** = target AI chọn, cộng lệch theo lỗi thực hiện: bán kính `err·(1.1 + min(3.2, dist·0.065))`, góc ngẫu nhiên.
- **Phase chuyền:** pressure_escape / transition / build_up / combination / chance_creation. Cự ly lý tưởng lần lượt 9 / 22 / 14 / 16 / 18.
- Nếu tại thời điểm chuyền người nhận AI chọn bị việt vị, hệ thống chọn lại người khác không việt vị.
- **Xác suất hoàn thành (heuristic):** `0.3 + kỹ thuật·0.38 + làn·0.22 + độ thoáng·0.12 − áp lực người nhận·0.14 − phạt cự ly − phạt kiểu`, clamp 0.05–0.98.
  - Kỹ thuật chuyền dài = longPass·.44 + pass·.31 + vis·.25. Chuyền ngắn = pass·.58 + vis·.27 + longPass·.15.
- Thứ tự kết quả (Phase 8): **việt vị (P1) → bị chặn ngay chân (P2) → bị cắt gọn (P3) hoặc bị chạm bật ra (P4) → không chiến (A3, A4) → thủ môn ra cản (P9, G4, G5) → chuyền hỏng (P5) / ra ngoài (P6) → đồng đội khác lấy trước (P7) → tới người nhận (P11) hoặc khống chế lỗi (P10)**. Đường chuyền không hỏng luôn nằm trong sân (x, y trong 5–95).

### 13.2 Cắt bóng (`match-pass-interception.util.ts`, plan 1.5)

- Dùng **vị trí và vận tốc thực** của mọi cầu thủ phòng ngự (trừ GK) ở frame trước. Vị trí được ngoại suy thêm thời gian phản ứng 0.22 s.
- **Bóng sệt** (short, back, one_two, through, cut_back):
  - Tìm điểm gần nhất trên đường bóng. Bỏ qua các điểm có t < 0.08, vì phần sát người chuyền là việc của pressing/tắc bóng.
  - Bóng tới điểm đó sau `quãng / 30 đv/s`.
  - Hậu vệ tới sau `0.22 s + max(0, khoảng cách − tầm với 1.7) / tốc độ chạy`, trong đó tốc độ chạy = 6 + speed/acc · 6 đv/s.
  - Biên thời gian `margin` = thời gian bóng tới − thời gian hậu vệ tới:
    - `margin < −0.4 s` thì không cắt được;
    - còn lại, cơ hội = `0.45 + margin·1.5`, trần 0.85.
  - **Đoạn cuối** (t ≥ 0.85) là **tranh chấp lúc nhận bóng**: cơ hội = `0.42 + (khoảng cách người nhận − khoảng cách hậu vệ tới điểm nhận)/5`, trần 0.75. Vì vậy người kèm đứng sau lưng người nhận hiếm khi cướp được bóng chuyền vào chân.
- **Bóng bổng** (long, switch, lob, cross):
  - Bay qua đầu, nên chỉ tranh chấp ở **điểm rơi** (bán kính 9 đv, cộng quãng hậu vệ kịp chạy trong lúc bóng bay).
  - Cơ hội = `nền + ưu thế khoảng cách/7`. Nền: long .46, switch .40, lob .44, cross .60. Trần .78.
- Mọi cơ hội được nhân với `clamp(1 + (tackle hậu vệ − độ chính xác người chuyền)/160, 0.7, 1.3)`.
  - Độ chính xác bóng sệt = pass·.6 + vision·.4.
  - Độ chính xác bóng bổng = longPass·.6 + vision·.4.
- Thử lần lượt theo thứ tự bóng gặp hậu vệ, dùng RNG tất định. Người cắt được là hậu vệ thắng tranh chấp, bóng nằm ở **điểm cắt thực**. Eagle Eye được miễn cắt.
- **Giữ gọn hay chỉ chạm được (P3 / P4):** cắt trên đường bóng giữ gọn với tỉ lệ `0.52 + margin·0.9` (0.25–0.92); cắt lúc nhận bóng 0.66. Còn lại bóng bật ra thành bóng không chủ.
- **Chặn ngay chân (P2, `resolvePassBlock`):** đối thủ trong 3.8 đv phía trước, lệch không quá 1.5 đv. Cơ hội tối đa 22 %, càng gần càng cao. Không áp dụng cho bóng bổng.
- **Chuyền hỏng (P5, `getMisplacedPassChance`):** `0.018 + (88 − độ chính xác)/100·0.14 + áp lực·0.075 + cự ly·0.1 + độ khó của kiểu chuyền`, trần 34 %. Bóng lệch 3.5–12 đv, thường quá mạnh hoặc quá nhẹ, một phần lệch hướng.
- **Không chiến ở điểm rơi:** hậu vệ thắng trong vùng trước khung thành nhà thì 82 % đánh đầu phá ra, nơi khác có tranh chấp thì 55 %; còn lại khống chế được bóng.
- **Kết quả đo trước Phase 8** (200 trận):
  - Chuyền thành công 84%: ngắn 87%, về 87%, dài 74%, chuyển cánh 82%, chọc khe 37%.
  - Cắt bóng giảm từ 148 xuống ~50 lần mỗi trận.

### 13.3 Phối hợp (combination)

- **One-two:** đường chuyền kiểu `one_two` tạo combination bước 1 (hết hạn sau 5 tick). Người làm "tường" nhận bóng thì bị buộc trả lại kiểu one_two (bước 2, hết hạn sau 3 tick).
- **Tam giác:** nếu có người thứ ba hợp lệ (ST/W/CM, cách 6–30, diện tích tam giác ≥ 18, không việt vị, điểm ≥ 0.42) thì ưu tiên chuyền cho người thứ ba.
- Người tham gia phối hợp chạy tiếp (THIRD_MAN_RUN, ATTACK_SPACE_BEHIND, DIAGONAL_RUN), được giới hạn để không việt vị.
- Utility AI: chuyền cho người trong phối hợp +24, cho người ngoài −12.
- **Cặp vai trò có điểm phối hợp:**

| Cặp | Điểm |
|---|---|
| Tiền đạo – tiền đạo | .42 ở 1/3 cuối |
| W – FB cùng cánh | .34 |
| CM/DM – W | .28 |
| ST nhả lại cho CM/DM | .3 |
| DM chuyển cánh | .32 |
| FB chuyền vào CM/DM ở half-space | .26 |

---

## 14. Việt vị

- **Vạch việt vị:** cầu thủ phòng ngự áp chót, **tính cả GK**, có thể dự đoán theo vận tốc. Vạch hiệu lực là vạch cao hơn giữa người áp chót và bóng. Vạch an toàn = vạch hiệu lực ∓ 1.35–1.6.
- **Vị trí việt vị:** ở phần sân đối phương, đứng trước bóng > 0.1 và vượt người áp chót > 0.1.
- Cảnh báo "gần vạch": trong 2.8–3.2.
- **Thời điểm kiểm tra:**
  1. Khi tạo lựa chọn chuyền: loại người đang việt vị hoặc có rủi ro việt vị > 0.56; chọc khe cần ≤ 0.42.
  2. **Chụp lại lúc chuyền** (`captureOffsideSnapshot`):
     - Thời gian nhả bóng: chọc khe với người đã cam kết chạy 0.38 s, chọc khe khác 0.30 s, vào chân 0.14 s.
     - Dự đoán vị trí bóng, hậu vệ và người nhận tại thời điểm đó.
  3. **Khi người việt vị chạm bóng** (25.39): nếu ảnh chụp cho thấy việt vị → đường chuyền vẫn đi như thường, người nhận chạm bóng, lúc đó trọng tài mới thổi (event OFFSIDE); đối phương đá phạt gián tiếp ở chỗ chạm bóng (clamp 6–94). Bị cắt trước khi chạm thì không việt vị.
- **Rủi ro việt vị dự đoán:** việt vị 0.82 / gần vạch 0.26 / hợp lệ 0.04, cộng thêm theo khoảng cách tới vạch, chất lượng người chạy, bẫy việt vị (+0.14); CheckBack −0.24.
- **Bẫy việt vị** được coi là đang bật khi vận tốc dâng lên trung bình của hàng thủ ≥ 1.15.
- **Sửa ở Phase 7 (trước đây 0 việt vị / trận):**
  - Nếu người AI chọn chuyền đang việt vị, đường chuyền vẫn đi và trọng tài thổi phạt. Trước đây engine lặng lẽ đổi sang một đồng đội đứng đúng luật.
  - **Chạy sớm (`applyRunMistiming`, `OFFSIDE_BALANCE`):** người đang chạy sát vạch (TriggerRun / CurveRun / PrepareRun) có xác suất xuất phát sớm 0.8–3.2 đv.
    - Xác suất = `(0.05 + rủi ro việt vị dự đoán·0.75) × (1.35 − khả năng đọc tình huống·0.6)`, trần 0.6.
    - Khả năng đọc tình huống = vision·.5 + balance·.25 + acceleration·.25.
  - Đo 200 trận: ~1 việt vị / trận.

---

## 15. Sút bóng & thủ môn

### 15.1 Tầm sút và xG (plan 1.3)

- **Hệ hình học chung** (`match-pitch.util.ts`):
  - Khung thành nằm ở **y = 4** (home tấn công) và **y = 96** (away tấn công). Ngoài hai vạch này là bóng ra ngoài.
  - Mọi khoảng cách sút tính bằng **mét** (`distanceToGoalMeters`).
- **Một bảng tầm sút duy nhất** (`match-shot-range.util.ts`), tính bằng mét:

| Vai trò | GK | CB | FB | DM | CM | AM | W | SS | ST |
|---|---|---|---|---|---|---|---|---|---|
| Tầm | 0 | 11 | 16 | 17 | 20 | 23 | 22 | 25 | 26 |

  - Cộng tối đa +4 m theo longShots (từ 60 đến 100) và +3 m nếu có skill sút mạnh.
  - Utility AI có trần chung 34 m.
  - Engine kiểm tra lại với biên +3 m.
  - Bỏ ngưỡng cũ `max(maxShotDistance, 46)`.
- **Kiểu sút AI:** normal, long_range (≥ 22 m và chất lượng sút xa ≥ 0.66), first_time (một chạm), placed (≤ 28 m), power (≥ 13 m hoặc bị ép), header (sau quả tạt, ≤ 22 m).
- **xG đã hiệu chỉnh** (`estimateShotExpectedGoal`):
  - Công thức: `0.85·e^(−d/7.5) × (0.25 + 0.75·độ chính diện) × (0.35 + 0.65·tầm nhìn khung thành) × (1 − 0.22·áp lực sát người) × (0.7 + 0.4·dứt điểm) × (0.85 + 0.3·thủ môn lộ góc) × (0.85 + 0.15·chân thuận) × kiểu`.
  - Hệ số kiểu: header 0.6, first_time 0.95, placed 1.05.
  - Một cú sút chính diện, không bị ép ≈ 0.38 ở 6 m, 0.20 ở 11 m, 0.09 ở 16.5 m, 0.06 ở 20 m, 0.03 ở 25 m.
- **Quyết định sút:**
  - Điểm sút cùng thang 0–100 với chuyền và dẫn bóng: `100·(1 − e^(−xG/0.03))`, cộng thiên hướng vai trò (ST +7 … CB −14), shootingPriority, độ điềm tĩnh và kiểu sút, trừ phần bị che, chân không thuận và sai số.
  - Chỉ loại phương án khi xG < 0.015 hoặc ngoài tầm vai trò.
  - Vừa nhận bóng (đang khống chế) mà xG < 0.2 thì trừ 10 điểm, không loại hẳn.
- **Áp lực sát người (`closePressure`):**
  - Tính từ đối thủ trong 7 đv. Dùng cho thưởng "giải toả áp lực", thưởng/phạt chuyền về và cho xG.
  - `pressure` cũ (bán kính 18 đv) luôn bão hoà ở 1/3 cuối sân, khiến AI chuyền về liên tục.

### 15.2 Loại cú sút và điểm nhắm

**Loại cú sút** (`chooseShotType`, chọn có trọng số trong top 3):

| Loại | Điểm |
|---|---|
| POWER | 0.28 + cự ly + (CM/ST 0.1) |
| PLACED | 0.42 + góc·0.24 + gần |
| LOW_DRIVEN | 0.22 + (≤ 14 m: 0.34) |
| CHIP | 0.5 nếu thủ môn ra xa > 12 và ≤ 22 m |
| NEAR_POST | 0.18 + ở biên |
| FAR_POST | 0.26 + ở biên 0.34 |
| FIRST_TIME | sau chuyền/góc 0.34 |
| DESPERATE | 0.08 + áp lực·0.26 |
| HEADER | dùng khi đánh đầu |
| KAISER_SHOT | khi có Kaiser |

**Vùng nhắm** (11 vùng):
- Có: 4 góc khung thành, giữa thấp, giữa cao, cột gần, cột xa, dứt điểm chéo góc, sút sệt, sút mạnh lên cao.
- Mỗi vùng chấm theo vị trí người sút, loại cú sút, vị trí thủ môn (phía trống, phía xa, chip khi thủ môn ra xa, tránh sút vào giữa) và áp lực.

### 15.3 Độ chính xác và lỗi

- **Độ chính xác** = `clamp(0.54 + shoot·0.34 + góc·0.12 + loại − áp lực·0.24 − độ lệch biên − cự ly − phạt khi đang chạy, 0.18, 0.96)`.
  - Theo loại: PLACED +0.14, LOW +0.08, POWER −0.12, KAISER −0.08, FIRST_TIME −0.16, HEADER −0.12, DESPERATE −0.22, CHIP −0.1.
  - Phạt khi đang chạy: tối đa 0.12; balance cao thì giảm phạt.
- **Sai số:** bán kính `(0.8 + d·0.1 + biên·1.6 + áp lực·2.2 + (1−acc)·4.2) × hệ số loại`. POWER/KAISER/DESPERATE có thể sút quá đà. Kết quả bị giới hạn x 28–72.
- **Tốc độ bóng sút** = `43.42 × (hệ số loại + min(d/34, 0.16))`. Hệ số: KAISER 1.34, POWER 1.28, LOW 1.22, NEAR 1.12, … CHIP 0.72.

### 15.4 Ghi bàn và cứu thua

- **Độ khó cứu** = `0.18 + góc·0.26 + quãng thủ môn phải di chuyển·0.22 + phản xạ cự ly gần·0.2 + tốc độ·0.18 + loại − chỉ số thủ môn`.
  - Chỉ số thủ môn = gkKeeping·.36 + gkReflex·.34 + gkDiving·.2 + gkReach·.1.
- **xG (sau khi sút)** = 0 nếu trượt khung thành. Ngược lại có trần: ≤ 12 m 0.52, ≤ 22 m 0.38, xa hơn 0.2.
- **Cú sút bị chặn (BLOCK):**
  - Nếu đường sút bị hậu vệ che, cú sút thành **BLOCK**: tính là một cú sút, không trúng đích. Bóng bật ra thành bóng lỏng gần người chặn.
  - Frame tranh chấp sau đó mang sự kiện TACKLE, nên không bị đếm thêm một cú sút.
  - Trước đây cú sút bị huỷ và chuyển sang rê bóng.
- **Xác suất ghi bàn khi AI chọn sút** (`SHOT_CONVERSION_BALANCE`, plan 1.3):
  - Neo vào xG của AI: `P(bàn | trúng đích) = xG / 0.47 × clamp(1 + (người sút − thủ môn)/120, 0.75, 1.3) + 0.6·bonus skill`, trần 0.92.
  - Nhờ vậy trên nhiều cú sút, `P(bàn) ≈ xG`. Đo được tỉ lệ thành bàn ~7%, sút trúng đích 43%.
- **Công thức cũ** (chỉ còn dùng khi không có xG từ AI) = `xG + chất lượng·0.18 + chênh lệch người sút/thủ môn + bonus không bị kèm + bonus skill − áp lực − phạt sút xa − phạt bị chặn`.
  - Người sút = shoot·.5 + drib·.16 + vis·.08.
  - Thủ môn = gkKeeping·.44 + reflex·.34 + diving·.22.
  - Trần khi không có skill: > 30 m 0.08, > 24 m ~0.18, gần ~0.46.
- Phép thử: `((tick·31 + idNgườiSút·29 + idThủMôn·13) % 100)/100 < xác suất` → GOAL.
- **Không vào:**
  - Bắt dính với xác suất `0.22 + bóng ở giữa·0.24 + chênh lệch tay bắt − độ khó·0.36 − tốc độ − loại` (0.04–0.62) → thủ môn ôm bóng 1500 ms.
  - Không bắt được → **đẩy bóng** ra 1 trong 4 hướng (có thể thành phạt góc hoặc bóng lỏng).
- Sút trượt khung thành → thủ môn đội kia có bóng (phát bóng).
- **Góc sút (Phase 7):**
  - xG nhân với `(góc nhìn hai cột dọc / góc nhìn khi sút chính diện cùng khoảng cách)^1.2`, dùng khung thành của engine (cột ở x 41.5 – 58.5). Ví dụ, ở 12 m chéo 45° xG còn ~70 %, sát đường biên ngang còn ~15–25 %.
  - Đường cong khoảng cách: `0.95·e^(−d/8)`.
  - Sai số ngắm theo trục x nhân `1 / max(0.4, cos(góc lệch))`, nên sút xiên dễ đi chệch hơn.
- **Neo xác suất ghi bàn (Phase 7):**
  - `P(bàn | không bị chặn, trúng đích) = xG / (P(trúng đích của chính cú sút) × P(không bị chặn))`.
  - P(trúng đích) tính giải tích từ mô hình sai số (`estimateShotOnTargetProbability`).
  - P(bị chặn) = `0.25 + 0.45·(4.1 − khoảng cách hậu vệ tới đường sút)/4.1` khi có người đứng chắn, trần 0.7. Trước đây là chặn chắc chắn, nên ~47 % cú sút bị chặn và tỉ lệ bàn chỉ còn ~45 % so với xG.
  - Đo 40 trận: tỉ lệ bàn 8.6 % so với xG trung bình 8.1 %; bị chặn 19 %; trúng đích 53 %.
- **Đường bóng:** CHIP vồng `clamp(dist·0.2, 3.8, 7.2)`. Cong chỉ áp dụng cho FAR_POST hoặc PLACED (có điều kiện) và không có skill. Còn lại thẳng.

---

## 16. Rê bóng, tắc bóng, phạm lỗi, thẻ

### 16.1 Áp lực, dẫn bóng, rê bóng

- **Áp lực bóng:** `clamp((12 − khoảng cách người phía trước)/10 + số người phía trước·0.09 + (có người sát sau lưng ≤ 3 ? 0.08 : 0))`.
- **Làn dẫn bóng:** thử 5 hướng lệch ngang (−8…+8), sâu 9 (1/3 cuối) hoặc 13; W/ST +0.12, CM +0.08.
  - Ngoài ra utility AI tự chọn trong 3 làn. W ưu tiên cắt vào trong (+0.52).
- **Năng lực rê** = `((drib·.42 + spd·.26 + acc·.22 + bal·.1)/100)·dribbleBias + flair·0.08`.
- **Đấu 1v1** (`resolveTakeOnOutcome`):
  - Công = drib·.44 + spd·.24 + acc·.2 + bal·.12 + bonus skill + (dribbleBias−1)·18 + flair·8.
  - Thủ = tackle·.5 + spd·.22 + acc·.16 + bal·.12 − penalty skill.
  - Xác suất = `0.48 + (công − thủ)/150 − (1 vs nhiều ? 0.1 : 0)`.
  - Sàn / trần: không skill 0.28–0.76; Magic 0.48–0.84; Lightning 0.58–0.92.
- **Khi không có skill**, kết quả rê chỉ để hiển thị. Việc giữ hay mất bóng do bước **tắc bóng** quyết định.

### 16.2 Tắc bóng (`match-tackle.util.ts`)

**Hằng số:** tắc đứng 2.35 m, tắc xoạc 4.65 m, bám người 11 m, "từ phía sau" khi dot ≤ −0.28.

**Máy trạng thái:** `idle → approach → commit → recovery → idle`. Commit chỉ kéo dài 1 tick.

**Quyết định (`evaluateTackleDecision`):**
1. Đang hồi phục hoặc cooldown → không tắc.
2. Cách > 11 → giữ vị trí.
3. Cách > 4.65 → áp sát và bám (đứng trước người cầm bóng 2.2, lệch 0.75).
4. Từ phía sau mà không phải tình huống liều → chờ (bad_angle).
5. **Kiểu tắc:** xoạc nếu xa hơn 2.35; hoặc xoạc khẩn cấp khi nguy hiểm ≥ 0.72 và risk ≥ 0.62.
6. **Độ dứt khoát** = `clamp(0.2 + chất lượng hậu vệ·0.2 − chất lượng người cầm bóng·0.1 + timing·0.26 + nguy hiểm·0.2 + risk·0.16 + Tank 0.08 − từ sau 0.22 − …, 0.12, 0.92)`. Phép thử > độ dứt khoát thì tiếp tục chờ.
   - Chất lượng hậu vệ = (tackle·.54 + bal·.14 + spd·.12 + acc·.12 + stamina·.08)/100.
   - Chất lượng người cầm bóng = (drib·.5 + bal·.22 + spd·.16 + acc·.12)/100.

**Tranh chấp bắt buộc (plan 1.6, `forceChallenge`):**
- Hậu vệ **buộc phải vào bóng** (bỏ qua phép thử "chờ chạm bóng" và luật góc xấu, tầm với được cộng thêm 2.5 m) trong ba trường hợp:
  1. AI chọn rê qua người, hoặc dẫn bóng thẳng vào một hậu vệ đang đối mặt trong 6 đv.
  2. Người pressing đã ở trong 3.2 đv.
  3. **Tranh chấp lúc ra chân:** người pressing cách người chuyền ≤ 3 đv thì có 50% kịp vào bóng trước khi chuyền. Nếu người chuyền thắng (`beaten`) thì đường chuyền vẫn đi bình thường.
- Vẫn tôn trọng cooldown và hồi phục.
- Thành công của hậu vệ trong tranh chấp bắt buộc = `clamp(0.5 + chênh lệch chất lượng·1.3 + Tank − từ sau·0.32, 0.15, 0.8)`.
- Nhờ vậy, khi hai bên ngang chỉ số, người dẫn bóng giữ được bóng ~50%. Rê giỏi hơn hẳn thì ~70%, kém hơn thì ~35%.

**Kết quả (`resolveTackleOutcome`):**
- **Xác suất phạm lỗi:** từ 2026-12-17 theo **mục 25.22** (TF1–TF9: vào bóng hay kèm người, đứng hay xoạc, tỉ lệ lỗi, phạm lỗi chiến thuật, đọc tình huống). Các dòng dưới đây là công thức cũ:
  - Cơ bản: xoạc 0.22 / đứng 0.27 (`TACKLE_BALANCE`). Khoảng 1/5 số pha tranh chấp là lỗi.
  - Cầu thủ đã có thẻ vàng: × 0.7.
  - Cộng: từ sau 0.5 (tình huống liều 0.2; tranh chấp bắt buộc 0.22), lao quá nhanh, kém chất lượng hơn, risk.
  - Trừ: tackle·0.075, Tank 0.045.
  - Kẹp trong [0.015, 0.72].
- **Xác suất thành công** = `(xoạc 0.46 / đứng 0.55) + chênh lệch chất lượng·0.38 + timing·0.25 + Tank 0.12 − từ sau·0.32 − lao quá nhanh·0.1`. Kẹp [0.12, 0.84] (Tank tới 0.91).

**Các nhánh:**

| Kết quả | Hệ quả |
|---|---|
| **Phạm lỗi** | Chọn thẻ theo mức độ (dưới đây), nặng hơn nếu chặn một cơ hội rõ ràng (16.3). Chỗ phạm lỗi trong vùng phạt đền → **penalty**; ngoài vùng → **đá phạt trực tiếp** (16.4) |
| **Thành công** | Giữ được bóng với xác suất `(đứng 0.7 / xoạc 0.34) + … + Tank 0.2` (0.18–0.94). Không giữ được → bóng bật ra lỏng (lệch ngang 6 / 8.5) |
| **Chạm bóng** | Bóng lỏng |
| **Bị qua người** | Bóng tiến thêm 3.4 / 4.8; hậu vệ hồi phục lâu hơn |

**Thẻ khi phạm lỗi:**
- Mức độ = `clamp((xoạc 0.24 / 0.06) + từ sau·0.78 + quá đà·0.28 + nguy hiểm·0.08 − tackle·0.08, 0, 0.9)`.
- Thẻ đỏ trực tiếp: `clamp(mức độ − 0.55, 0, 0.3)`.
- Thẻ vàng: `clamp(0.07 + mức độ·0.6, 0.07, 0.85)`, tức khoảng 10–15% số lỗi thông thường. Thẻ vàng thứ hai thành đỏ.
- **Đo 200 trận**, mỗi trận: ~34 pha tranh chấp, 7.6 lỗi, 1.2 thẻ vàng, 0.015 thẻ đỏ.

**Thời gian hồi:** xoạc 5 tick (+1), đứng 2 (+1). Cooldown: xoạc 8, đứng 5.

**Bảo vệ sau tranh chấp:** người vừa đoạt bóng (tắc / xoạc / cắt) không bị tắc trong 1600 ms.

**Thẻ đỏ (plan 1.1, `applySendOffs`):**
- Đầu tick kế tiếp, cầu thủ bị thẻ đỏ **rời sân**: biến mất khỏi đội hình, AI, pressing và tranh chấp.
- Đội hình tự vá:
  - Mất thủ môn: CB gần khung thành nhất vào gôn, rồi một DM/CM lùi vào chỗ CB đó.
  - Mất hậu vệ: DM/CM gần nhất lùi vào vị trí bị trống.
  - Mất tiền vệ hoặc tiền đạo: đội đá thiếu ở tuyến đó.
- Đội thiếu người: match flow giảm pressing (−0.12), tăng độ chặt (+0.06), giảm mạo hiểm (−0.04) cho mỗi người thiếu, tối đa 2.

### 16.3 Phạm lỗi chặn cơ hội ghi bàn rõ ràng (`match-dogso.util.ts`, 2026-12-25)

> Phản hồi (issue.md 25-12-2026): phạm lỗi ở tình huống ăn bàn rõ ràng bị phạt quá nhẹ, và cầu thủ không cân nhắc trước khi phạm lỗi. Đo 300 trận: 196 lỗi ngoài vòng cấm chặn một cơ hội rõ ràng, chỉ 13 thẻ đỏ, 134 lỗi không có thẻ. Nguyên nhân: thẻ chỉ xét cú tắc nặng hay nhẹ, không xét cơ hội bị chặn; và phạm lỗi chiến thuật (TF6) lại **dễ xảy ra hơn** khi sau lưng hậu vệ không còn ai (tới 85 %).

| Mã | Luật |
|---|---|
| DG1 | **Độ rõ của cơ hội (0–1)** = tích của năm phần, theo bốn điều trọng tài xét. **Khoảng cách:** đủ tới 25 m, về 0 ở 42 m. **Vị trí:** đủ trong 10 m quanh trục khung thành và góc tới 50°, giảm còn 0,15 ở 21 m hoặc 78°. **Hướng chạy:** quay lưng về khung thành còn 0,3; trong 12 m thì không xét, từ 20 m xét đủ. **Người che:** mỗi hậu vệ (không tính thủ môn và người phạm lỗi) đứng trên đường tới khung thành còn 0,2, đứng lệch thì giảm ít hơn; người ngang hàng hoặc chậm hơn một bước trong 5 m còn 0,6. **Kiểm soát bóng:** đang dẫn 1; đón bóng 0,85; vừa chuyền hoặc tranh 50/50 là 0,6 |
| DG2 | Từ 0,55 là **cơ hội rõ ràng**; 0,25–0,55 là **pha tấn công hứa hẹn**; dưới 0,25 xét thẻ như TF7 |
| DG3 | **Thẻ khi chặn cơ hội rõ ràng.** Ngoài vòng cấm: đỏ trực tiếp 82 % (độ rõ 0,55) tới 98 % (độ rõ 1). Trong vòng cấm theo luật FIFA: penalty, và nếu có ý chơi bóng thì thẻ vàng (đỏ 8 %); kéo, đẩy, phạm lỗi khi đã bị qua, hoặc phạm lỗi từ phía sau khi bóng ngoài tầm với 2,35 m thì đỏ 90 %. Không đỏ thì 97 % là vàng (vàng thứ hai thành đỏ) |
| DG4 | **Chặn pha hứa hẹn:** vàng 60 %, không có ý chơi bóng 85 %. Trong vòng cấm mà có ý chơi bóng thì không phạt thêm ngoài penalty. Thẻ không bao giờ nhẹ hơn thẻ của chính cú phạm lỗi (TF6, TF7) |
| DG5 | **Hậu vệ cân nhắc trước khi vào bóng.** Mức cân nhắc tăng từ độ rõ 0,1, đủ từ 0,5, nhân với 0,5 + 0,35 × (đọc tình huống − 50)/50 + 0,15 × (tắc − 50)/50 − 0,4 × (mạo hiểm − 0,5), kẹp 0,15–0,95 (hai chỉ số 90 → 0,90; đọc tình huống 30, tắc 40 → 0,33). Ở mức 1: vào bóng từ phía trước −20 %, từ phía sau −80 %, xoạc −50 %, phạm lỗi −65 %, kéo người −85 %, thắng bóng −6 %. Luôn là tỉ lệ, không cấm hẳn |

Áp dụng cho tắc đứng, xoạc, kéo người, phạm lỗi khi đã bị qua, va chạm lúc đón bóng và tranh 50/50. **Không** áp dụng cho tranh bóng bổng. Khung FOUL có thêm `deniedGoalChance` (độ rõ của cơ hội).

**Kết quả (500 trận, hai hạt giống):** 77 lỗi ngoài vòng cấm chặn cơ hội rõ ràng theo DG1 → 70 đỏ, 6 vàng. Pha hứa hẹn ngoài vòng cấm: 101 lỗi → 63 vàng, 8 đỏ. Thẻ đỏ mỗi trận từ khoảng 0,15 lên khoảng 0,32.

### 16.4 Penalty chỉ khi phạm lỗi trong vùng 16,5 m (2026-12-25)

> Phản hồi (issue.md 25-12-2026): "phạm lỗi trong vòng 16m mới penalty". Đo 500 trận: 53 trong 207 quả penalty (26 %) có chỗ phạm lỗi nằm **ngoài** vòng cấm thật; không có lỗi nào trong vòng cấm bị bỏ sót. Hai nguyên nhân: vùng thổi penalty sâu 22 đơn vị = 18,9 m thay vì 16,5 m; và chỗ phạm lỗi bị dời 0,9 đơn vị theo đường bóng.

- **Một định nghĩa duy nhất** ở `match-pitch.util.ts`: `PENALTY_AREA` (sâu 16,5 m, mỗi bên 20,16 m), dùng qua `isInPenaltyArea` và `isInOwnPenaltyArea`. Vạch thuộc vùng phạt đền.
- Xét cả chiều dài và chiều rộng, ở đúng phía khung thành của đội phạm lỗi.
- **Chỗ phạm lỗi** là chỗ người có bóng bị phạm lỗi, không phải chỗ bóng lăn tới sau đó.
- **Chấm phạt đền** cách vạch khung thành 11 m (`PENALTY_SPOT_METERS`, `penaltySpotOf`: y ≈ 14,48 / 85,52), trùng chấm app vẽ ở `PitchSurface.tsx`. Trước 2026-12-29 bóng đặt ở y 12 (8,4 m).

**Kết quả (500 trận):** 0 penalty ngoài vùng, 0 lỗi trong vùng bị bỏ sót. Penalty mỗi trận từ 0,41 còn khoảng 0,2, đúng mục tiêu TF12 (0,2–0,3).

---

## 17. Bóng chết & tình huống cố định

### 17.1 Đá phạt (cập nhật Phase 7)

**Đá nhanh hay dàn xếp:**
- **Đá nhanh** chỉ khi cách khung thành ≥ **55 m** (trong phần sân nhà) và có cầu thủ trong 12 m: không hàng rào, chuẩn bị 620 ms.
- Gần hơn thì dàn xếp, và **chuyên gia đá phạt** thực hiện.
- Lỗi thường → **trực tiếp**. Việt vị → **gián tiếp**.

**Người đá (`chooseFreeKickTaker`):**
- Trong 34 m: shoot·.52 + vis·.2 + bal·.14 + drib·.14.
- Xa hơn: longPass·.42 + pass·.34 + vis·.24.
- Điểm gần chỉ cộng `clamp(18 − d, −10, 18)·0.2` (trước là ·0.7), nên tiền vệ chuyền tốt vẫn được chọn dù đứng xa 20–25 m.

**Hàng rào:**

| Khoảng cách | ≤ 18 m | ≤ 24 m | ≤ 31 m | ≤ 38 m | Xa hơn |
|---|---|---|---|---|---|
| Số người | 5 | 4 | 3 | 2 | 0 |

- Đứng cách bóng **9.15 m** về phía khung thành, mỗi người cách nhau 1.75 m.

**Xếp người:**
- Đá phạt sút trực tiếp (≤ 30 m, ở trung lộ) hoặc đá phạt xa: dùng các vị trí quanh điểm đá.
  - Không ai đứng sâu hơn 8 đv tính từ vạch vôi. Trước đây có cầu thủ phòng ngự đứng trên vạch vôi.
- **Đá phạt tạt (≤ 45 m, không ở vị trí sút):** xếp người như phạt góc (mục 17.4). Hàng rào giữ nguyên.

**Thực hiện (`FREE_KICK_BALANCE`):**
- **Sút trực tiếp:** khi d ≤ 25 m và ở trung lộ (|x − 50| ≤ 22), hoặc phép thử < shotScore·0.5. Phải là đá phạt trực tiếp và cách 10–34 m.
  - Xác suất bàn = `clamp(0.11 − (d−18)·0.0042 + (shoot−75)/600 + cong 0.01 − hàng rào·0.004, 0.02, 0.16)`, tức ~11 % ở 18 m, ~8 % ở 25 m, ~6 % ở 30 m.
  - Không vào thì: **trúng hàng rào** 30 % (BLOCK, người trong hàng rào có bóng), **thủ môn cứu** 38 %, còn lại **đi chệch**.
- **Đá phạt tạt** (≤ 45 m, không sút): treo vào ~10 đv trước khung thành cho người không chiến tốt nhất ở gần.
  - Thắng tranh chấp với xác suất `clamp(0.36 + (không chiến tấn công − phòng ngự)/160 + (chất lượng tạt − 0.75)·0.4, 0.15, 0.65)`.
  - Thua thì hậu vệ phá ra (INTERCEPTION, tính cho đội phòng ngự).
- Còn lại: chuyền cho người có lợi thế chiến thuật.

### 17.2 Penalty

- **Người đá:** shoot·.52 + bal·.18 + drib·.16 + vis·.08 + (ST +10, W +5).
- Điểm nhắm: x ∈ {42.6, 46.8, 53.2, 57.4}.
- **Xác suất:**
  - Trượt = `clamp(0.18 − chất lượng người sút/520, 0.04, 0.14)`.
  - Cứu = `clamp(0.15 + (thủ môn − người sút + 10)/360, 0.08, 0.34)`.
  - Còn lại là **bàn thắng**.
  - Người sút = shoot·.58 + bal·.18 + drib·.14 + vis·.1. Thủ môn = gkKeeping·.42 + reflex·.32 + diving·.18 + reach·.08.
- **Xếp người:** mọi người đứng ngoài vòng cấm (vạch chờ cách mép 5.2, tuyến 2 cách 9.2). Thủ môn đứng trên vạch.

### 17.3 Ném biên, phát bóng lên

- **Bóng ra biên dọc:** đội kia ném biên tại (4 hoặc 96, clamp(y, 6, 94)), người ném là người gần nhất. Có 5 vị trí hỗ trợ; đội thủ kèm sát. Bóng đi tối đa ~7.96 đơn vị.
- **Bóng qua đường biên ngang:**
  - Đội thủ chạm cuối hoặc thủ môn đẩy ra → **phạt góc**.
  - Đội tấn công chạm cuối → **phát bóng lên** (GK đá cho người có vị trí nhà gần y 58 / 42, bóng đi tối đa 10.61).

### 17.4 Phạt góc

**Điểm rơi** (theo `tick % 4`): cột gần (43/57), cột xa, hoặc khu giữa 50 ± 6. Cách vạch 9.5–13.5.

**Không chiến:**
- Tấn công = bal·.36 + shoot·.26 + spd·.14 + acc·.12 + stamina·.08 + (ST 16, CB 12, CM 5).
- Phòng ngự = bal·.3 + tackle·.3 + spd·.12 + acc·.1 + stamina·.08 + (CB 18, FB 8, DM 6).

**Xếp người (`assignCornerRoles`, viết lại ở Phase 7):**
- **Tấn công:**
  - `round(2 + cornerCommitment·5)` người, chọn theo khả năng không chiến, xuất phát quanh chấm penalty / rìa vòng cấm (11–17 đv): chấm penalty, phía cột gần, phía cột xa, rìa vòng cấm.
  - Một người chờ chuyền ngắn ở biên. Ưu tiên tiền vệ cánh cùng phía.
  - Những người còn lại **ở lại phòng ngự quanh giữa sân** (44–54 đv). Trước đây vị trí này tính sai dấu và bị kẹp lên vạch vôi.
- **Phòng ngự:**
  - Kèm từng người đánh đầu, **đứng phía khung thành** (trước đây đứng sai phía).
  - 4 người phòng ngự khu vực: cột gần, giữa vạch 5.5 m, khu cột gần, khu cột xa.
  - Một người ở rìa vòng cấm.
  - Tiền đạo / tiền vệ cánh nhanh nhất ở lại giữa sân chờ phản công.
- **Khi bóng bay:** người đánh đầu chạy vào điểm rơi; người kèm bám theo đường chạy và vẫn đứng phía khung thành; người phòng ngự khu vực bước 30 % về điểm rơi.

**Tranh chấp:**
- Tấn công = không chiến − khoảng cách·5.5 + 12 (người được tạt tới).
- Phòng ngự = không chiến − khoảng cách·5.3 + 5.
- **Phá bóng** khi `phòng ngự + phép thử·18 > tấn công + 8` (event INTERCEPTION, bóng bị phá ra xa 24).
- Ngược lại **đánh đầu** (FIRST_TIME_SHOT):
  - Xác suất bàn = `xG + chênh lệch tranh chấp + chênh lệch với thủ môn + (≤ 13 m 0.08) − áp lực·0.07`.
  - Trần 0.5 (≤ 10 m) hoặc 0.36.
  - Thủ môn bắt dính hoặc đẩy như khi bóng sống.
- **Đường tạt:** cong `sin(πt)·7.2` vào trong, vồng 5.6.

---

## 18. Thể lực

- **Tiêu hao mỗi giây:**

  | Cường độ | Đứng yên | Đi bộ | Chạy nhẹ | Nước rút |
  |---|---|---|---|---|
  | Mức tiêu hao | −0.012 (hồi nhẹ) | 0.006 | 0.045 | 0.105 |

- **Phân loại cường độ:**
  - Di chuyển ≤ 0.04 → đứng yên.
  - Intent anchor/hold_* → đi bộ.
  - run, press, chase, attack_space, overlap, underlap, cut_inside, track, recover → nước rút.
  - Còn lại → chạy nhẹ.
- Nhân hệ số bền bỉ `clamp(1.12 − ((stamina gốc − 45)/55)·0.28, 0.82, 1.16)` và `fatigueLoad` từ match flow (0.72–1.35).
- **Sàn** = `max(28, gốc·0.42)`. **Trần** = chỉ số stamina gốc.
- **Hồi giữa hiệp:** `+clamp(gốc·0.055, 2.8, 5.5)`.
- **Ảnh hưởng:**
  - Tốc độ tối đa ×`clamp(stamina/100, 0.72, 1.05)`.
  - Phạt điểm Press / Track / Tackle `(1 − stamina)·0.2`.
  - Xác suất tắc −`(1 − stamina)·0.08`.
  - Trạng thái mệt của utility AI: `0.72·hiện tại + 0.28·gốc`.

---

## 19. Ngẫu nhiên & tính tất định

- **Seed trận** = `Date.now() + matchId·1009`, tạo khi bắt đầu hoặc reset trận.
- **Offset mỗi tick:** `actionTick = tick + |seed % 997|`.
- **LCG** (`createDeterministicSkillRandom(tick, id)`): `seed = floor(tick·1103515245 + id·12345)`, `next = (seed·1664525 + 1013904223) mod 2³²`.
  - Seed cho từng chỗ: AI tấn công `(tick + 79, actor)`; AI phòng ngự `(tick + 211, team)`; 1v1 `(tick + 3)`; đá phạt `(tick, người đá)`; penalty `(tick, người đá)` và `(tick + 7, thủ môn)`.
- **Phép thử hash:** ví dụ bàn thắng `((tick·31 + sId·29 + kId·13) % 100)/100`, bắt dính `((tick·43 + sId·7 + kId·31) % 100)/100`.
- **Kết luận:** cùng timeline, cùng lineup, cùng seed thì cho cùng kết quả. Test dùng seed 41337.
- Lựa chọn hành vi luân phiên dùng `getTacticalVariant` (theo tick và id), không dùng ngẫu nhiên.

---

## 20. Server runtime: API, auto-tick, socket, lưu trữ

### 20.1 REST (`/api/v1/matches`)

| Endpoint | Chức năng |
|---|---|
| `POST campaign/start` | Tạo trận mới hoặc tiếp tục trận đang dở |
| `GET :id` | Trạng thái trận (ưu tiên dữ liệu Redis). `timeline` chỉ còn snapshot cuối (bản gọn) |
| `POST :id/next-tick` | Sinh 1 tick (debug) |
| `POST :id/auto-tick/start` / `stop` | Bật / tắt vòng lặp tự động phía server |
| `PATCH :id/tactics` | **Đổi chiến thuật trong trận** |
| `POST :id/reset` | Reset hoặc đá lại |
| `POST :id/speed` | Đổi tốc độ phát x1 / x2 (21.4 TD1–TD5) |
| `POST :id/commands` | Lệnh HLV: chiến thuật, chỉ đạo, thay người, sơ đồ, lời hô (2.1, 7.10) |

Chiến thuật trước trận: `POST /api/v1/tactics`, body gồm formation, 9 tham số và `lineup[]`.

### 20.2 Vòng lặp auto-tick

- Chuỗi `setTimeout` cho mỗi trận. Độ trễ = `clamp(durationMs của snapshot, 120, 10000) / tốc độ phát − thời gian xử lý`, sàn 120 ms (tốc độ x1 hoặc x2, 21.4 TD2). Nhờ vậy nhịp phát bằng thời lượng thật của từng snapshot.
- **Mỗi tick:**
  1. Đọc Redis `match:{id}:runtime` (khoảng 90–120 KB, không tăng theo số frame).
  2. Gọi `generateNextMatchTick(lịch sử nhẹ + snapshot cuối, lineup, seed)`.
     - Engine chỉ đọc đầy đủ frame cuối.
     - Các frame cũ hơn chỉ cần `frameId`, `possession`, `durationMs`, `ball.ownerPlayerId` và `highlight.event` (xem `match-history.util.ts`). Chúng dùng cho bộ đếm kiểm soát bóng và cửa sổ bảo vệ sau tranh chấp.
     - Lịch sử được cắt chỉ còn chuỗi kiểm soát bóng hiện tại, thường dưới 40 frame và dưới 4 KB.
     - Kết quả giống hệt khi truyền toàn bộ timeline: đã kiểm chứng trên 200 trận, hash trùng baseline.
     - `frameId` mới bằng `frameId` của frame cuối + 1.
  3. Ghi lại Redis gồm snapshot mới, lịch sử nhẹ đã cắt, và `homeLineup` / `awayLineup` = `null` (nghĩa là dùng cầu thủ của snapshot cuối).
  4. Emit socket với snapshot gọn (mục 20.3). Không lưu từng khung vào DB.
- Mỗi trận chỉ có 1 tick chạy cùng lúc. `stop` đợi tick hiện tại emit xong. Gặp lỗi thì dừng vòng lặp.
- **Kết thúc (MATCH_END):** cập nhật DB (FINISHED, tỉ số, snapshot cuối, `endedAt`), xử lý campaign, cộng EXP và thành tích cầu thủ (22.2 TK6), emit `match:completed`.
- **Reset:** dừng auto-tick, xoá Redis, xoá stats, tạo seed mới và `simulationRunId` mới. Các lệnh reset đồng thời được gộp làm một.

### 20.3 Socket.IO

- Xác thực bằng JWT. Client join room `match:{matchId}`.
- **Định dạng truyền (`socket-wire.adapter.ts`, `web/src/lib/socketWire.ts`):**
  - Mặc định mọi gói là **binary MessagePack** (`socket.io-msgpack-parser`), kèm **permessage-deflate**.
  - Biến `SOCKET_WIRE_FORMAT` (server) và `VITE_SOCKET_WIRE_FORMAT` (web) nhận `msgpack` hoặc `json`. Hai phía **phải cùng giá trị**, nếu không thì không kết nối được.
- **Snapshot gửi cho client là bản gọn (`match-client-snapshot.util.ts`):**
  - Bỏ `tactical`.
  - Với từng cầu thủ, bỏ `aiProfile`, `stats`, `teamTactics`, `defensiveTactics`, `attackingIntent`, `runTiming`, `defensiveAssignment`, `offside`, `tackleState`.
  - Đặt `MATCH_SNAPSHOT_DEBUG=true` để gửi bản đầy đủ.
  - Bỏ `matchStats.players` và `matchStats.passTrail` (22.2 TK7); app nhận `matchStats.goals`.
  - Áp dụng cho socket, `GET :id` và `POST :id/next-tick`.
- **Kích thước đo trên một trận thật:**

| Cách gửi | KB / snapshot |
|---|---|
| Trước đây: JSON đầy đủ, không nén | ~85 |
| Hiện tại: MessagePack gọn + deflate | ~1.9 |
| `SOCKET_WIRE_FORMAT=json`: JSON gọn + deflate | ~1.5 |


| Message | Hướng | Nội dung |
|---|---|---|
| `match:join` / `match:leave` | client → server | `{matchId}` |
| `match:snapshot` | server → room | `{matchId, simulationRunId, frameId, tick, minute, snapshot, playbackSpeed}` |
| `match:playback` | server → room | `{matchId, speed}` (21.4 TD5) |
| `match:coach` | server → `user:<id>` | Ý đồ đội, lời hô, phản hồi sau thay đổi; chỉ HLV của đội đó nhận (7.10) |
| `match:event` | server → room | Khi có highlight event hoặc skill |
| `match:completed` | server → room | `{homeScore, awayScore, campaignCompletion}` |
| `ping` | client → server | Trả `pong` |

### 20.4 Nội dung snapshot (`MatchSnapshot`)

| Nhóm | Trường |
|---|---|
| Định danh và thời gian | `simulationRunId`, `frameId`, `tick`, `durationMs`, `matchStep`, `minute`, `second` (0–300), `displaySecond` (0–5400), `clockLabel`, `phase` |
| Tỉ số | `homeScore`, `awayScore`, `possession` |
| Bóng | Mục 4.1 |
| Cầu thủ | `homePlayers` / `awayPlayers`: id, vai trò, chỉ số, aiProfile, `teamTactics`, `defensiveTactics`, skills, `skillCharges`, x/y, homeX/homeY, vx/vy, target, `aiState`, `stamina`, `card`, `tackleState`, `activeSkill`, `hasBall`, `move`, `attackingIntent`, `runTiming`, `defensiveAssignment` |
| `tactical` | phase, possessionTicks, `attackingDecision` (điểm các lựa chọn, debug), `defensiveDecision` (người áp sát, cover, trigger, threat, nhiệm vụ) |
| Khác | `matchStats`, `restart`, `highlight` (event, label, skill, passStyle, combination, kickoffWhistle) |

### 20.5 Lưu trữ

- **Redis `match:{id}:runtime`:** trạng thái, tỉ số, snapshot cuối, lịch sử nhẹ, seed, runId, và lineup khi khác cầu thủ của snapshot cuối (lúc giao bóng hoặc sau lệnh HLV).
  - Cache kiểu cũ có `timeline` đầy đủ vẫn đọc được: hệ thống tự nâng cấp khi đọc.
  - Trận kết thúc thì bản này chỉ sống thêm 1 giờ; sau đó trận được đọc từ DB.
- **Redis `match:{id}:replay`:** replay log gồm seed, lineup giao bóng và lệnh HLV. Chỉ ghi khi giao bóng / reset và khi có lệnh HLV. Trận kết thúc thì xoá, vì DB đã có `replay_log`.
- **DB `matches`:** `latestSnapshot`, lineup, tỉ số, `replay_log` (ghi khi có lệnh HLV và khi kết thúc trận).
  - ⚠️ Cột `timeline` không được ghi trong lúc đá. Có thể dựng lại toàn bộ timeline từ `replay_log` bằng `replayMatch`.
- **DB `user_players`:** thành tích cộng dồn của từng cầu thủ (22.2 TK6).
- Bảng `match_events` (một dòng cho mỗi khung, kèm suy luận của AI) đã bỏ ngày 2026-12-25: 14 249 dòng, 310 MB, không màn hình nào đọc.
- ⚠️ `match_player_stats` không được ghi ở luồng chính.

---

## 21. Frontend: hiển thị trận đấu

### 21.1 Bộ đệm snapshot

- Một snapshot `active` cộng hàng đợi tối đa 80 (sắp theo frameId).
- Bỏ frame cũ và packet thuộc `simulationRunId` khác.
- Khi mở trận, client **tự gọi `auto-tick/start`** (thử lại 3 lần, giãn `attempt·650 ms`).

### 21.2 Nội suy (`useMatchMotion`)

- Thời lượng frame = `clamp(durationMs, 140, 5000)`, cộng jitter `clamp(duration·0.3, 48, 120)`. Chạy bằng `requestAnimationFrame`.
- **Cầu thủ:** nội suy tuyến tính. Ở phạt góc và penalty thì snap thẳng vào vị trí.
- **Bóng:**

  | Tình huống | Cách vẽ | Thời gian bóng bay |
  |---|---|---|
  | Chuyền | Giữ ở chân 10% đầu, rồi bay tới đích | `clamp(180 + dist·4, 220, 0.96·frame)` |
  | Tắc | Đứng yên tới 30% (lúc chạm), rồi mới di chuyển | — |
  | Sút | Đi theo `trajectory`, làm mượt Chaikin 2 lần | `clamp(240 + dist·4.2, 320, 0.9·frame)` |
  | Skill sút | Như sút | `clamp(280 + dist·4.5, 360, 0.94·frame)`, ease-in-out |

- **Đồng hồ:** nội suy `displaySecond`. 90:00 hiển thị trong 240 giây thực.
- `onTickComplete` chuyển sang snapshot kế tiếp tại `duration − jitter`. Riêng đá phạt, giữa hiệp và tắc bóng thì đợi chuyển động chạy hết.

### 21.3 Thành phần hiển thị

- **Cầu thủ:** vòng tròn màu đội, số áo, tên (≤ 12 ký tự), trạng thái có bóng / được highlight / ăn mừng / xoạc / skill / thủ môn đổ người, thẻ, thanh rage cho từng skill.
- **Overlay:** "Skill activated", "GOAL!" (kèm confetti), "WHISTLE / KICK OFF" (còi và mọi tiếng khác là file WAV, phát qua `useMatchSounds.ts`, 21.4 TD21).
- **Bảng bên:**
  - Thống kê: kiểm soát bóng, sút, sút trúng đích, chuyền, tỉ lệ chuyền, tắc, phạm lỗi, việt vị, phạt góc, cứu thua.
  - Danh sách ghi bàn.
  - Dòng sự kiện (tối đa 16).
- **Nút:** "Chiến thuật" (drawer đổi chiến thuật), Stop Match, Reset Match, Đóng.
- **Kết thúc trận:** "YOU WIN" / "RETRY", phần thưởng, "Continue Campaign" / "Retry Match".

### 21.4 Xem trận: tốc độ, động tác báo trước, nhãn, thông báo, âm thanh (TD1–TD25, 2027-01-01)

Engine không đổi: 40 trận đầu (seed 20261216) trùng `finalFrameHashes` của baseline 40/40. Mọi thứ dưới đây là nhịp phát của server và cách app vẽ các khung đã nhận.

**Tốc độ (E43)**

| Mã | Luật | Trạng thái |
|---|---|---|
| TD1 | Trận phát ở x1 hoặc x2, không có mức khác và không chậm hơn x1. Nút nằm ở dải dưới tỉ số | ✅ |
| TD2 | Thời gian thật của một khung = `clamp(durationMs, …, 10000) / tốc độ`, sàn 120 ms. Thời gian tính tick được trừ vào độ trễ; tick chậm hơn khung thì tick sau chạy ngay, không chạy hai tick | ✅ |
| TD3 | Chỉ người có đội trong trận được đổi, và chỉ khi không có người thứ hai ở băng ghế bên kia (đội máy có `userId = null`). Người không được đổi không thấy nút; trận đang x2 thì họ thấy chữ "x2" | ✅ |
| TD4 | Đổi giữa khung: phần còn lại của khung được chia lại theo tốc độ mới, ở server (hẹn lại đúng một tick) và ở app (đồng hồ trận đổi độ dốc, không nhảy). Tạm dừng và reset giữ tốc độ; trận kết thúc thì quên. Tốc độ nằm trong bộ nhớ server: khởi động lại server thì về x1 | ✅ |
| TD5 | Mọi máy xem cùng một tốc độ: server báo bằng `match:playback`, và ghi `playbackSpeed` vào từng `match:snapshot` nên máy lỡ tin hoặc nối lại vẫn đúng | ✅ |
| TD6 | Máy chậm hơn server quá 1,2 s (thời gian trận) thì phát nhanh thêm tối đa 30 % cho tới khi kịp; không bỏ khung nào | ✅ |

**Không có đoạn xem lại bàn thắng** (TD8–TD10 bỏ trống). Đã làm ngày 2027-01-01 rồi gỡ ngày 2027-01-02 theo yêu cầu của người dùng. Sau bàn thắng trận chạy tiếp bình thường.

**Động tác báo trước (E44).** Tính từ tiến độ của khung, không có state theo khung hình.

| Mã | Luật | Trạng thái |
|---|---|---|
| TD11 | Sút căng, sút xa: chân vung ra sau rồi quét qua bóng. Bóng chờ tối đa 140 ms và 22 % thời gian bay | ✅ |
| TD12 | Chuyền dài, đổi cánh, bổng từ 24 m: nhìn lên trước. Bóng chờ tối đa 160 ms và 18 % | ✅ |
| TD13 | Tranh bóng trên không: nhún 200 ms trước khi rời đất. Cầu thủ nhún tại chỗ, không có bước chạy đà | một phần |
| TD14 | Server thêm `highlight.shotStyle` vào **bản gửi client**, chỉ ở chính khung của cú sút (sút, bàn, cản phá, chặn) và chỉ khi người sút là người của khung. Không có dữ liệu AI nào khác; không lộ pha bóng sắp tới | ✅ |

**Nhãn (E45)**

| Mã | Luật | Trạng thái |
|---|---|---|
| TD15 | Bảy nhãn, hiếm trước: Lốp bóng, Đánh đầu, Xoạc bóng, Một chạm, Sút căng, Cứa lòng, Cắt bóng. Chỉ hiện khi việc đó đã xảy ra (cắt bóng: khi bóng đã tới chân) | ✅ |
| TD16 | Mỗi lúc một nhãn, 1,1 s. Hiếm hơn thì thay ngay, thường hơn thì phải chờ nhãn trước hiện đủ 650 ms. Nhường chỗ khi có thông báo khác | ✅ |
| TD17 | Đứng cạnh áo cầu thủ, không đè lên áo, không ra ngoài sân | ✅ |

**Thông báo (E51)**

| Mã | Luật | Trạng thái |
|---|---|---|
| TD18 | Không thông báo nào nằm trên vòng cấm. Bảng đứng giữa hai vòng cấm, ở nửa sân không có bóng | ✅ |
| TD19 | Phía trên sân đủ chỗ thì bảng rời hẳn khỏi sân | ✅ |
| TD20 | Bảng trọng tài và bảng thay người cùng lúc: không đè nhau; thiếu chỗ thì bảng trọng tài bỏ dòng chi tiết | ✅ |

**Âm thanh (E51)**

| Mã | Luật | Trạng thái |
|---|---|---|
| TD21 | Tiếng tự tổng hợp bằng `scripts/make-match-sounds.mjs`, không tải về, không thêm thư viện. Ồ khi sút hụt hoặc bị cản, reo khi có bàn (đội kia ghi bàn: 0,6) | ✅, **chưa ai nghe** |
| TD22 | Lực: chuyền dưới 12 m nhẹ 0,5; từ 12 m nhẹ 0,8; từ 26 m chắc 0,8; sút thường chắc; sút căng, sút xa, sút bằng skill nặng; đánh đầu, lốp nhẹ | ✅, **chưa ai nghe** |
| TD23 | Một khung chỉ kêu một lần dù vẽ hay nhận bao nhiêu lần. Cùng loại có khoảng cách tối thiểu theo đồng hồ máy (x2 không dồn tiếng). Nhảy quá 3 khung thì im | ✅ |
| TD24 | Khán giả là một vòng lặp 8 s: 0,35 ở giữa sân, tới 0,6 gần vòng cấm, 1 trong vòng cấm; lên nhanh, xuống chậm | ✅, **chưa ai nghe** |
| TD25 | Cài đặt có mục Âm thanh bật / tắt, lưu như ngôn ngữ, áp cho cả còi. Máy để im lặng thì mọi tiếng im, kể cả còi; không ngắt nhạc đang nghe | ✅ trong code, chưa thử trên máy thật |

**API và socket thêm mới**

| Chỗ | Nội dung |
|---|---|
| `POST /api/v1/matches/:matchId/speed` | Body `{speed: 1 \| 2}`, trả `{matchId, speed}`. 400: giá trị khác hoặc trận đã xong; 403: không có đội trong trận, hoặc có người thứ hai; 404: không có trận |
| `GET /api/v1/matches/:id` | Thêm `playback: {speed, canChange}` |
| `match:playback` (server → room) | `{matchId, speed}` |
| `match:snapshot` | Thêm `playbackSpeed` cạnh `snapshot` |
| `snapshot.highlight.shotStyle` | TD14. Chỉ có ở bản gửi client, không lưu Redis / DB |

**File.** Server: `match-playback.util.ts` (mới), `match.service.ts` (`startAutoTick`, `setPlaybackSpeed`), `match.controller.ts`, `match-client-snapshot.util.ts`, `socket-event.enum.ts`. App, logic thuần trong `src/match/`: `frameTiming.ts`, `playCues.ts`, `playLabels.ts`, `noticePlace.ts`, `matchSounds.ts`, `aerialJump.ts`; phần vẽ: `PlayCueMark.tsx`, `PlayLabel.tsx`, `SpeedToggle.tsx`, `useNoticePlaces.ts`, `useMatchSounds.ts` (thay `whistles.ts`, đã xoá); `src/lib/soundSetting.ts`. Test: `match-playback-speed.test.js` (13), `match-viewing-mobile.test.js` (26).

**Số đo**

| Chỉ số | Trước | Sau | Mẫu |
|---|---|---|---|
| Khung ngắn nhất theo đồng hồ thật | 400 ms | 400 ms ở x1, 200 ms ở x2 (sàn 120 ms không chạm tới); tính một tick 6,1 ms | 20 trận |
| Đổi x1 / x2 chín lần giữa khung | – | không mất khung, chậm nhất 0,7 s, bước bóng lớn nhất 1,03 m mỗi lần vẽ | 1 lần chạy |
| Nhãn mỗi trận | 0 | 10,6 (6–15): cắt bóng 3,7, cứa lòng 2,4, sút căng 1,6, một chạm 1,4, xoạc 0,8, đánh đầu 0,65, lốp 0 | 20 trận |
| Động tác mỗi trận | 0 | vung chân 1,6, nhìn lên 11,5; tranh bóng trên không khoảng 7,9 | 20 trận |
| Tiếng mỗi trận, x1 → x2 | chỉ có còi | sút và chuyền 130,7 → 130,7; ồ 7,05 → 7,05; reo 2,6 → 2,6; skill 11,4 → 11,3; còi khai cuộc 4,6 → 4,55 | 20 trận |
| Script mỗi lần vẽ, CPU chậm 4 lần | 30,0 / 27,7 ms | 29,7 / 27,8 ms (không khác đo được) | 2 × 18 s mỗi bản, trình duyệt |
| Mức đỉnh của file tiếng | còi 0,32 | khán giả 0,22, chạm nhẹ 0,22, chắc 0,32, nặng 0,42, ồ 0,34, reo 0,42, skill 0,24; không mẫu nào chạm trần; file mới khoảng 439 KB | 7 file |
| Mối nối vòng lặp khán giả | – | bước 0,004, nhỏ hơn bước lớn nhất bên trong (0,126) | 1 file |

Các số "trình duyệt" đo bằng `MatchScreen` thật trong Chrome không cửa sổ, với khung dựng sẵn và socket, server, tiếng giả.

**Còn lại:** nghe thử mọi tiếng trên loa điện thoại; xem trên máy thật (iOS, Android); kiểm tra nút gạt im lặng trên iPhone. "Chỉ xem tình huống hay" và bỏ qua tới kết quả (T1) không nằm trong đợt này.


---

## 22. Thống kê trận

Thống kê đội được cập nhật trong `snapshot.matchStats` (`updateMatchSummary`):

| Event | Ghi nhận |
|---|---|
| PASS | +1 chuyền, +1 chuyền thành công cho đội chuyền |
| INTERCEPTION, OFFSIDE | +1 chuyền (không thành công) cho đội chuyền |
| SHOOT / SAVE / GOAL | +1 sút |
| SAVE / GOAL | +1 sút trúng đích |
| SAVE | +1 cứu thua cho đội kia |
| TACKLE / SLIDE_TACKLE | +1 tắc |
| FOUL, OFFSIDE | Ghi cho đội phạm lỗi / việt vị |
| CORNER_KICK | +1 phạt góc |
| Bàn thắng | Thêm vào danh sách người ghi bàn, kèm phút |

- **Kiểm soát bóng** = cộng `durationMs` khi bóng sống và đồng hồ không đóng băng.
- Điểm cá nhân (`finalizeRatings`: `6 + 1.4·bàn + 0.8·kiến tạo + …`, trong khoảng 5.8–10) chỉ có ở luồng legacy `simulateMatch`, **không chạy trong trận thật**.

### 22.2 Thống kê từng cầu thủ và thành tích cộng dồn (2026-12-25)

File: `match-player-tally.util.ts` (đếm trong trận), `match.service.ts` / `match.repository.ts` (cộng dồn), `PlayerDetailScreen.tsx` (hiển thị). Số liệu được đếm theo từng khung ngay trong `matchStats`, nên không cần giữ nhật ký của trận.

| Mã | Luật |
|---|---|
| TK1 | Mọi người đã đặt chân vào sân (cả hai đội, kể cả người vào thay, người đã ra và người bị đuổi) có một dòng: bàn thắng, kiến tạo, đường chuyền, đường chuyền tới đồng đội, rê qua người, cứu thua |
| TK2 | **Bàn thắng:** danh sách theo thứ tự, mỗi bàn có đội, phút (dạng 90+2'), người ghi và người kiến tạo (có thể không có). Trận cũ chưa có danh sách này thì đọc từ danh sách người ghi bàn, không có người kiến tạo |
| TK3 | **Kiến tạo** = đường chuyền cuối cùng của đồng đội tới người ghi bàn, miễn là người đó giữ bóng tới lúc sút (rê bao lâu, qua mấy người cũng được). Hết hiệu lực khi có cú sút khác, tiếng còi, đối phương lấy được bóng, hoặc bóng sang một đồng đội khác. Pha tranh bóng mà người ghi bàn vẫn giữ được thì không mất. Phạt đền và đá bồi sau cú sút không có kiến tạo |
| TK4 | **Đường chuyền:** đếm đúng như thống kê đội ở đầu mục 22, ghi cho người chuyền. Khi một đường chuyền bổng bị sửa lại thành hỏng, trừ ở người chuyền gần nhất của đội. Tổng của các cầu thủ bằng số của đội (97 trận giả lập, không trận nào lệch) |
| TK5 | **Rê qua người** = vượt qua một đối thủ đang chặn: thắng pha đối đầu 1 đấu 1, làm hậu vệ tắc trượt, hoặc qua người bằng skill rê bóng. Dẫn bóng ở khoảng trống không tính |
| TK6 | **Cộng dồn:** trận kết thúc thì cộng vào `user_players` của đội người chơi: `matches` (TK8), `goals`, `assists`, `passes`, `passes_completed`, `dribbles`. Ghi trong cùng transaction với EXP, dùng khoá duy nhất của `match_exp_awards` nên mỗi lượt đá chỉ cộng một lần. Đá lại một màn là lượt mới và được cộng tiếp. Trận bị reset giữa chừng không cộng |
| TK7 | **Lưu và gửi gì:** app nhận danh sách bàn thắng, không nhận bảng từng cầu thủ. DB giữ khung cuối đã bỏ dữ liệu AI. Redis: xem 20.5 |
| TK8 | **Số trận tham gia:** mỗi lượt đá xong tính 1 trận cho người đá chính, người vào thay **và người ngồi dự bị cả trận**. Đội trẻ (6.7) không có tên trong trận nên không tính, dù vẫn nhận EXP dự bị (SG7) |

**Hiển thị:** màn chi tiết cầu thủ có mục "Thành tích" phía trên "Chỉ số", hai hàng ba ô: số trận, bàn thắng, kiến tạo / đường chuyền, tỉ lệ chuyền (đường chuyền tới đồng đội / tổng đường chuyền, làm tròn), rê qua người. Bên dưới ghi rõ số trận tính cả trận ngồi dự bị. Chưa chuyền lần nào thì tỉ lệ hiện "–".

**Trận đá trước 2026-12-25** được đếm lại từ `match_events` khi chạy migration `AddPlayerMatchTotals`: bàn thắng đủ, đường chuyền khoảng 99 %, rê qua người thấp hơn thực tế một chút. Chỉ có lượt đá cuối của mỗi màn, vì các lượt trước đã bị xoá khi đá lại.

Số trận của các trận cũ do migration `AddPlayerMatchCount` đếm từ `match_exp_awards` và ghế dự bị đã lưu. Trận chưa lưu ghế dự bị thì mọi người ngoài đội hình chính lúc đó đều là dự bị. Trận trước khi có EXP (2026-12-18) chỉ biết 11 người đá chính.

---

## 23. Đối chiếu yêu cầu hành vi AI

Bảng dưới đối chiếu các yêu cầu refactor AI trước đây (tactical intent mỗi tick, pressing phối hợp, kèm người, phối hợp tấn công, giới hạn tầm sút) với code hiện tại.

| # | Yêu cầu | Hiện thực | Trạng thái |
|---|---|---|---|
| 1 | Mọi cầu thủ đánh giá intent ở mỗi tick, khoảng cách bóng chỉ đổi độ ưu tiên | `projectPlayers` tính target cho cả 22 người. Trọng số hành động với bóng và giới hạn điều chỉnh mỗi tick thay đổi theo khoảng cách bóng | ✅ |
| 2 | Có 6 phase chiến thuật | `TacticalPhase`: BUILDUP, ATTACK, PRESS, BLOCK, LOST, WON (mục 9.2) | ✅ |
| 3 | CB/FB dâng lên khi đội tấn công, không đứng sát thủ môn | `getAttackingBackLineDepth` (push 10–34), dịch phase ATTACK (CB +6.5, FB +7.2) | ✅ |
| 4 | Hàng thủ giữ rest-defense 2v1 / 2v2 | RestDefense 2–3 người, đứng sau bóng ≥ 18. FB cánh xa thu vào | ✅ |
| 5 | CM lên được phần sân đối phương, DM đứng sau bóng nhưng không quá sâu | CM xâm nhập theo chu kỳ (`boxInfiltrationBias`). DM đứng sau bóng 7 | ✅ |
| 6 | FB cầm bóng không lao ra biên mãi; có overlap / underlap / chuyền vào trong | Bị kẹp biên thì underlap vào half-space. Utility AI phạt hướng bị chặn | ✅ |
| 7 | W cầm bóng: cut inside, phối hợp, tạt, sút | CUT_INSIDE khi sát biên hoặc bị ép. Có tạt, cut_back, phối hợp W–FB | ✅ |
| 8 | ST chạy giữa các CB, chạy sau lưng hàng thủ, lùi nhận bóng, giữ không việt vị | Kênh = khe CB lớn nhất. RUN_ON_SHOULDER / CURVED / BACK_POST / DROP_SHORT. Dừng trước vạch 1.5 | ✅ |
| 9 | Phản pressing 3–5 tick với 2–3 người, đồng đội che đường chuyền | Cửa sổ 6 tick, 2–3 người áp sát, có người cover | ✅ (6 tick) |
| 10 | Pressing phối hợp theo vùng; CB chỉ bước lên khi có cover | Người áp sát được chỉ định theo vai trò. CB bước lên chỉ khi có cover, không có người chạy nguy hiểm, bóng ở trung lộ | ✅ |
| 11 | Kèm 1v1 theo ưu tiên, không kèm trùng | Ưu tiên 5 > 4 > 3 > 2 > 1. Mỗi đối thủ tối đa 1 người kèm, phạt trùng 9 | ✅ |
| 12 | Người cầm bóng có nhiều lựa chọn chuyền | Mỗi đồng đội × mỗi kiểu chuyền. Cấu trúc đảm bảo 1–2 BallSupport, ForwardOption, Width | ✅ |
| 13 | Tam giác, overlap, underlap, chạy chỗ, chuyển cánh | Có combination one-two / tam giác, THIRD_MAN_RUN, OVERLAP / UNDERLAP, kiểu chuyền switch | ✅ |
| 14 | ST không sút từ quá xa | Tầm sút theo vai trò. Loại cú sút khi xG < 0.075 hoặc không hơn chuyền / dẫn 8 điểm | ✅ |
| 15 | Bảng tầm sút khuyến nghị (ST 24–28, W 20–24, CM 18–22, DM/FB 14–18, CB rất gần) | Utility AI (đơn vị toạ độ): ST 22, W 20, CM 19, DM 18, FB 17, CB 15, cộng `longShots·0.16`. Mét: ST 25, W 23, CM 22, DM 20, FB 19, CB 18 | ⚠️ Gần đúng. CB vẫn có thể sút ở 15–18 |
| 16 | Chuyển động mượt (blend, dead zone, gia tốc, phanh) | Mục 9.4–9.5 | ✅ |
| 17 | Giữ kiểu TypeScript và tính tất định | Có (mục 19) | ✅ |

---

## 24. Vấn đề đã biết, code chết & việc chưa làm

### 24.1 Logic chưa đúng hoặc chưa đủ

1. ~~Thẻ đỏ không đuổi người~~ → **đã sửa (plan 1.1)**.
2. ~~Eagle Eye không kích hoạt~~ → **đã sửa (plan 1.2)**: nâng cấp đường chuyền AI đã chọn.
3. ~~`tryActivateSkill` không ai gọi~~ → **đã sửa (plan 1.2)**: là cổng duy nhất, có kiểm tra vai trò.
4. ~~Hai hệ tầm sút~~ → **đã sửa (plan 1.3)**: một bảng tầm sút theo mét, xG hiệu chỉnh, cú sút bị chặn thành BLOCK.
5. ~~Rê bóng không skill chỉ để hiển thị~~ → **đã sửa (plan 1.6)**: rê qua người và dẫn bóng vào hậu vệ là tranh chấp thật.
6. ~~Không có bù giờ~~ → **đã làm (25.43)**. ~~Không có thay người~~ → **đã làm (7.9)**. Không đổi sơ đồ trong trận.
7. ~~`attackingWidth` chưa tác động tới vị trí đứng~~ → **đã sửa (plan 2.6)**: dời W / FB khi có bóng (mục 7.6). `playersInBox` quyết định 2 / 3 / 5 người giữ vị trí trong vòng cấm và lao vào vòng cấm khi tạt (mục 7.6, 10.3).
8. ~~Chuẩn hoá vai trò không thống nhất~~ → **đã sửa (plan 1.4)**: `match-roles.util.ts`. Khung thành dùng chung `match-pitch.util.ts` (y = 96 / 4) ở AI tấn công, AI phòng ngự, run timing. `keeperBaseLineY` (92 / 8) trong movement là vạch đứng của thủ môn, không phải khung thành.
9. ~~Cắt bóng tính theo vị trí neo~~ → **đã sửa (plan 1.5)**: mô hình thời gian bóng bay so với thời gian hậu vệ chạy tới, dùng vị trí thực.
11. **Vẫn ít người tấn công vào vòng cấm.** Khi bóng ở trong 30 m, 43% thời gian không có đồng đội nào trong vòng cấm. Đây là nút thắt còn lại của số bàn thắng (plan 1.8).
12. ~~Việt vị không bao giờ được thổi~~ → **đã sửa (Phase 7)**: ~1 việt vị / trận.
14. Hậu vệ cánh và tiền vệ cánh phía xa bóng đôi khi vẫn dồn vào cùng half-space; đội có bóng còn hẹp (~56 đv ≈ 38 m, thực tế 50–60 m).
13. ~~Cứu thua sau phạt góc bị tính là cú sút của đội thủ môn~~ → **đã sửa**: tính cho đội tấn công.
10. `height` và `bodyType` chưa được dùng.

### 24.2 Code chết (không được gọi)

**Đã xoá (plan.md Phase 4.1, 2026-12-21):** mọi mục dưới đây đã được gỡ. Kiểm tra: `tsc --noUnusedLocals` sạch ở module match, test engine 447/447, batch 200 trận **hash giống hệt** baseline, và batch bật cả hai lớp style (`--player-styles --styles mix,mix`) cũng giống hệt bản tham chiếu chụp trước khi xoá.

- ~~`simulateMatch`, `playSimpleAction`, `pushActionFrames`, `makeAction`, `finishAction`, `finalizeRatings`, `createSeededRandom`~~, kéo theo bộ đếm thống kê kiểu cũ (`createEmptyStats`, `addPass` / `addShot` / `addGoal` / `addTackle` / `addInterception` / `addDribble`, `pickAttacker` / `pickPartner` / `pickDefender`, `pushSkillEvent`, `pushEvent`, kiểu `ResolvedAction`, `PlayActionType`, `SimulationPlayerStatsDraft`, `MatchSimulationResult`).
- ~~`resolveDebugPossessionTempoAction`, `evaluateAttackingCombinationWindow`, `carryBallTarget`, `repositionBallTarget`, `MIN_OWNER_POSSESSION_TICKS`, `MIN_TEAM_POSSESSION_TICKS`, `PASS_CADENCE_TICKS`~~, cùng `countConsecutiveOwnerTicks`, `getActionIntentVariant`, `getDribbleTrait`.
- ~~`getAttackingTarget`, `getDefensiveTarget`, `getPressTarget`, `getRoleMoveFactor` trong MSU~~ (bản ở movement / defensive AI vẫn dùng).
- ~~`updateSimulation`, `updatePlayerAI`, `updateBall`, `followBallCarrier`, `createIntervalLoop`, `createAccumulatorLoop`, `applySameTargetOffsets`, `passBall`, `leadReceiver`, `getWideLaneDirection` trong movement~~.
- ~~`MATCH_DURATION_TICKS`, `TICKS_PER_MINUTE`, `ACTIONS_PER_HALF`, `BALL_CONTROL_DISTANCE`, `PLAYER_SPEED_UNITS_PER_TICK`, matchStep `goal_reset` (server và kiểu ở web)~~; thêm `movePlayerForTick`, `moveTowardLoose`, `buildBallPath`, `buildKickoffPath`, `isEagleEyeWorthyPass`, `dangerLevel`, `SKILL_CHARGE_BALANCE` (không ai đọc), `buildThunderShotTrajectory` (skills), `isCoachPlayStyle` (play style), biến thừa `direction` (×2), `retreatTarget`, `bestPassScore`, `bestCarryScore` (đều là tính toán thuần, không dùng số ngẫu nhiên).
- ~~Các trường `normalPresserLimit` / `activePressPresserLimit`~~: nằm trong `DEFAULT_DEFENSIVE_TACTICS` không ai đọc, đã xoá cả hằng.
- **Giữ lại có lý do:**
  - `MatchRepository.savePlayerStats`: bảng `match_player_stats` vẫn được đọc nhưng không có chỗ nào ghi. Đây là phần ghi bị thiếu (thống kê cầu thủ theo trận), không phải code chết.
  - `FIRST_HALF_STOPPAGE` / `SECOND_HALF_STOPPAGE`: mã sự kiện lưu số trong snapshot cuối của trận, app vẫn hiển thị được dữ liệu cũ.

### 24.3 Metagame chưa làm

- PvP, Tournament (đấu cúp).
- Training Room chưa có nút mở.
- ~~EXP, cấp và điểm cộng của cầu thủ (thiếu endpoint `allocate`).~~ Đã làm (5.8).
- Gacha: độ hiếm chưa ảnh hưởng tỉ lệ nhận cầu thủ.
- Campaign chưa tăng độ khó theo màn.
- Video skill (`public/skills/animations/*.mp4`) chưa dùng. `EventPopups` là UI chết.
- `rankPoint` chưa được dùng.

---

## 25. Danh mục tình huống & mọi kết cục

> Mục này là **đặc tả**: viết trước, code theo sau (plan.md Phase 8). Mỗi case có một mã (`S3`, `P7`…); code, test và nhãn event dùng lại đúng mã này.
>
> Trạng thái: ✅ đã có và đúng · 🟡 có nhưng sai hoặc thiếu · 🆕 chưa có.

### 25.1 Nguyên tắc chung

Mọi tình huống đi theo cùng một vòng lặp, không có ngoại lệ:

```
HÀNH ĐỘNG (chuyền / sút / rê / phá / ném…)
   │
   ▼
TIẾP XÚC ĐẦU TIÊN trên đường bóng: không ai · đồng đội · đối thủ · thủ môn · cột dọc · đường biên
   │
   ├── CÓ CHỦ      → người đó quyết định tiếp (mục 12)
   ├── KHÔNG CHỦ   → CUỘC ĐUA TỚI BÓNG (mục 25.2), cả 22 người đều được xét
   └── RA NGOÀI    → người chạm cuối quyết định: ném biên / phạt góc / phát bóng lên (mục 25.9)
```

Ba luật bắt buộc:

1. **Không có kết cục "miễn phí".** Bóng bật ra là bóng không chủ. Không ai được gắn bóng vào chân nếu chưa chạy tới bóng.
2. **Không ai đứng chờ.** Khi bóng không chủ, người tới sớm nhất của **mỗi đội** phải chạy nước rút tới bóng, kể cả khi đường chuyền không dành cho họ.
3. **Không ai dịch chuyển tức thời.** Kể cả bóng chết, cầu thủ phải chạy tới vị trí; thời gian chuẩn bị đủ để họ chạy.

### 25.2 Bóng không chủ: ai chạy, chạy nhanh hay chậm

Áp dụng cho mọi lúc bóng không có người giữ: bóng đang bay, thủ môn đẩy ra, bóng bị chặn, bóng bật sau tắc, khống chế lỗi, phá bóng, bóng dội cột.

**Bước 1. Dự đoán điểm bóng tới** = điểm rơi + quãng bóng còn lăn.

**Bước 2. Tính thời gian tới bóng cho cả 22 người:**

`thời gian = phản xạ + max(0, khoảng cách − tầm với) / tốc độ nước rút` (tốc độ theo chỉ số và thể lực)

| Tình trạng của cầu thủ | Phản xạ |
|---|---|
| Người vừa sút (đà đang lao tới) | 0.10 s |
| Bình thường | 0.20 s, giảm theo khả năng đọc tình huống |
| Đang chạy ngược hướng bóng | cộng tới 0.25 s |
| Hậu vệ vừa chặn bóng | 0.35 s |
| Người vừa tắc hoặc vừa bị tắc | 0.50 s |
| Thủ môn vừa đổ người | 0.70 s |

**Bước 3. Giao việc:**

| Mã | Ai | Tốc độ | Làm gì |
|---|---|---|---|
| B1 | Người tới sớm nhất của **mỗi đội** | **Nước rút** | Lao thẳng tới điểm bóng tới |
| B2 | Người thứ hai của mỗi đội (chậm hơn B1 không quá 0.9 s) | **Nước rút** | Tranh bóng hai, đứng lệch về phía khung thành nhà |
| B3 | Người thứ ba của mỗi đội, **chỉ khi bóng trong vùng 25 đv trước khung thành** | **Nước rút** | Tấn công: ập vào đá bồi. Phòng ngự: che khung thành |
| B4 | Đồng đội ở gần (≤ 20 đv), không tranh bóng | Chạy nhẹ | Mở góc nhận bóng hoặc khoá đường chuyền |
| B5 | Phần còn lại | Chạy nhẹ / đi bộ | Giữ đội hình, dịch theo bóng |
| B6 | Thủ môn | Nước rút | Chỉ ra khi tới sớm hơn mọi đối thủ và bóng ở trong vùng cấm hoặc sát mép |

**Bước 4. Ai được bóng:**

| Mã | Tình huống | Kết quả |
|---|---|---|
| B7 | Một người tới sớm hơn hẳn (> 0.12 s) | Người đó có bóng |
| B8 | Hai người tới gần như cùng lúc | Tranh chấp 50–50: tranh chấp, thăng bằng, thể lực quyết định; có thể bật ra lần nữa |
| B9 | Chưa ai tới kịp trong frame này | Bóng lăn tiếp và chậm dần, mọi người tiếp tục đuổi |
| B10 | Bóng lăn qua vạch trước khi có người tới | Bóng chết (25.9) |

**Theo khu vực bóng rơi:**

| Bóng rơi ở | Đội vừa mất bóng | Đội còn lại |
|---|---|---|
| Trước khung thành (≤ 25 đv) | 3 người ập vào, người sút luôn là một trong số đó | 3 người lao ra, thủ môn bật dậy, hàng thủ thu về vạch 5.5 m |
| Nửa sân của đội thủ | 2 người đuổi, tiền vệ dâng lên ép | 2 người đuổi, hậu vệ giữ hàng |
| Giữa sân | 2 người đuổi, hàng thủ đứng lại chờ kết quả | 2 người đuổi |
| Sát biên | 1 người đuổi, 1 người che đường vào trong | 1 người đuổi, 1 người làm điểm chuyền |

| Trạng thái trước đây | Lỗi thấy trên UI |
|---|---|
| 🟡 Chỉ xét người nhận, 1 đối thủ, 1 đồng đội | Thủ môn đẩy bóng ra nhưng chỉ một người chạy |
| 🟡 Đội thủ bị hãm còn 58–72 % tốc độ khi bóng bay | Mọi người như đứng chờ người nhận |

Đã sửa (2026-12-16): ≥ 2 người mỗi đội đuổi theo bóng bật ra; hậu vệ đang bám người chạy (X6) không bị hãm tốc khi bóng bay.

### 25.3 Sút bóng

**Trước khi sút (quyết định):**

| Mã | Tình huống | Quyết định | Trạng thái |
|---|---|---|---|
| S1 | Trống phía trước, dẫn thêm vài bước thì xG cao hơn | **Dẫn tiếp**, chưa sút | ✅ |
| S2 | Đồng đội ở vị trí tốt hơn rõ rệt | Chuyền | ✅ |
| S3 | Góc quá hẹp hoặc bị che | Cắt ngược ra, chuyền hoặc giữ bóng | ✅ |
| S4 | Bóng bật ra ngay trước mặt, gần khung thành | **Đá bồi một chạm** | ✅ |

**Sau khi sút (kết cục):**

| Mã | Kết cục | Bóng đi đâu | Ai phản ứng | Tiếp theo | Trạng thái |
|---|---|---|---|---|---|
| S10 | **Vào lưới** | Trong khung thành | Ăn mừng | Giao bóng | ✅ |
| S11 | **Hậu vệ chặn, bóng bật ra trước mặt** | 3–9 đv, hướng ngẫu nhiên về phía sân | Cuộc đua tới bóng (B1–B8) | Đá bồi, phá bóng hoặc phản công | ✅ |
| S12 | **Hậu vệ chặn, bóng đổi hướng ra sau vạch** | Qua đường biên ngang | Dàn xếp | **Phạt góc** | ✅ |
| S13 | **Hậu vệ chặn và giữ được bóng** | Dưới chân hậu vệ | Đội thủ chuyển sang tấn công | Chuyền hoặc phá | ✅ |
| S14 | **Thủ môn bắt dính** | Trong tay thủ môn | Đội tấn công lùi về, đội thủ toả ra | Phát động (G1–G3) | ✅ |
| S15 | **Thủ môn đẩy ra hai bên** (an toàn) | Sang biên, 12–22 đv | Cuộc đua tới bóng | Tạt lại hoặc phá | ✅ |
| S16 | **Thủ môn đẩy qua vạch** | Ra sau khung thành | Dàn xếp | **Phạt góc** | ✅ |
| S17 | **Thủ môn đẩy ra trước mặt** (nguy hiểm) | 5–12 đv trước khung thành | Người sút và 2 đồng đội ập vào; 3 hậu vệ lao ra; thủ môn bật dậy sau 0.7 s | **Đá bồi** hoặc phá bóng | ✅ |
| S18 | **Trúng cột dọc / xà ngang, dội ra** | 6–16 đv về phía sân | Như S17, nhưng thủ môn không có bóng | Đá bồi hoặc phá bóng | ✅ |
| S19 | **Trúng cột dọc, đi ra ngoài** | Sau vạch | – | Phát bóng lên | ✅ |
| S20 | **Chệch khung thành** | Sau vạch | – | Phát bóng lên | ✅ |

**Thủ môn chọn bắt hay đẩy theo:** độ mạnh và độ khó cú sút, khoảng cách tới góc, chỉ số bắt bóng. Đẩy ra **trước mặt** xảy ra khi bóng đi gần người mà thủ môn bắt kém; cú sút vào góc thường bị đẩy ra ngoài hoặc sang biên.

### 25.4 Chuyền bóng

Xét **theo đúng thứ tự bóng gặp vật cản**, case đầu tiên xảy ra là kết quả:

| Mã | Kết cục | Điều kiện | Bóng đi đâu | Ai phản ứng | Trạng thái |
|---|---|---|---|---|---|
| P1 | **Việt vị** | Người nhận ở dưới hàng thủ lúc bóng rời chân | Điểm việt vị | Đội thủ đá phạt gián tiếp | ✅ |
| P2 | **Bị chặn ngay chân người chuyền** | Đối thủ ≤ 3.5 đv trước mặt, đúng hướng chuyền | Bật ra 2–8 đv, có thể ra biên | Cuộc đua tới bóng | ✅ |
| P3 | **Bị cắt, đối thủ giữ được bóng** | Hậu vệ tới đường bóng sớm, đủ thời gian khống chế | Chân hậu vệ | Đội kia chuyển sang phòng ngự | ✅ |
| P4 | **Bị chạm, bóng văng ra** | Hậu vệ với tới sát nút (vừa kịp chạm) | Đổi hướng, 3–10 đv | Cuộc đua tới bóng | ✅ |
| P5 | **Chuyền hỏng: quá mạnh, quá nhẹ, lệch** | Kỹ thuật thấp, bị áp lực, chuyền xa, chuyền khó | Lệch 3–12 đv khỏi đích | Ai gần hơn thì lấy, **không chờ người nhận** | ✅ |
| P6 | **Chuyền ra ngoài sân** | Chuyền hỏng sát biên | Qua vạch | Ném biên / phát bóng lên | ✅ |
| P7 | **Đồng đội khác lấy bóng** | Đồng đội khác tới điểm rơi sớm hơn người nhận ≥ 0.35 s | Chân đồng đội đó | Người nhận ban đầu chạy chỗ tiếp | ✅ |
| P8 | **Bóng bổng: không chiến** | Kiểu long / switch / lob / cross có đối thủ ở điểm rơi | Xem 25.6 | Hai người bật nhảy, người xung quanh đón bóng hai | ✅ |
| P9 | **Thủ môn ra cản** | Chọc khe hoặc tạt rơi gần thủ môn | Tay hoặc chân thủ môn | Xem 25.8 | ✅ |
| P10 | **Nhận bóng lỗi** | Bóng mạnh, bị kèm sát, kỹ thuật thấp | Bật 1.5–5 đv khỏi chân | Cuộc đua tới bóng, người nhận có lợi thế | ✅ |
| P11 | **Nhận bóng tốt** | Còn lại | Chân người nhận | Quyết định tiếp (mục 12) | ✅ |

**Khi bóng đang bay tới người nhận:**

| Ai | Tốc độ | Làm gì |
|---|---|---|
| Người nhận | Nước rút, hãm lại khi tới nơi | Chạy ra đón bóng, không đứng chờ |
| Người kèm người nhận | Nước rút | Áp sát để tranh chấp ngay lúc nhận |
| Hậu vệ gần đường bóng | Nước rút | Cắt bóng nếu tới kịp, nếu không thì lùi giữ khoảng cách |
| Đồng đội gần người nhận | Chạy nhẹ | Mở góc cho đường chuyền kế tiếp |
| Người vừa chuyền | Chạy nhẹ hoặc nước rút | Chạy chỗ (one-two) hoặc lùi về che |
| Phần còn lại | Chạy nhẹ | Cả khối dịch theo bóng |

### 25.5 Dẫn bóng, rê bóng, tắc bóng

| Mã | Kết cục | Điều kiện | Tiếp theo | Trạng thái |
|---|---|---|---|---|
| D1 | Dẫn bóng tự do | Không có đối thủ ở hướng dẫn | Tiếp tục dẫn, đội dâng theo | ✅ |
| D2 | Qua người thành công | Thắng 1v1 | Hậu vệ bị bỏ lại 2–5 tick, người bọc lót lao ra | ✅ |
| D3 | Mất bóng, hậu vệ giữ được | Tắc gọn | Chuyển trạng thái | ✅ |
| D4 | Mất bóng, bóng bật ra | Chạm bóng không gọn | Cuộc đua tới bóng; hai người tranh chấp phản xạ chậm (0.5 s) | 🟡 |
| D5 | Bị phạm lỗi | Tắc muộn hoặc từ phía sau | Đá phạt / penalty, thẻ | ✅ |
| D6 | **Chạm bóng hỏng** | Chạy nhanh, kỹ thuật thấp, bị áp sát | Bóng trôi trước mặt 3–6 đv, cuộc đua tới bóng | 🆕 |
| D7 | **Che bóng** khi bị ép sau lưng | Không có đường chuyền tốt | Giữ bóng, chờ đồng đội, hoặc câu lỗi | 🟡 `hold` |
| D8 | Dẫn ra ngoài biên | Bị ép ra biên | Ném biên | 🆕 |

### 25.6 Không chiến (tạt, phạt góc, chuyền dài, phát bóng, phá bóng)

| Mã | Ai thắng | Bóng đi đâu | Trạng thái |
|---|---|---|---|
| A1 | Tiền đạo, trong tầm sút | **Đánh đầu** về khung thành → mọi kết cục S10–S20 | 🟡 chỉ ở phạt góc |
| A2 | Đội tấn công, xa khung thành | Đánh đầu nhả lại cho đồng đội gần nhất, hoặc khống chế nếu không ai kèm | 🟡 |
| A3 | Hậu vệ, trong vòng cấm | **Đánh đầu phá ra** 12–25 đv, hướng ra biên; cuộc đua bóng hai | ✅ |
| A4 | Hậu vệ, dưới áp lực lớn | Phá qua vạch → **phạt góc**, hoặc ra biên → ném biên | ✅ |
| A5 | Không ai chạm được | Bóng nảy qua, cuộc đua tới bóng phía sau | 🆕 |
| A6 | Thủ môn | Bắt gọn, hoặc **đấm bóng** ra 12–20 đv | ✅ |

### 25.7 Phá bóng

**Khi nào phá** (thay vì chuyền hoặc dẫn):

| Mã | Tình huống | Cách phá |
|---|---|---|
| C1 | Có bóng trong hoặc sát vòng cấm nhà, đối thủ áp sát, không có đường chuyền an toàn | Phá dài lên phía trên, hướng ra biên |
| C2 | Giành được bóng bật ra ngay trước khung thành nhà | Phá một chạm, không khống chế |
| C3 | Bị ép sát biên, không còn ai để chuyền | Phá ra biên |
| C4 | Đánh đầu phòng ngự | Xem A3, A4 |
| C5 | Thủ môn nhận bóng chuyền về khi bị áp sát | Phá dài |
| C6 | Đội đang dẫn bàn, cuối trận, bị ép | Ngưỡng phá thấp hơn, ưu tiên phá xa |

**Không phá** khi có đồng đội trống trải ở cự ly ngắn, hoặc đội chơi kiểm soát bóng mà áp lực chưa lớn.

**Kết cục của cú phá:**

| Mã | Kết cục | Tiếp theo |
|---|---|---|
| C10 | Rơi ở giữa sân hoặc phần sân đối phương | Tiền đạo nhà và trung vệ đối phương đua tới bóng hoặc không chiến |
| C11 | Ra biên | Đối phương ném biên |
| C12 | Phá hỏng | Rơi gần, 8–15 đv; đối phương có thể sút lại |
| C13 | Qua vạch ngang | Phạt góc |

Trạng thái: 🆕 toàn bộ.

### 25.8 Thủ môn

| Mã | Tình huống | Hành động | Trạng thái |
|---|---|---|---|
| G1 | Có bóng trong tay, đồng đội gần trống | Ném hoặc lăn ngắn cho CB / FB | ✅ |
| G2 | Có bóng trong tay, đối phương dâng cao | Ném hoặc đá nhanh phản công | 🟡 |
| G3 | Có bóng trong tay, bị khoá đường ngắn | Đá dài → không chiến (25.6) | 🆕 |
| G4 | Bóng bổng rơi trong tầm với gần khung thành | Ra bắt (A6) hoặc đấm; bỏ lỡ thì khung thành trống | ✅ |
| G5 | Chọc khe sau lưng hàng thủ, thủ môn tới trước | Lao ra ôm hoặc phá (quét) | ✅ |
| G6 | Đối mặt 1v1 | Lao ra thu hẹp góc | 🟡 |
| G7 | Vừa đẩy bóng ra | Bật dậy sau 0.7 s, về giữa khung thành hoặc chụp bóng nếu gần nhất | 🟡 |

### 25.9 Bóng chết

**Ai được hưởng:** luôn theo **người chạm cuối cùng**, kể cả khi đó là người chặn cú sút.

| Mã | Tình huống | Các phương án và kết cục | Xếp người | Trạng thái |
|---|---|---|---|---|
| T1 | **Ném biên** | Ném ngắn cho người trống; ném dọc biên; ném về; ném dài vào vòng cấm ở 1/3 cuối. Có thể bị cắt hoặc bật ra | **Chỉ 3–4 người gần nhất mỗi đội** lại gần; những người khác giữ đội hình | ✅ |
| T2 | **Phát bóng lên** | Ngắn cho CB nếu không bị ép; dài → không chiến ở giữa sân | Hai CB mở rộng; đối phương dâng lên hoặc lùi về theo pressing | ✅ |
| T3 | **Phạt góc** | Tạt → không chiến (25.6): đánh đầu, phá, đấm, bắt, trôi qua. Hoặc đá ngắn | Mục 17.4 | 🟡 thiếu phá ra thật, đấm, đá ngắn |
| T4 | **Đá phạt gần** | Sút thẳng: vào, trúng rào **bật ra**, cứu, cột dọc, chệch | Hàng rào, 3 người chờ đá bồi | 🟡 trúng rào là rào có bóng |
| T5 | **Đá phạt xa** | Chuyền ngắn, treo vào → không chiến, hoặc sút (hiếm). Xem 25.13 | Như phạt góc, thêm một người đứng gần nhận chuyền ngắn | ✅ |
| T6 | **Penalty** | Vào / bắt dính / **đẩy ra** (cuộc đua đá bồi) / cột dọc / ra ngoài | Mọi người ngoài vòng cấm, **lao vào khi sút** | 🟡 |
| T7 | **Giao bóng** | Chuyền về tuyến sau | Hai đội ở phần sân mình | ✅ |
| T8 | **Việt vị** | Thổi khi người việt vị chạm bóng, đá phạt gián tiếp ở chỗ chạm (25.39), đá nhanh | Đội hình dâng lên | ✅ |

**Còi và nhịp bóng chết** (đặc tả 2026-12-17; trước đây chỉ giao bóng mới có còi và thông báo, còn bóng chết thì cầu thủ vừa tới vị trí là đá ngay):

| Mã | Luật |
|---|---|
| T9 | **Còi dừng trận và thông báo:** phạm lỗi, việt vị, thẻ phạt, đá phạt, phạt góc, penalty đều có tiếng còi ngắn và một bảng thông báo khoảng 2 giây: loại tình huống, đội được hưởng, người liên quan |
| T10 | **Đứng chờ trước khi đá:** cầu thủ chạy vào vị trí, rồi đứng yên trước khi đá. Tổng thời gian chờ: đá phạt 1.6 s, penalty 1.7 s, phạt góc 1.4 s, đá phạt giữa sân 1.1 s, phát bóng lên 0.5 s, ném biên 0.3 s, đá phạt nhanh 0 s |
| T11 | **Còi bắt đầu lại:** với đá phạt, penalty, phạt góc: đứng yên → trọng tài thổi còi ngắn (0.3 s) → **0.7 s sau còi** mới đá. Còi không được trùng với cú đá |
| T12 | **Chạy lấy đà:** đá phạt (không phải đá nhanh), penalty, phạt góc, phát bóng: trong lúc chờ, người đá đứng lùi sau bóng, lệch về phía chân thuận một góc ~28° so với hướng đá. Khoảng lùi = 1.8 m + 2.2 m × kickingPower/100 (penalty thêm 0.8 m), dao động ±15 % mỗi lần. Khi đá: người đá chạy vào (~6.2 m/s) chạm bóng rồi bóng mới bay; khung đá dài thêm đúng thời gian chạy đà (tối đa 0.9 s) |

Thời gian chờ nằm trong khung chuẩn bị (không tạo thêm khung, nên mỗi tình huống vẫn chỉ là một sự kiện trong DB). Cầu thủ phải tới vị trí trước khi phần chờ bắt đầu.

### 25.10 Cầu thủ không bóng khi một đội đang cầm bóng

**Đội có bóng** (mỗi người một việc, không ai đứng yên):

| Mã | Vai trò | Vị trí | Tốc độ |
|---|---|---|---|
| M1 | Điểm chuyền gần (1–2 người) | Chéo so với bóng, 10–16 đv, ngoài bóng của đối thủ | Chạy nhẹ; nước rút nếu bị khoá |
| M2 | Giữ biên, mỗi bên 1 người | Sát biên, kéo giãn hàng thủ | Chạy nhẹ |
| M3 | Chạy chỗ sau lưng hàng thủ (1–2 người) | Khe giữa hai hậu vệ | Đi bộ chờ, rồi **nước rút** khi người cầm bóng ngẩng đầu |
| M4 | Vào vòng cấm khi bóng ở biên 1/3 cuối | Cột gần, cột xa, chấm penalty, rìa | **Nước rút** |
| M5 | Phòng thủ từ xa (2 CB, có thể thêm 1 tiền vệ) | Cách bóng 25–33 đv, không quá 60 đv tính từ khung thành nhà | Chạy nhẹ theo bóng |

**Đội không bóng: phòng ngự khu vực, không kèm 1-1 khắp sân:**

| Mã | Vai trò | Làm gì | Tốc độ |
|---|---|---|---|
| M10 | Người áp sát (1 người, 2 nếu pressing cao) | Ép người cầm bóng ra biên | Nước rút khi xa, hãm lại khi gần |
| M11 | Người bọc lót (1 người) | Phía sau người áp sát 6–9 đv | Chạy nhẹ |
| M12 | Hàng hậu vệ | **Một hàng ngang**, dịch ngang theo bóng, cách nhau 10–16 đv | Chạy nhẹ |
| M13 | Hàng tiền vệ | Một hàng ngang, trước hàng hậu vệ 10–15 đv, khoá trung lộ | Chạy nhẹ |
| M14 | Tiền đạo | Khoá đường chuyền về, đứng ngang vạch việt vị chờ phản công. **Không kèm trung vệ đối phương** | Đi bộ / chạy nhẹ |
| M15 | Kèm người | **Chỉ khi** đối thủ vào khu vực của mình và đang nguy hiểm: trong 30 đv trước khung thành, hoặc đang chạy sau lưng | Theo tốc độ đối thủ |

| Trạng thái trước đây | Lỗi thấy trên UI |
|---|---|
| 🟡 Mỗi đối thủ ở mọi nơi trên sân đều có một người kèm | Từng cặp áo đỏ – trắng chồng lên nhau khắp sân, không thấy hàng thủ |

Đã sửa (2026-12-16): M10–M15 có trong `match-defensive-ai.util.ts`. Độ lệch độ sâu của hàng hậu vệ giảm từ 20,9 xuống 7,7 đv, của hàng tiền vệ từ 18,5 xuống 5,6 đv.

### 25.11 Chuyển trạng thái

| Mã | Tình huống | Đội vừa mất bóng | Đội vừa có bóng |
|---|---|---|---|
| X1 | Mất bóng ở phần sân đối phương | 2–3 người gần nhất phản pressing ~2 s; số còn lại **nước rút** về phía khung thành nhà | Thoát pressing: chuyền ngắn hoặc lên tuyến trên |
| X2 | Mất bóng ở giữa sân, hậu vệ bị vượt qua | Người bị vượt qua **nước rút** về; CB lùi và làm chậm, không lao vào | 2–3 người **nước rút** lên phản công |
| X3 | Mất bóng ở phần sân nhà | Tất cả về giữa khung thành và bóng | Dứt điểm nhanh |
| X4 | Đã về đủ người | Trở lại khối phòng ngự | Chuyển sang tấn công vị trí |

Trạng thái: ✅ nước rút khi bị vượt qua (đã sửa) · 🟡 phản công nhiều người.

### 25.12 Cú sút và đường chuyền: tỉ lệ mục tiêu để cân bằng

Đây là **mục tiêu cân bằng của game**, dùng để đối chiếu với batch sim; không phải số liệu đo từ giải đấu thật.

| Chỉ số | Mục tiêu |
|---|---|
| Cú sút bị chặn | 18–28 % |
| Cú sút trúng cột / xà | 1.5–4 % |
| Cứu thua: bắt dính / đẩy ra | ~45 / 55 |
| Trong các pha đẩy ra: sang biên / phạt góc / trước mặt | ~45 / 30 / 25 |
| Chuyền thành công | 76–86 % |
| Trong các đường chuyền hỏng: bị cắt gọn / bật ra / chuyền hỏng, ra ngoài | ~45 / 25 / 30 |
| Phá bóng mỗi đội mỗi trận | 4–12 |
| Bóng không chủ: số người mỗi đội chạy nước rút tới bóng | ≥ 2 (≥ 3 trước khung thành) |
| Cặp áo đỏ – trắng cách nhau < 3 đv, ngoài vùng bóng 20 đv | ≤ 2 cặp trung bình mỗi frame |
| Cầu thủ di chuyển > 12 đv trong 1 frame bóng sống hoặc ném biên | 0 |

---

### 25.13 Đá phạt: sút, treo hay chuyền ngắn

> Đặc tả viết trước khi code (2026-12-17). Trước đây đá phạt 25–45 m chỉ có sút (kể cả từ 34 m, khoảng 25–30 % số lần) hoặc treo, và luôn treo vào cùng một điểm. Không bao giờ có chuyền ngắn.

Người đá chọn một trong ba cách. Tỉ lệ lấy từ bảng gốc theo vị trí quả phạt, rồi nhân với các hệ số bên dưới, cuối cùng chia lại cho tổng bằng 100 %. Bốc thăm tất định.

**Bảng gốc (%, quả phạt ở trung lộ, lệch tâm ≤ 15 m):**

| Mã | Khoảng cách tới khung thành | Sút | Treo vào vòng cấm | Chuyền ngắn |
|---|---|---|---|---|
| F1 | ≤ 22 m | 75 | 10 | 15 |
| F2 | 22–27 m | 55 | 25 | 20 |
| F3 | 27–32 m | 22 | 45 | 33 |
| F4 | 32–36 m | 8 | 50 | 42 |
| F5 | 36–45 m | 0 | 55 | 45 |
| F6 | > 45 m, hoặc đá phạt gián tiếp (F15) | 0 | 0 | 100: triển khai như đá phạt giữa sân |

**Hệ số:**

| Mã | Điều kiện | Sút | Treo | Ngắn |
|---|---|---|---|---|
| F7 | Quả phạt ở biên (lệch tâm > 15 m) | × 0.15 (góc hẹp) | × 1.4 | × 1 |
| F8 | Người đá sút tốt (shoot ≥ 85) / kém (< 65) | × 1.6 / × 0.4 | | |
| F9 | Có skill sút (Thunder Shot, Kaiser Shot) | × 1.3 | | |
| F10 | Người đá chuyền dài tốt (longPass ≥ 80) / kém (< 60) | | × 1.2 / × 0.7 | |
| F11 | Trong vòng cấm đội mình thắng không chiến rõ (người đánh đầu tốt nhất hơn hậu vệ tốt nhất) / thua rõ | | × 1.3 / × 0.7 | |
| F12 | HLV đưa nhiều người lên đá phạt / ít người | | × 1.3 / × 0.7 | × 0.8 / × 1.3 |
| F13 | Đang thua, từ phút 80 | × 1.2 | × 1.3 | × 0.6 |
| F14 | Đang dẫn, từ phút 80 | × 0.7 | × 0.8 | × 1.5 |
| F15 | Đá phạt gián tiếp (thường sau việt vị, ở xa khung thành) | × 0 | × 0 | chỉ chuyền ngắn |

**Luật "sút có hợp lý không":** xác suất ghi bàn ước tính của cú sút phạt (công thức T4: 11 % ở 18 m, giảm 0,42 điểm mỗi mét, cộng chỉ số người sút) dưới 3,5 % thì tỉ lệ sút về 0. Vì vậy sút từ ngoài 32 m gần như chỉ dành cho người sút rất tốt.

**Thực hiện từng cách:**

| Cách | Diễn biến |
|---|---|
| Sút | Như T4: vào, trúng rào bật ra, thủ môn cứu / đẩy ra, cột dọc, chệch |
| Treo | Chọn một trong ba điểm: cột gần 40 %, chấm penalty 35 %, cột xa 25 %. Đồng đội đánh đầu tốt nhất gần điểm đó tranh với hậu vệ tốt nhất gần đó. Đá càng xa (> 35 m) bóng càng kém chính xác: khả năng đồng đội thắng giảm 1 điểm mỗi mét. Thua thì hậu vệ phá ra (A3 / A4) |
| Ngắn | Chuyền cho người đứng gần (8–12 m), rồi đội triển khai tiếp như bóng sống |

**Đội hình chuẩn bị:** ngoài người trong vòng cấm và hàng rào, luôn có **một người đứng cách bóng 8–12 m**, lệch về phía trung lộ, để nhận chuyền ngắn.

**Kỳ vọng (batch sim):** đá phạt 25–36 m: sút 20–40 %, treo 35–50 %, chuyền ngắn 20–40 %. Đá phạt 36–45 m: không sút.

**Trạng thái:** ✅ (`chooseFreeKickOption`, test `match-free-kick.test.js`). Đo 100 trận:

| Khoảng cách | Trước: sút / treo / ngắn | Sau: sút / treo / ngắn |
|---|---|---|
| ≤ 22 m | 92 / 8 / 0 % | 70 / 10 / 20 % |
| 22–27 m | 68 / 32 / 0 % | 57 / 21 / 21 % |
| 27–32 m | 35 / 65 / 0 % | 26 / 44 / 29 % |
| 32–36 m | 17 / 83 / 0 % | 9 / 51 / 40 % |
| 36–45 m | 0 / 100 / 0 % | 0 / 61 / 39 % |

**Chuyền ngắn từ đá phạt (issue.md 19-12-2026).** Lỗi: người nhận không nhận được dù không gian thoáng. Đo 14 trận: chuyền ngắn tới người nhận 75 %, phối hợp 65 %; các quả hỏng đều do đối thủ lấy. Nguyên nhân: đường chuyền nhắm đúng chân người nhận (cách 0 m), nhưng engine không báo đây là chuyền vào chân, nên người nhận "đi đón bóng" và chạy 3–4 m về phía người đá trong khi bóng lăn tới chỗ cũ sau lưng anh ta; đối thủ đứng gần lấy mất. Thêm vào đó mọi đường chuyền từ đá phạt bị tính thời gian như quả tạt bổng (tối thiểu 0,8 s), nên bóng đi chậm.

| Mã | Luật |
|---|---|
| F16 | Chuyền ngắn / phối hợp từ đá phạt mang đúng ý đồ của điểm chuyền (thường là **vào chân**): người nhận đứng đón bóng như đường chuyền vào chân trong trận, không chạy ngược về phía bóng |
| F17 | Tốc độ: chuyền sệt (≤ 25 đơn vị) tính như đường chuyền ngắn trong trận; xa hơn là bóng dài bổng (BF10). Hình ảnh cũng vẽ đúng kiểu (sệt / bổng) |
| F18 | Người nhận chuyền ngắn: trong số đồng đội cách bóng 4–18 đơn vị, ưu tiên người có khoảng trống (đối thủ gần nhất xa hơn), vẫn thích người gần; điểm có trọng số, không loại cứng. Đường phối hợp xa hơn cũng cộng nhiều điểm hơn cho người trống (tới +0,5 thay vì +0,3) |

**Mục tiêu:** chuyền ngắn từ đá phạt tới người nhận ≥ 90 %, phối hợp ≥ 80 %.

**Kết quả đo (2026-12-21, 14 trận, cùng seed):** tới đúng người nhận: chuyền ngắn 75 % → 86 % (12/14; 1 bóng tới đồng đội khác, 1 bóng tự do), phối hợp 65 % → 82 %. Đội giữ bóng: chuyền ngắn 80 % → 93 % (không lần nào mất cho đối thủ), phối hợp 71 % → 88 %. Người nhận lệch khỏi điểm chuyền 3,3–3,8 m → 0 m; đối thủ gần điểm nhận nhất (trung vị) 5,0 → 6,3 m (chuyền ngắn), 4,9 → 6,0 m (phối hợp). Bàn / trận (200 trận): 2,48 → 2,53, trong dao động.

Chuyền ngắn luôn tới người đứng cạnh bóng (7–9 m) và đội giữ được bóng. Bàn từ đá phạt trực tiếp: 0,10 → 0,07 mỗi trận.

### 25.14 Ai được sút, và người cầm bóng nhìn thấy gì

> Đặc tả viết trước khi code (2026-12-17). Đo 30 trận: khi đã vào trong 22 m, LW / RW sút ngang tiền đạo (28–50 % số lần cầm bóng). Nhưng từ 22–30 m họ gần như không bao giờ sút (0–4 %), vì tầm sút theo vị trí đang là luật cứng: W 22 m, CB 11 m, DM 19 m; vượt tầm là không được sút dù cơ hội tốt. Ngoài ra AI tấn công coi LM / RM là CM, nên cầu thủ chạy cánh trong 4-4-2, 3-5-2… không có hành vi của W.

**Nguyên tắc:** cơ hội quyết định có sút hay không. Vị trí chỉ đẩy tỉ lệ lên xuống, và càng có cơ hội rõ thì vị trí càng ít ảnh hưởng.

| Mã | Luật |
|---|---|
| Q1 | **Tầm sút theo vị trí là tầm "thoải mái", không phải giới hạn.** Ai cũng có lựa chọn sút trong 34 m nếu có đường sút. Vượt tầm của vị trí thì mỗi mét trừ 3 điểm, nên CB sút từ 16 m vẫn có (hiếm), từ 25 m gần như không |
| Q2 | **Cơ hội lớn xoá khác biệt vị trí.** Điểm cộng / trừ theo vị trí (R1, R3, tầm sút Q1) giảm dần theo xG và mất hẳn từ xG 0.25. CB trống trước khung thành sau phạt góc vẫn sút như tiền đạo |
| Q3 | **Cú sút phải hợp lý:** xG dưới ngưỡng tối thiểu (2.5 %) thì không sút, ở mọi vị trí |
| Q4 | **W cắt vào trong.** Ở 1/3 cuối, cầu thủ chạy cánh có thêm hướng dẫn bóng chéo vào trong về phía rìa vòng cấm, ưu tiên khi cắt vào thì sút bằng chân thuận (LW thuận chân phải, RW thuận chân trái). Đi dọc biên để tạt vẫn là một lựa chọn |
| Q5 | LM / RM được đối xử như W trong AI tấn công (dẫn bóng, rê, sút, chạy chỗ) |

**Tầm nhìn: chỉ chọn đường chuyền mình nhìn thấy.**

| Mã | Luật |
|---|---|
| Q6 | Đồng đội trong 15 m luôn được nhìn thấy |
| Q7 | Phía trước mặt (lệch ≤ 35° so với hướng nhìn) luôn thấy trong 15 m + vision·0.35 m (vision 80 → 43 m, vision 50 → 32 m). Ngoài góc đó, hoặc xa hơn, khả năng nhìn thấy giảm theo khoảng cách; vision cao thì giảm chậm: ở 30 m lệch sang bên, vision 80 thấy ~85 %, vision 50 thấy ~70 %; ở 45 m, vision 90 thấy ~50 %, vision 50 thấy ~15 % |
| Q8 | Đồng đội phía sau lưng (lệch hướng mặt > 100°) khó thấy hơn, trừ người vision cao |
| Q9 | Bị ép sát thì tầm nhìn hẹp lại |
| Q10 | Đường chuyền không nhìn thấy không được xét. Nếu không còn đường chuyền tốt, người cầm bóng dẫn, che bóng, hoặc **sút nếu trong tầm và cú sút hợp lý** (Q3) |

Bốc thăm tất định theo nhịp và người nhận, nên cùng một nhịp không đổi kết quả.

**Dẫn tiếp hay sút khi hậu vệ đuổi phía sau** (bổ sung cho S1, 25.3). Lỗi thấy trên UI: tiền đạo dẫn bóng trước, hai hậu vệ đuổi phía sau còn cách khá xa, vậy mà tiền đạo vẫn sút xa với tỉ lệ vào thấp. Nguyên nhân: S1 tắt hẳn khi có đối thủ trong 7 đv, **kể cả người đang đuổi phía sau**.

| Mã | Luật |
|---|---|
| Q11 | Chỉ đối thủ **phía trước** (đứng giữa bóng và khung thành, hoặc ngang hàng và đang áp vào) mới là sức ép chặn S1. Người đuổi phía sau không chặn việc dẫn tiếp |
| Q12 | **Người đuổi có kịp không:** so tốc độ người đuổi với tốc độ dẫn bóng (speed, tăng tốc, rê bóng). Nếu tới điểm sút tốt hơn mà người đuổi chưa kịp áp sát thì dẫn tiếp; sức ép lúc sút sau được ước tính từ khoảng cách còn lại lúc đó |
| Q13 | **Tự tin:** người nhanh hoặc rê bóng giỏi cần ít lợi thế hơn để quyết định dẫn tiếp, và ít bị mất bóng khi dẫn |
| Q14 | Sút ngay khi: có hậu vệ phía trước áp sát trong ~3 m; người đuổi sẽ bắt kịp trước điểm sút tốt hơn; thủ môn lao ra (G6); hoặc vị trí hiện tại đã đủ tốt (xG bây giờ ≥ xG sau khi dẫn) |

**Kỳ vọng (batch sim):**
- Cú sút mỗi cầu thủ mỗi trận: W ≥ 0.5 × ST.
- CB, FB, DM vẫn có cú sút trên 200 trận (> 0), phần lớn từ trong 16 m.
- Tổng cú sút 10–15, bàn thắng 1.2–1.9 mỗi trận.
- Người vision thấp chuyền dài ít hơn người vision cao.

### 25.15 Đối mặt thủ môn: sút khi góc còn rộng

> Đặc tả viết trước khi code (2026-12-17). Lỗi thấy trên UI: cầu thủ đối mặt thủ môn dẫn bóng quá sâu vào vòng cấm thay vì sút khi góc còn rộng; vào sâu thì thủ môn đã áp sát, che gần hết khung thành, cuối cùng lại phải chuyền. Nguyên nhân: cả AI lẫn engine đều không tính vị trí thủ môn khi đánh giá cú sút, nên luôn nghĩ "càng gần càng dễ vào".

**Góc trống:** nhìn từ người sút, khung thành chiếm một góc; thủ môn (thân người và tầm với ~1.6 m mỗi bên) che một phần của góc đó. `phần trống = 1 − góc bị che / góc khung thành`. So với lúc thủ môn đứng giữa khung thành ở chỗ thủ môn thường đứng (cách vạch bằng 1/4 khoảng cách sút, từ 1 đến 4.5 m), phần trống này nhân vào khả năng ghi bàn (từ 0.1 đến 1.4 lần).

| Mã | Tình huống | Quyết định |
|---|---|---|
| O1 | Thủ môn còn ở gần vạch, người sút cách 12–18 m, góc rộng | **Sút**. Dẫn thêm chỉ làm thủ môn kịp lao ra |
| O2 | Thủ môn đứng yên trên vạch, người sút còn xa (> 18 m), không ai đuổi kịp | Dẫn thêm vài bước rồi sút (S1, Q11–Q13) |
| O3 | Thủ môn đã lao ra áp sát (≤ 4 m), lệch một bên | Sút vào phía trống, hoặc lốp bóng nếu người sút kỹ thuật tốt |
| O4 | Thủ môn áp sát, che kín khung thành, có đồng đội trống bên cạnh | Chuyền ngang cho đồng đội sút vào khung thành trống (OVL-13) |
| O5 | Đang dẫn chéo ra biên | Góc hẹp dần: AI thấy xG giảm theo từng bước nên sút sớm hoặc trả lại, không dẫn ra sát đường biên ngang |

**Khi đánh giá "dẫn thêm rồi sút" (S1):** dự đoán thủ môn lao về phía bóng trong lúc người kia dẫn (khoảng 6 đv/s, tối đa ~12 đv khỏi vạch), rồi tính góc trống ở điểm sút sau.

**Engine:** khả năng vào thật của cú sút cũng nhân hệ số góc trống này, để AI và kết quả trận đấu khớp nhau.

### 25.16 Thổi hết hiệp: chỉ khi không bên nào đang có lợi thế

> Đặc tả viết trước khi code (2026-12-17). Trước đây hết 45:00 / 90:00 là thổi ngay, kể cả khi bóng đang trong vòng cấm hay đang chờ đá penalty.
>
> Từ 2026-12-25, "hết giờ" là hết số phút bù giờ trên bảng (25.43), và E7 tính từ lúc đó. Trước đó đồng hồ bị chặn ở 240 giây nên E7 không bao giờ chạy ở cuối trận.

| Mã | Lúc hết giờ | Thổi? |
|---|---|---|
| E1 | Bóng ở 1/3 giữa sân, không đội nào đang phản công | Thổi |
| E2 | Bóng ở 1/3 cuối sân của một trong hai đội (đang tấn công, bóng bật ra, vừa sút) | Chờ |
| E3 | Phản công đang diễn ra: người cầm bóng đã qua giữa sân và chỉ còn ≤ 3 hậu vệ phía trước | Chờ |
| E4 | Bóng chết: phát bóng lên, ném biên hoặc đá phạt ở phần sân nhà của đội được hưởng | Thổi |
| E5 | Chờ đá phạt góc, đá phạt ở phần sân đối phương, ném biên ở 1/3 cuối | Chờ tới khi pha bóng kết thúc |
| E6 | Penalty đã thổi | **Luôn cho đá xong** rồi mới thổi |
| E7 | Đã quá giờ hơn 2 phút (theo đồng hồ trận) | Thổi ở lúc đầu tiên không có penalty đang chờ |

Đồng hồ vẫn chạy trong lúc chờ; hiệp 2 vẫn bắt đầu từ 45:00.

### 25.17 Hậu vệ đứng trước khung thành chỉ che một phần

> Đặc tả viết trước khi code (2026-12-17). Lỗi thấy trên UI: có hậu vệ đứng trước khung thành là cú sút gần như không bao giờ vào. Đo 60 trận: cú sút có hậu vệ trên đường bóng bị chặn 51 %; khi không bị chặn, khả năng vào vẫn bị trừ thêm tới 0.2 (gần bằng toàn bộ khả năng vào), nên gần như chắc chắn không thành bàn. Tổng cộng 33 % cú sút bị chặn; mức thường gặp ngoài đời là khoảng 25 %.

**Nguyên tắc:** khung thành có chiều rộng và chiều cao; giao diện 2D không cho thấy. Một hậu vệ chỉ che được một phần góc sút, người sút nhắm vào phần còn trống.

| Mã | Luật |
|---|---|
| D9 | Mỗi hậu vệ (không tính thủ môn) giữa người sút và khung thành che một góc: thân người ±0.75 m, thêm ±0.75 m nếu đứng trong 5 m trước người sút (đưa chân chặn) |
| D10 | **Chiều cao:** hậu vệ càng xa người sút thì bóng càng dễ đi bổng qua người. Phần che được nhân 0.95 (trong 3 m), 0.8 (3–8 m), 0.6 (xa hơn) |
| D11 | Nhiều hậu vệ: cộng phần che của họ (phần chồng lên nhau chỉ tính một lần) |
| D12 | Khả năng cú sút trúng hậu vệ = phần che (tối đa 75 %) |
| D13 | Không trúng hậu vệ thì bóng đi vào phần trống: **không trừ thêm**. Khả năng vào chỉ còn phụ thuộc thủ môn (25.15) và chất lượng cú sút |
| D14 | AI dùng cùng cách tính để đánh giá đường sút, nên có hậu vệ trước mặt mà góc còn rộng thì vẫn sút |

**Kỳ vọng:** khoảng 22–28 % cú sút bị chặn; cú sút có hậu vệ trên đường bóng vẫn thành bàn ở mức thấp hơn nhưng không bằng 0.

### 25.18 Thủ môn bắt dính hay đẩy ra

> Đặc tả viết trước khi code (2026-12-17). Đo 60 trận: thủ môn đẩy ra 82 %, chỉ bắt dính 18 %; khi đẩy, bóng rơi trước mặt khung thành tới 42 % số lần với cú sút vào giữa. 65 % bóng đẩy ra thuộc về đội phòng ngự.

| Mã | Tình huống | Kết cục |
|---|---|---|
| G8 | Sút xa (> 18 m), vào giữa, không quá căng | **Bắt dính** là chính (~65–75 %) |
| G9 | Sút gần (< 10 m), căng, vào góc | Phần lớn là đẩy ra (bắt dính ~20–30 %) |
| G10 | Thủ môn bắt bóng tốt (gkKeeping, gkReach cao) | Bắt dính nhiều hơn |
| G11 | Đẩy ra: hướng bóng | Sang hai bên là chính; ra sau vạch (phạt góc) khi cú sút vào góc; rơi trước mặt khung thành ít hơn (~25 % với cú sút vào giữa, ~8 % với cú sút vào góc), nhiều hơn khi thủ môn bắt bóng kém |

**Kỳ vọng:** thủ môn bắt dính 45–55 % số pha cứu thua.

### 25.19 Sút trượt: bóng luôn đi hết đường biên ngang

> Đặc tả viết trước khi code (2026-12-17). Lỗi thấy trên UI: sút xa trượt thì bóng gần tới vạch vôi lại chậm dần rồi dừng, cầu thủ lao vào tranh bóng. Đo 12 trận: 15/21 cú sút trượt từ xa hơn 20 m dừng cách vạch 2–7 m rồi thành bóng tự do trước khung thành. Nguyên nhân: sai số dài/ngắn của cú sút được hiểu là bóng đi không tới; cú sút căng bị quá đà còn bị kéo lùi 3 đơn vị về phía sân.

| Mã | Luật |
|---|---|
| M1 | Sai số dài/ngắn của cú sút là sai số **độ cao**: bóng đi quá cao thì vọt xà, không rơi ngắn giữa vòng cấm |
| M2 | Cú sút trượt (không vào khung, thủ môn không chạm, không trúng cột, không trúng hậu vệ) **luôn bay qua đường biên ngang** theo hướng sút và dừng sau vạch khoảng 2 đơn vị, rồi phát bóng |
| M3 | Cú sút căng bị quá đà vẫn tính là trượt như trước, nhưng bóng đi vọt xà, không bị kéo về phía sân |
| M4 | Khả năng trúng đích, vào lưới, cứu thua **giữ nguyên**. Chỉ đổi chỗ bóng đi: bỏ "bóng thứ hai" vô lý trước khung thành |
| M5 | Điểm rơi nằm giữa hai cột thì ghi "vọt xà ngang"; ngoài hai cột thì ghi "ra ngoài" |
| M6 | **Bàn thắng:** bóng luôn đi qua vạch vào lưới theo hướng sút, dừng ở giữa lưới (sau vạch ~1.4 đơn vị, lưới vẽ sâu 2.4) và trong hai cột dọc. Trước đây bóng ghi bàn dừng đúng trên vạch, có khi còn trước vạch tới 3.6 đơn vị vì bàn thắng được tính khi bóng "tới gần vạch", nên nhìn như chưa vào. Áp dụng cho mọi bàn thắng (sút, đánh đầu, đá phạt, penalty, phản lưới) |

**Kỳ vọng:** sau một cú sút trượt, khung kế tiếp là phát bóng (hoặc phạt góc nếu bóng chạm người phòng ngự), không còn pha tranh bóng tự do ngay sau cú sút trượt.

### 25.20 Đối mặt thủ môn ở gần: cơ hội rõ ràng

> Đặc tả viết trước khi code (2026-12-17). Lỗi thấy trên UI: đối mặt thủ môn ở gần khung thành mà rất khó vào. Đo 60 trận, cú sút không có hậu vệ nào che khung thành (chỉ còn thủ môn) vào lưới: 25 % ở 8–12 m, 7 % ở 12–16 m, 6 % ở 16–22 m, **thấp hơn** cả cú sút có hậu vệ che (28 / 14 / 15 %). Nguyên nhân: xG của AI dùng một đường cong chung cho mọi cú sút (0,17 ở 8–12 m, 0,10 ở 12–16 m) rồi chỉ trừ khi có hậu vệ hay bị áp sát; khi trống trải hoàn toàn thì không được cộng gì. Ngoài đời, cơ hội đối mặt thủ môn có xG khoảng 0,35–0,45.

| Mã | Luật |
|---|---|
| C1 | **Cơ hội rõ ràng** = không hậu vệ nào che khung thành (phần nhìn thấy khung thành gần 100 %) và không ai áp sát người sút. Mức rõ ràng = (phần nhìn thấy)² × (1 − ½ mức áp sát): người đuổi phía sau hiếm khi cản được cú sút đã vung chân, nên áp sát chỉ tính một nửa |
| C2 | xG của cơ hội rõ ràng được nhân thêm tới **×2,4** so với cú sút bình thường cùng vị trí, đủ mức trong 13 m, giảm dần về ×1 ở 22 m (từ xa thì dẫn vào gần hơn mới là cơ hội tốt, O2) |
| C3 | Engine dùng chính xG này để quyết định bàn thắng (như 25.15), và AI cũng thấy xG cao hơn nên sút sớm hơn khi đối mặt thủ môn (khớp O1) |
| C4 | Giữ nguyên: thủ môn đã lao ra che góc thì khó vào hơn (25.15); người sút kém hay thủ môn giỏi vẫn làm khả năng vào giảm |
| C5 | **So người sút với thủ môn trên cùng thang điểm.** Trước đây chất lượng người sút chỉ cộng các trọng số có tổng 0,74, còn thủ môn là 1,0, nên hai người cùng chỉ số vẫn lệch ~20 điểm và mọi cú sút chỉ vào ~0,78 × xG. Nay chia cho 0,74 trước khi so |
| C6 | Mức cộng của cơ hội rõ ràng không quá +0,3 xG: cú sút trống hoàn toàn ở 6 m khoảng 0,75, ở 11 m khoảng 0,55, ở 16,5 m khoảng 0,22, từ 20 m trở ra gần như không đổi |

**Mục tiêu:** cú sút chỉ còn thủ môn phía trước vào lưới khoảng 35–40 % ở 8–12 m, 22–28 % ở 12–16 m, 10–13 % ở 16–22 m; số bàn mỗi trận không vượt 1,6.

### 25.21 Tranh chấp bóng bổng khi bóng rơi

> Đặc tả viết trước khi code (2026-12-17). Lỗi thấy trên UI: chuyền bổng có đối thủ đứng cạnh người nhận nhưng không có tranh chấp, chuyền cho ai thì người đó nhận. Đo 30 trận (~31 đường chuyền bổng mỗi trận): 11 % có đối thủ trong 3 m quanh điểm rơi lúc bóng xuống, 24 % trong 3–6 m. Nguyên nhân: chỉ có một phép thử "hậu vệ đọc điểm rơi", tính theo vị trí và chỉ số của hậu vệ; chỉ số không chiến của người nhận không được tính; hậu vệ không thắng thì người nhận luôn nhận gọn, không có bóng rơi ra, không có phạm lỗi. Hậu vệ còn được tính thắng từ xa tới 9 đv: 9 % bóng bổng rơi vào chỗ trống (không ai trong 6 m) vẫn bị "đánh đầu phá".

**Nguyên tắc:** mọi bước là **tỉ lệ**, không có ngưỡng cứng quyết định một mình. Bóng dễ (không ai tranh) thì ai cũng nhận được. Khi có tranh chấp, chỉ số cầu thủ (heading, jumping, balance, tốc độ, vị trí, đà chạy) làm lệch tỉ lệ thắng và chất lượng kết quả (khống chế gọn, đánh đầu ngay, bóng rơi ra), không bao giờ chắc chắn một người thắng.

| Mã | Bước | Tỉ lệ và chỉ số |
|---|---|---|
| AD1 | **Ai kịp tới điểm rơi** (dự đoán lúc chuyền, dùng để chọn người lao tới ở AD13) | Khoảng dư = thời gian bóng bay − (0,5 s đọc đường bóng + thời gian chạy tới tầm với ~1,7 đv, chạy ở ~70 % tốc độ tối đa vì phải tới nơi rồi bật nhảy). Mức kịp = hàm S của khoảng dư: dư 0 s → 50 %, dư 0,2 s → ~73 %, thiếu 0,2 s → ~27 %, thiếu 0,6 s → ~5 %. Tốc độ, tăng tốc và hướng đang chạy quyết định thời gian chạy. Tranh chấp thật thì quyết định ở AD16, từ vị trí thật lúc bóng xuống |
| AD2 | **Có tranh chấp không** | Tỉ lệ = 1 − (1 − mức kịp của hậu vệ kịp nhất) × (1 − mức kịp của người thứ hai). Không tranh chấp: người nhận khống chế như thường (P10, P11), hoặc cuộc đua bóng nếu anh ta không tới kịp |
| AD3 | **Ai thắng** | Tỉ lệ người tấn công thắng = hàm S của: chênh sức không chiến / 18 + chênh khoảng dư / 0,6 s (tối đa ±1,2, vì việc tới kịp đã tính ở AD1) + chênh đà chạy về phía bóng + hướng người − 0,05. Sức không chiến = heading·0,4 + jumping·0,35 + balance·0,25. Hậu vệ thường hướng mặt về bóng nên có lợi rất nhẹ; người tấn công đang lao lên đón bóng gỡ lại một phần. Cùng chỉ số, tới cùng lúc → tấn công thắng ~49 %. Ở AD16, "khoảng dư" là khoảng cách tới bóng lúc bóng xuống (gần hơn = tới trước) |
| AD4 | **Tấn công thắng** | Chọn ngẫu nhiên có trọng số: khống chế gọn (nhiều hơn khi thắng rõ, kỹ thuật cao), đánh đầu ngay (chuyền đầu, hoặc đánh đầu về khung thành khi gần khung thành; nhiều hơn khi heading cao và với bóng tạt), bóng rơi ra (nhiều hơn khi thắng sát nút) |
| AD5 | **Phòng ngự thắng** | Chọn ngẫu nhiên có trọng số: đánh đầu phá (nhiều hơn khi càng gần khung thành nhà, heading cao; A3, A4), đánh đầu hoặc khống chế giữ bóng cho đội nhà (nhiều hơn ở giữa sân, khi thắng rõ), bóng rơi ra |
| AD6 | **Phạm lỗi** | ~5–8 % số pha tranh chấp, tăng khi hai người chênh sức không chiến nhiều. Người yếu thế (khả năng thua cao) dễ là người phạm lỗi hơn (đẩy người, tì tay) |
| AD7 | **Bóng rơi ra** | Rơi 2–4 đv quanh chỗ tranh chấp, rồi cuộc đua bóng hai (25.2) |
| AD8 | **Thủ môn** | Thủ môn ra bắt bóng bổng (G4, A6) giữ nguyên, xét khi không có cầu thủ nào thắng bóng trên không |
| AD9 | **AI chọn đường chuyền** | Ước lượng thành công của đường chuyền bổng dùng đúng mô hình AD16: đoán mỗi người sẽ còn cách điểm rơi bao xa khi bóng xuống (chạy suốt thời gian bóng bay ở ~8 đv/s sau 0,25 s phản ứng), rồi tính có tranh chấp, ai thắng, như AD3–AD6. Tỉ lệ mất bóng = có tranh chấp × (phòng ngự thắng + bóng rơi ra về tay đối thủ + tấn công phạm lỗi). Trung vệ không chiến mạnh đứng ở điểm rơi → chuyền sệt hoặc chọn người khác có lợi hơn; tiền đạo cao to (heading, jumping cao) → chuyền dài cho anh ta vẫn là lựa chọn tốt |
| AD10 | **Hình ảnh** | Người lao tới (AD13) và người nhận (AD17) chạy tới điểm rơi ngay trong khung chuyền; nhãn ghi rõ hai người: "X tranh chấp bóng bổng với Y, X đánh đầu phá" |
| AD11 | **Chỉ người tới được mới thắng được** | Người nhận cũng phải kịp tới (cùng công thức AD1); không kịp thì hậu vệ có bóng một mình. Lúc bóng xuống, người thắng phải đang ở điểm rơi (trong ~2,5 m); nếu không, bóng thành bóng tự do, lăn tiếp và cuộc đua quyết định, không bao giờ kéo bóng về chân người đứng xa. Hậu vệ chỉ vừa kịp (khoảng dư âm) thì chỉ chạm đầu được (đánh đầu đi hoặc bóng rơi ra), không khống chế |
| AD12 | **Đọc đường bóng bổng** (2026-12-17) | Lúc bóng rời chân, mỗi hậu vệ đọc được điểm rơi với tỉ lệ = dễ + (1 − dễ) × (0,3 + 0,6 × defenseAwareness/100). Độ dễ = 1 khi bóng rơi ngay chỗ anh ta, giảm dần về 0 khi điểm rơi cách 10 m trở lên. Bóng rơi ngay đầu thì ai cũng đọc được (~95 %); điểm rơi xa thì người nhận thức 90 đọc được ~84 %, người nhận thức 30 chỉ ~48 %. Đọc chậm (không đọc được ngay): phản ứng trễ thêm 0,4 + 0,4 × (1 − nhận thức) giây |
| AD13 | **Ai lao tới, ai bọc lót** | Người tới điểm rơi sớm nhất (AD1, đã tính độ trễ AD12) **lao tới tranh bóng**, chạy nước rút ngay trong khung chuyền. Người thứ hai bọc lót: đứng sau điểm rơi ~4 m về phía khung thành nhà (đón bóng rơi ra, che sau lưng người nhận). Người đang kèm sát người nhận (trong ~4 m) vẫn bám người, trừ khi chính anh ta là người lao tới bóng. Những người còn lại giữ tuyến. Người đọc chậm chạy muộn, nên trong khung chỉ đi được (thời gian bay − độ trễ)/thời gian bay quãng đường |
| AD14 | **Khớp với tranh chấp** | Người đọc chậm (AD12) chạy muộn thật trong khung chuyền; tranh chấp (AD16) dùng vị trí thật mà khung chuyền để lại, nên độ trễ đọc bóng, tốc độ nước rút và thời gian bay tự nhiên khớp nhau (AD11 vẫn kiểm tra lại) |
| AD15 | **Mục tiêu** | Khoảng cách từ hậu vệ gần nhất tới điểm rơi lúc bóng xuống giảm rõ (đo trước 8–10 m); tỉ lệ tranh chấp với bóng > 30 m ~25–40 %; tấn công vẫn thắng 40–55 %; bóng dài > 30 m vẫn thành công ~50–60 % |
| AD16 | **Tranh chấp quyết định ở chỗ bóng rơi, từ vị trí thật** (2026-12-17) | Khung chuyền chỉ lập kế hoạch (AD12–AD13) và xét thủ môn (AD8). Khi bóng xuống, mỗi người có mặt ở bóng với tỉ lệ = hàm S của khoảng cách thật tới điểm rơi: trong 2,2 đv → 50 %, 1 đv → ~88 %, 3 đv → ~21 %, 5 đv → ~1 %. Có tranh chấp = 1 − (1 − có mặt của hậu vệ thứ nhất) × (1 − của người thứ hai); người nhận cũng phải có mặt, không thì hậu vệ có bóng một mình. Rồi AD3–AD7 như trên. Vì dùng đúng vị trí khung bay để lại (sau khi chạy suốt chuyến bay, BF15), người thắng luôn đang ở bóng trên màn hình. Hậu vệ thắng thì đánh đầu phá / đánh đầu cho đồng đội (bóng bay theo tốc độ cú đánh đầu ~14 m/s) / khống chế / bóng rơi ra, và đường chuyền tính là không thành công |
| AD17 | **Người nhận đọc đường bóng của mình** | Người nhận đọc điểm rơi thật (bóng lệch LP1) như AD12, với attackAwareness: bóng rơi gần anh ta thì gần như luôn đọc được; rơi lệch xa thì tuỳ nhận thức. Đọc được thì chạy thẳng tới điểm rơi suốt chuyến bay; đọc chậm thì chạy muộn (0,4 + 0,4 × (1 − nhận thức) giây). Nhờ vậy tranh chấp diễn ra giữa hai người thật sự ở bóng, còn bóng chuyền quá tay vẫn có thể lăn ra ngoài |

**Đo AD16–AD17 (20 trận, trận 5 phút, đã có BF15):** ✅

| Chỉ số | Trước (đo của nhánh BF15, 40 trận) | Sau |
|---|---|---|
| Tranh chấp, bóng > 30 m / 20–30 m | 20 % / 14,5 % | 31 % / 30 % |
| Tấn công thắng / số pha tranh chấp có kết quả | 70,5 % (> 30 m) | 48 % (154 pha, gồm cả pha người nhận không tới kịp: 12 %) |
| Phạm lỗi / tranh chấp | — | 4,5 % |
| Người thắng cách bóng lúc bóng xuống | có thể 9–13 m | 0–2 m (thường 0) |
| Bóng kéo ngược > 1 m | — | 0,5 % |
| Bóng dài > 30 m thành công | — | 59 % |
| Bóng bổng ≤ 30 m thành công | — | 70 % |
| Hậu vệ gần nhất tới điểm rơi, bóng > 30 m / 20–30 m | 6,7 m / — | 7,5 m / 6,2 m |
| Hậu vệ #1 rút ngắn trong lúc bóng bay (> 30 m) | — | 13,2 → 8,4 m |
| Đổi quyền kiểm soát / 100 đường chuyền | ~22–24 | 22,8 |
| Bàn / khung sút mỗi trận | — | 1,75 / 9,2 |
| Ném biên mỗi trận | ~3 | 1,8 |

Khoảng cách hậu vệ gần nhất với bóng > 30 m không giảm thêm vì AI chuyền giờ định giá tranh chấp đúng (AD9) nên chọn bóng dài tới người trống nhiều hơn (~5–6 thay vì ~7 bóng > 30 m mỗi trận). Ném biên giảm vì trước đây người nhận bóng "vào chân" đứng yên khi bóng bổng rơi lệch vài mét, bóng lăn ra ngoài; nay anh ta đọc và đón bóng (AD17).

**Đo AD12–AD15 (20 trận, trận 5 phút, trước BF15 và AD16):** 🟡

| Chỉ số | Trước | Sau |
|---|---|---|
| Hậu vệ gần nhất tới điểm rơi lúc bóng xuống, bóng > 30 m | 10,0 m | 8,5 m |
| Như trên, bóng 20–30 m | 7,5 m | 6,2 m |
| Người lao tới (AD13) rút ngắn được trong khung bay | ~3,4 m | 3–9 m (nước rút ~7 m/s) |
| Tranh chấp, bóng > 30 m / 20–30 m | 19,7 % / 25,9 % | 24,2 % / 25,8 % |
| Tấn công thắng (bóng > 30 m) | 63 % | 51 % |
| Bóng dài > 30 m thành công | 51,8 % | 49,4 % |
| Đổi quyền kiểm soát / 100 đường chuyền | 22,2 | 24,2 |

Giới hạn còn lại: trong một khung bay, cầu thủ chỉ di chuyển ~72 % thời gian bóng bay (25.23), người đang chạy ngược hướng mất thời gian quay người, và AI chuyền thường chọn người nhận có hậu vệ gần nhất cách điểm rơi ~13 m lúc chuyền. AI ước lượng tranh chấp (AD9) vẫn coi mọi hậu vệ đọc bóng ngay, chưa tính AD12.

**Độ chính xác và khống chế bóng bổng.** Đo 30 trận: chuyền bổng xa hơn 30 m thành công 67 % (ngoài đời ~50–60 %), chỉ 1,7 % bị khống chế lỗi; chuyền sệt dưới 15 m thành công 87 %. Bóng bổng gần như rơi đúng chỗ (chỉ có phép thử "chuyền hỏng" P5 chung cho mọi kiểu) và người nhận gần như luôn khống chế gọn.

| Mã | Luật | Tỉ lệ và chỉ số |
|---|---|---|
| LP1 | **Điểm rơi lệch** (mọi đường chuyền bổng, thay cho P5 với kiểu bổng) | Độ lệch theo phân phối chuẩn, theo chiều dọc đường bóng σ = khoảng cách × 0,07 (tạt 0,08) × hệ số kỹ năng × áp lực × chân × đà chạy; theo chiều ngang 0,6 σ. Hệ số kỹ năng = 1,55 − (loftedPass·0,65 + vision·0,35)/100 (90 → 0,65; 60 → 0,95). Áp lực: × (1 + 0,7 × mức áp sát người chuyền). Chân không thuận (chuyền chéo sang phía chân yếu): tới × 1,25. Vừa chạy vừa chuyền: tới × 1,25. Ví dụ bóng dài 40 m của người chuyền trung bình, không bị ép: lệch ~2,4 m (dọc), ~1,4 m (ngang); lệch quá 4 m ~15–20 % số lần |
| LP1b | **Nhắm vào trong sân** | Người chuyền nhắm điểm rơi cách vạch biên ít nhất ~2,5 m (x trong 8–92, y trong 7–93), rồi mới cộng độ lệch LP1; bóng vẫn có thể ra ngoài khi lệch nhiều |
| LP2 | **Bóng lệch thì ai tới trước lấy** | Không có ngưỡng "hỏng": bóng rơi ở đâu thì cuộc đua tới bóng (25.2) quyết định. Người nhận vẫn được ưu tiên nếu tới kịp; lệch xa (trên ~5 m) thì chỉ để ghi nhận "đường chuyền lệch" trong nhãn và thống kê |
| LP3 | **Khống chế bóng đang rơi** (không có tranh chấp, áp dụng cho bất kỳ ai đón bóng bổng) | Tỉ lệ chạm hỏng (bóng bật ra 2–5 m, thành cuộc đua) = 0,035 + 0,14 × độ dài (0 ở 12 m, đủ ở 50 m) + 0,12 × mức áp sát + 0,35 × (0,78 − kỹ năng đỡ bóng), trong khoảng 2–40 %. Kỹ năng đỡ bóng = dribbling·0,45 + lowPass·0,2 + balance·0,15 + heading·0,2 (đỡ ngực, đỡ đầu). Ví dụ bóng 40 m không bị ép: người kỹ thuật khá (0,75) ~15 %, người kỹ thuật rất tốt (0,88) ~11 %, bóng 20 m ~7 % |
| LP4 | **Nhả bóng ngay** | Bị áp sát khi nhận bóng bổng: khả năng đánh đầu / đỡ ngực nhả ngay cho đồng đội tăng theo heading (cộng tới +15 %) |
| LP5 | **AI định giá** | Khả năng thành công AI thấy = (1 − mất bóng trong tranh chấp, AD9) × (1 − khả năng rơi quá xa người nhận × 0,6) × (1 − khả năng chạm hỏng × 0,5). Khả năng rơi quá xa = e^(−R²/2σ²) với R = 3 m + 1 m mỗi giây bóng bay (người nhận kịp chỉnh). Bóng dài nên ít được chọn hơn, trừ khi lợi lớn hoặc người chuyền và người nhận giỏi kiểu bóng này |
| LP6 | **Chuyền sệt** | Giữ nguyên (P5 và sai số thực hiện cũ) |

**Mục tiêu:**
- 20–35 % số đường chuyền bổng có tranh chấp.
- Tấn công thắng 40–55 % số pha tranh chấp.
- Chuyền bổng xa hơn 30 m thành công ~50–60 %; chuyền sệt dưới 15 m vẫn ~85–90 %.
- Chạm hỏng khi nhận bóng bổng xa: ~8–15 %.
- Số lần đổi quyền kiểm soát bóng mỗi 100 đường chuyền không tăng quá 10 %.
- Hậu vệ thắng bóng bổng khi đứng xa hơn 6 m lúc bóng rơi: dưới 3 %.
- Bóng bị kéo ngược về chân người nhận (> 1 m theo hướng bay): ≤ 3 %.

**Kết quả đo (30 trận, trận 5 phút, 2026-12-17):** ✅

| Chỉ số | Trước | Sau |
|---|---|---|
| Chuyền bổng có tranh chấp | (chỉ có "đọc điểm rơi") | 33 % |
| Tấn công thắng / số pha tranh chấp | — | 49 % |
| Phạm lỗi / số pha tranh chấp | 0 | 5 % |
| Hậu vệ thắng khi đứng xa > 6 m | 9 % bóng bổng ở chỗ trống | 0,6 % |
| Chuyền bổng > 30 m thành công | 67 % | 51 % (ra ngoài 6,7 %) |
| Chuyền bổng ≤ 30 m thành công | 79 % | 70 % |
| Chuyền sệt < 15 m thành công | 87 % | 86 % |
| Chạm hỏng + bóng rơi ra khi nhận bóng bổng > 30 m | 1,7 % | 9 % |
| Bóng bổng > 30 m mỗi trận (AI chọn) | 9,9 | 7,5 |
| Đổi quyền kiểm soát / 100 đường chuyền | 21,9 | 24,1 (gồm cả thay đổi khác cùng đợt) |
| Bóng bị kéo ngược > 1 m | 4,8 % | 2,3 % |

### 25.22 Tắc bóng, xoạc bóng và phạm lỗi: chỉ liều khi nguy hiểm

> Đặc tả viết trước khi code (2026-12-17). Lỗi thấy trên UI: phạm lỗi nhiều, kể cả ở giữa sân khi không có gì căng thẳng. Đo 20 trận (trận 5 phút): 23,8 pha vào bóng mỗi trận, 28 % thành phạm lỗi, tức 6,6 lỗi mỗi trận. 64 % số lỗi xảy ra ở giữa sân trong tình huống vô hại; 54 % số lỗi là tắc từ phía sau (43 % pha tắc từ phía sau thành lỗi). Nguồn lớn nhất là "tranh chấp lúc ra chân": người pressing đứng sát sau lưng người chuyền là lao vào (65 %), dù từ phía sau. Tắc đứng sạch từ phía trước vẫn có 27 % là lỗi. Ngoài đời khoảng 2,3 lỗi mỗi 100 đường chuyền, tức ~4 lỗi mỗi trận với số đường chuyền hiện tại (~170).

**Nguyên tắc:** mọi bước là **tỉ lệ**. Tắc bóng dễ (đối diện, không vội) thì ai cũng làm sạch được; liều (từ phía sau, xoạc, lao quá nhanh) thì dễ lỗi. Chỉ số làm lệch tỉ lệ, không bật/tắt hành vi.

| Mã | Bước | Tỉ lệ và chỉ số |
|---|---|---|
| TF1 | **Mức nguy hiểm** của pha bóng | Lấy mức cao hơn của: (a) gần khung thành nhà (như cũ: 1 − khoảng cách tới khung thành nhà / 54 đv); (b) **nguy cơ phản công** theo số hậu vệ (không tính thủ môn và người đang tắc) còn đứng giữa bóng và khung thành nhà: 0 người → 1; 1 → 0,7; 2 → 0,4; từ 3 trở lên → 0. Dưới 0,35 là tình huống **vô hại** |
| TF2 | **Vào bóng hay kèm người** (người pressing đã sát người cầm bóng, hoặc sát người sắp chuyền) | Tỉ lệ vào bóng = góc + 0,55 × nguy hiểm + 0,3 × (mạo hiểm − 0,5) + 0,25 × (tắc − 70)/100 + 0,3 × đuổi muộn (TF10), nhân thêm xu hướng vị trí (R16: DM vào nhiều hơn, CAM ít hơn), kẹp 5–95 %. Góc: đối diện hoặc ngang 0,7; **từ phía sau 0,1** (trong vòng cấm nhà × 0,6, TF12). Ví dụ: vô hại, từ phía sau → ~15 % mỗi nhịp; vô hại, đối diện → ~75 %; phản công, từ phía sau → ~65 %. Không vào bóng thì bám sát, chắn hướng đi; người cầm bóng chuyền hoặc dẫn tiếp |
| TF3 | **Pha đối đầu do người cầm bóng chủ động** (rê qua người, dẫn thẳng vào hậu vệ đang đối mặt) | Vẫn bắt buộc tranh chấp như trước (plan 1.6): người cầm bóng chọn đối đầu |
| TF4 | **Đứng hay xoạc** | Bóng trong tầm tắc đứng: xoạc khẩn cấp chỉ khi nguy hiểm > 0,45, tỉ lệ = 0,6 × (nguy hiểm − 0,45) + 0,2 × (mạo hiểm − 0,5), tối đa 35 %. Bóng ngoài tầm tắc đứng nhưng trong tầm xoạc: xoạc với tỉ lệ 0,85 × nguy hiểm² + 0,25 × (mạo hiểm − 0,5), kẹp 1–85 % (nguy hiểm 0,2 → ~3 %, 0,5 → ~21 %, 1 → ~85 %); không xoạc thì tiếp tục áp sát, hoặc (người cầm bóng đang lao vào anh ta, TF3) tắc đứng khi người kia tới gần. Tỉ lệ này được thử lại ở mỗi nhịp, nên tỉ lệ từng nhịp phải nhỏ. Vô hại → xoạc rất hiếm; một mình đối mặt khung thành, sắp sút, sắp tạt → xoạc nhiều |
| TF5 | **Tỉ lệ phạm lỗi** của pha đã vào bóng | (Mọi tỉ lệ dưới đây × 0,52 theo 25.53.) Gốc: tắc đứng 7 %, xoạc 13 %. Cộng: từ phía sau +20 % (xoạc +30 %); lao quá nhanh (trên 5,5 m/s) tới +10 % (xoạc +15 %); va chạm trong pha tranh chấp sát người +3 % (TF11); người cầm bóng khéo hơn (rê, thăng bằng, tốc độ) + 0,25 × chênh lệch; mạo hiểm +(mạo hiểm − 0,5) × 0,08 (xoạc 0,14); **pha liều lúc nguy** + 55 % × liều, với liều = ((nguy hiểm − 0,4)/0,6)², bằng 0 khi nguy hiểm ≤ 0,4 (vô hại không bị ảnh hưởng), 0,25 ở nguy hiểm 0,7, 1 ở nguy hiểm 1; đuổi muộn +12 % × đuổi muộn (TF10). Trừ: kỹ năng tắc (tắc − 70)/100 × 0,12; đọc tình huống (TF9). Kẹp 2–60 %. Đã có thẻ vàng: × 0,7. Trong vòng cấm nhà: xem TF12. Ví dụ: tắc đứng đối diện, hai người ngang nhau → ~10 %; tắc đứng từ phía sau → ~30 %; phản công, xoạc từ phía sau → 60 % |
| TF6 | **Phạm lỗi chiến thuật** | Khi hậu vệ sắp bị vượt qua trong pha phản công (nguy cơ phản công ≥ 0,3): tỉ lệ kéo người = nguy cơ × (0,7 + 0,3 × mạo hiểm), đã có thẻ vàng thì × 0,7, trong vòng cấm nhà × 0,15. Thẻ vàng ~85 %. Nhãn: "kéo người phạm lỗi chiến thuật". Từ 2026-12-25: người đọc tình huống tốt kéo người ít hơn hẳn khi đó là cơ hội rõ ràng, và kéo người khi đó gần như chắc chắn là thẻ đỏ (16.3) |
| TF7 | **Thẻ** | Theo mức độ: thẻ vàng = 10 % + 0,5 × mức độ (xoạc, từ phía sau, lao nhanh, đuổi muộn làm nặng hơn; kỹ năng tắc làm nhẹ hơn), thẻ đỏ trực tiếp khi mức độ > 0,55. Lỗi thường ở giữa sân ~15–20 % có thẻ; phạm lỗi chiến thuật như TF6. Lỗi chặn cơ hội rõ ràng hoặc pha hứa hẹn: thẻ theo 16.3 DG3–DG4 |
| TF8 | **Chỉ số** | Hậu vệ: tắc (vào bóng sạch hơn, thắng nhiều hơn), đọc tình huống (TF9), tốc độ / tăng tốc / thăng bằng (căn thời điểm), mạo hiểm (tính cách: vào bóng, xoạc, lỗi nhiều hơn). Người cầm bóng: rê, thăng bằng, tốc độ, tăng tốc (thoát tốt hơn, dễ bị phạm lỗi hơn) |
| TF9 | **Đọc tình huống phòng ngự (defenseAwareness)** | Lệch = (defenseAwareness − 70)/100. Người đọc tốt: từ phía sau vào bóng ít hơn (−0,3 × lệch), đối diện vào bóng nhiều hơn chút (+0,1 × lệch); xoạc ít hơn khi vô hại và nhiều hơn khi đáng xoạc (+0,4 × lệch × (nguy hiểm − 0,5)); chọn thời điểm tốt hơn (dứt khoát + 0,4 × lệch × (thời điểm − 0,5)); lỗi ít hơn (−6 % × lệch); chạm bóng sạch hơn (+6 % × lệch). Cầu thủ chưa có chỉ số này: lấy theo `resolveDefenseAwareness` (mục 5.0 / 25.27) |
| TF10 | **Đuổi muộn** (hậu vệ đuổi từ phía sau người cầm bóng đang lao về khung thành) | Mức đuổi muộn = (người cầm bóng hướng về khung thành, 0–1) × nguy hiểm. Hậu vệ dễ vào bóng hơn (+0,3 × mức), dễ phạm lỗi hơn (+12 % × mức), thẻ nặng hơn (mức độ +0,25 × mức) |
| TF11 | **Va chạm khi tranh chấp sát người** | Pha tranh chấp do áp sát hoặc đối đầu: +3 % lỗi (tì vai, chạm chân) |
| TF12 | **Trong vòng cấm nhà** (một lỗi là penalty) | Hậu vệ đứng vững: tỉ lệ lỗi × 0,45 và không có "pha liều" (TF5) hay đuổi muộn; vào bóng từ phía sau × 0,6; xoạc × 0,6; phạm lỗi chiến thuật × 0,15. Pha liều xảy ra trước vòng cấm, không phải trong đó. Mục tiêu ~0,2–0,3 penalty mỗi trận. Vùng phạt đền theo 16.4 |

**Mục tiêu (trận 5 phút, hiệu chỉnh lần 2):**
- 4–5 lỗi mỗi trận; thẻ vàng 0,8–1,2 mỗi trận (thẻ mỗi lỗi ~0,2–0,25); 0,2–0,3 penalty mỗi trận.
- Lỗi thêm phải đến từ tình huống nguy hiểm: phản công, tranh chấp quanh vòng cấm, đuổi muộn, phạm lỗi chiến thuật (phần lớn bị thẻ).

**Mục tiêu lần đầu (trận 5 phút):**
- 3,8–4,8 lỗi mỗi trận (≈ 2,2–2,8 lỗi mỗi 100 đường chuyền).
- Tình huống vô hại: ≤ 1,5 lỗi mỗi trận và ≤ 12 % số pha vào bóng.
- Tắc đứng đối diện: lỗi ≤ 10 %; từ phía sau 25–40 %.
- Xoạc: ≤ 5 % số pha vào bóng trong tình huống vô hại; ≥ 20 % trong tình huống nguy hiểm.
- Thẻ mỗi lỗi 0,15–0,3; phạm lỗi chiến thuật 0,2–0,6 mỗi trận.
- Số pha vào bóng mỗi trận không dưới 16; số lần đoạt bóng bằng tắc không giảm quá 25 %.

**Kết quả đo (20 trận, 2026-12-17):**

| Chỉ số | Trước | Sau |
|---|---|---|
| Lỗi mỗi trận (mọi loại) | 6,6 | 3,3 |
| Lỗi do tắc bóng mỗi trận | 6,6 | 2,15 |
| Lỗi trong tình huống vô hại mỗi trận | 5,1 | 1,3 |
| Lỗi ở giữa sân, vô hại, mỗi trận | 4,2 | 1,05 |
| % pha vào bóng thành lỗi: đối diện / từ phía sau | 20 % / 43 % | 10 % / 28 % |
| Xoạc trong tình huống vô hại / nguy hiểm | 13 % / 22 % | 4 % / 24 % |
| Thẻ mỗi lỗi | 0,15 | 0,16 |
| Phạm lỗi chiến thuật mỗi trận | 0 | 0,2 |
| Pha vào bóng mỗi trận | 23,8 | 15,8 |

**Hiệu chỉnh lần 2 (2026-12-17):** sau khi gộp mọi thay đổi và thêm defenseAwareness, batch 200 trận chỉ còn 2,23 lỗi và 0,47 thẻ vàng mỗi trận. Thêm TF10–TF12, tăng phần lỗi trong tình huống nguy hiểm (pha liều ngoài vòng cấm, phạm lỗi chiến thuật) và thẻ. Đo 20 trận trên cùng một bản mã:

| Chỉ số | Trước hiệu chỉnh | Sau |
|---|---|---|
| Lỗi mỗi trận (mọi loại) | 2,30 | 3,90 |
| Lỗi trong tình huống nguy hiểm / vô hại | 1,20 / 0,95 | 2,50 / 1,25 |
| Lỗi ở giữa sân, vô hại | 0,75 | 0,85 |
| % lỗi khi vào bóng trong tình huống nguy hiểm / vô hại | 21 % / 10 % | 45 % / 13 % |
| Thẻ vàng mỗi trận (thẻ mỗi lỗi) | 0,60 (0,26) | 1,00 (0,27) |
| Penalty mỗi trận | 0,25 | 0,25 |
| Phạm lỗi chiến thuật mỗi trận | 0,40 | 0,55 |
| Đá phạt mỗi trận | 3,45 | 5,05 |
| Pha vào bóng mỗi trận | 15,2 | 15,3 |

Ghi chú: một bước trung gian (pha liều tính cả trong vòng cấm) cho 0,8 penalty mỗi trận, nên mới có TF12.

### 25.23 Đường bay của bóng: phá bóng, bóng bổng rơi xuống và lăn tiếp

> Đặc tả viết trước khi code (2026-12-17). Lỗi thấy trên UI: (1) hậu vệ phá bóng chỉ thấy bóng bay vào rồi bay vụt ra; (2) chuyền bổng: bóng đang ở phía trên lại giật về chân người nhận; (3) bóng bổng không ai nhận thì dừng im một chỗ. Đo 20 trận (trận 5 phút):
> - Đánh đầu phá bóng đang bay tới (A3/A4) 5,2 lần/trận. Bóng bay vào 29 m rồi bật ra 17 m trong cùng một khung 1,05 s (thời lượng của đường chuyền ban đầu); web vẽ với tốc độ đều ~43 m/s trên cả quãng, nên không thấy lúc chạm. Phá bóng bằng chân (C1–C13) 1 lần/trận: 32 m trong 1,0 s.
> - 28 % (148/521) lần nhận bóng bổng, bóng bị kéo lùi về chân người nhận, trung bình 1,6 m. Người nhận được tính là "kịp" nhưng trong khung nhận bóng (0,4 s) chỉ chạy ~0,5 m vì bị phanh khi gần đích, còn bóng thì luôn gắn vào chân anh ta.
> - Bóng bổng không ai nhận chỉ lăn thêm 0,9–2,2 m rồi đứng im (6/8 lần phá bóng có khung bóng đứng yên), vì tốc độ lăn được suy ra từ đoạn cuối đường bay (rất ngắn) và bị giới hạn 2,6 đv.

**Nguyên tắc:** thời gian trình chiếu là tất định; còn bóng đi nhanh bao nhiêu, chạy tiếp bao xa là **tỉ lệ theo chỉ số và tình huống** (ngẫu nhiên có seed). Bóng dễ thì ai cũng xử lý được; chỉ số làm bóng đi xa hơn, chuẩn hơn, "nằm" hơn.

| Mã | Luật | Tỉ lệ và chỉ số |
|---|---|---|
| BF1 | **Bóng chạm người rồi bật ra** (đánh đầu phá A3/A4, chạm chân P4/A6) có hai chặng: chặng bay tới giữ tốc độ của đường chuyền; chặng bật ra có tốc độ riêng. Thời lượng khung = chặng tới + 0,1 s lúc chạm + chặng bật ra | Thời lượng tất định từ khoảng cách và tốc độ |
| BF2 | **Tốc độ bóng bật ra** (đánh đầu: số mới ở 25.51 CB2) | Đánh đầu phá: 11–17 m/s theo sức không chiến (heading, jumping) của người đánh đầu, ±15 % ngẫu nhiên. Chạm chân/người: 25–45 % tốc độ bóng tới (ngẫu nhiên) |
| BF3 | **Phá bóng bằng chân** (tốc độ: số mới ở 25.51 CB2) | 16–24 m/s theo chất lượng phá bóng (loftedPass, kickingPower, tackle, balance; đã dùng cho C10–C13), ±10 % ngẫu nhiên, cộng 0,12 s lúc chạm. Hướng, độ xa, phá hỏng vẫn theo C10–C13 (tỉ lệ theo chất lượng và áp lực) |
| BF4 | **Web vẽ theo thời gian từng chặng**, không chạy đều trên cả quãng: chặng tới nhanh, chạm, chặng bật ra chậm hơn | — |
| BF5 | **Nhận bóng bổng:** bóng rơi xuống rồi chạy tiếp theo hướng bay; người nhận chạy tới gặp bóng ở chỗ bóng đã chạy tới, bóng không bị kéo lùi. Khung nhận bóng dài đủ để người nhận chạy tới (0,4–1 s). Nếu bóng nảy đi nhanh hơn người nhận đuổi kịp trong một khung, nó chỉ chạy tới chỗ anh ta còn kịp đón (đỡ bóng, cỏ hãm). Người thắng ở quá xa (không tới được trong ~0,9 s) thì cuộc đua bóng như cũ quyết định | Quãng bóng chạy tiếp theo BF6–BF7; tốc độ chạy của người nhận theo chỉ số speed (5,5–8,5 m/s) |
| BF6 | **Bóng nảy giữ lại bao nhiêu tốc độ** | Tốc độ sau khi rơi = tốc độ ngang lúc bóng rơi (bóng bổng thật bay ngang 12–22 m/s theo cự ly, chậm hơn khung trình chiếu) × tỉ lệ giữ. Người chuyền bổng giỏi (loftedPass cao) đặt bóng "nằm" hơn: giữ ~30 %; người kém: ~55 %; ±20 % ngẫu nhiên. Phá bóng giữ 40–60 % |
| BF7 | **Bóng không ai nhận lăn tiếp và chậm dần** | Mất ~4 m/s mỗi giây (nảy và ma sát cỏ), dừng khi dưới 0,6 m/s. Không đứng im khi còn đà; quãng lăn tự ra theo tốc độ, không có số cố định |
| BF8 | **Phạm vi** (mở rộng ở 25.51 CB4) | Áp dụng cho bóng bổng, phá bóng và bóng chạm người bật ra từ hai loại đó. Bóng sệt, cú sút, bóng thủ môn đẩy ra giữ cách lăn hiện tại |
| BF9 | **Không khựng giữa hai khung** | Đường chuyền, phá bóng, bóng bật ra trên web chạy hết cả khung (kể cả phần đệm chờ khung sau, tới ~120 ms), chậm dần nhẹ ở cuối thay vì tới nơi rồi đứng chờ. Bóng bổng chạm đất ở 95 % quãng bay, nên khung sau tới sớm cũng không làm bóng rơi đột ngột | — |
| BF10 | **Thời gian bóng bổng ở trên không** (bổ sung 2026-12-17, lỗi: "chuyền bổng dài bay quá nhanh, thủ môn phất lên tiền đạo mà hậu vệ không kịp áp sát"). Đo 20 trận: bóng bổng 30–45 m bay 1,1–1,3 s (27–32 m/s), 45–60 m bay 1,3–2,0 s (30–36 m/s), nhanh gấp ~2 lần thực tế | Chuyền bổng (dài, đổi cánh, lốp): 0,45 + 0,042 s mỗi mét (30 m ≈ 1,7 s; 50 m ≈ 2,6 s). Tạt: 0,35 + 0,038 s/m (30 m ≈ 1,5 s). Thủ môn phát bóng hoặc phất dài: bóng cao hơn, 0,6 + 0,045 s/m (60 m ≈ 3,3 s). Trong khoảng 0,8–3,8 s |
| BF11 | **Lực sút làm bóng thấp và nhanh hơn** (tỉ lệ, không cố định) | Hệ số thời gian = 1,08 (kickingPower 0) → 0,88 (kickingPower 100). Thêm khả năng chọn đường bóng căng: 10 % → 45 % theo kickingPower, bóng căng bay nhanh hơn 15 %. Sai lệch ngẫu nhiên ±8 % (loftedPass thấp) → ±3 % (loftedPass cao): người chuyền giỏi đặt bóng đều tay hơn |
| BF12 | **Mọi người vẫn chạy trong lúc bóng bay** | Bước di chuyển của khung có bóng bay (chuyền, phá bóng, bóng bật ra) theo đúng thời lượng khung, tới 3 s (trước đây tối đa 0,9 s), nên hậu vệ đọc được đường bóng có thể áp sát hoặc vào vị trí tranh chấp |
| BF13 | **Tranh chấp trên không dùng đúng thời gian bay này** | AD1 (25.21) tính "khoảng dư" theo thời gian bay BF10–BF11, cùng con số mà web trình chiếu |
| BF14 | **Bóng sệt giữ nguyên** | Đường chuyền sệt cùng cự ly vẫn nhanh hơn nhiều (~30 m/s trong khung trình chiếu) |
| BF15 | **Chạy suốt thời gian bóng bổng bay** (bổ sung 2026-12-17). Trong khung có bóng bổng bay, cầu thủ trước đây chỉ được di chuyển 72 % thời gian bay (bóng bay 1,6 s → chỉ chạy ~1,15 s), nên hậu vệ đọc được bóng (AD12–AD13) vẫn tới điểm rơi muộn: bóng > 30 m, hậu vệ gần nhất còn cách điểm rơi ~8,5 m, tranh chấp 24 % | Khung bóng bổng (chuyền bổng, tạt, phát bóng, thủ môn phất dài, phá bóng, bóng chạm người khi đang bay bổng A3/A4/A6/AD5/AD7): bước di chuyển = **toàn bộ** thời lượng khung (tối đa 3,8 s). Web đã vẽ cầu thủ chạy đều suốt khung, nên họ không đứng chờ ở cuối. Người đọc chậm (AD12) vẫn chỉ chạy phần thời gian sau khi phản ứng (AD13). Các khung khác (chuyền sệt, dẫn bóng…) giữ 72 % |

**Mục tiêu:**
- Nhận bóng bổng: bóng bị kéo lùi quá 1 m dưới 3 % (từ 28 %).
- Bóng bổng hoặc phá bóng không ai nhận: lăn tiếp tổng cộng khoảng 4–20 m, không có khung bóng đứng im khi còn đà.
- A3/A4: tốc độ chặng bật ra trên web 9–17 m/s (từ ~43 m/s đều).
- Thời lượng trình chiếu mỗi trận tăng không quá 3 % (BF1–BF9).
- BF10–BF13: bóng bổng 30 m bay 1,5–2 s, 50–60 m bay 2,5–3,5 s; đối thủ gần nhất áp sát điểm rơi rõ hơn trong lúc bóng bay; tỉ lệ giữ được bóng của bóng bổng dài (> 30 m) không xuống quá xa dưới ~50 %. Đồng hồ trận cố định 300 s, nên khung dài hơn thì ít pha bóng hơn: báo số khung, đường chuyền, cú sút, bàn mỗi trận trước/sau.

**Kết quả (20 trận, 2026-12-17):** ✅

| Chỉ số | Trước | Sau |
|---|---|---|
| Phá bóng bằng chân | 32 m trong 1,0 s (29 m/s) | 42 m trong 2,1 s (20 m/s) |
| A3 đánh đầu phá: tốc độ web | đều 43 m/s cả hai chặng, khung 1,05 s | tới 26 m/s, bật ra 17 m/s, khung 2,1 s |
| P4 chạm chân bật ra | đều 25 m/s | tới 22 m/s, bật ra 8 m/s |
| Nhận bóng bổng bị kéo lùi > 1 m | 28 % | 4,8 % tổng; trường hợp người nhận còn cách bóng > 1 m: 0 % trong luồng nhận thường. Phần còn lại là người đã đứng ở bóng chạm bóng ngược lại, hoặc kết quả tranh chấp bóng bổng (25.21) có người thắng cách điểm rơi 9–13 m |
| Phá bóng không ai nhận: lăn tiếp | 0,9 m rồi đứng im | 11,8 m, chậm dần rồi dừng |
| Thời lượng thêm mỗi trận (ước tính từ các khung bị kéo dài) | — | ~10 s / 340 s (~2,8 %) |

**Kết quả BF10–BF13 (40 trận, cùng một bản mã chỉ khác phần này, 2026-12-17):** ✅

| Chỉ số | Trước | Sau |
|---|---|---|
| Bóng bổng > 30 m: quãng / thời gian bay | 38 m trong 1,30 s (29 m/s) | 39 m trong 1,84 s (21 m/s) |
| Chuyền dài 30–45 m | 1,12 s | 1,63 s |
| Đổi cánh ≥ 45 m | 1,35 s | 2,23 s |
| Thủ môn phát bóng ≥ 45 m (59 m) | 1,96 s | 3,56 s |
| Chuyền sệt ≥ 20 m (giữ nguyên, BF14) | 0,75 s | 0,78 s |
| Đối thủ gần nhất áp sát điểm rơi trong lúc bóng bay (bóng > 30 m) | 2,5 m | 3,2 m |
| Phát bóng ≥ 45 m: đối thủ gần nhất lúc bóng rơi | 3,1 m | 2,6 m |
| Bóng bổng có tranh chấp (tất cả / > 30 m) | 22,5 % / 32 % | 15,5 % / 22,5 % |
| Tấn công thắng khi có tranh chấp (> 30 m) | 70 % | 68,5 % |
| Bóng bổng > 30 m giữ được bóng | 65 % | 64,5 % |
| Đổi quyền kiểm soát / 100 đường chuyền | 28,2 | 28,2 |
| Mỗi trận: khung / đường chuyền / cú sút / bàn | 490,5 / 164,5 / 8,95 / 2,00 | 472,5 / 156,4 / 9,20 / 1,90 |

Tỉ lệ tranh chấp giảm vì AI (AD9) cũng thấy thời gian bay dài hơn, nên ít chọn đường bổng vào chỗ hậu vệ kịp tới. Đồng hồ trận nay cộng tối đa 4 s mỗi khung (trước 3 s), để quả phát bóng 3,5 s vẫn tính đủ thời gian; khung chuẩn bị tình huống cố định dài hơn 3 s cũng được tính đủ.

**Kết quả BF15 (40 trận, cùng bản mã, chỉ bật/tắt BF15, 2026-12-17):** ✅

| Chỉ số | Trước (72 % thời gian bay) | Sau (cả thời gian bay) |
|---|---|---|
| Bóng > 30 m: đối thủ gần nhất lúc bóng rơi | 9,0 m | 6,7 m |
| Bóng 20–30 m: đối thủ gần nhất lúc bóng rơi | 7,1 m | 6,5 m |
| Có tranh chấp: > 30 m / 20–30 m | 19,5 % / 16,5 % | 20 % / 14,5 % |
| Tấn công thắng khi có tranh chấp: > 30 m / 20–30 m | 64 % / 46,5 % | 70,5 % / 46,5 % |
| Giữ được bóng: > 30 m / 20–30 m | 65 % / 73 % | 65 % / 70,5 % |
| Đổi quyền kiểm soát / 100 đường chuyền | 29,1 | 30,4 |
| Mỗi trận: khung / đường chuyền / cú sút / bàn | 471,5 / 155,4 / 8,85 / 1,43 | 479 / 160,7 / 9,7 / 1,95 |

Hậu vệ nay thật sự tới gần điểm rơi hơn, nhưng tỉ lệ tranh chấp gần như không đổi: AD1 quyết định ai kịp ngay lúc bóng rời chân (từ vị trí, tốc độ, độ trễ đọc bóng), không dựa vào vị trí cuối khung. Muốn tăng tranh chấp (mục tiêu AD15: 25–40 %) phải chỉnh tham số AD1 (phản xạ 0,5 s, chạy 70 % tốc độ tối đa). Số bàn tăng có lẽ vì người tấn công cũng chạy hết thời gian bóng bay (chạy vào vòng cấm khi bóng tạt bay tới).

### 25.24 Đội hình lúc giao bóng: không lùi vào vòng cấm

> Đặc tả viết trước khi code (2026-12-17). Lỗi thấy trên UI: lúc bắt đầu trận, đầu hiệp 2 và sau bàn thắng, cầu thủ đứng quá sâu, hậu vệ còn đứng trong vòng cấm nhà. Đo 12 trận: trung vệ cách khung thành nhà khoảng 11 m, hậu vệ biên 12 m, tiền vệ trung tâm 20 m, tiền đạo đội không giao bóng 36 m; mỗi đội có trung bình 2,5 cầu thủ không phải thủ môn đứng trong vòng cấm nhà lúc giao bóng. Nguyên nhân: vị trí giao bóng lấy đội hình trải cả sân rồi ép vào nửa sân nhà theo tỉ lệ 0,43 tính từ vạch giữa sân, nên hàng thủ bị dồn sát khung thành.

| Mã | Luật |
|---|---|
| K1 | **Thủ môn** đứng cách vạch khung thành khoảng 5 m |
| K2 | **Hàng thủ** (trung vệ, hậu vệ biên) đứng ở độ cao của hàng phòng ngự theo chiến thuật: 26 m + 12 m × mức dâng hàng thủ (`defensiveLine` 0–1). Mặc định (0,5) khoảng 32 m; hàng thủ thấp khoảng 28 m; dâng cao tới 38 m |
| K3 | Các tuyến trên xếp theo thứ tự đội hình, trải đều từ hàng thủ tới **ngay sau vạch giữa sân** (~47 m): tiền vệ trung tâm khoảng 38–40 m, tiền vệ cánh / tiền đạo cánh khoảng 44–46 m, tiền đạo ~47 m. Vị trí ngang giữ như đội hình |
| K4 | Không ai trừ thủ môn đứng trong vòng cấm nhà lúc giao bóng (sàn 18 m kể cả với đội hình tự sắp xếp rất lùi); không ai sang nửa sân đối phương |
| K5 | Hai người giao bóng vẫn đứng ở vòng tròn giữa sân như cũ |
| K6 | Sau tiếng còi, mỗi cầu thủ chạy về mục tiêu chiến thuật của mình như khi đang chơi (25.10, 26.x): đội nhận bóng giữ hàng thủ ở độ cao chiến thuật; đội giao bóng lùi hàng thủ dần theo khoảng cách hỗ trợ phía sau bóng (luật rest-defence hiện có) |

Áp dụng giống nhau cho đầu trận, đầu hiệp 2 và giao bóng lại sau bàn thắng.

**Hàng thủ khi đội mình đang cầm bóng (rest-defence).** Đo 16 trận (đội đang cầm bóng, trung vị, mét tính từ khung thành nhà): bóng ở 1/3 sân nhà → trung vệ 14 m; bóng ở giữa sân phần sân nhà → 18 m; giữa sân phần sân đối phương → 21 m; 1/3 cuối → 30 m. Khi bóng ở giữa sân vẫn có 0,3–0,8 cầu thủ đứng trong vòng cấm nhà mỗi khung. Nguyên nhân: hàng thủ giữ cách bóng cố định 25–33 đv (≈ 26–35 m), lại không được sâu hơn vị trí trong đội hình (trung vệ ở 17 đv ≈ 18 m), và người kèm / người bọc lót còn lùi thêm 3–3,5 đv.

| Mã | Luật |
|---|---|
| K7 | **Độ cao hàng thủ đi theo bóng và chiến thuật:** độ cao (m) ≈ 0,65 × độ cao của bóng + (−1 m + 12 m × mức dâng hàng thủ). Bóng ở vạch giữa sân: hàng thủ mặc định ~36 m, thấp ~32 m, dâng cao ~42 m (thực tế đứng thấp hơn mục tiêu vài mét vì người kèm / bọc lót lùi thêm và phải chạy theo bóng). Bóng ở 1/3 cuối: hàng thủ lên gần hoặc qua vạch giữa sân. Bóng ở 1/3 sân nhà: được lùi theo |
| K8 | Luôn đứng **sau bóng ít nhất ~10 m** (vừa giành lại bóng: ~14 m), không vượt mức trần cũ (50–60 đv tính từ khung thành nhà) |
| K9 | **Không đứng trong vòng cấm nhà khi bóng chưa vào 1/3 sân nhà**: người kèm / bọc lót lùi thêm cũng không sâu hơn 19 m |
| K10 | **An toàn phía sau theo tốc độ:** so tốc độ (0,6 × speed + 0,4 × acceleration) của tiền đạo nhanh nhất bên kia với trung vệ chậm nhất của mình. Tiền đạo nhanh hơn → hàng thủ lùi tối đa 4 m; trung vệ nhanh hơn → được dâng thêm tối đa 2 m. Đổi theo tỉ lệ chênh lệch, không có ngưỡng bật/tắt |
| K11 | Vừa giành lại bóng (chuyển trạng thái) hàng thủ theo bóng thận trọng hơn: thấp hơn mức K7 khoảng 6 m |
| K12 | Người trong hàng thủ dự phòng **giữ vạch**, không nhận lệnh "huỷ pha chạy / lùi về nhận bóng" của bộ lập lịch chạy chỗ. Trước đây 20–37 % số khung trung vệ ở trạng thái đó, bị hãm mọi bước dâng lên nên đứng thấp hơn vạch cần giữ 4–7 m |

**Mục tiêu (đang cầm bóng, trung vị trung vệ):** bóng ở giữa sân phần sân nhà 28–36 m, phần sân đối phương 33–43 m, 1/3 cuối 42–55 m; cầu thủ ngoài thủ môn trong vòng cấm nhà ≤ 0,05 mỗi khung khi bóng chưa vào 1/3 sân nhà; cú sút và bàn thua từ phản công nhanh (trong 12 khung sau khi đối phương giành bóng) mỗi 100 lượt cầm bóng không tăng rõ rệt.

**Kết quả (2026-12-17, 2 × 16 trận, cùng một bản code, chỉ khác K7–K12):**

| Đang cầm bóng, trung vị trung vệ | Trước | Sau | Mục tiêu |
|---|---|---|---|
| Bóng ở 1/3 sân nhà | 14–15 m | 17 m | được lùi |
| Bóng ở giữa sân, phần sân nhà | 19 m | 26 m 🟡 | 28–36 m |
| Bóng ở giữa sân, phần sân đối phương | 22 m | 32 m 🟡 | 33–43 m |
| Bóng ở 1/3 cuối | 30–31 m | 41 m 🟡 | 42–55 m |
| Cầu thủ ngoài thủ môn trong vòng cấm nhà mỗi khung, bóng ở giữa sân phần sân nhà / đối phương | 0,8 / 0,3 | 0,2 / 0,03 | ≤ 0,05 khi bóng chưa vào 1/3 sân nhà |
| Cú sút phản công nhanh của đối phương / 100 lượt cầm bóng | 7,6 | 5,9 ✅ | không tăng |
| Bàn thua phản công nhanh / 100 lượt cầm bóng | 0,8 | 0,75 ✅ | không tăng |

Trung vệ đứng thấp hơn vạch cần giữ khoảng 3–5 m vì phải chạy theo bóng và vì người kèm / bọc lót lùi thêm.

**Mục tiêu (đo trong khung giao bóng):** trung vệ 28–36 m, hậu vệ biên 28–38 m, tiền vệ trung tâm 36–44 m, tiền đạo 44–48 m; không cầu thủ ngoài thủ môn nào trong vòng cấm nhà; hàng thủ khi đang chơi (bóng ở 1/3 giữa sân) không đổi quá 2 m so với trước.

### 25.25 Nhận bóng: chạm bóng đầu tiên có hướng, không đứng chết

> Đặc tả viết trước khi code (2026-12-17). Lỗi thấy trên UI: chuyền xong, lúc cầu thủ nhận bóng thì "cả trận khựng lại một nhịp". Đo 10 trận (1316 đường chuyền tới chân):
> - Engine không làm cả đội dừng: tốc độ trung vị cả đội 2,4 m/s ở khung chuyền, 2,9 m/s ở khung nhận.
> - Thời gian tính của server cho khung nhận bóng chỉ khoảng 0,5 ms, nên không phải do server chậm.
> - **Người nhận** gần như đứng im ở khung nhận bóng (0,8 m/s, so với 3,1 m/s lúc bóng đang tới), và bóng nằm yên dưới chân anh ta suốt khung đó (400 ms, cộng phần đệm trên web khoảng 120 ms). Mắt người xem đi theo bóng nên thấy như cả trận dừng.
>
> Nguyên nhân: khung nhận bóng đặt bóng đúng chỗ bóng tới và cho người nhận "chạy tới bóng"; bóng đã ở sát chân nên anh ta đứng lại.

| Mã | Luật |
|---|---|
| F1 | **Chạm bóng có hướng:** người nhận đỡ bóng về phía sẽ chơi tiếp; bóng đi thêm 0,6–2,2 m và người nhận chạy theo bóng trong khung nhận, không đứng chết |
| F2 | **Hướng chạm** là tổng có trọng số của: hướng bóng đang tới (đà bóng), hướng tấn công, hướng người nhận đang chạy, và hướng tránh xa đối thủ gần nhất (đối thủ càng gần thì trọng số càng nặng) |
| F3 | **Độ dài chạm:** còn khoảng trống (đối thủ gần nhất cách ≥ 9 m) thì chạm dài, tới khoảng 2,2 m; bị áp sát (≤ 2,5 m) thì chạm ngắn, khoảng 0,6 m, để giữ bóng |
| F4 | **Tỉ lệ, theo chỉ số:** chạm có hướng là việc dễ, ai cũng làm được phần lớn (72–95 %, tăng theo kỹ thuật giữ bóng và khoảng trống). Kỹ thuật giữ bóng (dribbling, balance, lowPass) và áp lực quyết định độ chuẩn: hướng lệch ±8°, cộng thêm tới ±30° khi kỹ thuật kém và bị áp sát; độ dài dao động ±15 %. Phần còn lại là chặn bóng chết tại chân (bóng đi khoảng 0,25 m). Bóng chạm quá đà (P10) giữ nguyên như cũ |
| F5 | Không áp dụng cho thủ môn, bóng có tranh chấp (B8), bóng bổng có tranh chấp trên không (25.21) và cú chơi ngay một chạm (S4, EE3, chạm một) |
| F6 | Bóng chạm không ra ngoài sân: luôn cách đường biên ít nhất 3 đơn vị |

**Mục tiêu** (khung nhận bóng ngay sau đường chuyền tới chân):
- Tốc độ trung vị của người nhận ≥ 2 m/s (trước 0,8).
- Quãng bóng đi trung vị trong khung ≥ 0,8 m (trước gần 0).
- Tỉ lệ mất bóng ở khung kế tiếp không tăng quá 1 điểm %.
- Tốc độ cả đội không đổi.

**Cách làm:** người nhận nhắm tới điểm vượt qua quả bóng đã chạm (tối đa 3 đv theo hướng chạm), nên không phải phanh khi tới gần bóng. Trước đây cầu thủ giảm tốc trong vòng 6,2 đv quanh điểm đích.

**Kết quả** (12 trận, ✅):

| Chỉ số ở khung nhận bóng | Trước | Sau |
|---|---|---|
| Tốc độ người nhận | 0,80 m/s | 1,98 m/s |
| Quãng bóng đi (trung vị) | 0,84 m | 1,27 m |
| Mất bóng ở khung kế | 8,0 % | 8,4 % |

Tốc độ cả đội không đổi; người nhận vẫn cách bóng khoảng 0,6 m ở cuối khung.

### 25.26 Tiền đạo giữ tuyến việt vị; hồ sơ riêng của Loki

> Đặc tả viết trước khi code (2026-12-17). Lỗi thấy trên UI: Loki cắm đầu chạy thẳng lên dù đã việt vị. Đo 12 trận (khung đội nhà cầm bóng, Loki không có bóng): Loki đứng ở vị trí việt vị 22 % số khung, một nửa trong số đó vẫn đang lao lên; tiền đạo thường cùng vị trí 16 %; tiền đạo / cánh khác ~3 %. Cùng chỉ số mà dùng hồ sơ mặc định vẫn 23 %: lỗi không nằm ở hồ sơ Loki mà ở luật chạy chỗ, tốc độ 99 chỉ làm nặng thêm.
>
> **Nguyên nhân:** chỉ mục tiêu di chuyển "chiến thuật chung" được kiểm tra việt vị. Mục tiêu đến từ ý định chạy chỗ của AI (chạy vào vòng cấm, chạy vòng, chạy sau lưng) và từ lịch chạy (run timing) được dùng nguyên, không kiểm tra; kiểu "chạy vòng" (CurveRun) còn đặt đích sau tuyến việt vị và không bị loại khi dự đoán việt vị. Khi người cầm bóng chưa chuyền, tiền đạo cứ chạy hết đà qua tuyến, tới khi "việt vị kéo dài" mới quay về.

**Việt vị (V1–V5):**

| Mã | Luật |
|---|---|
| V1 | **Không kiểu chạy nào bỏ qua việt vị.** Mọi mục tiêu chạy của cầu thủ tấn công không có bóng (ý định chạy chỗ, lịch chạy, chiến thuật chung) đều qua cùng một bước kiểm tra tuyến việt vị. Ngoại lệ duy nhất: người đang được chuyền tới (đường chuyền đã đi khi anh ta còn đúng vị trí) |
| V2 | **Đọc tuyến là một xác suất.** Mỗi nhịp (~3 khung) cầu thủ "đọc đúng tuyến" với xác suất 62 % + 30 % × nhận thức tấn công (attackAwareness, dự phòng từ vision và balance) − 14 % × độ hăng (tốc độ cao, riskTaking), giới hạn 50–96 %. Đọc đúng: giữ trên tuyến (chạy dọc tuyến, chạy vòng song song) hoặc quay về nếu đã lố |
| V3 | **Đọc sai thì lố một chút, không chạy hết đà.** Nhịp đọc sai: chỉ được vượt tuyến 1,2–2,8 đv (≈ 1–3 m, nhiều hơn khi hăng), không chạy tới đích sâu; nếu đã ở vị trí việt vị thì đứng lại, không lao tiếp |
| V4 | Chuyền tới đúng lúc (người cầm bóng ra chân khi anh ta còn đúng vị trí) thì chạy vượt tuyến là hợp lệ; tốc độ cao là lợi thế ở khoảnh khắc này, không phải lý do để đứng sẵn sau lưng hậu vệ |
| V5 | **Mục tiêu:** tiền đạo ở vị trí việt vị ≤ 8 % số khung đội nhà cầm bóng (Loki ≤ 8 %), không còn cảnh vừa việt vị vừa lao lên (< 30 % số khung việt vị); số lần bắt việt vị mỗi trận không tăng quá 1 |

**Hồ sơ Loki (L1–L5)** — xu hướng, không phải luật cứng; chất lượng thực hiện vẫn theo chỉ số:

| Mã | Luật |
|---|---|
| L1 | Xu hướng sút (`shootBias`) đi thẳng vào điểm chọn hành động của AI (trước đây chỉ vào chiến thuật dự phòng, bị chiến thuật đội ghi đè nên không có tác dụng): điểm sút + (shootBias − 1) × 18, chỉ áp đủ với cú sút có xG từ 0,06 trở lên (cú sút vô vọng gần như không được đẩy lên). Cộng **sau** trần mềm của điểm (hầu hết cú sút đã vượt trần 85, cộng trước trần thì bị nén còn ~¼) |
| L2 | Xu hướng mới `comboBias`: đường chuyền phối hợp (bật tường 1-2, trả bóng theo kế hoạch 1-2, đường chuyền trong một pha phối hợp đang chạy) + (comboBias − 1) × 20 điểm sau trần mềm, và không bị trừ bởi passBias thấp |
| L3 | Xu hướng mới `assistBias`: phần điểm "tạo cơ hội cho đồng đội sút" của đường chuyền (trừ đường chuyền phối hợp, vì bóng quay lại mình) nhân assistBias (< 1 là thích tự dứt điểm hơn) |
| L4 | Loki: shootBias 1,42, comboBias 1,5, assistBias 0,6, passBias 0,54 (chuyền thường vẫn ít) |
| L5 | **Mục tiêu** (so với cùng chỉ số, hồ sơ mặc định): số cú sút tăng ≥ 15 %; tỉ lệ đường chuyền bật tường ≥ 2 lần; tỉ lệ đường chuyền dẫn tới đồng đội sút không cao hơn hồ sơ mặc định. Việc đồng đội có trả bóng lại hay không là lựa chọn của người nhận, nên không đặt làm mục tiêu của Loki |

**Kết quả** (12 trận, Loki là một tiền đạo được gắn chỉ số và hồ sơ Loki; "trước" là mã cũ):

| Chỉ số | Trước (hồ sơ Loki) | Sau, hồ sơ mặc định cùng chỉ số | Sau, hồ sơ Loki |
|---|---|---|---|
| Đứng ở vị trí việt vị (khung đội nhà cầm bóng) | 22,0 % | 7,2 % | 7,7–8,2 % ✅ |
| Đang lao lên trong số khung việt vị | 50 % | 26 % | 18–21 % ✅ |
| Tiền đạo / cánh khác ở vị trí việt vị | 2,6 % | 1,5 % | 1,3 % |
| Cú sút mỗi trận | 4,67 | 3,58 | 4,75 (+33 %) ✅ |
| Cú sút mỗi lần chạm bóng | 0,452 | 0,374 | 0,422 (+13 %, gần mục tiêu; dao động giữa các lần đo ±0,03) |
| Đường chuyền bật tường 1-2 | 10 % | 4 % | 16 % (×4) ✅ |
| Đường chuyền dẫn tới đồng đội sút | 4 % | 4 % | 4 % ✅ |

Trước đây hồ sơ Loki còn sút **ít** hơn hồ sơ mặc định (0,452 so với 0,512 mỗi lần chạm bóng) vì xu hướng sút không tới AI; nay ngược lại.

### 25.27 Nhận thức tấn công và nhận thức phòng ngự

> Đặc tả viết trước khi code (2026-12-17). Yêu cầu: thêm hai chỉ số "nhận thức tấn công" (`attackAwareness`) và "nhận thức phòng ngự" (`defenseAwareness`), ảnh hưởng quyết định không bóng: khi tấn công là chạy chỗ, khi phòng ngự là kèm ai, bọc lót hay tắc. Trước đây thẻ cầu thủ có hai dòng này nhưng chỉ là trung bình (finish + vision)/2 và tackle, engine không dùng.

**Chỉ số** (0–100, cột `attack_awareness`, `defense_awareness`, cho phép trống như 5.0):
- Khi trống: attack = vision·0.45 + finish·0.25 + dribbling·0.15 + acceleration·0.15; defense = tackle·0.55 + vision·0.25 + balance·0.2.
- Bonus: `bonusAttack` cộng vào attackAwareness, `bonusDefense` vào defenseAwareness.
- **Loki và Isagi Yoichi: attackAwareness 99**, cao nhất; mọi cầu thủ khác tối đa 97 (migration 1787577600000, dữ liệu seed).

**Tấn công (AA1–AA4)** — nhận thức chỉ đổi xác suất và độ chính xác, không bật / tắt hành vi:

| Mã | Luật |
|---|---|
| AA1 | **Thời điểm chạy:** chất lượng chạy chỗ của AI (anticipation 60 % và offTheBall 40 % từ attackAwareness) quyết định độ sai lúc xuất phát (chạy sớm), rủi ro việt vị dự đoán và khả năng chạy lố lúc người cầm bóng ra chân. Đọc tuyến việt vị V2 (25.26) dùng cùng chỉ số |
| AA2 | **Đọc khoảng trống:** mỗi phương án chạy được nhìn qua "mắt" của cầu thủ: khoảng trống và đường chuyền tới điểm đó có sai số ngẫu nhiên tối đa ±0,3 × (1 − nhận thức). Nhận thức 95 gần như luôn chọn đúng chỗ trống; 60 thì đôi khi chạy vào chỗ đã có người. Chỗ trống rõ ràng (hơn hẳn) thì ai cũng chọn đúng |
| AA3 | **Chạy chỗ sau khi chuyền** (26.10 PM1): độ chính xác chọn góc mới = 60 % attackAwareness + 40 % vision |
| AA4 | **Mục tiêu:** tỉ lệ khung đứng việt vị giảm khi nhận thức tăng (nhóm cao thấp hơn nhóm thấp rõ rệt); số lần thổi việt vị mỗi trận không tăng |
| AA5 | **Lỡ đứng việt vị thì quay về:** khi bóng quay ngược hay hàng thủ dâng làm anh ta ở vị trí việt vị, điểm của "quay về đúng vị trí" cộng thêm (nhận thức − 0,5) × 80, điểm "đứng chờ" trừ một nửa mức đó. Người nhận thức cao quay về ngay; người thấp chần chừ một hai nhịp (vẫn có giới hạn "việt vị kéo dài" cũ) |

**Kết quả đo (2026-12-17, cùng 12 trận, mọi cầu thủ nhận thức 55 so với 95, mọi chỉ số khác giữ nguyên):**

| | Nhận thức 55 | Nhận thức 95 |
|---|---|---|
| Tiền đạo đứng việt vị khi đồng đội cầm bóng (% khung) | 6,5 % | 5,6 % (−15 %) |
| Số lần thổi việt vị mỗi trận (mẫu nhỏ, dao động ±0,3) | 1,7 | 1,9 |
| Hàng thủ kèm đúng người nguy hiểm nhất | 57,1 % | 62,2 % |
| Lần không thấy pha chạy chỗ mỗi trận (DA3) | 6,9 | 3,1 |
| Việt vị của đối phương mỗi trận (hàng thủ giữ tuyến tốt hơn) | 1,75 | 0,92 |

**Phòng ngự (DA1–DA5):**

| Mã | Luật |
|---|---|
| DA1 | **Chỉ số AI phòng ngự** lấy từ defenseAwareness: awareness = defenseAwareness·0.7 + vision·0.15 + workRate·0.15; positioning = defenseAwareness·0.5 + tackle·0.2 + stamina·0.12 + workRate·0.18; marking = tackle·0.42 + defenseAwareness·0.3 + balance·0.16 + workRate·0.12. Chúng quyết định ai được giao kèm, điểm bám người chạy, bọc lót, cắt bóng, độ nhiễu quyết định và sai số vị trí |
| DA2 | **Kèm ai:** hàng thủ đọc mức nguy hiểm của từng cầu thủ tấn công với sai số ±0,3 × (1 − nhận thức trung bình của những người phòng ngự). Người được kèm trước là người hàng thủ *thấy* nguy hiểm nhất. Hàng thủ nhận thức cao gần như luôn kèm đúng người nguy hiểm nhất trước; thấp thì đôi khi kèm nhầm người, để trống người nguy hiểm nhất khi thiếu người. Chênh lệch rõ ràng thì ai cũng đọc đúng |
| DA3 | **Thấy pha chạy chỗ (cả chạy sau lưng):** người được giao bám một pha chạy nhận ra nó với xác suất 55 % + 40 % × nhận thức, +20 % nếu người chạy ở trước mặt anh ta (dễ thấy), tối đa 98 %. Không nhận ra thì nhịp đó vẫn giữ vị trí trong hàng (phản ứng chậm một nhịp), nhịp sau đọc lại |
| DA4 | **Tắc, xoạc hay lùi lại** dùng cùng chỉ số (25.22 TF9) |
| DA5 | **Mục tiêu:** tỉ lệ người nguy hiểm nhất được kèm / bám ở nhóm hàng thủ nhận thức cao hơn nhóm thấp; số bàn mỗi trận không đổi quá ±10 % |

### 25.28 Tốc độ khi dẫn bóng

> Đặc tả viết trước khi code (2026-12-17). Lỗi thấy trên UI: tốc độ chạy bình thường và khi cầm bóng chênh nhau quá lớn. Đo 8 trận: người dẫn bóng chạy nhanh nhất ~4,8 m/s (p97), người chạy không bóng ~6,5 m/s, tức chỉ ~73 %. Nguyên nhân: lớp di chuyển xếp người dẫn bóng vào tốc độ "chạy bộ" rồi nhân thêm 0,88 (còn 66 % tốc độ nước rút), trong khi AI khi quyết định dẫn bóng lại tính người dẫn bóng chạy được 80–92 % tốc độ (CARRY_CHASE_BALANCE). Hai lớp lệch nhau.

| Mã | Luật |
|---|---|
| CS1 | Dẫn bóng (trạng thái DRIBBLE) chạy theo tốc độ nước rút nhân **(0,80 + 0,12 × rê bóng/100)**: người rê bóng kém ~80 %, người giỏi ~92 % tốc độ chạy không bóng của chính mình, giống hệt điều AI đã giả định khi chọn dẫn bóng |
| CS2 | Tốc độ, thể lực vẫn nhân như khi chạy không bóng; bị ép sát thì AI chọn điểm dẫn ngắn nên tự chậm lại (tới gần điểm đích là giảm tốc) |
| CS3 | Các trạng thái cầm bóng khác (đứng giữ bóng, che bóng, giao bóng) giữ như cũ |

**Mục tiêu:** mỗi cầu thủ dẫn bóng ở 80–92 % tốc độ không bóng của chính mình; khoảng cách với người chạy không bóng nhỏ lại rõ rệt.

**Cập nhật 2026-12-22 (25.41):** tốc độ chạy không bóng cao nhất nay là dáng chạy nhanh (80 % nước rút, 25.36 MS2), nên phần rê bóng CS1 nhân vào dáng chạy nhanh; CS2 (thể lực nhân thẳng, phanh khi tới gần điểm đích) chỉ còn áp dụng cho người cầm bóng không có lệnh đưa bóng đi (CB5).

**Kết quả (8 trận):** người dẫn bóng trung vị 3,7 → 5,0 m/s, p97 4,8 → 6,5 m/s; người chạy không bóng p97 6,8 m/s (tỉ lệ p97 73 % → 95 %, cao hơn tỉ lệ từng người vì nhóm không bóng gồm cả người đang giảm tốc khi tới điểm đích).

### 25.29 Cân chỉnh cú sút: sút xa nhiều hơn, trúng đích như thực tế

> Đặc tả viết trước khi chỉnh (2026-12-17). Batch 200 trận sau các thay đổi ở 25.19–25.28: mỗi đội chỉ 4,6 cú sút, trúng đích 0,56 (thực tế 0,30–0,45), bàn / cú sút 0,19 (thực tế ~0,11), cứu thua / trúng đích 0,64 (thực tế ~0,70). Đo 30 trận theo cự ly: cú sút AI chọn trúng đích 0,61 ở cả 12–18 m và 18–24 m (thực tế ~0,45 và ~0,35); sút xa > 24 m chỉ 18 % số cú sút (thực tế ~35 %) vì cú sút có xG < 0,025 bị loại thẳng. Khả năng vào của cú sút AI chọn đã khớp xG (neo theo xG, C5).

| Mã | Luật |
|---|---|
| SC1 | **Dám sút xa khi không có gì tốt hơn:** cú sút có xG ≥ 0,008 là một lựa chọn hợp lệ (trước 0,025), nhưng dưới 0,025 là cú sút "liều": bị trừ tới 15 điểm (đủ 15 ở xG 0,008, không trừ ở 0,025), nên chỉ thắng khi chuyền và dẫn bóng đều kém. Sút ngoài tầm sút của vị trí bị trừ 2 điểm mỗi mét (trước 3), nên người sút xa tốt (tầm sút theo kickingPower, longShot) sút xa nhiều hơn người khác |
| SC2 | **Không tăng sai số hướng sút** (đã thử 0,10 → 0,15 đơn vị mỗi mét: không đổi tỉ lệ trúng đích đo được). Lý do: sai số đối xứng quanh điểm nhắm vốn nằm trong khung, khung trong game rộng 11,6 m (thật 7,32 m), nên dù sai số lớn vẫn khoảng nửa số cú sút vào khung. Muốn trúng đích ~0,40 phải thêm mô hình **vọt xà** theo độ cao (cú sút căng / xa / bị ép bay quá xà), và khi đó cần thêm số cú sút chất lượng thấp để bàn / trúng đích không vượt ~0,33 |
| SC3 | Chỉ số vẫn quyết định độ chuẩn: dứt điểm, độ bình tĩnh, áp lực, chân thuận, chạy đà… giữ nguyên trong bán kính sai số |

**Mục tiêu (trận 5 phút):** cú sút / đội tăng; sút xa nhiều hơn; trúng đích và bàn / cú sút giảm về phía thực tế; bàn / trận không giảm ngoài mức dao động.

**Kết quả (batch 200 trận, cùng bản mã):**

| Chỉ số | Không SC1 | SC1 không trừ "liều" | SC1 (áp dụng) |
|---|---|---|---|
| Bàn / trận | 1,73 | 1,60 | 1,665 |
| Cú sút / đội | 4,58 | 4,92 | 4,78 |
| Trúng đích | 0,542 | 0,501 | 0,515 |
| Bàn / cú sút | 0,189 | 0,163 | 0,174 |
| Tỉ lệ hoà | 0,35 | 0,40 | 0,37 |

Số bàn giảm 0,065 nằm trong dao động (sai số chuẩn ~0,09 với 200 trận). Giới hạn lớn nhất còn lại là **số lần đưa bóng vào vùng sút** (~13 quyết định có bóng gần / trong vòng cấm mỗi trận): đó là việc của phễu tấn công, không phải của cú sút.

### 25.30 Phễu tấn công: chạy vào vòng cấm và chọc khe

> Đặc tả viết trước khi code (2026-12-17). Đo 20 trận (5 phút), theo **lượt cầm bóng**: 23 lượt mỗi đội; 51 % vào 1/3 cuối (thực tế 40–50 %), chỉ 9 % có người cầm bóng trong vòng cấm (thực tế 15–20 %), 18 % có cú sút (thực tế 10–12 %: tính theo lượt, đội đã sút nhiều hơn ngoài đời). Ở 1/3 cuối: đường chuyền 21 % lên / 31 % ngang / 49 % về, **chọc khe 0 %**; khi bóng ở biên chỉ 0,09 đồng đội trong vòng cấm.
>
> Ghi log phương án của AI ở 1/3 cuối: AI **không thiếu ý chí** mà **thiếu phương án**. Tạt bóng chỉ có ở 41 % tình huống ở biên (có thì chọn 75 %), chọc khe chỉ có ở 3–8 % (có thì chọn 75 % ở trung lộ). Nguyên nhân: trạng thái chạy của người tấn công ở 1/3 cuối là **"bỏ chạy" 47 %**, "chờ ở tuyến" 31 %, "chạy ra sau" chỉ 1 %; hệ thống chạy chỗ coi là "không chuyền được" khi đường chuyền **sệt tới chỗ anh ta đang đứng** bị chặn, trong khi quả tạt bay bổng qua đầu và đường chọc khe đi vào khoảng trống phía sau.

| Mã | Luật |
|---|---|
| FN1 | **Tạt bóng bay qua đầu:** người cầm bóng ở vị trí tạt (lệch tâm ≥ 18 đơn vị, trong tầm tấn công vòng cấm) và người chạy đã có điểm trong vòng cấm: đường bóng sệt bị chặn không làm người chạy bỏ chạy; chất lượng đường bóng tới điểm trong vòng cấm được tính tối thiểu 0,55 (phần còn lại do tranh chấp trên không 25.21 quyết định) |
| FN2 | **Đường chọc khe là tín hiệu chạy:** người đứng chờ ngang tuyến (không việt vị, phía sau còn ≥ 9 đơn vị khoảng trống) đi ngay khi bóng được chọc vào sau lưng hàng thủ. Người chuyền chỉ có phương án này khi người chạy **đọc kịp**: xác suất 0,20 + 0,40 × nhận thức tấn công + 0,30 × tầm nhìn người chuyền (giới hạn 0,25–0,92) |
| FN2b | **Chuyền vào khoảng trống:** với người được phép chạy sâu, "chuyền được hay không" xét cả đường bóng vào khoảng trống sau tuyến (làn chạy của anh ta), không chỉ đường bóng tới chỗ anh ta đứng |
| FN3 | Mọi thứ khác giữ nguyên: độ chính xác, cắt bóng, việt vị, tranh chấp, quyết định sút đều theo mô hình sẵn có |
| FN4 | **Giãn cách điểm chạy:** khi hai ý định chạy trùng chỗ (dưới 9,5 đơn vị), người ưu tiên thấp thử lần lượt các điểm lệch dần sang hai bên **tính từ điểm mong muốn**. Trước đây mỗi lần thử lệch từ điểm vừa thử, nên lắc qua lại và có lúc bỏ cuộc trong khi vẫn trùng (lộ ra khi đường chọc khe làm người chuyền chạy chỗ trùng với người thứ ba) |

**Mục tiêu:** chọc khe và tạt có người nhận nhiều hơn; người cầm bóng vào vòng cấm nhiều hơn; cú sút và bàn mỗi trận tăng; tỉ lệ chuyền thành công vẫn 0,75–0,88; việt vị trong 1–5 mỗi trận.

**Kết quả (batch 200 trận, cùng bản mã hiện tại; "trước" = hoàn lại FN1–FN4):**

| Chỉ số | Trước | Sau |
|---|---|---|
| Cú sút / đội | 4,40 | 4,86 (+10 %) |
| Bàn / trận | 1,41 | 1,68 (+19 %) |
| Quyết định sút / trận | 7,5 | 8,2 |
| Quyết định có bóng trong vòng cấm / trận | 2,69 | 3,24 (+20 %) |
| Quyết định có bóng sát vòng cấm (16,5–25 m) | 9,69 | 10,58 |
| Trúng đích | 0,536 | 0,547 |
| Bàn / cú sút | 0,160 | 0,173 |
| Tỉ lệ chuyền thành công | 0,844 | 0,823 |
| Bị cắt bóng / trận | 28,6 | 32,7 |
| Việt vị / trận | 1,29 | 1,69 |
| Tỉ lệ hoà | 0,385 | 0,350 |

Đo giữa chừng (bản mã cũ hơn): FN1 + FN2 cho +12 % cú sút và bàn; FN2b thêm cơ hội ngon hơn (+0,12 bàn) nhưng không thêm cú sút. Ở 1/3 cuối, chọc khe từ 0 % lên 5 % số đường chuyền; khi có, AI chọn 75 %.

**Giới hạn còn lại — nhịp trận, không phải phễu:** 477 khung / trận, 54 lượt cầm bóng; thời gian trận: chuyền 35 %, nhận / dẫn bóng 33 %, bị cắt 11 %, tranh chấp 6 %, bóng chết ~10 %. Tính theo lượt, đội đã sút ~20 % (gấp đôi thực tế), nên muốn 7–9 cú sút / đội trong trận 5 phút phải có **thêm lượt cầm bóng** (khung ngắn hơn hoặc trận dài hơn), không thể chỉ mở phễu mà không làm tỉ lệ theo lượt phi thực tế.

### 25.31 Chọc khe, chọc khe bổng và bóng bổng dẫn người chạy

> Đặc tả viết trước khi code (2026-12-17). Người dùng: "chưa thấy chọc khe bổng và chọc khe quá ít; toàn là chuyền bổng thẳng vào vị trí cầu thủ đó đứng". Đo 20 trận: nhãn "chọc khe" có 27 lần / trận nhưng chỉ 30 % đường bóng rơi sau hậu vệ cuối (còn lại là chuyền dọc cho người đang chạy ở giữa sân, có cả "thủ môn chọc khe cho tiền vệ"); chuyền bổng (dài, đổi cánh, tạt) 25 lần / trận, chỉ dẫn trước người nhận ~3 m theo hướng lên dù bóng bay 1,5–2 s (AI tính thời gian bay theo tốc độ bóng sệt và chỉ lấy 80 % vận tốc người nhận); **bóng bổng qua đầu hàng thủ ("lob") 0,2 lần / trận** vì AI không có kiểu chuyền này (chỉ skill Eagle Eye dùng). Engine, mô hình bóng bổng (25.21, 25.23) và web đều đã hiểu "lob".

| Mã | Luật |
|---|---|
| TB1 | **Bóng bổng dẫn người chạy:** chuyền dài / đổi cánh cho người đang chạy nhắm vào chỗ anh ta sẽ tới khi bóng rơi: thời gian bay theo BF10 (không phải tốc độ bóng sệt), đủ vận tốc của anh ta (đang chạy chỗ thì theo đường chạy). Người chuyền đọc đúng một phần độ dẫn: 60 % + 40 % × tầm nhìn; sai số điểm rơi vẫn theo LP1. Người đứng yên thì nhận vào chân như cũ |
| TB2 | **Chọc khe bổng qua đầu hậu vệ ("lob"):** khi người chạy đang lao vào khoảng trống sau một hàng thủ (đang chạy ra sau, hoặc người chờ ở tuyến đọc kịp đường bóng — FN2), không việt vị, phía sau còn ≥ 9 đơn vị khoảng trống, khoảng cách chuyền ≥ 18 đơn vị, và **đường chọc khe sệt không có** (bị chặn) hoặc người chạy ở xa ≥ 28 đơn vị: người chuyền **có thể thấy và vẩy được** với xác suất 0,02 + 0,10 × tầm nhìn + 0,08 × chuyền bổng (giới hạn 0,04–0,30). Điểm rơi là khoảng trống sau tuyến của người chạy (thời gian bay BF10, không bị cắt dưới đất); quyết định bởi điểm rơi lệch (LP1), thủ môn / hậu vệ kịp tới (AD16) và tranh chấp (25.21) |
| TB2b | **Bóng dài sau lưng hàng thủ là lý do để chạy:** người chạy được phép chạy sâu, người cầm bóng tự do (bị ép ≤ 0,65, quay mặt lên) và ở xa ≥ 28 đơn vị: bóng sẽ đi bổng, nên làn bóng sệt bị chặn không làm người chạy bỏ chạy. Bị ép hay quay lưng thì không (nếu không người chạy chỉ đứng việt vị) |
| TB3 | AI định giá chọc khe bổng bằng chính các mô hình đó (không ưu tiên riêng), nên chỉ chọn khi đáng: thành công ngoài đời ~35–50 %, kém hẳn đường chuyền thường; bị trừ khi có nguy cơ việt vị như chọc khe sệt. Ước lượng điểm rơi (AD9) lấy vị trí hiện tại của người chạy và hậu vệ, không thấy hậu vệ quay người chạy về khi bóng đang bay, nên AI giữ 85 % ước lượng đó (căn theo đo: ước lượng 0,40–0,61 so với thực tế 0,38–0,55 ở hai tập tình huống); vẩy bóng khó cân lực nên có thêm sai số thực hiện, nhiều hơn khi bị ép. Sau khi giới hạn TB2b, đo lại: ước lượng 0,52 so với thực tế 0,37 ở mức 85 %, nên giữ **62 %** |
| TB4 | **Nhãn đúng với đường bóng:** "chọc khe" chỉ khi bóng đi vào khoảng trống sau hậu vệ cuối; chuyền dọc cho người đang chạy ở trước hàng thủ ghi "chuyền vào khoảng trống". "Lob" sau hàng thủ ghi "chọc khe bổng qua đầu hậu vệ", còn lại "chuyền bổng" |

**Mục tiêu:** chọc khe bổng xuất hiện vài lần mỗi trận (~2–3 % số đường chuyền), hoàn thành 35–50 %; bóng bổng dẫn vào khoảng trống phía trước nhiều hơn, rơi vào chân ít hơn; việt vị trong 1–5 / trận; tiền đạo không đứng việt vị nhiều hơn khi đồng đội cầm bóng; số lần đổi quyền kiểm soát / 100 đường chuyền không tăng quá 10 %.

**Kết quả (20 trận cùng hạt giống, trước / sau):**

| Chỉ số | Trước | Sau |
|---|---|---|
| Chọc khe bổng ("lob") / trận | 0,2 | 3,9 (2,4 % đường chuyền) |
| Chọc khe bổng: hoàn thành / rơi sau hậu vệ cuối / có cú sút trong 6 khung | — | 36 % / 81 % / 23 % |
| Bóng bổng khác: dẫn lên phía trước (trung vị) | 3,0 m | 4,0 m |
| Bóng bổng khác: rơi vào khoảng trống phía trước / vào chân | 56 % / 15 % | 60 % / 10 % |
| Chọc khe sệt / trận (rơi sau hậu vệ cuối) | 27,4 (30 %) | 27,5 (32 %) |
| Đổi quyền kiểm soát / 100 đường chuyền | 30,0 | 32,4 (+8 %) |
| Bóng sệt hoàn thành | 0,79 | 0,78 |

**Batch 200 trận (bản sao, cùng hạt giống), trước / sau:** bàn / trận 1,875 → 1,80; cú sút / đội 5,12 → 4,70; trúng đích 0,529 → 0,574; chuyền thành công 0,827 → 0,810; bị cắt bóng / trận 33,2 → 35,7; việt vị / trận 1,72 → 1,70; tỉ lệ hoà 0,38 → 0,305. Bóng qua đầu mất bóng ~45 % nên lượt cầm bóng kết thúc sớm hơn: −8 % cú sút; số bàn giảm 0,075 nằm trong dao động (sai số chuẩn ~0,09).

Đã thử và bỏ: vẩy bóng không giới hạn (29 lần / trận, AI ước lượng 0,61 mà thực tế 0,38); bóng dài sau lưng hàng thủ cho mọi người cầm bóng ở xa (tiền đạo đứng việt vị 12,8 % lúc đồng đội cầm bóng, trước < 10 %).

### 25.32 Áp sát người dẫn bóng: chạy chặn đường, không đuổi theo chỗ đang đứng

> Đặc tả viết trước khi code (2026-12-17). Lỗi thấy trên UI: hậu vệ áp sát tiền đạo đang dẫn bóng lại chạy ngang về chỗ tiền đạo **đang đứng**, thay vì chạy chéo để chặn đường anh ta sẽ đi. Đo 4 trận (pha tiền đạo chạy cắt ngang hướng của hậu vệ, cách 2,5–18 m): hướng chạy của người áp sát lệch p50 **29°** (p75 41°) so với điểm đánh chặn lý tưởng; **77 %** lao về gần chỗ hiện tại hơn là điểm đánh chặn; hết khung **80 %** vẫn ở phía sau tiền đạo (so với hướng chạy); chỉ 16 % áp sát được trong 2 m. Nguyên nhân: điểm đích của người áp sát (AI phòng ngự) là vị trí tiền đạo + vận tốc **ở khung trước** × 0,55 s. Tiền đạo vừa nhận bóng hay vừa đổi hướng thì vận tốc đó gần 0 hoặc sai hướng, và 0,55 s cố định quá ngắn so với thời gian chạy tới.

| Mã | Luật |
|---|---|
| PA1 | **Đọc hướng chạy:** người áp sát đọc hướng tiền đạo đang đẩy bóng (hướng bóng đi trong nhịp này, tức tư thế và lần chạm bóng), nếu không có thì dùng vận tốc của tiền đạo |
| PA2 | **Điểm chặn:** tìm thời điểm sớm nhất t (tối đa 1,2 s) mà người áp sát chạy kịp tới điểm tiền đạo sẽ có mặt: \|vị trí tiền đạo + hướng chạy × t − vị trí hậu vệ\| ≤ tốc độ hậu vệ × t (tốc độ theo chỉ số speed). Đích = điểm đó, lệch về phía khung thành nhà một đoạn ngắn (người áp sát chính 1,4, người thứ hai 3,2 đơn vị) để đứng **giữa tiền đạo và khung thành** |
| PA3 | **Ai cũng đoán, nhận thức phòng ngự quyết định độ chuẩn:** với nhận thức a (0–1, DA1), độ dẫn trước = t × (0,35 + 0,40a): không ai dồn hết vào điểm dự đoán, vì tiền đạo có thể đổi hướng (người giỏi chọn hướng giữa chỗ hiện tại và điểm chặn, nghiêng về điểm chặn). Sai số hướng chạy ±(1 − a) × 25°, sai số tốc độ ±(1 − a) × 30 % (ngẫu nhiên có seed theo nhịp và cầu thủ). Người nhận thức thấp vẫn chạy chặn đường, chỉ ngắn hơn và lệch hơn; không ai chạy vào chỗ hiện tại |
| PA4 | **Rất gần (≤ 2,5 đơn vị):** vào thẳng người cầm bóng |
| PA5 | **Pha tiếp cận để tắc (25.22):** điểm đứng chắn trước mặt tiền đạo dẫn trước theo cùng cách: độ dẫn = tốc độ chạy của tiền đạo (ít nhất 4 đơn vị/s khi anh ta đang đẩy bóng đi) × thời gian tới nơi × (0,35 + 0,40a), trong khoảng 2–6 đơn vị (trước đây cố định 2,2 đơn vị), rồi lùi thêm 1 đơn vị về phía khung thành nhà |
| PA6 | Thử bản đầu dẫn trước tối đa 2 s với tỉ lệ 0,55–1: người áp sát chạy vượt khi tiền đạo đổi hướng và bỏ trống (bàn / trận tăng mạnh trong mẫu 8 trận), nên hạ xuống như trên |

**Mục tiêu:** lệch so với điểm đánh chặn p50 ≤ 15°; hết khung vẫn ở phía sau tiền đạo ≤ 55 %; áp sát được trong 2 m nhiều hơn; số bàn / trận không đổi ngoài dao động.

**Kết quả (8 trận mỗi bên, cùng hạt giống; chỉ khác 25.32; pha tiền đạo dẫn bóng chạy cắt ngang hướng của người áp sát, cách 2,5–18 m):**

| Chỉ số | Trước | Sau |
|---|---|---|
| Lệch so với điểm đánh chặn lý tưởng (p50 / p75) | 26° / 40° | **12° / 22°** |
| Lao về gần chỗ tiền đạo đang đứng hơn là điểm chặn | 74 % | **9 %** |
| Hết khung vẫn ở phía sau tiền đạo (theo hướng chạy) | 78 % | 64 % |
| Áp sát được trong 2 m | 21 % | **32 %** |
| Giành được bóng trong 2 khung | 19 % | 24 % |
| Đứng trong hình nón 60° phía khung thành nhà ở cuối khung | 68 % | 60 % |

Chỉ số cuối giảm là đúng ý: với pha chạy ngang, chạy chéo chặn đường nghĩa là đứng trước mặt tiền đạo theo hướng chạy, không phải đứng thẳng giữa anh ta và khung thành; điểm chắn vẫn lệch 1–1,4 đơn vị về phía khung thành nhà (PA2, PA5). "Phía sau" chưa xuống 55 % vì nhiều pha người áp sát đã ở phía sau ngay từ đầu nhịp. Số bàn: mẫu 8 trận dao động quá lớn để kết luận (1,38 → 2,13), xem batch 200 trận.

### 25.33 Tiền đạo cánh: dẫn xuống đường biên ngang rồi tạt, hoặc dẫn vào trong

> Đặc tả viết trước khi code (2026-12-17). Người dùng: "RW / LW khi dẫn banh ở biên có các tình huống không biết chuyền hay sút nhưng banh bổng vào tay thủ môn". Đo 16 trận, các lần cầm bóng ở biên trong 1/3 cuối (~32 / trận): **bóng bổng rơi vào khu 5m50 (sâu ≤ 6 đơn vị) 2,5 lần / trận, thủ môn lấy 82 %**; nhìn từng pha thì điểm đích nằm gần như trên vạch vôi ((50–54, 4–5)), nhãn "thủ môn lao ra ôm bóng trước tiền đạo". Nguyên nhân: khi không có điểm tạt hợp lệ, AI rơi về "đoán vị trí người nhận" và người nhận đang lao về khung thành nên điểm đích bị đẩy sát vạch; AI cũng **không tính thủ môn** khi định giá bóng bổng (chỉ tính hậu vệ), trong khi engine cho thủ môn bắt bóng bổng (A6 / G4, tới 50 %) và lao ra quét khi tới trước (G5, 86 %). Ngoài ra người chạy cánh **hiếm khi xuống tới biên ngang** (0,56 lần / trận): tạt sớm từ > 20 đơn vị 5,7 lần / trận, tạt từ sát biên ngang 0,56, chuyền ngược (cut-back) 0,19.

| Mã | Luật |
|---|---|
| WG1 | **Không nhắm vào vùng của thủ môn:** bóng bổng (tạt, chuyền dài, đổi cánh, chọc khe bổng) trong chiều ngang vòng cấm được nhắm ở **cách vạch ≥ 7 đơn vị** — khoảng giữa thủ môn và hàng thủ, nơi người chạy tấn công được. Sai số điểm rơi (LP1) vẫn làm một số quả rơi gần hơn |
| WG2 | **AI tính thủ môn:** khả năng thủ môn lao ra bắt / đấm bóng bổng và quét bóng khi tới trước người nhận được tính bằng **chính công thức của engine** (A6 / G4 / G5, dùng chung một chỗ), nhân vào khả năng thành công của đường bóng. Thủ môn càng gần điểm rơi, càng ít người chen, càng dễ lấy |
| WG3 | **Còn khoảng trống thì dẫn tiếp xuống biên ngang:** người dẫn bóng ở biên, còn cách biên ngang > 14 đơn vị và hành lang biên phía trước trống (không ai trong ±7 đơn vị ngang phía trước), quả tạt sớm bị trừ điểm tới 14, nhiều hơn khi khoảng trống rộng và người dẫn bóng nhanh, rê tốt; người thích tạt sớm (crossBias > 1,05, hoặc có skill tạt) bị trừ ít hơn (40 %). Có người chặn phía trước thì không trừ: tạt hoặc dẫn vào trong (Q4 cắt vào chân thuận, skill Crescent) như cũ |
| WG4 | Từ sát biên ngang (≤ 12 đơn vị) có thêm chuyền ngược cho người ở rìa vòng cấm (cut-back, đã có), và tạt vào điểm người chạy sẽ tới (K8) |
| WG5 | **Bóng bổng được quyết định ở điểm rơi:** luật thủ môn lao ra quét (G5) so ai tới điểm rơi trước nhưng bỏ qua thời gian bóng bay, nên thủ môn đứng cách 5 đơn vị luôn "thắng" tiền đạo đang chạy vào dù bóng còn bay 1,5 s. Nay với bóng bổng: người nhận tới trước khi bóng rơi thì đó là tranh chấp (thủ môn vẫn có thể bắt bóng theo A6 và tranh chấp trên không 25.21), không còn là quét; bóng sệt và bóng tới trước người nhận giữ như cũ. AI tính cùng cách (WG2) |
| WG6 | **Không sút từ góc hẹp khi còn lựa chọn khác:** cú sút trong 20 m nhưng lệch ngang nhiều (tỉ lệ lệch ngang / chiều sâu từ 0,7, đủ ở 1,3) bị trừ tới 30 điểm **sau trần mềm của điểm** (điểm sút gần như luôn ở trên trần, trừ trước trần thì gần như không còn tác dụng), giảm dần khi xG còn khá (hết trừ ở xG 0,18 — góc vẫn ổn hoặc thủ môn đứng sai chỗ). Người dẫn bóng khi đó thường dẫn vào trong (Q4, chân thuận), tạt hoặc chuyền ngược |

**Mục tiêu:** bóng bổng rơi vào khu 5m50 và bị thủ môn lấy giảm mạnh; người chạy cánh xuống tới biên ngang nhiều hơn; chuyền ngược tăng; tỉ lệ người tấn công thắng bóng tạt tăng; số cú sút / bàn không giảm; đổi quyền kiểm soát không tăng quá 10 %.

**Kết quả (cùng bản mã, chỉ khác WG1–WG6; lối chơi biên 16 trận mỗi bên, tổng thể batch 200 trận):**

| Chỉ số | Trước | Sau |
|---|---|---|
| Bóng bổng từ biên bị thủ môn lấy | 28 % | 13,6 % |
| Người tấn công giữ được: tạt sớm / tạt giữa / tạt từ sát biên ngang | 36 / 30 / 44 % | 54 / 48 / 86 % |
| Quả tạt / trận | 4,4 | 3,8 |
| Dẫn vào trong (trong các lần cầm bóng ở biên 1/3 cuối) | 3 % | 5 % |
| Sút góc hẹp / trận (vào lưới) | 1,13 (6 %) | 1,25 (15 %) |
| Xuống tới biên ngang / trận; chuyền ngược / trận | 0,44; 0,13 | 0,38; 0,06 |
| Batch: bàn / trận; cú sút / đội | 2,02; 5,35 | 2,13; 5,54 |
| Batch: quyết định có bóng trong vòng cấm / trận | 2,90 | 3,38 |
| Batch: chuyền thành công; bị cắt bóng / trận; phạt góc / trận | 0,819; 33,8; 0,91 | 0,824; 32,9; 1,04 |

**Chưa đạt:** WG3 chưa làm người chạy cánh xuống tới biên ngang nhiều hơn (hành lang biên phía trước hiếm khi trống — hậu vệ biên đối phương thường đứng chặn trước), nên chuyền ngược vẫn hiếm. Việc tiếp theo nếu cần: cho người dẫn bóng tấn công khoảng trống **sau lưng** hậu vệ biên (làn ngoài) khi anh ta đứng lệch vào trong, thay vì chỉ trừ điểm quả tạt sớm. WG6 chỉ giảm nhẹ sút góc hẹp vì điểm sút gần như bão hoà (xG 0,05 đã ≈ 92 điểm); ~10 % số cú sút từ góc hẹp vẫn nằm trong mức thường gặp.

### 25.34 Triển khai sau khi đoạt bóng ở sân nhà, tiền vệ hỗ trợ tấn công biên

> Đặc tả viết trước khi code (2026-12-18, issue.md mục 1 và 6, plan.md Phase 26 nhóm A). Đo 12 trận:
> - **Đoạt bóng ở sân nhà** (~42 lần / trận, hai đội): ở khung đoạt bóng trung bình chỉ 0,71 tiền vệ trống trong 20 m, **49 %** lần không có ai; người gần nhất cách 14 m. Ngay khung đó các tiền vệ không có nhiệm vụ hỗ trợ nào (0,03 người / lần) vì nhiệm vụ chỉ được giao khi người cầm bóng ra quyết định, nên họ chạy theo điểm đội hình chung với nhãn "chạy thứ ba" (1,36 người / lần) — tức lao lên. Đường chuyền đầu tiên thường diễn ra ngay khung sau (54 %), khi tiền vệ đã chạy xa: 10,6 quả bóng dài / trận từ sân nhà (chọc khe 4,6, bóng dài 2,6, lob 2,3), 48 % trong số đó có tiền vệ trống gần đó, 35 % mất bóng. 30 % lượt cầm bóng có ít nhất một quả bóng dài; lên tới 1/3 cuối bằng phối hợp chỉ 22 %.
> - **Tấn công biên** (người cầm bóng ở biên phần sân đối phương, 87 % là tiền đạo cánh): chỉ **33 %** khung có CM trong 15 m, CM gần nhất cách 17,8 m. Connector có điểm đích cách người cầm bóng 13 m nhưng bản thân còn cách điểm đích 12,6 m (cách người cầm bóng 21,7 m) dù 93 % thời gian đã chạy nước rút: điểm đích nằm **sau** người cầm bóng 7 đơn vị và được tính theo chỗ anh ta đang đứng, trong khi anh ta đang dẫn bóng lên.

| Mã | Luật |
|---|---|
| BU1 | **Phản ứng ngay khi đoạt bóng:** ở khung đội mình vừa giành bóng, **connector** nhận nhiệm vụ ngay, không chờ quyết định đầu tiên của người cầm bóng. Anh ta kịp đọc tình huống với xác suất 0,55 + 0,4 × nhận thức tấn công (tối đa 0,95); chưa kịp thì nhịp đó vẫn chạy như cũ và nhận nhiệm vụ ở nhịp sau. Anchor và advanced **giữ đường chạy chuyển trạng thái** như cũ (bản thử cho cả ba người lùi lại làm tỉ lệ lên 1/3 cuối giảm 44 → 37 % vì không còn ai băng lên) |
| BU2 | **Điểm nhận gần:** connector tới túi trống gần bóng: điểm của nhiệm vụ được kéo về phía bóng còn 65 % khoảng cách (điểm phát động 26.3 cách ~19 m, sau bước tìm túi trống có thể tới 26 m — quá xa cho một đường chuyền ngắn ngay sau khi đoạt bóng), rồi mới tìm túi trống có đường chuyền thoáng, và luôn cách bóng ít nhất 12 đơn vị (≈ 10 m): sát hơn thì không còn là một đường chuyền có ích. Chạy nước rút nếu còn cách điểm đó hơn 10 m (như N20) |
| BU3 | **Bóng dài vẫn là một lựa chọn:** không cấm; AI tự so với các điểm nhận ngắn nay đã có mặt (luật 26.4 và chọc khe 25.31 giữ nguyên) |
| WS1 | **Cấu trúc theo điểm sắp tới:** khi **tiền đạo (W, ST, CAM) dẫn bóng / rê bóng ở biên** (điểm dẫn tới cách trục giữa ≥ 20 đơn vị), vị trí các tiền vệ có nhiệm vụ (anchor, connector, advanced) tính theo điểm anh ta sẽ tới cuối nhịp, như khi chuyền đã tính theo điểm người nhận (N20, N22). Các vai còn lại (giữ độ rộng, phòng ngự dự phòng, chạy vào vòng cấm) giữ cấu trúc của chỗ bóng hiện tại. Bản đầu áp cho mọi lần dẫn bóng của mọi người làm hậu vệ dẫn bóng mất điểm chuyền ở tuyến giữa (connector bị kéo sát 4–5 m) và chọc khe thẳng cho tiền đạo nhiều hơn |
| WS2 | **Connector của tiền đạo cánh:** khi tiền đạo cầm bóng ở biên (bóng cách trục giữa ≥ 24 đơn vị) ở phần sân đối phương, connector đứng ở hành lang trong cùng phía, cách ~10–14 m, ngang hoặc hơi sau bóng (không còn tụt sau 7 đơn vị) để có đường chuyền vào trong và bật tường; người tiền vệ thứ hai giữ thăng bằng như cũ |
| WS3 | Mọi điểm đứng vẫn qua bước tìm túi trống (findSupportPocket) và giãn cách đồng đội; xác suất / chỉ số như các luật khác |
| WS4 | **Connector chạy ngay (2026-12-29):** bóng của tiền đạo ở biên (cách trục giữa ≥ 20 đơn vị), connector còn xa điểm đứng: xác suất bắt đầu chạy nhanh mỗi khung = 0,75 + 0,1 × mức chịu khó + 0,15 × Q(nhận thức tấn công), tối đa 0,95 (`wideSupport` trong `getInvolvedPace`). Trước đó lúc tiền đạo cánh nhận bóng CM còn cách 20 m mà chỉ một nửa đang chạy nhanh, trong khi người cánh thường chỉ giữ bóng 2–3 khung |

**Mục tiêu:** đoạt bóng ở sân nhà: khung kế tiếp có ≥ 1 tiền vệ trống trong 20 m ở ≥ 65 % số lần; tỉ lệ lượt cầm bóng có bóng dài ≤ 24 %; lên 1/3 cuối bằng phối hợp ≥ 26 %, tổng lên 1/3 cuối không giảm. Tấn công biên: CM trong 15 m ≥ 50 % số khung, CM gần nhất ≤ 14 m, chuyền vào trong / bật tường tăng. Số bàn, chuyền thành công, đổi quyền kiểm soát không lệch quá ±10 %.

**Kết quả** (A = commit fdd206b, B = A + BU1–WS3; cùng 16 trận cho các chỉ số lối chơi, batch 200 trận cho chỉ số tổng):

| Chỉ số | A | B |
|---|---|---|
| Lượt cầm bóng (bắt đầu ở sân nhà) có bóng dài | 30 % | 27 % |
| Lên phần sân đối phương bằng phối hợp / bằng bóng dài | 44 % / 25 % | 46 % / 22 % |
| Lên 1/3 cuối bằng phối hợp / bằng bóng dài | 22 % / 22 % | 25 % / 18 % |
| Ở đường chuyền đầu tiên có ≥ 1 tiền vệ trống trong 20 m | 49 % | 43 % |
| Bóng ở biên: CM trong 15 m / CM ở hành lang trong cùng phía | 32 % / 37 % | 43 % / 51 % |
| Bóng ở biên: CM gần nhất | 18,5 m | 16,6 m |
| Bóng ở biên: tạt / trận; bật tường / trận | 1,69; 0,50 | 2,75; 0,56 |
| Hậu vệ chọc thẳng cho tiền đạo (kịch bản test, 10 seed × 80 khung) | 2 | 1 |
| Batch: bàn / trận; cú sút / đội | 2,22; 5,93 | 2,43; 6,06 |
| Batch: chuyền thành công; việt vị / trận; tỉ lệ hoà | 0,824; 1,53; 0,28 | 0,825; 1,52; 0,32 |
| Batch: quyết định có bóng trong vòng cấm / sát vòng cấm (mỗi trận) | 3,49 / 11,98 | 3,61 / 12,29 |

**Chưa đạt:** mục tiêu "≥ 65 % có tiền vệ trống ở đường chuyền đầu tiên" — BU chỉ chạy trong khung đoạt bóng (~0,4 s, chạy được 2–3 m) và tiền vệ tiến về phía bóng, nơi đông đối phương, nên số người "trống" không tăng; phần lớn đường chuyền đầu tiên diễn ra ngay khung sau. CM trong 15 m đạt 43 % (mục tiêu 50 %). Tỉ lệ có bóng dài giảm 3 điểm (mục tiêu ≤ 24 %). Muốn phối hợp thay hẳn bóng dài cần thêm mẫu phối hợp ở tuyến giữa sau đường chuyền ngắn đầu tiên (người thứ ba băng lên, 26.10).

**Đo lại (2026-12-29)**, cùng một cách đếm trên cả hai bản mã 18-12 để đối chiếu với số cũ; "bóng dài" = đường chuyền ≥ 28 m từ sân nhà:

| Chỉ số | 18-12 (A → B) | Trước WS4 / DR7 | Sau, seed 20261216 | Trước → sau, seed 20261217 | Mục tiêu |
|---|---|---|---|---|---|
| Lượt cầm bóng từ sân nhà có bóng dài | 29 → 28 % | 20 % | 20 % | 18 → 19 % | ≤ 24 %: **đạt** (nhờ 25.x / 28 / 30, không sửa thêm) |
| Tiền đạo có bóng ở biên: CM trong 15 m | 27 → 41 % | 31 % | 38 % | 37 → 40 % | 50 %: **chưa đạt** |

CM hỗ trợ biên đã tụt từ 41 % còn khoảng 31 % sau các đợt 21–23-12, khi tiền đạo cánh dẫn bóng nhanh hơn (4,85 → 5,4 m/s). Phần còn thiếu đến từ hai chỗ: khoảng nửa số lần bóng tới biên bằng đường chuyền trên 18 m, và sơ đồ một CM chỉ đạt khoảng 28 % (ba CM: 59 %). Đã thử cho connector đứng sẵn gần tiền đạo cánh **trước** đường chuyền: thêm 1–2 điểm nhưng bàn thắng có vẻ giảm (khoảng 2,1 so với 2,5 / trận trên các mẫu 42 trận), nên bỏ.

### 25.35 Dẫn bóng vào khoảng trống và rê qua người 1 đối 1

> Đặc tả viết trước khi code (2026-12-18). issue.md mục 5 và 7: "phía trước là khoảng trống mà vẫn chuyền thay vì dẫn lên"; "ít dribble qua người 1 vs 1, luôn chọn chuyền (chỉ Loki có skill mới qua người), nhất là khi đối phương áp sát". Đo 12 trận:
> - **Có khoảng trống phía trước** (không ai trong 12 m phía trước, ±6 m ngang): giữa sân dẫn 74 %, chuyền lên 20 %, chuyền ngang / về 5 %; 1/3 cuối dẫn 71 %, chuyền ngang / về **13 %**; 1/3 sân nhà dẫn 52 %, chuyền lên 45 %.
> - **1 đối 1** (đúng một hậu vệ trong 6 m, trước mặt hoặc ngang, không ai bọc sau lưng anh ta trong 8 m): giữa sân rê 13 %, **chuyền ngang / về 44 %**; 1/3 cuối rê 15 %, chuyền ngang / về 46 %. Theo kỹ thuật rê: < 72 rê 8 %, 72–84 rê 11 %, ≥ 85 rê 26 %.
> - **Pha rê thường** 5,1 / đội / trận nhưng chỉ **17 % kết thúc ở phía khung thành của hậu vệ** (pha rê bằng skill: 94 %): điểm đích của pha rê thường là bước né ngang 5–7 đơn vị, nên kể cả thắng tranh chấp người rê vẫn đứng ngang hậu vệ — người xem không thấy "qua người". Khi bị áp sát, chuyền được cộng 22 điểm "thoát áp lực" còn rê bị trừ 13 × áp lực.

| Mã | Luật |
|---|---|
| DR1 | **Khoảng trống phía trước thì dẫn tiếp:** hành lang phía trước trống (không ai trong 12 m, ±6 m ngang) ở giữa sân hoặc 1/3 cuối: pha dẫn bóng tiến lên (≥ 3 đơn vị) được cộng tới 6 điểm (× 0,6 + 0,4 × tốc độ / kỹ thuật rê), nên một đường chuyền thường phải hơn hẳn mới được chọn; chuyền ngang / về (điểm nhận tiến < 3 m) bị trừ tới 10 điểm (nhiều hơn khi khoảng trống dài, người dẫn bóng nhanh), trừ khi là phối hợp hoặc chuyền đổi cánh / phá tuyến rõ ràng; ở 1/3 sân nhà trừ ít (30 %) vì giữ bóng an toàn vẫn quan trọng |
| DR2 | **Rê là để qua người:** khi hậu vệ đứng trước mặt (hoặc ngang) trong 8 đơn vị, điểm đích của pha rê ở **sau lưng anh ta**, lệch về bên có khoảng trống: 2–4 đơn vị phía khung thành của hậu vệ, sang ngang 2,2–3,4 đơn vị — xa hơn khi người rê có kỹ thuật rê và tăng tốc tốt. Hậu vệ đứng sau / bên cạnh thì giữ bước né cũ |
| DR3 | **Khả năng qua người (AI ước lượng):** từ kỹ thuật rê của người rê so với thăng bằng / tốc độ / tăng tốc của hậu vệ như cũ, cộng thêm **đà lao vào của hậu vệ** (lao vào nhanh, mất thăng bằng → dễ qua hơn, tới +0,12) và **khoảng trống sau lưng anh ta** (không ai bọc trong 8 đơn vị → +0,06) |
| DR4 | **Chọn rê trong 1 đối 1:** đúng một hậu vệ gần, không ai bọc: pha rê được cộng tới 20 điểm × khả năng qua người × hệ số vùng (sân nhà 0,2 / giữa 0,8 / 1/3 cuối 1,6) × độ giỏi rê (0 ở kỹ thuật rê 45, đủ ở 90), và ở giữa sân / 1/3 cuối **áp lực của chính người hậu vệ đó trừ ít hơn**: còn 1 − 0,7 × độ giỏi rê (người rê giỏi chỉ còn 30 %; đó là cuộc tranh chấp, không phải lý do để tránh); người rê kém gần như vẫn tránh. Ở 1/3 sân nhà áp lực vẫn trừ đủ. Có người bọc lót thì giữ như cũ |
| DR5 | **Qua người là ở phía sau hậu vệ:** khi pha rê thắng (hậu vệ bị vượt qua theo mô hình tắc bóng 25.22), người rê chạy tới điểm đích DR2 (tối đa 6 đơn vị), nên kết thúc ở phía khung thành của hậu vệ; tranh chấp vẫn do mô hình tắc bóng quyết định như cũ |
| DR6 | **Hậu vệ chưa thể tranh chấp:** rê vào một hậu vệ đang ở tầm tranh chấp (≤ 6 đơn vị) nhưng anh ta không vào bóng được trong khung hình này (người rê vừa thoát một pha tranh chấp và còn được bảo vệ khống chế bóng): pha rê do **cuộc so tài rê / tắc** quyết định (cùng công thức với pha rê thường, 0,28–0,79). Thắng → người rê đi qua như DR5, hậu vệ lỡ nhịp lao vào chỗ cũ; thua → hậu vệ chặn được hướng đi, người rê chỉ dẫn bóng như thường (không mất bóng vì không có pha tắc). Đo: khoảng 13 % pha rê thường rơi vào trường hợp này; thêm khoảng 45 % pha rê được chọn khi hậu vệ còn cách quá 6 đơn vị, tức là dẫn bóng thẳng vào người, để khung hình sau mới tranh chấp |
| DR7 | **1 đối 1 ở 1/3 cuối (2026-12-29):** pha rê được cộng thêm tới 24 điểm × khả năng qua người × độ giỏi rê (sau trần điểm); chuyền ngang / về (trừ bật tường, đổi cánh, tạt, phối hợp) bị trừ tới 10 điểm × độ giỏi rê. Có cú sút đáng giá thì sút trước (25.42): phần cộng giảm dần từ xG 0,05 và hết ở xG 0,13 (`applyFinalThirdTakeOn`) |

**Mục tiêu:** pha rê thường kết thúc qua người (≥ 1 m phía khung thành của hậu vệ) từ 17 % lên ≥ 50 %; tỉ lệ rê trong 1 đối 1 ở giữa sân / 1/3 cuối từ 13–15 % lên 25–35 %, người rê giỏi rê nhiều hơn hẳn người rê kém; chuyền ngang / về khi trước mặt trống ở 1/3 cuối giảm rõ; thành công của pha rê (giữ được bóng và qua người) 45–55 %; đổi quyền kiểm soát / 100 đường chuyền không tăng quá 10 %.

**Kết quả (A/B cùng bản mã, tắt / bật DR1–DR6; 16 trận đo tình huống, 200 trận batch):**

| Chỉ số | Tắt | Bật |
|---|---|---|
| Pha rê thường / đội / trận (thêm pha rê skill: 2,0 → 1,8) | 3,75 | 6,31 |
| Thành công trong tranh chấp (vượt qua + được phạt) / mọi pha có tranh chấp | 44 % | 51 % |
| Thắng tranh chấp → kết thúc phía sau hậu vệ (≥ 1 m) | 55 % | 68 % |
| Mọi pha rê thường kết thúc phía sau hậu vệ trong 2 khung hình | 18 % | 26 % |
| Rê trong 1 đối 1: giữa sân / 1/3 cuối | 9 % / 14 % | 21 % / 17 % |
| Rê trong 1 đối 1 theo kỹ thuật rê < 72 / 72–84 / ≥ 85 | 4 / 9 / 17 % | 6 / 19 / 24 % |
| Trước mặt trống, giữa sân: dẫn / chuyền lên / ngang-về | 65 / 26 / 7 % | 70 / 24 / 5 % |
| Trước mặt trống, 1/3 cuối: dẫn / ngang-về | 58 / 22 % | 64 / 20 % |
| Đổi quyền kiểm soát / 100 đường chuyền; mét tiến lên / lượt | 36,1; 26,5 | 36,5; 27,4 |
| Batch: bàn / trận; cú sút; trúng đích | 2,06; 10,8; 5,7 | 2,31; 11,5; 6,3 |
| Batch: chuyền; tỉ lệ thành công; cắt bóng | 176; 79,9 %; 35,1 | 170; 80,1 %; 34,1 |
| Batch: tắc bóng; phạm lỗi; thẻ đỏ | 9,4; 5,5; 0,045 | 11,1; 6,0; 0,085 |

Bàn tăng đều hai phía (so từng cặp trận: chủ +0,10, khách +0,15). **Chưa đạt:** "qua người" tính trên mọi pha rê thường mới 26 % (mục tiêu ≥ 50 %): khoảng 45 % pha rê được chọn khi hậu vệ còn cách trên 6 đơn vị — đó là dẫn bóng thẳng vào người, tranh chấp đến ở khung hình sau, nên trong 2 khung hình ít khi đã ở sau lưng hậu vệ. Rê trong 1 đối 1 ở 1/3 cuối mới 17 % (mục tiêu 25–35 %): ở đó đường chuyền tốt nhất thường hơn pha rê 10–40 điểm (giá trị tạo cơ hội); muốn tăng nữa phải đụng vào cách chấm chuyền (nhóm A), chưa làm.

**DR7, đo 2026-12-29** (1 đối 1 ở 1/3 cuối, tắt → bật): mỗi seed 63 trận: seed 20261216 rê 19 → 33 %, chuyền ngang / về 21 → 15 %, sút 29 → 23 %; seed 20261217 rê 16 → 25 %, chuyền ngang / về 26 → 14 %, sút 26 → 29 %. Mục tiêu 25–35 %: **đạt**. Theo kỹ thuật rê < 72 / 72–84 / ≥ 85, seed 20261217: 19 / 15 / 20 % → 13 / 24 / 34 %.

### 25.36 Tốc độ khi tham gia pha bóng

> Đặc tả viết trước khi code (2026-12-18, issue.md mục 3: "các cầu thủ di chuyển quá chậm khi tham gia tấn công… khi tấn công hay phòng thủ các cầu thủ tham gia phải giữ tốc độ cao"). Đo 12 trận (tốc độ hiển thị trên web, m/s, không tính người cầm bóng):

| Nhóm | p50 | p90 |
|---|---|---|
| Tấn công: đang chạy chỗ (ATTACK_SPACE, RUN_ON_SHOULDER, THIRD_MAN_RUN, OVERLAP…) | 3,1 | 5,7 |
| Tấn công: hỗ trợ trong 25 m quanh bóng | 3,0 | 5,2 |
| Tấn công: ở xa pha bóng | 3,1 | 4,6 |
| Phòng ngự: áp sát / tắc / cắt bóng | 2,9 | 5,6 |
| Phòng ngự: bám người chạy | 2,4 | 4,6 |
| Phòng ngự: lùi về | 2,3 | 5,4 |

Người đang tham gia pha bóng **không nhanh hơn** người ở xa. Nguyên nhân:
- 32–44 % số khung cầu thủ đang trong vùng phanh 6,2 đơn vị quanh điểm đích, mà điểm đích thường chỉ cách 7–10 đơn vị, nên gần như luôn đang phanh.
- Tới điểm đích là vận tốc bị đặt về 0; nhịp sau lại tăng tốc từ đứng yên.
- Người hỗ trợ gần bóng ở trạng thái PASS_SUPPORT (chạy bộ) 52 %, HOLD_LINE (đi bộ) 12 %; hậu vệ gần bóng HOLD_POSITION (đi bộ) 39 %.

| Mã | Luật |
|---|---|
| MS1 | **Người có lý do chạy:** chỉ những người thật sự ở trong pha bóng: bên tấn công: người được chuyền tới, người đang chạy chỗ có mục đích (ATTACK_SPACE_BEHIND, RUN_ON_SHOULDER, DIAGONAL_RUN, CURVED_RUN, THIRD_MAN_RUN, BACK_POST_RUN, OVERLAP, UNDERLAP, RECEIVE_PASS) hoặc có kế hoạch chạy (ONE_TWO_RETURN, THIRD_MAN_RUN, OVERLAP, UNDERLAP, BOX_RUN); bên phòng ngự: người áp sát chính, người đang tắc / cắt bóng, người áp sát phụ khi bóng trong 15 m, người đang lùi về khi đã mất vị trí (nước rút về khung thành, hoặc trạng thái lùi về khi bóng đã vượt qua anh ta). **Không** còn tính "mọi người trong 25 m / 12 m quanh bóng" (bản trước: 3 người trở lên của một đội cùng chạy nhanh trong 33,7 % số khung). Không tính thủ môn, người cầm bóng (25.41), bóng chết |
| MS2 | **Chạy nhanh, không còn nước rút theo đợt (bản 3, 2026-12-22):** chỉ còn **một** dáng chạy nhanh = **80 % tốc độ nước rút** × chỉ số tốc độ × hệ số thể lực MS7a. Người có lý do chạy (MS1) bắt đầu chạy nhanh khi điểm đích xa hơn 1,6 − 0,6 × sức bền nhịp chạy bộ (sức bền = ½ ý chí + ½ thể lực, thể lực 40 → 0, 100 → 1: người chăm và còn sức xuất phát sớm hơn), với xác suất mỗi nhịp 0,30 + 0,25 × ý chí (defensiveWorkRate quy về 0–1) + 0,15 × (thể lực − 55)/45, giới hạn 0,20–0,95; chưa xuất phát thì giữ dáng chạy của trạng thái mình và cân nhắc lại ở nhịp sau. Đã chạy thì chạy tiếp tới khi còn cách đích 0,8 nhịp chạy bộ hoặc hết lý do: **không có độ dài đợt, không có pha hồi sức**. **Người trực tiếp trong pha bóng** (người được chuyền tới, pha chạy chỗ đã bung, người áp sát chính, đang tắc / cắt bóng) dùng đúng các số trên; **người có lý do phụ** (mới có kế hoạch chạy, áp sát phụ, hậu vệ đã bị vượt đang lùi về) cần điểm đích xa gấp 1,5 lần và xác suất xuất phát chỉ bằng 30 %. Băng vào vòng cấm theo kế hoạch (BOX_RUN) chỉ là lý do khi bóng trong 35 m; áp sát phụ chỉ trong 15 m; pha chạy chỗ chỉ tính khi lịch chạy đã bung (TriggerRun / CurveRun / ReceivePass) |
| MS2b | **Người hỗ trợ gần bóng** (bên tấn công trong 25 m, bên phòng ngự trong 12 m, và người bám người chạy) chạy dáng bình thường; chỉ khi điểm đích xa hơn khoảng 5 nhịp chạy bộ (≈ 2,3 s, phải vội mới kịp) mới chạy nhanh (cùng dáng 80 % của MS2, không gieo xác suất, không mang sang nhịp sau) |
| MS2c | **Không ai chạy nhanh hơn dáng chạy nhanh:** trong bóng sống, cầu thủ không bóng (trừ thủ môn) ở trạng thái nào cũng không vượt tốc độ chạy nhanh của chính mình (trước đây trạng thái "nước rút" khi thể lực trên ~80 còn nhanh hơn cả dáng chạy nhanh). Ngoại lệ: người đang **đua tới bóng** (bóng lỏng, bóng bật ra, chạy đón đường chuyền vào khoảng trống; 25.21) giữ tốc độ của mô hình tranh bóng, và nếu đang chạy nhanh thì không chậm hơn dáng chạy nhanh; skill giữ hệ số riêng |
| MS3 | **Tới đích giảm tốc tự nhiên:** người chạy nhanh phanh trong 4 đơn vị quanh điểm đích và dừng hẳn khi tới; người khác như cũ (6,2 đơn vị, dừng hẳn). Bản 2 cho người nước rút phanh trong 2,5 đơn vị và giữ 30 % đà: bỏ cùng nước rút |
| MS4 | Người ở xa pha bóng giữ như cũ: chạy bộ về vị trí nếu còn xa, đi bộ khi giữ đội hình |
| MS5 | Người cầm bóng theo 25.41: dáng chạy nhanh × (0,80 + 0,12 × rê bóng/100), nên vẫn chậm hơn người chạy nhanh không bóng cùng chỉ số |
| MS6 | Thể lực tụt theo quãng đường chạy như cũ (3.x, MATCH_LENGTH_FATIGUE_SCALE): chạy nhiều thì mệt nhanh hơn, và MS2 tự giảm việc chạy hết tốc lực |
| MS7 | **Người chạy nhanh (và người dẫn bóng, 25.41) chạy thật:** (a) thể lực chỉ lấy đi vài phần trăm tốc độ tối đa: hệ số 0,85 + 0,17 × thể lực/100 (100 → 1,02, 70 → 0,97, 40 → 0,92), thay vì nhân thẳng thể lực/100 (70 → 0,72; người ở xa pha bóng giữ cách cũ); (b) tăng tốc dứt khoát hơn: mỗi nhịp khép 0,78 khoảng cách tới tốc độ mong muốn (thay vì 0,52); (c) đổi hướng nhẹ ít mất tốc độ (phanh theo bình phương mức rẽ), rẽ gắt vẫn phanh như cũ. Đo trước khi thêm MS7: người tham gia chỉ tăng ~10 % vì họ bắt đầu mỗi bước ở 4,6 đơn vị/s, kết thúc 5,3, không bao giờ chạm tốc độ tối đa 9 đơn vị/s |

**Bản 3 (2026-12-22): bỏ nước rút theo đợt, chỉ còn chạy nhanh.** Phản hồi: "cái bức tốc nó quá nhanh nhìn mất cân bằng… bỏ cái bức tốc chừa cái chạy nhanh". Đo trước khi sửa (12 trận): 9,2 % số khung cầu thủ đang trong một đợt nước rút, tốc độ hiển thị của các khung đó p50 5,25 / p90 8,17 / p99 10,81 / cao nhất 14,71 m/s, trong khi mọi cầu thủ không bóng p50 2,82 / p90 5,75; người nhanh nhất của một khung hơn trung vị của khung đó 5,63 m/s (p90) và 8,00 m/s (p99). Một đợt nước rút = tốc độ nước rút đầy đủ + hệ số thể lực MS7a + tăng tốc 0,78, nên cuối trận nhanh hơn người cùng trạng thái không trong đợt tới ~35 %. Luật mới: MS2, MS2b, MS2c, MS3, MS5 ở bảng trên (trạng thái `sprintBurst` mang qua nhịp thay bằng cờ `fastRun`).

**Mục tiêu bản 3:** không còn dáng nước rút; đuôi tốc độ (p99, cao nhất, người nhanh nhất so với trung vị của khung) giảm rõ; thời gian ở cường độ cao ≥ 5,5 m/s và số khung có ≥ 3 người một đội cùng chạy nhanh **gần như không đổi** so với bản 2 (trong ±2 điểm phần trăm, không quay lại "liên tục quá"); người có lý do chạy vẫn nhanh hơn người ở xa; bàn, cú sút, tắc bóng, phạm lỗi không lệch quá ±20 % ngoài phần do 25.41.

**Kết quả bản 3 (12 trận cùng hạt giống; "trước" = bản 2 ở commit b1343f9; "sau" gồm cả 25.41):**

| Chỉ số | Trước (nước rút theo đợt) | Sau (chỉ chạy nhanh) |
|---|---|---|
| Mọi cầu thủ không bóng p50 / p90 / p99 / cao nhất (m/s) | 2,82 / 5,75 / 8,57 / 16,30 | 2,87 / 5,72 / 8,05 / 14,00 |
| Người nhanh nhất của mỗi khung p50 / p90 / p99 | 6,57 / 8,97 / 11,79 | 6,30 / 8,27 / 10,65 |
| Người nhanh nhất − trung vị của khung p90 / p99 | 5,63 / 8,00 | 4,87 / 7,01 |
| ≥ 5,5 m/s: tiền vệ / cánh / tiền đạo / hậu vệ biên / trung vệ | 16,2 / 13,9 / 7,1 / 12,8 / 6,5 % | 16,9 / 14,3 / 7,0 / 13,5 / 5,7 % |
| ≥ 7 m/s (cùng thứ tự) | 6,4 / 5,8 / 2,3 / 5,1 / 1,9 % | 4,1 / 3,9 / 1,1 / 3,7 / 0,8 % |
| ≥ 8,5 m/s (cùng thứ tự) | 1,2 / 1,8 / 0,5 / 1,6 / 0,3 % | 0,9 / 1,0 / 0,4 / 1,0 / 0,2 % |
| Khung có ≥ 3 người một đội cùng chạy ≥ 5,5 m/s | 22,5 % | 23,7 % |
| Sát điểm đích (< 1,2 m) mà vẫn chạy > 3 m/s | 27,8 % | 27,3 % |
| Đang chạy chỗ p50 / p90 | 3,44 / 6,68 | 3,59 / 6,43 |
| Áp sát p50 / p90 | 3,16 / 6,21 | 3,28 / 5,88 |
| Lùi về p50 / p90 | 2,42 / 6,37 | 2,50 / 6,21 |
| Ở xa pha bóng p50 / p90 | 3,03 / 4,51 | 2,95 / 4,52 |
| Số khung cầu thủ đang chạy nhanh (cờ `fastRun`; trước: đang trong đợt nước rút) | 9,2 % | 14,2 % |
| Thể lực cuối trận | 65,3 | 65,1 |

Các khung còn ≥ 9 m/s (0,4 % số khung cầu thủ, trước 0,7 %) là người đua tới bóng hoặc chạy đón đường chuyền (RECEIVE_PASS, PRESS_BALL: ngoại lệ của MS2c) và skill. Khi thử, chỉ đổi nước rút thành chạy nhanh mà giữ xác suất xuất phát cao (0,55–0,95, không tách lý do phụ) thì 25,8 % số khung cầu thủ chạy nhanh và 30,1 % số khung có ≥ 3 người một đội cùng chạy nhanh (gần bản đầu "liên tục quá"); nhóm đông nhất là hậu vệ đã bị vượt đang lùi về (10,7 % số khung cầu thủ có lý do này), vì vậy lý do phụ bị siết ở MS2. Khung có ≥ 3 người cùng chạy nhanh tăng 1,2 điểm: khi tách riêng, người dẫn bóng nhanh hơn (25.41) kéo đồng đội chạy theo và góp khoảng +3 điểm, phần không bóng của bản 3 thấp hơn bản 2. Batch 200 trận: xem 25.41.

**Mục tiêu (bản 2, làm lại 2026-12-18, sau phản hồi "nhanh bất thường và liên tục quá"):** tiền vệ / tiền đạo ở cường độ cao (≥ 5,5 m/s) khoảng 10–15 % số khung; mỗi đợt nước rút ~2–4 s; một đội cùng lúc tối đa ~2–3 người chạy nhanh; người tới đích thì dừng lại được; người ở xa pha bóng như cũ; người cầm bóng vẫn 80–92 % tốc độ nước rút của mình (25.28); người có việc phải chạy vẫn nhanh hơn người không có việc.

**Mục tiêu của bản đầu (đã thay):** người đang chạy chỗ p50 ≥ 4,5 m/s, p90 ≥ 6,5; hỗ trợ, áp sát, bám người, lùi về nhanh hơn ít nhất 25 %; người tham gia nhanh hơn rõ rệt so với người ở xa (p50 gấp ≥ 1,4 lần); thể lực cuối trận ≥ 55; số bàn, cú sút, việt vị, đổi quyền kiểm soát không lệch quá ±20 %.

**Kết quả bản làm lại (2026-12-18; 12 trận cùng hạt giống, cùng bản mã; "tắt" = không có MS):**

| Chỉ số | Tắt | Bản đầu | Bản làm lại |
|---|---|---|---|
| Thời gian ở cường độ cao ≥ 5,5 m/s: tiền vệ / cánh / tiền đạo | 12,0 / 10,4 / 3,5 % | 27,7 / 25,7 / 15,5 % | 16,9 / 14,8 / 7,0 % |
| … hậu vệ biên / trung vệ | 7,4 / 3,8 % | 22,2 / 13,5 % | 12,4 / 6,6 % |
| Nước rút ≥ 7 m/s: tiền vệ / cánh | 2,5 / 2,0 % | 12,8 / 13,6 % | 6,2 / 5,8 % |
| Khung có ≥ 3 người một đội cùng chạy ≥ 5,5 m/s | 8,6 % | 33,7 % | 14,5 % |
| Sát điểm đích (< 1,2 m) mà vẫn chạy > 3 m/s | 19,3 % | 49,9 % | 28,5 % |
| Đang chạy chỗ p50 / p90 (m/s) | 3,14 / 5,65 | 4,37 / 8,12 | 3,42 / 6,65 |
| Hỗ trợ trong 25 m p50 / p90 | 2,97 / 5,14 | 3,74 / 7,08 | 3,06 / 5,83 |
| Áp sát p50 / p90 | 2,91 / 5,52 | 3,94 / 7,33 | 3,27 / 6,25 |
| Ở xa pha bóng p50 / p90 | 3,00 / 4,50 | 2,96 / 4,58 | 3,01 / 4,52 |
| Đổi quyền kiểm soát / 100 đường chuyền | 35,2 | 34,9 | 34,1 |
| Thể lực cuối trận | 65,3 | 65,0 | 65,3 |

| Batch 200 trận | Tắt | Bản đầu (baseline lưu 2026-12-18) | Bản làm lại |
|---|---|---|---|
| Bàn / trận | 2,75 | 2,33 | 2,48 |
| Cú sút / trận | 12,4 | 11,3 | 11,7 |
| Tắc bóng / trận | 9,3 | 11,2 | 10,2 |
| Phạm lỗi / trận | 4,3 | 6,0 | 5,2 |
| Cắt bóng / trận | 30,4 | 33,9 | 31,7 |
| Việt vị / trận | 1,22 | 1,33 | 1,52 |
| Chuyền thành công | 0,818 | 0,802 | 0,812 |
| Tỉ lệ hoà | 0,255 | 0,29 | 0,33 |

Bản đầu được đo trên cây mã của lúc lưu baseline; các nhóm khác có thể đã đổi engine sau đó, nên cột "bản đầu" của batch chỉ để tham khảo. **Còn lệch:** tiền vệ 16,9 % (mục tiêu 10–15 %, mức nền không MS đã 12 %); độ dài đợt chạy cường độ cao đo theo khung liên tiếp ≥ 5,5 m/s vẫn p50 1,1 s / p90 2,6 s như khi tắt MS (tốc độ hiển thị dao động giữa các khung, nên phép đo này cắt đợt ngắn hơn đợt nước rút thật 1,7–3,5 s). Kiểm thử "người sút theo vào khi thủ môn đẩy ra" (match-rebound) nay bỏ qua cả khi một đồng đội gần bóng hơn chơi ngay một chạm ở nhịp sau (trước chỉ bỏ qua khi hàng thủ phá ngay): bóng đã đi, không còn gì để theo vào (ca gặp: trung vệ lên đánh đầu phạt góc, tiền đạo đứng 2,8 m chuyền về, trung vệ lùi về vị trí).

**Kết quả bản đầu (A/B trên cùng bản mã, chỉ bật / tắt MS1–MS7; tốc độ: 16 trận, p50 / p90 m/s):**

| Nhóm | Tắt | Bật |
|---|---|---|
| Tấn công: đang chạy chỗ | 3,22 / 5,68 | 4,37 / 8,12 |
| Tấn công: hỗ trợ trong 25 m | 2,94 / 5,19 | 3,74 / 7,08 |
| Tấn công: ở xa pha bóng | 3,11 / 4,55 | 2,96 / 4,58 |
| Phòng ngự: áp sát | 2,88 / 5,65 | 3,94 / 7,33 |
| Phòng ngự: bám / kèm người | 2,43 / 4,73 | 2,82 / 6,56 |
| Phòng ngự: lùi về | 2,32 / 5,42 | 2,79 / 7,48 |
| Thể lực nghỉ giữa hiệp / cuối trận | 73,3 / 65,4 | 73,0 / 65,0 |

| Batch 200 trận | Tắt | Bật (bán kính phòng ngự 20 m) | Bật (12 m, áp dụng) |
|---|---|---|---|
| Bàn / trận | 2,44 | 1,99 | 2,31 |
| Cú sút / đội | 5,44 | 4,69 | 4,81 |
| Việt vị / trận | 1,36 | 1,38 | 1,56 |
| Tỉ lệ chuyền thành công | 0,818 | 0,796 | 0,799 |
| Bị cắt bóng / trận | 31,4 | 36,0 | 35,5 |
| Tắc bóng / trận | 10,2 | 11,3 | 12,1 |
| Phạm lỗi / trận | 5,1 | 6,4 | 6,7 |
| Tỉ lệ hoà | 0,315 | 0,305 | 0,30 |

**Chưa đạt / cần biết:** người đang chạy chỗ p50 4,37 (mục tiêu 4,5); người hỗ trợ chỉ nhanh hơn người ở xa 1,26 lần (nhiều người hỗ trợ gần bóng đã đứng sẵn ở vị trí, chưa cần chạy); bám / kèm người +16 % (nhóm này gồm cả người kèm đứng yên). Hàng thủ áp sát và đón bóng lỏng nhanh hơn nên phạm lỗi (+31 %) và tắc bóng (+19 %) tăng, cú sút −12 %, bàn −5 %. Bóng lỏng giờ thường bị tranh ngay ở khung sau nên ít khung "lăn tự do" hơn (không có pha bóng đứng chết nào).

### 25.37 Bóng luôn "sống": không giật lùi, chạm bóng đúng chỗ tay thủ môn

> Đặc tả viết trước khi code (2026-12-18), issue.md mục 4 và 8. Lỗi thấy trên UI: (4) chuyền bóng, bóng lăn tới một chỗ rồi bị giật ngược về phía người đang lao vào lấy bóng; (8) sút hoặc chuyền bổng vào, thủ môn cản phá / đấm bóng khi trên màn hình bóng còn chưa chạm tới thủ môn. Đo 12 trận, mô phỏng đúng cách web vẽ:
> - Nhận bóng sau đường chuyền sệt (91 lần/trận): **28 %** bóng bị giật lùi > 1 m so với hướng bóng đang đi; sau bóng tự do / bóng bật ra (30 lần/trận): **30 %**; sau bóng bổng (đã có BF5): 1,3 %.
> - Nguyên nhân: (a) engine đặt bóng ở chân người nhận cuối khung, mà người nhận còn ở sau điểm bóng tới ~1,6 m; cú chạm đầu tiên có hướng (25.25) lại tính từ điểm bóng tới, trước khi người nhận chạm được bóng; (b) web gắn bóng vào người cầm bóng ngay từ đầu khung nhận (`keepBallAtCarrierFeet`), kéo bóng về khoảng cách 0,95 m quanh anh ta trong ~0,2 s.
> - Thủ môn cản phá: lúc bóng đổi hướng trên web, bóng cách người thủ môn **3,5 m** (đẩy ra) và **2,3 m** (bắt dính); 96–100 % số lần cách hơn 1,5 m. Nguyên nhân: điểm đích của thủ môn cố ý chỉ đi 68–82 % quãng ngang tới điểm cản; trên web thủ môn chạy đều tới cuối khung, còn bóng tới điểm cản sớm hơn (đẩy ra: ~57 % khung).

| Mã | Luật |
|---|---|
| LB1 | **Bóng không bao giờ đi lùi khi chưa có ai chạm.** Bóng đang lăn (chuyền sệt, chuyền bổng, bóng tự do, bóng bật ra) tiếp tục theo hướng của nó và chậm dần; người lấy bóng chạy tới chỗ gặp bóng. Bóng chỉ đổi hướng sau một cú chạm |
| LB2 | **Chỗ gặp bóng:** như BF5, mở rộng cho mọi bóng đang lăn. Bóng sệt tới chân còn ~6–12 m/s (theo cự ly), bóng tự do dùng tốc độ lăn còn lại (BF7). Bóng chỉ chạy thêm tới chỗ người nhận còn kịp đón, không làm khung nhận bóng dài hơn đáng kể (người nhận tới chậm hơn đường chạy thẳng tối đa ~0,15 s) |
| LB3 | **Cú chạm đầu tiên có hướng (25.25) tính từ chỗ gặp bóng**, không phải từ chỗ bóng tới: bóng tới người nhận trước, rồi mới đi theo hướng chạm. Tỉ lệ, hướng, độ dài chạm vẫn như F1–F4 |
| LB4 | **Web:** ở khung nhận bóng, bóng đi theo đường của engine (tới chỗ gặp bóng rồi theo hướng chạm) theo đúng thời gian; chỉ khi người nhận đã tới sát bóng (≤ 1,3 m) mới bắt đầu giữ bóng ở chân anh ta |
| LB5 | **Chạm bóng đúng chỗ tay thủ môn:** khi thủ môn cản phá hoặc bắt dính, điểm chạm là chỗ tay thủ môn; thủ môn bay người tới đó (thân người cách điểm chạm ~1 m khi đẩy ra, ~0,6 m khi bắt dính). Kết quả cản / bắt / vào lưới vẫn theo xác suất cũ, chỉ đổi chỗ thủ môn được vẽ |
| LB6 | **Đúng lúc:** trên web bóng tới điểm chạm đúng lúc người chạm bóng (thủ môn, hậu vệ đánh đầu phá, người chặn cú sút) tới đó; bóng bật ra chỉ bắt đầu từ điểm chạm. Động tác bay người của thủ môn được hẹn giờ để khớp lúc bóng tới |
| LB7 | **Hậu vệ đánh đầu phá / chạm bóng đang bay** (A3, A4, A6, AD5, AD7): người chạm bóng có mặt đúng ở điểm chạm, như LB5–LB6 |

**Mục tiêu:** bóng bị giật lùi > 1 m khi chưa ai chạm dưới 2 % ở mọi loại nhận bóng; khoảng cách bóng–thủ môn lúc chạm ≤ 1,2 m (đẩy ra) và ≤ 0,8 m (bắt dính) trung bình, dưới 5 % số lần quá 1,5 m; số bàn, số lần cứu thua, cú sút mỗi trận không đổi ngoài dao động ngẫu nhiên; thời lượng khung nhận bóng trung bình tăng không quá 0,1 s.

**Cách làm:** LB1–LB4 đổi engine (người lấy bóng được đặt đúng chỗ gặp bóng, cú chạm tính từ đó, chỗ gặp bóng luôn trong sân) và web (bóng ở khung nhận bóng đi theo đường của engine; chỉ giữ bóng ở chân khi người nhận đã tới sát). LB5–LB7 chủ yếu là trình chiếu: thủ môn bắt dính được đặt đúng chỗ tay (bóng đã chết trong tay nên không ảnh hưởng gì sau đó); thủ môn đẩy ra, hậu vệ đánh đầu hay chặn bóng vẫn giữ vị trí engine cũ (cuộc đua bóng bật ra không đổi), web vẽ họ tới chỗ chạm đúng lúc bóng tới rồi đứng đó, và động tác bay người được hẹn giờ theo lúc bóng tới.

**Kết quả** (12 trận, cùng một bản mã, bật / tắt phần này, 2026-12-18) ✅:

| Chỉ số | Trước | Sau |
|---|---|---|
| Nhận chuyền sệt: bóng giật lùi > 1 m trước khi chạm (web) | 22,2 % | 0,1 % |
| Nhận bóng bổng | 0,6 % | 0,6 % |
| Nhặt bóng tự do / bóng bật ra | 16,3 % | 0 % |
| Thủ môn đẩy ra: bóng–thủ môn lúc chạm | 3,71 m (100 % > 1,5 m) | 1,00 m (0 %) |
| Thủ môn bắt dính | 2,45 m (96 %) | 0,58 m (0 %) |
| Thủ môn đấm bóng bổng | 4,61 m (100 %) | 0,50 m (0 %) |
| Thủ môn ra bắt bóng bổng | 0,59 m | 0,60 m |
| Mỗi trận: khung / cú sút / bàn / cứu thua | 489 / 11,6 / 2,50 / 3,58 | 462 / 12,3 / 2,83 / 3,67 |

Khung nhận bóng dài thêm trung bình ~0,12 s (người nhận chạy tới bóng thay vì bóng tự về chân), nên ít hơn ~27 khung mỗi trận. Cú sút +6 %, bàn +13 % (trong dao động 12 trận, ±0,47 bàn): bóng không còn bị kéo lùi nên mỗi lần nhận giữ được 1–2 m tiến lên. So trên một bản mã cũ hơn, mức tăng cú sút lớn hơn (+25–35 %), nên người cân chỉnh cú sút nên đo lại.

### 25.38 Chân thuận và chân không thuận

> Đặc tả viết trước khi code (issue.md 19-12-2026). Trước đây engine chỉ đoán chân thuận theo vị trí (L… → trái, R… → phải, còn lại theo id) và không có chỉ số chân không thuận: một cú sút "bằng chân không thuận" chỉ làm AI giảm chút điểm (footFit), còn độ chính xác và lực sút thật không đổi.

**Chỉ số (logic.md 5.0):** `preferredFoot` (trái / phải) và `weakFoot` 1–5:

| Cấp | Tên | Sai số hướng (× bán kính sai số) | Lực (× tốc độ bóng) | Ý nghĩa |
|---|---|---|---|---|
| 1 | Một chân | × 1,60 | × 0,80 | Gần như chỉ dùng một chân |
| 2 | Yếu | × 1,40 | × 0,86 | Chân kia chỉ để đỡ, chuyền ngắn |
| 3 | Trung bình | × 1,25 | × 0,92 | Đa số cầu thủ |
| 4 | Khá | × 1,10 | × 0,97 | Sút được bằng cả hai chân |
| 5 | Hai chân | × 1,00 | × 1,00 | Hai chân như nhau |

| Mã | Luật |
|---|---|
| WF1 | **Chân nào chạm bóng** là một xác suất cho từng cú sút: cơ bản 0,14 (đã kịp chỉnh bóng thì thường sút bằng chân thuận) + 0,20 × mức áp sát + 0,20 nếu sút một chạm (bóng tới chân nào sút chân đó) + 0,16 × độ lệch hướng sút về phía chân không thuận; giới hạn 0,05–0,85. Đánh đầu không áp dụng |
| WF2 | **Đưa bóng về chân thuận trước khi sút:** khi có thời gian (không sút một chạm), với xác suất 0,20 + 0,45 × rê bóng + 0,30 × bình tĩnh − 0,80 × mức áp sát (giới hạn 0,05–0,90), cầu thủ chỉnh một nhịp sang chân thuận: khả năng phải sút bằng chân không thuận chỉ còn 30 %. Nhãn mở đầu bằng "chỉnh bóng sang chân thuận" (nếu vẫn phải dùng chân không thuận thì nhãn WF3 thay thế) |
| WF3 | **Sút bằng chân không thuận:** bán kính sai số × theo cấp, tốc độ bóng × theo cấp (bảng trên); nhãn mở đầu bằng "dùng chân không thuận" (đứng trước kết quả: ra ngoài, bị cản, thủ môn cứu). Sút chân thuận không đổi |
| WF4 | **Chuyền:** phần sai số "phải chuyền về phía chân không thuận" của bóng bổng (LP1, weakFootFactor) nhân theo cấp: 1,30 / 1,15 / 1,00 / 0,90 / 0,80 (cấp 1 → 5). Giữ nhẹ và lấy cấp 3 làm mốc vì đa số người chuyền ở cấp 3–4: bản đầu (1,6 … 0,3) làm bóng bổng chính xác hơn trung bình và tăng ~0,23 bàn / trận |
| WF5 | **AI dùng cùng mô hình:** độ hợp chân của cú sút (footFit, vào xG) = 1 − khả năng phải dùng chân không thuận × (1 − chất lượng chân không thuận theo cấp: 0,40 / 0,55 / 0,70 / 0,85 / 1,00). Người một chân ở thế phải sút chân không thuận thì AI thấy cú sút kém hơn, nên dẫn bóng chỉnh chân hoặc chuyền nhiều hơn |
| WF6 | Cầu thủ chưa có dữ liệu: chân thuận và cấp suy ra cố định theo vị trí, chỉ số và id (5.0) |
| WF7 | **Dữ liệu:** cột `players.preferred_foot` (VARCHAR(5)), `weak_foot` (INT), `age` (INT), đều cho phép trống. Engine nhận chân qua trường `feet` riêng của cầu thủ trong đội hình, **không** nằm trong `stats`: `stats` chỉ gồm chỉ số đánh giá, nên mọi phép lấy trung bình chỉ số (sức mạnh đội tự sinh, OVR) không bị ảnh hưởng. `age` không được gửi vào engine |

**Kỳ vọng:** khoảng 20–30 % cú sút bằng chân không thuận; tỉ lệ vào của chúng thấp hơn rõ ở cấp 1–2, gần như bằng chân thuận ở cấp 5; bàn / trận không đổi quá ±0,1.

**Kết quả đo (2026-12-21).** 16 trận: 30 % cú sút bằng chân (không tính đánh đầu, skill) là chân không thuận; 17 % cú sút có "chỉnh bóng sang chân thuận" trước. Vào lưới: chân không thuận 8,6 %, chân thuận 24 %, sau khi chỉnh bóng 31 %. Trúng đích: chân không thuận 51 %, chân thuận 54 %. 200 trận, so với bản chỉ có sửa đá phạt: bàn / trận 2,53 → 2,53, cú sút 11,8 → 12,2, bàn / cú sút 0,213 → 0,207, tỉ lệ trúng đích 0,60 → 0,57. Các hệ số WF1 sau khi đo (bản đầu 0,22 / 0,25 / 0,25 / 0,18 cho 40 % chân không thuận, quá cao).

### 25.39 Việt vị: chỉ thổi khi người việt vị chạm bóng

> Đặc tả viết trước khi code (2026-12-21). Người dùng: "khi bị việt vị → thổi việt vị trước khi cầu thủ nhận banh → sau khi cầu thủ chạm banh mới thổi việt vị → rồi mới đá phạt". Đo 16 trận (bản a4ba634), 6 pha việt vị:
> - Engine gộp đường chuyền và lời thổi vào **một khung** OFFSIDE. Web thổi còi dừng trận (T9) và hiện bảng "Việt vị" ngay đầu khung đó, tức là đúng lúc bóng rời chân người chuyền.
> - Trong khung đó bóng chỉ lăn tới **chỗ người nhận đứng lúc chuyền**. Người nhận đã chạy tiếp, nên lúc khung hết anh ta cách bóng 1,1–2,5 m và không chạm bóng.
> - Quyền kiểm soát đổi sang đội phòng ngự ngay trong khung chuyền: cả đội tấn công, kể cả người nhận, đã chuyển sang việc phòng ngự (INTERCEPT, RETREAT, PRESS_BALL, MARK_MAN) khi bóng còn đang lăn.
> - Lời thổi việt vị được xét **trước** pha cắt bóng, nên thắng cả khi hậu vệ đã cắt được đường chuyền.

| Mã | Luật |
|---|---|
| OF1 | **Lúc chuyền:** vẫn chụp ảnh việt vị như mục 14 (ai, có việt vị hay không). Kết quả đã định từ lúc đó nhưng chưa công bố |
| OF2 | **Khung chuyền giống mọi đường chuyền:** cùng kiểu chuyền, đường bóng, thời lượng; đội tấn công vẫn tấn công, người nhận chạy tới chỗ gặp bóng (LB2). Không còi, không bảng thông báo |
| OF3 | **Còi đúng lúc chạm bóng:** khung sau là khung việt vị. Người việt vị chạm bóng ở chỗ gặp bóng; đúng lúc chạm, trọng tài thổi còi dừng trận (T9) và bảng "Việt vị" hiện ra. Bóng dừng ở chân anh ta, mọi người chậm lại rồi đứng yên. Khung dài ~1,2 s; đồng hồ trận vẫn chạy như mọi pha bóng chết |
| OF4 | **Đá phạt gián tiếp ở chỗ chạm bóng** (Luật 11: phạt ở nơi cầu thủ tham gia vào tình huống), clamp 6–94; trước đây là chỗ anh ta đứng lúc chuyền. Đá nhanh hay xếp người như T8 |
| OF5 | **Bị cắt trước khi chạm thì không có việt vị:** hậu vệ cắt hoặc phá được đường chuyền (A1–A6) trước khi người việt vị chạm bóng → pha cắt bóng bình thường, không thổi, vì người việt vị chưa tham gia vào tình huống |
| OF6 | **Thống kê:** đường chuyền tính một lần chuyền không thành công của đội tấn công (chỉ một lần, không tính lại ở khung việt vị); đội tấn công bị ghi một lần việt vị như cũ |

**Kỳ vọng:** 100 % pha việt vị có người việt vị chạm bóng trước còi (bóng cách chân ≤ 1,3 m lúc thổi, như LB4); còi và bảng thông báo không bao giờ hiện trong khung chuyền; số việt vị / trận giảm đúng bằng số đường chuyền việt vị bị cắt (OF5), các chỉ số khác không đổi ngoài dao động ngẫu nhiên.

**Kết quả đo (2026-12-22).** 12 trận cùng seed, bản cũ → bản mới: số lần thổi việt vị 14 → 9; người việt vị chạm bóng trước còi 0/14 → 9/9; bóng cách chân anh ta lúc thổi 8,6–38,1 m (trung bình 17,9 m) → 0–0,55 m; còi nằm trong khung chuyền 0/9; 5 đường chuyền việt vị bị cắt ngay ở khung chuyền (OF5), đúng bằng phần giảm 14 → 9. 40 trận (bản mới): 34 lần thổi, 34/34 có người việt vị chạm bóng, 0 lần ở khung chuyền, 11 đường chuyền việt vị bị cắt. Batch 200 trận, trước → sau khi nhập vào repo (seed 20261216): việt vị / trận 1,195 → 0,735 (seed 20261217: 1,2 → 0,81); bàn 2,605 → 2,57, sút 11,43 → 11,355, chuyền thành công 0,832 → 0,832, cắt bóng 22,49 → 22,655, phạm lỗi 4,09 → 4,07: trong dao động. Sàn "Việt vị / trận" của batch (`SIM_TARGETS` trong `sim-metrics.ts`) hạ từ 1 xuống 0,5 theo OF5.

**Kết quả đo trên app (2026-12-23, giai đoạn C).** Chạy mã chuyển động thật của app mobile (`useMatchMotion`) trên 7 khung việt vị của 12 trận (seed 20261216), trước → sau: app giữ `whistleAtMs` ở 0/7 → 7/7 khung; còi và bảng "Việt vị" ở đầu khung, sớm hơn lúc chạm bóng tới 748 ms → vang và hiện cùng một lúc, đúng lúc bóng và mọi cầu thủ dừng (7/7, mỗi khung đúng một tiếng còi); bóng cách chân người việt vị lúc còi 0–3,77 m → 0–0,55 m. Còi đến muộn hơn số `whistleAtMs` của engine 20–72 ms, vì app kéo dài mỗi khung thêm bộ đệm 48–120 ms và giữ nguyên tỉ lệ `whistleAtMs` / thời lượng khung. Ở 2 khung bóng còn lăn (1,15–1,23 m), bóng đi theo đường bóng của khung (lệch ≤ 0,004 m) với tốc độ đều (0,98–1,01 lần tốc độ trung bình; trước 0,29–0,37 ở đầu và cuối quãng). Ở 5 khung còn lại bóng đã nằm ở chỗ chạm từ khung chuyền; 3 khung trong đó người việt vị cũng đã đứng tại chỗ, còi vang 184 ms sau khi khung bắt đầu (`whistleAtMs` 164). Trước còi, cầu thủ được làm nổi trên sân là người nhận bóng chứ không phải người sẽ đá phạt; sau còi quả bóng thôi xoay. Chưa xem trên máy thật.

### 25.40 Thủ môn bị đánh bại: đổ người đúng lúc, bóng vượt tầm với

> Đặc tả viết trước khi code (2026-12-21). Người dùng: "sút penalty hay sút thường → thấy thủ môn đổ người đúng hướng trái banh → nhưng trái banh vẫn phụt qua và vào → 1. nếu là do hiệu ứng trên UI thủ môn đổ người trên UI trước khi trái banh tới thì hãy sửa 2. nếu là trái banh bay phụt cao thủ môn với không tới thì hãy show UI cho rõ". Đo 40 trận (bản a4ba634), 82 bàn, 77 bàn có thủ môn bay người. Cả hai nguyên nhân đều có thật, cộng thêm một nguyên nhân thứ ba:
> - **(1) Bay người quá sớm trên UI.** LB6 chỉ hẹn giờ động tác bay người ở khung cứu thua và chặn bóng. Ở khung bàn thắng, sút ra ngoài, penalty và đá phạt, động tác (0,58 s) bắt đầu ngay lúc sút. Penalty dài ~1,15 s: thủ môn duỗi hết người ở ~0,34 s, bóng tới ~1,1 s. Anh ta còn trượt đều sang ngang suốt khung thay vì bật người lúc bóng tới.
> - **(2) Bóng đi qua người thủ môn trên màn hình.** Khi vào lưới, engine cho thủ môn bay 68 % quãng ngang tới đường bóng. 17 % bàn thắng thủ môn dừng cách đường bóng < 1,8 m, 9 % < 1 m. Ví dụ penalty đoán đúng hướng, bóng ở 53,2: thủ môn dừng ở ~54,1, bóng đi qua giữa người. Trên sân, hình tròn cầu thủ rộng ~3,8 m (1/18 bề ngang sân), lúc bay người vươn thêm ~0,9 m, nên bóng đi trong ~3,5 m quanh tâm thủ môn trông như lọt qua tay.
> - **(3) Không thấy độ cao.** Engine chọn vùng nhắm có độ cao (góc cao, góc thấp, giữa cao, lốp…) nhưng không gửi cho web. Web vẽ mọi cú sút như nhau (vòng cung 0,4–2,2 m, chạm đất ở vạch vôi), nên cú sút vào góc cao vượt tầm tay trông giống cú sút sệt.

| Mã | Luật |
|---|---|
| GK1 | **Kết quả không đổi:** vào / cứu / bắt dính / ra ngoài vẫn theo xác suất cũ. Chỉ đổi cách vẽ, chỗ thủ môn ở khung bàn thắng, độ cao gửi cho web và nhãn |
| GK2 | **Độ cao cú sút** gửi kèm mọi khung sút (`highlight.shotHeight`: `low` / `mid` / `high` / `chip`). Sút thường lấy theo vùng nhắm: góc cao, giữa cao, cú sút mạnh bổng → cao; góc thấp, giữa thấp, sút sệt, đặt bóng góc xa → thấp; cột gần, cột xa → giữa; lốp → lốp. Penalty, đá phạt: GK5. Có thể bị nâng lên theo GK4. Không ảnh hưởng xác suất |
| GK3 | **Bay người đúng lúc ở mọi cú sút** (vào lưới, ra ngoài, penalty, đá phạt), mở rộng LB6: web hẹn động tác bay người và quãng di chuyển ngang của thủ môn theo lúc bóng tới độ sâu của anh ta; duỗi hết người đúng lúc đó, không bắt đầu ngay lúc sút |
| GK4 | **Vào lưới thì bóng phải vượt tầm với, theo một trong hai cách, nhìn thấy rõ:** (a) **Ngang:** bóng thấp hoặc giữa, đường bóng cách chỗ thủ môn đứng ≥ 3,5 m: anh ta bay người về phía bóng nhưng tâm người dừng cách đường bóng 3,0 m. Con số chọn theo hình vẽ (bán kính hình tròn ~1,9 m + vươn người ~0,9 m): bóng đi sát ngoài đầu ngón tay. (b) **Cao:** bóng cao hoặc lốp, hoặc bóng thấp / giữa đi quá gần chỗ thủ môn đứng (< 3,5 m): vẽ thành cú sút cao (`shotHeight` nâng lên `high`), thủ môn bay người như cũ, bóng bay qua tay anh ta. Với bóng thấp / giữa đi quá gần, GK7 chọn theo tỉ lệ giữa cách này và "đổ sai hướng" |
| GK5 | **Penalty và đá phạt trực tiếp:** thủ môn penalty đoán hướng như cũ (50 ± 6). Vào lưới: đoán sai hướng → bóng giữa, phía kia; đoán đúng và bóng vào góc (42,6 / 57,4, cách tâm 5 m) → ngang (GK4a); đoán đúng và bóng ở 46,8 / 53,2 (cách tâm 2,2 m) → cao, vượt qua tay (GK4b). Penalty bị cứu / ra ngoài → giữa. Đá phạt trực tiếp: sút xoáy → cao, sút căng → giữa; vào lưới thì áp GK4 |
| GK6 | **Web vẽ độ cao:** thấp → sát đất (đỉnh ≤ 0,5 m); giữa → ~1 m khi tới khung; cao → lên dần, ~2,2 m ở vạch vôi, quả bóng vẽ đè lên hình thủ môn, bóng đổ tách xa quả bóng; lốp → vòng cao 4–6 m, rơi xuống ~1,8 m ở vạch vôi, sau lưng thủ môn. Nhãn bàn thắng thêm lý do: "vào góc cao, vượt tầm tay thủ môn" (cao), "lốp qua đầu thủ môn" (lốp), "sát cột, ngoài tầm với thủ môn" (ngang), "sút căng, vượt tầm tay thủ môn" (bóng thấp / giữa bị nâng lên, GK7b), "thủ môn đổ sai hướng" (GK7a). `highlight.goalReason` gửi kèm lý do (`high` / `chip` / `wide` / `power` / `wrong_way`) để app tự viết chữ theo ngôn ngữ đang chọn |
| GK7 | **Đổ sai hướng** (2026-12-22, người dùng: "làm luôn phần thủ môn đổ sai hướng"). Đo 12 trận sau khi có GK4: 35/42 bàn (83 %) được vẽ bóng cao. Lý do: khung thành rộng 7,32 m, nên gần như mọi cú sút trúng đích đều đi qua trong 3,5 m quanh thủ môn; 20/26 bàn nhắm thấp / giữa bị nâng lên cao theo GK4b. Từ nay, bàn thắng nhắm thấp / giữa có đường bóng cách chỗ thủ môn đứng < 3,5 m được vẽ theo **một trong hai cách, chọn theo tỉ lệ**: (a) **đổ sai hướng** (`goalReason: wrong_way`): bóng giữ đúng độ cao đã nhắm; thủ môn bay người sang phía bên kia, tâm người dừng cách đường bóng ≥ 3,0 m; (b) **sút căng** (`goalReason: power`): như GK4b, bóng được nâng lên cao, thủ môn bay đúng hướng, bóng vượt qua tay. **Tỉ lệ đổ sai hướng** = nền theo khoảng cách + chênh lệch chỉ số, chặn trong 0,15–0,70. Nền 0,55 khi đường bóng cách chỗ đứng < 1,2 m (bóng đi thẳng vào chỗ anh ta vừa đứng mà vẫn vào lưới thì thường là anh ta đã đổ người sớm), giảm đều xuống 0,25 ở 3,5 m (gần mép tầm với thì thường đổ đúng hướng và thua vì bóng căng). Cộng (dứt điểm của người sút − phản xạ của thủ môn) × 0,004: hơn 25 điểm thì +0,10, kém 25 điểm thì −0,10. Số ngẫu nhiên lấy từ một hàm băm riêng (hạt giống trận, số khung, người sút), **không rút từ dãy ngẫu nhiên của engine**, nên mọi kết quả và mọi khung sau đó giữ nguyên (GK1) và trận phát lại y hệt. Quãng bay sai hướng: bằng quãng engine đã cho anh ta bay, tối thiểu 1,6 m (để nhìn ra là một pha bay người) và đủ dài để đạt khoảng cách 3,0 m; nếu trong 3,6 m vẫn không đạt thì dùng cách (b). Không áp dụng khi thủ môn không bay người (đứng im vì Kaiser Shot). Penalty giữ lượt đoán hướng riêng của GK5: đoán sai hướng mà vào lưới thì cũng ghi `wrong_way`, hình vẽ không đổi. Đá phạt trực tiếp sút căng vào lưới: xét như cú sút thường |

**Kỳ vọng:** ở bàn thắng thấp / giữa, lúc bóng qua độ sâu của thủ môn tâm người anh ta cách đường bóng ≥ 3,0 m trong 100 % số lần (trừ thủ môn đứng im vì Kaiser Shot); động tác bay người duỗi hết trong ±0,1 s quanh lúc bóng tới; số bàn, số lần cứu thua, số cú sút không đổi (GK1).

**Kỳ vọng của GK7:** bàn thắng "đổ sai hướng": tâm thủ môn cuối khung cách đường bóng ≥ 3,0 m và nằm ở phía bên kia so với chỗ anh ta đứng, trong 100 % số lần; bóng giữ độ cao đã nhắm. So từng khung với bản không có phần thủ môn: chỉ khác vị trí thủ môn ở khung bàn thắng (và khung ăn mừng), độ cao, lý do và nhãn. Trên batch 200 trận: bàn "đổ sai hướng" chiếm 10–30 % số bàn; bàn vẽ bóng cao (cao + sút căng + lốp) giảm từ ~83 % xuống 55–70 %. Tỉ lệ nhạy với chỉ số: cùng một đường bóng, người sút dứt điểm 95 gặp thủ môn phản xạ 60 có tỉ lệ đổ sai hướng cao hơn người sút 60 gặp thủ môn 95.

**Kết quả đo (2026-12-22).** GK1: so từng khung 12 trận giữa bản gốc và bản chỉ thêm phần thủ môn (4 355 khung): 18 khung khác, tất cả chỉ khác vị trí của một cầu thủ (thủ môn bị đánh bại ở 9 khung bàn thắng và 9 khung ăn mừng ngay sau); bàn 41, sút 148, cứu thua 53, việt vị 14, chuyền 1 231 / 1 495 giống hệt. 40 trận, 124 bàn, chia theo `goalReason`: cao 41 (33,1 %), sút căng 34 (27,4 %), đổ sai hướng 28 (22,6 %: 25 lần theo GK7 + 3 lần thủ môn đoán sai hướng penalty), sát cột 21 (16,9 %), lốp 0. Bàn vẽ bóng cao (cao + sút căng + lốp): 75 = 60,5 % (trước GK7: 83 %). 49/49 bàn thấp / giữa có tâm thủ môn cách đường bóng ≥ 3,0 m. Riêng GK7: 58 bàn đủ điều kiện (nhắm thấp / giữa, đường bóng trong 3,5 m, không phải penalty), tỉ lệ trung bình 0,44; 25 lần đổ sai hướng (43 %), 33 lần sút căng, trong đó 3 lần trúng tỉ lệ nhưng phải dùng cách (b) (1 thủ môn không bay người, 2 không đủ chỗ để đạt 3,0 m). Ở 25 lần đổ sai hướng: khoảng cách tâm thủ môn – đường bóng nhỏ nhất 3,02 m; quãng bay 1,60–3,45 m (trung bình 2,13 m); 24 lần bay sang phía bên kia đường bóng, lần còn lại bóng đi thẳng vào chỗ anh ta đứng (lệch 0,01 m) nên bên bay lấy từ hàm băm. Chỉ số dùng: `finish` của người sút, `gkReflex` của thủ môn. Nhãn của engine viết không dấu như mọi nhãn khác ("sut cang, vuot tam tay thu mon", "thu mon do sai huong"…); app tự viết chữ từ `highlight.goalReason`.

**Kết quả đo trên app (2026-12-23, giai đoạn C).** Cùng cách đo như 25.39, 12 trận: 30 bàn (28 có thủ môn bay người), 48 cú sút ra ngoài, 60 pha cứu thua, 11 pha chặn bóng. App giữ `goalReason` ở 30/30 bàn (trước 0/30), `shotHeight` ở 149/149 khung sút. **Hướng bay người (GK7):** động tác lấy theo quãng di chuyển ngang được vẽ của thủ môn khi quãng đó ≥ 0,5 m; ngắn hơn thì theo hướng của engine như cũ. Bàn "đổ sai hướng": bay đúng hướng anh ta di chuyển 6/9 → 9/9; 7/9 bay ra xa phía bóng, 2 bàn còn lại là dứt điểm từ sát đường biên ngang, bóng đi dọc vạch vôi sau lưng thủ môn và cách anh ta 3,02–3,24 m. Mọi bàn có quãng ngang ≥ 0,5 m: 13/16 → 16/16; sút ra ngoài 39/39 và cứu thua 55/55 (không đổi); không khung nào đổi tư thế giữa chừng. Bóng lúc qua thủ môn: "đổ sai hướng" cao 0,22–1,24 m, "sát cột" 0,24–0,35 m, "cao" 2,21–2,36 m. **GK3 giữ nguyên:** duỗi hết người − bóng tới, p10 / p50 / p90 = 0 / 5 / 68 ms, 27/28 trong ±100 ms (lần còn lại +212 ms: bóng tới sau 124 ms, nhanh hơn thời gian duỗi người). Cú sút từ ngang hoặc sau lưng thủ môn (2 bàn): trước đây anh ta nhảy tới chỗ cuối trong 28 ms đầu khung, nay tới nơi lúc bóng gần anh ta nhất (260–296 ms). **Độ cao ở khung cứu thua và chặn bóng (GK6), trung vị trước → sau:** bắt dính bóng cao: đỉnh 0 → 2,14 m, rồi hạ xuống tay thủ môn ở 20 % cuối đường bay (hết khung ở 0 m, khớp với khung sau); bắt dính bóng giữa 0 → 1,21 m, bóng thấp 0 → 0,35 m; đẩy bóng cao: lúc chạm tay 0,51 → 2,25 m; chặn bóng cao: đỉnh 0 → 1,18 m. Sút ra ngoài không đổi (cao 2,2 m ở vạch vôi, vọt xà 3,2 m). **Lý do bàn thắng:** thẻ "Bàn thắng!" hiện tên người ghi bàn và một dòng viết từ `goalReason` theo ngôn ngữ đang chọn (`match.goalReason.*`), giữ suốt khung ăn mừng; khi có lý do thì thẻ không hiện nhãn của engine (nhãn đó đã chứa lý do, viết không dấu), bàn không có lý do hiện nhãn của engine như cũ. Lốp: không có lần nào trong 12 trận (0/124 bàn ở 40 trận), nên đường bóng lốp và dòng chữ của nó chưa được đo trên khung thật. Chưa xem trên máy thật.

### 25.41 Người cầm bóng: đã di chuyển là chạy nhanh

> Đặc tả viết trước khi code (2026-12-22). Phản hồi: "các cầu thủ cầm dẫn banh di chuyển => luôn luôn lựa chọn chạy nhanh => hiện tại còn 1 vài tình huống cầu thủ chạy chậm nhìn khựng. Chỉ 1 vài case đặc biệt mới chạy chậm hay đứng im". Đo 8 trận (tốc độ hiển thị của người cầm bóng ở các khung anh ta tiếp tục giữ bóng, 63 khung / trận): p10 1,87 / p50 4,65 / p90 6,22 m/s; **25 %** số khung ở 1–3,5 m/s; khung "dẫn bóng" thường (78 % số khung) cũng có 20 % ở 1–3,5 m/s. Chuỗi "nhanh – dưới 2 m/s – nhanh": 7 trên 198 bộ ba khung (0,9 lần / trận), gần như đều là khung dẫn bóng đầu tiên ngay sau khi nhận bóng, đối thủ gần nhất cách 7–15 m. Nguyên nhân:
> - Mỗi khung chỉ tính **một** bước di chuyển, và mỗi bước người dẫn bóng chỉ khép 52 % khoảng cách tới tốc độ mong muốn; tới điểm nhận bóng là vận tốc bị đặt về 0. Khung dẫn bóng đầu tiên vì vậy chỉ đạt ~52 % tốc độ, khung thứ hai ~77 %.
> - Thể lực nhân thẳng vào tốc độ (thể lực 70 → 0,72): cuối trận người dẫn bóng mất gần một phần ba tốc độ.
> - Phanh trong 6,2 đơn vị quanh điểm đích: qua người (điểm đích cách 2–4 đơn vị) và vượt pha tắc (3,4–4,2 đơn vị) luôn nằm trong vùng phanh.
> - Nhận bóng khi đang chạy về phía khung thành nhà rồi dẫn ngược lên: cú quay 180° giữ lại 32 % đà ngược chiều, khung đó chỉ đi được ~1 m.

| Mã | Luật |
|---|---|
| CB1 | **Có lệnh đưa bóng đi là chạy nhanh.** Khung dẫn bóng, khung qua người, khung vượt pha tắc / xoạc (engine giao cho người cầm bóng một điểm đích với trạng thái DRIBBLE) → anh ta chạy dáng chạy nhanh (25.36 MS2: 80 % nước rút × chỉ số tốc độ × hệ số thể lực MS7a 0,86–1,02) nhân phần rê bóng của CS1 (0,80 + 0,12 × rê bóng/100). Mệt chỉ mất vài phần trăm tốc độ, không mất một phần ba |
| CB2 | **Xuất phát ngay:** mỗi khung khép 0,66 + 0,20 × (tăng tốc + rê bóng)/200 khoảng cách tới tốc độ dẫn bóng (chỉ số 50 → 0,76; 70 → 0,80; 90 → 0,84; trước 0,52 cho mọi người). Ai cũng chạy được ngay, chỉ số tốt thì vào tốc độ sớm hơn |
| CB3 | **Không phanh trước điểm dẫn bóng:** điểm đích của một khung dẫn bóng là chỗ đẩy bóng tới, không phải chỗ dừng. Chỉ giảm tốc trong 1,5 đơn vị cuối (trước 6,2) và tới nơi vẫn giữ 70 % đà, khung sau chạy tiếp |
| CB4 | **Quay người có bóng:** cú chạm bóng triệt tiêu phần đà ngược với hướng mới (trước giữ lại 32 %); đổi hướng nhẹ ít mất tốc độ như MS7c; cái giá của cú rẽ (tốc độ mong muốn giảm tới 30 %, tăng tốc chậm hơn 0,14) nhân (1 − 0,5 × rê bóng/100): rê bóng 40 trả 80 % cái giá, rê bóng 95 trả 52 %. Quay 180° vẫn chậm hơn chạy thẳng nhưng không đứng lại |
| CB5 | **Các ca đặc biệt được chậm hoặc đứng yên** (không có lệnh đưa bóng đi): chờ đồng đội di chuyển / giữ bóng cho đội hình lên (quyết định wait, hold: che bóng, nhích 1–2 m); nhận bóng vào chân khi đứng đón; đang quay gắt (CB4); vừa bị tắc mất bóng, bị phạm lỗi, loạng choạng sau va chạm; bóng chết, thủ môn ôm bóng; điểm dẫn bị cắt ngắn vì sát đường biên. Các ca này giữ cách tính cũ (CS1 với thể lực nhân thẳng, tăng tốc 0,52, phanh 6,2 đơn vị) và không vượt tốc độ ở CB1 |
| CB6 | Skill rê bóng (Magic / Lightning Dribble) giữ cách vẽ riêng (DS4). Tương quan với hàng thủ giữ như cũ: người áp sát chính chạy 0,78 dáng của mình, người dẫn bóng 0,80–0,92 |

**Mục tiêu:** ở các khung tiếp tục giữ bóng, dưới 10 % ở 1–3,5 m/s (trước 25 %) và các khung đó là ca đặc biệt CB5 hoặc cú quay người; khung "dẫn bóng" thường p10 ≥ 3,5 m/s; không còn chuỗi "nhanh – dưới 2 m/s – nhanh"; bàn / trận trong khoảng mục tiêu 2,2–3,2; tắc bóng, phạm lỗi, cắt bóng không lệch quá ±20 %.

**Kết quả (8 trận cùng hạt giống; "trước" = commit b1343f9; "sau" gồm cả 25.36 bản 3):**

| Chỉ số (khung tiếp tục giữ bóng) | Trước | Sau |
|---|---|---|
| Tốc độ p10 / p50 / p90 (m/s) | 1,87 / 4,65 / 6,22 | 3,57 / 5,73 / 6,79 |
| Dưới 1 m/s / 1–3,5 m/s / từ 5 m/s | 2 / 25 / 40 % | 0 / 8 / 74 % |
| Khung "dẫn bóng" thường p10 / p50 / p90 | 2,55 / 4,79 / 6,01 | 4,14 / 5,76 / 6,62 |
| … ở 1–3,5 m/s | 20 % | 4 % |
| Khung qua người: p50; ở 1–3,5 m/s | 2,28; 66 % | 3,51; 47 % |
| Khung vượt pha tắc: p50; dưới 1 m/s | 3,45; 16 % | 3,22; 0 % |
| Chuỗi nhanh – dưới 2 m/s – nhanh | 7 / 198 (3,5 %) | 0 / 251 |

Khung còn chậm sau khi sửa: qua người (đổi hướng sát đối thủ, điểm đích chỉ cách 2–4 đơn vị), chờ đồng đội (CB5), quay người (CB4).

**Batch 200 trận (25.36 bản 3 + 25.41; baseline cũ lưu 2026-12-21):**

| Chỉ số / trận | Baseline cũ | Sau |
|---|---|---|
| Bàn | 2,04 | 2,60 |
| Cú sút | 9,48 | 11,25 |
| Trúng đích | 5,44 | 6,95 |
| Cứu thua | 3,40 | 4,36 |
| Quyết định trong vòng cấm | 3,80 | 4,43 |
| Tắc bóng | 8,22 | 7,45 |
| Phạm lỗi | 4,45 | 4,01 |
| Cắt bóng | 24,6 | 23,1 |
| Việt vị | 1,22 | 1,24 |
| Phạt góc | 1,03 | 1,19 |
| Tỉ lệ chuyền thành công | 0,820 | 0,825 |
| Tỉ lệ hoà | 0,295 | 0,285 |

Bàn thắng vào khoảng mục tiêu 2,2–3,2 (trước đó thấp hơn): người dẫn bóng không còn khựng nên vào được vòng cấm nhiều hơn (+17 % quyết định trong vòng cấm), cú sút +19 %. Tắc bóng −9 %, phạm lỗi −10 % (người dẫn bóng khó bị bắt kịp hơn một chút), trong ngưỡng ±20 %.

### 25.42 Có cơ hội rõ ràng thì sút, không chuyền (2026-12-25)

> Phản hồi (issue.md 25-12-2026): gần khung thành cầu thủ lại chuyền thay vì sút, bỏ lỡ cơ hội rõ ràng. Đo 300 trận: trong các quyết định có cơ hội rõ ràng chỉ 65,7 % là sút, 12,7 % là chuyền; 119 trong 142 đường chuyền đó đưa bóng tới một cơ hội **kém hơn**. Nguyên nhân:
> - Điểm cú sút gần như chạm trần từ xG 0,08: cơ hội nào cũng khoảng 95–97 điểm. Đường chuyền thì vẫn được cộng điểm cho cơ hội của đồng đội (98–106), dù cơ hội đó kém hơn.
> - Luật S1 (dẫn tiếp để sút gần hơn) trừ tới 46 điểm của cú sút, nên đường chuyền thắng thay vì pha dẫn bóng.

| Mã | Luật |
|---|---|
| CC1 | **Cơ hội rõ ràng** tính theo xG của cú sút đang có: bắt đầu từ 0,12, đủ từ 0,26, tăng dần ở giữa |
| CC2 | **Nhận ra nên sút** là một lần rút: 0,86 + 0,06 × (dứt điểm − 50)/50 + 0,06 × (nhận thức tấn công − 50)/50 − 0,06 × bị áp sát − 0,12 × (thiên hướng kiến tạo − 1), kẹp 0,60–0,98. Ai cũng thường nhận ra, chỉ số chỉ làm lệch |
| CC3 | **Đường chuyền bỏ phí cơ hội** bị trừ tới 40 điểm. Đường chuyền đáng khi (tỉ lệ tới chân × xG của người nhận) hơn xG của mình ít nhất 0,03: khi đó không bị trừ. Kém hơn mốc đó 0,1 thì trừ đủ. Vì vậy chuyền ngang cho đồng đội trước khung thành trống vẫn xảy ra |
| CC4 | **"Sút luôn" (BL11)** cao hơn ở cơ hội tốt: 0,55 ở xG 0,20 và 0,82 từ 0,35 (trước 0,38 và 0,40). Sút xa giữ như cũ |

**Kết quả (300 trận cùng hạt giống):**

| Chỉ số | Trước | Sau |
|---|---|---|
| Quyết định khi có cơ hội rõ ràng: sút / chuyền | 65,7 % / 12,7 % | 75,8 % / 3,8 % |
| … trong 11 m: sút / chuyền | 80,8 % / 11,7 % | 92,2 % / 3,3 % |
| Cơ hội rõ ràng kết thúc bằng sút / chuyền | 79,3 % / 12,7 % | 92,0 % / 3,9 % |
| Chuyền khi đồng đội có cơ hội hơn hẳn (≥ 0,05 xG) | 49,1 % | 50,0 % |

**Cả ba thay đổi 16.3, 16.4 và 25.42, mỗi trận:**

| Chỉ số | Trước (300 trận) | Sau (300 trận) | Trước (200 trận, hạt giống baseline) | Sau (200 trận) |
|---|---|---|---|---|
| Bàn | 2,31 | 2,49 | 2,36 | 2,26 |
| Cú sút / trúng đích | 12,8 / 5,5 | 13,1 / 5,7 | 12,9 / 5,4 | 13,6 / 5,6 |
| Phạm lỗi | 10,8 | 10,5 | 10,7 | 10,2 |
| Thẻ vàng | 2,32 | 2,27 | 2,25 | 2,12 |
| Thẻ đỏ | 0,15 | 0,33 | 0,16 | 0,32 |
| Penalty (ngoài vòng cấm) | 0,42 (31 quả) | 0,22 (0) | 0,41 (22 quả) | 0,18 (0) |

Bàn thắng gần như không đổi: cơ hội rõ ràng được sút nhiều hơn, còn penalty ít đi một nửa. Baseline `test/fixtures/sim-baseline.json` đã ghi lại ngày 2026-12-25. Test: `match-goal-chances.test.js`.

### 25.43 Bù giờ (2026-12-25)

> Phản hồi: trận đấu chưa hiện thời gian bù giờ. Engine lúc đó chưa có bù giờ: đồng hồ dừng ở 90:00, phần đá thêm (25.16) không ai thấy.

| Mã | Luật |
|---|---|
| BG1 | **Đếm thời gian mất** của từng hiệp, tính bằng giây thi đấu: mỗi hiệp mất sẵn 20; bàn thắng 35; phạt đền 40; thẻ đỏ 40; thẻ vàng 15; một lượt dừng để thay người 25 (dù thay mấy người); phạm lỗi 6; phạt góc 5; phát bóng lên 3; ném biên 2 |
| BG2 | **Bảng bù giờ** hiện khi đồng hồ tới 45:00 và 90:00, là số phút nguyên: thời gian mất cộng sai số của trọng tài (±30 giây, theo seed), làm tròn. Hiệp 1 từ 1 đến 5 phút, hiệp 2 từ 2 đến 8 phút. Đã hiện thì không đổi nữa |
| BG3 | **Thổi còi:** hiệp đá đủ số phút trên bảng rồi mới xét luật 25.16 (pha tấn công, phạt đền...), nên có thể đá quá bảng tối đa 2 phút (E7), trừ phạt đền phải đá xong |
| BG4 | **Hiển thị:** đồng hồ đứng ở 45:00 / 90:00, bên cạnh là ô "+1:24"; dòng trạng thái "Hiệp 2, bù giờ 4 phút"; bảng "Bù giờ 4 phút" hiện trên sân khoảng 2 giây; sự kiện và bàn thắng ghi phút dạng 90+2' |

- Dữ liệu: `snapshot.addedTime = { half, lostSeconds, minutes }`, `minutes` là `null` khi bảng chưa hiện. Trận lưu từ trước không có trường này: đếm từ khung tiếp theo.
- Phút ra sân của cầu thủ vẫn tính cả trận là 90 phút (7.9 NR3).
- File: `match/match-added-time.util.ts` (server), `match/addedTime.ts` (mobile). Test: `match-added-time.test.js`.

**Kết quả:** bảng trung bình 2,1 phút ở hiệp 1 và 2,3 phút ở hiệp 2 khi không thay người; có ghế dự bị (32 trận) hiệp 1 từ 1 đến 4, hiệp 2 từ 2 đến 6. Batch 200 trận cùng hạt giống, trước và sau: 375 và 392 khung, 317 và 329 giây xem mỗi trận; bàn 2,26 và 2,39; cú sút 13,6 và 14,0; phạm lỗi 10,2 và 10,6; tỉ lệ chuyền thành công giữ 0,825. Các chỉ số tăng theo độ dài trận. Baseline đã ghi lại.

### 25.44 Bài di chuyển phối hợp: kéo người kèm để mở khoảng trống (2026-12-29)

> Đặc tả của plan.md Phase 56. Mục 25.44–25.50 dùng chung một nguyên tắc: **không cầu thủ nào tự hỏi "tôi nên chạy đến đâu?"**. Đội đọc sân một lần (25.48), chọn một ý đồ chung, rồi mới chia vai. Chỉ số của từng người chỉ quyết định anh ta nhận ra và làm tốt đến đâu. Mọi bước đều là xác suất, tất định theo seed.
>
> Trạng thái: ✅ đã vào engine, có test. Số đo của từng luật nằm ở mục đó; bảng tổng và số cả trận ở cuối 25.50.

Một bài có ba vai: **người nghi binh** kéo người kèm đi, **người chạy** lao vào chỗ vừa trống, **người có bóng** chuyền cho ai mà hàng thủ bỏ ngỏ.

| Bài | Nghi binh | Người chạy |
|---|---|---|
| Lùi rồi xộc lên (`drop_and_run`) | Tiền đạo lùi về phía bóng | Đồng đội chạy vào chỗ trung vệ vừa rời |
| Kéo ra biên (`wide_drag`) | Cánh kéo hậu vệ biên ra sát đường biên | Tiền vệ vào hành lang trong |
| Kéo vào trong (`inside_drag`) | Cánh bó vào trong | Hậu vệ biên vòng ra ngoài |
| Chạy chéo (`cross_runs`) | Một tiền đạo kéo trung vệ sang bên | Người kia vào chỗ đó |
| Cột gần (`near_post`) | Chạy cắt cột gần | Người băng vào phía sau |
| Mở đường chuyền (`lane_opener`) | Tiền vệ kéo người kèm khỏi đường bóng | Tiền đạo nhận bóng xuyên tuyến |
| Dồn một bên, đổi cánh (`overload_switch`) | Nhóm phối hợp ngắn ở một bên | Cánh đối diện chờ một mình |

| Mã | Luật | Trạng thái |
|---|---|---|
| MP1 | **Khởi động:** mỗi lượt quyết định có xác suất từ khả năng đọc tấn công của hai người. Người có bóng bị áp sát còn 40 %, đang phản công còn 50 %. Một bài kéo dài tối đa 6 khung | ✅ |
| MP2 | **Điều kiện hình học:** nghi binh có đối thủ trong 12 m; người chạy cách khoảng trống 5–26 m. Bài được chọn theo xác suất, nghiêng về bài đáng giá hơn và bài hợp ý đồ của đội (TR4) | ✅ |
| MP3 | **Đúng nhịp:** người chạy chỉ xuất phát khi người kèm đã bị kéo ít nhất 2 m, hoặc sau 2 khung theo khả năng tự đọc. Luôn giữ phía hợp lệ của vạch việt vị | ✅ |
| MP4 | **Hậu vệ có quyền chọn:** xác suất đi theo từ 12 đến 92 %. Đọc trận tốt thì ít bị lừa; nghi binh giỏi và lối kèm người làm tăng, kèm khu vực làm giảm. Anh ta không rời vị trí quá 20 đv | ✅ |
| MP5 | **Đường chuyền:** người có bóng đọc được bài (theo tầm nhìn, giảm khi bị ép) thì tăng điểm cho người chạy theo độ trống; nghi binh không ai theo thì chính anh ta là phương án tốt | ✅ |
| MP6 | **Hàng thủ đọc theo khung trước**, nên luôn có một nhịp phản xạ | ✅ |
| MP7 | Style Dummy Runner, Deep-Lying Forward, Hole Player làm bài xuất hiện nhiều hơn; chỉ đạo ở lại phía sau làm giảm | ✅ |

- File: `match-movement-play.util.ts`.
- Đo ở bản nháp (36 trận): 16,9 bài mỗi trận cho cả hai đội; người kèm đi theo 51 %, bị kéo 5,2 m khi theo so với 2,5 m khi không; bóng tới người chạy ở 17 % số bài, tới nghi binh ở 23 %.

### 25.45 Phòng ngự theo nhóm (2026-12-29)

Một chỗ duy nhất chia vai cho cả hàng thủ: ai áp sát, ai vây thêm, ai bọc, ai săn bóng, ai chặn đường chuyền, ai bước lên. Mỗi người một việc, không hai người nhận cùng một việc. Vây hai người, chặn đường chuyền và bẫy việt vị là quyết định chung, gieo một lần cho cả đội mỗi 6 khung; chỉ số cá nhân quyết định xuất phát nhanh hay chậm.

| Mã | Luật | Trạng thái |
|---|---|---|
| DM1 | **Vây hai người ở biên:** bóng cách trục giữa từ 21 đv và cách khung thành tối đa 62 đv. Người thứ hai chặn phía trong. Cánh được hỏi trước, mỏ neo sau; trung vệ chỉ sang khi ở gần và bóng đã ngang hàng thủ. Đang bị phản công thì hàng thủ không tham gia. Xác suất từ pressing, sự cần cù, khả năng đọc và thể lực (5–92 %) | ✅ |
| DM2 | **Che đường chuyền (cover shadow):** người áp sát đứng trên đường chuyền nguy hiểm nhất mà anh ta kịp tới; không có thì áp sát như thường. Xác suất 50 % cộng theo khả năng đọc, tối đa 95 % | ✅ |
| DM3 | **Bọc lót:** luôn chỉ định một người, kể cả khi bóng đang bay. Hậu vệ cạnh người vừa bước ra trượt sang, trừ khi đang có đối thủ trong 8 đv. Có xuất phát ngay hay không là xác suất từ khả năng đọc, sự cần cù và thể lực | ✅ |
| DM4 | **Bẫy việt vị:** tín hiệu là chuyền về, chuyền ngang dài, hoặc người cầm bóng bị khoá. Không gọi khi bóng cách khung thành dưới 34 đv, khi bị phản công hoặc có người đang lao xuống sát hàng thủ. Xác suất từ độ cao hàng thủ và khả năng đọc, tối đa 75 %. Mỗi hậu vệ có 3–20 % nghe chậm và làm đối thủ hết việt vị | ✅ |
| DM5 | **Mất bóng, 6 khung đầu:** một người săn bóng, tối đa hai người bước vào đường chuyền, mỗi người một đối thủ. Mỏ neo giữ vị trí trước hàng thủ. Xác suất từ phản pressing, sự cần cù, thể lực và khả năng đọc | ✅ |

- File: `match-defensive-pairs.util.ts`, gọi từ `match-defensive-ai.util.ts`. Test: `match-defensive-pairs.test.js`. "DM" ở đây là mã luật, không phải vị trí tiền vệ phòng ngự.
- **Tăng nhưng chưa đạt mốc:** người thứ hai thường xuất phát cách 10–13 m, chạy được khoảng 3,5 m mỗi khung, còn phần lớn pha bóng ở biên chỉ kéo dài 1–3 khung. Đặt xác suất lên 100 % cũng không cải thiện rõ.
- **Bẫy việt vị:** được gọi khoảng 9 lần mỗi trận, khoảng 2 lần có người nghe chậm. Cả hàng cùng bước lên từ 1,5 m trong một khung: 3,4 lần mỗi trận (12 trận), trước là 2,3 (16 trận); mẫu nhỏ nên chưa chắc là tăng thật.

### 25.46 Tấn công biên (2026-12-29)

| Mã | Luật | Trạng thái |
|---|---|---|
| WA1 | **Hậu vệ biên tham gia** theo xác suất từ khả năng đọc, thể lực, mức mạo hiểm, chỉ đạo cá nhân và ý đồ của đội. Khi đội đã chọn dồn biên, anh ta xuất phát từ lúc bóng còn ở trong | ✅ |
| WA2 | **Ngoài hay trong:** cánh bám biên thì anh ta vào hành lang trong (underlap), cánh đã bó vào thì vòng ngoài (overlap) | ✅ |
| WA3 | **Bù chỗ:** một DM/CM lùi vào khoảng trống anh ta để lại | ✅ |
| WA4 | **Cột gần:** bóng ở biên gần vạch cuối sân thì một tiền đạo tấn công cột gần | ✅ |
| WA5 | **Dùng người vừa lên:** thêm điểm cho đường chuyền tới hậu vệ biên đã ngang hoặc vượt bóng, theo độ trống | ✅ |
| WA6 | **Trung vệ có bóng:** cả hai hậu vệ biên cùng mở rộng | ✅ |
| WA7 | **Cánh chờ:** đọc được pha chạy từ phía sau (tối đa 18 m) thì giữ bóng hoặc dẫn vào trong, trừ khi bị áp sát quá chặt | ✅ |

- File: `match-wide-attack.util.ts`.
- **Kết quả:** khung có hậu vệ biên ngang hoặc vượt bóng khi cánh có bóng tăng từ 6 % lên 9–12 %. Trong 4 khung sau khi cánh nhận bóng, anh ta lên ngang điểm nhận ở 43–44 % số lần (trước 40–41 %), 53 % khi đội có ý đồ dồn biên. Khi anh ta đang lên, cánh giữ hoặc dẫn bóng ở 56 % số khung.
- **Chưa đạt mốc 50 %:** cánh thường nhận bóng ở xa hậu vệ biên 20–35 m, giữ trung bình 1,1–1,4 khung, và một nửa số lần đội mất bóng trong 4 khung đó.

### 25.47 Hoán đổi vị trí (2026-12-29)

| Mã | Luật | Trạng thái |
|---|---|---|
| RO1 | Hai người cách nhau tối đa 24 m đổi việc khi đổi thì cả hai chạy ít hơn ít nhất 4 m. Cặp được phép: W–ST, W–AM, ST–AM, CM–AM, CM–DM, CM–W, FB–W | ✅ |
| RO2 | Xác suất từ khả năng đọc của hai người, quãng đường tiết kiệm và ý đồ của đội | ✅ |
| RO3 | Giữ 14 khung, chỉ khi đội có bóng. Mất bóng thì ai phòng ngự khu của người nấy | ✅ |

- File: `match-rotation.util.ts`.

### 25.48 Đội đọc sân và chọn ý đồ chung (2026-12-29)

| Tầng | Câu hỏi | Nơi trả lời |
|---|---|---|
| 1. Chiến lược đội | Đang ở trạng thái nào, nên làm gì cùng nhau? | 25.48 |
| 2. Phối hợp nhóm | Ai tham gia, mỗi người giữ vai gì? | 25.44–25.47, 25.49 |
| 3. Quyết định cá nhân | Có nhận ra và làm được không? | Xác suất từ chỉ số |
| 4. Di chuyển | Chạy nhanh, chậm, đổi hướng ra sao? | Mục 9 |

| Mã | Luật | Trạng thái |
|---|---|---|
| TR1 | **Một bức tranh cho cả đội** ở mỗi khung quyết định: giai đoạn (phát động, triển khai, tấn công), bóng, mức bị ép, khối đối thủ (độ cao hàng thủ, khoảng cách tuyến, bề rộng, tỉ lệ người sau bóng), quân số hai cánh, số người dư phía sau bóng | ✅ |
| TR2 | **Bản đồ kiểm soát** 8 × 12 ô: ô thuộc về đội có người tới trước, tính theo tốc độ, hướng đang chạy và thời gian phản xạ | ✅ |
| TR3 | **Chọn một ý đồ**, giữ 8 khung, bỏ sớm khi nó kém hợp hơn hẳn so với lúc chọn: phản công, dồn biên, đổi cánh, kéo giãn, lấp vòng cấm, giữ bóng. Đội đọc trận tốt chọn đúng thường xuyên hơn; lối chơi HLV làm nghiêng lựa chọn. **Phản công chỉ mạnh khi đối phương chưa về khối**, không chỉ vì vừa đoạt được bóng | ✅ |
| TR4 | **Ý đồ chia việc:** đổi tần suất bài (25.44), pha lên của hậu vệ biên và vị trí nền của anh ta (25.46), hoán đổi (25.47), điểm đường chuyền. Phía sau bóng ít người dư thì ít người được rời vị trí | ✅ |

- File: `match-team-read.util.ts`. Ý đồ đi kèm `attackingIntent.teamIdea` từ khung này sang khung sau. Test của 25.44 và 25.46–25.48: `match-team-movement.test.js`.

### 25.49 Bài phối hợp khi bóng chết (2026-12-29)

> Mục 17 vẫn đúng cho phần xếp người, hàng rào và phạt góc ngắn. Mục này thêm các **bài** để tình huống cố định không lặp lại một kiểu. Cả đội chọn bài ở khung chuẩn bị; bài được lưu trong `snapshot.setPieceRoutine` (không gửi cho app) nên phát lại từ giữa trận vẫn đúng.

| Mã | Luật | Trạng thái |
|---|---|---|
| BC1 | **Chọn bài phạt góc** theo xác suất: cột gần rồi nối, cột xa, chặn người, trả về rìa vòng cấm, đá ngắn. Trọng số từ người đá, người đánh đầu, người sút và hậu vệ đang giữ khu đó. Người đá đọc trận tốt chọn đúng bài thường hơn | ✅ |
| BC2 | **Di chuyển theo bài:** nghi binh chạy trước, người chính vào điểm rơi, người đến muộn đi được 55 % quãng đường, người chặn đứng cản người kèm. **Một người không có nhiệm vụ chờ bóng hai** ở rìa vòng cấm. Ít nhất hai người ở lại chống phản công | ✅ |
| BC3 | **Đá phạt tạt** (≤ 45 m, không ở vị trí sút): cột gần, cột xa hoặc tuyến hai. Hàng thủ giữ một vạch, người chạy xuất phát ngang vạch đó | ✅ |
| BC4 | **Ném biên:** một người kéo người kèm đi, người khác vào chỗ trống, theo xác suất từ khả năng đọc của hai người. Người ném tránh ném xuyên qua đối thủ | ✅ |
| BC5 | **Phòng ngự đọc bài** với xác suất 10–88 % từ khả năng đọc, giảm khi người đá tinh. Đọc được thì bám sát và tranh bóng tốt hơn | ✅ |

- File: `match-setpiece-routine.util.ts`. Test: `match-setpiece-routine.test.js`.
- **Phạt góc** (2 712 lần, cùng tình huống, trước → sau): bàn trong 6 khung 3,9 → 3,5 % (mức của mục 30 BL7 là 3–4 %); có cú sút 46 → 37 %. Các bài: cột gần 24 %, cột xa 22 %, đá ngắn 20 % (thực sự đá ngắn khoảng 10 %), chặn người 18 %, rìa vòng cấm 17 %.
- **Có người ở cột gần / cột xa / chờ bóng hai khi bóng treo vào** (20 trận): 28 / 34 / 98 % → 100 / 61–71 / 87–92 %.
- **Đá phạt tạt** (1 920 lần): thắng bóng 35 → 38 %, bàn trong 6 khung 6,6 → 5,7 %. **Ném biên** (1 620 lần): còn giữ bóng sau 3 khung 63 → 66 %, bị cắt ngay 8 → 13 %.

### 25.50 Đội thích nghi trong trận (2026-12-29)

> Phản ứng theo tỉ số và thời gian nằm ở `match-flow.util.ts`. Mục này là phần học từ diễn biến trận.

| Mã | Luật | Trạng thái |
|---|---|---|
| TA1 | **Nhớ kết quả từng ý đồ và từng cánh:** ý đồ tính theo số mét đưa bóng lên, cú sút, mất bóng; cánh tính chủ yếu theo độ sâu đưa bóng tới. Mỗi pha mới làm các pha cũ phai 6–7 % | ✅ |
| TA2 | **Đội có bóng** nghiêng về ý đồ và cánh đang hiệu quả. Có giới hạn, và phần nghiêng mất dần khi một cách đã chiếm 50–80 % số pha | ✅ |
| TA3 | **Đội phòng ngự** dịch cả khối về cánh đang bị đánh, tối đa 5 đv, nên cánh kia hở hơn | ✅ |
| TA4 | Tin vào ký ức nhanh hay chậm là do khả năng đọc trận. Bộ nhớ nằm ở `snapshot.teamMemory` (khoảng 730 byte, không gửi cho app); trận lưu từ trước không có trường này vẫn đá tiếp được | ✅ |

- File: `match-team-memory.util.ts`. Test: `match-team-memory.test.js`.
- **Đo với một đội có cánh hơn hẳn** (120 trận): tỉ lệ đánh vào cánh yếu của đối phương ở hiệp 1 tăng từ 59,8 lên 63,2 %. Ở hiệp 2 là 59,4 %, bằng khi tắt, vì đối phương cũng đã dịch sang che. Chưa chứng minh được rằng đội tấn công nghiêng mạnh dần theo thời gian.

**Hành vi trước và sau Phase 56** (35 trận mỗi seed, 20261216 / 20261217). Mốc là mục tiêu tự đặt để chỉnh, không phải số liệu bóng đá thật:

| Tình huống | Trước | Sau | Mốc | Đạt |
|---|---|---|---|---|
| Trung vệ có bóng: cả hai hậu vệ biên mở rộng | 54 / 36 % | 55 / 42 % | ≥ 60 % | Chưa |
| Trung vệ có bóng: có DM/CM trong 18 m | 75 / 76 % | 79 / 77 % | ≥ 80 % | Gần đạt |
| Tiền vệ có bóng: từ 2 người hỗ trợ trong 18 m | 95 / 96 % | 92 / 96 % | giữ | ✅ |
| Cánh có bóng ở 1/3 cuối: tiền đạo ở cột gần | 19 / 17 % | 32 / 32 % | ≥ 30 % | ✅ |
| Cánh có bóng: hậu vệ biên ngang hoặc vượt bóng | 6 / 6 % | 9 / 10 % | – | Tăng |
| Cánh nhận bóng: hậu vệ biên lên ngang điểm nhận trong 4 khung | 40 / 41 % | 45 / 42 % | ≥ 50 % | Chưa |
| Cánh kia giữ độ rộng | 78 / 72 % | 74 / 68 % | giữ | Giảm 4 điểm |
| Vây hai người ở biên | 4 / 5 % | 10 / 10 % | ≥ 15 % | Chưa |
| Người áp sát che được một đường chuyền | 24 / 24 % | 29 / 29 % | ≥ 35 % | Chưa |
| Có người bọc sau người áp sát | 50 / 52 % | 57 / 57 % | ≥ 60 % | Gần đạt |
| Mất bóng: có người áp sát trong 5 m | 48 / 47 % | 50 / 54 % | ≥ 60 % | Chưa |
| Khung có cặp đang hoán đổi vị trí | 0 % | 9 / 10 % | có | ✅ |

**Cả trận** (200 trận mỗi seed, trước → sau): bàn 2,46 → 2,23 và 2,51 → 2,30; cú sút 13,7 → 12,9 và 14,0 → 12,9; phạt góc 2,70 → 2,39 và 2,50 → 2,46; việt vị 0,65 → 0,63 và 0,66 → 0,67; phạm lỗi 11,0 → 11,4 và 11,0 → 11,5; thẻ đỏ 0,32 → 0,31 và 0,29 → 0,39; chuyền thành công 0,821 → 0,830 và 0,828 → 0,830. Bàn thắng giảm khoảng 9 %, còn trong khoảng 2,2–3,2 nhưng sát ngưỡng dưới.

**Phát lại qua Redis:** ý định của cầu thủ có khoá mang giá trị `undefined` thì ghi đè khi gộp, nhưng khoá đó mất khi khung được lưu thành JSON, nên trận trực tiếp và bản phát lại đôi khi lệch nhau (có từ trước Phase 56: 1 trong 8 trận). `extractPositionState` nay bỏ các khoá này: 0 trong 28 trận lệch. Test: `match-determinism.test.js`.

### 25.51 Phá bóng và cắt bóng: chậm hơn, có quỹ đạo rõ (2026-12-29)

> Đặc tả viết trước khi code (issue.md 29-12-2026). Mở rộng 25.23 (BF1–BF8) và 25.37 (LB6–LB7). Đo 24 trận bằng chính mã chuyển động của app:
> - **Cắt đường chuyền và giữ được bóng:** ngay ảnh đầu tiên bóng nhảy cóc về chân hậu vệ, trung bình 8,5 m (10 % số lần quá 18 m), nên không thấy bóng bay tới và không thấy cú cắt.
> - **Hậu vệ chạm bóng rồi bóng bật ra** (P4, A3): app kéo anh ta tới chỗ chạm bóng cho kịp, 10 % số lần nhanh hơn 20 m/s. Thủ môn đấm bóng từ phạt góc: khoảng 108 m/s.
> - **Đánh đầu phá từ phạt góc:** khung cố định 0,46 s, bóng đi khoảng 33 m/s, nằm sát đất, rồi còn 1,8 m/s và dừng.
> - Đánh đầu phá sau tranh chấp, từ đá phạt và thủ môn đấm không mang tốc độ lăn, nên bóng chạm đất chỉ lăn thêm 1–3 m. Bóng tự do sau A3 đứng im 28 % thời gian, sau A6 50 %.

| Mã | Luật | Chỉ số và tỉ lệ |
|---|---|---|
| CB1 | **Một cách tính cho mọi cú phá bóng:** bằng chân (C1–C13), đánh đầu (A3/A4) khi bóng đang bay, sau tranh chấp trên không, từ phạt góc, từ đá phạt, và thủ môn đấm bóng (A6). Thời lượng khung luôn tính từ quãng đường và tốc độ, không có khung cố định | – |
| CB2 | **Bóng phá ra chậm hơn** để hai đội kịp chạy tới (thay số của BF2, BF3) | Bằng chân 13–18 m/s theo chất lượng phá bóng (trước 16–24). Đánh đầu 9–13 m/s theo sức không chiến (trước 11–17, phạt góc khoảng 33). Thủ môn đấm 10–13 m/s theo tầm với. Sai lệch ngẫu nhiên như cũ |
| CB3 | **Chạm đất thì nảy và lăn tiếp:** mọi cú phá mang tốc độ lăn (BF6: giữ 40–60 %), chậm dần theo BF7. App vẽ thêm hai lần nảy thấp dần | Ngẫu nhiên có seed |
| CB4 | **Bóng bật khỏi chân hoặc người** (P2, P4, AD5, AD7) và bóng văng ra sau tranh chấp cũng lăn tiếp bằng tốc độ còn lại, không dừng khi còn đà. Chuyền sệt hỏng giữ cách lăn hiện tại (BF8) | 60 % tốc độ trong khung |
| CB5 | **Bóng lăn qua vạch:** bóng phá ra đang lăn được lăn qua vạch rồi mới tính ra ngoài, không dừng trước vạch. Bóng bay ra ngoài chậm dần ở cuối thay vì dừng đột ngột | – |
| CB6 | **Điểm chạm bóng:** khung có người chạm bóng giữa đường mang `highlight.contact = { x, y, atMs }`. App vẽ bóng tới đúng điểm đó đúng lúc đó, rồi mới đổi hướng | Tất định |
| CB7 | **Hậu vệ chạy tới bóng, không bị giật:** chặng bóng tới dài ít nhất bằng thời gian anh ta chạy tới điểm chạm (tối đa 7,5 m/s, có 0,1 s vào đà), nên trên màn hình không ai vượt tốc độ chạy thật | Quãng chạy và chỉ số speed |
| CB8 | **Cắt bóng và giữ được có hai nhịp:** bóng và hậu vệ gặp nhau ở điểm cắt; sau đó anh ta đưa bóng đi một nhịp ngắn (0,4 s) theo hướng đang chạy. Bóng chỉ vào chân anh ta từ lúc chạm | Chặng bóng tới chậm hơn đường chuyền thường khoảng 25 % |
| CB9 | **Bóng đã ở chỗ tranh chấp** (phạt góc, tranh chấp bóng bổng): bóng bay nốt đoạn cuối về phía người chạm trước trong lúc anh ta bước tới, tối đa 0,45 s | Khoảng cách người–bóng |
| CB10 | **Dễ nhìn trên app:** bóng phá ra có độ cao trong mọi trường hợp ở CB1 và để lại vệt mờ ngắn; khi bóng còn trên không, chỗ sắp rơi có vòng mờ trên cỏ. Cắt bóng cũng có vệt này | Chỉ trình bày |
| CB11 | **Phạt góc bay như chuyền bổng thường:** khung treo bóng trước đây cố định 0,5 s cho khoảng 33 m (hơn 60 m/s). Nay thời gian bay theo BF10–BF11 của bóng bổng thường, và cả hai đội chạy suốt lúc bóng bay | 0,45 + 0,042 s mỗi mét; kickingPower và loftedPass của người đá |

- Ai chạm được bóng, giữ được hay không, phá đi hướng nào vẫn theo xác suất cũ. Phần đổi là bóng đi bao lâu, lăn tới đâu và người chạm bóng đứng ở đâu; vì thế ai lấy được bóng hai có thể khác trước.
- **Mốc:** cắt bóng: bóng không nhảy quá 1,5 m giữa hai ảnh; người chạm bóng không quá 10 m/s; bóng phạt góc 15–25 m/s; chặng bật ra của bóng đánh đầu 8–15 m/s; bóng phá ra còn trong sân đứng im dưới 5 % thời gian khi chưa ai chạm; 200 trận: các chỉ số không xa `SIM_TARGETS` hơn trước.

| Đo trên mã chuyển động của app, 24 trận | Trước | Sau |
|---|---|---|
| Cắt bóng và giữ được: bóng nhảy giữa hai ảnh (giữa / p90) | 6,8 / 21,5 m | 0,3 / 0,5 m |
| Tốc độ người chạm bóng (p90): đánh đầu phá A3 / chạm bật ra P4 | 23 / 20 m/s | 4,8 / 6,7 m/s |
| Thủ môn ra đấm bóng | 135 m/s | 7 m/s |
| Khung bóng bay của phạt góc | 1,0 s | 2,2 s |
| Bóng văng ra sau tranh chấp mà đứng im | 72 % | 0 % |

- Bóng phá ra nay bay 11–15 m/s. **Chưa đạt:** bóng phá bằng chân còn đứng im 15 % thời gian khi chưa ai chạm (khoảng 0,08 s mỗi trận).

### 25.52 Lợi thế: phạm lỗi nhưng đội bị lỗi vẫn có lợi thì không thổi (2026-12-29)

> Đặc tả viết trước khi code. Yêu cầu: "thêm tranh chấp phạm lỗi nhưng có lợi thế => không thổi phạm lỗi". Trước đây mọi lỗi đều dừng trận ngay, kể cả khi người bị phạm lỗi đã thoát qua và đang lao về khung thành.

| Mã | Luật | Chỉ số và tỉ lệ |
|---|---|---|
| LT1 | **Còn bóng không?** Mỗi lỗi trong tranh chấp (tắc, xoạc, kéo người, va chạm lúc chuyền, lúc đón bóng, 50/50, trên không) được xét trước khi thổi: người bị phạm lỗi có đứng vững và giữ được bóng không. Không giữ được mà đồng đội đứng gần bóng hơn mọi đối thủ thì bóng lăn tới đồng đội đó | Theo tình huống 30–72 % (đã qua người rồi mới bị phạm lỗi thì cao nhất, trên không thấp nhất); thăng bằng và rê bóng của anh ta tăng, xoạc và kéo người làm giảm; luôn trong 8–88 % |
| LT2 | **Đi tiếp có lợi hơn quả phạt không?** Trọng tài nhìn chỗ có bóng trên sân, số người hai đội phía trước và khoảng trống trước mặt. Phần sân nhà gần như luôn thổi; phản công trống trải thường cho đi tiếp; đá phạt gần khung thành có giá nên cần triển vọng rõ hơn | Một xác suất 0–95 % |
| LT3 | **Luôn thổi:** lỗi trong vòng cấm (penalty); thẻ đỏ, trừ khi cơ hội đang rất rõ (16.3 DG2) và anh ta vẫn giữ được bóng; đang có một lợi thế khác chưa xong | – |
| LT4 | **Cho đi tiếp:** không có còi. Bóng vẫn sống, người phạm lỗi mất vài nhịp mới đứng dậy như sau một cú tắc hụt. Lỗi lúc chuyền thì đường chuyền vẫn đi. App hiện "Lợi thế!" kèm tên hai người | – |
| LT5 | **Thổi lại:** trong 4 giây sau đó, nếu đội bị phạm lỗi mất bóng, để bóng ra ngoài hoặc việt vị mà chưa kịp sút thì trọng tài thổi lại lỗi ban đầu: đá phạt tại **chỗ phạm lỗi**, không phải chỗ mất bóng. Đã sút, hoặc quá 4 giây, thì lợi thế đã dùng xong | Tính theo thời gian khung hình |
| LT6 | **Thẻ không mất:** thẻ của lỗi được rút khi thổi lại, hoặc ở lần bóng chết kế tiếp. Theo luật bóng đá, lỗi chặn cơ hội rõ ràng mà đã cho lợi thế thì chỉ còn thẻ vàng; thẻ vàng thứ hai vẫn là đỏ | – |
| LT7 | **Thống kê:** chỉ lỗi được thổi (kể cả thổi lại) mới tính vào số lỗi | – |

- Trạng thái nằm trong `snapshot.advantage` (chỉ ở server), điều app cần nằm trong `highlight.advantage = { kind, offenderPlayerId, fouledPlayerId, card }` với `kind` là `play_on`, `called_back` hoặc `late_card`. Tất định theo seed; đi tiếp được từ khung lưu JSON.
- **Mốc:** 0,6–1,5 lần cho lợi thế mỗi trận, 20–45 % trong đó bị thổi lại; số lỗi được thổi theo 25.53.

| 80 trận mỗi seed (20261216 / 20261217) | Kết quả |
|---|---|
| Cho lợi thế / trận | 0,98 / 1,21 |
| Bị thổi lại | 40 / 28 % |
| Có cú sút sau lợi thế / trận | 0,33 / 0,41 |
| Bàn thắng sau lợi thế / trận | 0,06 / 0,11 |
| Thẻ rút muộn / trận | 0,19 / 0,23 |

- Đạt cả hai mốc. Trận lưu qua JSON rồi chạy tiếp cho kết quả giống hệt (16 trận).

### 25.53 Mỗi trận chỉ 4–6 lỗi (2026-12-29)

> Từ 2027-01-02 khoảng này là **2–4** lỗi mỗi trận: xem 25.62.

> Yêu cầu: "lỗi chỉ nên 4-6 1 trận, hiện tại hơi nhiều". Đây là quyết định cho câu còn mở ở 30.6 (khoảng lỗi 10–25 so với 25.22): lấy 4–6.

| Mã | Luật | Số |
|---|---|---|
| PL1 | **Một nút chỉnh chung** `FOUL_RATE` (`match-constants.ts`): mọi xác suất phạm lỗi trong tranh chấp nhân với số này: tắc, xoạc, kéo người, bắt người khi đã bị qua, lúc đón bóng, 50/50, trên không. Ai dễ phạm lỗi hơn, ở đâu, vẫn theo công thức riêng của từng loại | 0,52 |
| PL2 | Pha không thành lỗi thì diễn ra tiếp như một pha tranh chấp thường (cướp được, bóng bật ra, bị qua), nên trận liền mạch hơn | – |
| PL3 | **Mục tiêu mới** trong `SIM_TARGETS`, tính cả hai đội: lỗi 4–6; thẻ vàng 0,8–2,5 (trước 2–5, vì cứ khoảng bốn lỗi có một thẻ). Thẻ đỏ giữ 0–0,2 | – |

| 200 trận × 2 seed (20261216 / 20261217) | Trước | Sau |
|---|---|---|
| Phạm lỗi / trận | 9,89 / 10,11 | 5,14 / 5,19 |
| Thẻ vàng / trận | 2,44 / 2,57 | 1,40 / 1,49 |
| Thẻ đỏ / trận | 0,21 / 0,20 | 0,12 / 0,13 |
| Bàn thắng / trận | 2,19 / 2,34 | 2,22 / 2,40 |
| Cú sút / trận | 12,4 / 12,3 | 12,4 / 12,4 |
| Tắc bóng thành công / trận | 11,0 / 11,1 | 12,1 / 12,2 |

- Mọi chỉ số trong `SIM_TARGETS` đều đạt ở cả hai seed. Thẻ đỏ vượt mức 0,2 (còn mở từ Phase 55) cũng đã hết.

### 25.54 Còn khoảng trống thì vào vòng cấm rồi sút; tranh chấp trong 16m50 nghiêng về bên phòng ngự (2026-12-29)

> Đặc tả viết trước khi code, số đã cập nhật theo bản đã làm. Yêu cầu: "khoảng trống vào vòng 16m50 rồi sút tăng cao cơ hội => các cầu thủ hiện tại quyết định sút hơi xa => tỉ lệ ra ngoài nhiều", "không phải 100% là phải vào 16m50 rồi sút", "vòng 16m50 lợi thế tranh chấp hơn cho đội đối thủ" (hiểu là đội đang phòng ngự vòng cấm đó). Đo 120 trận: 53 % cú sút bóng sống là từ ngoài vòng cấm; trong đó 2,5 cú mỗi trận sút khi trước mặt trống từ 10 m trở lên. Tỉ lệ vào: ngoài 20 m 7–9 %, trong vòng cấm 30 %; ra ngoài 52–63 % so với 38 %.

| Mã | Luật | Chỉ số và tỉ lệ |
|---|---|---|
| VC1 | **Đường vào vòng cấm có trống không (0–1).** Người có bóng ngoài vòng cấm, cách khung thành không quá 34 m, nhìn hành lang rộng 3,5 m mỗi bên từ bóng tới điểm vào vòng cấm, trên đường tới chỗ sút tốt: ngang chấm phạt đền, lệch giữa không quá 7 m. Tính quãng trống tới hậu vệ đầu tiên phía trước, kể cả phần anh ta kịp bước vào (18 % thời gian của người có bóng); người đuổi phía sau chỉ tính khi nhanh hơn và kịp bắt (độ trống còn 35 %) | Trống 4 m: 0; từ 10 m: 1. Tốc độ, tăng tốc và rê bóng của người có bóng so với tốc độ đối thủ |
| VC2 | **Đa số dẫn tiếp, không phải luôn luôn.** Xác suất dẫn vào = độ trống × tỉ lệ của người đó. Rút lại ở mỗi quyết định, nên vẫn có người sút giữa chừng. Đã không chọn dẫn thì anh ta tìm cú sút từ chỗ đang đứng | 0,78 ở mức trung bình; tăng theo đọc tình huống tấn công, rê bóng; giảm theo khả năng sút xa và thiên hướng sút; luôn trong 0,3–0,9 |
| VC3 | Khi đã chọn dẫn vào: cú sút xa lúc đó mất điểm, không rút "sút luôn" (BL11), hướng dẫn bóng ưu tiên vào vòng cấm và chạy thêm 5 m qua vạch. Vẫn sút khi cơ hội đã rõ, khi sút một chạm, và khi có kỹ năng sút xa (luật riêng, 8.2) | – |
| VC4 | **Bên phòng ngự có lợi thế trong vòng cấm của mình** ở mọi loại tranh chấp: tắc bóng, cướp ở chạm đầu tiên, tranh 50/50, tranh bóng bổng. Chỉ là phần cộng vào xác suất; chỉ số hai bên vẫn quyết định phần lớn | Tắc và chạm đầu: + 0,08; bóng bổng: − 0,06 khả năng thắng của bên tấn công; 50/50: tới sớm hơn 0,04 s |
| VC5 | **Cú sút trống trải từ trong vòng cấm được tính đủ mức cơ hội rõ ràng** (25.20 C1) tới tận vạch 16,5 m, trước đây chỉ tới 13 m; từ 22 m trở ra vẫn không cộng gì | Sút trống hoàn toàn, chính diện ở 16,5 m: xG 0,22 → 0,29 |

- **Mốc:** sút từ ngoài vòng cấm còn 35–45 % số cú sút bóng sống; cú sút xa khi trước mặt trống từ 10 m giảm ít nhất 40 % nhưng không về 0; `SIM_TARGETS` vẫn đạt.

| Seed 20261216 / 20261217 | Trước | Sau |
|---|---|---|
| Cú sút bóng sống từ ngoài vòng cấm (100 trận) | 54 / 53 % | 45 / 45 % |
| Cú sút trong vòng cấm / trận | 4,20 / 4,22 | 4,73 / 4,57 |
| Sút xa thường khi trước mặt trống từ 10 m / trận | 1,47 / 1,43 | 0,78 / 0,89 |
| Như trên, kể cả sút bằng kỹ năng | 2,62 / 2,50 | 1,92 / 1,89 |
| Trong vòng cấm: ra ngoài | 37 / 37 % | 43 / 42 % |
| Bàn thắng / trận (200 trận) | 2,27 / 2,33 | 2,31 / 2,37 |
| Cú sút / trận | 12,4 / 12,2 | 11,7 / 11,4 |
| Tỉ lệ sút trúng đích, mọi cú sút | 42 / 43 % | 44 / 45 % |
| Tỉ lệ hoà | 0,30 / 0,23 | 0,32 / 0,33 |

- **Sút xa khi trống:** cú sút thường giảm khoảng 40 %, đạt mốc. Kể cả sút bằng kỹ năng thì chỉ giảm khoảng 25 %, vì khoảng 1 cú mỗi trận theo luật kỹ năng riêng và được giữ nguyên.
- **Trong vòng cấm, từng cú sút ra ngoài nhiều hơn một chút,** vì có thêm cú sút ngay sau khi qua vạch, xa và lệch hơn. Bản đầu (lệch giữa tối đa 12 m, chạy thêm 3 m) là 50 / 48 %; kéo hướng dẫn vào giữa và sâu hơn đưa về mức trên.
- Tỉ lệ hoà ở seed thứ hai vượt mức tối đa 0,32 một chút; các chỉ số khác trong `SIM_TARGETS` đều đạt ở cả hai seed.

### 25.55 Thấy hậu vệ lao vào rồi mới thổi phạt (2026-12-29)

> Đặc tả viết trước khi code. Lỗi thấy trên UI: "hậu vệ phạm lỗi tắc bóng => UI còn chưa thấy hậu vệ lao vào cầu thủ cầm banh mà đã thổi phạt". Đo trên màn hình, 24 trận, 82 lỗi khi tắc bóng: còi và bảng "Phạm lỗi" hiện ở 0 ms của khung, lúc đó hậu vệ còn cách người bị lỗi 3,7 m (giữa) và 15,8 m (p90). Một nửa số pha hậu vệ không lúc nào tới gần hơn 2,2 m; ở pha bước vào chặn đường dẫn (BL1) bóng chạy một mình 8–11 m tới điểm gặp, còn hai người chỉ đi 2–3 m.

| Mã | Luật | Giá trị |
|---|---|---|
| FT1 | **Có va chạm thật.** Mỗi khung phạm lỗi có một thời điểm chạm: người phạm lỗi chạy tới sát người bị lỗi, theo tốc độ và quãng đường của hai người | Lúc còi hai người đứng cách nhau không quá 2 m (áo trên sân rộng khoảng 4 m, gần hơn nữa thì người này che người kia; cú lao trên app lấp phần còn lại); va chạm ở 300–1 000 ms từ đầu khung |
| FT2 | **Bước vào chặn đường dẫn (BL1) gặp nhau ở chỗ cả hai tới được:** điểm đầu tiên trên đường dẫn mà hậu vệ tới kịp lúc người dẫn tới đó, không phải điểm gần hậu vệ nhất. Áp dụng cho mọi kết quả (đoạt bóng, bóng bật ra, bị qua, phạm lỗi) | Bóng đi cùng người dẫn, không chạy trước một mình |
| FT3 | **Còi sau va chạm.** Tiếng còi, bảng "Phạm lỗi" và thẻ trên áo hiện sau lúc chạm một nhịp ngắn (`whistleAtMs`), như việt vị (OF3) | Chạm + 140 ms |
| FT4 | Từ lúc còi: mọi người đứng lại, người bị lỗi loạng choạng, rồi mới tới khung đá phạt | Đứng khoảng 600 ms |
| FT5 | **Lợi thế (25.52):** bảng "Lợi thế" cũng chỉ hiện từ lúc chạm; trận không dừng. Lỗi bị thổi lại sau lợi thế thì còi ngay đầu khung, vì pha va chạm đã xem rồi | – |
| FT6 | Lỗi ở chạm đầu tiên, tranh 50/50 và tranh bóng bổng theo cùng FT1, FT3, FT4 | – |
| FT7 | **Động tác trên app:** người phạm lỗi lấy đà rồi lao tới (xoạc nếu là xoạc bóng), được vẽ nằm trên; người bị lỗi ngã nghiêng, đúng lúc chạm | – |

- Chỉ đổi thời điểm và vị trí trong khung; khả năng phạm lỗi (25.53) không đổi.

| Lỗi khi tắc bóng, đo trên màn hình (giữa) | Trước (24 trận) | Sau (16 trận) |
|---|---|---|
| Còi và bảng "Phạm lỗi" từ đầu khung | 0 ms | 0,7 s (p90 1,1 s) |
| Khoảng cách hai người lúc còi | 3,7 m (p90 15,8 m) | 1,9 m (p90 1,9 m) |
| Khoảng cách cuối mọi pha tắc bóng (p90) | 10–12 m | 3,2 m |

- Đã xem lại trên bản web: bảng, thẻ và dòng sự kiện hiện sau cú lao vào khoảng 0,13 s. Chưa xem trên điện thoại thật.

### 25.56 Kiểu sút theo tình huống (2026-12-30) ✅

> Đặc tả viết trước khi code. Yêu cầu: sút căng "chỉ sút khi có không gian không ai theo kèm vì cần vung chân"; sút thường "có thể bay bổng chứ không phải là sút sệt"; phạt góc "phải đánh đầu, không phải sút 1 chạm"; đặt lòng "là sút cứa lòng: nguy hiểm cao, lực sút thấp hơn"; "sút góc gần, sút vội => bỏ, đều là sút thường". Đo 100 trận × 2: sút căng 6,2 cú mỗi trận, khoảng 70 % số cú sút thường ngày; 37–42 % trong đó có hậu vệ trong 3,5 m; trúng đích 38 %.

| Mã | Luật | Chỉ số và tỉ lệ |
|---|---|---|
| ST1 | **Sút căng cần chỗ vung chân.** Chỉ có trong lựa chọn khi không có cầu thủ đối phương nào (trừ thủ môn) trong 3 m, và không ai kịp áp vào trong lúc vung chân (0,35 s). Bị kèm thì không có sút căng, kể cả sút xa. Cú sút bằng kỹ năng (Thunder, Kaiser, Crescent) giữ luật riêng | Tốc độ, tăng tốc và hướng chạy của hậu vệ gần nhất |
| ST2 | **Sút thường** là kiểu mặc định cho mọi tình huống còn lại: góc hẹp, bị áp sát, sút nhanh. Bóng đi sệt, ngang người hoặc bổng tuỳ góc nhắm, không phải luôn sệt. Bị áp sát thì kém chính xác hơn | Bóng nhanh vừa, giữa cứa lòng và sút căng. Độ cao: tỉ lệ theo khoảng cách, dứt điểm |
| ST3 | **Cứa lòng** (thay "đặt lòng"): bóng xoáy, đường cong, chậm hơn sút thường nhưng nguy hiểm hơn: nhắm góc, thủ môn khó với. Cần người mở về phía khung thành và có chút khoảng trống (1,5 m), hợp nhất trong 8–22 m | Dứt điểm, kỹ thuật, chân thuận quyết định độ xoáy và độ chính xác |
| ST4 | **Bỏ "sút góc gần" và "sút vội"**: đều là sút thường. Góc gần, góc xa vẫn là hướng nhắm | – |
| ST5 | **Bóng bổng thì đánh đầu.** Dứt điểm ngay từ phạt góc, quả tạt hoặc bóng bổng luôn là đánh đầu, không có sút một chạm; quá xa để đánh đầu (hơn 16 m) thì khống chế xuống rồi mới sút. Bóng Eagle Eye giữ luật riêng (8.3) | Heading, jumping |
| ST6 | Lốp bóng, sút một chạm (bóng sệt) giữ như cũ | – |

- **Mốc:** 0 cú sút căng thường khi có người trong 3 m; sút căng dưới 45 % số cú sút thường ngày; sút trong vòng cấm ra ngoài ít hơn 42 %; `SIM_TARGETS` đạt.
- **Cách chọn:** mỗi quyết định rút một kiểu theo trọng số (khoảng cách, chỗ trống, hướng người, chỉ số); kiểu không được rút bị trừ 8 điểm. Số nằm ở `SHOT_TYPE_BALANCE` (`match-shot-type.util.ts`).
- **Sút trượt** đi qua vạch cách cột nhiều nhất 12 m (đánh đầu 8 m), trước đây có cú bay ra tận cờ góc (`MISS_WIDTH_BALANCE`).
- **Kết quả** (100 trận, cùng với 25.57): mỗi trận sút thường 3,0, cứa lòng 2,7, sút căng 1,4, đánh đầu 0,9, một chạm 0,4. Sút căng 6,2 → 1,4 cú, không cú nào có người trong 3 m, còn khoảng 17 % số cú sút thường ngày. Sút thường: khoảng một nửa sệt, còn lại ngang người hoặc bổng. Cứa lòng chậm hơn sút thường 14 % nhưng thành bàn 25 % so với 18 %. Sút trong vòng cấm ra ngoài 42 % → 37 % (đo ở bản riêng của 25.56).
- **200 trận × 2 hạt** (cả 25.56 và 25.57): 2,45 / 2,22 bàn, 11,6 / 11,8 cú sút cả hai đội, trúng đích 44,6 / 41,8 %, hòa 28 / 23,5 %, 5,2 lỗi. Trước: 2,31 / 2,37 bàn, 11,7 / 11,4 cú sút, 43,7 / 44,7 %, hòa 32 / 33 %.

### 25.57 Tranh bóng bổng trên không, không chờ bóng rơi xuống (2026-12-30) ✅

> Đặc tả viết trước khi code. Yêu cầu: "khi banh bổng chuẩn bị hạ => 2 bên đều nhảy lên tranh chấp để giành bóng => không phải chờ banh hạ xuống rồi mới lấy banh => các tình huống phạt góc, chuyền bổng". Mở rộng 25.21. Đo 100 trận × 2: 23 bóng bổng mỗi trận, 32 % có người hai đội trong 2,5 m quanh điểm rơi; 16 % số đó không có tranh chấp. Trên app bóng luôn chạm cỏ ở cuối khung bay, rồi khung sau mới xử lý, và không ai nhảy.

| Mã | Luật | Chỉ số và tỉ lệ |
|---|---|---|
| TC1 | **Gặp bóng trên không.** Có người dưới điểm rơi thì bóng được chơi khi còn ở tầm đầu, không đợi chạm cỏ | 2,2 m |
| TC2 | **Hai bên cùng nhảy.** Người nhận và đối thủ kịp tới cùng bật lên lúc bóng đang hạ, cao nhất đúng lúc chạm bóng, rồi rơi xuống. Phạt góc có thể tới hai người mỗi bên | Bật 0,3 s trước khi chạm; đứng hai bên bóng, cách 1 m; không chạy quá 8,5 m/s để tới chỗ nhảy |
| TC3 | **Cả hai ở dưới bóng thì luôn tranh chấp.** Ngoài tầm đó xác suất giảm theo khoảng cách như cũ (AD16) | Dưới bóng: trong 1,8 m; phạt góc 3,5 m vì bóng treo lâu |
| TC4 | **Ai chạm trước đánh ở đúng độ cao đó:** phá, nhả, đánh đầu vào khung thành, hoặc đỡ xuống chân. Ai thắng vẫn theo AD3 | heading, jumping, balance, vị trí, đà chạy |
| TC5 | **Đón bóng một mình** không cần nhảy: đỡ ngực hoặc chân khi bóng đang xuống | 1,1 m |
| TC6 | **Phạt góc** theo cùng luật; dứt điểm là đánh đầu (25.56 ST5). Thủ môn bắt hoặc đấm ở tầm tay | 2,6 m |
| TC7 | **Mỗi người nhảy có ý định riêng** (yêu cầu thêm: "1 bên nhảy để sút, 1 bên nhảy để phá banh và tùy theo tính toán mà ai sẽ thực thi được"). Đánh đầu dùng để **sút, chuyền hoặc phá**, không phải lúc nào cũng sút. Bên tấn công: gần khung thành và góc đủ rộng thì sút, góc hẹp hoặc xa thì chuyền cho đồng đội trống hơn, hay đỡ xuống. Bên phòng ngự: gần khung thành nhà thì phá, có đồng đội trống ở gần thì chuyền. Ý định của người thắng tranh chấp (AD3) được thực hiện; thắng sát nút thì bóng dễ rơi ra | Khoảng cách và góc tới khung thành, heading, đọc tình huống, vị trí đồng đội |

- Trạng thái cho app: `highlight.aerial = { playerIds, height }` ở khung bóng bay. Khung kế tiếp bắt đầu từ độ cao đó.
- **TC7, các số** (`HEADER_INTENT_BALANCE`): đánh đầu về khung thành trong 15 m; ở đó vẫn có 6–60 % cơ hội chuyền thay vì sút, tăng theo khoảng cách (9 → 17 m), góc hẹp và khả năng đọc tình huống; đồng đội phải cách 3–13 m, không có đối phương trong 2,5 m và không việt vị. Xa hơn 15 m mà không có ai trống thì đỡ xuống. Phạt góc sát nút: bóng rơi ra tối đa 14 %. Trước đó người thắng pha nhảy "đánh đầu" rồi lại sút căng hoặc chọc khe bằng chân.
- **Mốc:** 100 % bóng bổng có hai bên trong 1,8 m là có tranh chấp và có nhảy; không khung nào bóng chạm cỏ trước khi tranh chấp; ai thắng, số bàn và số cú sút không xa trước.
- **Kết quả** (100 trận): 23,5 bóng bổng mỗi trận, 28 % có hai bên cùng nhảy, và mọi lần hai bên cùng ở dưới bóng đều có tranh chấp (0,7 % còn lại là hết hiệp hoặc thủ môn ra bắt). Mọi quả phạt góc đều có 2–4 người nhảy; kết cục: phá 42 %, thủ môn bắt hoặc đấm 14–17 %, chuyền hoặc nối bằng đầu 9–12 %, rơi ra 5–8 %, còn lại là đánh đầu về khung thành. Đã xem trên bản web: hai người bật lên có bóng đổ trên cỏ, bóng được chơi ở tầm đầu. Chưa xem trên điện thoại thật.

### 25.58 Giữ bóng, một chạm, xuống biên và chia chỗ trong vòng cấm (2027-01-01)

> Yêu cầu: suggest.md mục 4, E1, E2, E7, E8, E14, E15, E21. Ràng buộc: không để thủ kém đi hay sút dễ vào hơn để có thêm tấn công; không đưa lại các lỗi đã báo: phất dài ngay cho tiền đạo, còn chỗ trống mà chuyền, gần khung thành mà chuyền, cả đội chạy theo bóng.
>
> Giới hạn: trận có khoảng 200 quyết định và số này gần như cố định theo đồng hồ. Mỗi lượt cầm bóng dài hơn nghĩa là ít lượt hơn và ít cú sút hơn.

| Mã | Luật | Số | Trạng thái |
|---|---|---|---|
| AF1 | **Chưa có gì thì giữ bóng.** Người có bóng nhận ra là chưa có khoảng trống (xác suất theo nhãn quan và bình tĩnh, giảm khi bị áp sát, tăng ngay sau khi đoạt bóng) thì đường chuyền rủi ro và pha dẫn vào người mất điểm, đường chuyền an toàn lên phía trước cho người trống được cộng điểm. Không áp dụng cho thủ môn, khi phản công và ở 1/3 cuối (phần trừ điểm chuyền); đường chuyền tạo cơ hội giữ nguyên điểm | Xác suất nền 0,5, tới + 0,6 theo chỉ số; an toàn từ 86 %; trừ tối đa 45 điểm, còn một nửa khi không có ai để chuyền an toàn; cộng tối đa 18 | ✅ |
| AF2 | **Che bóng** khi có người áp sát và không có đường chuyền an toàn | 18 điểm; mỗi khung che thêm chỉ còn 35 % | ✅ |
| AF3 | **Người được chuyền tới chạy ra đón bóng** thay vì đứng chờ | 0,85 + 0,1 × chăm chỉ mỗi khung | ✅ |
| AF4 | **Một chạm khi đồng đội trống ở gần.** Đồng đội cách 5–18 m, không ai kèm, đường chuyền thông. Trước mặt trống thì ưu tiên mang bóng đi (25.35 DR1); gần khung thành thì ưu tiên sút | + 0,16 xác suất theo kỹ thuật và nhãn quan (còn 30 % khi trước mặt trống); + 7 điểm; tắt dần từ 24 tới 17 m trước khung thành | ✅ |
| AF5 | **Tiền vệ tới biên sớm hơn.** Bóng ở biên: tiền vệ mỏ neo cũng dạt sang, chạy nhanh khi còn xa quá 14 m (trước 23). Tiền vệ nối đứng sẵn về phía biên khi hậu vệ hoặc tiền vệ còn giữ bóng | Mỏ neo 0,36 đường về giữa, sau bóng 8 đv; tiền vệ nối lệch 24 đv (trước 19) | 🟡 |
| AF6 | **Xuống biên ngang.** Khoảng ngoài và sau lưng hậu vệ biên trống thì cầu thủ cánh đi vòng ngoài | Xác suất nền 0,75 × độ trống, theo tốc độ, rê bóng, đọc tình huống; 0,15–0,9; người thích cắt vào trong đi ít hơn | ✅ |
| AF7 | **Trả ngược** cho người tới sau hàng thủ, theo cơ hội ở đầu kia | Cách vạch ngang tới 15 đv (trước 12); tới 80 điểm, đủ khi xG 0,07 | ✅ |
| AF8 | **Mỗi người một chỗ khi tạt** (cột gần, cột xa, chấm, rìa): ghép người gần nhất với chỗ vai trò của mình cho phép; sắp có tạt thì chạy nhanh tới chỗ. Người tạt chờ vòng cấm có người | Tầm chạy tới tắt dần trong 16 đv (trước 12); điểm tạt theo số người có mặt | 🟡 |
| AF9 | **Sút xa chỉ khi thật sự trống.** Từ 17 m, đủ từ 22 m: có người trong 2,5 m thì giảm, trống 7 m thì như cũ; người sút xa giỏi giảm ít hơn | Xác suất sút ngay tới − 30 %, tới − 3 điểm | ✅ |
| AF10 | **Đưa bóng cho người trống trong vòng cấm**, và dẫn vào vòng cấm sớm hơn (sửa số của 25.54 VC1, VC2) | Tới 10 điểm; đường vào đóng / mở 4 / 10 → 3 / 8 m; xác suất 0,78 → 0,88 | 🟡 |
| AF11 | **Cơ hội rõ gần khung thành thì sút ngay** (sửa đường cong chọn sút, gồm 25.42 CC4). Chỉ đổi lúc chọn sút, không đổi tỉ lệ vào | xG 0,1: 0,36 → 0,46; 0,2: 0,55 → 0,66; 0,35: 0,82 → 0,86 | ✅ |

- File mới: `match-ball-keeping.util.ts` (AF1, AF2), `match-one-touch.util.ts` (AF4), `match-byline.util.ts` (AF6, AF7), `match-box-split.util.ts` (AF8), `simulation-lab/sim-attack-metrics.ts` (số đo, in cuối mỗi lần chạy `scripts/sim-batch.js`, chỉ đọc khung hình).
- File sửa: `match-attacking-ai.util.ts` (móc các luật vào `scoreAttackingOptions`), `match-loose-ball.util.ts` (AF4), `match-midfield.util.ts` (AF5), `match-projection.util.ts` (AF3, AF5, AF8), `match-tactics-shape.util.ts` (AF8), `match-box-entry.util.ts` (AF10), `match-shot-selection.util.ts` (AF9, AF11).
- Test: `match-attack-together.test.js` (21 test).
- Test cũ phải sửa: `match-involved-pace.test.js` (BL16 so với người chạy chỗ đã thả, vì AF3 cho người nhận bóng chạy sớm hơn), `match-box-entry.test.js` (VC1 theo hằng số mới), `match-offside-touch.test.js` (cảnh 50/50 không chọn hậu vệ đang đứng dậy sau pha tắc bóng; engine cũ cho kết quả y hệt ở cảnh đó).

**Trước và sau** (200 trận mỗi seed, 20261216 / 20261217, cùng bộ đo; engine cũ có gắn bộ đo cho 200 / 200 hash giống fixture):

| Số đo | Trước | Sau | Mốc | Đạt |
|---|---|---|---|---|
| E1 Quyết định mỗi lượt cầm bóng | 4,24 / 4,21 | 4,56 / 4,58 | 5–6 | Chưa |
| … cắt bóng mỗi trận | 24,6 / 25,0 | 21,6 / 22,1 | giảm | ✅ |
| … chuyền thành công | 82,7 / 82,5 % | 85,1 / 85,0 % | 75–88 % | ✅ |
| … lượt từ sân nhà tới 1/3 cuối | 31,8 / 32,4 % | 33,3 / 33,5 % | – | Tăng ít |
| E2 Quyết định trong vòng cấm (bộ đo cũ) | 3,26 / 3,32 | 3,67 / 3,35 | tăng | Một phần |
| … trong đúng vùng 16 m 50 | 10,4 / 9,7 | 10,9 / 10,7 | tăng | Một phần |
| … lượt cầm bóng vào vòng cấm | 15,1 / 14,7 % | 16,3 / 16,2 % | tăng | Một phần |
| E7 Có tiền vệ trung tâm trong 15 m, bóng ở biên | 35,5 / 37,4 % | 38,9 / 39,5 % | 50 % | Chưa |
| … khi sân có từ hai tiền vệ trung tâm | 41,4 / 43,0 % | 43,5 / 44,7 % | – | Tăng ít |
| E8 Số chỗ có người mỗi quả tạt (trên 4) | 1,73 / 1,74 | 1,87 / 1,86 | tăng | Một phần |
| … từ ba chỗ trở lên | 14,8 / 15,2 % | 21,6 / 19,8 % | tăng | Một phần |
| … có người ở cột gần | 31,1 / 32,7 % | 39,8 / 39,4 % | tăng | ✅ |
| … cột xa; chấm; rìa | 21 / 21; 44 / 42; 77 / 77 % | 24 / 25; 45 / 47; 79 / 75 % | – | – |
| E14 Trả ngược mỗi trận | 0,07 / 0,06 | 1,04 / 0,92 | ~1 | ✅ |
| … đồng đội giữ được; dẫn tới cú sút | quá ít để tính | 42 / 46 %; 21 / 21 % | – | – |
| E15 Chuyền một chạm mỗi trận | 0,94 / 1,04 | 5,63 / 5,25 | 4–6 | ✅ |
| … thành công | 86 / 75 % | 91 / 90 % | – | ✅ |
| E21 Tiền đạo sút từ (`shotDistanceByRole`) | 21,9 / 21,6 m | 21,0 / 21,3 m | 17–19 m | Chưa |
| … tính từ vạch khung thành thật, bóng sống | 18,4 / 17,9 m | 17,4 / 17,7 m | 17–19 m | Trong khoảng cả trước và sau |
| … sút ngoài vòng cấm | 48,6 / 48,6 % | 46,2 / 46,8 % | giảm | Giảm ít |

Ghi chú E21: `shotDistanceByRole` đo tới mép toạ độ 0 / 100, tức 4,2 m sau vạch khung thành, nên con số 21,9 m của suggest.md dài hơn thật khoảng 4 m. Không sửa thước cũ để còn so được với baseline.

| Cân bằng (200 trận mỗi seed) | Trước | Sau | `SIM_TARGETS` |
|---|---|---|---|
| Bàn / trận | 2,445 / 2,215 | 2,490 / 2,310 | 2,2–3,2 ✅ |
| Cú sút mỗi đội | 5,82 / 5,91 | 5,80 / 5,79 | 5,5–9 ✅ |
| Trúng đích | 44,6 / 41,8 % | 44,7 / 44,3 % | 30–45 % ✅ (sát trần) |
| Việt vị | 0,63 / 0,70 | 0,81 / 0,76 | 0,5–5 ✅ |
| Phạm lỗi | 5,21 / 5,18 | 5,25 / 5,46 | 4–6 ✅ |
| Thẻ vàng; thẻ đỏ | 1,44 / 1,34; 0,165 / 0,150 | 1,34 / 1,37; 0,115 / 0,160 | ✅ |
| Hoà | 28,0 / 23,5 % | 28,0 / 30,0 % | 20–32 % ✅ |

| Lỗi cũ không được quay lại | Trước | Sau |
|---|---|---|
| Phất dài từ sân nhà | 13,6 / 13,8 % | 11,1 / 11,2 % |
| Trước mặt trống mà vẫn chuyền | 29,9 / 29,2 % | 27,1 / 27,2 % |
| Gần khung thành: sút; chuyền | 64,9 / 66,9; 17,0 / 14,7 % | 64,5 / 66,2; 16,0 / 16,4 % |
| Cầu thủ ngoài sân đang chạy nhanh (cả hai đội) | 22,2 / 22,2 % | **24,1 / 24,0 %** (tăng, do AF3, AF5, AF8) |

- Sai số của số bàn ở 200 trận khoảng ± 0,1: bàn thắng coi như không đổi.
- **Vì sao E1 dừng ở 4,6.** Riêng AF1 đem lại khoảng + 0,28 quyết định mỗi lượt nhưng mất khoảng 0,5 cú sút mỗi đội, vì số quyết định cả trận cố định. Trừ điểm mạnh hơn (60 thay cho 45) không kéo dài thêm lượt bóng. Muốn 5–6 thì phải nhận ít cú sút hơn 5,5 mỗi đội hoặc kéo dài thời gian bóng lăn.
- **Vì sao E7 dừng ở 39 %.** Khoảng 30 % số khung bóng ở biên chỉ có một tiền vệ trung tâm trên sân, và người đó cách trung bình 24 m. Khi có hai người, đa số lần hụt là do tiền vệ đã chạy nhanh mà còn khoảng 15 m. Kéo mỏ neo sát hơn nữa chỉ thêm khoảng 2 điểm và mất bàn thắng.
- **Đã thử và bỏ:** chờ đồng đội lên rồi mới đi tiếp (không đổi số nào); trừ thêm điểm cho chọc khe và cho chuyền tới người bị kèm (mất cú sút); trừ điểm chuyền cả ở 1/3 cuối (bàn còn 2,35); giảm điểm sút xa mạnh hơn hoặc nhẹ hơn (hoà chạm trần 32 %, không lợi gì).

**Chỉnh số nào để được gì:**

| Hằng số | Đang | Tác dụng |
|---|---|---|
| `BALL_KEEPING_BALANCE.riskPoints` | 45 | Núm chính của E1. Giảm thì nhiều cú sút hơn, lượt bóng ngắn hơn |
| `BALL_KEEPING_BALANCE.chanceXg` | 0,12 | Giảm thì đường chuyền tạo cơ hội ít bị trừ điểm hơn |
| `SHOT_SELECTION_BALANCE.haveAGoCurve` (AF11) | 0,46 / 0,66 / 0,86 | Tăng thì sút sớm hơn ở gần khung thành: thêm cú sút |
| `ONE_TOUCH_BALANCE.chance` | 0,16 | Núm của E15 |
| `BYLINE_BALANCE.cutBackXg` | 0,07 | Giảm thì nhiều trả ngược hơn |

### 25.59 Đứng sẵn để áp sát, vây ở biên, che đường chuyền (2027-01-01)

> Yêu cầu: suggest.md mục 4, E29 (áp sát sau khi mất bóng, mốc 60 %), E30 (vây hai người ở biên, mốc 15 %), E31 (che đường chuyền khi áp sát, mốc 35 %). Ba việc còn lại của Phase 56 (25.50). Ràng buộc: issue.md không muốn chạy nước rút thêm và cả đội đuổi một quả bóng, nên đổi **chỗ đứng** và **cách phanh**, không đổi tốc độ.
>
> Lý do tăng xác suất không giúp: ngay trước khi mất bóng, người gần nhất của bên mất bóng cách người sắp có bóng trung bình 8,9 m; ở biên, người thứ hai cách 12–13 m. Quyết định nhanh hơn không bù được quãng đó.

| Mã | Luật | Số | Trạng thái |
|---|---|---|---|
| RP1 | **Mỗi đối phương gần bóng có một người "đứng sẵn"** trong lúc đội còn giữ bóng. Đối phương gần bóng nhất chọn trước, lấy người gần nó nhất; một người một đối phương. Thủ môn, trung vệ, người có bóng và người sắp nhận bóng không tính (trung vệ đã có luật kèm riêng, 25.24) | Đối phương trong 30 m quanh bóng; người đứng sẵn cách không quá 22 m | ✅ |
| RP2 | **Chỗ đứng dời về phía đối phương đó.** Chỉ khi người ấy đang giữ chỗ (chờ bóng, hỗ trợ, giữ độ rộng, về đội hình); người đang chạy chỗ, người trong vòng cấm đối phương và người được HLV dặn "ở lại phía trên" giữ nguyên | Dời tối đa 17 m × RP3; không gần hơn 2 m | ✅ |
| RP3 | **Dời bao nhiêu** tuỳ chiến thuật và chỉ số: 0,4 + 0,3 × phản pressing của đội + 0,2 × đọc tình huống phòng ngự + 0,1 × chăm phòng ngự | 0,4–1 | ✅ |
| RP4 | **Áp sát thì phanh muộn.** Người áp sát đang lao vào và người ra đón đường chuyền của đối phương chỉ giảm tốc khi còn 1,5 đv, trước là 4 đv nên họ phanh suốt và luôn hụt một khoảng. Tốc độ tối đa không đổi | 4 → 1,5 đv | ✅ |
| RP5 | **Ra đón người nhận thì tới cùng lúc với bóng:** đứng gần hơn, chạy gần hết tốc độ của pha đua bóng | Khoảng cách 2,6 → 1,5 đv; tốc độ × 0,82 → × 0,95 | ✅ |
| RP6 | **Ở biên, người bọc sau người áp sát đứng đủ gần để thành người thứ hai** (M11 ở chỗ khác giữ 7,5 đv) | 7,5 → 3,3 đv, cùng vùng biên với DM1 | 🟡 |
| PL1 | `FOUL_RATE` hạ để số lỗi ở lại 4–6: áp sát chặt hơn sinh thêm khoảng 1,6 pha tắc bóng mỗi trận | 0,52 → 0,46 | ✅ |

- File: `match-rest-press.util.ts` (mới: RP1–RP3, `REST_PRESS_BALANCE`); móc vào `projectPlayers` ở `match-projection.util.ts` (RP2 và `closesDown` của RP4); `match-movement.util.ts` (`MOVEMENT.closeDownArrivalRadius`); `match-ball.util.ts` (`RACE_CHASE_BALANCE.closeDownGap`, `closeDownScale`); `match-defensive-pairs.util.ts` (`flankCoverDistance`) và `match-defensive-ai.util.ts` (`getCoverDistance`); `match-constants.ts` (`FOUL_RATE`).
- Số đo: `simulation-lab/sim-defence-metrics.ts`, in cuối mỗi lần chạy `scripts/sim-batch.js`, chỉ đọc khung hình (200 / 200 hash giống fixture khi engine chưa đổi). Bảng 25.50 không ghi định nghĩa nên định nghĩa được dựng lại và chốt trước khi sửa luật: E29 = khung đầu tiên sau khi mất bóng mà bên kia có bóng trong chân, có người (trừ thủ môn) trong 5 m quanh bóng; E30 = người có bóng cách trục giữa từ 21 đv, trong 62 đv cuối, có hai hậu vệ trong 5 m; E31 = người áp sát trong 8 m đứng cách không quá 1 m một đường chuyền 8–25 m không chuyền về.
- Test: `match-rest-press.test.js`, `sim-defence-metrics.test.js`. `match-shot-height.test.js` chỉ đổi số trận gợi ý (193 → 90), vì trận cũ không còn quả phạt sút căng mà test cần.

**Trước và sau** (200 trận mỗi seed, 20261216 / 20261217, cùng định nghĩa):

| Số đo | Trước | Sau | Mốc | Đạt |
|---|---|---|---|---|
| E29 Mất bóng: có người trong 5 m | 53,3 / 52,7 % | 59,2 / 57,9 % | 60 % | Gần đạt |
| … không tính bóng vào tay thủ môn | 58,4 / 57,8 % | 63,9 / 63,3 % | – | Tăng |
| … người gần nhất ngay trước đó | 8,89 / 8,80 m | 8,56 / 8,50 m | – | Gần hơn |
| E30 Vây hai người ở biên | 9,7 / 9,6 % | 13,7 / 12,9 % | 15 % | Chưa |
| E31 Người áp sát che một đường chuyền | 28,5 / 28,9 % | 34,7 / 34,4 % | 35 % | Gần đạt |
| Có người bọc sau người áp sát | 59,0 / 59,2 % | 59,0 / 59,2 % | giữ | ✅ |
| Từ ba người quanh một bóng | 1,4 / 1,5 % | 2,3 / 2,2 % | – | Tăng, vẫn hiếm |
| Chạy từ 5,5 m/s khi không bóng: phòng ngự | 10,9 / 10,9 % | 10,1 / 10,1 % | không tăng | ✅ |
| … tấn công | 18,4 / 18,3 % | 16,4 / 16,4 % | không tăng | ✅ |
| … từ ba người một đội cùng lúc | 21,2 / 21,0 % | 18,3 / 18,3 % | không tăng | ✅ |
| Quãng đường không bóng mỗi cầu thủ | 3,37 / 3,35 m/s | 3,24 / 3,25 m/s | không tăng | ✅ |

| Cân bằng (200 trận mỗi seed) | Trước | Sau | `SIM_TARGETS` |
|---|---|---|---|
| Bàn / trận | 2,445 / 2,215 | 2,255 / 2,235 | 2,2–3,2 ✅ |
| Cú sút cả hai đội | 11,6 / 11,8 | 11,2 / 11,4 | 11–18 ✅ |
| Trúng đích | 44,6 / 41,8 % | 43,4 / 44,0 % | 30–45 % ✅ |
| Chuyền thành công | 82,7 / 82,5 % | 81,3 / 81,1 % | 75–88 % ✅ |
| Phạm lỗi | 5,21 / 5,18 | 5,61 / 5,29 | 4–6 ✅ |
| Thẻ vàng; thẻ đỏ | 1,44 / 1,34; 0,165 / 0,150 | 1,33 / 1,46; 0,145 / 0,085 | ✅ |
| Hoà | 28,0 / 23,5 % | 29,5 / 25,5 % | 20–32 % ✅ |
| Cắt bóng | 24,6 / 25,0 | 28,1 / 28,0 | – |

- Bàn và cú sút sát ngưỡng dưới (2,2 bàn; 5,5 cú mỗi đội). Sai số của số bàn ở 200 trận khoảng ±0,1.
- **Đã thử và bỏ** vì không giúp hoặc hại số khác (80 trận mỗi lần): cử riêng một người chờ sẵn ở biên; cả tuyến giữa dịch thêm về phía bóng; tăng xác suất vây DM1 (0,35 → 0,65: không tăng E30 ở 200 trận, và đội nào cũng gần như luôn vây); tiền vệ bước lên; người chặn đường chuyền sau khi mất bóng đứng sâu hơn trong đường chuyền; người áp sát chọn đường chuyền trước rồi mới vào (E29 còn 46–50 %).

**Chỉnh số nào để được gì** (số đo 200 trận):

| Hằng số | Đang | Tác dụng khi tăng |
|---|---|---|
| `REST_PRESS_BALANCE.maxShiftMeters` | 17 | Núm chính của E29. 11 → 59,0 / 33,7 % (E29 / E31, có DM1 0,65; một seed); 17 → 59,2 / 34,7 %; 21 → 59,9 / 35,3 % và 59,4 / 35,1 % ở hai seed. Với 21, E31 đạt mốc nhưng seed 20261217 còn 2,195 bàn và trúng đích 45,5 %, ngoài ngưỡng một chút. Nếu phần tấn công đẩy số bàn lên thì nên thử 21 |
| `MOVEMENT.closeDownArrivalRadius` | 1,5 | **Giảm** thì người áp sát vào chặt hơn: E31 tăng. Trả về 4 là tắt RP4 |
| `RACE_CHASE_BALANCE.closeDownGap` / `closeDownScale` | 1,5 / 0,95 | Người ra đón người nhận; trả về 2,6 / 0,82 là tắt RP5 |
| `DEFENSIVE_PAIR_BALANCE.flankCoverDistance` | 3,3 | **Giảm** thì vây ở biên nhiều hơn nhưng bọc lót mỏng hơn. Trả về 7,5 là tắt RP6 |
| `FOUL_RATE` | 0,46 | Số lỗi, gần như tỉ lệ thuận; không đụng E29–E31 |

### 25.60 Nhịp chạy khi không có bóng (2027-01-02)

> Yêu cầu: mục 30-12-2026 của issue.md: lúc bóng chọc khe bổng đang bay thì cả đội chạy quá nhanh. Trước khi sửa, 32 % cầu thủ chạy từ 5,5 m/s trong các khung đó, người nhanh nhất 11 m/s.

| Mã | Luật | Số |
|---|---|---|
| NP1 | Không ai chạy nhanh hơn nước rút của chính mình, tính bằng mét trên giây của khung hình người xem thấy | 5,5 + 0,03 × tốc độ (m/s) |
| NP2 | Chạy chỗ có lý do thì gần hết nước rút; không có lý do thì chạy bộ | 84 % nước rút; tối đa 4,8 m/s |
| NP3 | Bóng bổng đang bay: mỗi đội chỉ vài người chạy tới điểm rơi (người nhận, người tranh bóng, người áp sát, người gần nhất); còn lại giữ đội hình | 2 người, trong 22 m |

- File: `match-off-ball-pace.util.ts` (`OFF_BALL_PACE_BALANCE`), móc vào `projectPlayers`. Test: `match-off-ball-pace.test.js`.
- Đánh đổi: tiền vệ trung tâm đứng trong 15 m quanh người có bóng ở biên giảm từ 0,40 xuống 0,32.

### 25.61 Giữ bóng từ sân nhà lên giữa sân (2027-01-02)

> Yêu cầu: bớt mất bóng ở 1/3 sân nhà, kiểm soát bóng tốt hơn từ 1/3 tới 2/3 sân. Người dẫn bóng trước đây không thấy hậu vệ chạy tới chặn mình.

| Mã | Luật | Số (1/3 sân nhà / giữa sân) |
|---|---|---|
| SB1 | Thấy người chạy tới chặn thì dừng bóng trước chỗ hai người gặp nhau. Khả năng thấy theo tầm nhìn, thăng bằng, rê bóng | Cơ bản 0,62, sân nhà +0,18, tối đa 0,92; dừng trước 3,2 m |
| SB2 | Đang có đường chuyền an toàn: rê qua người bị trừ điểm; dẫn vào người và dẫn khi bị áp sát nặng hơn | Rê −26 / −14; dẫn khi bị áp sát −34 / −10 |
| SB3 | Đường chuyền mạo hiểm bị trừ nặng hơn, và dễ nhận ra là "chưa có gì" hơn | × 1,5 / 1,1 |
| SB4 | Bật tường và chọc khe khi có đường an toàn bị trừ điểm, trừ khi tạo cơ hội từ 0,1 xG | −16 / −9 tới −10 |
| SB5 | Có đồng đội chắc chắn nhận được thì nhả bóng sớm, ít bị cướp lúc chuyền | Còn 35 % / 60 % khả năng bị cướp |
| SB6 | Không bị "khoá" vào pha dẫn bóng đang làm: có đường chuyền tốt hơn hẳn thì chuyền | Hơn 8 / 14 điểm |
| SB7 | Chuyền cho người đang bị kèm sát ở sân nhà bị trừ điểm | Tới −24, trong 9 đv |
| SB8 | Chuyền sệt an toàn **lên trên** cho người trống được cộng nhiều hơn | × 1,8 / 2 |
| SB9 | Bù cú sút do giữ bóng lâu hơn: đường cong "sút thử", ít bị chắn hơn, lệch cao ít hơn | `blockPerCoverage` 1,1; `heightErrorShare` 5,5 |

- Chỉ áp dụng tới 2/3 sân; 1/3 cuối chơi như cũ. Đưa mốc về 0,55 đã thử và bỏ (plan.md, nhật ký).
- File: `match-safe-build-up.util.ts` (`SAFE_BUILD_UP_BALANCE`), `match-attacking-ai.util.ts` (`applyBallKeeping`, `selectAttackingAction`), `match-tick-action.ts`, `match-shot.util.ts`, `match-shot-selection.util.ts`. Test: `match-safe-build-up.test.js`.

### 25.62 Bớt phạm lỗi, chỉ xoạc khi nguy hiểm (2027-01-02)

> Yêu cầu: tranh chấp 1 đối 1 không lấy được bóng là chuyện thường, không phải lỗi; xoạc chỉ cho tình huống nguy hiểm; xoạc sau lưng lỗi nặng hơn. **Mục tiêu số lỗi đổi từ 4–6 (25.53) xuống 2–4 mỗi trận.**

| Mã | Luật | Số |
|---|---|---|
| KF1 | Tắc đứng hụt thì đối phương đi qua, hiếm khi thành lỗi; tranh 50/50, lúc đón bóng, và người đã bị qua cũng vậy | Cơ bản: đứng 0,07 → 0,02; 50/50 0,1 → 0,05; đón bóng 0,2 → 0,1; bị qua 0,2 → 0,05 |
| KF2 | Không xoạc khi mức nguy hiểm dưới ngưỡng | 0,6 |
| KF3 | Xoạc từ sau lưng: dễ thành lỗi hơn, nặng hơn, gần như luôn có thẻ | Thêm 0,3 → 0,45 khả năng lỗi; nặng thêm 0,2; thẻ vàng ít nhất 0,8 |
| KF4 | App vẽ lỗi đứng là tì người, không phải lao người | `PlayerToken.tsx` |

- File: `match-tackle.util.ts`, `match-challenge.util.ts`, `simulation-lab/sim-metrics.ts` (khoảng 2–4). Test: `match-tackle.test.js`, `match-balance-tackle.test.js`.

### 25.63 Chiều cao và bóng bổng lên phía trước (2027-01-02)

> Yêu cầu: chiều cao cộng vào sức bật; bóng bổng lên trên thì tiền đạo quay lưng với bóng còn hậu vệ nhìn thẳng, nên hậu vệ có lợi thế; người chuyền phải tính điều đó.

| Mã | Luật | Số |
|---|---|---|
| JR1 | **Tầm bật = bật nhảy + (chiều cao − 180 cm).** Dùng ở mọi pha trên không: tranh chấp, cắt bóng bổng, phá bóng, phạt góc, đá phạt | 1 điểm mỗi cm; tối đa 125 |
| AD18 | Bóng bay từ sau lưng tiền đạo tới thì hậu vệ đứng phía sau có lợi thế. Tạt từ biên và bóng trả về không tính. Hậu vệ bị bóng bay qua đầu hoặc đang chạy về khung thành mình thì mất lợi thế đó | Logit −0,75 cho tiền đạo; qua đầu 7 đv; chạy về từ 7 đv/s |
| AD19 | Người chuyền ước lượng khả năng thua trên không và trừ điểm đường bổng đó; tầm nhìn cao thì tính đúng hơn. Lối chơi bóng dài trừ ít hơn | Bỏ qua tới 0,3; tối đa −30; tầm nhìn từ 40 trở xuống chỉ thấy 35 % |

- File: `match-jump-reach.util.ts`, `match-aerial-duel.util.ts` (`getFacingEdge`, `AERIAL_SENSE_BALANCE`), `match-attacking-ai.util.ts` (`applyAerialSense`). Chiều cao lấy từ bảng `players`. Test: `match-aerial-duel.test.js`.

### 25.64 Biết quay đầu (2027-01-02)

> Yêu cầu: người có bóng chỉ biết đi lên. Sát biên cuối không chuyền, không sút được thì vẫn đi tới hết sân; có 2–3 người trước mặt vẫn dẫn thẳng rồi mất bóng. Trước khi sửa, mọi hướng dẫn bóng đều là hướng lên, và dẫn thẳng vào từ hai người mất bóng 56 %.

| Mã | Luật | Số |
|---|---|---|
| QD1 | **Nhận ra hết đường lên:** (a) sát vạch cuối và lệch khỏi khung thành, hoặc (b) từ hai người trừ thủ môn đứng chắn trước mặt **và không có góc chuyền lên** cho người trống. Trong vòng cấm đối phương không tính (b). (a) luôn thấy; (b) theo tầm nhìn và thăng bằng. Đã quay về thì không quay lên lại ngay | (a) ≤ 10 đv, lệch ≥ 9 đv, giữ tới 20 đv; (b) trong 10 m, giữ tới 14 m; thấy 0,6 ± 0,008 mỗi điểm trên / dưới 50, tối đa 0,96 |
| QD2 | **Quay về khoảng trống:** về sau, chéo vào trong, chéo ra ngoài hoặc ngang vào trong, chọn hướng thoáng nhất. Quay lưng với hậu vệ thì không bị ép vào pha tranh chấp trực diện. Bị vây kín thì không quay | 7 đv; cần ít nhất 3 m trống; 50–68 điểm |
| QD3 | Lúc đó chuyền về hoặc ngang chắc chắn cho người trống được cộng; rê qua người và chuyền ép lên trên bị trừ. Tạt, căng ngược và đường tạo cơ hội thật không bị trừ. Không bị khoá vào pha đang dẫn | +14; −20; −12 |
| QD4 | Không pha dẫn hay rê nào có đích vượt vạch cuối sân | Cách vạch ít nhất 2,5 đv |
| QD5 | Bù cú sút và bàn thắng vì đội giữ bóng lâu hơn: sút thử nhiều hơn khi cơ hội từ 0,025 xG, ít bị chắn hơn, mỗi xG thành nhiều bàn hơn | `haveAGoCurve`; `blockPerCoverage` 1; `goalsPerXg` 1,2 |

- Không áp dụng khi đang có đường vào vòng cấm (25.54) hoặc đường xuống biên còn trống (25.58 AF6).
- File: `match-turn-back.util.ts` (`TURN_BACK_BALANCE`), `match-attacking-ai.util.ts` (`findBestCarryLane`, `applyTurnBack`), `match-tick-action.ts`. Test: `match-turn-back.test.js`.

### 25.65 Nhịp thủ môn lao ra (2027-01-02)

> Yêu cầu: bóng trông rất chậm mà thủ môn lao ra quá nhanh. Trước khi sửa: ra bắt bóng bổng tới 8,9 m/s, ra chặn đường chuyền sệt 10,7 m/s, và chạy 5,9 m/s tới quả bóng gần như đứng yên.

| Mã | Luật | Số |
|---|---|---|
| TM1 | **Chỉ ra đón quả bóng kịp tới.** Quãng chạy phải vừa với thời gian bóng bay, trừ lúc phản xạ và tầm tay; không kịp thì ở lại khung thành. Người chuyền cũng tính như vậy | Phản xạ 0,2 s; tầm tay 1,2 m; bóng sệt tính 18 m/s |
| TM2 | **Tốc độ chạy ra riêng cho thủ môn,** chậm hơn nước rút của cầu thủ khác: ôm bóng lăn, đuổi bóng không chủ, đấm bóng, phá bóng | 4 + 0,016 × tốc độ (m/s) |

- File: `match-keeper-claim.util.ts` (`KEEPER_RUN_BALANCE`), `match-keeper.util.ts`, `match-pass-flight.util.ts`, `match-clearance-flight.util.ts`, `match-projection.util.ts`, `match-tick.ts`. Test: `match-keeper-run.test.js`.
- Lao ra trước mặt tiền đạo (G6) và đổ người cản cú sút giữ luật riêng.

Số đo trước và sau của 25.60–25.65: plan.md, "Nhật ký test và số đo".

### 25.66 Tham gia phòng ngự và quyết liệt (2027-01-02)

> Yêu cầu: thêm chỉ số defensive engagement, tackling (đã có: `tackle`), aggression; thấp ở tiền đạo, trung bình ở tiền vệ tấn công, vì tiền đạo cắt và cướp bóng quá nhiều ở 1/3 sân đối phương. Gốc của lỗi: khả năng cắt đường chuyền chỉ dao động 0,7–1,3, nên người có `tackle` 30 vẫn được 72 % của một trung vệ.

| Mã | Luật | Số |
|---|---|---|
| DE1 | **Phần tham gia** tính từ `defensiveEngagement`: số cơ hội giành bóng mà cầu thủ thật sự đi giành | ≤ 20 → 0,12; 65 → 1; tối đa 1,1 |
| DE2 | Cắt đường chuyền nhân với phần tham gia, và `tackle` thấp bị trừ nặng hơn. Chặn bóng ngay chân người chuyền giảm ít hơn. Người chuyền tính rủi ro theo đúng mô hình đó | Hệ số `tackle` 0,5–1,3 (trước 0,7–1,3) |
| DE3 | Chọn người áp sát: người ít tham gia bị coi là đứng xa hơn; tầm ra hỗ trợ và quãng dời về đối phương (25.59) cũng ngắn lại | Tới +5 đv; còn ít nhất 55 % / 45 % |
| DE4 | Tắc bóng, vào bóng lúc đối phương nhận hoặc nhả bóng, bước lên chặn người dẫn: nhân với phần tham gia | – |
| DE5 | `aggression` đổi mức liều khi vào bóng, kéo theo nguy cơ phạm lỗi và thẻ | ±0,5 mỗi 100 điểm, giữa là 60 |
| DE6 | Đua tới đường chuyền của đối phương: người ít tham gia xuất phát muộn hơn. Tranh 50/50 tính thêm `aggression`. Bóng bật ra từ cú sút của đội mình không bị ảnh hưởng | Muộn tới 0,6 s × phần thiếu |

- Mọi luật đều là tỉ lệ: tiền đạo vẫn có lúc cướp được bóng. Cầu thủ không có giá trị lưu sẵn thì suy theo vị trí (5.0).
- File: `match-engagement.util.ts` (`ENGAGEMENT_BALANCE`), `player-stats.util.ts` (`DEFENDING_BY_LINE`). Test: `match-engagement.test.js`.

### 25.67 Chỉ số đá phạt (2027-01-02)

> Yêu cầu: thêm set piece taking, dùng cho mọi tình huống cố định trừ penalty.

| Mã | Luật | Số |
|---|---|---|
| FK2 | **Ai đá phạt:** chỉ số này nặng nhất, cho cả đá thẳng và treo bóng | 60 %, còn lại là dứt điểm hoặc chuyền |
| FK3 | **Đá thẳng khung thành:** khả năng vào và việc có chọn sút hay không | 65 % đá phạt + 35 % dứt điểm; giỏi từ 79, trung bình 69, kém dưới 59 |
| FK4 | **Treo bóng đá phạt và phạt góc:** độ chính xác | 55 % đá phạt, còn lại chuyền bổng và tầm nhìn |
| FK5 | **Ai đá phạt góc:** người đá giỏi nhất, không phải người đứng gần nhất. Người có Arc Cross vẫn được ưu tiên (8.2 AC6). Trung vệ ở lại đánh đầu, tiền đạo cắm cũng thường ở trong vòng cấm | Trừ 25 / 10 điểm |
| FK6 | **Quả phạt góc tốt giúp người đánh đầu** | ±0,12 điểm tranh chấp mỗi điểm, giữa là 65 |

- Penalty giữ nguyên: chọn người và tỉ lệ vào theo dứt điểm.
- File: `match-setpiece.util.ts`, `match-setpiece-setup.util.ts`. Test: `match-engagement.test.js`.

## 26. Triển khai bóng, tiền vệ và vòng cấm đông người

> Đặc tả viết trước khi code (plan.md Phase 9). Trạng thái dùng cùng ký hiệu với mục 25: ✅ / 🟡 / 🆕.

### 26.1 Vấn đề cần giải quyết

| Thấy trên UI | Nguyên nhân trong code | Mục |
|---|---|---|
| Hậu vệ vừa lấy được bóng là phất dài lên cuối sân | Chuyền dài chỉ bị trừ điểm khi "bỏ qua tuyến"; không so với phương án ngắn an toàn đang có | 26.4 |
| Trong vòng cấm nhà chuyền cho nhau 2–5 m rồi mất bóng | Không trừ điểm khi người nhận đang bị kèm ngay trước khung thành nhà | 26.4 |
| Tiền đạo nhận bóng rồi chuyền ngược về hậu vệ rất xa | Tiền vệ gần nhất **luôn** bị ép chạy "người thứ ba" lên trước bóng 17–25 đv, nên không còn ai ở gần để nhả bóng | 26.3, 26.5 |
| Vòng cấm chật người vẫn sút xa | Điểm cú sút không xét số người đứng trong vùng 16 m 50 | 26.6 |
| Hàng thủ dâng cao, tiền đạo đối phương đứng trống nhận bóng bổng | Hàng thủ giữ vạch nhưng không có ai chịu trách nhiệm bám từng tiền đạo | 26.7 |

### 26.2 Ba khu vực theo vị trí bóng

`độ sâu = khoảng cách từ bóng tới vạch khung thành nhà` (đv, sân dài 92 đv giữa hai vạch).

| Khu | Độ sâu | Mục tiêu | Mức mạo hiểm |
|---|---|---|---|
| **Z1 Phát động** | ≤ 32 | Giữ bóng, kéo đối phương lên, đưa bóng qua tuyến ép đầu tiên | Rất thấp: mất bóng ở đây là gần như thủng lưới |
| **Z2 Triển khai** | 32–62 | Đưa bóng vào khoảng giữa hai tuyến, đổi cánh khi bị dồn | Vừa |
| **Z3 Kết thúc** | > 62 | Tạo cơ hội sút tốt, giữ bóng nếu chưa có cửa | Cao khi chuyền quyết định, thấp khi luân chuyển |

### 26.3 Ba nhiệm vụ của tiền vệ

Chia theo **vị trí đang đứng và sơ đồ**, không theo tên vị trí: sơ đồ chỉ có CM vẫn luôn có đủ ba nhiệm vụ. Chia lại ở mỗi quyết định, vị trí gốc trong sơ đồ có trọng số lớn để không đổi vai liên tục.

| Nhiệm vụ | Ai | Việc chính |
|---|---|---|
| **N6 – Mỏ neo** (1 người) | DM; nếu không có thì CM đứng thấp và gần trục giữa nhất | Luôn là điểm chuyền an toàn. **Không bao giờ** chạy vượt lên trước bóng ở Z2, Z3 |
| **N8 – Kết nối** (1 người) | Tiền vệ trung tâm gần phía bóng nhất | Nối hậu vệ với tiền đạo, nhận bóng nhả từ tiền đạo |
| **N10 – Phía xa** (số còn lại) | AM hoặc tiền vệ ở phía xa bóng | Đứng giữa hai tuyến, là điểm đổi cánh, đến vòng cấm muộn |

**Đứng ở đâu khi đội có bóng:**

| | Z1 | Z2 | Z3 |
|---|---|---|---|
| **N6** | Trước bóng 11–14 đv, trục giữa, thoát khỏi bóng che của người ép | Sau bóng 8–10 đv, lệch chéo vào giữa | Sau bóng 10–13 đv, rìa vòng cấm: đón bóng bật ra, điểm luân chuyển |
| **N8** | Hành lang trong phía bóng, trước bóng 16–20 đv | Hậu vệ / N6 có bóng: trước bóng 12 đv. **Tiền đạo / cánh có bóng: lùi sau bóng 8–10 đv, chéo vào trong** | Rìa vòng cấm phía bóng, cách bóng 10–14 đv |
| **N10** | Hành lang trong phía xa, trước bóng 24–28 đv | Hành lang trong phía xa, trước bóng 8–12 đv | Rìa vòng cấm phía xa; vào vòng cấm khi bóng ở biên |

**Tìm khoảng trống (`findSupportPocket`).** Vị trí trên chỉ là điểm gốc. Quanh điểm gốc thử nhiều điểm, chọn điểm có tổng tốt nhất của: xa đối thủ gần nhất, đường chuyền từ người cầm bóng không bị ai chắn, gần điểm gốc.

**Nhịp di chuyển:**

| Mã | Tình huống | Phản ứng |
|---|---|---|
| N20 | Tiền đạo / cánh nhận bóng mà không có tiền vệ nào trong 17 m | N8 **nước rút** tới điểm nhả bóng |
| N21 | Người cầm bóng bị ép sát | N6 và N8 cùng lại gần, mở hai góc khác nhau |
| N22 | Vừa chuyền xong | Di chuyển sang khoảng trống mới, không đứng nhìn |
| N23 | Chạy "người thứ ba" | **Chỉ khi** vẫn còn ít nhất 1 tiền vệ khác hỗ trợ gần bóng, bóng đã qua Z1, và người chạy không phải N6 |
| N24 | Bóng sang cánh kia | Cả ba dịch theo; N8 và N10 có thể đổi vai cho nhau |
| N25 | Mất bóng | N6 chắn trước trung vệ; N8 ép ngay nếu trong 10 đv; N10 lùi về hàng tiền vệ |

**Phân phối khi tiền vệ có bóng** (xét theo thứ tự, chọn phương án điểm cao nhất):

| Mã | Tình huống | Lựa chọn |
|---|---|---|
| N30 | Quay được người, có người chạy sau lưng hàng thủ | Chọc khe |
| N31 | Tiền đạo hoặc N10 trống giữa hai tuyến | Chuyền thẳng vào chân |
| N32 | Phía bóng có ≥ 2 đối thủ hơn mình | Đổi cánh sang phía xa |
| N33 | Trước mặt trống ≥ 10 đv | Dẫn bóng để kéo người ra |
| N34 | Bị ép từ sau lưng | Một chạm về N6 / hậu vệ gần nhất |
| N35 | Không có cửa tiến lên | Luân chuyển ngang 10–20 m, chờ đội hình dịch chuyển |

| N26 | Vừa nhận bóng từ ai đó | Không trả lại ngay cho chính người đó nếu bóng không tiến lên. Không chuyền < 8 m cho người cũng đang bị kèm |

**Chơi một chạm (N40–N43).** Khi bóng tới chân người nhận, có thể bỏ qua nhịp khống chế:

| Mã | Tình huống | Khả năng chơi một chạm |
|---|---|---|
| N40 | Nhận tạt / căng ngược trong phạm vi 17 m trước khung thành | Cao: **đánh đầu hoặc dứt điểm một chạm** |
| N41 | Đang bật tường / phối hợp tam giác | Trung bình |
| N42 | Đối thủ sắp áp sát (< 0.55 s) | Tăng theo kỹ thuật; nếu không thì khống chế |
| N43 | Bóng bật ra trước khung thành (S4, C2) | Luôn một chạm: đá bồi hoặc phá |

### 26.4 Phát động từ tuyến dưới (Z1)

**Đội hình khi phát động:**

| Ai | Vị trí |
|---|---|
| Thủ môn | Điểm chuyền về an toàn, lệch về phía trống |
| 2 trung vệ | Tách rộng hai bên vòng cấm, cách nhau 22–30 đv |
| Hậu vệ biên phía bóng | Sát biên, **ngang hoặc trước bóng không quá 8 đv**: điểm thoát bóng ngắn |
| Hậu vệ biên phía xa | Giữ rộng, cao hơn một chút, chờ đổi cánh |
| N6, N8, N10 | Ba độ cao khác nhau (26.3) |
| Cánh, tiền đạo | Giữ rộng và giữ sâu để kéo hàng thủ đối phương lùi lại |

**Thang quyết định**, xét từ trên xuống và chỉ bước xuống khi bậc trên không an toàn:

| Mã | Điều kiện | Hành động |
|---|---|---|
| U1 | Vừa cướp được bóng, đối thủ còn sát bên | Chuyền ngay cho người trống cách 8–22 m, **ra khỏi vùng trước khung thành**. Không chuyền 2–5 m trong vòng cấm |
| U2 | N6 hoặc N8 trống | Chuyền vào tiền vệ |
| U3 | Không ai ép, trước mặt trống ≥ 10 đv | Trung vệ **dẫn bóng lên** để kéo một người ra, rồi chuyền vào chỗ trống |
| U4 | Phía trước bị khoá | Chuyền ngang cho trung vệ kia hoặc về thủ môn, đổi hướng |
| U5 | Hậu vệ biên trống | Đưa ra biên |
| U6 | Phía bóng bị dồn người | Đổi cánh qua hậu vệ biên phía xa |
| U7 | Chân tiền đạo trống **và** có tiền vệ trong 17 m quanh tiền đạo | Chuyền thẳng vào chân, bỏ qua một tuyến |
| U8 | **Chỉ khi** một trong các điều kiện bên dưới đúng | Phất dài |
| U9 | Bị ép sát trong / sát vòng cấm, không còn ai an toàn | Phá bóng (25.7) |

**Khi nào được phất dài (U8):**

| Mã | Điều kiện |
|---|---|
| L1 | Có người đang bứt tốc sau lưng hàng thủ dâng cao, không việt vị, khả năng thành công ≥ 55 % |
| L2 | Không có đường chuyền ngắn nào an toàn (tốt nhất cũng < 65 %) và người cầm bóng đang bị ép |
| L3 | HLV chọn lối chơi trực diện (directness ≥ 0.7): vẫn phất nhưng trừ điểm ít |
| L4 | Đang thua ở 10 phút cuối |

Ngoài bốn trường hợp này, chuyền dài từ Z1 / Z2 bị trừ điểm. Phương án ngắn càng an toàn thì trừ càng nhiều.

**Phản ứng với cách đối phương ép:**

| Mã | Đối phương | Cách thoát |
|---|---|---|
| U10 | Lùi sâu, không ép | Trung vệ dẫn bóng qua giữa sân, hậu vệ biên dâng cao |
| U11 | 1 tiền đạo ép | Hai trung vệ và N6 tạo tam giác 3 đánh 1 |
| U12 | 2–3 người ép, kèm người | Dùng thủ môn làm người thứ 11; N6 lùi xuống giữa hai trung vệ |
| U13 | Bẫy ở biên | Trả về trung vệ / N6, đổi cánh. Không cố đi dọc biên |
| U14 | Khoá hết đường ngắn | L2: chuyền dài về phía tiền đạo, tiền vệ lên tranh bóng hai |

### 26.5 Tiền đạo và cánh khi nhận bóng

| Mã | Tình huống | Hành động ưu tiên |
|---|---|---|
| H1 | Quay lưng, bị kèm sát, có tiền vệ trong 17 m | **Nhả lại cho tiền vệ gần nhất**, rồi chạy chỗ |
| H2 | Không ai trong 5 đv | Xoay người, dẫn lên hoặc sút |
| H3 | Bị kèm, chưa ai lên kịp | **Che bóng** 1–2 nhịp chờ N8 chạy tới |
| H4 | Cánh hoặc tiền đạo kia đang chạy | Bật tường, chọc khe |
| H5 | Phía trước bị khoá hết | Trả về tiền vệ; hậu vệ biên phía sau nếu ở gần |
| H6 | Chỉ còn hậu vệ ở xa | Lựa chọn cuối cùng |

**Luật chuyền về:**

| Mã | Luật |
|---|---|
| V1 | Chuyền ngược > 14 m bị trừ điểm, càng xa trừ càng nhiều (tối đa khoảng 30 điểm) |
| V2 | Bỏ qua tuyến tiền vệ khi chuyền về (tiền đạo / cánh → trung vệ, thủ môn) bị trừ thêm nếu có tiền vệ nhận được an toàn |
| V3 | Giảm trừ khi đang dẫn bàn cuối trận hoặc HLV chọn giữ bóng |
| V4 | Không trừ khi bị ép mạnh và không còn phương án nào khác |

### 26.6 Vòng cấm đông người (Z3)

`mật độ = số đối thủ (không tính thủ môn) trong vùng 16 m 50`; `số người chắn = đối thủ đứng trên đường sút`.

**"Đông"** khi mật độ ≥ 5 hoặc có ≥ 2 người chắn đường sút.

| Mã | Tình huống | Quyết định |
|---|---|---|
| K1 | Đông, cách khung thành ≥ 16 m | **Không sút xa.** Trả bóng ra cho N6 / N8 ở rìa vòng cấm |
| K2 | Đông ở phía bóng, phía xa trống | Đổi cánh qua N10 / hậu vệ biên phía xa |
| K3 | Đông, bóng ở biên, có ≥ 2 đồng đội trong vòng cấm | Tạt hoặc căng ngược ra; hậu vệ biên chồng biên tạo thêm cửa |
| K4 | Đông nhưng có khe giữa hai hậu vệ và người đang bứt tốc | Chọc khe / bật tường |
| K5 | Người ở rìa vòng cấm trống, đường sút không ai chắn | **Được sút xa**, đặc biệt người sút xa tốt |
| K6 | Đã ở trong 16 m | Sút bình thường: ở gần thì vẫn nên sút |
| K7 | Luân chuyển nhiều nhịp mà chưa có cửa | Hậu vệ biên và N10 dâng thêm người; sẵn sàng ép ngay nếu mất bóng |

Mức trừ điểm cú sút ở K1 tăng theo số người chắn và mật độ, giảm khi xG cao.

### 26.7 Hàng thủ dâng cao: bám tiền đạo chống phất dài

Áp dụng cả khi **đội mình đang có bóng** (đứng sẵn) và khi vừa mất bóng.

| Mã | Ai | Làm gì |
|---|---|---|
| X5 | Trung vệ gần tiền đạo đối phương nhất | Bám phía khung thành nhà, cách **2–4 đv**. Không đứng xa quá 6 đv |
| X5b | Trung vệ còn lại | Bọc lót, thấp hơn 4–8 đv, lệch vào trong. Nếu đối phương có 2 tiền đạo thì mỗi người bám một |
| X6 | Người đang bám, lúc bóng dài rời chân | Quay người **nước rút cùng lúc** với tiền đạo; người kia che khung thành |
| X7 | N6 | Chắn đường chuyền vào chân tiền đạo |
| X8 | Hậu vệ biên phía xa | Thu vào trong làm người thứ ba |
| X9 | Tiền đạo đã đứng dưới vạch việt vị > 2 đv | Bỏ qua, giữ vạch |

Nhờ bị bám sát, đường phất dài có xác suất thành công thấp hơn. AI của đội có bóng nhìn thấy điều đó (mục 12 dùng chung mô hình cắt bóng) nên tự giảm phất dài.

### 26.8 Mục tiêu cân bằng

Cột "Trước" đo trên 20 trận lúc viết đặc tả. Cột "Sau" đo ngày 2026-12-17 trên code đã gộp cả phòng ngự khu vực: cú sút và bàn thắng lấy từ 200 trận, các chỉ số còn lại từ 30 trận. Cột "Mục tiêu" là mục tiêu thiết kế của game, không phải số liệu giải đấu thật.

| Chỉ số (mỗi trận) | Trước | Sau | Mục tiêu |
|---|---|---|---|
| Giành bóng ở Z1 rồi phất dài trong vài nhịp đầu | 28 % | 14 % ✅ | ≤ 15 % |
| Giành bóng ở Z1 rồi mất lại trước khi qua giữa sân | 52 % | 41 % 🟡 | ≤ 38 % |
| Lên được giữa sân bằng phối hợp so với bằng phất dài | 2.2 : 2.25 | 4.2 : 1 ✅ | ≥ 2 : 1 |
| Tỉ lệ chuyền dài trong các đường chuyền ở Z1 | 23 % | 9 % ✅ | ≤ 14 % |
| Tiền đạo / cánh có bóng mà có tiền vệ trong 17 m | 72 % | 60 % 🟡 | ≥ 85 % |
| Tiền đạo / cánh chuyền về hậu vệ xa > 25 m | 0.85 | 0.33 🟡 | ≤ 0.3 |
| Sút từ ≥ 16 m khi vòng cấm đông | 0.65 | 0.07 ✅ | ≤ 0.4 |
| Cú sút / bàn thắng | 11.3 / 1.4 | 10.2 / 1.36 ✅ | 10–15 / 1.2–1.9 |

Chỉ số tiền vệ hỗ trợ tụt khi có phòng ngự khu vực: hai hàng ngang của đối thủ chặn tiền vệ ở giữa. Tiền vệ được giao đúng điểm đứng (cách tiền đạo khoảng 12 m) nhưng tới chậm.

### 26.9 Phá hàng thủ đã vào vị trí

Khi hàng thủ giữ đúng cự ly (25.10, M10–M15), chuyền ngắn và dẫn bóng không đủ để tạo cơ hội. Đội tấn công cần ba cách sau. Tất cả tính bằng đúng mô hình cắt bóng dùng để phân xử đường chuyền, nên người chuyền thấy đúng rủi ro thật.

| Mã | Tình huống | Quyết định |
|---|---|---|
| K8 | Bóng ở biên trong 1/3 cuối sân | **Tạt vào điểm, không tạt vào chân.** Ba điểm: cột gần, trước khung thành khoảng 10 đv, cột xa. Với mỗi người trong vòng cấm, lấy điểm mà người đó kịp chạy tới trong lúc bóng bay và có cơ hội cao nhất |
| K9 | Bóng bổng bay qua đầu hậu vệ | Chỉ tính hậu vệ tranh được ở **điểm rơi**. Hậu vệ đứng dưới đường bay không làm quả tạt bị loại |
| K10 | Người có bóng rảnh, có đồng đội sát vạch việt vị | Đồng đội đó **bứt tốc ra sau lưng hàng thủ** thay vì đứng chờ. Mỗi nhịp tối đa số người theo 11.x; hết cửa thì quay lại dưới vạch |
| K11 | Có người đang bứt tốc | **Chọc khe vào khoảng trống.** Xét nhiều độ sâu và hướng lệch, lấy điểm có (xác suất tới × cơ hội ghi bàn) cao nhất; bỏ điểm mà thủ môn tới trước |
| K12 | Bóng chọc khe bay sau lưng hậu vệ | Hậu vệ phải **xoay người** nên chậm hơn người đang chạy đà; hậu vệ đã chạy lùi sẵn thì không bị chậm |

Hệ quả mong muốn: tạt, chọc khe và việt vị tăng lên; sút xa khi vòng cấm đông vẫn hiếm (K1).

Trạng thái: ✅ K8–K12 (`match-chance-creation.util.ts`; người nhận nước rút theo bóng chọc khe). Đo 30 trận: 13 đường chọc khe và 3,8 quả tạt mỗi trận; 1,3 lần việt vị.

### 26.10 Chuyền rồi chạy chỗ (không chuyền qua lại tại chỗ)

> Đặc tả viết trước khi code (2026-12-17). Lỗi thấy trên UI: hai cầu thủ đứng gần nhau, một trên một dưới, chuyền lên rồi chuyền về liên tục 2–3 lần vì không có góc chuyền khác. Đo 20 trận: mỗi 100 đường chuyền có 13,6 lần trả lại ngay cho người vừa chuyền, 2,9 chuỗi A→B→A→B; trong 10,5 lần trả lại, người chuyền trước đó gần như đứng yên (di chuyển dưới 4 m). Nguyên nhân: người vừa chuyền được giữ làm N8 (N46) và đứng ở ô hỗ trợ ngay sau lưng người nhận, đúng trên đường vừa chuyền; chỉ phối hợp một-hai mới cho người chuyền chạy tiếp.

**Nguyên tắc:** chuyền xong là di chuyển. Người vừa chuyền chạy sang chỗ mới để người nhận có **một góc chuyền khác**, không đứng lại trên đường bóng cũ. Theo nguyên tắc chung, mọi luật dưới đây là **tỉ lệ hoặc điểm có trọng số**, không có ngưỡng cứng tự quyết định. Đây là việc dễ nên gần như ai cũng làm; chỉ số chỉ làm việc thực hiện chuẩn hơn hoặc kém đi.

| Mã | Luật |
|---|---|
| PM1 | **Chuyền rồi chạy chỗ (tỉ lệ):** sau đường chuyền (trừ thủ môn vì phải giữ khung thành; một-hai giữ đường chạy riêng), người chuyền **nước rút** tới một điểm mới với xác suất **92 %** khi còn sung sức và chuyền ≤ 22 m. Chuyền càng dài tỉ lệ càng giảm (còn 20 % của mức đó ở 40 m). Thể lực giảm thì tỉ lệ giảm (kiệt sức còn 55 %). Điểm mới được chọn trong các vòng 10–18 m quanh chỗ người nhận nhận bóng, chấm điểm theo: góc lệch so với đường cũ (dưới 30° bị trừ, từ 75° tính đủ), đường chuyền tới đó thông thoáng (đủ ở 6 m), khoảng trống quanh điểm, độ dài quãng chạy (trên 16 m tốn thêm; người tăng tốc nhanh chịu quãng dài hơn), nguy cơ việt vị (trừ mạnh), đồng đội đứng gần (< 8 m bị trừ) |
| PM1b | **Chọn điểm theo chỉ số:** không luôn lấy điểm cao nhất mà bốc theo trọng số. **Nhãn quan (vision)** càng cao càng chọn đúng điểm tốt nhất; nhãn quan thấp hay chọn điểm "tạm được" |
| PM2 | **Theo vị trí (trọng số):** trung vệ và DM ít muốn dâng (trọng số tiến lên 0,15 / 0,3), lên quá 6 m so với chỗ vừa chuyền bị trừ dần; hậu vệ biên 0,6, tiền vệ trung tâm 0,7, cánh, CAM, tiền đạo 1 |
| PM3 | **Trả lại người còn đứng trên đường cũ:** đường trả lại ngay cho người vừa chuyền bị trừ tới 12 điểm, giảm dần theo quãng người đó đã rời chỗ chuyền (0 m: trừ đủ, 8 m trở lên: không trừ) |
| PM4 | **Lần trả lại thứ hai liên tiếp** (A→B→A rồi lại →B): trừ thêm 16 điểm |
| PM5 | **Áp lực và nhãn quan:** bị áp sát từ mức 0,4 đến mức "áp sát mạnh" thì mức trừ PM3, PM4 giảm dần còn 40 %, vì trả về chỗ an toàn vẫn hơn mất bóng. Người cầm bóng nhãn quan cao thấy các lựa chọn khác nên tránh chuyền qua lại nhiều hơn: mức trừ nhân 0,7 (nhãn quan 0) đến 1,3 (nhãn quan 100). Phối hợp một-hai đã lên kế hoạch không bị trừ. Chọn đường chuyền vẫn là chọn theo điểm có nhiễu, nên trả lại vẫn có thể xảy ra khi đó là lựa chọn tốt nhất |
| PM6 | Điểm chạy mới giữ trong 6 nhịp, kể cả khi người nhận còn đang giữ bóng hay dẫn bóng; hết thời gian hoặc nhận lại bóng thì về nhiệm vụ thường. Người vừa chuyền vẫn là người hỗ trợ (N46), chỉ đổi chỗ đứng. Bóng nhớ đường chuyền cuối (chỗ chuyền, có phải trả lại không) để PM3, PM4 không phụ thuộc vào việc người đó có chạy hay không |

| PM7 | **Phối hợp đã lên kế hoạch:** chỉ đường trả lại của bức tường trong một-hai (A→B→A) được miễn PM3. Trong phối hợp tam giác, người làm tường chuyền tiếp cho người thứ ba; trả thẳng về người khởi đầu không được cộng điểm phối hợp. Qua lại thêm lần nữa (PM4) không bao giờ là một phần của phối hợp |

**Mục tiêu (mỗi 100 đường chuyền thành công):** chuỗi A→B→A→B ≤ 1,0 (≈ 1,5 mỗi trận 6 phút); trả lại cho người đứng yên giảm ≥ 60 % (10,5 → ≤ 4); tổng số đường chuyền thành công và số lần mất bóng thay đổi không quá ±10 %.

Trạng thái: ✅ PM1–PM7 (`match-pass-and-move.util.ts`, `createAttackingIntentions`, chấm điểm đường chuyền; bóng nhớ `lastPass`). Đo 20 trận (2026-12-17), tính trên 100 đường chuyền thành công vì cùng lúc độ dài trận đổi từ 6 xuống 5 phút:

| Chỉ số / 100 đường chuyền | Trước | Sau | Mục tiêu |
|---|---|---|---|
| Chuỗi A→B→A→B | 2,87 | 0,84 ✅ | ≤ 1,0 |
| Trả lại cho người chưa rời chỗ (< 4 m) | 10,5 | 3,1 ✅ | ≤ 4 |
| Trả lại ngay cho người vừa chuyền (mọi loại) | 13,6 | 8,2 | – |
| Mất bóng | 25,3 | 25,7 ✅ | ±10 % |

Phần lớn lần trả lại còn lại là bóng nhả ngay chạm đầu tiên (người chuyền mới kịp chạy ~3,7 m) và đường trả của một-hai; đó là bóng thật, không phải chuyền qua lại tại chỗ.

## 27. Tiền vệ theo vị trí: DM, CM, AM

> Đặc tả viết trước khi code (plan.md Phase 10). Trạng thái dùng cùng ký hiệu với mục 25: ✅ / 🟡 / 🆕.

### 27.1 Nguyên tắc: xu hướng, không phải luật cấm

- Vị trí chỉ **đẩy tỉ lệ** lên hoặc xuống. CM vẫn sút và vẫn vào vòng cấm, chỉ ít hơn AM. DM vẫn có thể ghi bàn, chỉ hiếm.
- Không có lựa chọn nào bị khoá theo vị trí. Xu hướng được áp theo ba cách:
  1. **Điểm cộng / trừ** vào điểm của từng lựa chọn (mục 12). Nhiễu ngẫu nhiên vẫn giữ nguyên, nên lựa chọn kém hơn vẫn thỉnh thoảng được chọn.
  2. **Trọng số** khi chọn người làm một việc (ai vào vòng cấm, ai chạy sau lưng hàng thủ, ai phản pressing). Chọn bằng số ngẫu nhiên tất định, giữ nguyên trong một pha bóng để không đổi qua đổi lại.
  3. **Điểm đứng** theo nhiệm vụ N6 / N8 / N10 (26.3).
- Chỉ số và tính cách cầu thủ vẫn quyết định nhiều hơn vị trí. Một CM sút xa giỏi sẽ sút nhiều hơn một AM sút kém.
- Vị trí lấy từ vị trí HLV xếp (CDM / CM / AM). Ô trên sơ đồ chỉ là nơi đứng mặc định.

### 27.2 Bảng xu hướng

**Khi đội có bóng, người đang cầm bóng:**

| Mã | Xu hướng | DM | CM | AM |
|---|---|---|---|---|
| R1 | Điểm cộng khi sút | −5 | 0 | +5 |
| R2 | Tầm sút tối đa (m, 1.3) | 19 | 20 | 23 |
| R3 | Thêm cho cú sút từ ≥ 20 m | −4 | 0 | +4 |
| R4 | Dẫn bóng (hệ số, đã có) | 0.62 | 0.86 | 0.98 |
| R5 | Rê qua người (hệ số, đã có) | 0.38 | 0.68 | 0.94 |
| R6 | Chuyền giữ bóng: ngang, về, ra biên khi chắc ăn | +4 | +2 | 0 |
| R7 | Chuyền quyết định: chọc khe, xuyên tuyến, đường chuyền tạo cơ hội | −3 | +1 | +5 |
| R8 | Giữ nhịp: giữ bóng / chờ khi không có phương án rõ ràng tốt hơn | +2 | +3 | 0 |
| R9 | Đổi cánh | +3 | +3 | 0 |

**Khi đội có bóng, không cầm bóng:**

| Mã | Xu hướng | DM | CM | AM |
|---|---|---|---|---|
| R10 | Nhiệm vụ ưu tiên (26.3) | N6 | N8 | N10 |
| R11 | Chỗ đứng khi tiền đạo / cánh có bóng | Sau bóng 18–24 m, giữa sân, chắn đường phản công | Cạnh bóng 10–14 m, chéo về phía trong | **Ngay sau hoặc cạnh tiền đạo 8–12 m**, khe giữa hai tuyến: nhận bóng nhả lại và sút |
| R12 | Trọng số được chọn vào vòng cấm khi bóng ở Z3 (ST = 1, W = 0.6) | 0.12, chỉ ô rìa vòng cấm | 0.35 | 0.8 |
| R13 | Trọng số chạy sau lưng hàng thủ (ST = 1) | 0.1 | 0.4 | 0.75 |
| R14 | Đứng rìa vòng cấm chờ bóng bật ra / căng ngược | Hiếm | Đôi khi | Thường xuyên |

**Khi đội không có bóng:**

| Mã | Xu hướng | DM | CM | AM |
|---|---|---|---|---|
| R15 | Được chọn làm người áp sát ở trung lộ (M10) | Cao | Vừa | Thấp, trừ khi bóng ở phần sân đối phương |
| R16 | Ra chân tắc bóng khi trong tầm | +25 % | 0 | −20 % |
| R17 | Chắn đường chuyền vào chân tiền đạo (X7) | Luôn ưu tiên | Khi ở gần | Hiếm |
| R18 | Phản pressing ngay sau khi mất bóng (X1) | Ít: giữ vị trí trước hàng thủ | Vừa | Nhiều |
| R19 | Lùi về khi bị phản công | Nước rút về trước hàng thủ ngay | Nước rút nếu bị vượt qua | Chạy nhẹ; ở lại làm điểm phản công khi đội đã đủ người phía sau |
| R20 | Lấp chỗ trung vệ bị kéo ra ngoài | Có | Không | Không |
| R21 | Chỗ đứng trong khối phòng ngự có tổ chức (M12, M13) | Trong hàng tiền vệ, chắn trước hàng hậu vệ | Trong hàng tiền vệ | **Không đứng trong hàng tiền vệ:** đứng trước hàng đó 6–10 m, giữa hàng tiền vệ và tiền đạo (hình 4-4-1-1 / 4-1-4-1), chắn DM đối phương, sẵn sàng phản công. Chỉ lùi vào hàng khi bóng ở 1/3 sân nhà và thiếu người |

### 27.3 Tiền vệ hỗ trợ tiền đạo

Đo ngày 2026-12-17: tiền vệ được giao đúng điểm đứng (cách tiền đạo khoảng 12 m) nhưng thực tế cách 18–20 m. Có ba nguyên nhân:

- Trong khung chuyền, dẫn bóng và sút, điểm đến của đồng đội đi qua một nhánh riêng không xét mức khẩn cấp, nên tiền vệ chỉ chạy nhẹ dù đã được đánh dấu "cần tới ngay".
- Vai N8 đổi người gần như mỗi nhịp vì chỉ xét ai gần bóng nhất. Người vừa chạy được nửa đường lại bị đổi sang việc khác.
- N10 luôn ra khe phía xa bóng, kể cả khi tiền đạo đang cần người nhả bóng.

| Mã | Luật |
|---|---|
| N44 | Bóng đang bay tới tiền đạo / cánh, hoặc họ đang có bóng, mà N8 cách > 10 m (N6 > 23 m): người đó **nước rút** tới điểm hỗ trợ. Áp dụng ở **mọi** loại khung hình |
| N45 | **Giữ nhiệm vụ:** N8 của nhịp trước giữ vai cho tới khi một tiền vệ khác gần bóng hơn ≥ 6 đv |
| N46 | **Chuyền rồi đi:** tiền vệ vừa chuyền cho tiền đạo được ưu tiên làm N8, nếu không xa bóng hơn người kia ≥ 6 đv |
| N47 | AM (N10) khi tiền đạo / cánh có bóng ở Z2 / Z3: đứng khe ngay sau hoặc cạnh người đó 8–12 m, phía trong (R11) |
| N48 | Ngoài các việc trên, cầu thủ tấn công cách điểm đến ≥ 4 đv thì chạy nhẹ, không đi bộ (25.10: không ai đứng chờ) |
| N49 | **CAM luôn là N10.** Vai được chia theo thứ tự: CAM nhận N10 trước; DM (nếu có) nhận N6; CM gần bóng nhất nhận N8. Đội chỉ có CM và CAM ở trung tâm: CM làm N8 (hoặc N6 khi bóng ở Z1), CAM vẫn đá cao. CAM chỉ làm N8 khi không còn tiền vệ nào khác. Đo 2026-12-17: trước khi sửa, CAM làm N8 68 % và N6 9 % thời gian, nên đứng sau tiền đạo tới 20 m |
| N50 | CAM làm N10 khi bóng ở Z2 và người cầm bóng không phải tiền đạo: đứng **khe giữa hai tuyến của đối thủ**, lệch nhẹ về phía bóng, trước bóng khoảng 13 đv, sau tiền đạo 8–12 m |

Ô vòng cấm theo vị trí (R12): ST ưu tiên cột gần, W cột xa, CAM chấm penalty rồi rìa vòng cấm, CM rìa vòng cấm, DM chỉ rìa vòng cấm. Người được chọn bốc thăm một lần mỗi pha bóng, nên cùng một pha không đổi người.

Lỗi phụ đã sửa: ở phạt góc, nếu ít người vào vòng cấm thì những người còn lại không có chỗ đứng và giữ điểm đến cũ ngay sát vạch khung thành. Giờ ai không vào vòng cấm cũng có một chỗ đứng ngoài vòng cấm.

### 27.4 Mục tiêu cân bằng

Batch sim phải có đủ DM / CM / AM: mỗi đội ngẫu nhiên một kiểu tuyến giữa (toàn CM; có một DM; có một AM; có DM và AM).

| Chỉ số (mỗi cầu thủ, mỗi trận) | Mục tiêu |
|---|---|
| Cú sút | AM ≥ 1.6 × CM; DM ≤ 0.5 × CM và vẫn > 0 trên 200 trận |
| Số khung hình có mặt trong vòng cấm khi đội ở Z3 | AM > CM > DM > 0 |
| Tắc bóng + cắt bóng | DM ≥ 1.3 × CM; AM ≤ 0.8 × CM |
| Số đường chuyền | CM nhiều nhất trong ba vị trí; DM có tỉ lệ chuyền thành công cao nhất |
| Đường chuyền dẫn tới cú sút trong 3 nhịp | AM nhiều nhất |
| Tiền đạo / cánh có bóng mà có tiền vệ trong 17 m | ≥ 85 % |
| Chỉ số chung (26.8: cú sút, bàn thắng, chuyền về hậu vệ xa…) | Không xấu đi |

## 28. Phễu tịnh tiến bóng tuyến giữa và vai trò phân phối bóng của CM

> Đặc tả viết trước khi code (2026-12-22). Người dùng: "thêm phễu tịnh tiến bóng tuyến giữa cho đa dạng và vai trò quan trọng phân phối bóng của CM". Mã luật: **MF**. Triển khai theo bước ở 28.8 (plan.md Phase 38); mỗi luật ghi rõ đã vào code hay chưa.

### 28.1 Đo trước khi sửa (bước 0)

Đo 30 trận bằng `midfield-funnel-probe.js` trên bản mã sau 25.41 (trận 4 phút: 362 khung, 39 lượt cầm bóng, 124 đường chuyền mỗi trận, hai đội cộng lại).

**Phễu của lượt cầm bóng bắt đầu ở sân nhà** (29,0 lượt / trận): tới Z2 81 % → có tiền vệ (DM / CM / CAM) chạm bóng ở Z2 47 % → vào 1/3 cuối 38 % → có người cầm bóng trong vòng cấm 12 % → có cú sút 21 %.

**Lần đầu vào 1/3 cuối đi tuyến nào** (10,9 lần / trận):

| Tuyến | Tỉ trọng | Sau đó vào vòng cấm | Sau đó có cú sút |
|---|---|---|---|
| Dẫn bóng | 39 % | 29 % | 43 % |
| Chọc khe / bổng ra sau lưng | 33 % | 41 % | 63 % |
| Bật tường / một chạm | 9 % | 18 % | 39 % |
| Đổi cánh | 8 % | 42 % | 58 % |
| Xuyên tuyến vào chân | 4 % | 31 % | 46 % |
| Chuyền ngắn khác | 4 % | 8 % | 46 % |
| Phất dài | 3 % | 22 % | 56 % |
| Phối hợp biên | 1 % | 50 % | 50 % |

Hai tuyến đầu chiếm 72 %; entropy 2,23 bit. Theo người chạm bóng cuối ở Z2: **không qua tiền vệ nào 46 %**, qua CM 36 %, CAM 9 %, DM 8 %. Lượt đi qua CM không kém lượt bỏ qua tuyến giữa (có cú sút 54 % so với 49 %).

**Tiền vệ chuyền ở Z2** (27,6 đường / trận): chọc khe 27 %, chuyền về 24 %, chuyền ngắn 24 %, bật tường 12 %, đổi cánh 6,5 %, dài 4,6 %, bổng qua tuyến 1,9 %, một chạm 1,3 % (entropy 2,51 bit). Cả trận tiền vệ đổi cánh 2,9 lần, chuyền xuyên tuyến vào chân 1,9 lần.

**Ai chạm bóng** (mỗi cầu thủ mỗi trận): CM 8,9 lần chạm và 8,1 đường chuyền; DM 8,7 và **8,4**; CAM 8,2 và 7,0; W 6,3 và 4,7; FB 5,7 và 5,1; ST 5,7 và 4,1; CB 3,9 và 3,7. CM chiếm 23 % số đường chuyền và 25 % số đường chuyền lên của cầu thủ ngoài sân; mục tiêu 27.4 "CM chuyền nhiều nhất" **chưa đạt** (DM nhỉnh hơn).

**Hậu vệ có bóng thì tiền vệ có mặt không:**

| Người có bóng | Tiền vệ gần nhất (p50) | Có phương án ngắn (8–18 m, trống ≥ 4 m, hành lang thoáng) | Có tiền vệ trống giữa hai tuyến đối phương | Hai tiền vệ đứng trùng tầng |
|---|---|---|---|---|
| CB ở Z1 | 13,0 m | 34 % số khung | 19 % | 33 % |
| CB ở Z2 | 11,6 m | 35 % | 17 % | 31 % |
| FB ở Z1 | 17,0 m | 28 % | 21 % | 32 % |
| FB ở Z2 | 16,3 m | 29 % | 18 % | 23 % |

**Hậu vệ chuyền lên cho ai:** CB 71 % cho tiền vệ (riêng CAM chỉ 1 %), 12 % vượt tuyến giữa tới W / ST; FB chỉ 36 % cho tiền vệ, **63 % vượt tuyến giữa tới W / ST**. Cổng "chuyền thẳng" loại 64 phương án mỗi trận của CB ở Z1 (88 % số quyết định của CB có ít nhất một phương án bị loại).

**Những điều phép đo bác bỏ** (đã nghĩ khi đọc code, nay bỏ):

- "CM có khoảng trống thì dẫn bóng thay vì phân phối": sai. CM ở Z2 chuyền 74 % số quyết định, dẫn bóng 14 %, rê 11 %; điểm chuyền tốt nhất cao hơn điểm dẫn bóng trung bình 32 điểm. Người dẫn bóng là W (52 %). Vì vậy **không cần nới cổng "chuyền hơn dẫn bóng" cho tiền vệ**.
- "Luật ổn định sau khi nhận chặn đường chuyền ngay": sai. CM chuyền ngay ở quyết định đầu tiên 74 % số lần nhận bóng (CB 81 %, DM 89 %); một lần giữ bóng của CM dài 1,26 khung.
- "CM ít chuyền lên": sai. 64 % đường chuyền của CM ở Z2 đi lên, 16 % ngang, 20 % về.
- Nhãn "dan bong vao hanh lang trong de keo doi hinh len" (83 % số khung giữ bóng) là nhãn cố định của **mọi** quyết định dẫn bóng (`toPossessionTempoDecision`), không nói gì về hành lang; khung chuyền không tính là khung giữ bóng.

**Kết luận:** CM không thiếu bóng và không thiếu ý chí chuyền lên. Thiếu ba thứ:

1. **Tiền vệ chưa tự tạo phương án.** Hậu vệ có bóng mà chỉ 28–35 % số khung có một tiền vệ nhận được đường chuyền ngắn; tiền vệ đứng theo độ lệch cố định với bóng (`getMidfieldBasePoint`), không so le (33 % trùng tầng), không lùi xin bóng, không dùng tuyến tiền vệ đối phương. Hệ quả: 46 % lần vào 1/3 cuối không qua tiền vệ nào, FB chuyền lên chủ yếu cho W.
2. **Định giá tuyến lệch.** `lineBreakValue` chỉ là quãng tiến bóng và kiểu chuyền, không đếm đối thủ bị vượt qua, nên chọc khe được điểm "xuyên tuyến" còn đường chuyền sệt vào chân người đứng giữa hai tuyến thì không. CB / FB chuyền cho CAM / W bị coi là "chuyền thẳng" (phạt ~22 điểm, hay bị loại). CB → FB và CB → CM, FB → W và FB → CM được cùng 21 điểm kết nối. Đổi cánh ở Z1 / Z2 chịu phạt U8 (~−29) và không có luật "cánh bóng đông" ngoài lối chơi Overload.
3. **Chọn tuyến là "điểm cao nhất + nhiễu ±2,2"** (`selectAttackingAction`): giữa hai tuyến gần bằng điểm, cùng một tuyến thắng mãi.

### 28.2 Tầng phễu và các tuyến

Tầng (để đo): G0 lượt bắt đầu ở sân nhà (độ sâu < 46) → G1 bóng được kiểm soát ở Z2 → G2 một tiền vệ chạm bóng ở Z2 → G3 chọn tuyến rời Z2 → G4 vào 1/3 cuối → G5 vào vòng cấm → G6 cú sút.

| Mã | Tuyến | Nhận diện (`classifyMidfieldRoute`) |
|---|---|---|
| T1 | Đổi cánh | kiểu `switch`, hoặc bóng bổng lệch ngang ≥ 30 đv mà tiến < 16 m |
| T2 | Xuyên tuyến vào chân | chuyền sệt ≤ 30 m, tiến ≥ 6 m, vượt ≥ 2 đối thủ hoặc vượt tuyến tiền vệ đối phương |
| T3 | Chọc khe / bổng ra sau lưng | kiểu `through` / `lob` |
| T4 | Phối hợp biên | chuyền ngắn (≤ 22 m) cho FB / W ở cánh hoặc nách |
| T5 | Dẫn bóng | `carry_ball` / `dribble` |
| T6 | Bật tường / một chạm | `one_two`, `one_touch`, đang trong pha phối hợp |
| T7 | Xoay bóng | chuyền về hoặc ngang (tiến < 3 m) cho GK / CB / FB / DM / CM |
| T8 | Phất dài | bóng bổng ≥ 28 m hoặc sệt ≥ 33 m lên phía trước, không thuộc T1 / T3 |

### 28.3 Luật

Nguyên tắc cho mọi mã MF: **mọi lựa chọn là một xác suất**, không có "luôn luôn" hay chuỗi động tác cố định; **việc dễ ai cũng làm được** (chuyền ngắn, xoay bóng, lùi xin bóng), chỉ số làm việc khó (thấy tuyến, đổi cánh, xuyên tuyến) **xảy ra thường hơn và chính xác hơn**. Q(chỉ số) = kẹp((chỉ số − 55) / 40; 0; 1) như 7.7. Luật chỉ đổi điểm, xác suất hoặc điểm đứng; mô hình thực hiện (độ chính xác, cắt bóng, việt vị, tranh chấp) giữ nguyên. Lần rút ngẫu nhiên nào cũng dùng hash tất định riêng, không lấy thêm số từ dòng ngẫu nhiên của quyết định.

**Nhóm A – tiền vệ tự tạo phương án (không bóng)**

| Mã | Luật | Trạng thái |
|---|---|---|
| MF1 | **Xin bóng.** Người cầm bóng là GK / CB / FB / DM ở Z1–Z2: tiền vệ N8 có thể lùi về xin bóng, cách bóng 8–14 m, lệch 25°–60° so với trục tấn công về phía hành lang thoáng hơn. Xác suất mỗi cửa sổ 6 nhịp = 0,12 + 0,40 × [không tiền vệ nào trong 14 m trống ≥ 4 đv và có hành lang thoáng] + 0,20 × áp lực lên người cầm bóng + 0,20 × Q(nhận thức tấn công), kẹp 0,08–0,92. Chỉ N8 xin bóng; N10 và **CAM không lùi** (giữ N50), N6 vốn đã đứng thấp | ✅ `getShowForBallChance`, `getShowForBallPoint` (12 điểm thử: 2 bên × 3 góc × 2 khoảng cách, chấm theo khoảng trống + hành lang − quãng chạy), rút trong `getMidfieldDutyTarget` bằng `funnelRoll` theo cửa sổ 6 nhịp và id cầu thủ nên giữ nguyên suốt cửa sổ; `evaluateAttackingStructure` nhận `tick` và tính "đã có phương án ngắn" một lần cho cả đội (`createMidfieldFunnelBase`). **Khác bản thiết kế:** bản đầu (0,30 + 0,30, N10 xin bóng với 45 %) kéo người khỏi tuyến trên (probe: W chạm bóng 30,5 → 28,0 lần / trận) và batch cho sút 11,25 → 11,09, hoà 28,5 → 32 %; hạ còn 0,12 + 0,40 và chỉ N8 thì chỉ số bảo vệ giữ được |
| MF2 | **So le theo tuyến đối phương.** Người đứng "giữa hai tuyến" (CAM, CM làm N10) đứng sau tuyến tiền vệ đối phương 4 đv thay cho độ lệch cố định với bóng; N8 đứng trước tuyến ấy. Hai tiền vệ cách nhau < 7 đv dọc và < 10 đv ngang thì người xa bóng hơn dời 7 đv theo chiều dọc. Sai số đọc tuyến ± 4 đv × (1 − Q(nhận thức tấn công)) | **không làm** (đã viết và đo, rồi bỏ). Probe 30 trận, CB có bóng ở Z1: có tiền vệ trống giữa hai tuyến 18,8 % số khung trước MF, 15,2 % sau bước 2c; thêm MF2 còn 13,0 %, bản đứng ở điểm giữa hai tuyến đối phương 14,7 % (mất bóng ở Z2 12,0 / trận), không có MF2 18,3 %. Hai tiền vệ trùng tầng 33 % ở cả ba bản. Điểm đứng cố định sau tuyến tiền vệ đối phương đưa người nhận vào đúng chỗ tuyến ấy che; túi trống của `findSupportPocket` sẵn có làm tốt hơn |
| MF3 | **Góc nhận.** `findSupportPocket` cộng điểm "mở người" × 0,35 (điểm nhận lệch 20°–70° so với trục tấn công: 1; thẳng trước mặt người chuyền: 0,3; sau bóng: 0,6) và rút có trọng số giữa các điểm cách điểm tốt nhất ≤ 0,12; người đọc trận tốt chọn đúng túi thường hơn | ✅ `findSupportPocket` nhận `attackDirection` (cộng điểm mở người) và `draw`; `drawSupportPocket` rút theo exp(chênh lệch / nhiệt độ), nhiệt độ 0,10 → 0,03 theo Q(nhận thức tấn công), lần rút giữ nguyên trong cửa sổ 6 nhịp. Chỉ áp cho điểm đứng của tiền vệ khi đội có bóng ngoài Z3; điểm hỗ trợ lúc vừa giành bóng (BU1) giữ nguyên |
| MF4 | Người xin bóng chạy gấp tới điểm (N20) | **không làm**, trừ khi đo thấy tiền vệ tới chậm (25.41 đã cho mọi người chạy nhanh) |
| MF5 | N6 lùi giữa hai trung vệ khi bị pressing cao (U12), xác suất 0,25 + 0,35 × Q(nhận thức tấn công) | **không làm** (2026-12-23), xem bước 5 ở 28.8 |

**Nhóm B – định giá lại các tuyến (có bóng)**

| Mã | Luật | Trạng thái |
|---|---|---|
| MF6 | **Tìm tiền vệ rảnh trước.** Mở rộng U2: (a) N10 / CAM đứng giữa hai tuyến, trống ≥ 5 m, chuyền sệt có xác suất hoàn thành ≥ 0,68: +7 × kẹp(khoảng trống / 9; 0,5; 1); (b) người nhận đang mở người: +4; (c) người chuyền là CB / FB và người nhận là DM / CM trống ≥ 5 m: +3 (phá thế hoà giữa tiền vệ và đường biên). Nhân (0,6 + 0,4 × Q(tầm nhìn người chuyền)) | ✅ `evaluateMidfieldFeed`, gọi từ `scoreTeamRules`; "giữa hai tuyến" = điểm nhận nằm sau tuyến tiền vệ đối phương (`getOpponentMidfieldLineY`), "mở người" = `getOpenBodyValue` (đường chuyền lệch 20°–70° so với trục tấn công); khoảng trống tính bằng đơn vị sân (≥ 5) như U2 |
| MF7 | **Xuyên tuyến thật.** Đếm đối thủ (trừ thủ môn) có độ sâu nằm giữa người chuyền và người nhận, cách đường chuyền ≤ 14 đv ngang. Chuyền sệt ≤ 30 m có xác suất hoàn thành ≥ 0,60: giá trị xuyên tuyến = lớn hơn trong (hôm nay; số người bị vượt × 0,14 + 0,22 nếu vượt tuyến tiền vệ đối phương); thưởng +9 × giá trị ấy × (0,5 + 0,5 × Q(tầm nhìn)). Chuyền sệt ≤ 30 m vào chân người trống ≥ 6 m, hoàn thành ≥ 0,64: phạt "chuyền thẳng" × 0,35 và không bị loại (U7) | ✅ `countBypassedOpponents`, `crossesMidfieldLine`, `evaluateLinePass` (mã MF7 trong `scoreTeamRules`), `isFeetPassToFreeMan` (trong `createPassOption`). **Khác bản thiết kế:** `lineBreakValue` sẵn có **giữ nguyên** vì nó còn mở các ngoại lệ "đường chuyền nguy hiểm" (+10, miễn cổng chuyền); giá trị "số người bị vượt" chỉ dùng cho điểm thưởng MF7. Điều kiện thêm: tiến ≥ 6 m, người nhận trống ≥ 4 đv; không tính chọc khe (đã có giá trị riêng) |
| MF8 | **Đổi cánh khi cánh bóng đông** (N32 cho mọi đội). ≥ 5 đối thủ trong 22 đv ngang và 18 đv dọc quanh bóng, cánh xa có FB / W / CM trống ≥ 12 m: đổi cánh +8 × (0,5 + 0,5 × Q(chuyền bổng)), phạt U8 × 0,3. Không cộng nếu OV2 đã cộng | ✅ `isBallSideCrowded`, `evaluateCrowdSwitch` (mã MF8), `isCrowdSwitch` trong `evaluateBuildUpPass`; người nhận FB / W / CM / CAM trống ≥ 10 đv, lệch ngang ≥ 30 đv, xác suất tới nơi ≥ 0,55; đội chơi Overload dùng OV2 của mình |
| MF9 | **Phối hợp biên.** Người cầm bóng là DM / CM ở Z2, FB / W phía bóng trong 18 m đang chồng biên / luồn trong: chuyền vào hướng chạy +5 × (0,5 + 0,5 × Q(chuyền sệt)) | ✅ `evaluateWideRun` (mã MF9); "đang chồng biên / luồn trong" đọc từ trạng thái: FB / W ở ngoài hành lang giữa phía bóng, đang chạy lên ≥ 1,5 đv/s; người chuyền DM / CM / CAM, chuyền sệt lên ≤ 18 m, hoàn thành ≥ 0,68 |

**Nhóm C – chọn tuyến**

| Mã | Luật | Trạng thái |
|---|---|---|
| MF10 | **Rút tuyến có trọng số.** Cầu thủ vừa nhận bóng ở Z1–Z2, không bị áp sát mạnh: lấy phương án tốt nhất của mỗi tuyến T1–T8. Tuyến tốt nhất luôn có mặt; mỗi tuyến khác được **nhìn thấy** với xác suất 0,45 + 0,50 × Q(tầm nhìn) và phải cách tuyến tốt nhất ≤ 9 điểm. Rút một tuyến theo trọng số exp(chênh lệch / nhiệt độ), nhiệt độ 3,5 + 2,5 × áp lực × (1 − Q(thăng bằng)). Tuyến rút được là **ý định** giữ 5 nhịp: phương án thuộc tuyến ấy +6 điểm. Ý định chỉ làm nghiêng, điểm vẫn quyết định. Tuyến đội vừa dùng 3 lần liền bị −3 khi rút | ✅ `getRouteDrawSettings`, `drawMidfieldRoute` (`match-midfield-routes.util.ts`); `getOptionRoute`, `pickRouteOption` gọi trong `selectAttackingAction`, sau skill đã nạp (SK1), "sút luôn" (BL11), cam kết tối thiểu và thời gian chờ quyết định, trước quán tính hành động. Phương án đứng đầu là sút, giữ bóng, tạt hoặc căng ngang thì không rút; "chuyền ngắn khác" cũng là một tuyến trong lần rút. **Khác bản thiết kế:** (1) không có điểm ý định +6: lần rút dùng hash theo cửa sổ 5 nhịp và id cầu thủ nên giữ nguyên trong cửa sổ, tuyến rút được thắng ngay ở quyết định ấy; (2) không có "−3 cho tuyến vừa dùng 3 lần liền": một lượt cầm bóng chỉ dài khoảng 4 quyết định; (3) "ngay sau khi giành bóng" đọc bằng cửa sổ riêng **3 khung đầu của lượt cầm bóng** (`routeCounterTicks`), không dùng cờ `isTransition` (7 khung): trận 4 phút có 98 trên 136 quyết định ngoài Z3 nằm trong 7 khung đầu, nên bản theo đúng đặc tả chỉ rút 8 lần / trận và đổi lựa chọn 1 lần / trận (đo ở bước 4, 28.8) |
| MF11 | **Người thứ ba qua tiền vệ.** Tiền đạo / CAM quay lưng nhận bóng, có tiền vệ quay mặt lên trong 17 m: xác suất nhả một chạm + 0,18 × Q; tiền vệ nhận đường nhả chuyền lên cho người khác: +8 × (0,5 + 0,5 × Q(tầm nhìn)); người thứ ba chạy theo tín hiệu đường chuyền lên | **không làm** (2026-12-23), xem bước 5 ở 28.8 |
| MF12 | **Xoay bóng có mục đích.** Sau một đường chuyền về / ngang, chuyền sang phía bên kia hoặc lên hành lang khác +5; từ lần xoay thứ ba liên tiếp không bị áp sát: −3 mỗi lần | **không làm** (2026-12-23), xem bước 5 ở 28.8 |

**Nhóm D – vai trò, chỉ số, lối chơi, bất biến**

| Mã | Luật | Trạng thái |
|---|---|---|
| MF13 | **CM là trạm phân phối.** Mức áp dụng MF10 theo vị trí: CM 1,0; CAM 0,9; DM 0,85; FB 0,45; W 0,4; CB 0,35; ST 0,3. Điểm dẫn bóng **không bị trừ**, không thêm trạng thái giữ / chờ (25.41). Phép đo 28.1 cho thấy không cần nới cổng "chuyền hơn dẫn bóng" | ✅ bảng `roleDistribution` trong `MIDFIELD_FUNNEL_BALANCE`, nhân vào xác suất nhìn thấy tuyến phụ của MF10 (thủ môn 0: không rút). Ai cũng có thể thấy tuyến thứ hai (ST tầm nhìn thấp vẫn 0,14); CM tầm nhìn 95 thấy ở 0,95. Điểm dẫn bóng không bị trừ, không thêm giữ / chờ |
| MF14 | **Chỉ số theo tuyến** (28.4) | theo từng luật |
| MF15 | **Lối chơi HLV làm nghiêng tỉ lệ tuyến** (28.5): cộng vào bước rút MF10 (tối đa ± 4), không cộng vào điểm phương án nên không đếm trùng PS7. Không lối chơi: 0 | ✅ `getRouteTilts` (bảng `styleRouteTilts`), chỉ dùng trong lần rút MF10. **Thêm so với bản thiết kế** (bản chỉ cộng điểm nghiêng đổi 0,7–1,9 quyết định / trận): (a) khoảng 9 điểm của MF10 tính trên điểm **đã nghiêng**, nên tuyến lối chơi ưu tiên vào lần rút từ xa hơn, tuyến bị hạ phải gần hơn; (b) đội đã tập một lối chơi thì tìm tuyến của mình: mỗi điểm nghiêng cộng 0,05 × mức áp dụng theo vị trí (MF13) vào xác suất nhìn thấy tuyến ấy (điểm âm thì trừ), kẹp 0–0,95. Đo ở bước 6 (28.8) |
| MF16 | **Phong cách cầu thủ làm nghiêng tỉ lệ tuyến** (28.5), nhân độ mạnh e (ST5) và Q. Không phong cách: 0 | ✅ cùng hàm `getRouteTilts` (điểm của phong cách × e × Q, cộng với điểm của lối chơi rồi kẹp ± 4); `getRouteSeenShift`: Creative Playmaker +0,10 × e, Destroyer −0,10 × e vào xác suất thấy tuyến phụ. **Chưa làm:** hệ số xin bóng MF1 theo phong cách (Orchestrator × 1,3, Box-to-Box × 0,9, Destroyer × 0,8) |
| MF17 | **Bất biến** (28.6) | – |

### 28.4 Chỉ số theo tuyến (MF14)

| Tuyến | Chỉ số làm tuyến *được chọn* thường hơn | Thực hiện (không đổi) |
|---|---|---|
| T1 Đổi cánh | tầm nhìn, chuyền bổng | 25.21–25.23 |
| T2 Xuyên tuyến vào chân | tầm nhìn, chuyền sệt | cắt bóng 13.x, cú chạm đầu 25.25 |
| T3 Chọc khe / bổng | tầm nhìn; nhận thức tấn công của người chạy (FN2) | 25.30, 25.31, việt vị |
| T4 Phối hợp biên | chuyền sệt | sẵn có |
| T5 Dẫn bóng | rê bóng, thăng bằng, tăng tốc, tốc độ | DR1–DR6, 25.41 |
| T6 Bật tường / một chạm | chuyền sệt, nhận thức tấn công | 25.25 |
| T7 Xoay bóng | không cần chỉ số | chuyền sệt (dễ) |
| T8 Phất dài | chuyền bổng | L1–L4, 25.21 |

### 28.5 Lối chơi HLV (7.7) và phong cách cầu thủ (5.10)

MF15, điểm nghiêng khi rút tuyến (đội không có lối chơi: 0):

| Lối chơi | T1 | T2 | T3 | T4 | T5 | T6 | T7 | T8 |
|---|---|---|---|---|---|---|---|---|
| Possession Game | +1 | +2 | 0 | +1 | −1 | +3 | +3 | −3 |
| Quick Counter | 0 | +3 | +3 | 0 | +2 | +1 | −3 | 0 |
| Long Ball Counter | +1 | +1 | +3 | 0 | +1 | 0 | −2 | +3 |
| Out Wide | +3 | −1 | 0 | +4 | 0 | 0 | 0 | 0 |
| Long Ball | +1 | −2 | +1 | 0 | −1 | −1 | −2 | +4 |
| Overload | +2 | +1 | 0 | +3 | 0 | +3 | +1 | −2 |

MF16 (nhân e; không phong cách: 0): Orchestrator T1 +3 × Q(chuyền bổng), T2 +2 × Q(chuyền sệt), T7 +1, T5 −1, xin bóng MF1 × 1,3; Creative Playmaker T3 +3 × Q(tầm nhìn), T2 +2 × Q(tầm nhìn), T7 −1, thấy tuyến phụ +0,10; Box-to-Box T6 +2, T5 +1 × Q(rê bóng), xin bóng × 0,9; Anchor Man T7 +2, T1 +1 × Q(chuyền bổng), T3 −2, T5 −2; Destroyer T7 +2, T2 −1, T3 −2, thấy tuyến phụ −0,10, xin bóng × 0,8; Hole Player T6 +2, T3 +1; Build Up (CB) T2 +2 × Q(chuyền sệt). Các điểm PS7 / PB5 sẵn có giữ nguyên.

### 28.6 Những gì không đổi (MF17)

- Z3, tình huống cố định, thủ môn có bóng trong tay, phá bóng, phản công ngay sau khi giành bóng: không áp MF10–MF13. Phễu vòng cấm 25.30, 25.31, K1–K12 giữ nguyên. Với lần rút MF10, "ngay sau khi giành bóng" là 3 khung đầu của lượt cầm bóng (xem MF10); người bị áp sát mạnh (áp lực ≥ 0,66) cũng không rút.
- Skill đã nạp vẫn dùng ngay khi đúng tình huống (SK1), trước bước rút tuyến.
- Không đổi tốc độ, gia tốc, thể lực (25.36, 25.41): nhóm A chỉ đổi điểm đứng. Không trừ điểm dẫn bóng, không thêm giữ / chờ.
- Đội `playStyle = null` và cầu thủ không phong cách vẫn đá với MF1–MF14; MF15 / MF16 bằng 0 với họ, nên batch `--styles none` và batch không `--player-styles` cho cùng hash với batch thường.
- Tiền vệ tấn công viết **CAM**; dữ liệu lưu "AM" ánh xạ sang CAM.

### 28.7 Mục tiêu và kết quả

Probe 30 trận (hai đội cộng lại, trừ khi ghi khác). Cột "Trước" là bước 0.

| Chỉ số | Trước | Hướng | Sau |
|---|---|---|---|
| Entropy tuyến vào 1/3 cuối (bit) | 2,23 | tăng; không tuyến nào > 45 % | 2,22 (tuyến lớn nhất 38 %); sai số của probe 30 trận khoảng ± 0,07 |
| Vào 1/3 cuối có tiền vệ chạm bóng ở Z2 | 54 % | tăng | 52 % (46 % trước bước 4) |
| Entropy kiểu chuyền của tiền vệ ở Z2 (bit) | 2,51 | tăng | 2,57 |
| Tiền vệ đổi cánh / trận | 2,87 | tăng | 3,07 |
| Tiền vệ chuyền xuyên tuyến vào chân / trận | 1,90 | tăng | 2,23 |
| Đường chuyền mỗi cầu thủ: CM / DM / CAM | 8,09 / 8,35 / 7,04 | CM nhiều nhất | 8,07 / 7,18 / 5,93: CM nhiều nhất |
| Tỉ trọng CM trong số đường chuyền lên | 25,4 % | tăng | 27,0 % |
| CB ở Z1 có phương án ngắn | 34 % | tăng | 34 % (38 % trước bước 4; sai số ± 2) |
| FB chuyền lên vượt tuyến giữa | 63 % | giảm, vẫn > 0 | 56 % |
| CB chuyền lên cho CAM | 1 % | tăng | 1,5 % |
| Lượt sân nhà vào 1/3 cuối | 38 % | không giảm | 30 %: **không đạt**. Phase 46 (tranh chấp với người có bóng) đưa 38–40 % xuống 27–29 %; BL16 (30.2) và bước 4 đưa lên 30–32 % |
| Quyết định giữ / chờ mỗi trận | 0,70 | không tăng | 0,77 |

Cột "Sau" đo ngày 2026-12-23 trên bản cuối của bước 7 (probe 30 trận, seed 20261216, không lối chơi, không phong cách). Giữa hai cột có cả Phase 46 (logic.md 30). Dẫn bóng chiếm 38 % số lần đầu vào 1/3 cuối (mục tiêu ≤ 45 %), chọc khe / bổng 37 %, đổi cánh 7 %, bật tường 7 %, chuyền ngắn khác 4 %, phất dài 3 %, xuyên tuyến vào chân 2,5 %.

Chỉ số bảo vệ (batch 200 trận, baseline 2026-12-22 sau 25.41):

| Chỉ số | Baseline | Giới hạn | Sau |
|---|---|---|---|
| Bàn / trận | 2,60 | 2,2–3,2 và không giảm quá 5 % | 2,35 (seed thứ hai 2,35): trong khoảng; thấp hơn baseline 2,60 vì Phase 46 (2,43 trước bước 4) |
| Cú sút / trận | 11,25 | không giảm | 12,9 (seed thứ hai 12,8) |
| Tỉ lệ chuyền thành công | 0,825 | 0,78–0,86 | 0,822 (0,827) |
| Bị cắt bóng / trận | 23,1 | tăng không quá 10 % | 25,9 (25,0): vượt giới hạn 25,4 ở seed đầu; trước bước 4 đã là 24,7 (Phase 46 tính pha đoạt bóng ở chạm bóng đầu tiên là cắt bóng) |
| Việt vị / trận | 1,24 | 1–5 | 0,68 (0,58): dưới khoảng 1–5 của bảng này, trong khoảng 0,5–5 của `SIM_TARGETS`; 0,66 trước bước 4 |
| Tỉ lệ hoà | 0,285 | không tăng | 0,200 (0,275) |

### 28.8 Thứ tự triển khai

| Bước | Việc | Trạng thái |
|---|---|---|
| 0 | Đo baseline bằng probe | ✅ 28.1 |
| 1 | File thuần `match-midfield-routes.util.ts` (phân loại tuyến, đếm người bị vượt, tuyến tiền vệ đối phương) + test; hash batch giữ nguyên | ✅ batch 200 trận: 200 / 200 hash giống baseline |
| 2a | MF6 | ✅ probe 30 trận: CM 8,1 → 8,9 đường chuyền / người (DM 8,4 → 8,2), CM chiếm 25,4 → 27,4 % đường chuyền lên, FB chuyền lên cho tiền vệ 36 → 40 %, tiền vệ đổi cánh 2,9 → 3,7 và xuyên tuyến 1,9 → 2,4 / trận. Batch 200 trận: bàn 2,60 → 2,60, sút 11,25 → 11,27, chuyền thành công 0,825 → 0,828, cắt bóng 23,1 → 23,2, việt vị 1,24 → 1,19, hoà 28,5 → 27 % |
| 2b | MF7 | ✅ đo 10 trận: 34–66 % số quyết định ở Z1 / Z2 có một phương án MF7, được chọn ở 8–33 % (CB ở Z1 25 %, FB ở Z1 33 %, CM ở Z2 8 %); CB ở Z1 có đường chuyền vào chân được mở cổng ở 17 % số quyết định, chọn ở 2 %. Probe 30 trận: CB chuyền lên cho CAM 1,3 → 2,6 %, tiền vệ đổi cánh 3,7 → 4,1 / trận. Batch 200 trận (so với baseline): bàn 2,60 → 2,73, sút 11,25 → 11,20, chuyền thành công 0,825 → 0,834, cắt bóng 23,1 → 22,8, việt vị 1,24 → 1,24, hoà 28,5 → 23 % |
| 2c | MF8 + MF9 | ✅ đo 10 trận: CM ở Z2 có phương án MF8 ở 21 % số quyết định (chọn 6 %), MF9 ở 17 % (chọn 5 %). Probe 30 trận: tiền vệ đổi cánh 2,9 → 4,3 / trận, xuyên tuyến vào chân 1,9 → 2,4 / trận, mất bóng ở Z2 11,0 → 9,9 / trận. Batch 200 trận (so với baseline): bàn 2,60 → 2,81, sút 11,25 → 11,48, chuyền thành công 0,825 → 0,833, cắt bóng 23,1 → 22,0, việt vị 1,24 → 1,17, hoà 28,5 → 26,5 % |
| 3 | MF1–MF3 | ✅ MF1 (đã chỉnh hằng số) + MF3; **MF2 bỏ** (xem bảng 28.3). Probe 30 trận so với bước 0: CB ở Z1 có phương án ngắn 34 → 38 % số khung, FB ở Z2 29 → 38 %; FB chuyền lên cho tiền vệ 36 → 43 %, vượt tuyến giữa 63 → 54 %; CB chuyền lên cho tiền vệ 71 → 75 %; CM 8,1 → 8,5 đường chuyền / người (DM 8,0); lên – nhả – lên 4,3 → 5,1 / trận. Batch 200 trận (so với baseline): bàn 2,60 → 2,60, sút 11,25 → 11,43, chuyền thành công 0,825 → 0,832, cắt bóng 23,1 → 22,5, việt vị 1,24 → 1,20, hoà 28,5 → 29,0 % (57 → 58 trận) |
| 4 | MF10 + MF13 | ✅ 2026-12-23. Bản theo đúng đặc tả (không rút khi `isTransition`): lần rút diễn ra 8,3 lần / trận, đổi lựa chọn 1,0 lần / trận, vì trong 136 quyết định ngoài Z3 mỗi trận có 98 quyết định nằm trong 7 khung đầu của lượt cầm bóng, 7 đang trong cam kết tối thiểu, 4 bị áp sát mạnh, 3 là thủ môn cầm bóng; chỉ 24 tới được lần rút và 14 có từ hai tuyến trở lên (khoảng cách tới tuyến thứ hai: p25 3,1 điểm, p50 7,0, p75 13,5). Probe 30 trận: entropy 2,25 → 2,15, dẫn bóng 40 → 38 %; batch: sút mỗi đội 6,61 → 6,57 (trung tính). Bản đã vào code (cửa sổ phản công riêng 3 khung): 23 lần rút, đổi 2,9 lần / trận, mỗi lần bỏ trung bình 3,5 điểm. Probe 30 trận so với bản không rút: entropy 2,25 → 2,22, dẫn bóng 40 → 38 %, vào 1/3 cuối qua một tiền vệ 46 → 52 %, CM 7,7 → 8,1 đường chuyền / người (DM 7,0 → 7,2, CAM 5,8 → 5,9), tiền vệ đổi cánh 2,7 → 3,1 / trận, lượt sân nhà vào 1/3 cuối 31 → 30 %. Batch 200 trận: bàn 2,35 → 2,35, sút mỗi đội 6,61 → 6,47, chuyền 0,822 → 0,822, việt vị 0,63 → 0,68, lỗi 10,5 → 10,7, hoà 25,5 → 20,0 % (seed thứ hai 27,5 %). **Kết luận: lần rút gần như trung tính với cơ cấu tuyến** (nó chỉ chọn giữa các tuyến gần bằng điểm); giữ lại vì nó là chỗ để lối chơi và phong cách làm nghiêng (bước 6) |
| 5 | MF11 + MF12 (MF5 tuỳ chọn) | **không làm** (2026-12-23). Lý do có số đo: một lượt cầm bóng dài khoảng 8 khung và 4 quyết định; chuỗi lên – nhả – lên chỉ có 3,1 lần / trận, trong đó người thứ ba là tiền vệ 0,9 lần (MF11); xoay bóng đã là 20–21 % số đường chuyền của tiền vệ ở Z2, và với 4 quyết định mỗi lượt thì "lần xoay thứ ba liên tiếp" hiếm có chỗ xảy ra (MF12; chưa đo riêng). Cả hai luật thưởng cho việc luân chuyển thêm, mà số cú sút đang bị chặn bởi số lượt cầm bóng trong 240 giây (30.6), nên luân chuyển thêm làm ít cú sút hơn. MF5 chưa đo riêng (lượt cầm bóng chết ở Z1 vì bị cắt bóng: 2,6 lần / trận, bản cuối 2,5). Người duyệt muốn thì làm ở một đợt riêng |
| 6 | MF15 + MF16 | ✅ 2026-12-23. Đo từng quyết định (cùng một lần rút, có và không có điểm nghiêng; 20 trận, hai đội cùng lối chơi): Possession Game đổi 3,35 quyết định / trận (bật tường +1,55, xoay bóng +1,10, dẫn bóng −0,75, chọc khe −0,65, chuyền ngắn khác −0,75); Quick Counter 1,4 (xoay bóng −0,75, dẫn bóng +0,40, chọc khe +0,35, xuyên tuyến +0,20); Out Wide 1,25 (đổi cánh +0,45, phối hợp biên +0,40, xuyên tuyến −0,25); Long Ball 0,9 (phất dài +0,30, chọc khe +0,25); chỉ phong cách cầu thủ 0,5 (bật tường +0,20, đổi cánh +0,10). **Đúng chiều ở mọi lối chơi, nhưng nhỏ:** phần lớn sức kéo của lối chơi đến từ các luật PS sẵn có, đo trên cùng bản mã không có lần rút: tiền vệ ở Z2 của đội Possession Game bật tường 31 %, xoay bóng 27 %, chọc khe 18 % (không lối chơi: 26 / 20 / 26 %); Long Ball chọc khe 29 %, phất dài 3,9 % (1,8 %), FB chuyền lên vượt tuyến giữa 72 % (58 %); Out Wide tiền vệ đổi cánh 4,4 lần / trận (2,7). Batch `--styles none`: 200 / 200 hash giống batch thường. Không chạy lại ma trận 7 × 7 |
| 7 | Baseline mới, điền bảng 28.7 | bảng 28.7 đã điền (2026-12-23); mã nằm trong patch ngoài repo, **chưa đưa vào và chưa ghi baseline** (bước riêng, như 30.7) |

Bước nào làm xấu một chỉ số bảo vệ thì chỉnh hằng số của riêng bước đó; không cứu được thì bỏ luật và ghi lại ở đây.

---

## 29. Tên tiếng Anh, màn Cài đặt và hai ngôn ngữ (2026-12-22)

> Yêu cầu: "chuyển tất cả nhân vật, đội bóng thành tiếng anh. Trên UI thêm setting và ở setting có chỉnh mode tiếng việt, english (sau này sẽ có update thêm ở setting)". Người dùng chốt thêm (2026-12-22): nhân vật và đội nhận **tên tiếng Anh mới, dùng chung cho cả hai chế độ ngôn ngữ**; **dịch luôn cả truyện** sang tiếng Anh trong đợt này.
>
> Đặc tả viết trước khi code. Mã luật: EN (tên), LG (ngôn ngữ), SE (màn Cài đặt).

### 29.1 Tên tiếng Anh

| Mã | Luật |
|---|---|
| EN1 | **Mỗi nhân vật, đội bóng, cầu thủ có một tên tiếng Anh duy nhất**, hiện ở cả chế độ Tiếng Việt lẫn English. Tên riêng không đổi theo ngôn ngữ; chỉ câu chữ quanh nó đổi |
| EN2 | **Bảng đối chiếu** `story/names.md`: tên cũ → tên mới, loại (nhân vật, đội, ngôi sao đối thủ, địa danh), ghi chú. Đây là nguồn duy nhất cho việc đổi tên; muốn sửa một tên thì sửa ở bảng rồi áp lại |
| EN3 | **Nhân vật trong truyện** nhận tên Anh mới, cố giữ âm đầu hoặc nét nghĩa của tên cũ để dễ nhận ra (ví dụ Thu Hà → Hannah, Lực → Luke). Tên phải khác nhau rõ ràng, không trùng tên cầu thủ đặc biệt (Loki, Isagi Yoichi, Oren Kastell, Dario Brask, Tiago Marlen, Caio Venturim) |
| EN4 | **Danh xưng theo ngôn ngữ của câu chữ, tên thì giữ:** bản tiếng Việt viết "thầy Silas", "ông Dalton", "chị Nora"; bản tiếng Anh viết "Coach Silas", "Mr. Dalton", "Nora". Người nói không có tên riêng (Mẹ, Bố, Phóng viên, Người lạ) là danh từ chung: bản Việt giữ, bản Anh dịch (Mom, Dad, Reporter, Stranger) |
| EN5 | **Đội trong truyện** (50 đội): tên kiểu câu lạc bộ bằng tiếng Anh, dịch nghĩa hoặc tương đương (Xi Măng Núi Hồng → Red Hill Cement, Cảng Hải Đông → Eastport Dockers). Tuân luật tên đội có sẵn (`team-name.util.ts`, độ dài hiển thị) |
| EN6 | **Địa danh hư cấu trong truyện** đổi cùng lúc cho khớp tên đội (Hải Đông → Eastport), ghi trong bảng EN2. Tên nước thật giữ nguyên |
| EN7 | **Ngôi sao đối thủ viết trong truyện** (khối `sao`, khoảng 50 người) nhận tên Anh mới. Chỉ số của họ sinh theo seed của tên (1.8 S10) nên sẽ đổi nhẹ; sức mạnh (`suc_manh`) không đổi |
| EN8 | **Du đấu:** 8 nước là nước thật, giữ nguyên. Tên thành phố viết theo tiếng Anh, không dấu (Hà Nội → Hanoi, Köln → Cologne, Nürnberg → Nuremberg, Évora → Evora). Tên cầu thủ sinh tự động viết kiểu quốc tế không dấu theo từng nước (Việt Nam: "Nguyen Quang Hai"), để đội tuyển nước nào vẫn ra tên nước đó |
| EN9 | **Đã là tiếng Anh, không đổi:** các CLB và cầu thủ trong `league.json`, cầu thủ đặc biệt, bảng `countries`. Tên CLB và tên HLV do người chơi tự đặt không bị đụng tới |
| EN10 | **Dữ liệu đang có không mất:** khoá chương / màn của truyện là `chuong-N` / khoá màn, không phụ thuộc tên, nên tiến độ Story giữ nguyên. Đội sinh tự động được cập nhật tên ở lần mở du đấu / story kế tiếp (spec đổi, 1.7 T8) |
| EN11 | **Ảnh truyện:** id và thư mục nhân vật trong `story/art/manifest.json` giữ nguyên; danh sách `names` thêm tên mới, tên cũ giữ làm tên gọi khác để truyện cũ vẫn tìm ra chân dung |
| EN12 | **Đội khởi đầu, phần mở đầu "Tiến đến đỉnh cao", nhãn huy hiệu:** tên riêng còn tiếng Việt thì đổi theo cùng luật |

### 29.2 Hai ngôn ngữ

| Mã | Luật |
|---|---|
| LG1 | **Hai ngôn ngữ:** `vi` (Tiếng Việt) và `en` (English). Chọn ở màn Cài đặt, lưu trên máy (`b4f.settings.language`). Lần mở đầu tiên: máy để tiếng Việt thì `vi`, còn lại `en`. Chưa lưu theo tài khoản |
| LG2 | **Mọi chữ người chơi nhìn thấy trong app đi qua từ điển:** `t('khoá', tham số)`. Từ điển chia theo tính năng ở `apps/mobile/src/i18n/locales/`, mỗi tệp có đủ hai ngôn ngữ. Thiếu khoá tiếng Anh thì hiện tiếng Việt và cảnh báo khi dev. Test: hai ngôn ngữ có cùng bộ khoá; không còn chuỗi tiếng Việt viết thẳng trong mã màn hình (quét dấu tiếng Việt ngoài thư mục từ điển) |
| LG3 | **Đổi là thấy ngay**, không cần mở lại app; dữ liệu có chữ từ server được tải lại theo ngôn ngữ mới |
| LG4 | **Chữ do server trả về theo ngôn ngữ của người chơi:** app gửi `Accept-Language: vi` hoặc `en` ở mọi request và lúc mở socket. Thiếu header (client cũ) thì tiếng Việt. Gồm: lỗi hiện cho người chơi, nhãn mục tiêu và phần thưởng, tên và mô tả do server sinh, nhãn bình luận trận nếu server sinh. Server không dịch dữ liệu người chơi tự nhập |
| LG5 | **Số và ngày theo ngôn ngữ:** `vi` viết 360.000.000, `en` viết 360,000,000 |
| LG6 | **Tạm dừng (2026-12-22, người dùng: "dừng tất cả translate english story"): chưa có bản Anh của truyện; lời thoại, lời kể, tên chương và tên màn hiện tiếng Việt ở cả hai chế độ ngôn ngữ. Phần dưới đây là thiết kế để dành cho khi làm lại.** **Truyện có hai bản:** `story/story.md` (Việt) và `story/story.en.md` (Anh). **Thiết lập trận chỉ đọc từ `story.md`** (khối `man`, khối `sao`: đối thủ, mục tiêu, thưởng), nên luật chơi không thể lệch giữa hai ngôn ngữ; bản Anh chỉ mang chữ: tên chương, tên màn, lời thoại, lời kể, thẻ cảnh, lời giới thiệu ngôi sao. Ghép theo số chương và khoá màn. Màn chưa có bản Anh thì hiện bản Việt. Bản Anh viết tiêu đề bằng tiếng Anh (`# Chapter N:`, `## Stage M:`, `### Intro`, `### Win`, `### Lose`, `[Scene: …]`, cảm xúc `(happy)`…); parser nhận cả hai kiểu. Từ khoá chọn ảnh nền (S14) có thêm từ tiếng Anh |
| LG7 | **Bảng thuật ngữ** `apps/mobile/src/i18n/GLOSSARY.md` (Việt ↔ Anh cho thuật ngữ bóng đá và giao diện: áp sát = pressing, chọc khe = through ball, tiền vệ tấn công = CAM…) để mọi bản dịch dùng cùng một từ |

### 29.3 Màn Cài đặt

| Mã | Luật |
|---|---|
| SE1 | **Màn Cài đặt** (`/(game)/settings`), mở bằng biểu tượng bánh răng ở Sảnh. Màn đăng nhập có nút đổi ngôn ngữ nhỏ, vì người chơi mới chưa vào được Sảnh |
| SE2 | **Dựng từ một danh sách mục** (mỗi mục: tiêu đề, loại điều khiển, giá trị, hàm lưu), để sau này thêm cài đặt chỉ là thêm một phần tử. Đợt này có: "Ngôn ngữ" (Tiếng Việt / English) và "Phiên bản" (chỉ đọc) |
| SE3 | Chọn ngôn ngữ: áp ngay (LG3), lưu ngay (LG1), không cần nút "Lưu" |

---

## 30. Cân bằng trận đấu: cú sút, vòng cấm, tranh chấp, dẫn bóng

> Đặc tả viết trước khi code (2026-12-23). Người dùng duyệt bốn việc thành một đợt cân bằng ngay sau Phase 36: (1) ít cú sút mà quá trúng đích, (2) ít lần vào vòng cấm, (3) quá ít tranh chấp (tắc bóng, lỗi, thẻ vàng, phạt góc), (6) dẫn bóng lấn át các tuyến vào 1/3 cuối. Nguyên tắc của người dùng cho mọi luật: "tất cả logic đều là tỉ lệ (không được fix cứng) và 1 vài tình huống dễ thì ai cũng làm được => và dựa theo chỉ số cầu thủ thì việc thực thi nó chuẩn sát hơn". Mã luật: **BL**. Triển khai theo bước ở 30.7 (plan.md Phase 46); mỗi luật ghi rõ đã vào code hay chưa. **Trạng thái (2026-12-23):** các luật đã code nằm trong một patch ngoài repo (`phase46-server.patch`), **chưa đưa vào `apps/server`**; kết quả đo ở 30.6.

### 30.1 Đo trước khi sửa (bước 0)

Batch 200 trận (seed 20261216, baseline 2026-12-22) và bốn probe 30 trận trên bản mã của commit `91aa0b9`. Số "mỗi trận" là hai đội cộng lại. Một trận: 366 khung, 201 quyết định của người có bóng, 39 lượt cầm bóng, 124 đường chuyền.

| Chỉ số (batch 200 trận) | Hiện tại | Khoảng mục tiêu |
|---|---|---|
| Bàn / trận | 2,57 | 2,2–3,2 |
| Cú sút mỗi đội | 5,68 | 9–16 |
| Tỉ lệ sút trúng đích | 0,615 | 0,30–0,45 |
| Tỉ lệ chuyền thành công | 0,832 | 0,75–0,88 |
| Việt vị / trận | 0,735 | 0,5–5 |
| Phạm lỗi / trận | 4,07 | 10–25 |
| Thẻ vàng / trận | 0,945 | 2–5 |
| Thẻ đỏ / trận | 0,05 | 0–0,2 |
| Tỉ lệ hoà | 0,33 | 0,20–0,32 |
| Phạt góc / trận | 1,08 | chưa có khoảng (30.5) |
| Tắc bóng thành công / trận | 7,5 | chưa có khoảng (30.5) |

**Cú sút.** 43 trong 201 quyết định có phương án sút. Theo xG của phương án sút tốt nhất (số quyết định mỗi trận, tỉ lệ chọn sút):

| xG | < 0,008 | 0,008–0,025 | 0,025–0,05 | 0,05–0,10 | 0,10–0,20 | 0,20–0,35 | ≥ 0,35 |
|---|---|---|---|---|---|---|---|
| Quyết định / trận | 6,1 | 16,0 | 6,5 | 4,3 | 3,3 | 3,1 | 3,8 |
| Chọn sút | 2 % | 5 % | 32 % | 48 % | 47 % | 42 % | 58 % |

- Cú sút được chọn có xG trung bình 0,188 (bóng đá thật khoảng 0,10–0,12): AI chỉ sút cơ hội ngon. 16 quyết định mỗi trận ở xG 0,008–0,025 gần như không bao giờ thành cú sút (điểm sút 21 so với phương án thắng 80).
- Có cơ hội xG ≥ 0,025 mà không sút: 7,4 lần mỗi trận chọn dẫn bóng tiếp (luật S1 chuyển tới 46 điểm từ cú sút sang dẫn bóng), 4,1 lần chọn chuyền.
- Kết cục cú sút: thủ môn cản 43 %, trượt 26 %, bàn 20 %, bị chắn 7,5 %, cột / xà 3 %. Bóng đá thật: bị chắn khoảng 25 %, trượt khoảng 40 %. Bị chắn ít vì người sút gần như luôn có đường sút trống (AI tránh đường sút bị che), và không có ai lao vào chắn lúc dứt điểm. Trượt ít vì sai số chiều cao chỉ tồn tại ở cú sút căng bị quá lực; mọi sai số khác chỉ theo chiều ngang của khung thành.
- Bàn thắng **neo vào xG**: P(bàn | trúng đích, không bị chắn) = xG / (P(trúng đích) × P(không bị chắn)) × hệ số chỉ số. Vì vậy thêm cú sút trượt và cú sút bị chắn không đổi số bàn mỗi cú sút, miễn là xác suất mới được đưa vào phép neo.
- Điều phép đo bác bỏ: "cú sút tốt bị cổng xG tối thiểu loại". Sai: cổng `minimumShotXg` chỉ loại cú sút vô vọng (p50 cách khung thành 32 m).

**Tranh chấp.** 14,5 pha tắc bóng được tung ra mỗi trận: đoạt bóng 3,9, bị vượt qua 3,5, bóng bật ra 3,4, phạm lỗi 3,8 (26 %). Tỉ lệ phạm lỗi mỗi pha đã giống bóng đá; **thiếu là số pha tranh chấp**.

- Mỗi khung chỉ **một** hậu vệ được quyền tranh chấp (người được phân công áp sát, hoặc người đối mặt khi rê bóng), và anh ta chỉ kìm chân khi cách bóng hơn 4,65 m (34 lần đánh giá "kìm chân" mỗi trận so với 14,5 lần vào bóng).
- Dẫn bóng 75 khung mỗi trận. Hậu vệ gần đường dẫn bóng nhất: ≤ 2,35 m ở 7,7 khung (55 % có pha tắc), 2,35–4,65 m ở 6,5 khung (30 %), 4,65–7 m ở 11,4 khung (3 %), xa hơn ở 50 khung (6 %). Người dẫn bóng chạy trong khoảng trống, hậu vệ đứng cách đường chạy vài mét không bước vào.
- Chuyền 114 khung mỗi trận. Hậu vệ gần bóng nhất ≤ 1,5 m ở 11,0 khung nhưng chỉ 1,7 pha tranh chấp; 1,5–2,35 m ở 11,5 khung (1,8 pha). Người kèm sát không được vào bóng nếu không phải người được phân công áp sát, và người áp sát chỉ vào với xác suất cố định 0,65.
- Lỗi theo vùng: 1/3 giữa 1,8; cách khung thành ≤ 30 m 1,2; sân nhà 1,1; trong vòng cấm 0,07. Phạt đền 0,23 / trận. Pha tắc ở chỗ không nguy hiểm 6,2 / trận cho 1,1 lỗi; ở chỗ nguy hiểm 8,3 cho 2,7 lỗi.

**Vào vòng cấm.** 39 lượt cầm bóng, 19 lượt tới 1/3 cuối, 6,8 lượt có người cầm bóng trong vòng cấm.

- Người có bóng ở 1/3 cuối, ngoài vòng cấm (47,6 quyết định mỗi trận): **không có đồng đội nào trong vòng cấm ở 79 % số khung**, không có đồng đội nào đứng trước bóng ở 65 %. Chọn: dẫn bóng 21,6, sút 5,0, tạt 4,7, chuyền về 3,5, chuyền ngắn 3,3.
- Điểm chiếm chỗ trong vòng cấm **có được chia** (69 % số khung có từ 3 người giữ một điểm), nhưng chỉ 7 % số người ấy đang ở trong vòng cấm; người còn lại cách điểm của mình 19 m (p50). Nguyên nhân: người giữ điểm trong vòng cấm ở trạng thái chờ thời điểm (`PrepareRun`) bị ghi kiểu chạy "giữ vị trí", nên theo 25.36 không có lý do chạy nhanh và chỉ chạy chậm tới điểm, trong khi người dẫn bóng chạy nhanh. Tấn công thành pha một người.
- Hệ quả: tạt chỉ mở ở 8,6 khung trong 22 khung người có bóng đứng rộng và cao; căng ngang mở ở 1,9 khung, được chọn 0,1 lần mỗi trận. Bóng tới chân người trong vòng cấm bằng: tạt 2,1, dẫn bóng 1,9, chọc khe 0,7, còn lại 1,0.
- Bóng hai: sau pha đẩy bóng của thủ môn (1,5 / trận) chỉ 2 % có cú sút tiếp trong ba khung; sau cú sút bị chắn bật ra: 0 %.
- Dẫn bóng chiếm 44,8 % số lần đầu vào 1/3 cuối, entropy tuyến 2,03 bit (đo của Phase 38 sau bước 3; đo lại ở 30.6). Điểm cuối của một pha dẫn bóng ở 1/3 cuối không có hậu vệ nào trong 6 m ở 22 trên 24 khung: người dẫn bóng không lao vào chỗ đông, mà **không ai ra đón**.

**Phạt góc.** 1,17 / trận: cú sút bị chắn ra biên ngang 0,37, thủ môn đẩy ra biên ngang 0,55, phá bóng ra biên ngang 0,07; không có đường tạt nào bị chắn ra biên ngang. Sau một quả phạt góc: 80 % có cú đánh đầu về khung thành, **25,7 % thành bàn** (bóng đá thật khoảng 3 %). Số phạt góc không thể tăng trước khi sửa tỉ lệ này: cú đánh đầu từ phạt góc là cú sút duy nhất không neo vào xG.

**Kết luận:** bốn hiện tượng có chung gốc. Hàng thủ không ra đón người có bóng, nên người dẫn bóng chạy thoát một mình (mục 6), không có tranh chấp (mục 3), đồng đội không kịp lên nên vòng cấm trống (mục 2), và pha bóng kết thúc bằng một cú sút ngon hoặc không có cú sút nào (mục 1).

### 30.2 Luật

Nguyên tắc cho mọi mã BL: **mọi kết cục là một xác suất**, không có hạn mức ("ít nhất N cú sút"), không ép lỗi; **việc dễ ai cũng làm được** (sút gần khung thành trống, chuyền khi không ai kèm, dẫn bóng trong khoảng trống); chỉ số làm việc khó **xảy ra thường hơn và chính xác hơn**. Q(chỉ số) = kẹp((chỉ số − 55) / 40; 0; 1) như 7.7. Lần rút ngẫu nhiên mới nào cũng dùng hash tất định riêng (trận phát lại ra cùng kết quả). Mọi con số nằm trong một đối tượng cân bằng có ghi chú đo với cái gì; số dưới đây là **giá trị khởi đầu**, giá trị sau khi đo ghi ở cột trạng thái.

**Nhóm A – tranh chấp với người có bóng (mục 3 và 6)**

| Mã | Luật | Trạng thái |
|---|---|---|
| BL1 | **Đón đường dẫn bóng.** Trong khung dẫn bóng / rê bóng mà người áp sát không vào bóng, một hậu vệ ngoài sân đứng gần **đường dẫn bóng** có thể bước vào chặn. "Kịp tới" = kẹp((tầm với 2,35 m + quãng anh ta chạy được trước khi người dẫn bóng tới điểm gần anh ta nhất − khoảng cách tới đường dẫn bóng) / 2 m; 0; 1); quãng chạy theo tốc độ, tăng tốc và phản xạ (nhận thức phòng ngự). Xác suất bước vào = kịp tới × kẹp(0,42 + 0,30 × mức nguy hiểm + 0,25 × (tắc bóng − 70) / 100 + 0,25 × (nhận thức phòng ngự − 70) / 100 + 0,30 × (độ liều − 0,5) − 0,50 × phần người dẫn bóng trội hơn (rê bóng, thăng bằng, tốc độ, tăng tốc so với tắc bóng, thăng bằng, tốc độ của hậu vệ); 0,05; 0,90). Hậu vệ ở sau lưng người dẫn bóng không thuộc luật này (TF2 giữ nguyên). Kết cục do mô hình tắc bóng sẵn có quyết định như một pha đối mặt (TF3): đoạt bóng, bóng bật ra, phạm lỗi hoặc bị vượt qua. Người dẫn bóng **không chạy chậm lại** (25.36, 25.41) | đã code (`match-challenge.util.ts`, nối ở `match-tick-action.ts`). Sau khi đo: nền 0,60 (0,42 cho quá ít pha); "kịp tới" tính bằng tốc độ thật của hậu vệ (5,2 + 2,6 × Q m/s, phần phản xạ 0,45–0,85) so với người dẫn bóng (5,6 + 2,4 × Q m/s); tối đa 2 ứng viên mỗi khung; trong vòng cấm nhà × 0,5; tầm với của pha bước vào cộng thêm quãng anh ta chạy tới |
| BL2 | **Tranh chấp lúc nhả bóng do người kèm sát.** Hậu vệ ngoài sân gần bóng nhất trong 3,6 đv (không chỉ người được phân công áp sát) có thể vào bóng trước khi đường chuyền rời chân. Xác suất thay cho 0,65 cố định: kẹp(0,34 + 0,30 × độ gần (1 ở ≤ 1,2 m, 0 ở 3,6 m) + 0,25 × (tắc bóng − 70) / 100 + 0,15 × (nhận thức phòng ngự − 70) / 100 − 0,30 × (độ nhả bóng nhanh của người chuyền − 0,6); 0,08; 0,85); nhả bóng nhanh = chuyền sệt 0,4 + rê bóng 0,3 + thăng bằng 0,3. Sau đó TF2 vẫn quyết định anh ta có vào thật không (từ sau lưng 10 %). Bị vượt qua thì đường chuyền đi như thường | đã code. Lúc nhả bóng: nền 0,47, trong vòng cấm nhà × 0,6; thủ môn chuyền giữ luật cũ. **Thêm khi đo (chạm bóng đầu tiên):** đường chuyền tới chân một người đang bị kèm trong 4,2 m: người kèm có thể vào bóng đúng lúc anh ta chạm bóng, xác suất kẹp(0,17 + 0,38 × độ gần + 0,25 × (tắc bóng − 70) / 100 + 0,20 × (nhận thức phòng ngự − 70) / 100 + 0,20 × (độ liều − 0,5) − 0,30 × (chất lượng chạm bóng đầu − 0,6); 0,04; 0,75), trong vòng cấm nhà × 0,5. Kết cục cũng là xác suất: lỗi (0,05–0,50, vào từ sau lưng thì nhiều hơn), đoạt bóng hoặc chọc bóng ra (0,10–0,65 của phần còn lại, theo chỉ số hai bên), còn lại người nhận giữ được bóng |
| BL3 | **Người dẫn bóng biết rủi ro.** Điểm của phương án dẫn bóng trừ đi rủi ro bị đón đường của hành lang ấy (xác suất BL1 lớn nhất trên hành lang × xác suất thua pha đối mặt), nên ở hành lang có người đón, chuyền thắng dẫn bóng thường hơn; người rê giỏi bị trừ ít hơn. Không trừ điểm dẫn bóng trong khoảng trống | **không code.** BL1 đã làm điều người dùng yêu cầu (dẫn bóng qua chỗ có người thì rủi ro hơn, theo chỉ số hai bên); tỉ trọng dẫn bóng 44 % → 40 % (30.6). Để lại cho phễu bước 4–7 nếu entropy cần thêm |
| BL4 | **Lỗi và thẻ.** Công thức TF5 (25.22) giữ nguyên; lỗi thêm đến từ số pha tranh chấp thêm. Chỉ thêm hai hạng tử đúng với bóng đá nếu đo thấy còn thiếu: bước vào đường chạy của người nhanh hơn (BL1: + 0,10 × phần tốc độ người dẫn bóng trội hơn) và vào muộn lúc nhả bóng (BL2: + 0,06). Thẻ vàng: `yellowBase` chỉnh theo phép đo để thẻ vàng / lỗi khoảng 0,2. Bảo vệ: phạt đền không quá 0,35 / trận, thẻ đỏ trong khoảng, lỗi "từ sau lưng" không tăng tỉ trọng | đã code. Bước vào muộn khi đón đường: lỗi + 0,12 × độ muộn, lấy được bóng − 0,20 × độ muộn, độ nặng của lỗi + 0,10 × độ muộn; vào muộn lúc nhả bóng: + 0,10. **Thêm khi đo: lỗi sau khi bị vượt qua** (để chân lại, kéo áo): kẹp(0,20 + 0,14 × mức nguy hiểm + 0,20 × (độ liều − 0,5) + 0,20 × (70 − tắc bóng) / 100 − 0,15 × phần nhận thức trội hơn + phần người dẫn bóng khéo hơn; 0,03; 0,45), nhân hệ số "đã có thẻ" và "trong vòng cấm nhà" của TF5 / TF12; thẻ vàng 0,22 + 0,30 × mức nguy hiểm. `yellowBase` không đổi |
| BL5 | **Tranh bóng 50/50.** Khung giành bóng lỏng có hai người hai đội tới gần như cùng lúc: xác suất một trong hai phạm lỗi 0,04–0,14 theo độ chênh thời điểm tới, tắc bóng và thăng bằng; người tới sau là người phạm lỗi thường hơn | đã code, thành luật chính (BL1–BL4 chỉ đưa số lỗi tới 6,5): kẹp(0,10 + 0,07 × độ cùng lúc + 0,15 × (70 − tắc bóng) / 100 + 0,08 × (70 − thăng bằng) / 100; 0,02; 0,25); người thua pha tranh là người phạm lỗi 70 %; thẻ vàng 0,14; đã có thẻ × 0,55, trong vòng cấm nhà × 0,45 |

**Nhóm B – phạt góc (mục 3)**

| Mã | Luật | Trạng thái |
|---|---|---|
| BL6 | **Bóng chạm hậu vệ ra biên ngang.** (a) Cú sút bị chắn đi hết biên ngang thường hơn khi chắn gần khung thành; (b) thủ môn đẩy bóng ra biên ngang thường hơn khi cú sút đi vào góc, và thủ môn giỏi chọn đẩy ra ngoài thay vì đẩy về giữa thường hơn; (c) phá bóng dưới áp lực sâu trong vòng cấm đi hết biên ngang thường hơn, người phá bóng kém hơn thì thường hơn; (d) **đường tạt bị chắn**: hậu vệ đứng trong 4 m trên hướng tạt chắn được với xác suất 0,10–0,45 theo độ gần, nhận thức phòng ngự và tắc bóng của anh ta so với chuyền bổng của người tạt; bóng bị chắn đi hết biên ngang, ra biên dọc hoặc bật ra thành bóng hai | đã code (`match-rebound.util.ts`). (a) cú sút bị chắn đi hết biên ngang 0,27 → 0,42 (chưa theo khoảng cách); (b) 0,22 / 0,40 → 0,30 / 0,50 (chưa theo chỉ số thủ môn); (c) theo độ sâu: đánh đầu 0,30, chân 0,18, đấm bóng 0,05, nhân (0,5 + sai số của pha phá bóng), đầy đủ trong 6 đv tính từ biên ngang, hết ở 20 đv; bóng phá ra biên dọc có chủ ý giữ luật cũ; (d) làm bằng luật có sẵn "đường chuyền chạm chân hậu vệ" (P2 / P4): ở sâu phần sân nhà bóng đi hết biên ngang 0,5 trong 8 đv, hết ở 22 đv; không thêm luật chắn tạt riêng |
| BL7 | **Phạt góc là một pha tranh chấp theo xác suất.** Bên nào chạm bóng trước là một xác suất theo điểm không chiến (đánh đầu, bật nhảy, thăng bằng, thể hình) thay cho phép so cứng; hai bên ngang nhau thì hàng thủ chạm trước khoảng 65 %. Cú đánh đầu của bên tấn công **neo vào xG của chính nó** như mọi cú sút khác (S-anchor), để mỗi quả phạt góc thành bàn khoảng 3–5 % | đã code (`match-corner-duel.util.ts`): hàng thủ chạm trước = kẹp(0,74 − 0,008 × chênh điểm không chiến; 0,30; 0,90) (0,65 của đặc tả cho quá nhiều cú đánh đầu); bàn từ cú đánh đầu trúng đích = kẹp(xác suất của cú sút tương ứng × 0,40 × (1 + 0,35 × lợi thế không chiến) − 0,04 × áp lực; 0,03; 0,40). Đo: 39 % số quả phạt góc có cú đánh đầu, 4 % thành bàn |

**Nhóm C – vào vòng cấm (mục 2)**

| Mã | Luật | Trạng thái |
|---|---|---|
| BL8 | **Người giữ điểm trong vòng cấm chạy thật.** Cầu thủ được chia một điểm chiếm chỗ trong vòng cấm (K5) có kiểu chạy "chạy vào vòng cấm" thay cho "giữ vị trí", nên có lý do chạy nhanh của 25.36. Xác suất lên đường mỗi khung = xác suất phản ứng (theo chăm chỉ, thể lực) × 0,7 (pha chạy khác: 0,3), khi bóng cách khung thành ≤ 45 m. Vẫn không có nước rút (25.41) và vẫn bị kẹp theo đường việt vị | **đã thử, bỏ.** Đo bằng probe: số khung không có đồng đội nào trong vòng cấm 79 % → 80 %, quãng còn lại tới điểm p50 19,0 → 19,4 m. Người có bóng là người lên cao nhất và chạy nhanh bằng mọi người, nên không ai đuổi kịp dù có chạy thật. Lấy luật ra (bước s8c) không đổi chỉ số nào |
| BL9 | **Tạt và căng ngang theo xác suất.** Sau BL8, nếu tạt / căng ngang vẫn hiếm: điều kiện "sát biên ngang" của căng ngang đổi thành mức sâu ngang vòng cấm; đồng đội đang chạy vào vòng cấm (chưa tới) được tính là người nhận, độ chính xác theo chuyền bổng / chuyền sệt như hiện tại | không làm: phụ thuộc BL8. Khi không ai kịp vào vòng cấm, nới điều kiện tạt chỉ tạo ra đường tạt vào chỗ không người. **Đợt hai (2026-12-23): đã thử nửa "căng ngang" sau BL16, bỏ.** Căng ngang được thấy từ mức sâu ngang vòng cấm với xác suất 0,30 + 0,35 × Q(tầm nhìn) + 0,20 × Q(chuyền sệt): số quyết định có phương án căng ngang 0,8 → 4,1–5,8 / trận, nhưng người nhận đứng cách khung thành 26 m (p50), xG của cơ hội 0,01–0,02, và chỉ 0,07–0,13 lần / trận được chọn; sút mỗi đội 6,61 → 6,66 (nhiễu). Nửa "người đang chạy vào" đã có sẵn ở K8 (điểm tạt nhắm người sẽ tới trong 24 đv tính từ biên ngang) |
| BL10 | **Bóng hai trước khung thành.** Sau BL8, nếu cú sút tiếp sau pha đẩy bóng / chắn bóng vẫn hiếm: người tấn công trong 12 m phản ứng với bóng bật ra nhanh hơn theo nhận thức tấn công | không làm: đo sau BL13 vẫn 0 % cú sút tiếp trong ba khung; bóng bật ra không có người tấn công nào ở gần, cùng gốc với BL8. **Đợt hai (2026-12-23): vẫn không làm.** Đo lại: 2,3 quả bóng hai / trận (bị chắn, bị đẩy, dội khung gỗ còn trong sân); người tấn công khác gần nhất cách bóng 9,1 m (p50), hậu vệ gần nhất 4,6 m; 40 % số lần không có người tấn công nào trong 12 m. Phản ứng nhanh hơn không bù được 4,5 m, và cả khi thắng mọi quả cũng chỉ thêm khoảng 1 cú sút mỗi đội |

**Nhóm D – cú sút (mục 1)**

| Mã | Luật | Trạng thái |
|---|---|---|
| BL11 | **Thấy cửa thì có thể sút.** Mỗi quyết định có một phương án sút không bị loại: rút một lần "sút luôn" với xác suất theo xG của cú sút (khoảng 0,06 ở xG 0,01, 0,35 ở 0,05, 0,70 từ 0,15 trở lên), nhân theo thiên hướng sút của cầu thủ, ưu tiên sút của chiến thuật, sút xa (ngoài 20 m: lực sút và dứt điểm), và giảm khi một đồng đội đang ở thế rõ ràng ngon hơn. Trúng thì cú sút không bị S1 chuyển điểm sang dẫn bóng và được cộng điểm để thắng. Cổng xG tối thiểu và tầm sút tối đa giữ nguyên | đã code (`match-shot-selection.util.ts`, nối ở `match-attacking-ai.util.ts`). Đường cong sau khi đo: 0,09 ở xG 0,008; 0,24 ở 0,025; 0,34 ở 0,05; 0,36 ở 0,10; 0,38 ở 0,20; 0,40 từ 0,35 (từ 2026-12-25: 0,55 ở 0,20 và 0,82 từ 0,35, xem 25.42 CC4) (đường cong dốc của đặc tả cho cùng số cú sút với xG thấp hơn: cú sút sớm chỉ thay cú sút ngon hơn mà anh ta đang chạy tới). Nhân: thiên hướng sút (0,6 mỗi đơn vị), ưu tiên sút của chiến thuật (0,5), dứt điểm (0,85–1,15), ngoài 20 m theo chất lượng sút xa (0,45–1,25), bị áp sát (tới + 25 %), đồng đội ở thế tốt hơn (tới − 70 %), có đường chạy thoáng tới cú sút tốt hơn (tới − 95 %); kẹp 0,01–0,90. Trúng thì cú sút được chọn ngay, không qua cộng điểm |
| BL12 | **Sút trượt theo chiều cao.** Sai số chiều cao áp cho mọi cú sút (trước chỉ cú sút căng quá lực): cùng bán kính sai số (khoảng cách, áp lực, góc hẹp, độ chính xác của người sút), nên cú sút gần của người dứt điểm tốt không bay vọt xà, cú sút xa hoặc bị áp sát thì có. Xác suất trúng đích dùng cho phép neo xG tính cả chiều cao | đã code (`match-shot.util.ts`): sai số chiều cao = bán kính sai số × kẹp(4,2 × khoảng cách / 20 m; 0,9; 5,5). Hệ số không theo khoảng cách làm 54 % cú sút từ 8–12 m bay trượt, trái nguyên tắc "việc dễ ai cũng làm được", nên sát khung thành giữ hệ số cũ 0,9. Xác suất trúng đích của phép neo tính cả chiều cao và cú sút quá lực |
| BL13 | **Lao vào chắn cú sút.** Hậu vệ trong 5 m quanh người sút, ở phía khung thành, có thể lao vào chắn: xác suất theo độ gần, nhận thức phòng ngự và tắc bóng của anh ta, giảm theo độ nhanh của cú dứt điểm (một chạm, dứt điểm tốt). Cộng vào xác suất bị chắn của phép neo xG | đã code: hậu vệ trong 8 m (đầy đủ từ 2 m), lệch hướng sút không quá cos 0,35. Xác suất = kẹp(0,62 × độ gần × độ thẳng hướng × (1 + 0,3 × (tắc bóng − 70) / 100 + 0,3 × (nhận thức phòng ngự − 70) / 100) × (1 − 0,5 × (độ nhả bóng − 0,7)) × kiểu sút (một chạm / đánh đầu 0,7; bấm bóng 0,6; sút căng 1,15); 0; 0,70); gộp với xác suất bị chắn của đường sút và đi vào phép neo |
| BL14 | **Cân lại lần cuối.** Sau BL1–BL13, chỉnh các hằng số của chính các luật trên để bàn thắng 2,2–3,2 và tỉ lệ hoà ≤ 0,32; không thêm luật | đã làm (bước s7b–s9a ở 30.6) |

**Nhóm E – theo kịp pha bóng (đợt hai, 2026-12-23)**

| Mã | Luật | Trạng thái |
|---|---|---|
| BL16 | **Theo kịp pha bóng.** Đo ở bước 0 của đợt hai: ở các quyết định trong 1/3 cuối, W đang "chờ thời điểm chạy" (`PrepareRun` → `DELAY_RUN`) ở 45 % số lần, ST 42 %; pha chạy đang chờ không phải là "lý do chạy nhanh" của 25.36 MS1, nên họ chạy chậm 3,1 m/s trong khi người dẫn bóng đi 4,9 m/s **vượt qua họ**; điểm đứng của họ đúng (trước bóng 3–9 m) nhưng còn cách 14–19 m. BL8 chỉ cho họ lý do phụ (xác suất × 0,3), gần như không trúng trong 2–3 khung của một pha tấn công. Luật: cầu thủ không phải GK / CB của đội đang có bóng, khi bóng đã ở độ sâu ≥ 50 và ở phía trước anh ta ≥ 2 đv, điểm đứng của anh ta ở phía trước ≥ 5 đv, thì có **lý do chạy nhanh** ngang với người trực tiếp tham gia pha bóng: xác suất lên đường mỗi khung = xác suất phản ứng của 25.36 (chăm chỉ, thể lực) + 0,25 × Q(nhận thức tấn công), trong khoảng kẹp của 25.36. Đã chạy thì chạy tới khi điểm đứng còn cách < 2,5 đv. Không đổi tốc độ, không có nước rút (25.36, 25.41), vẫn bị kẹp theo đường việt vị | ✅ `getKeepUpWithPlay`, hạng tử `keepUp` của `getInvolvedPace` (`match-projection.util.ts`), hằng số `keepUp*` trong `INVOLVED_PACE_BALANCE`; chỉ tính khi đội có bóng và bóng không lỏng. Probe 30 trận: tỉ lệ đang chạy nhanh ở các quyết định trong 1/3 cuối W 12 → 51 %, ST 15 → 45 %, CM 7 → 53 %; tính trên mọi khung FB 12 → 20 %, CM 14 → 20 %, W 15 → 20 %, DM 8 → 15 %; thể lực cuối trận đổi không quá 1 điểm. Lượt sân nhà vào 1/3 cuối 29 → 32 %, vào vòng cấm 9 → 11 %; đường tạt có ≥ 2 đồng đội trong vòng cấm 0,5 → 1,0 / trận; quyết định ở 1/3 cuối không có đồng đội nào trong vòng cấm 84 → 79 %. **Cú sút mỗi đội không đổi đáng kể** (30.6). Đã thử ngưỡng độ sâu 36: không hơn (30.6), giữ 50 |

### 30.3 Chỉ số theo luật

| Luật | Chỉ số làm việc ấy *xảy ra thường hơn / chính xác hơn* | Phía bên kia |
|---|---|---|
| BL1 | hậu vệ: nhận thức phòng ngự, tắc bóng, tốc độ, tăng tốc, độ liều | người dẫn bóng: rê bóng, thăng bằng, tốc độ, tăng tốc |
| BL2 | hậu vệ: tắc bóng, nhận thức phòng ngự | người chuyền: chuyền sệt, rê bóng, thăng bằng |
| BL3 | người dẫn bóng: rê bóng, thăng bằng (bị trừ ít hơn) | – |
| BL5 | tắc bóng, thăng bằng | – |
| BL6 | thủ môn: phản xạ, bắt bóng; hậu vệ chắn tạt: nhận thức phòng ngự, tắc bóng | người tạt: chuyền bổng |
| BL7 | đánh đầu, bật nhảy, thăng bằng | như bên trái |
| BL8 | chăm chỉ, thể lực (25.36) | – |
| BL11 | thiên hướng sút, dứt điểm, lực sút | – |
| BL12 | dứt điểm, thăng bằng (bán kính sai số) | áp lực của hậu vệ |
| BL13 | hậu vệ: nhận thức phòng ngự, tắc bóng | người sút: dứt điểm |
| BL16 | nhận thức tấn công (đọc sớm hơn rằng pha bóng đã đi qua), chăm chỉ, thể lực (25.36) | – |

### 30.4 Những gì không đổi (BL15)

- Người có bóng đang di chuyển thì chạy nhanh, không có nước rút (25.36, 25.41). Không luật nào làm người dẫn bóng chậm lại để pha tắc trúng; chỉ xác suất và chất lượng của pha tranh chấp đổi.
- Việt vị thổi lúc chạm bóng (25.39), luật vẽ thủ môn bị đánh bại (25.40), phễu vòng cấm K1–K12, mô hình tắc bóng TF1–TF12 (kể cả việc ít vào bóng từ sau lưng).
- Phong cách cầu thủ (5.10), lối chơi HLV (7.7), chỉ đạo cá nhân (7.8) vẫn là thiên hướng và vẫn nghiêng cùng chiều: người có thiên hướng sút vẫn sút nhiều hơn, đội đá tạt vẫn tạt nhiều hơn, chỉ đạo "tắc quyết liệt" vẫn chỉ đổi độ liều.
- Đồng hồ trận 240 giây. Đồng hồ dừng ở khung phạm lỗi, đá phạt, phạt góc như cũ, nên thêm lỗi và phạt góc làm **thời gian xem** một trận dài thêm (ước 10–15 %), không làm ngắn thời gian bóng lăn.
- Bàn thắng vẫn neo vào xG: thêm cú sút trượt và bị chắn không làm đổi số bàn mỗi cú sút.
- Tiền vệ tấn công viết **CAM**; dữ liệu lưu "AM" ánh xạ sang CAM.

### 30.5 Mục tiêu

Batch 200 trận, hai seed (20261216 và 20261217); mọi chỉ số phải nằm trong khoảng **cùng lúc**.

| Chỉ số | Khoảng | Ghi chú |
|---|---|---|
| Bàn / trận | 2,2–3,2 | `SIM_TARGETS` |
| Cú sút mỗi đội | 5,5–9 | `SIM_TARGETS`; đổi từ 9–16 ngày 2026-12-23: 9–16 là con số của trận 90 phút, trận ở đây có 240 giây bóng lăn (lý do và số đo ở cuối 30.6) |
| Tỉ lệ sút trúng đích | 0,30–0,45 | `SIM_TARGETS` |
| Tỉ lệ chuyền thành công | 0,75–0,88 | `SIM_TARGETS` |
| Việt vị / trận | 0,5–5 | `SIM_TARGETS` |
| Phạm lỗi / trận | 10–25 (từ 2026-12-29: 4–6, mục 25.53) | `SIM_TARGETS`; nhắm nửa dưới của khoảng (xem ghi chú) |
| Thẻ vàng / trận | 2–5 (từ 2026-12-29: 0,8–2,5) | `SIM_TARGETS` |
| Thẻ đỏ / trận | 0–0,2 | `SIM_TARGETS` |
| Tỉ lệ hoà | 0,20–0,32 | `SIM_TARGETS`; sai số chuẩn ở 200 trận khoảng 0,033 |
| Phạt góc / trận | 4–10 | **đề xuất.** Bóng đá thật khoảng 10 / trận với khoảng 25 cú sút và 35–40 đường tạt; trận ở đây có số cú sút như thật nhưng số đường tạt ít hơn nhiều, nên khoảng dưới thấp hơn |
| Tắc bóng thành công / trận | 12–26 | **đề xuất.** Thống kê `tackles` đếm pha tắc lấy được bóng hoặc làm bóng bật ra. Với 10–25 lỗi và lỗi chiếm 25–30 % số pha tắc, số pha thành công đi kèm là 12–26 |
| Dẫn bóng trong số lần đầu vào 1/3 cuối | ≤ 45 % | thiết kế phễu 28.7; nhắm ≤ 40 % |
| Entropy tuyến vào 1/3 cuối | ≥ 2,23 bit | thiết kế phễu 28.7 |
| Bàn từ phạt góc mỗi quả | 0,02–0,06 | **đề xuất**, để phạt góc tăng mà bàn thắng không tăng theo |
| Phạt đền / trận | ≤ 0,35 | **đề xuất** (25.22 nhắm 0,2–0,3) |

Ghi chú về số lỗi: 25.22 đã chủ ý hạ lỗi từ 6,6 xuống 4–5 mỗi trận vì "phạm lỗi nhiều, kể cả ở giữa sân khi không có gì căng thẳng", tính theo lỗi trên 100 đường chuyền. Khoảng 10–25 là số của một trận bóng đá thật đặt vào một trận chỉ có 124 đường chuyền, nên mật độ lỗi trên mỗi đường chuyền sẽ cao hơn bóng đá thật. Đợt này làm lỗi tăng bằng **số pha tranh chấp** (BL1, BL2), không bằng cách làm mỗi pha tắc bẩn hơn, giữ nguyên bảo vệ "từ sau lưng" của TF2, và đo riêng phần lỗi ở chỗ không nguy hiểm.

### 30.6 Kết quả từng bước

Batch 200 trận, seed 20261216, 2 worker. `*` = ngoài khoảng mục tiêu. "Cú sút" là mỗi đội; "tắc" là tắc bóng thành công; "xem" là thời gian xem một trận (giây). Bước s0–s4a đo trên commit `91aa0b9`, từ s5a trên `75444b0`, từ s8b trên `0943488` (hai lần làm mới đều trung tính với batch chuẩn).

| Bước | Thay đổi | Bàn | Cú sút | Trúng đích | Chuyền | Việt vị | Lỗi | Vàng | Đỏ | Hoà | Phạt góc | Tắc | Xem |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| s0 | hiện trạng | 2,57 | 5,68* | 0,615* | 0,832 | 0,73 | 4,07* | 0,94* | 0,050 | 0,330* | 1,08* | 7,51* | 289 |
| s1a | BL1 (tính quãng chạy theo nhịp khung) + BL2, nền 0,42 / 0,34 | 2,59 | 5,55* | 0,614* | 0,829 | 0,71 | 4,53* | 0,98* | 0,060 | 0,255 | 1,20* | 8,93* | 290 |
| s1b | BL1 theo tốc độ thật, có tầm với và độ muộn; BL2; lỗi vào muộn; hệ số vòng cấm nhà; nền 0,55 / 0,42 | 2,68 | 5,71* | 0,621* | 0,836 | 0,74 | 6,50* | 1,64* | 0,105 | 0,290 | 1,22* | 11,59* | 299 |
| s2a | + BL5 lỗi khi tranh bóng 50/50 | 2,54 | 5,69* | 0,597* | 0,835 | 0,66 | 7,75* | 1,64* | 0,090 | 0,275 | 1,34* | 11,49* | 302 |
| s2b | + BL4 lỗi sau khi bị vượt qua | 2,56 | 5,66* | 0,597* | 0,839 | 0,65 | 9,24* | 2,04 | 0,100 | 0,245 | 1,30* | 11,27* | 306 |
| s2c | + BL2 chạm bóng đầu tiên, tầm 2,6 m (chỉ 2,5 pha mỗi trận) | 2,69 | 5,72* | 0,611* | 0,833 | 0,79 | 9,21* | 1,98* | 0,125 | 0,250 | 1,16* | 11,25* | 306 |
| s2d | tầm chạm bóng đầu tiên 4,2 m; + BL7 phạt góc | 2,50 | 5,38* | 0,614* | 0,824 | 0,68 | 9,94* | 2,12 | 0,135 | 0,320 | 1,28* | 10,63* | 308 |
| s3a | + BL6 nguồn phạt góc | 2,69 | 5,54* | 0,616* | 0,825 | 0,66 | 10,12 | 2,00* | 0,120 | 0,240 | 2,10* | 10,47* | 313 |
| s4a | + BL8 người giữ điểm trong vòng cấm chạy thật | 2,39 | 5,37* | 0,613* | 0,824 | 0,66 | 10,07 | 2,25 | 0,120 | 0,245 | 2,00* | 10,62* | 310 |
| s5a | + BL11, đường cong dốc (0,05 → 0,78) | 2,24 | 6,17* | 0,562* | 0,824 | 0,58 | 9,72* | 2,25 | 0,150 | 0,280 | 2,11* | 10,17* | 312 |
| s6a | + BL12, hệ số chiều cao 2,6 ở mọi khoảng cách | 2,14* | 6,30* | 0,459* | 0,822 | 0,63 | 9,90* | 2,13 | 0,125 | 0,340* | 2,10* | 10,21* | 314 |
| s6b | + BL13 (4,5 m, nền 0,42): 11,8 % cú sút bị chắn | 2,15* | 6,28* | 0,449 | 0,822 | 0,68 | 9,86* | 2,08 | 0,130 | 0,355* | 2,14* | 10,19* | 314 |
| s7a | BL12 theo khoảng cách (2,6 ở 20 m, 0,9 sát khung thành), tính cú sút quá lực vào phép neo; BL13 6,5 m, nền 0,5 | 2,31 | 6,30* | 0,462* | 0,824 | 0,68 | 10,10 | 2,10 | 0,135 | 0,245 | 1,91* | 10,18* | 314 |
| s7b | BL14: chiều cao 3,1; đầu thấp của BL11 0,09 / 0,24; nền BL1 0,60, BL5 0,10, chạm bóng đầu 0,17; bóng ra biên ngang 0,42 / 0,30 / 0,18 / 0,5 | 2,31 | 6,38* | 0,451* | 0,823 | 0,68 | 10,39 | 2,16 | 0,100 | 0,335* | 2,25* | 10,21* | 316 |
| s8a | BL13 8 m, đầy đủ từ 2 m, nền 0,62, tối đa 0,7 | 2,31 | 6,52* | 0,440 | 0,822 | 0,68 | 10,53 | 2,19 | 0,135 | 0,355* | 2,42* | 10,15* | 316 |
| s8b | BL11: có đường chạy thoáng thì giảm tới 95 % (trước 75 %) | 2,33 | 6,36* | 0,442 | 0,821 | 0,64 | 10,48 | 2,21 | 0,145 | 0,350* | 2,41* | 10,18* | 316 |
| s8c | bỏ BL8 | 2,26 | 6,50* | 0,441 | 0,826 | 0,61 | 10,61 | 2,17 | 0,120 | 0,330* | 2,46* | 10,07* | 318 |
| s8d | BL11: đường cong phẳng từ xG 0,05 (0,34 → 0,40) | 2,45 | 6,37* | 0,455* | 0,825 | 0,66 | 10,28 | 2,21 | 0,100 | 0,285 | 2,35* | 10,10* | 316 |
| s8e | chiều cao 3,8; nền lúc nhả bóng 0,47; nền lỗi sau khi bị vượt qua 0,20 | 2,35 | 6,35* | 0,433 | 0,825 | 0,73 | 10,99 | 2,50 | 0,125 | 0,265 | 2,40* | 10,22* | 318 |
| **s9a** | **bản cuối:** chiều cao 4,2 (tối đa 5,5); đã có thẻ × 0,55 ở BL5 và chạm bóng đầu; độ nặng của pha bước vào muộn 0,10 | 2,43 | 6,29* | 0,430 | 0,827 | 0,66 | 10,99 | 2,40 | 0,110 | 0,320 | 2,45* | 10,09* | 318 |

**Bản cuối trên hai seed:**

| Chỉ số | Khoảng | Trước | Seed 20261216 | Seed 20261217 | |
|---|---|---|---|---|---|
| Bàn / trận | 2,2–3,2 | 2,57 | 2,43 | 2,42 | đạt |
| Cú sút mỗi đội | 9–16 | 5,68 | 6,29 | 6,45 | **không đạt** |
| Tỉ lệ sút trúng đích | 0,30–0,45 | 0,615 | 0,430 | 0,435 | đạt, sát mép trên |
| Tỉ lệ chuyền thành công | 0,75–0,88 | 0,832 | 0,827 | 0,828 | đạt |
| Việt vị / trận | 0,5–5 | 0,735 | 0,66 | 0,61 | đạt, sát mép dưới (như trước) |
| Phạm lỗi / trận | 10–25 | 4,07 | 10,99 | 10,77 | đạt, sát mép dưới |
| Thẻ vàng / trận | 2–5 | 0,945 | 2,40 | 2,49 | đạt |
| Thẻ đỏ / trận | 0–0,2 | 0,05 | 0,110 | 0,165 | đạt |
| Tỉ lệ hoà | 0,20–0,32 | 0,33 | 0,320 | 0,210 | đạt, seed đầu ở đúng mép trên (sai số chuẩn 0,033) |
| Phạt góc / trận | 4–10 (đề xuất) | 1,08 | 2,45 | 2,33 | **không đạt** |
| Tắc bóng thành công / trận | 12–26 (đề xuất) | 7,51 | 10,09 | 10,73 | **không đạt** |
| Dẫn bóng trong số lần đầu vào 1/3 cuối | ≤ 45 % | 44 % | 40 % | chưa đo | đạt (probe 30 trận) |
| Entropy tuyến vào 1/3 cuối | ≥ 2,23 bit | 1,99 | 2,21 | chưa đo | **thiếu 0,02** (probe 30 trận) |
| Bàn từ phạt góc mỗi quả | 0,02–0,06 (đề xuất) | 0,257 | 0,04 | chưa đo | đạt (probe 30 trận) |
| Phạt đền / trận | ≤ 0,35 (đề xuất) | 0,23 | 0,40 | chưa đo | **vượt** trên probe 30 trận (12 quả; sai số chuẩn 0,11) |

Thời gian xem một trận 289 → 318 giây (+ 10 %), do thêm khung phạm lỗi, đá phạt và phạt góc.

**Vì sao cú sút mỗi đội không đạt.** Số cú sút bị chặn bởi số lần bóng tới tầm sút, không phải bởi ý muốn sút:

- Một trận 240 giây chỉ có khoảng 45 lượt cầm bóng và 190 quyết định của người có bóng; chỉ 16 quyết định mỗi trận có cú sút xG ≥ 0,025, và sau BL11 người có bóng đã sút ở 48–88 % số quyết định ấy. 18 cú sút mỗi trận (9 mỗi đội) đòi 40 % số lượt cầm bóng kết thúc bằng cú sút (bóng đá thật khoảng 12 %; trước đợt này 30 %).
- Sút sớm hơn không tạo thêm cú sút mà thay cú sút ngon hơn: với đường cong dốc, số cú sút của AI 10,2 → 10,5 mỗi trận còn xG mỗi cú 0,188 → 0,157 (bước s5a–s6b, bàn tụt xuống 2,14). Vì vậy đường cong được làm phẳng từ xG 0,05.
- Tranh chấp nhiều hơn làm ít pha lên bóng tới đích hơn: lượt cầm bóng từ sân nhà tới được 1/3 cuối 40 % → 27 %, tới vòng cấm 15 % → 8 % (probe phễu 30 trận), đổi lại số lượt cầm bóng 38 → 45.
- Không có cú sút thứ hai: sau cú sút bị chắn hoặc bị đẩy ra, 0 % có cú sút tiếp trong ba khung, vì không có người tấn công nào ở gần (79–80 % số khung ở 1/3 cuối không có đồng đội nào trong vòng cấm; BL8 không đổi được điều này).

Muốn tới 9 cú sút mỗi đội phải có người lên cùng pha bóng (người có bóng chờ đồng đội, tạt và căng ngang có người nhận, bóng hai): đó là việc của phễu bước 4–7 và của mục 2 mà đợt này **chưa giải quyết được**. Mục 2 (vào vòng cấm) vì vậy cũng không đạt: số quyết định trong vòng cấm 4,8 → 3,8 mỗi trận.

**Phạt góc và tắc bóng.** Hai khoảng đề xuất được viết trước khi đo, với giả định số cú sút như bóng đá thật. Với 12,7 cú sút và 5 đường tạt mỗi trận, 2,4 quả phạt góc là tỉ lệ của bóng đá thật (cú sút bị chắn 0,8, thủ môn đẩy 0,6, đường chuyền và pha phá bóng chạm hậu vệ 1,1). Tắc bóng thành công 10,1–10,7: pha đoạt bóng ở chạm bóng đầu tiên được thống kê tính là cắt bóng (22,7 → 24,7), và mỗi pha đoạt bóng thêm là một pha lên bóng mất đi. Đề nghị người duyệt quyết: hạ hai khoảng (phạt góc 2–6, tắc bóng 9–20) hoặc để phễu bước 4–7 kéo lên.

**Số lỗi theo loại** (probe 30 trận, bản cuối): 11,5 lỗi = tắc bóng 7,3 + tranh bóng 50/50 2,4 + chạm bóng đầu tiên 1,4 + không chiến 0,4. Khoảng 10–25 trái với 25.22 (đã chủ ý hạ lỗi xuống 4–5 vì "phạm lỗi nhiều ở giữa sân"): phần lớn lỗi vẫn ở cách khung thành 30–52 m.

**Cần người duyệt quyết:** (1) cú sút mỗi đội dừng ở 6,3–6,5; (2) khoảng lỗi 10–25 so với 25.22; (3) hai khoảng đề xuất ở trên; (4) phạt đền 0,40 trên probe (nút chỉnh: các hệ số "trong vòng cấm nhà" của BL1, BL2, BL5); (5) thời gian xem + 10 %; (6) bàn từ phạt góc mỗi quả 25,7 % → 4 %; (7) bốn nhãn mới không dấu ("pham loi voi … o cham bong dau tien", "doat bong ngay cham dau tien cua", "choc bong khoi chan", "… khi tranh bong") chưa có trong bảng dịch nhãn của `apps/mobile`.


**Đợt hai (2026-12-23): theo kịp pha bóng (BL16) và phễu bước 4–7.** Mục tiêu của đợt: đưa cú sút mỗi đội từ 6,3 vào 9–16 bằng cách có người lên cùng pha bóng. Đo bước 0 (probe 30 trận, hai đội cộng lại): 45,3 lượt cầm bóng mỗi trận. Lượt bắt đầu ở sân nhà 30,8: tới 1/3 cuối 29 %, vòng cấm 9 %, có cú sút 17 % (5,4 cú sút). Lượt bắt đầu ở sân đối phương 14,5: 71 %, 30 %, 32 % (4,8 cú sút). 2,1 cú sút mỗi trận không qua quyết định của người có bóng (phạt góc 0,9, đá phạt 0,6, phạt đền 0,3). Lượt sân nhà chết ở đâu: bị cắt bóng ở Z2 5,0 (chọc khe 2,3), bị tắc 2,9, bóng lỏng rồi mất 1,6, bị cắt ở Z1 2,6. Vào 1/3 cuối 19,3 lần / trận; lúc vào không có đồng đội nào trước bóng ở 57 % và không ai trong vòng cấm ở 86 %; lượt tới đó có 2,5 quyết định ở đó và cú sút đến sau 3 khung (p50). Đổi lại, hàng thủ cũng không kịp về: 62 % số quyết định ở 1/3 cuối không có hậu vệ ngoài sân nào trong vòng cấm nhà, nên 53–65 % số lần vào 1/3 cuối đã có cú sút.

Batch 200 trận, seed 20261216 (cột như bảng trên; hàng 2.0 trùng hash với baseline đã ghi):

| Bước | Thay đổi | Bàn | Cú sút | Trúng đích | Chuyền | Việt vị | Lỗi | Vàng | Đỏ | Hoà | Phạt góc | Tắc | Xem |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2.0 | hiện trạng (sau 46.9) | 2,43 | 6,29* | 0,430 | 0,827 | 0,66 | 10,99 | 2,40 | 0,110 | 0,320 | 2,45* | 10,09* | 318 |
| 2.1a | BL16, bóng ở độ sâu ≥ 50 | 2,35 | 6,61* | 0,420 | 0,822 | 0,63 | 10,46 | 2,17 | 0,185 | 0,255 | 2,58* | 10,37* | 317 |
| 2.1b | BL16 với độ sâu ≥ 36 (thử, trả về 50) | 2,34 | 6,50* | 0,436 | 0,822 | 0,72 | 10,93 | 2,19 | 0,105 | 0,290 | 2,65* | 10,50* | 320 |
| 2.2a | 2.1a + căng ngang của BL9 (**bỏ**) | 2,42 | 6,66* | 0,425 | 0,823 | 0,64 | 10,54 | 2,25 | 0,160 | 0,240 | 2,58* | 10,24* | 317 |
| 2.3a | 2.1a + MF10 / MF13 theo đúng đặc tả | 2,42 | 6,57* | 0,432 | 0,825 | 0,63 | 10,59 | 2,22 | 0,145 | 0,310 | 2,50* | 10,59* | 318 |
| 2.3c | 2.1a + MF10 (cửa sổ 3 khung) + MF13 + MF15 + MF16: **bản cuối** | 2,35 | 6,47* | 0,419 | 0,822 | 0,68 | 10,72 | 2,25 | 0,155 | 0,200 | 2,63* | 10,51* | 319 |
| 2.3c, seed 20261217 | bản cuối (hiện trạng ở seed này: 2,42 / 6,45 / 0,435 / 0,828 / 0,61 / 10,77 / 2,49 / 0,165 / 0,210 / 2,33 / 10,73) | 2,35 | 6,39* | 0,430 | 0,827 | 0,58 | 10,79 | 2,23 | 0,185 | 0,275 | 2,43* | 10,96* | 317 |

Probe 30 trận (hiện trạng → bản cuối): lượt sân nhà tới 1/3 cuối 29 → 32 %, tới vòng cấm 9 → 11 %, có cú sút 17 → 18 %; quyết định ở 1/3 cuối không có đồng đội nào trong vòng cấm 84 → 79 %, có ≥ 2 đồng đội trong vòng cấm 2,4 → 3,2 / trận; dẫn bóng trong số lần đầu vào 1/3 cuối 40 → 38 %; entropy tuyến 2,21 → 2,22 bit; quyết định trong vòng cấm (batch) 3,79 → 3,96 (seed thứ hai 3,42 → 3,83).

**Kết quả so với mục tiêu của đợt hai.** Mọi chỉ số của `SIM_TARGETS` nằm trong khoảng ở cả hai seed, **trừ cú sút mỗi đội: 6,29 / 6,45 → 6,47 / 6,39, tức không đổi** (trung bình hai seed 6,37 → 6,43; sai số chuẩn của một batch 200 trận khoảng 0,13). Có người lên cùng pha bóng không tạo thêm cú sút, vì giới hạn không nằm ở đó:

- Cú sút = số lần vào 1/3 cuối × tỉ lệ có cú sút. Mỗi đội vào 1/3 cuối khoảng 10 lần mỗi trận và 53–65 % số lần ấy đã có cú sút (bóng đá thật khoảng 20–25 %). 9 cú sút mỗi đội đòi 90 % số lần vào 1/3 cuối có cú sút, hoặc thêm khoảng 9 lần vào 1/3 cuối mỗi trận trong khi cả trận chỉ có 45 lượt cầm bóng.
- Đồng hồ là giới hạn thật. Cầu thủ chạy với tốc độ thật (người dẫn bóng 4,9 m/s, chạy nhanh 5,3–6,9 m/s) trên sân dài 105 m; trận có 240 giây bóng lăn và đang có một cú sút mỗi 19 giây bóng lăn (bóng đá thật: khoảng 25 cú sút trong 55 phút bóng lăn, tức một cú mỗi 130 giây). 18 cú sút mỗi trận là một cú mỗi 13 giây: gần bằng thời gian chạy từ vòng cấm này sang vòng cấm kia. Khoảng 9–16 là con số của trận 90 phút.
- Người lên cùng pha bóng không đuổi kịp người có bóng: anh ta chạy bằng 87–92 % tốc độ chạy nhanh, người theo sau xuất phát sau bóng 10–15 m và pha tấn công chỉ dài 2–3 khung. BL16 làm họ chạy thật (51 % thay vì 12 %) và có mặt nhiều hơn một ít, không hơn.
- Bóng hai (BL10) và căng ngang (BL9) không có người nhận ở gần, số đo ở 30.2.

Ước lượng (không phải số đo) cho trần của các luật hỗ trợ và chọn tuyến trong trận 240 giây: 7–7,5 cú sút mỗi đội.

**Đã quyết (2026-12-23): khoảng mục tiêu của cú sút mỗi đội đổi từ 9–16 thành 5,5–9**, theo trận 240 giây; không kéo dài thời gian bóng lăn. Với khoảng mới, bản cuối của đợt hai (6,47 / 6,39) đạt ở cả hai seed. Các bảng phía trên giữ khoảng cũ vì ghi lại số đo lúc đó.

**Cần người duyệt quyết (đợt hai):** (1) *đã quyết, xem trên*; phương án lúc đặt câu hỏi là cú sút mỗi đội: hoặc đổi khoảng mục tiêu theo trận 240 giây (đề xuất 5,5–9 mỗi đội), hoặc kéo dài thời gian bóng lăn / cho đồng hồ trận chạy chậm hơn thời gian thật (ước tính tuyến tính: thêm 40 % thời gian thì mọi con số đếm tăng 40 %, cú sút khoảng 9 nhưng bàn thắng khoảng 3,3 và phải cân lại, thời gian xem cũng dài thêm 40 %); (2) giữ BL16 dù nó không làm tăng cú sút (nó sửa việc tiền đạo chạy chậm nhìn bóng đi qua; thẻ đỏ 0,155 / 0,185 ở hai seed, sát mép 0,2, hiện trạng 0,110 / 0,165); (3) lần rút MF10 dùng cửa sổ phản công 3 khung thay cho 7 khung của đặc tả; (4) MF15 / MF16 có thêm hai hạng tử ngoài bảng 28.5 và vẫn chỉ đổi 1–3 quyết định mỗi trận; muốn lối chơi kéo mạnh hơn thì tăng các luật PS sẵn có chứ không phải lần rút; (5) bước 5 của phễu (MF11, MF12, MF5) không làm; (6) hệ số xin bóng theo phong cách của MF16 chưa làm.


### 30.7 Thứ tự triển khai

| Bước | Việc | Trạng thái |
|---|---|---|
| 0 | Đo bằng probe và batch | ✅ 30.1 |
| 1 | BL1 + BL2 + BL3 | ✅ BL1, BL2 (thêm chạm bóng đầu tiên); BL3 không code |
| 2 | BL4 (BL5 nếu cần) | ✅ cả hai, thêm lỗi sau khi bị vượt qua |
| 3 | BL7 rồi BL6 | ✅ |
| 4 | BL8 (BL9, BL10 nếu cần) | BL8 đã thử rồi bỏ; BL9, BL10 không làm (30.2) |
| 5 | BL11 | ✅ |
| 6 | BL12 + BL13 | ✅ |
| 7 | BL14, đo seed thứ hai, đo tuyến vào 1/3 cuối | ✅ 30.6; cú sút mỗi đội **không đạt** |
| 8 | Test từng luật, chạy cả bộ test engine, đóng patch | ✅ patch ngoài repo, chưa đưa vào |
| 9 | Đưa patch vào repo và ghi baseline mới (bước riêng) | chưa làm |
| 10 | Đợt hai: đo lại (bước 0), BL16, thử lại BL9, xét lại BL10 | ✅ BL16 trong patch đợt hai; BL9 đã thử rồi bỏ; BL10 không làm (30.2, 30.6) |
| 11 | Đợt hai: phễu bước 4–7 (28.8) trên cùng bản sao, test từng luật, cả bộ test engine, `tsc`, đóng patch | ✅ patch ngoài repo (`phase38-server.patch`), chưa đưa vào; **cú sút mỗi đội vẫn không đạt** |
| 12 | Đưa patch đợt hai vào repo và ghi baseline mới (bước riêng) | chưa làm |

Mỗi bước đổi một đòn bẩy rồi đo batch 200 trận. Bước nào làm một chỉ số đã đạt rơi ra khỏi khoảng thì chỉnh hằng số của riêng bước đó; không cứu được thì bỏ luật và ghi lại ở đây. Engine được sửa trên một bản sao ngoài repo và giao dưới dạng một patch, vì engine đang được sửa bởi các việc khác.
