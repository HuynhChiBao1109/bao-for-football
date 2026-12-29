/**
 * What a match frame means, in words. Same codes, titles and rules as the web
 * client (apps/web/src/MatchView.tsx); keep them in step with it.
 *
 * The words are in i18n/locales/match.ts, keyed by the engine's codes, and are
 * read when a line is produced, never when this file loads.
 */
import { EPlayerSkill } from '@/enums/skill';
import { t, withTexts, type TKey } from '@/i18n';
import type { MatchGoalReason, MatchPitchPlayer, MatchSnapshot } from '@/types';
import { cleanEventLabel, foulLine, offsideLine } from './serverLabels';

export { cleanEventLabel };

export const MATCH_EVENT = {
  FIRST_HALF_START: 2,
  FIRST_HALF_END: 3,
  SECOND_HALF_START: 4,
  MATCH_END: 6,
  GOAL: 7,
  FREE_KICK: 8,
  PASS: 35,
  SHOOT: 36,
  BLOCK: 37,
  GOALKEEPER_SAVE: 38,
  DRIBBLE: 39,
  INTERCEPTION: 40,
  SKILL_USED: 41,
  TACKLE: 42,
  SLIDE_TACKLE: 43,
  FIRST_HALF_STOPPAGE: 44,
  HALF_TIME_TUNNEL: 45,
  SECOND_HALF_STOPPAGE: 46,
  OFFSIDE: 47,
  GOAL_RESET: 48,
  FOUL: 49,
  THROW_IN: 50,
  CORNER_KICK: 51,
  GOAL_KICK: 52,
  PENALTY: 53,
} as const;

export function clampPercent(value: number) {
  return Math.min(100, Math.max(0, value));
}

/** Where the match stands. `live` is a match that is on while the engine names no phase. */
export type MatchStatusCode =
  | 'full_time'
  | 'half_time'
  | 'goal_celebration'
  | 'second_half'
  | 'first_half'
  | 'live';

/** The code of the status line: compare this, never its text, which changes with the language. */
export function getMatchStatus(status: string | undefined, snapshot: MatchSnapshot | null): MatchStatusCode {
  const step = snapshot?.matchStep;
  const phase = snapshot?.phase ?? status;

  if (step === 'full_time' || phase === 'full_time' || status === 'finished') return 'full_time';
  if (step === 'half_time' || phase === 'half_time') return 'half_time';
  if (step === 'goal_celebration') return 'goal_celebration';
  if (phase === 'second_half' || step === 'second_half_start') return 'second_half';
  if (phase === 'first_half' || step === 'first_half_start') return 'first_half';
  return 'live';
}

export function formatStatus(status: string | undefined, snapshot: MatchSnapshot | null) {
  return t(`match.status.${getMatchStatus(status, snapshot)}`);
}

export function isGoalEvent(snapshot: MatchSnapshot | null) {
  return snapshot?.highlight?.event === MATCH_EVENT.GOAL;
}

export function isGoalCelebration(snapshot: MatchSnapshot | null) {
  return snapshot?.matchStep === 'goal_celebration';
}

/** A goal as the pitch announces it: how it beat the keeper, and who scored. */
export type GoalCall = { reason: MatchGoalReason; scorer: string };

/**
 * logic.md 25.40 GK6 / GK7: the goal of this frame, when the engine says how
 * it beat the keeper (`highlight.goalReason`). The words for each reason are
 * `match.goalReason.*`, read where the goal is announced; the server's own
 * line is not read for it. The scorer's name is '' when the frame has no
 * player for him.
 *
 * The pitch asks on every animation frame: every frame but such a goal
 * leaves before anything is looked up.
 */
export function getGoalCall(snapshot: MatchSnapshot): GoalCall | null {
  const reason = snapshot.highlight?.goalReason;
  if (!reason || snapshot.highlight.event !== MATCH_EVENT.GOAL) return null;
  const scorerId = snapshot.highlight.actorPlayerId;
  const isScorer = (player: MatchPitchPlayer) => String(player.id) === String(scorerId);
  const scorer =
    scorerId === null || scorerId === undefined
      ? null
      : (snapshot.homePlayers.find(isScorer) ?? snapshot.awayPlayers.find(isScorer) ?? null);
  return { reason, scorer: scorer?.name?.trim() ?? '' };
}

/** The goal banner waits until the ball is in the net. */
export function hasBallReachedGoal(snapshot: MatchSnapshot) {
  if (isGoalCelebration(snapshot)) return true;
  if (!isGoalEvent(snapshot)) return false;

  const scoringSide = snapshot.highlight?.teamSide ?? snapshot.possession;
  const ballInsideGoalMouth = snapshot.ball.x >= 39.5 && snapshot.ball.x <= 60.5;
  const crossedGoalLine = scoringSide === 'home' ? snapshot.ball.y <= 5.6 : snapshot.ball.y >= 94.4;

  return ballInsideGoalMouth && crossedGoalLine;
}

export function isShotEvent(snapshot: MatchSnapshot | null) {
  return (
    snapshot?.highlight?.event === MATCH_EVENT.SHOOT ||
    snapshot?.highlight?.event === MATCH_EVENT.GOALKEEPER_SAVE ||
    isGoalEvent(snapshot)
  );
}

export function isPassEvent(snapshot: MatchSnapshot | null) {
  return snapshot?.highlight?.event === MATCH_EVENT.PASS;
}

export function isTackleEvent(snapshot: MatchSnapshot | null) {
  return (
    (snapshot?.highlight?.event === MATCH_EVENT.TACKLE && !snapshot.highlight.outcome) ||
    snapshot?.highlight?.event === MATCH_EVENT.SLIDE_TACKLE
  );
}

export function isTunnelEvent(snapshot: MatchSnapshot | null) {
  const event = snapshot?.highlight?.event;
  return (
    event === MATCH_EVENT.FIRST_HALF_END ||
    event === MATCH_EVENT.HALF_TIME_TUNNEL ||
    event === MATCH_EVENT.SECOND_HALF_START
  );
}

/** The skill a frame is played with (on the event or on the ball's path), or 0. */
export function activeSkillOf(snapshot: MatchSnapshot | null) {
  return Number(snapshot?.highlight?.skill ?? snapshot?.ball?.skillTrajectory ?? 0) || 0;
}

/** The six skills that dress the ball. The others (7 to 9) leave it plain, as on the web. */
export function ballSkillOf(snapshot: MatchSnapshot | null) {
  const onBall = snapshot?.ball?.skillTrajectory;
  const onEvent = snapshot?.highlight?.skill;
  const order = [
    EPlayerSkill.SHOOT_THUNDER,
    EPlayerSkill.DRIBBLE_MAGIC,
    EPlayerSkill.LIGHTNING_DRIBBLE,
    EPlayerSkill.TANK_TACKLE,
    EPlayerSkill.KAISER_SHOT,
    EPlayerSkill.EAGLE_EYE,
  ];
  return order.find((skill) => onBall === skill || onEvent === skill) ?? 0;
}

/** logic.md 25.9 T9 / T11: frames the referee stops play for, and restarts he whistles. */
export const STOPPAGE_EVENTS: ReadonlySet<number> = new Set([
  MATCH_EVENT.FOUL,
  MATCH_EVENT.OFFSIDE,
  MATCH_EVENT.CORNER_KICK,
  MATCH_EVENT.PENALTY,
  MATCH_EVENT.FREE_KICK,
]);

export const WHISTLED_RESTARTS: ReadonlySet<number> = new Set([
  MATCH_EVENT.FREE_KICK,
  MATCH_EVENT.PENALTY,
  MATCH_EVENT.CORNER_KICK,
]);

export type StoppageInfo = { title: string; detail: string };

/** The name of a player of the frame, '' when the frame has nobody with this id. */
function playerNameOf(snapshot: MatchSnapshot, id: string | number | null | undefined) {
  if (id === null || id === undefined || id === '') return '';
  const wanted = String(id);
  const isHim = (player: MatchPitchPlayer) => String(player.id) === wanted;
  return (snapshot.homePlayers.find(isHim) ?? snapshot.awayPlayers.find(isHim))?.name?.trim() ?? '';
}

/**
 * The line under the goal card when the engine gives no reason for the goal:
 * the scorer's name, from the frame's own player (the goal's frame and its
 * celebration both name him as the actor). The engine's line is never shown:
 * it is unaccented bookkeeping (see serverLabels.ts).
 */
export function getGoalLine(snapshot: MatchSnapshot) {
  if (!isGoalEvent(snapshot) && !isGoalCelebration(snapshot)) return '';
  return playerNameOf(snapshot, snapshot.highlight?.actorPlayerId);
}

/** The second line of the foul banner, in the app's words; '' when the frame does not say who fouled. */
function foulDetail(snapshot: MatchSnapshot) {
  // The engine's foul frames name the fouled player as the actor and the offender as the second player.
  const line = foulLine(snapshot.highlight?.label, {
    offender: playerNameOf(snapshot, snapshot.highlight?.secondaryPlayerId),
    fouled: playerNameOf(snapshot, snapshot.highlight?.actorPlayerId),
  });
  if (!line) return '';
  const foul = t(line.key, line.params);
  // logic.md 25.52 LT5: play had gone on; the banner says why the whistle comes only now.
  const said =
    snapshot.highlight?.advantage?.kind === 'called_back' ? t('match.advantage.calledBack', { line: foul }) : foul;
  if (line.card === 'yellow') return t('match.foul.withYellow', { line: said });
  if (line.card === 'red') return t('match.foul.withRed', { line: said });
  return said;
}

/** The second line of the offside banner, in the app's words; '' when the frame does not say who was offside. */
function offsideDetail(snapshot: MatchSnapshot) {
  // logic.md 25.39: the offside player is the frame's second player; the actor takes the free kick.
  const line = offsideLine(snapshot.highlight?.label, playerNameOf(snapshot, snapshot.highlight?.secondaryPlayerId));
  return line ? t(line.key, line.params) : '';
}

/** logic.md 25.52 LT6: the card of a foul that was played on, shown at this stoppage; '' without one. */
function lateCardLine(snapshot: MatchSnapshot) {
  const notice = snapshot.highlight?.advantage;
  if (notice?.kind !== 'late_card') return '';
  const offender = playerNameOf(snapshot, notice.offenderPlayerId);
  if (!offender) return '';
  return t(notice.card === 'red' ? 'match.advantage.lateRed' : 'match.advantage.lateYellow', { offender });
}

/**
 * logic.md 25.52: the banner of a frame in which play goes on after a foul, or
 * a card is shown for one played on earlier. A foul given after all has the
 * foul's own banner (getStoppageInfo).
 */
export function getAdvantageInfo(snapshot: MatchSnapshot): StoppageInfo | null {
  const notice = snapshot.highlight?.advantage;
  if (!notice || notice.kind === 'called_back') return null;
  if (notice.kind === 'late_card') {
    const title = t(notice.card === 'red' ? 'match.advantage.redTitle' : 'match.advantage.yellowTitle');
    return { title, detail: lateCardLine(snapshot) };
  }
  const offender = playerNameOf(snapshot, notice.offenderPlayerId);
  const fouled = playerNameOf(snapshot, notice.fouledPlayerId);
  return {
    title: t('match.advantage.title'),
    detail: offender && fouled ? t('match.advantage.playOn', { offender, fouled }) : '',
  };
}

/**
 * T9: what the referee has given, shown for the length of the frame.
 * logic.md 25.39 OF3: an offside is given when the offside player touches the
 * ball, so its frame shows nothing while the whistle is pending. 25.55: nor
 * does a foul's, until the offender has reached his man.
 *
 * The pitch asks on every animation frame, so a frame without a stoppage
 * leaves before any text is read.
 */
export function getStoppageInfo(snapshot: MatchSnapshot & { whistlePending?: boolean }): StoppageInfo | null {
  const info = readStoppage(snapshot);
  const card = info ? lateCardLine(snapshot) : '';
  if (!info || !card) return info;
  return { title: info.title, detail: info.detail ? `${info.detail.replace(/\.$/, '')}. ${card}` : card };
}

function readStoppage(snapshot: MatchSnapshot & { whistlePending?: boolean }): StoppageInfo | null {
  const event = Number(snapshot.highlight?.event ?? -1);
  if (!STOPPAGE_EVENTS.has(event) || snapshot.whistlePending) return null;

  const side = snapshot.highlight?.teamSide;
  const given = side === 'home' || side === 'away' ? side : null;
  // The engine's own line is never shown (serverLabels.ts): a banner the app has no words for keeps its title only.
  const detail = '';
  switch (event) {
    case MATCH_EVENT.FOUL:
      return { title: t('match.stoppage.FOUL.title'), detail: foulDetail(snapshot) };
    case MATCH_EVENT.OFFSIDE:
      return { title: t('match.stoppage.OFFSIDE.title'), detail: offsideDetail(snapshot) };
    case MATCH_EVENT.FREE_KICK:
      return {
        title: t('match.stoppage.FREE_KICK.title'),
        detail: given ? t(`match.stoppage.FREE_KICK.${given}`) : detail,
      };
    case MATCH_EVENT.CORNER_KICK:
      return {
        title: t('match.stoppage.CORNER_KICK.title'),
        detail: given ? t(`match.stoppage.CORNER_KICK.${given}`) : detail,
      };
    case MATCH_EVENT.PENALTY:
      return {
        title: t('match.stoppage.PENALTY.title'),
        detail: given ? t(`match.stoppage.PENALTY.${given}`) : detail,
      };
    default:
      return null;
  }
}

/** How loud a feed line is: a goal, a kickoff or whistle, or ordinary play. */
export type EventKind = 'start' | 'goal' | 'pass' | 'shot' | 'defense' | 'skill' | 'standard';

export type EventView = { title: string; kind: EventKind };

/** A view whose title is read from the dictionary each time it is read, so it follows the language. */
function view(kind: EventKind, title: TKey): EventView {
  return withTexts({ kind }, { title });
}

/** Titles by case id of logic.md section 25; they replace the generic event title. */
export const OUTCOME_VIEWS: Record<string, EventView> = {
  B7: view('defense', 'match.event.B7'),
  B8: view('defense', 'match.event.B8'),
  B9: view('standard', 'match.event.B9'),
  S11: view('defense', 'match.event.S11'),
  S12: view('defense', 'match.event.S12'),
  S13: view('defense', 'match.event.S13'),
  S15: view('defense', 'match.event.S15'),
  S16: view('defense', 'match.event.S16'),
  S17: view('defense', 'match.event.S17'),
  S18: view('shot', 'match.event.S18'),
  S19: view('shot', 'match.event.S19'),
  P2: view('defense', 'match.event.P2'),
  P4: view('defense', 'match.event.P4'),
  P5: view('pass', 'match.event.P5'),
  P6: view('pass', 'match.event.P6'),
  P7: view('pass', 'match.event.P7'),
  P10: view('standard', 'match.event.P10'),
  D6: view('standard', 'match.event.D6'),
  A2: view('pass', 'match.event.A2'),
  A3: view('defense', 'match.event.A3'),
  A4: view('defense', 'match.event.A4'),
  A6: view('defense', 'match.event.A6'),
  AD4: view('pass', 'match.event.AD4'),
  AD5: view('defense', 'match.event.AD5'),
  AD7: view('standard', 'match.event.AD7'),
  C1: view('defense', 'match.event.C1'),
  C2: view('defense', 'match.event.C2'),
  C3: view('defense', 'match.event.C3'),
  C5: view('defense', 'match.event.C5'),
  C6: view('defense', 'match.event.C6'),
  G4: view('defense', 'match.event.G4'),
  G5: view('defense', 'match.event.G5'),
  T1: view('pass', 'match.event.T1'),
  T2: view('pass', 'match.event.T2'),
};

export function getEventView(eventCode: number | null | undefined, outcome?: string | null): EventView {
  // The owner's side keeping a ball it was already playing is a reception.
  if (eventCode === MATCH_EVENT.DRIBBLE && outcome === 'B7') {
    return { title: t('match.event.DRIBBLE_B7'), kind: 'pass' };
  }
  // A goal and a foul keep their own title, whatever case the play was that led to them.
  const outcomeView =
    outcome && eventCode !== MATCH_EVENT.GOAL && eventCode !== MATCH_EVENT.FOUL ? OUTCOME_VIEWS[outcome] : null;
  if (outcomeView) return outcomeView;

  switch (eventCode) {
    case MATCH_EVENT.FIRST_HALF_START:
      return { title: t('match.event.FIRST_HALF_START'), kind: 'start' };
    case MATCH_EVENT.FIRST_HALF_STOPPAGE:
      return { title: t('match.event.FIRST_HALF_STOPPAGE'), kind: 'start' };
    case MATCH_EVENT.FIRST_HALF_END:
      return { title: t('match.event.FIRST_HALF_END'), kind: 'start' };
    case MATCH_EVENT.HALF_TIME_TUNNEL:
      return { title: t('match.event.HALF_TIME_TUNNEL'), kind: 'start' };
    case MATCH_EVENT.SECOND_HALF_START:
      return { title: t('match.event.SECOND_HALF_START'), kind: 'start' };
    case MATCH_EVENT.SECOND_HALF_STOPPAGE:
      return { title: t('match.event.SECOND_HALF_STOPPAGE'), kind: 'start' };
    case MATCH_EVENT.MATCH_END:
      return { title: t('match.event.MATCH_END'), kind: 'goal' };
    case MATCH_EVENT.FREE_KICK:
      return { title: t('match.event.FREE_KICK'), kind: 'pass' };
    case MATCH_EVENT.PASS:
      return { title: t('match.event.PASS'), kind: 'pass' };
    case MATCH_EVENT.SHOOT:
      return { title: t('match.event.SHOOT'), kind: 'shot' };
    case MATCH_EVENT.BLOCK:
      return { title: t('match.event.BLOCK'), kind: 'defense' };
    case MATCH_EVENT.GOALKEEPER_SAVE:
      return { title: t('match.event.GOALKEEPER_SAVE'), kind: 'defense' };
    case MATCH_EVENT.DRIBBLE:
      return { title: t('match.event.DRIBBLE'), kind: 'standard' };
    case MATCH_EVENT.INTERCEPTION:
      return { title: t('match.event.INTERCEPTION'), kind: 'defense' };
    case MATCH_EVENT.SKILL_USED:
      return { title: t('match.event.SKILL_USED'), kind: 'skill' };
    case MATCH_EVENT.TACKLE:
      return { title: t('match.event.TACKLE'), kind: 'defense' };
    case MATCH_EVENT.SLIDE_TACKLE:
      return { title: t('match.event.SLIDE_TACKLE'), kind: 'defense' };
    case MATCH_EVENT.OFFSIDE:
      return { title: t('match.event.OFFSIDE'), kind: 'defense' };
    case MATCH_EVENT.GOAL_RESET:
      return { title: t('match.event.GOAL_RESET'), kind: 'goal' };
    case MATCH_EVENT.FOUL:
      return { title: t('match.event.FOUL'), kind: 'defense' };
    case MATCH_EVENT.THROW_IN:
      return { title: t('match.event.THROW_IN'), kind: 'pass' };
    case MATCH_EVENT.CORNER_KICK:
      return { title: t('match.event.CORNER_KICK'), kind: 'shot' };
    case MATCH_EVENT.GOAL_KICK:
      return { title: t('match.event.GOAL_KICK'), kind: 'pass' };
    case MATCH_EVENT.PENALTY:
      return { title: t('match.event.PENALTY'), kind: 'shot' };
    case MATCH_EVENT.GOAL:
      return { title: t('match.event.GOAL'), kind: 'goal' };
    default:
      return { title: t('match.event.unknown'), kind: 'standard' };
  }
}

/** "34'", "90+2'" in added time, or a dash when the engine sent no minute. */
export function formatEventMinute(minute: number, addedMinute?: number | null) {
  if (!Number.isFinite(minute)) return '—';
  return `${Math.max(0, Math.floor(minute))}${addedMinute ? `+${addedMinute}` : ''}'`;
}

export function getPlayerInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getPlayerDisplayName(name: string) {
  const normalizedName = name.trim();
  if (normalizedName.length <= 12) return normalizedName;

  const parts = normalizedName.split(/\s+/).filter(Boolean);
  const lastName = parts.at(-1) ?? normalizedName;
  return lastName.length <= 12 ? lastName : `${lastName.slice(0, 11)}…`;
}
