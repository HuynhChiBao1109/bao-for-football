/**
 * The label table: what the engine writes on a frame (`highlight.label`), and
 * the dictionary entry the app shows for it.
 *
 * The engine's line is bookkeeping in unaccented Vietnamese ("Tick 12: Loki
 * viet vi khi nhan cang ngang"). It is never shown: a line this table knows is
 * said again in the app's own words, in the language of the app
 * (`match.offside.*`, `match.foul.*`); any other line gives null and the banner
 * keeps its title only.
 *
 * The forms are the engine's, read from apps/server/src/modules/match:
 *  - offside: match-tick-offside.ts (`<name> viet vi khi nhan <pass style>`),
 *    the pass styles from getPassStyleLabel in match-pass.util.ts;
 *  - a foul in a tackle: match-duel.util.ts and match-tick-action.ts;
 *  - a foul in a challenge for a loose or a high ball: match-loose-ball.util.ts;
 *  - any other foul: match-tick.ts.
 * A form the engine adds later must be added here with its dictionary entry,
 * or its banner shows no second line.
 *
 * Plain logic, no React Native: apps/server/test/mobile-display.test.js reads it.
 */
import type { TKey } from '@/i18n';

/** A dictionary entry and what fills its marks. Names are the engine's own, never translated. */
export type LabelLine = { key: TKey; params: Record<string, string> };

/** "Tick 12: ..." is engine bookkeeping, not something to read. */
export function cleanEventLabel(label: string | null | undefined) {
  return String(label ?? '').replace(/^Tick \d+:\s*/, '');
}

/** getPassStyleLabel's words for a pass, and the entry that says where the offside player got the ball from. */
const OFFSIDE_BY_PASS: Record<string, TKey> = {
  'chuyen ngan': 'match.offside.short',
  'bat tuong': 'match.offside.one_two',
  'chuyen mot cham': 'match.offside.one_touch',
  'choc khe bong qua dau hau ve': 'match.offside.over_the_top',
  'chuyen bong bong': 'match.offside.lofted',
  'chuyen dai': 'match.offside.long',
  'phat bong doi canh': 'match.offside.switch',
  'choc khe': 'match.offside.through',
  'chuyen vao khoang trong': 'match.offside.space',
  'cang ngang': 'match.offside.cross',
  'tra nguoc cut-back': 'match.offside.cut_back',
  'chuyen ve': 'match.offside.back',
};

const OFFSIDE_FORM = /^(.+?) viet vi khi nhan (.+)$/;
const OFFSIDE_BARE_FORM = /^(.+?) viet vi\b/;

/**
 * logic.md 25.39: the second line of the offside banner. `fallbackName` is the
 * offside player as the frame names him (`secondaryPlayerId`), used when the
 * line does not; with no name at all there is no line.
 */
export function offsideLine(label: string | null | undefined, fallbackName?: string | null): LabelLine | null {
  const text = cleanEventLabel(label).trim();
  const full = OFFSIDE_FORM.exec(text);
  const name = (full?.[1] ?? OFFSIDE_BARE_FORM.exec(text)?.[1] ?? fallbackName ?? '').trim();
  if (!name) return null;
  const key = full ? OFFSIDE_BY_PASS[full[2].trim().toLowerCase()] : undefined;
  return { key: key ?? 'match.offside.plain', params: { name } };
}

type FoulForm = {
  form: RegExp;
  /** With the fouled player named (the form's second group, or the frame's own name for him). */
  key: TKey;
  /** Without him (the line names only the offender and the frame has nobody for the other). */
  alone: TKey;
};

/** Tried in this order: the forms that say most come first. */
const FOUL_FORMS: FoulForm[] = [
  // match-loose-ball.util.ts: the four fouls in a challenge for the ball.
  {
    form: /^(.+?) pham loi voi (.+?) khi tranh bong$/,
    key: 'match.foul.looseBall',
    alone: 'match.foul.plainAlone',
  },
  {
    form: /^(.+?) pham loi voi (.+?) o cham bong dau tien$/,
    key: 'match.foul.firstTouch',
    alone: 'match.foul.plainAlone',
  },
  {
    form: /^(.+?) day nguoi khi tranh chap tren khong voi (.+)$/,
    key: 'match.foul.aerialPush',
    alone: 'match.foul.plainAlone',
  },
  {
    form: /^(.+?) pham loi khi tranh chap tren khong voi (.+)$/,
    key: 'match.foul.aerial',
    alone: 'match.foul.plainAlone',
  },
  // match-duel.util.ts, match-tick-action.ts: a tackle that catches the man.
  {
    form: /^(.+?) keo nguoi pham loi chien thuat(?: voi (.+))?$/,
    key: 'match.foul.tactical',
    alone: 'match.foul.tacticalAlone',
  },
  {
    form: /^(.+?) xoac bong pham loi(?: voi (.+))?$/,
    key: 'match.foul.slide',
    alone: 'match.foul.slideAlone',
  },
  {
    form: /^(.+?) tac bong pham loi(?: voi (.+))?$/,
    key: 'match.foul.tackle',
    alone: 'match.foul.tackleAlone',
  },
  // match-tick.ts: any other foul.
  {
    form: /^(.+?) pham loi voi (.+)$/,
    key: 'match.foul.plain',
    alone: 'match.foul.plainAlone',
  },
];

/** ", nhan the yellow" / ", nhan the red": the card, wherever the engine puts it in the line. */
const CARD_FORM = /,\s*nhan the (yellow|red)\b/;

export type FoulLine = LabelLine & {
  /** The card shown with the foul, when the line says one. */
  card: 'yellow' | 'red' | null;
};

/**
 * logic.md 25.9 T9: the second line of the foul banner. `names` are the two
 * players as the frame names them (`secondaryPlayerId` commits the foul,
 * `actorPlayerId` suffers it), used when the line does not name them. A line
 * of no known form still says who fouled whom when the frame names them; with
 * no offender there is no line.
 */
export function foulLine(
  label: string | null | undefined,
  names?: { offender?: string | null; fouled?: string | null },
): FoulLine | null {
  const raw = cleanEventLabel(label).trim();
  const cardMatch = CARD_FORM.exec(raw);
  const card = (cardMatch?.[1] as 'yellow' | 'red' | undefined) ?? null;
  const text = raw.replace(CARD_FORM, '').trim();
  const fallbackOffender = String(names?.offender ?? '').trim();
  const fallbackFouled = String(names?.fouled ?? '').trim();

  for (const item of FOUL_FORMS) {
    const found = item.form.exec(text);
    if (!found) continue;
    const offender = (found[1] ?? '').trim() || fallbackOffender;
    if (!offender) return null;
    const fouled = (found[2] ?? '').trim() || fallbackFouled;
    return fouled
      ? { key: item.key, params: { offender, fouled }, card }
      : { key: item.alone, params: { offender }, card };
  }
  if (!fallbackOffender) return null;
  return fallbackFouled
    ? { key: 'match.foul.plain', params: { offender: fallbackOffender, fouled: fallbackFouled }, card }
    : { key: 'match.foul.plainAlone', params: { offender: fallbackOffender }, card };
}
