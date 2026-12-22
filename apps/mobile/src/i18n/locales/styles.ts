/**
 * Names and descriptions of the player styles (logic.md 5.10):
 * `src/lib/playerStyle.ts`. Keys are `styles.<field>.<style>`, where the style
 * is the stored key (`goal_poacher`) and the field one of `name`, `traits`,
 * `strengths`, `weaknesses`, `pairsWith`.
 *
 * `name` holds the two names of a style. Both are data: the English one is a
 * proper name and is never reworded (GLOSSARY.md, "Player styles"), and both
 * must equal the server's labels (apps/server/test/player-style.test.js).
 * The descriptions state tendencies: every outcome in a match is a chance.
 */
import { defineLocale } from '../define';

export const styles = defineLocale({
  'name.goal_poacher': { vi: 'Tiền đạo cắm', en: 'Goal Poacher' },
  'traits.goal_poacher': {
    vi: 'Dâng cao ngang hàng thủ cuối, chờ chọc khe phá bẫy việt vị.',
    en: 'Pushes up level with the last line of defence and waits for a through ball to beat the offside trap.',
  },
  'strengths.goal_poacher': {
    vi: 'Đá trực diện, dễ có pha đối mặt thủ môn.',
    en: 'Plays direct and is more likely to get one-on-one with the keeper.',
  },
  'weaknesses.goal_poacher': {
    vi: 'Dễ việt vị; ít tham gia triển khai.',
    en: 'Prone to offside; takes little part in the build-up.',
  },
  'pairsWith.goal_poacher': {
    vi: 'Kiến tạo sáng tạo, Nhạc trưởng, tiền đạo lùi sâu.',
    en: 'Creative Playmaker, Orchestrator, Deep-Lying Forward.',
  },

  'name.target_man': { vi: 'Tiền đạo mục tiêu', en: 'Target Man' },
  'traits.target_man': {
    vi: 'Tì đè, làm tường, là đích đến của bóng dài và bóng bổng.',
    en: 'Holds off defenders, plays hold-up and is the target of long balls and high balls.',
  },
  'strengths.target_man': {
    vi: 'Thắng tranh chấp trên không, giữ bóng cho đồng đội dâng lên.',
    en: 'Strong in aerial duels; keeps the ball while team-mates push up.',
  },
  'weaknesses.target_man': {
    vi: 'Chậm, ít chạy sau lưng hậu vệ.',
    en: 'Slow; rarely runs in behind.',
  },
  'pairsWith.target_man': {
    vi: 'Lối chơi Bóng dài, Chuyên gia tạt, người băng khoảng trống chạy quanh.',
    en: 'The Long Ball play style, Cross Specialist, a Hole Player running around him.',
  },

  'name.fox_in_the_box': { vi: 'Cáo vòng cấm', en: 'Fox in the Box' },
  'traits.fox_in_the_box': {
    vi: 'Luôn có mặt trong vòng cấm, chờ bóng bật ra, dứt điểm một chạm.',
    en: 'Always in the box, waiting for the ball to break loose and finishing first-time.',
  },
  'strengths.fox_in_the_box': {
    vi: 'Bàn thắng từ bóng hai, đá bồi.',
    en: 'Goals from second balls and rebounds.',
  },
  'weaknesses.fox_in_the_box': {
    vi: 'Ít tham gia lối chơi, ít chạy sau lưng.',
    en: 'Takes little part in the play; rarely runs in behind.',
  },
  'pairsWith.fox_in_the_box': {
    vi: 'Đội tạt nhiều, sút xa nhiều.',
    en: 'A team that crosses a lot and takes many long shots.',
  },

  'name.dummy_runner': { vi: 'Chạy chỗ nghi binh', en: 'Dummy Runner' },
  'traits.dummy_runner': {
    vi: 'Chạy chéo, kéo giãn trung vệ, mở khoảng trống cho đồng đội.',
    en: 'Runs diagonally, pulls the centre-backs apart and opens space for team-mates.',
  },
  'strengths.dummy_runner': {
    vi: 'Tạo khoảng trống cho người khác.',
    en: 'Creates space for others.',
  },
  'weaknesses.dummy_runner': {
    vi: 'Khó thuần, dễ "chạy loãng quang" nếu thiếu người tận dụng.',
    en: 'Hard to use well; his runs are easily wasted when nobody uses the space.',
  },
  'pairsWith.dummy_runner': {
    vi: 'Băng khoảng trống, Kiến tạo sáng tạo, tiền đạo cánh cắt vào.',
    en: 'Hole Player, Creative Playmaker, a winger who cuts inside.',
  },

  'name.deep_lying_forward': { vi: 'Tiền đạo lùi sâu', en: 'Deep-Lying Forward' },
  'traits.deep_lying_forward': {
    vi: 'Lùi về nhận bóng, làm tường và phối hợp mở khoá hàng thủ.',
    en: 'Drops off to receive the ball, plays hold-up and combines to unlock the defence.',
  },
  'strengths.deep_lying_forward': {
    vi: 'Nối tuyến, kéo trung vệ ra khỏi vị trí.',
    en: 'Links the lines and pulls centre-backs out of position.',
  },
  'weaknesses.deep_lying_forward': {
    vi: 'Ít cầm bóng trực diện.',
    en: 'Rarely takes the ball straight at goal.',
  },
  'pairsWith.deep_lying_forward': {
    vi: 'Tiền đạo cắm, Băng khoảng trống.',
    en: 'Goal Poacher, Hole Player.',
  },

  'name.hole_player': { vi: 'Băng khoảng trống', en: 'Hole Player' },
  'traits.hole_player': {
    vi: 'Chủ động băng lên phía trước bóng, khai thác khoảng trống giữa tuyến và xâm nhập vòng cấm khi đội có bóng; pressing tích cực.',
    en: 'Runs ahead of the ball of his own accord, uses the space between the lines and breaks into the box when the team has the ball; presses actively.',
  },
  'strengths.hole_player': {
    vi: 'Dễ dùng, thêm mũi ghi bàn, hợp nhịp nhanh; như một tiền đạo thứ hai.',
    en: 'Easy to use, adds a goal threat, suits a fast tempo; like a second striker.',
  },
  'weaknesses.hole_player': {
    vi: 'Dễ dâng quá cao nếu tuyến dưới giữ bóng kém; cần thể lực cao để về hỗ trợ.',
    en: 'Tends to push up too far when the line behind him keeps the ball poorly; needs high stamina to get back and help.',
  },
  'pairsWith.hole_player': {
    vi: 'Tiền đạo lùi sâu, hoặc khi đội cần thêm người dứt điểm.',
    en: 'Deep-Lying Forward, or when the team needs one more finisher.',
  },

  'name.creative_playmaker': { vi: 'Kiến tạo sáng tạo', en: 'Creative Playmaker' },
  'traits.creative_playmaker': {
    vi: 'Lùi sâu hoặc dạt nhẹ tìm khoảng trống giữa tiền vệ và hậu vệ đối phương để nhận bóng, rê dắt và kiến tạo.',
    en: "Drops deep or drifts a little to find space between the opponent's midfielders and defenders, to receive, dribble and create.",
  },
  'strengths.creative_playmaker': {
    vi: 'Cầm nhịp, giữ bóng, chuyền / chọc khe mở khoá hàng thủ tốt.',
    en: 'Sets the tempo, keeps the ball, and unlocks the defence well with passes and through balls.',
  },
  'weaknesses.creative_playmaker': {
    vi: 'Ít tự băng cắt nếu không có người chạy chỗ; cần chuyền và xử lý bóng tốt.',
    en: 'Rarely makes the cutting run himself when nobody makes off-the-ball runs; needs good passing and ball control.',
  },
  'pairsWith.creative_playmaker': {
    vi: 'Lối chơi kiểm soát, ban bật ngắn; ST / SS chạy chỗ nhiều.',
    en: 'A possession play style with short one-twos; an ST or SS who makes many off-the-ball runs.',
  },

  'name.box_to_box': { vi: 'Con thoi', en: 'Box-to-Box' },
  'traits.box_to_box': {
    vi: 'Di chuyển liên tục giữa hai vòng cấm, tham gia cả công lẫn thủ; chuyển trạng thái nhanh.',
    en: 'Moves non-stop between the two boxes and joins both attack and defence; quick in transition.',
  },
  'strengths.box_to_box': {
    vi: 'Máy chạy giữ nhịp hai chiều.',
    en: 'An engine that keeps the tempo up in both directions.',
  },
  'weaknesses.box_to_box': {
    vi: 'Tốn thể lực nhất; đá một mình ở trục giữa dễ lộ khoảng trống.',
    en: 'Uses the most stamina; alone in the middle he tends to leave space open.',
  },
  'pairsWith.box_to_box': {
    vi: 'Nhạc trưởng hoặc Mỏ neo.',
    en: 'Orchestrator or Anchor Man.',
  },

  'name.orchestrator': { vi: 'Nhạc trưởng', en: 'Orchestrator' },
  'traits.orchestrator': {
    vi: 'Lùi sâu nhận bóng, giữ nhịp và điều phối bóng khắp sân; triển khai từ tuyến dưới.',
    en: 'Drops deep to receive, sets the tempo and spreads the ball across the pitch; builds up from the back.',
  },
  'strengths.orchestrator': {
    vi: 'Hạt nhân kiểm soát bóng, phân phối giữa các tuyến.',
    en: "The heart of the team's possession; distributes between the lines.",
  },
  'weaknesses.orchestrator': {
    vi: 'Tranh chấp và bao quát không gian kém hơn style thủ thuần.',
    en: 'Weaker in duels and at covering space than a purely defensive style.',
  },
  'pairsWith.orchestrator': {
    vi: 'Con thoi / Máy quét; lối chơi Kiểm soát bóng.',
    en: 'Box-to-Box or The Destroyer; the Possession Game play style.',
  },

  'name.destroyer': { vi: 'Máy quét', en: 'The Destroyer' },
  'traits.destroyer': {
    vi: 'Chủ động lao lên áp sát, tranh chấp, đuổi theo người cầm bóng quyết liệt; pressing rát, thu hồi bóng.',
    en: 'Steps up to press and to duel, and chases the ball carrier hard; presses tightly to win the ball back.',
  },
  'strengths.destroyer': {
    vi: 'Phá nhịp tấn công mạnh, hợp tranh chấp thể lực, bọc lót tuyến trước.',
    en: 'Breaks up attacks strongly, suits physical duels and covers the line in front of him.',
  },
  'weaknesses.destroyer': {
    vi: 'Dễ hở lưng nếu mất bóng hoặc pressing hụt; xếp 2 Máy quét cạnh nhau rất dễ lộ khoảng trống.',
    en: 'Tends to leave space behind him when the ball is lost or the pressing misses; two Destroyers side by side leave space open very easily.',
  },
  'pairsWith.destroyer': {
    vi: 'Người giữ vị trí: Trung vệ triển khai, Mỏ neo, Nhạc trưởng.',
    en: 'Players who hold their position: Build Up, Anchor Man, Orchestrator.',
  },

  'name.anchor_man': { vi: 'Mỏ neo', en: 'Anchor Man' },
  'traits.anchor_man': {
    vi: 'Giữ trụ, che chắn trước hàng thủ.',
    en: 'Holds his ground and screens the back line.',
  },
  'strengths.anchor_man': {
    vi: 'Đứng thấp, ít dâng cao, giữ cự ly hàng thủ.',
    en: 'Sits deep, seldom pushes up and keeps the shape of the back line.',
  },
  'weaknesses.anchor_man': {
    vi: 'Ít tham gia tấn công, đôi khi hơi "tù" khi cần dâng.',
    en: 'Takes little part in attack; sometimes a little static when the team needs to push up.',
  },
  'pairsWith.anchor_man': {
    vi: 'Con thoi / Máy quét; đội có hậu vệ biên dâng cao.',
    en: 'Box-to-Box or The Destroyer; a team whose full-backs push up.',
  },

  'name.prolific_winger': { vi: 'Tiền đạo cánh săn bàn', en: 'Prolific Winger' },
  'traits.prolific_winger': {
    vi: 'Bám biên rộng kéo giãn hàng thủ, bứt tốc dọc biên nhận bóng; có khoảng trống ở 1/3 cuối thì bó vào trung lộ dứt điểm hoặc cứa lòng.',
    en: 'Stays wide to stretch the defence and sprints down the flank to receive; with space in the final third he cuts inside to the middle to finish or to curl a shot.',
  },
  'strengths.prolific_winger': {
    vi: 'Thêm bàn thắng từ cánh, kéo giãn hàng thủ.',
    en: 'Adds goals from the wing and stretches the defence.',
  },
  'weaknesses.prolific_winger': {
    vi: 'Ít tạt; bị khoá chân thuận thì bế tắc.',
    en: 'Rarely crosses; gets stuck when his preferred foot is shut down.',
  },
  'pairsWith.prolific_winger': {
    vi: 'Hậu vệ biên tấn công chồng biên; đá cánh ngược chân.',
    en: 'An overlapping Offensive Fullback; playing on the wing opposite his preferred foot.',
  },

  'name.roaming_flank': { vi: 'Cánh tự do', en: 'Roaming Flank' },
  'traits.roaming_flank': {
    vi: 'Xuất phát ở biên nhưng sớm chạy cong vào half-space ngay từ giai đoạn triển khai.',
    en: 'Starts on the flank but soon curves his run into the half-space, already during the build-up.',
  },
  'strengths.roaming_flank': {
    vi: 'Phối hợp, kiến tạo, dâng cao như tiền đạo thứ hai.',
    en: 'Combines, creates and pushes up like a second striker.',
  },
  'weaknesses.roaming_flank': {
    vi: 'Biên bị bỏ trống nếu hậu vệ biên không dâng.',
    en: 'The flank is left empty when the full-back does not push up.',
  },
  'pairsWith.roaming_flank': {
    vi: 'Hậu vệ biên tấn công; tiền đạo lùi sâu.',
    en: 'Offensive Fullback; Deep-Lying Forward.',
  },

  'name.cross_specialist': { vi: 'Chuyên gia tạt', en: 'Cross Specialist' },
  'traits.cross_specialist': {
    vi: 'Luôn giữ vị trí sát đường biên dọc để mở rộng tối đa; chờ thời cơ tạt chuẩn vào vòng cấm.',
    en: 'Always stays close to the touchline to give the team its full width; waits for the moment to put an accurate cross into the box.',
  },
  'strengths.cross_specialist': {
    vi: 'Quả tạt chất lượng cho tiền đạo mục tiêu.',
    en: 'Quality crosses for a Target Man.',
  },
  'weaknesses.cross_specialist': {
    vi: 'Hiếm khi tự bó vào trong, dễ đoán; ít dứt điểm.',
    en: 'Rarely cuts inside on his own, so he is easy to read; seldom shoots.',
  },
  'pairsWith.cross_specialist': {
    vi: 'Tiền đạo mục tiêu / Cáo vòng cấm; lối chơi Tấn công biên.',
    en: 'Target Man or Fox in the Box; the Out Wide play style.',
  },

  'name.offensive_fullback': { vi: 'Hậu vệ biên tấn công', en: 'Offensive Fullback' },
  'traits.offensive_fullback': {
    vi: 'Dâng cao chồng biên, tạt vào vòng cấm.',
    en: 'Pushes up to overlap and crosses into the box.',
  },
  'strengths.offensive_fullback': {
    vi: 'Thêm người ở biên, tạo 2 đánh 1 với tiền đạo cánh.',
    en: 'Adds a player on the flank and makes a two-on-one with the winger.',
  },
  'weaknesses.offensive_fullback': {
    vi: 'Bị phản công vào khoảng trống sau lưng.',
    en: 'Open to counter-attacks into the space behind him.',
  },
  'pairsWith.offensive_fullback': {
    vi: 'Tiền đạo cánh cắt vào trong; lối chơi Tấn công biên.',
    en: 'A winger who cuts inside; the Out Wide play style.',
  },

  'name.defensive_fullback': { vi: 'Hậu vệ biên phòng ngự', en: 'Defensive Fullback' },
  'traits.defensive_fullback': {
    vi: 'Ở lại phòng ngự, cùng hai trung vệ thành hàng ba khi đội tấn công.',
    en: 'Stays back to defend and forms a back three with the two centre-backs when the team attacks.',
  },
  'strengths.defensive_fullback': {
    vi: 'Phòng ngự chắc, ít bị phản công sau lưng.',
    en: 'Solid in defence; less exposed to counter-attacks behind him.',
  },
  'weaknesses.defensive_fullback': {
    vi: 'Ít đóng góp tấn công, biên bên đó thiếu người.',
    en: 'Adds little to the attack; his flank is a player short.',
  },
  'pairsWith.defensive_fullback': {
    vi: 'Tiền đạo cánh bám biên; bên kia là Hậu vệ biên tấn công.',
    en: 'A winger who stays wide; an Offensive Fullback on the other side.',
  },

  'name.fullback_finisher': { vi: 'Hậu vệ biên dứt điểm', en: 'Full-back Finisher' },
  'traits.fullback_finisher': {
    vi: 'Bó vào trong, xâm nhập vòng cấm và tự dứt điểm.',
    en: 'Cuts inside, breaks into the box and finishes himself.',
  },
  'strengths.fullback_finisher': {
    vi: 'Thêm một mũi ghi bàn bất ngờ từ tuyến dưới.',
    en: 'Adds a surprise goal threat from the back.',
  },
  'weaknesses.fullback_finisher': {
    vi: 'Biên bị bỏ trống, phụ thuộc tiền vệ bọc lót.',
    en: 'Leaves the flank empty and depends on a midfielder to cover.',
  },
  'pairsWith.fullback_finisher': {
    vi: 'Tiền vệ phòng ngự Mỏ neo; tiền đạo cánh bám biên.',
    en: 'An Anchor Man as defensive midfielder; a winger who stays wide.',
  },

  'name.build_up': { vi: 'Trung vệ triển khai', en: 'Build Up' },
  'traits.build_up': {
    vi: 'Giữ vị trí tương đối ổn định, ưu tiên lùi nhận bóng từ thủ môn / tiền vệ phòng ngự để triển khai.',
    en: 'Holds a fairly steady position and prefers to drop off and receive from the goalkeeper or the defensive midfielder to build up.',
  },
  'strengths.build_up': {
    vi: 'Thoát pressing tốt, giữ cự ly đội hình gọn, ít bỏ vị trí bừa bãi.',
    en: 'Plays out of pressing well, keeps the team shape compact and seldom leaves his position carelessly.',
  },
  'weaknesses.build_up': {
    vi: 'Ít chủ động dâng cao săn bóng sớm như Máy quét.',
    en: 'Steps up to hunt the ball early less often than The Destroyer.',
  },
  'pairsWith.build_up': {
    vi: 'Lối chơi Kiểm soát bóng; đá cạnh một Máy quét.',
    en: 'The Possession Game play style; playing next to a Destroyer.',
  },

  'name.offensive_goalkeeper': { vi: 'Thủ môn dâng cao', en: 'Offensive Goalkeeper' },
  'traits.offensive_goalkeeper': {
    vi: 'Dâng cao, chủ động băng ra ngoài vòng cấm quét bóng, khép góc nhanh.',
    en: 'Pushes up, comes out of the box to sweep up and narrows the angle quickly.',
  },
  'strengths.offensive_goalkeeper': {
    vi: 'Bắt chọc khe sau lưng hàng thủ rất tốt, hỗ trợ bọc lót tốt.',
    en: 'Very good at collecting through balls behind the defence; good at covering.',
  },
  'weaknesses.offensive_goalkeeper': {
    vi: 'Dễ bị trừng phạt bởi các pha chip shot / lốp bóng nếu dâng quá cao.',
    en: 'Easily punished by chip shots and lobs when he pushes up too far.',
  },
  'pairsWith.offensive_goalkeeper': {
    vi: 'Pressing tầm cao, đội hình dâng cao: Phản công nhanh, Dồn quân, Kiểm soát bóng.',
    en: 'A high press and a high line: Quick Counter, Overload, Possession Game.',
  },

  'name.defensive_goalkeeper': { vi: 'Thủ môn giữ khung', en: 'Defensive Goalkeeper' },
  'traits.defensive_goalkeeper': {
    vi: 'Giữ vị trí gần vạch vôi, hạn chế lao ra ngoài.',
    en: 'Stays near the goal line and seldom comes out.',
  },
  'strengths.defensive_goalkeeper': {
    vi: 'An toàn, ổn định, phản xạ tốt ở các cú sút cận thành / trong vòng cấm.',
    en: 'Safe and steady; good reflexes against close-range shots and shots inside the box.',
  },
  'weaknesses.defensive_goalkeeper': {
    vi: 'Dễ hở trước chọc khe / đối mặt 1v1, ít quét bóng chủ động.',
    en: 'More exposed to through balls and one-on-ones; seldom sweeps up.',
  },
  'pairsWith.defensive_goalkeeper': {
    vi: 'Phòng ngự thấp / trung bình, phòng ngự – phản công: Phản công bóng dài, khối thủ lùi sâu.',
    en: 'A low or medium defensive depth, defending and counter-attacking: Long Ball Counter, a low block.',
  },
});
