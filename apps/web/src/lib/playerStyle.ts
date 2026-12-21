/**
 * logic.md 5.10: player styles ("style cầu thủ"), one fixed style per card.
 *
 * Same table and labels as apps/server/src/modules/player/player-style.util.ts
 * (test/player-style.test.js on the server compares the two). Not the coach's
 * team play style (logic.md 7.7).
 */

export const PLAYER_STYLE_KEYS = [
  'goal_poacher',
  'target_man',
  'fox_in_the_box',
  'dummy_runner',
  'deep_lying_forward',
  'hole_player',
  'creative_playmaker',
  'box_to_box',
  'orchestrator',
  'destroyer',
  'anchor_man',
  'prolific_winger',
  'roaming_flank',
  'cross_specialist',
  'offensive_fullback',
  'defensive_fullback',
  'fullback_finisher',
  'build_up',
  'offensive_goalkeeper',
  'defensive_goalkeeper',
] as const;

export type PlayerStyleKey = (typeof PLAYER_STYLE_KEYS)[number];

export type PlayerStyleGroup = 'GK' | 'CB' | 'FB' | 'DM' | 'CM' | 'AM' | 'W' | 'WM' | 'ST' | 'SS';

/** ST2: styles of each position group. */
export const PLAYER_STYLES_BY_GROUP: Readonly<Record<PlayerStyleGroup, readonly PlayerStyleKey[]>> = {
  GK: ['offensive_goalkeeper', 'defensive_goalkeeper'],
  CB: ['build_up', 'destroyer'],
  FB: ['offensive_fullback', 'defensive_fullback', 'fullback_finisher'],
  DM: ['destroyer', 'anchor_man', 'orchestrator'],
  CM: ['box_to_box', 'orchestrator'],
  AM: ['hole_player', 'creative_playmaker'],
  W: ['prolific_winger', 'roaming_flank', 'creative_playmaker', 'cross_specialist'],
  WM: ['roaming_flank', 'cross_specialist', 'creative_playmaker', 'hole_player'],
  ST: ['goal_poacher', 'target_man', 'fox_in_the_box', 'dummy_runner', 'deep_lying_forward'],
  SS: ['hole_player', 'creative_playmaker', 'dummy_runner', 'deep_lying_forward'],
};

/** ST2: position code → group (5.7 plus the legacy codes still stored). */
export const PLAYER_STYLE_POSITION_GROUPS: Readonly<Record<string, PlayerStyleGroup>> = {
  GK: 'GK',
  CB: 'CB',
  LCB: 'CB',
  RCB: 'CB',
  SW: 'CB',
  LB: 'FB',
  RB: 'FB',
  LWB: 'FB',
  RWB: 'FB',
  WB: 'FB',
  FB: 'FB',
  CDM: 'DM',
  DM: 'DM',
  LDM: 'DM',
  RDM: 'DM',
  DMF: 'DM',
  CM: 'CM',
  LCM: 'CM',
  RCM: 'CM',
  CMF: 'CM',
  CAM: 'AM',
  AM: 'AM',
  LAM: 'AM',
  RAM: 'AM',
  AMF: 'AM',
  LW: 'W',
  RW: 'W',
  W: 'W',
  LWF: 'W',
  RWF: 'W',
  LM: 'WM',
  RM: 'WM',
  LMF: 'WM',
  RMF: 'WM',
  ST: 'ST',
  CF: 'ST',
  LST: 'ST',
  RST: 'ST',
  FW: 'ST',
  LF: 'ST',
  RF: 'ST',
  ST2: 'ST',
  SS: 'SS',
};

/** The positions shown as "hoạt động ở" for each group (the lineup's codes). */
const GROUP_POSITIONS: Readonly<Record<PlayerStyleGroup, readonly string[]>> = {
  GK: ['GK'],
  CB: ['CB'],
  FB: ['LB', 'RB'],
  DM: ['CDM'],
  CM: ['CM'],
  AM: ['CAM'],
  W: ['LW', 'RW'],
  WM: ['LM', 'RM'],
  ST: ['ST'],
  SS: ['SS'],
};

export function isPlayerStyleKey(value: unknown): value is PlayerStyleKey {
  return (PLAYER_STYLE_KEYS as readonly string[]).includes(String(value));
}

export function toPlayerStyleGroup(position: string | null | undefined): PlayerStyleGroup | null {
  return PLAYER_STYLE_POSITION_GROUPS[String(position ?? '').trim().toUpperCase()] ?? null;
}

/** ST3: a style works only at the positions whose list has it. */
export function isPlayerStyleActive(
  style: string | null | undefined,
  position: string | null | undefined,
): boolean {
  const group = toPlayerStyleGroup(position);
  return Boolean(group && isPlayerStyleKey(style) && PLAYER_STYLES_BY_GROUP[group].includes(style));
}

/** ST8: the lineup positions where a style works, e.g. Hole Player → CAM, LM, RM, SS. */
export function getPlayerStylePositions(style: PlayerStyleKey): string[] {
  return (Object.keys(PLAYER_STYLES_BY_GROUP) as PlayerStyleGroup[])
    .filter((group) => PLAYER_STYLES_BY_GROUP[group].includes(style))
    .flatMap((group) => GROUP_POSITIONS[group]);
}

export type PlayerStyleInfo = {
  vi: string;
  en: string;
  /** Đặc trưng. */
  traits: string;
  strengths: string;
  weaknesses: string;
  /** Hợp với. */
  pairsWith: string;
};

/** ST8: labels and the spec text (logic.md 5.10). */
export const PLAYER_STYLE_INFO: Readonly<Record<PlayerStyleKey, PlayerStyleInfo>> = {
  goal_poacher: {
    vi: 'Tiền đạo cắm',
    en: 'Goal Poacher',
    traits: 'Dâng cao ngang hàng thủ cuối, chờ chọc khe phá bẫy việt vị.',
    strengths: 'Đá trực diện, dễ có pha đối mặt thủ môn.',
    weaknesses: 'Dễ việt vị; ít tham gia triển khai.',
    pairsWith: 'Kiến tạo sáng tạo, Nhạc trưởng, tiền đạo lùi sâu.',
  },
  target_man: {
    vi: 'Tiền đạo mục tiêu',
    en: 'Target Man',
    traits: 'Tì đè, làm tường, là đích đến của bóng dài và bóng bổng.',
    strengths: 'Thắng tranh chấp trên không, giữ bóng cho đồng đội dâng lên.',
    weaknesses: 'Chậm, ít chạy sau lưng hậu vệ.',
    pairsWith: 'Lối chơi Bóng dài, Chuyên gia tạt, người băng khoảng trống chạy quanh.',
  },
  fox_in_the_box: {
    vi: 'Cáo vòng cấm',
    en: 'Fox in the Box',
    traits: 'Luôn có mặt trong vòng cấm, chờ bóng bật ra, dứt điểm một chạm.',
    strengths: 'Bàn thắng từ bóng hai, đá bồi.',
    weaknesses: 'Ít tham gia lối chơi, ít chạy sau lưng.',
    pairsWith: 'Đội tạt nhiều, sút xa nhiều.',
  },
  dummy_runner: {
    vi: 'Chạy chỗ nghi binh',
    en: 'Dummy Runner',
    traits: 'Chạy chéo, kéo giãn trung vệ, mở khoảng trống cho đồng đội.',
    strengths: 'Tạo khoảng trống cho người khác.',
    weaknesses: 'Khó thuần, dễ "chạy loãng quang" nếu thiếu người tận dụng.',
    pairsWith: 'Băng khoảng trống, Kiến tạo sáng tạo, tiền đạo cánh cắt vào.',
  },
  deep_lying_forward: {
    vi: 'Tiền đạo lùi sâu',
    en: 'Deep-Lying Forward',
    traits: 'Lùi về nhận bóng, làm tường và phối hợp mở khoá hàng thủ.',
    strengths: 'Nối tuyến, kéo trung vệ ra khỏi vị trí.',
    weaknesses: 'Ít cầm bóng trực diện.',
    pairsWith: 'Tiền đạo cắm, Băng khoảng trống.',
  },
  hole_player: {
    vi: 'Băng khoảng trống',
    en: 'Hole Player',
    traits:
      'Chủ động băng lên phía trước bóng, khai thác khoảng trống giữa tuyến và xâm nhập vòng cấm khi đội có bóng; pressing tích cực.',
    strengths: 'Dễ dùng, thêm mũi ghi bàn, hợp nhịp nhanh; như một tiền đạo thứ hai.',
    weaknesses: 'Dễ dâng quá cao nếu tuyến dưới giữ bóng kém; cần thể lực cao để về hỗ trợ.',
    pairsWith: 'Tiền đạo lùi sâu, hoặc khi đội cần thêm người dứt điểm.',
  },
  creative_playmaker: {
    vi: 'Kiến tạo sáng tạo',
    en: 'Creative Playmaker',
    traits:
      'Lùi sâu hoặc dạt nhẹ tìm khoảng trống giữa tiền vệ và hậu vệ đối phương để nhận bóng, rê dắt và kiến tạo.',
    strengths: 'Cầm nhịp, giữ bóng, chuyền / chọc khe mở khoá hàng thủ tốt.',
    weaknesses: 'Ít tự băng cắt nếu không có người chạy chỗ; cần chuyền và xử lý bóng tốt.',
    pairsWith: 'Lối chơi kiểm soát, ban bật ngắn; ST / SS chạy chỗ nhiều.',
  },
  box_to_box: {
    vi: 'Con thoi',
    en: 'Box-to-Box',
    traits: 'Di chuyển liên tục giữa hai vòng cấm, tham gia cả công lẫn thủ; chuyển trạng thái nhanh.',
    strengths: 'Máy chạy giữ nhịp hai chiều.',
    weaknesses: 'Tốn thể lực nhất; đá một mình ở trục giữa dễ lộ khoảng trống.',
    pairsWith: 'Nhạc trưởng hoặc Mỏ neo.',
  },
  orchestrator: {
    vi: 'Nhạc trưởng',
    en: 'Orchestrator',
    traits: 'Lùi sâu nhận bóng, giữ nhịp và điều phối bóng khắp sân; triển khai từ tuyến dưới.',
    strengths: 'Hạt nhân kiểm soát bóng, phân phối giữa các tuyến.',
    weaknesses: 'Tranh chấp và bao quát không gian kém hơn style thủ thuần.',
    pairsWith: 'Con thoi / Máy quét; lối chơi Kiểm soát bóng.',
  },
  destroyer: {
    vi: 'Máy quét',
    en: 'The Destroyer',
    traits: 'Chủ động lao lên áp sát, tranh chấp, đuổi theo người cầm bóng quyết liệt; pressing rát, thu hồi bóng.',
    strengths: 'Phá nhịp tấn công mạnh, hợp tranh chấp thể lực, bọc lót tuyến trước.',
    weaknesses:
      'Dễ hở lưng nếu mất bóng hoặc pressing hụt; xếp 2 Máy quét cạnh nhau rất dễ lộ khoảng trống.',
    pairsWith: 'Người giữ vị trí: Trung vệ triển khai, Mỏ neo, Nhạc trưởng.',
  },
  anchor_man: {
    vi: 'Mỏ neo',
    en: 'Anchor Man',
    traits: 'Giữ trụ, che chắn trước hàng thủ.',
    strengths: 'Đứng thấp, ít dâng cao, giữ cự ly hàng thủ.',
    weaknesses: 'Ít tham gia tấn công, đôi khi hơi "tù" khi cần dâng.',
    pairsWith: 'Con thoi / Máy quét; đội có hậu vệ biên dâng cao.',
  },
  prolific_winger: {
    vi: 'Tiền đạo cánh săn bàn',
    en: 'Prolific Winger',
    traits:
      'Bám biên rộng kéo giãn hàng thủ, bứt tốc dọc biên nhận bóng; có khoảng trống ở 1/3 cuối thì bó vào trung lộ dứt điểm hoặc cứa lòng.',
    strengths: 'Thêm bàn thắng từ cánh, kéo giãn hàng thủ.',
    weaknesses: 'Ít tạt; bị khoá chân thuận thì bế tắc.',
    pairsWith: 'Hậu vệ biên tấn công chồng biên; đá cánh ngược chân.',
  },
  roaming_flank: {
    vi: 'Cánh tự do',
    en: 'Roaming Flank',
    traits: 'Xuất phát ở biên nhưng sớm chạy cong vào half-space ngay từ giai đoạn triển khai.',
    strengths: 'Phối hợp, kiến tạo, dâng cao như tiền đạo thứ hai.',
    weaknesses: 'Biên bị bỏ trống nếu hậu vệ biên không dâng.',
    pairsWith: 'Hậu vệ biên tấn công; tiền đạo lùi sâu.',
  },
  cross_specialist: {
    vi: 'Chuyên gia tạt',
    en: 'Cross Specialist',
    traits: 'Luôn giữ vị trí sát đường biên dọc để mở rộng tối đa; chờ thời cơ tạt chuẩn vào vòng cấm.',
    strengths: 'Quả tạt chất lượng cho tiền đạo mục tiêu.',
    weaknesses: 'Hiếm khi tự bó vào trong, dễ đoán; ít dứt điểm.',
    pairsWith: 'Tiền đạo mục tiêu / Cáo vòng cấm; lối chơi Tấn công biên.',
  },
  offensive_fullback: {
    vi: 'Hậu vệ biên tấn công',
    en: 'Offensive Fullback',
    traits: 'Dâng cao chồng biên, tạt vào vòng cấm.',
    strengths: 'Thêm người ở biên, tạo 2 đánh 1 với tiền đạo cánh.',
    weaknesses: 'Bị phản công vào khoảng trống sau lưng.',
    pairsWith: 'Tiền đạo cánh cắt vào trong; lối chơi Tấn công biên.',
  },
  defensive_fullback: {
    vi: 'Hậu vệ biên phòng ngự',
    en: 'Defensive Fullback',
    traits: 'Ở lại phòng ngự, cùng hai trung vệ thành hàng ba khi đội tấn công.',
    strengths: 'Phòng ngự chắc, ít bị phản công sau lưng.',
    weaknesses: 'Ít đóng góp tấn công, biên bên đó thiếu người.',
    pairsWith: 'Tiền đạo cánh bám biên; bên kia là Hậu vệ biên tấn công.',
  },
  fullback_finisher: {
    vi: 'Hậu vệ biên dứt điểm',
    en: 'Full-back Finisher',
    traits: 'Bó vào trong, xâm nhập vòng cấm và tự dứt điểm.',
    strengths: 'Thêm một mũi ghi bàn bất ngờ từ tuyến dưới.',
    weaknesses: 'Biên bị bỏ trống, phụ thuộc tiền vệ bọc lót.',
    pairsWith: 'Tiền vệ phòng ngự Mỏ neo; tiền đạo cánh bám biên.',
  },
  build_up: {
    vi: 'Trung vệ triển khai',
    en: 'Build Up',
    traits: 'Giữ vị trí tương đối ổn định, ưu tiên lùi nhận bóng từ thủ môn / tiền vệ phòng ngự để triển khai.',
    strengths: 'Thoát pressing tốt, giữ cự ly đội hình gọn, ít bỏ vị trí bừa bãi.',
    weaknesses: 'Ít chủ động dâng cao săn bóng sớm như Máy quét.',
    pairsWith: 'Lối chơi Kiểm soát bóng; đá cạnh một Máy quét.',
  },
  offensive_goalkeeper: {
    vi: 'Thủ môn dâng cao',
    en: 'Offensive Goalkeeper',
    traits: 'Dâng cao, chủ động băng ra ngoài vòng cấm quét bóng, khép góc nhanh.',
    strengths: 'Bắt chọc khe sau lưng hàng thủ rất tốt, hỗ trợ bọc lót tốt.',
    weaknesses: 'Dễ bị trừng phạt bởi các pha chip shot / lốp bóng nếu dâng quá cao.',
    pairsWith: 'Pressing tầm cao, đội hình dâng cao: Phản công nhanh, Dồn quân, Kiểm soát bóng.',
  },
  defensive_goalkeeper: {
    vi: 'Thủ môn giữ khung',
    en: 'Defensive Goalkeeper',
    traits: 'Giữ vị trí gần vạch vôi, hạn chế lao ra ngoài.',
    strengths: 'An toàn, ổn định, phản xạ tốt ở các cú sút cận thành / trong vòng cấm.',
    weaknesses: 'Dễ hở trước chọc khe / đối mặt 1v1, ít quét bóng chủ động.',
    pairsWith: 'Phòng ngự thấp / trung bình, phòng ngự – phản công: Phản công bóng dài, khối thủ lùi sâu.',
  },
};

/** "Tiền đạo cắm · Goal Poacher", or null for no style. */
export function playerStyleName(style: string | null | undefined): string | null {
  if (!isPlayerStyleKey(style)) return null;
  const info = PLAYER_STYLE_INFO[style];
  return `${info.vi} · ${info.en}`;
}
