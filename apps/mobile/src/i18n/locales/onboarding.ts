/**
 * Texts of the club set-up and the opening scene: `src/features/onboarding`,
 * `src/onboarding` and `src/lib/teamName.ts`. Keys are `onboarding.<key>`.
 *
 * The opening and the prologue are scripted scenes: `src/onboarding/onboardingScript.ts`
 * holds their order and who speaks, the lines are here (`opening.NN`, `closing.NN`,
 * `prologue.NN`, `caption.<beat>`). Their people and teams are part of the scene, so
 * a name stands inside the sentence, written the same in both languages.
 * `{hlv}` (the coach's name) and `{doi_nha}` (the club's name) are filled by
 * `fillStoryText` when the line is shown: keep them as they are.
 */
import { defineLocale } from '../define';

export const onboarding = defineLocale({
  // The three steps of the club set-up (TeamSetupScreen.tsx): a short name, the question, the rule.
  'step.logo.label': { vi: 'Đội bóng', en: 'Team' },
  'step.logo.title': { vi: 'Chọn đội bóng đầu tiên', en: 'Choose your first team' },
  'step.logo.copy': {
    vi: 'Hai mươi đội ngang sức nhau, mỗi đội mạnh một kiểu. Bước sau bạn đặt lại tên được.',
    en: 'Twenty teams of equal strength, each good at something else. You can rename yours in the next step.',
  },
  /** Under the chosen team's name: `trait` is `clubTrait.<crest>`. */
  clubSquad: { vi: '20 cầu thủ, chỉ số 60–65', en: '20 players, overall 60–65' },
  'clubTrait.red_card': { vi: 'Tranh chấp rát, không ngại va chạm.', en: 'Hard tacklers who never avoid a challenge.' },
  'clubTrait.iron_lion': { vi: 'Thể hình tốt, thắng nhiều pha tay đôi.', en: 'Strong bodies that win their duels.' },
  'clubTrait.night_hawk': { vi: 'Tầm nhìn rộng, chuyền có ý đồ.', en: 'Wide vision and passes with a purpose.' },
  'clubTrait.crown_shield': { vi: 'Chuyền ngắn chắc, giữ bóng tốt.', en: 'Safe short passing, good on the ball.' },
  'clubTrait.thunder_bolt': { vi: 'Tốc độ là vũ khí chính.', en: 'Speed is the main weapon.' },
  'clubTrait.river_waves': { vi: 'Rê bóng khéo, thoát người nhanh.', en: 'Skilful dribblers who slip away quickly.' },
  'clubTrait.red_star': { vi: 'Bền sức, chạy khoẻ tới phút cuối.', en: 'Stamina to run until the last minute.' },
  'clubTrait.stadium_light': { vi: 'Phòng ngự có tổ chức, sút xa nặng.', en: 'An organised defence and heavy long shots.' },
  'clubTrait.mountain_peak': { vi: 'Bật cao, mạnh ở bóng bổng.', en: 'High jumpers, strong in the air.' },
  'clubTrait.black_bull': { vi: 'Dứt điểm tốt, luôn hướng tới khung thành.', en: 'Good finishers, always heading for goal.' },
  'clubTrait.phoenix_flame': { vi: 'Tiền đạo lạnh lùng, đường chuyền sắc.', en: 'Cool finishers fed by sharp passes.' },
  'clubTrait.twin_keys': { vi: 'Đọc tình huống tốt, khoá chặt đối thủ.', en: 'They read the game and lock opponents out.' },
  'clubTrait.sea_anchor': { vi: 'Trụ vững, không dễ bị đẩy ngã.', en: 'Steady on their feet and hard to knock over.' },
  'clubTrait.gear_wheel': { vi: 'Chạy không nghỉ, đeo bám quyết liệt.', en: 'They never stop running or chasing.' },
  'clubTrait.oak_tree': { vi: 'Đánh đầu tốt, chắc chắn ở phòng ngự.', en: 'Good headers and a solid defence.' },
  'clubTrait.wolf_fang': { vi: 'Chạy chỗ khôn, săn cơ hội giỏi.', en: 'Clever runners who hunt for chances.' },
  'clubTrait.castle_gate': { vi: 'Chuyền dài chuẩn, đổi hướng nhanh.', en: 'Accurate long passes that switch the play.' },
  'clubTrait.swift_arrow': { vi: 'Bứt tốc nhanh, phối hợp gọn.', en: 'Quick off the mark with neat combinations.' },
  'clubTrait.diamond_gem': { vi: 'Kỹ thuật cá nhân tốt, thích rê bóng.', en: 'Skilful players who love to dribble.' },
  'clubTrait.crescent_moon': { vi: 'Lực sút mạnh, nguy hiểm từ xa.', en: 'Powerful shots, a threat from distance.' },
  'step.name.label': { vi: 'Tên CLB', en: 'Club name' },
  'step.name.title': { vi: 'Đặt tên câu lạc bộ', en: 'Name your club' },
  'step.name.copy': {
    vi: "{min}–{max} ký tự: chữ, số, khoảng trắng và . ' - &. Tên này hiện trên bảng tỉ số.",
    en: "{min}–{max} characters: letters, digits, spaces and . ' - &. This name shows on the scoreboard.",
  },
  'step.manager.label': { vi: 'Tên HLV', en: 'Coach name' },
  'step.manager.title': { vi: 'Tên của bạn, huấn luyện viên trưởng', en: 'Your name, head coach' },
  'step.manager.copy': {
    vi: "{min}–{max} ký tự: chữ, khoảng trắng và . ' -. Câu chuyện sẽ gọi bạn bằng tên này.",
    en: "{min}–{max} characters: letters, spaces and . ' -. The story will call you by this name.",
  },
  stepTrackA11y: {
    vi: 'Lập câu lạc bộ, bước {step} trên {total}: {label}',
    en: 'Set up your club, step {step} of {total}: {label}',
  },
  stepAnnounce: { vi: 'Bước {step} trên {total}. {title}', en: 'Step {step} of {total}. {title}' },
  createTeam: { vi: 'Tạo đội', en: 'Create team' },
  creatingTeam: { vi: 'Đang tạo đội…', en: 'Creating team…' },
  starterSquadNote: {
    vi: 'Đội hình chính được xếp sẵn, ngôi sao sẽ đến sau.',
    en: 'Your first lineup is already set. The stars come later.',
  },
  replayOpening: { vi: 'Xem lại phần mở đầu', en: 'Watch the opening again' },

  // The crests to choose from (crests.ts): what each picture shows.
  crestGridA11y: { vi: 'Đội bóng đầu tiên', en: 'First team' },
  'crest.red_card': { vi: 'Thẻ đỏ', en: 'Red card' },
  'crest.iron_lion': { vi: 'Sư tử thép', en: 'Iron lion' },
  'crest.night_hawk': { vi: 'Chim ưng đêm', en: 'Night hawk' },
  'crest.crown_shield': { vi: 'Vương miện', en: 'Crown' },
  'crest.thunder_bolt': { vi: 'Tia sét', en: 'Thunderbolt' },
  'crest.river_waves': { vi: 'Sóng sông', en: 'River waves' },
  'crest.red_star': { vi: 'Ngôi sao đỏ', en: 'Red star' },
  'crest.stadium_light': { vi: 'Đèn sân', en: 'Floodlight' },
  'crest.mountain_peak': { vi: 'Đỉnh núi', en: 'Mountain peak' },
  'crest.black_bull': { vi: 'Bò tót', en: 'Black bull' },
  'crest.phoenix_flame': { vi: 'Phượng hoàng lửa', en: 'Phoenix' },
  'crest.twin_keys': { vi: 'Hai chìa khoá', en: 'Twin keys' },
  'crest.sea_anchor': { vi: 'Mỏ neo', en: 'Anchor' },
  'crest.gear_wheel': { vi: 'Bánh răng', en: 'Gear wheel' },
  'crest.oak_tree': { vi: 'Cây sồi', en: 'Oak tree' },
  'crest.wolf_fang': { vi: 'Chó sói', en: 'Wolf' },
  'crest.castle_gate': { vi: 'Lâu đài', en: 'Castle' },
  'crest.swift_arrow': { vi: 'Mũi tên', en: 'Arrow' },
  'crest.diamond_gem': { vi: 'Viên kim cương', en: 'Diamond' },
  'crest.crescent_moon': { vi: 'Trăng khuyết', en: 'Crescent moon' },

  // The club card of the two name steps (ClubCard.tsx).
  'field.name.label': { vi: 'Tên CLB', en: 'Club name' },
  'field.name.placeholder': { vi: 'Ví dụ: Sao Đỏ Hà Nội', en: 'e.g. Northgate FC' },
  'field.manager.label': { vi: 'Tên huấn luyện viên', en: 'Coach name' },
  'field.manager.placeholder': { vi: 'Ví dụ: Lê Quang Huy', en: 'e.g. Sam Carter' },
  /** `club` is the name or `cardNoClubName`; `coach` is `cardCoachA11y` or `cardNoCoachName`. */
  cardA11y: {
    vi: 'Thẻ câu lạc bộ. Logo {crest}. {club}. {coach}.',
    en: 'Club card. Crest: {crest}. {club}. {coach}.',
  },
  cardNoClubName: { vi: 'Chưa có tên CLB', en: 'No club name yet' },
  cardCoachA11y: { vi: 'Huấn luyện viên {name}', en: 'Coach {name}' },
  cardNoCoachName: { vi: 'Chưa có tên huấn luyện viên', en: 'No coach name yet' },
  /** The face of the card: the names, or these faint lines while they are not written yet. */
  cardClubUnset: { vi: 'Tên CLB của bạn', en: 'Your club name' },
  cardCoachLine: { vi: 'HLV {name}', en: 'Coach {name}' },
  cardCoachUnset: { vi: 'HLV Tên của bạn', en: 'Coach: your name' },
  /** Printed before the line where the coach's name is written. */
  cardCoachPrefix: { vi: 'HLV', en: 'Coach' },

  // What is wrong with a name (lib/teamName.ts). The server keeps the same rules.
  'teamName.empty': { vi: 'Hãy đặt tên cho đội của bạn.', en: 'Give your team a name.' },
  'teamName.tooShort': {
    vi: 'Tên đội cần ít nhất {min} ký tự.',
    en: 'The team name needs at least {min} characters.',
  },
  'teamName.tooLong': {
    vi: 'Tên đội tối đa {max} ký tự.',
    en: 'The team name can have {max} characters at most.',
  },
  'teamName.invalid': {
    vi: "Tên đội chỉ gồm chữ, số, khoảng trắng và . ' - &.",
    en: "The team name can only have letters, digits, spaces and . ' - &.",
  },
  'teamName.noLetter': {
    vi: 'Tên đội cần có ít nhất một chữ cái.',
    en: 'The team name needs at least one letter.',
  },
  'managerName.empty': { vi: 'Hãy nhập tên của bạn.', en: 'Enter your name.' },
  'managerName.tooShort': {
    vi: 'Tên HLV cần ít nhất {min} ký tự.',
    en: 'The coach name needs at least {min} characters.',
  },
  'managerName.tooLong': {
    vi: 'Tên HLV tối đa {max} ký tự.',
    en: 'The coach name can have {max} characters at most.',
  },
  'managerName.invalid': {
    vi: "Tên HLV chỉ gồm chữ, khoảng trắng và . ' -.",
    en: "The coach name can only have letters, spaces and . ' -.",
  },
  'managerName.noLetter': {
    vi: 'Tên HLV cần có ít nhất một chữ cái.',
    en: 'The coach name needs at least one letter.',
  },

  // The opening of a new account (logic.md 1.9 OB1–OB3): its bar and its buttons.
  title: { vi: 'Tiến đến đỉnh cao', en: 'The road to the top' },
  openingFinalLabel: { vi: 'Vào trận', en: 'Start match' },
  closingFinalLabel: { vi: 'Tạo đội của bạn', en: 'Create your team' },
  playA11y: { vi: '{title}: phút 90', en: '{title}: 90th minute' },
  skipOpeningA11y: { vi: 'Bỏ qua phần mở đầu', en: 'Skip the opening' },
  playContinue: { vi: 'Nhấn để tiếp tục', en: 'Tap to continue' },

  // The opening, before the play. A scene card holds the place and the time.
  'opening.01': {
    vi: 'Trận chung kết Siêu cúp B4F – đường hầm sân vận động, giờ nghỉ giữa hiệp',
    en: 'The B4F Super Cup final – the stadium tunnel, half-time',
  },
  'opening.02': {
    vi: 'Có những trận đấu mà cả thế giới nín thở để xem.',
    en: 'There are matches the whole world holds its breath to watch.',
  },
  'opening.03': {
    vi: 'Còn bốn mươi lăm phút. Cậu vẫn muốn một mình giải quyết tất cả à, Loki?',
    en: 'Forty-five minutes left. Do you still want to settle it all on your own, Loki?',
  },
  'opening.04': {
    vi: 'Tôi chỉ cần một đường chuyền. Phần còn lại, cứ để tôi.',
    en: 'I only need one pass. Leave the rest to me.',
  },
  'opening.05': {
    vi: 'Hai người cãi nhau đủ chưa? Phía bên kia là bức tường thép đấy.',
    en: 'Are you two done arguing? That is a wall of steel on the other side.',
  },
  'opening.06': {
    vi: 'Brask chưa để ai rê qua cả mùa. Còn Oren… tay của anh ta như phủ kín khung thành.',
    en: 'Brask has not let anyone dribble past him all season. And Oren… his hands seem to cover the whole goal.',
  },
  'opening.07': {
    vi: 'Vậy thì ta không rê qua anh ta. Ta khiến anh ta phải chọn sai.',
    en: 'Then we do not dribble past him. We make him choose wrong.',
  },
  'opening.08': { vi: 'Đường hầm phía bên kia', en: 'The tunnel on the other side' },
  'opening.09': {
    vi: 'Loki nhanh thật. Nhưng nhanh đến đâu cũng phải đi qua tôi.',
    en: 'Loki really is quick. But however quick he is, he still has to get past me.',
  },
  'opening.10': {
    vi: 'Và nếu cậu ta qua được anh… thì vẫn còn tôi.',
    en: 'And if he gets past you… there is still me.',
  },
  'opening.11': { vi: 'Phút 90 – tỉ số 2–2', en: '90th minute – the score is 2–2' },
  'opening.12': {
    vi: 'Hai đội đã đổ cạn sức lực. Đối phương dồn hết lên, chỉ còn một pha bóng cuối cùng.',
    en: 'Both teams have nothing left. The opponent throws everyone forward. One last move remains.',
  },
  'opening.13': { vi: 'Tôi thấy rồi… một khe hở duy nhất.', en: 'I see it… one single gap.' },
  'opening.14': { vi: 'Chuyền đi, Isagi. Tôi đã chạy rồi.', en: 'Pass it, Isagi. I am already running.' },

  // The scripted play, one caption per beat of onboardingTimeline.ts.
  'caption.setup': {
    vi: 'Phút 90, tỉ số 2–2. Steel Wall dồn hết lên, Isagi đoạt bóng giữa sân nhà.',
    en: '90th minute, 2–2. Steel Wall throw everyone forward, and Isagi wins the ball back in his own half.',
  },
  'caption.carry': { vi: 'Phản công! Isagi dẫn bóng lên.', en: 'Counter-attack. Isagi carries the ball forward.' },
  'caption.eagle': {
    vi: 'Isagi Yoichi – Eagle Eye! Một đường chuyền xuyên qua cả hàng thủ.',
    en: 'Isagi Yoichi – Eagle Eye. One pass through the whole defence.',
  },
  'caption.receive': { vi: 'Loki đón bóng trong tư thế lao tới.', en: 'Loki takes the ball in full stride.' },
  'caption.tackle': {
    vi: 'Dario Brask lao vào với Tank Tackle!',
    en: 'Dario Brask charges in with Tank Tackle.',
  },
  'caption.dribble': {
    vi: 'Lightning Dribble! Loki vượt qua Brask, đối mặt thủ môn.',
    en: 'Lightning Dribble. Loki goes past Brask, one-on-one with the keeper.',
  },
  'caption.grip': {
    vi: 'Oren Kastell – Iron Grip! Hai cánh tay phủ kín khung thành.',
    en: 'Oren Kastell – Iron Grip. Two arms cover the whole goal.',
  },
  'caption.shot': { vi: 'Loki – Thunder Shot!', en: 'Loki – Thunder Shot!' },
  'caption.celebration': {
    vi: 'VÀO! Cú sút đập tan Iron Grip. B4F 3–2!',
    en: 'Goal! The shot shatters Iron Grip. B4F 3–2!',
  },
  'caption.end': { vi: 'Hết giờ. B4F thắng 3–2.', en: 'Full-time. B4F win 3–2.' },

  // The opening, after the play.
  'closing.01': { vi: '…Đó mới là đỉnh cao.', en: '…Now that is the top.' },
  'closing.02': {
    vi: 'Không. Đỉnh cao là nơi chúng ta còn sẽ đến.',
    en: 'No. The top is where we have yet to go.',
  },
  'closing.03': {
    vi: 'Mọi huyền thoại đều bắt đầu từ một câu lạc bộ nhỏ, và một huấn luyện viên dám mơ.',
    en: 'Every legend begins with a small club, and a coach who dares to dream.',
  },
  'closing.04': { vi: 'Đến lượt bạn.', en: 'Your turn.' },

  // The prologue (logic.md 1.9 OB9): on the club home, right after the team is created.
  prologueTitle: { vi: 'Từ văn phòng đến sân cỏ', en: 'From the office to the pitch' },
  prologueFinalLabel: { vi: 'Vào sảnh CLB', en: 'Enter the club home' },
  'prologue.01': {
    vi: 'Thành phố – bảy giờ sáng, văn phòng tầng mười hai',
    en: 'The city – seven in the morning, an office on the twelfth floor',
  },
  'prologue.02': {
    vi: 'Bảng tính. Hoá đơn. Những cuộc họp kéo dài tới tối.',
    en: 'Spreadsheets. Invoices. Meetings that run into the evening.',
  },
  'prologue.03': {
    vi: '{hlv}, hai mươi tám tuổi, nhân viên văn phòng như bao người khác.',
    en: '{hlv}, twenty-eight, an office worker like so many others.',
  },
  'prologue.04': {
    vi: 'Nhưng mỗi tối, khi thành phố tắt đèn, anh vẫn xem lại những trận bóng cũ và vẽ sơ đồ chiến thuật lên mặt sau tờ hoá đơn.',
    en: 'But every night, when the city turns its lights off, he still watches old matches again and draws formations on the back of an invoice.',
  },
  'prologue.05': {
    vi: 'Lại vẽ sơ đồ à? Ông định làm huấn luyện viên chắc?',
    en: 'Drawing formations again? What, are you planning to be a coach?',
  },
  'prologue.06': {
    vi: '{hlv} bật cười. Rồi bỗng im lặng. Tại sao lại không?',
    en: '{hlv} laughs. Then goes quiet. Why not?',
  },
  'prologue.07': { vi: 'Vài tháng sau', en: 'A few months later' },
  'prologue.08': {
    vi: 'Ở một thị trấn nhỏ, có một câu lạc bộ đang chờ một người dám tin vào nó: {doi_nha}.',
    en: 'In a small town, a club is waiting for someone who dares to believe in it: {doi_nha}.',
  },
  'prologue.09': {
    vi: 'Từ hôm nay, bạn chính là {hlv}. Hành trình từ văn phòng đến đỉnh cao bắt đầu.',
    en: 'From today, you are {hlv}. The journey from the office to the top begins.',
  },
});
