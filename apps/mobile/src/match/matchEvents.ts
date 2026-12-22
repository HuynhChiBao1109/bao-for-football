/**
 * What a match frame means, in words. Same codes, titles and rules as the web
 * client (apps/web/src/MatchView.tsx); keep them in step with it.
 */
import { EPlayerSkill } from '@/enums/skill';
import type { MatchSnapshot } from '@/types';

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

export function formatStatus(status: string | undefined, snapshot: MatchSnapshot | null) {
  const step = snapshot?.matchStep;
  const phase = snapshot?.phase ?? status;

  if (step === 'full_time' || phase === 'full_time' || status === 'finished') return 'Hết trận';
  if (step === 'half_time' || phase === 'half_time') return 'Nghỉ giữa hiệp';
  if (step === 'goal_celebration') return 'Bàn thắng';
  if (phase === 'second_half' || step === 'second_half_start') return 'Hiệp 2';
  if (phase === 'first_half' || step === 'first_half_start') return 'Hiệp 1';
  return 'Trực tiếp';
}

export function isGoalEvent(snapshot: MatchSnapshot | null) {
  return snapshot?.highlight?.event === MATCH_EVENT.GOAL;
}

export function isGoalCelebration(snapshot: MatchSnapshot | null) {
  return snapshot?.matchStep === 'goal_celebration';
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

/** "Tick 12: ..." is engine bookkeeping, not something to read. */
export function cleanEventLabel(label: string | null | undefined) {
  return String(label ?? '').replace(/^Tick \d+:\s*/, '');
}

/** T9: what the referee has given, shown for the length of the frame. */
export function getStoppageInfo(snapshot: MatchSnapshot): StoppageInfo | null {
  const event = Number(snapshot.highlight?.event ?? -1);
  const side =
    snapshot.highlight?.teamSide === 'home'
      ? 'đội nhà'
      : snapshot.highlight?.teamSide === 'away'
        ? 'đội khách'
        : '';
  const detail = cleanEventLabel(snapshot.highlight?.label);
  switch (event) {
    case MATCH_EVENT.FOUL:
      return { title: 'Phạm lỗi', detail };
    case MATCH_EVENT.OFFSIDE:
      return { title: 'Việt vị', detail };
    case MATCH_EVENT.FREE_KICK:
      return { title: 'Đá phạt', detail: side ? `Đá phạt cho ${side}` : detail };
    case MATCH_EVENT.CORNER_KICK:
      return { title: 'Phạt góc', detail: side ? `Phạt góc cho ${side}` : detail };
    case MATCH_EVENT.PENALTY:
      return { title: 'Penalty!', detail: side ? `Phạt đền cho ${side}` : detail };
    default:
      return null;
  }
}

/** How loud a feed line is: a goal, a kickoff or whistle, or ordinary play. */
export type EventKind = 'start' | 'goal' | 'pass' | 'shot' | 'defense' | 'skill' | 'standard';

export type EventView = { title: string; kind: EventKind };

/** Titles by case id of logic.md section 25; they replace the generic event title. */
export const OUTCOME_VIEWS: Record<string, EventView> = {
  B7: { title: 'Giành bóng', kind: 'defense' },
  B8: { title: 'Tranh chấp', kind: 'defense' },
  B9: { title: 'Tranh bóng', kind: 'standard' },
  S11: { title: 'Chặn cú sút', kind: 'defense' },
  S12: { title: 'Chặn sút qua vạch', kind: 'defense' },
  S13: { title: 'Chặn và giữ bóng', kind: 'defense' },
  S15: { title: 'Đẩy bóng ra biên', kind: 'defense' },
  S16: { title: 'Đẩy bóng qua vạch', kind: 'defense' },
  S17: { title: 'Đẩy bóng trước mặt', kind: 'defense' },
  S18: { title: 'Trúng khung gỗ', kind: 'shot' },
  S19: { title: 'Trúng khung gỗ ra ngoài', kind: 'shot' },
  P2: { title: 'Chặn đường chuyền', kind: 'defense' },
  P4: { title: 'Cắt bóng bật ra', kind: 'defense' },
  P5: { title: 'Chuyền hỏng', kind: 'pass' },
  P6: { title: 'Chuyền ra ngoài', kind: 'pass' },
  P7: { title: 'Đồng đội lấy bóng', kind: 'pass' },
  P10: { title: 'Khống chế lỗi', kind: 'standard' },
  D6: { title: 'Chạm bóng hỏng', kind: 'standard' },
  A2: { title: 'Đánh đầu nhả bóng', kind: 'pass' },
  A3: { title: 'Đánh đầu phá bóng', kind: 'defense' },
  A4: { title: 'Đánh đầu ra ngoài', kind: 'defense' },
  A6: { title: 'Đấm bóng', kind: 'defense' },
  C1: { title: 'Phá bóng', kind: 'defense' },
  C2: { title: 'Phá bóng', kind: 'defense' },
  C3: { title: 'Phá bóng', kind: 'defense' },
  C5: { title: 'Thủ môn phá bóng', kind: 'defense' },
  C6: { title: 'Phá bóng', kind: 'defense' },
  G4: { title: 'Thủ môn bắt bóng', kind: 'defense' },
  G5: { title: 'Thủ môn lao ra', kind: 'defense' },
  T1: { title: 'Ném biên', kind: 'pass' },
  T2: { title: 'Phát bóng', kind: 'pass' },
};

export function getEventView(eventCode: number | null | undefined, outcome?: string | null): EventView {
  // The owner's side keeping a ball it was already playing is a reception.
  if (eventCode === MATCH_EVENT.DRIBBLE && outcome === 'B7') {
    return { title: 'Nhận bóng', kind: 'pass' };
  }
  const outcomeView = outcome && eventCode !== MATCH_EVENT.GOAL ? OUTCOME_VIEWS[outcome] : null;
  if (outcomeView) return outcomeView;

  switch (eventCode) {
    case MATCH_EVENT.FIRST_HALF_START:
      return { title: 'Bắt đầu hiệp 1', kind: 'start' };
    case MATCH_EVENT.FIRST_HALF_STOPPAGE:
      return { title: 'Bù giờ', kind: 'start' };
    case MATCH_EVENT.FIRST_HALF_END:
      return { title: 'Hết hiệp 1', kind: 'start' };
    case MATCH_EVENT.HALF_TIME_TUNNEL:
      return { title: 'Vào đường hầm', kind: 'start' };
    case MATCH_EVENT.SECOND_HALF_START:
      return { title: 'Bắt đầu hiệp 2', kind: 'start' };
    case MATCH_EVENT.SECOND_HALF_STOPPAGE:
      return { title: 'Bù giờ', kind: 'start' };
    case MATCH_EVENT.MATCH_END:
      return { title: 'Hết trận', kind: 'goal' };
    case MATCH_EVENT.FREE_KICK:
      return { title: 'Đá phạt', kind: 'pass' };
    case MATCH_EVENT.PASS:
      return { title: 'Chuyền bóng', kind: 'pass' };
    case MATCH_EVENT.SHOOT:
      return { title: 'Sút', kind: 'shot' };
    case MATCH_EVENT.BLOCK:
      return { title: 'Chặn bóng', kind: 'defense' };
    case MATCH_EVENT.GOALKEEPER_SAVE:
      return { title: 'Cứu thua', kind: 'defense' };
    case MATCH_EVENT.DRIBBLE:
      return { title: 'Dẫn bóng', kind: 'standard' };
    case MATCH_EVENT.INTERCEPTION:
      return { title: 'Cắt bóng', kind: 'defense' };
    case MATCH_EVENT.SKILL_USED:
      return { title: 'Kỹ năng', kind: 'skill' };
    case MATCH_EVENT.TACKLE:
      return { title: 'Tắc bóng', kind: 'defense' };
    case MATCH_EVENT.SLIDE_TACKLE:
      return { title: 'Xoạc bóng', kind: 'defense' };
    case MATCH_EVENT.OFFSIDE:
      return { title: 'Việt vị', kind: 'defense' };
    case MATCH_EVENT.GOAL_RESET:
      return { title: 'Ăn mừng', kind: 'goal' };
    case MATCH_EVENT.FOUL:
      return { title: 'Phạm lỗi', kind: 'defense' };
    case MATCH_EVENT.THROW_IN:
      return { title: 'Ném biên', kind: 'pass' };
    case MATCH_EVENT.CORNER_KICK:
      return { title: 'Phạt góc', kind: 'shot' };
    case MATCH_EVENT.GOAL_KICK:
      return { title: 'Phát bóng', kind: 'pass' };
    case MATCH_EVENT.PENALTY:
      return { title: 'Phạt đền', kind: 'shot' };
    case MATCH_EVENT.GOAL:
      return { title: 'Bàn thắng', kind: 'goal' };
    default:
      return { title: 'Tình huống', kind: 'standard' };
  }
}

/** "34'", or a dash when the engine sent no minute. */
export function formatEventMinute(minute: number) {
  return Number.isFinite(minute) ? `${Math.max(0, Math.floor(minute))}'` : '—';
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
