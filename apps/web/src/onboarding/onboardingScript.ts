import type { StoryStep } from '../types';

/*
 * logic.md 1.9: the words of the new-account opening ("Tiến đến đỉnh cao").
 * Edit freely. Notation, one step per line (same as story.md):
 *   [Cảnh: …]        scene card
 *   **Tên:** lời     a line of dialogue
 *   anything else    narration
 * Empty lines are ignored. Positions and timing of the scripted play live in
 * onboardingTimeline.ts; the names and captions it shows are below.
 */

export const ONBOARDING_TITLE = 'Tiến đến đỉnh cao';

/** Before the play. */
export const OPENING_SCRIPT = `
[Cảnh: Trận chung kết Siêu cúp REDLOCK – đường hầm sân vận động, giờ nghỉ giữa hiệp]
Có những trận đấu mà cả thế giới nín thở để xem.
**Isagi Yoichi:** Còn bốn mươi lăm phút. Cậu vẫn muốn một mình giải quyết tất cả à, Loki?
**Loki:** Tôi chỉ cần một đường chuyền. Phần còn lại, cứ để tôi.
**Caio Venturim:** Hai người cãi nhau đủ chưa? Phía bên kia là bức tường thép đấy.
**Tiago Marlen:** Brask chưa để ai rê qua cả mùa. Còn Oren… tay của anh ta như phủ kín khung thành.
**Isagi Yoichi:** Vậy thì ta không rê qua anh ta. Ta khiến anh ta phải chọn sai.
[Cảnh: Đường hầm phía bên kia]
**Dario Brask:** Loki nhanh thật. Nhưng nhanh đến đâu cũng phải đi qua tôi.
**Oren Kastell:** Và nếu cậu ta qua được anh… thì vẫn còn tôi.
[Cảnh: Phút 90 – tỉ số 2–2]
Hai đội đã đổ cạn sức lực. Đối phương dồn hết lên, chỉ còn một pha bóng cuối cùng.
**Isagi Yoichi:** Tôi thấy rồi… một khe hở duy nhất.
**Loki:** Chuyền đi, Isagi. Tôi đã chạy rồi.
`;

/** After the play, before the team set-up. */
export const CLOSING_SCRIPT = `
**Isagi Yoichi:** …Đó mới là đỉnh cao.
**Loki:** Không. Đỉnh cao là nơi chúng ta còn sẽ đến.
Mọi huyền thoại đều bắt đầu từ một câu lạc bộ nhỏ, và một huấn luyện viên dám mơ.
Đến lượt bạn.
`;

/**
 * logic.md 1.9 OB9: the prologue, right after the team is created (on the
 * club hub, before the guided tour). {hlv} = the manager's name the player
 * chose, {doi_nha} = the club's name.
 */
export const PROLOGUE_TITLE = 'Từ văn phòng đến sân cỏ';
export const PROLOGUE_SCRIPT = `
[Cảnh: Thành phố – bảy giờ sáng, văn phòng tầng mười hai]
Bảng tính. Hoá đơn. Những cuộc họp kéo dài tới tối.
{hlv}, hai mươi tám tuổi, nhân viên văn phòng như bao người khác.
Nhưng mỗi tối, khi thành phố tắt đèn, anh vẫn xem lại những trận bóng cũ và vẽ sơ đồ chiến thuật lên mặt sau tờ hoá đơn.
**Khánh:** Lại vẽ sơ đồ à? Ông định làm huấn luyện viên chắc?
{hlv} bật cười. Rồi bỗng im lặng. Tại sao lại không?
[Cảnh: Vài tháng sau]
Ở một thị trấn nhỏ, có một câu lạc bộ đang chờ một người dám tin vào nó: {doi_nha}.
Từ hôm nay, bạn chính là {hlv}. Hành trình từ văn phòng đến đỉnh cao bắt đầu.
`;
export const PROLOGUE_FINAL_LABEL = 'Vào sảnh CLB';

/** Button labels at the end of each dialogue. */
export const OPENING_FINAL_LABEL = 'Vào trận';
export const CLOSING_FINAL_LABEL = 'Tạo đội của bạn';

/** The scripted play: scoreboard, captions and the people on the pitch. */
export const ONBOARDING_MATCH = {
  homeTeam: 'REDLOCK',
  awayTeam: 'Bức Tường Thép',
  /** Score before the last attack; the play adds one home goal. */
  homeScore: 2,
  awayScore: 2,
  clock: '90:00',
  /** One caption per beat of onboardingTimeline.ts. */
  captions: {
    setup: 'Phút 90, tỉ số 2–2. Bức Tường Thép dồn hết lên, Isagi đoạt bóng giữa sân nhà.',
    carry: 'Phản công! Isagi dẫn bóng lên.',
    eagle: 'Isagi Yoichi – Eagle Eye! Một đường chuyền xuyên qua cả hàng thủ.',
    receive: 'Loki đón bóng trong tư thế lao tới.',
    tackle: 'Dario Brask lao vào với Tank Tackle!',
    dribble: 'Lightning Dribble! Loki vượt qua Brask, đối mặt thủ môn.',
    grip: 'Oren Kastell – Iron Grip! Hai cánh tay phủ kín khung thành.',
    shot: 'Loki – Thunder Shot!',
    celebration: 'VÀO! Cú sút đập tan Iron Grip. REDLOCK 3–2!',
    end: 'Hết giờ. REDLOCK thắng 3–2.',
  },
  goalLabel: 'Loki · Thunder Shot',
  continueLabel: 'Nhấn để tiếp tục',
  skipLabel: 'Bỏ qua',
  /** Shirt names and numbers; ids and positions are fixed in the timeline. */
  home: {
    gk: { name: 'Duy Khang', number: 1 },
    lcb: { name: 'Minh Quân', number: 4 },
    rcb: { name: 'Hải Đăng', number: 5 },
    lb: { name: 'Tuấn Kiệt', number: 3 },
    rb: { name: 'Tiago Marlen', number: 2 },
    lcm: { name: 'Bảo Long', number: 6 },
    rcm: { name: 'Gia Huy', number: 8 },
    cam: { name: 'Isagi Yoichi', number: 10 },
    lw: { name: 'Caio Venturim', number: 7 },
    rw: { name: 'Quốc Anh', number: 17 },
    st: { name: 'Loki', number: 9 },
  },
  away: {
    gk: { name: 'Oren Kastell', number: 1 },
    cb: { name: 'Dario Brask', number: 5 },
    cb2: { name: 'Sten Varg', number: 4 },
    lb: { name: 'Ivar Nord', number: 3 },
    rb: { name: 'Erik Falk', number: 2 },
    dm: { name: 'Mats Ek', number: 6 },
    lcm: { name: 'Leif Rune', number: 8 },
    rcm: { name: 'Arne Dahl', number: 14 },
    lw: { name: 'Bjorn Sallo', number: 11 },
    rw: { name: 'Kai Lund', number: 7 },
    st: { name: 'Rurik Hale', number: 9 },
  },
} as const;

/** "Ngạc nhiên" → "ngac-nhien" (same as the server's story parser). */
function emotionId(value: string): string | null {
  const id = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim()
    .replace(/[\s_-]+/g, '-')
    .replace(/[^a-z0-9-]/g, '');
  return id || null;
}

/** "[Cảnh: …]" is a scene, "**Tên:** …" a line, the rest narration (as the server's story parser). */
export function parseScriptLine(line: string): StoryStep | null {
  const text = line.trim();
  if (!text) return null;
  const scene = /^\[\s*c[aả]nh\s*:\s*(.*?)\s*\]$/iu.exec(text.normalize('NFC'));
  if (scene) return { kind: 'scene', text: scene[1] };
  const dialogue = /^\*\*\s*([^*]+?)\s*(?::\s*\*\*|\*\*\s*:)\s*(.*)$/u.exec(text);
  if (dialogue && dialogue[1].trim()) {
    // logic.md 1.8 S14: "**Khánh (cười):** …" names an emotion; the speaker is "Khánh".
    const named = /^(.*?)\s*\(\s*([^()]*?)\s*\)$/u.exec(dialogue[1].trim());
    const speaker = named && named[1].trim() ? named[1].trim() : dialogue[1].trim();
    const emotion = named && named[1].trim() ? emotionId(named[2]) : null;
    const line = { kind: 'line' as const, speaker, text: dialogue[2].trim() };
    return emotion ? { ...line, emotion } : line;
  }
  const wrapped = /^([*_])(?!\1)(.+)\1$/u.exec(text);
  return { kind: 'narration', text: wrapped ? wrapped[2].trim() : text };
}

export function parseScript(script: string): StoryStep[] {
  return script
    .split(/\r?\n/)
    .map(parseScriptLine)
    .filter((step): step is StoryStep => step !== null);
}

export const OPENING_STEPS = parseScript(OPENING_SCRIPT);
export const CLOSING_STEPS = parseScript(CLOSING_SCRIPT);
export const PROLOGUE_STEPS = parseScript(PROLOGUE_SCRIPT);
