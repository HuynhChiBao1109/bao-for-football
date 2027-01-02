# Glossary: Vietnamese and English

One word for one thing (logic.md 29.2 LG7). Every translation in `locales/` uses the English term
of this table for the Vietnamese term next to it, and the other way round. When a term is missing,
add it here first, then use it.

## Rules of the English text

- British football English: match, pitch, kit, colour, defence, centre, offside, full-back.
- Sentence case. No capitals for emphasis, no emoji, no arrows, no exclamation mark except a goal.
- A button says what it does, and the result uses the same word: "Save lineup", then "Lineup saved."
- An error says what went wrong and what to do: "Could not load the lineup. Check your connection
  and reload."
- Short. A label is one to three words; a sentence fits in two lines on a phone.
- The player is "you"; the player's role is "coach".

## Never translated

| What | Examples |
| --- | --- |
| Names of players, clubs, characters, countries and cities | Loki, Isagi Yoichi, Red Hill Cement, Hannah, Hanoi |
| The product | B4F, Bao For Football |
| Position codes | GK, CB, LB, RB, LWB, RWB, CDM, CM, CAM, LM, RM, LW, RW, SS, ST, CF |
| Skill names | Eagle Eye, Lightning Dribble, Tank Tackle, Iron Grip |
| English names of the player styles and coach play styles | Goal Poacher, Hole Player, Quick Counter, Out Wide |
| Game words that are already English in the Vietnamese text | Story, PvP, Gacha, Shop, banner, pity, EXP, skill, style, pressing, half-space |
| Grades | S, A, B, C, D, E, F |

The attacking midfielder is always written **CAM**. A stored `AM` is shown as CAM in both languages.

Titles follow the language, the name does not (logic.md 29.1 EN4): "thầy Silas" is "Coach Silas",
"ông Dalton" is "Mr. Dalton", "chị Nora" is "Nora". The assistant calls the player "thầy {hlv}" in
Vietnamese and "Coach {hlv}" in English.

## App and common actions

| Tiếng Việt | English | Note |
| --- | --- | --- |
| Sảnh, sảnh CLB | Home, club home | the first dock tab |
| Đội hình (tab) | Lineup | the second dock tab |
| Cầu thủ (tab) | Players | the third dock tab |
| Vật phẩm, túi đồ | Items | the fourth dock tab; "your items" in a sentence |
| Chợ | Market | Gacha and Shop, opened from the club home |
| Cài đặt | Settings | |
| Ngôn ngữ | Language | |
| Phiên bản | Version | of the app, and of a player card |
| Đăng nhập | Sign in | never "log in" |
| Đăng xuất | Sign out | |
| Tạo tài khoản | Create account | |
| Tên đăng nhập | Username | |
| Mật khẩu | Password | |
| Máy chủ | Server | |
| Quay lại | Back | |
| Đóng | Close | |
| Huỷ | Cancel | |
| Lưu | Save | |
| Áp dụng | Apply | |
| Hoàn tác | Undo | |
| Tiếp tục | Continue | in a paused match: Resume |
| Tiếp | Next | |
| Bỏ qua | Skip | |
| Thử lại | Try again | |
| Tải lại | Reload | |
| Đang tải… | Loading… | with the ellipsis character |
| Chưa tải được … | Could not load … | |
| Kiểm tra mạng rồi tải lại | Check your connection and reload | |
| Chi tiết | Details | |
| Mặc định | Default | |
| Chưa rõ | Unknown | |
| Có / Không | Yes / No | |
| Sắp ra mắt | Coming soon | |
| Đang cập nhật | In development | a feature that cannot be used yet |
| Bước {n} trên {m} | Step {n} of {m} | |
| ký tự | characters | |

## Club, people, money

| Tiếng Việt | English | Note |
| --- | --- | --- |
| Câu lạc bộ, CLB | Club | |
| Đội, đội bóng | Team | |
| Huấn luyện viên, HLV | Coach | "HLV Minh" is "Coach Minh". Code says `manager`; the UI says coach |
| Huấn luyện viên trưởng | Head coach | |
| Trợ lý | Assistant | |
| Tên CLB | Club name | |
| Tên HLV | Coach name | |
| Logo (CLB) | Crest | |
| Ngân sách | Budget | |
| Điểm hạng | Rank points | |
| Tiền thưởng | Prize money | |
| triệu | million | "1,5 triệu" is "1.5 million" |
| Phần thưởng, thưởng | Reward | |
| Quà | Reward | daily login |

## Kit

| Tiếng Việt | English | Note |
| --- | --- | --- |
| Áo đấu | Kit | |
| Áo sân nhà | Home kit | |
| Áo sân khách | Away kit | |
| Áo thủ môn | Goalkeeper kit | |
| Sân nhà / Sân khách | Home / Away | |
| Số áo | Shirt number | |
| Kiểu áo | Pattern | |
| Màu chính | Main colour | |
| Màu phụ | Second colour | |
| Màu số | Number colour | |
| Hoa văn, cổ áo, viền tay áo | Pattern, collar, sleeve trim | |
| Trơn | Plain | |
| Sọc dọc | Stripes | |
| Sọc ngang | Hoops | |
| Hai nửa | Halves | |
| Dải chéo | Sash | |
| Trắng, Xám, Xanh đen | White, Grey, Blue-black | |
| Đỏ, Đỏ đô, Cam, Vàng | Red, Maroon, Orange, Yellow | |
| Xanh chanh, Xanh lá | Lime, Green | |
| Xanh cổ vịt, Xanh ngọc | Teal, Cyan | |
| Xanh da trời, Xanh dương, Xanh than | Sky blue, Blue, Navy | |
| Tím, Hồng | Purple, Pink | |

## Positions and lines

| Tiếng Việt | English | Code |
| --- | --- | --- |
| Thủ môn | Goalkeeper | GK |
| Hậu vệ | Defender | |
| Trung vệ | Centre-back | CB |
| Hậu vệ biên | Full-back | LB, RB |
| Hậu vệ chạy cánh | Wing-back | LWB, RWB |
| Tiền vệ | Midfielder | |
| Tiền vệ phòng ngự | Defensive midfielder | CDM |
| Tiền vệ trung tâm | Central midfielder | CM |
| Tiền vệ tấn công | Attacking midfielder | CAM |
| Tiền vệ cánh | Wide midfielder | LM, RM |
| Tiền đạo | Forward | |
| Tiền đạo cánh | Winger | LW, RW |
| Hộ công, tiền đạo thứ hai | Second striker | SS |
| Tiền đạo cắm, trung phong | Striker | ST, CF |
| Hàng thủ | Back line, defence | |
| Tuyến | Line | "giữa các tuyến" is "between the lines" |
| Trung lộ | The middle | |
| Biên, hành lang | Flank | |
| Cánh | Wing | |

## Lineup and squad

| Tiếng Việt | English | Note |
| --- | --- | --- |
| Đội hình | Lineup | |
| Đội hình xuất phát, đội hình chính | Starting lineup | |
| Đá chính | Starter, starting | "11 cầu thủ đá chính" is "11 starters" |
| Dự bị | Bench (the place), substitute (the player) | "Bỏ ra dự bị" is "Move to the bench" |
| Hàng chờ | Waiting list | another version of a player already picked |
| Sơ đồ, sơ đồ chiến thuật | Formation | |
| Vị trí | Position | |
| Vai trò | Role | |
| Ô | Slot | one place of the formation on the pitch |
| Chỗ đứng | Spot | where a slot stands on the pitch |
| Xếp đội hình | Set the lineup | |
| Tự xếp đội | Auto-pick | |
| Lưu đội hình | Save lineup | |
| Hợp {n}% | {n}% fit | how well a player suits a position |
| Tổng chỉ số, tổng | Overall, OVR | |
| Sức mạnh (của đội) | Strength | a team's strength figure |
| Đối thủ | Opponent | |
| Gặp {đội} | Against {team} | |
| Trống | Empty | a slot without a player |

## Player card

| Tiếng Việt | English | Note |
| --- | --- | --- |
| Cầu thủ | Player | |
| Hồ sơ cầu thủ | Player profile | |
| Chỉ số | Attributes | a player's numbers. Match numbers are "stats" |
| Điểm tiềm năng | Potential points | |
| Cộng điểm | Add points | |
| Hoàn (điểm) | Refund | |
| Gốc | Base | the value before added points |
| Cấp | Level | |
| Lên cấp | Level up | |
| Cấp tối đa | Max level | |
| Kinh nghiệm | Experience | the amount is written EXP |
| Tuổi | Age | |
| Quốc gia | Country | |
| Chân thuận | Preferred foot | |
| Chân không thuận | Weak foot | |
| Trái / Phải | Left / Right | |
| Một chân, Yếu, Trung bình, Khá, Hai chân | One-footed, Weak, Average, Good, Two-footed | weak-foot levels 1 to 5 |
| Kỹ năng, skill | Skill | |
| Thanh nộ, nộ | Rage bar, rage | fills during a match and fires the skill |
| Style cầu thủ | Player style | logic.md 5.10 |
| Đặc trưng | Traits | |
| Điểm mạnh | Strengths | |
| Điểm yếu | Weaknesses | |
| Hợp với | Pairs well with | |
| Hoạt động ở | Active at | the positions where a style works |
| Loại thẻ | Card type | |
| Thường, Bình thường | Normal | |
| Mùa giải đặc biệt | Special Year | |
| Trận đấu đặc biệt | Special Match | |
| Khoảnh khắc trận đấu | Moment Time | |
| Đặc biệt | Special | |
| Huyền thoại | Legendary | |
| Thẻ huấn luyện | Training card | |
| Đồng, Bạc, Vàng | Bronze, Silver, Gold | training card grades |
| Kho thẻ | Card inventory | |
| Túi đồ | Inventory | |

## Attributes

| Tiếng Việt | English | Key |
| --- | --- | --- |
| Dứt điểm | Finishing | `finish` |
| Đánh đầu | Heading | `heading` |
| Lực sút | Shot power | `kickingPower` |
| Sút xoáy | Curl | `curve` |
| Chuyền sệt | Low pass | `lowPass` |
| Chuyền bổng | Lofted pass | `loftedPass` |
| Tầm nhìn | Vision | `vision` |
| Nhận thức tấn công | Attacking awareness | `attackingAwareness` |
| Nhận thức phòng thủ | Defensive awareness | `defensiveAwareness` |
| Tranh chấp | Duels | `duels` |
| Tốc độ | Pace | `pace`, `speed` |
| Tăng tốc | Acceleration | `acceleration` |
| Thể lực | Stamina | `stamina` |
| Thăng bằng | Balance | `balance` |
| Bật nhảy | Jumping | `jumping` |
| Kỹ thuật | Technique | `technique` |
| Quyết đoán | Determination | `determination` |
| Sức mạnh | Strength | `strength` |
| Tắc bóng | Tackling | `standingTackle`, `tackle` |
| Xoạc bóng | Sliding tackle | `slidingTackle` |
| Rê bóng | Dribbling | `dribbling` |
| Cản phá | Parrying | `gkParrying` |
| Bắt bóng | Handling | `gkKeeping` |
| Phản xạ | Reflexes | `gkReflex` |
| Đổ người | Diving | `gkDiving` |
| Tầm với | Reach | `gkReach` |

Groups: Sút và chuyền = Shooting and passing; Chuyền bóng, Chuyền = Passing; Sút = Shooting;
Tấn công = Attacking; Phòng ngự = Defending; Thể chất = Physical; Tư duy = Mentality;
Kỹ thuật = Technique; Thủ môn = Goalkeeping.

## Player styles

The English names are the ones of `lib/playerStyle.ts`; they are names, written with capitals.

| Tiếng Việt | English |
| --- | --- |
| Tiền đạo cắm | Goal Poacher |
| Tiền đạo mục tiêu | Target Man |
| Cáo vòng cấm | Fox in the Box |
| Chạy chỗ nghi binh | Dummy Runner |
| Tiền đạo lùi sâu | Deep-Lying Forward |
| Băng khoảng trống | Hole Player |
| Kiến tạo sáng tạo | Creative Playmaker |
| Con thoi | Box-to-Box |
| Nhạc trưởng | Orchestrator |
| Máy quét | The Destroyer |
| Mỏ neo | Anchor Man |
| Tiền đạo cánh săn bàn | Prolific Winger |
| Cánh tự do | Roaming Flank |
| Chuyên gia tạt | Cross Specialist |
| Hậu vệ biên tấn công | Offensive Fullback |
| Hậu vệ biên phòng ngự | Defensive Fullback |
| Hậu vệ biên dứt điểm | Full-back Finisher |
| Trung vệ triển khai | Build Up |
| Thủ môn dâng cao | Offensive Goalkeeper |
| Thủ môn giữ khung | Defensive Goalkeeper |

## Tactics

| Tiếng Việt | English | Note |
| --- | --- | --- |
| Chiến thuật | Tactics | |
| Nhịp độ | Tempo | |
| Triết lý, tâm lý thi đấu | Mentality | |
| Xe buýt | Park the bus | `park_the_bus` |
| Tổng phòng thủ | Ultra defensive | `ultra_defensive` |
| Phòng thủ | Defensive | as a mentality; as a section: Defence |
| Trung bình, Cân bằng | Balanced | `balanced` |
| Tấn công | Attacking | as a mentality; as a section: Attack |
| Tổng tấn công | Ultra attacking | `ultra_attacking` |
| Dâng cao | High line | `high_line`; as a verb: push up |
| Xây dựng lối chơi | Build-up play | |
| Chuyền dài | Long passing | `long_ball` as a build-up choice |
| Chuyền ngắn | Short passing | `short_passing` |
| Phản công | Counter-attack | `counter_attack` |
| Tạo cơ hội | Chance creation | |
| Độ rộng, rộng | Width | |
| Độ sâu | Depth | |
| Cầu thủ trong vòng cấm | Players in the box | |
| Đá phạt góc | Corners | |
| Đá phạt | Free kicks | |
| Lối chơi HLV | Coach's play style | logic.md 7.7 |
| Kiểm soát bóng | Possession Game | as a play style; as a match stat: Possession |
| Phản công nhanh | Quick Counter | |
| Phản công bóng dài | Long Ball Counter | |
| Tấn công biên | Out Wide | |
| Bóng dài | Long Ball | |
| Dồn quân | Overload | |
| Chỉ đạo cá nhân | Player instructions | plan.md Phase 40 |
| Kèm người, kèm 1 vs 1 | Man-mark | |
| Kèm 1 đối 1 | Man-mark (the order), man-marking (the idea) | `marking: man`, logic.md 7.8 |
| Kèm sát trong khu vực | Mark tightly in his zone | `marking: tight` |
| Mục tiêu kèm | Marking target | their star, one of their positions, or a named opponent |
| Ở lại phía trên | Stay forward | `defensiveSupport: stay_forward`; on a mark: stays forward |
| Lùi về phòng ngự | Track back | `defensiveSupport: come_back` |
| Giữ vị trí | Hold position | `pressing: hold_shape` |
| Giữ chân | Stay on his feet | `tackling: careful` |
| Lùi nhận bóng | Come short | `runType: come_short` |
| Mặc định (chỉ đạo) | Default | the middle choice of a group: nothing is stored |
| Tác dụng / Giá phải trả | Effect / Cost | the two lines under an instruction |
| Cá nhân (tab chiến thuật trong trận) | Players | beside "Đội" (Team) |

## Football actions and ideas

| Tiếng Việt | English |
| --- | --- |
| Áp sát, pressing | Pressing |
| Lời hô (từ đường biên) | Shout (from the touchline) |
| Dồn biên | Overload the flank |
| Pressing tầm cao | High press |
| Chọc khe | Through ball |
| Tạt bóng, quả tạt | Cross |
| Chồng biên, chồng cánh | Overlap |
| Bó vào trong, cắt vào trong | Cut inside |
| Bám biên | Stay wide |
| Lùi sâu | Drop deep |
| Khối phòng ngự lùi sâu | Low block |
| Chuyển trạng thái | Transition |
| Triển khai bóng | Build up |
| Giữ bóng | Keep the ball |
| Cầm nhịp, giữ nhịp | Set the tempo |
| Làm tường | Hold-up play |
| Tì đè | Hold off |
| Bẫy việt vị | Offside trap |
| Khoảng trống | Space |
| Cự ly đội hình | Team shape |
| Bọc lót | Cover |
| Đoạt bóng, thu hồi bóng | Win the ball back |
| Mất bóng | Lose the ball |
| Một chạm | First-time |
| Bóng hai | Second ball |
| Đá bồi | Rebound |
| Sút xa | Long shot |
| Cứa lòng | Curled shot |
| Sút căng | Driven shot |
| Lốp bóng | Lob |
| Đối mặt thủ môn | One-on-one with the keeper |
| 2 đánh 1 | Two-on-one |
| Chuyển cánh | Switch play |
| Ban bật | One-twos |
| Bóng bổng | High ball |
| Tranh chấp trên không | Aerial duel |
| Chạy chỗ | Off-the-ball run |
| Chạy sau lưng hậu vệ | Run in behind |
| Kéo giãn hàng thủ | Stretch the defence |
| Xâm nhập vòng cấm | Break into the box |
| Vòng cấm | Box, penalty area |
| Khung thành | Goal |
| Khung gỗ | Woodwork |
| Vạch vôi | Goal line |
| Khép góc | Narrow the angle |

## Match

| Tiếng Việt | English | Note |
| --- | --- | --- |
| Trận, trận đấu | Match | |
| Sân, sân đấu | Pitch | |
| Trước trận | Pre-match | |
| Bắt đầu trận, Vào trận | Start match | |
| Giao bóng | Kick-off | |
| Hiệp 1 / Hiệp 2 | First half / Second half | |
| Nghỉ giữa hiệp | Half-time | |
| Hết hiệp 1 | End of first half | |
| Hết trận | Full-time | |
| Bù giờ | Added time | |
| Hiệp phụ | Extra time | |
| Luân lưu | Penalty shoot-out | |
| Trực tiếp | Live | |
| Đội nhà / Đội khách | Home team / Away team | |
| Tỉ số | Score | |
| Tỉ số chung cuộc | Final score | |
| Bảng tỉ số | Scoreboard | |
| Chiến thắng, thắng | Win | |
| Hoà | Draw | |
| Thua | Defeat | |
| Bàn thắng | Goal | |
| Cầu thủ ghi bàn | Scorers | |
| Kiến tạo | Assist | |
| Thống kê | Stats | match numbers |
| Diễn biến | Events | "Thống kê và diễn biến" is "Stats and events" |
| Kiểm soát bóng | Possession | |
| Sút | Shot | |
| Sút trúng đích | Shots on target | |
| Trúng khung gỗ | Hit the woodwork | |
| Chuyền, chuyền bóng | Pass | |
| Chuyền chính xác | Accurate passes | |
| Chuyền hỏng | Misplaced pass | |
| Chặn đường chuyền | Pass blocked | |
| Cắt bóng | Interception | |
| Chặn cú sút, chặn bóng | Shot blocked, block | |
| Cứu thua | Save | |
| Thủ môn bắt bóng | Keeper holds | |
| Thủ môn lao ra | Keeper comes out | |
| Đấm bóng | Punch | |
| Phá bóng | Clearance | |
| Tắc bóng | Tackle | |
| Xoạc bóng | Sliding tackle | |
| Giành bóng | Ball won | |
| Tranh chấp | Duel | |
| Tranh bóng | Loose ball | |
| Dẫn bóng | Carry | |
| Rê bóng | Dribble | |
| Nhận bóng | Reception | |
| Khống chế lỗi, chạm bóng hỏng | Poor touch | |
| Đánh đầu | Header | |
| Phạm lỗi | Foul | |
| Việt vị | Offside | |
| Đá phạt | Free kick | |
| Phạt góc | Corner | |
| Phạt đền | Penalty | |
| Ném biên | Throw-in | |
| Phát bóng | Goal kick | |
| Thẻ vàng / Thẻ đỏ | Yellow card / Red card | |
| Thay người | Substitution | |
| Lượt thay | Substitution (counted) | "Lượt thay đã dùng" is "Substitutions used"; five a match |
| Lần dừng (để thay người) | Stoppage | a dead ball at which a team substitutes; three a match, half-time not counted |
| Bóng chết | Dead ball | "Thay ở lần bóng chết tới" is "Substitute at the next dead ball" |
| Ghế dự bị | Bench | |
| Vào sân / Rời sân | Comes on / Goes off | of a substitution; "Đã rời sân" is "Substituted off" |
| Lệnh thay người | Substitution order | "Đang chờ bóng chết" is "Waiting for a dead ball" |
| Trợ lý tự thay người | Assistant makes substitutions | the switch of the "Thay người" tab |
| Thay người (thẻ trong trận) | Subs | the tab label only, to fit three tabs; everywhere else "Substitution" |
| Ăn mừng | Celebration | |
| Trọng tài | Referee | |
| Dừng trận | Pause match | |
| Đặt lại trận | Restart match | from 0-0 |
| Đá lại | Replay | play a stage again |
| Nhịp mô phỏng | Simulation tick | |
| Xem kết quả | View result | |

## Game modes

| Tiếng Việt | English | Note |
| --- | --- | --- |
| Story | Story | |
| Chương | Chapter | |
| Màn | Stage | |
| Mục tiêu | Objective | "Mục tiêu (đạt tất cả)" is "Objectives (meet all)" |
| Đạt mục tiêu / Chưa đạt | Objective met / Not met | |
| Thưởng lần đầu | First-clear reward | |
| Mở đầu | Intro | of a stage; the opening scene of the game is "the opening" |
| Hội thoại | Dialogue | |
| Cảnh | Scene | |
| Ngôi sao (của đối thủ) | Star player | |
| Du đấu | Tour | |
| Nước, quốc gia | Country | |
| Chặng | Leg | |
| Đội trùm | Boss team | |
| Giao hữu | Friendly | |
| Chưa mở | Locked | |
| Đang mở | Open | |
| Cần đá lại | Replay needed | |
| Đã qua | Cleared | |
| Đã xong | Finished | |
| Mở khoá | Unlock | |
| Chiến dịch | Campaign | |
| Đấu giải | League | the mode, logic.md 1.11 |
| Hạng 6 … Hạng 1, Cấp cao | Division 6 … Division 1, Elite Division | "Hạng" with a number is a division, never a place in the table |
| Mùa, mùa giải | Season | |
| Vòng, vòng đấu | Round | |
| Lịch, lịch thi đấu | Fixtures | |
| Bảng (của giải) | Table | the league table; "Bảng xếp hạng" of all players is "Leaderboard" |
| Đứng thứ {n}, thứ hạng | Position {n} | a place in the table |
| Hiệu số | Goal difference | |
| Lên hạng / Xuống hạng | Promoted / Relegated | |
| Vô địch, nhà vô địch | Champions | |
| Phong độ | Form | the last five results |
| PvP | PvP | |
| Điểm danh | Daily login | |
| Nhận quà | Claim reward | |
| Đã nhận | Claimed | |

## Market

| Tiếng Việt | English | Note |
| --- | --- | --- |
| Gacha | Gacha | |
| Shop | Shop | |
| Banner | Banner | |
| Quay | Spin | never "draw": a draw is a match result |
| Lượt quay | Spin | "Tổng lượt quay" is "Total spins" |
| Lịch sử quay | Spin history | |
| Pity | Pity | |
| Lượt đảm bảo | Guaranteed spin | |
| Chiêu mộ | Sign | "sign a player" |
| Hết hạn | Expires | |
| Chi phí | Cost | |
| Giá | Price | |
| Số lượng | Quantity | |
| Mua | Buy | |
| Dùng | Use | |
| Danh mục | Catalogue | |

## Onboarding and tutorial

| Tiếng Việt | English | Note |
| --- | --- | --- |
| Lập câu lạc bộ | Set up your club | |
| Tạo đội | Create team | |
| Đội khởi đầu | Starter squad | |
| Phần mở đầu | The opening | |
| Hướng dẫn | Tutorial | never "tour": Tour is a game mode |
| Chỉ dẫn | Instruction | |
| Thầy (trợ lý gọi người chơi) | Coach | "thầy {hlv}" is "Coach {hlv}" |

## Numbers and dates

| | Tiếng Việt | English |
| --- | --- | --- |
| Whole amounts | 360.000.000 | 360,000,000 |
| Decimals | 1,5 | 1.5 |
| Date | 12/01/2027 | 12 Jan 2027 |
| Date and time | 12/01/2027 08:00 | 12 Jan 2027, 08:00 |
| Match minute | 34' | 34' |
| Percent | 85% | 85% |

Use `formatNumber`, `formatMoney`, `formatDate` and `formatDateTime` from `@/i18n`; never
`toLocaleString`.
