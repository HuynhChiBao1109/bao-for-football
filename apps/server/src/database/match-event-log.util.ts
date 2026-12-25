import type { QueryRunner } from "typeorm";

/**
 * Reads and counts the old frame-by-frame log `match_events` for migration
 * 1788873600000. Not in the migration itself: TypeORM takes every function a
 * migration file exports for a migration.
 */
const EVENT = {
  GOAL: 7, PASS: 35, SHOOT: 36, BLOCK: 37, SAVE: 38, DRIBBLE: 39, INTERCEPTION: 40, SKILL_USED: 41,
  TACKLE: 42, SLIDE_TACKLE: 43, FOUL: 49, PENALTY: 53,
} as const;

/** One row of the old log, with the few parts of its payload that matter here. */
export type LoggedEvent = {
  id: number;
  event: number;
  minute: number;
  teamId: number | null;
  actorId: number | null;
  secondId: number | null;
  /** Payload: a clearance, a loose-ball contest, who won it, what became of a challenge. */
  clearance: boolean;
  contest: boolean;
  recovery: boolean;
  corner: boolean;
  source: string | null;
  tackle: string | null;
};
export type CountedPlayer = { goals: number; assists: number; passes: number; passesCompleted: number; dribbles: number };
export type CountedGoal = { teamId: number; minute: number; playerId: number; assistId: number | null };

/** The frames in which a man already has the ball at his feet: the pass before arrived. */
const ON_THE_BALL = new Set<number>([
  EVENT.PASS, EVENT.DRIBBLE, EVENT.SKILL_USED, EVENT.SHOOT, EVENT.GOAL, EVENT.SAVE, EVENT.BLOCK, EVENT.FOUL,
  EVENT.PENALTY,
]);

/** Did the pass at `index` reach a team-mate? */
function reachedTeamMate(events: readonly LoggedEvent[], index: number): boolean {
  const { teamId } = events[index];
  for (const next of events.slice(index + 1)) {
    if (next.contest) {
      if (next.teamId !== teamId) return false;
      continue;
    }
    if (next.event === EVENT.INTERCEPTION) return !next.recovery && !next.corner;
    if (next.event === EVENT.TACKLE || next.event === EVENT.SLIDE_TACKLE) return true;
    return ON_THE_BALL.has(next.event) && next.teamId === teamId;
  }
  return true;
}

/** The same rules as the engine's count (match-player-tally.util.ts, TK2–TK5), read from the log. */
export function countLoggedEvents(events: readonly LoggedEvent[]) {
  const players = new Map<number, CountedPlayer>();
  const goals: CountedGoal[] = [];
  const playerOf = (id: number) => {
    const found = players.get(id) ?? { goals: 0, assists: 0, passes: 0, passesCompleted: 0, dribbles: 0 };
    players.set(id, found);
    return found;
  };
  let assist: { teamId: number | null; passerId: number; receiverId: number; isReceived: boolean } | null = null;
  events.forEach((item, index) => {
    const { event, teamId, actorId, secondId } = item;
    if (event === EVENT.PASS && !item.clearance && actorId != null) {
      const passer = playerOf(actorId);
      passer.passes += 1;
      if (reachedTeamMate(events, index)) passer.passesCompleted += 1;
    }
    if (event === EVENT.INTERCEPTION && !item.recovery && !item.corner && secondId != null) {
      playerOf(secondId).passes += 1;
    }
    if (actorId != null && (item.tackle === "beaten" || (event === EVENT.SKILL_USED && secondId != null))) {
      playerOf(actorId).dribbles += 1;
    }
    if (event === EVENT.GOAL && actorId != null && teamId != null) {
      const assistId: number | null =
        assist && assist.teamId === teamId && assist.passerId !== actorId &&
        (assist.receiverId === actorId || !assist.isReceived)
          ? assist.passerId
          : null;
      playerOf(actorId).goals += 1;
      if (assistId != null) playerOf(assistId).assists += 1;
      goals.push({ teamId, minute: item.minute, playerId: actorId, assistId });
    }
    if (event === EVENT.PASS) {
      assist =
        actorId != null && secondId != null && !item.clearance
          ? { teamId, passerId: actorId, receiverId: secondId, isReceived: false }
          : null;
    } else if (event === EVENT.DRIBBLE || event === EVENT.SKILL_USED) {
      if (!assist || assist.teamId !== teamId || actorId == null) assist = null;
      else if (!assist.isReceived) assist = { ...assist, receiverId: actorId, isReceived: true };
      else if (assist.receiverId !== actorId) assist = null;
    } else if (!item.contest) {
      assist = null;
    }
  });
  return { players, goals };
}

export async function readLoggedEvents(queryRunner: Pick<QueryRunner, "query">, matchId: number): Promise<LoggedEvent[]> {
  const rows = await queryRunner.query(
    `SELECT id, event, minute, team_id, actor_player_id, secondary_player_id,
       JSON_EXTRACT(payload, '$.clearance') = TRUE AS clearance,
       JSON_EXTRACT(payload, '$.looseBallContest') = TRUE AS contest,
       JSON_EXTRACT(payload, '$.looseBallRecovery') = TRUE AS recovery,
       JSON_EXTRACT(payload, '$.cornerOutcome') IS NOT NULL AS corner,
       JSON_UNQUOTE(JSON_EXTRACT(payload, '$.looseBallSource')) AS source,
       JSON_UNQUOTE(JSON_EXTRACT(payload, '$.tackleOutcome')) AS tackle
     FROM match_events WHERE match_id = ?`,
    [matchId],
  );
  const idOf = (value: unknown) => (value == null ? null : Number(value));
  // Sorted here: MySQL runs out of sort memory on rows this wide. Ids follow the order of play.
  return (rows as Array<Record<string, unknown>>)
    .map((row) => ({
      id: Number(row.id),
      event: Number(row.event),
      minute: Number(row.minute),
      teamId: idOf(row.team_id),
      actorId: idOf(row.actor_player_id),
      secondId: idOf(row.secondary_player_id),
      clearance: Boolean(Number(row.clearance ?? 0)),
      contest: Boolean(Number(row.contest ?? 0)),
      recovery: Boolean(Number(row.recovery ?? 0)),
      corner: Boolean(Number(row.corner ?? 0)),
      source: (row.source as string | null) ?? null,
      tackle: (row.tackle as string | null) ?? null,
    }))
    .sort((left, right) => left.id - right.id);
}
