/**
 * The server's own words for a refused substitution command (logic.md 7.9 LA),
 * as it sends them today: Vietnamese for the rules of substitution, English
 * for the refusals of the match service itself.
 *
 * Not a dictionary and never shown from here. An HTTP refusal carries only
 * these words (the reason code comes over the socket), so the app finds the
 * code by them and then shows its own text, `substitutions.refusal.<code>`, in
 * the language of the app (src/lib/substitutions.ts). They live under src/i18n
 * because they are text in a language; the server test
 * substitution-mobile.test.js fails when the server words one differently.
 */
import type { SubstitutionRefusalCode } from '@/lib/substitutions';

export const SERVER_REFUSAL_MESSAGES: Readonly<Partial<Record<SubstitutionRefusalCode, readonly string[]>>> = {
  no_bench: ['Trận này không có ghế dự bị'],
  player_not_on_pitch: ['Cầu thủ ra không còn ở trên sân'],
  player_sent_off: ['Cầu thủ đã bị thẻ đỏ, không thay được'],
  player_not_on_bench: ['Cầu thủ vào không ngồi trên ghế dự bị'],
  no_substitutions_left: ['Đã hết lượt thay người'],
  no_windows_left: ['Đã hết số lần dừng trận để thay người'],
  keeper_required: ['Ô thủ môn phải do thủ môn dự bị vào thay'],
  keeper_only_in_goal: ['Thủ môn dự bị chỉ vào thay ở ô thủ môn'],
  match_ended: ['Trận đã kết thúc trước khi kịp thay người'],
  command_not_found: ['Không có lệnh thay người đang chờ với mã này'],
  match_not_found: ['Match not found'],
  not_in_progress: ['Match is not in progress', 'Match runtime cache not found'],
  not_your_match: ['You do not own a team in this match'],
};

/** logic.md 6.7 SG5: how the server's refusal of a full squad starts, in lower case (SQUAD_FULL_MESSAGE). */
export const SERVER_SQUAD_FULL_WORDS = 'đội bóng đã đủ';
