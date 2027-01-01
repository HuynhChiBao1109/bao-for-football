import type {
  MatchGoalReason,
  MatchPitchPlayer,
  MatchShotHeight,
  MatchSnapshot,
  PlayerMoveIntent,
} from '../types';
import { normalizeSubstitutions } from './substitutions';

type RawPlayer = Record<string, unknown>;

const SHOT_HEIGHTS: ReadonlySet<string> = new Set(['low', 'mid', 'high', 'over', 'chip']);
const SHOT_STYLES: ReadonlySet<string> = new Set([
  'normal',
  'power',
  'placed',
  'long_range',
  'first_time',
  'header',
]);
const GOAL_REASONS: ReadonlySet<string> = new Set(['high', 'chip', 'wide', 'power', 'wrong_way']);

function clampPercent(value: unknown, fallback: number) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return fallback;
  }
  return Math.min(100, Math.max(0, numeric));
}

/** logic.md 25.51 CB6: a contact with a number missing is no contact. */
function toContact(value: unknown): MatchSnapshot['highlight']['contact'] {
  const raw = value as { x?: unknown; y?: unknown; atMs?: unknown } | null | undefined;
  if (typeof raw?.x !== 'number' || typeof raw.y !== 'number' || typeof raw.atMs !== 'number') return null;
  if (![raw.x, raw.y, raw.atMs].every(Number.isFinite)) return null;
  return { x: clampPercent(raw.x, 50), y: clampPercent(raw.y, 50), atMs: Math.max(0, raw.atMs) };
}

/** logic.md 25.57: without a height the ball comes down on the grass as before. */
function toAerial(value: unknown): MatchSnapshot['highlight']['aerial'] {
  const raw = value as { playerIds?: unknown; height?: unknown } | null | undefined;
  if (typeof raw?.height !== 'number' || !Number.isFinite(raw.height)) return null;
  return {
    playerIds: Array.isArray(raw.playerIds) ? raw.playerIds.map(String) : [],
    height: Math.min(3, Math.max(0, raw.height)),
  };
}

/** logic.md 25.52: a kind the app does not know shows nothing. */
function toAdvantage(value: unknown): MatchSnapshot['highlight']['advantage'] {
  const raw = value as Record<string, unknown> | null | undefined;
  const kind = raw?.kind;
  if (kind !== 'play_on' && kind !== 'called_back' && kind !== 'late_card') return null;
  return {
    kind,
    offenderPlayerId: String(raw?.offenderPlayerId ?? ''),
    fouledPlayerId: String(raw?.fouledPlayerId ?? ''),
    card: raw?.card === 'yellow' || raw?.card === 'red' ? raw.card : null,
  };
}

function parseClockLabel(value: unknown) {
  const match = /^(\d{1,3}):(\d{2})$/.exec(String(value ?? ''));
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function toPitchPlayer(
  raw: RawPlayer,
  ballOwnerId: string | null,
  teamSide: 'home' | 'away',
  index: number,
): MatchPitchPlayer {
  const rawId = raw.userPlayerId ?? raw.id ?? raw.playerId ?? `${teamSide}-${index}`;
  const id = String(rawId);
  const move = raw.move as MatchPitchPlayer['move'] | undefined;
  const x = clampPercent(raw.x, teamSide === 'home' ? 32 : 68);
  const y = clampPercent(raw.y, 8 + index * 8);
  const skills = Array.isArray(raw.skills)
    ? raw.skills.map((skill) => Number(skill)).filter((skill) => Number.isFinite(skill))
    : [];
  const skillCharges = Array.isArray(raw.skillCharges)
    ? raw.skillCharges
        .map((item) => {
          const value = item as { skill?: unknown; charge?: unknown };
          return {
            skill: Number(value.skill ?? 0),
            charge: clampPercent(value.charge, 0),
          };
        })
        .filter((item) => Number.isFinite(item.skill) && item.skill > 0)
    : skills.map((skill) => ({ skill, charge: 0 }));
  const offside = raw.offside as MatchPitchPlayer['offside'] | undefined;
  const stamina = raw.stamina === undefined || raw.stamina === null ? NaN : Number(raw.stamina);

  return {
    id,
    name: String(raw.name ?? raw.shortName ?? 'Player'),
    avatarUrl: (raw.avatarUrl as string | null) ?? null,
    position: String(raw.displayRole ?? raw.position ?? raw.role ?? '-'),
    // logic.md 7.9 RV4: the slot as the engine names it (a goalkeeper's is GK whatever is shown).
    role: typeof raw.role === 'string' && raw.role ? raw.role : undefined,
    jerseyNumber: (raw.jerseyNumber as string | number | undefined) ?? index + 1,
    teamSide,
    skills,
    skillCharges,
    stamina: Number.isFinite(stamina) ? clampPercent(stamina, 0) : null,
    x,
    y,
    homeX: clampPercent(raw.homeX, x),
    homeY: clampPercent(raw.homeY, y),
    vx: Number(raw.vx ?? 0),
    vy: Number(raw.vy ?? 0),
    targetX: clampPercent(raw.targetX, move?.targetX ?? x),
    targetY: clampPercent(raw.targetY, move?.targetY ?? y),
    aiState: raw.aiState as MatchPitchPlayer['aiState'],
    hasBall: id === ballOwnerId || Boolean(raw.hasBall),
    card: (raw.card as MatchPitchPlayer['card']) ?? null,
    tackleState: raw.tackleState as MatchPitchPlayer['tackleState'],
    activeSkill: Number(raw.activeSkill ?? 0) || null,
    offside,
    attackingIntent:
      (raw.attackingIntent as MatchPitchPlayer['attackingIntent'] | undefined) ?? null,
    runTiming: (raw.runTiming as MatchPitchPlayer['runTiming'] | undefined) ?? null,
    defensiveAssignment:
      (raw.defensiveAssignment as MatchPitchPlayer['defensiveAssignment'] | undefined) ?? null,
    move: move
      ? {
          fromX: clampPercent(move.fromX, x),
          fromY: clampPercent(move.fromY, y),
          toX: clampPercent(move.toX, x),
          toY: clampPercent(move.toY, y),
          intent: (move.intent as PlayerMoveIntent) ?? 'anchor',
          directionX: Number(move.directionX ?? 0),
          directionY: Number(move.directionY ?? 0),
          targetX: clampPercent(move.targetX, x),
          targetY: clampPercent(move.targetY, y),
        }
      : undefined,
  };
}

export function normalizeSnapshot(
  snapshot: Partial<MatchSnapshot> | null | undefined,
): MatchSnapshot {
  const ballOwnerId = snapshot?.ball?.ownerPlayerId ? String(snapshot.ball.ownerPlayerId) : null;
  const homePlayers = Array.isArray(snapshot?.homePlayers) ? snapshot.homePlayers : [];
  const awayPlayers = Array.isArray(snapshot?.awayPlayers) ? snapshot.awayPlayers : [];
  const minute = Number(snapshot?.minute ?? 0);
  const second = Number(snapshot?.second ?? 0);
  const rawDisplaySecond = Number(snapshot?.displaySecond);
  const displaySecond = Number.isFinite(rawDisplaySecond)
    ? rawDisplaySecond
    : (parseClockLabel(snapshot?.clockLabel) ?? undefined);

  return {
    ...snapshot,
    frameId: Number(snapshot?.frameId ?? 0),
    tick: Number(snapshot?.tick ?? 0),
    durationMs: Number(snapshot?.durationMs ?? 400),
    matchStep: snapshot?.matchStep ?? 'play',
    minute,
    second,
    displaySecond,
    clockLabel: snapshot?.clockLabel ?? `${minute}:${String(second).padStart(2, '0')}`,
    phase: snapshot?.phase ?? snapshot?.matchStep ?? 'play',
    homeScore: Number(snapshot?.homeScore ?? 0),
    awayScore: Number(snapshot?.awayScore ?? 0),
    possession: snapshot?.possession ?? 'home',
    ball: {
      x: clampPercent(snapshot?.ball?.x, 50),
      y: clampPercent(snapshot?.ball?.y, 50),
      fromX: snapshot?.ball?.fromX,
      fromY: snapshot?.ball?.fromY,
      ownerPlayerId: ballOwnerId,
      speed: Number(snapshot?.ball?.speed ?? 0),
      ownerSide: snapshot?.ball?.ownerSide ?? null,
      trajectory: Array.isArray(snapshot?.ball?.trajectory) ? snapshot.ball.trajectory : undefined,
      skillTrajectory: snapshot?.ball?.skillTrajectory ?? null,
    },
    highlight: {
      event: snapshot?.highlight?.event ?? null,
      label: snapshot?.highlight?.label ?? '',
      teamSide: snapshot?.highlight?.teamSide ?? null,
      actorPlayerId: snapshot?.highlight?.actorPlayerId
        ? String(snapshot.highlight.actorPlayerId)
        : null,
      secondaryPlayerId: snapshot?.highlight?.secondaryPlayerId
        ? String(snapshot.highlight.secondaryPlayerId)
        : null,
      skill: snapshot?.highlight?.skill ?? null,
      outcome: snapshot?.highlight?.outcome ?? null,
      passStyle: snapshot?.highlight?.passStyle ?? null,
      kickoffWhistle: Boolean(snapshot?.highlight?.kickoffWhistle),
      restartHoldMs: Number(snapshot?.highlight?.restartHoldMs ?? 0) || null,
      runUpMs: Number(snapshot?.highlight?.runUpMs ?? 0) || null,
      shotStyle: SHOT_STYLES.has(String(snapshot?.highlight?.shotStyle))
        ? (snapshot?.highlight?.shotStyle as MatchSnapshot['highlight']['shotStyle'])
        : null,
      shotHeight: SHOT_HEIGHTS.has(String(snapshot?.highlight?.shotHeight))
        ? (snapshot?.highlight?.shotHeight as MatchShotHeight)
        : null,
      whistleAtMs: Number(snapshot?.highlight?.whistleAtMs ?? 0) || null,
      contactAtMs: Number(snapshot?.highlight?.contactAtMs ?? 0) || null,
      tackleStyle:
        snapshot?.highlight?.tackleStyle === 'standing' || snapshot?.highlight?.tackleStyle === 'sliding'
          ? snapshot.highlight.tackleStyle
          : null,
      goalReason: GOAL_REASONS.has(String(snapshot?.highlight?.goalReason))
        ? (snapshot?.highlight?.goalReason as MatchGoalReason)
        : null,
      contact: toContact(snapshot?.highlight?.contact),
      aerial: toAerial(snapshot?.highlight?.aerial),
      advantage: toAdvantage(snapshot?.highlight?.advantage),
    },
    homePlayers: (homePlayers as unknown as RawPlayer[]).map((player, index) =>
      toPitchPlayer(player, ballOwnerId, 'home', index),
    ),
    awayPlayers: (awayPlayers as unknown as RawPlayer[]).map((player, index) =>
      toPitchPlayer(player, ballOwnerId, 'away', index),
    ),
    // logic.md 7.9 TH6: benches, counts and the substitutions made; null in a match without a bench.
    substitutions: normalizeSubstitutions(snapshot?.substitutions),
  };
}
