/**
 * logic.md 22.2: what each player did in a match (goals, assists, passes, men
 * dribbled past, saves) and who scored and set up each goal. It is counted frame
 * by frame inside `matchStats`; when the match ends the numbers are added to the
 * totals of the owned players (match.service.ts), so no log of the match is kept.
 */
import { EMatchEvent } from "./enums";
import { normalizeRole, oppositeSide } from "./match-geometry.util";
import type {
  InternalLineupPlayer,
  MatchGoalRecord,
  MatchGoalScorer,
  MatchPassTrail,
  MatchPlayerTally,
  MatchSnapshot,
  MatchSummary,
  PassCredit,
  Side,
} from "./match-types";

export function createPlayerTally(): MatchPlayerTally {
  return { goals: 0, assists: 0, passes: 0, passesCompleted: 0, dribbles: 0, saves: 0 };
}

/** A match begun before the goals were listed: its goals from the scorers, in order, without an assist. */
function getGoalsOfScorers(scorers: readonly MatchGoalScorer[]): MatchGoalRecord[] {
  return scorers
    .flatMap((scorer) =>
      scorer.minutes.map((minute, index) => ({
        at: minute,
        goal: {
          side: scorer.side,
          minute: scorer.minuteLabels?.[index] ?? String(minute),
          playerId: scorer.playerId,
          name: scorer.name,
          assistId: null,
          assistName: null,
        },
      })),
    )
    .sort((left, right) => left.at - right.at)
    .map((item) => item.goal);
}

/** TK2: every goal of the match in order, with who set it up. */
export function getMatchGoals(summary: Partial<MatchSummary> | null | undefined): MatchGoalRecord[] {
  return summary?.goals ?? getGoalsOfScorers(summary?.scorers ?? []);
}

export function clonePlayerTallies(
  summary?: MatchSummary,
): Required<Pick<MatchSummary, "goals" | "players" | "passTrail">> {
  const trail = summary?.passTrail;
  return {
    goals: getMatchGoals(summary).map((goal) => ({ ...goal })),
    players: Object.fromEntries(
      Object.entries(summary?.players ?? {}).map(([id, tally]) => [id, { ...tally }]),
    ),
    passTrail: {
      home: trail?.home ?? null,
      away: trail?.away ?? null,
      assist: trail?.assist ? { ...trail.assist } : null,
    },
  };
}

/**
 * TK3: the pass that is still an assist after this frame. It stays one while the
 * man it went to keeps the ball; a shot, a whistle, the other side or another
 * team-mate ends it. A scramble (a TACKLE frame with an outcome) decides nothing.
 */
function getNextAssist(
  current: MatchPassTrail["assist"],
  highlight: MatchSnapshot["highlight"],
  side: Side,
): MatchPassTrail["assist"] {
  const actorId = highlight.actorPlayerId;
  switch (highlight.event) {
    case EMatchEvent.PASS:
      // A clearance goes to nobody.
      return actorId != null && highlight.secondaryPlayerId != null
        ? { side, passerId: actorId, receiverId: highlight.secondaryPlayerId, isReceived: false }
        : null;
    case EMatchEvent.DRIBBLE:
    case EMatchEvent.SKILL_USED:
      if (!current || current.side !== side || actorId == null) return null;
      if (!current.isReceived) return { ...current, receiverId: actorId, isReceived: true };
      return current.receiverId === actorId ? current : null;
    case EMatchEvent.TACKLE:
      return highlight.outcome != null ? current : null;
    default:
      return null;
  }
}

/** Counts one frame into `summary` (already a copy of the previous frame's). */
export function updatePlayerTallies(
  summary: MatchSummary,
  input: {
    highlight: MatchSnapshot["highlight"];
    /** The side the event belongs to. */
    eventSide: Side;
    /** What the frame adds to the passes of a side, as counted for the team. */
    passCredit: PassCredit | null;
    /** TK5: the actor went past a man in this frame. */
    beatsMan?: boolean;
    minuteLabel: string;
    homeLineup: InternalLineupPlayer[];
    awayLineup: InternalLineupPlayer[];
  },
) {
  const { highlight, eventSide, passCredit } = input;
  const players = (summary.players ??= {});
  const goals = (summary.goals ??= []);
  const trail = (summary.passTrail ??= { home: null, away: null, assist: null });
  const lineupOf = (side: Side) => (side === "home" ? input.homeLineup : input.awayLineup);
  // TK1: everybody who sets foot on the pitch is listed, sent off later or not.
  [...input.homeLineup, ...input.awayLineup].forEach((player) => {
    players[player.userPlayerId] ??= createPlayerTally();
  });
  const isIn = (side: Side, id: number | null | undefined): id is number =>
    id != null && lineupOf(side).some((player) => player.userPlayerId === id);

  // TK4: a frame that plays a pass names the passer (a pass cut out names him
  // second); one that only corrects the count is about the side's last pass.
  if (passCredit) {
    const { side } = passCredit;
    if (passCredit.attempted > 0) {
      const passerId =
        highlight.event === EMatchEvent.PASS ? highlight.actorPlayerId : highlight.secondaryPlayerId;
      trail[side] = isIn(side, passerId) ? passerId : null;
    }
    const tally = trail[side] == null ? null : players[trail[side]];
    if (tally) {
      tally.passes += passCredit.attempted;
      tally.passesCompleted = Math.max(0, tally.passesCompleted + passCredit.completed);
    }
  }

  if (highlight.event === EMatchEvent.GOAL && highlight.actorPlayerId != null) {
    const scorerId = highlight.actorPlayerId;
    const nameOf = (id: number) => {
      const player = lineupOf(eventSide).find((item) => item.userPlayerId === id);
      return player?.name ?? player?.shortName ?? "Player";
    };
    const pass = trail.assist;
    const assistId =
      pass &&
      pass.side === eventSide &&
      pass.passerId !== scorerId &&
      (pass.receiverId === scorerId || !pass.isReceived) &&
      isIn(eventSide, pass.passerId)
        ? pass.passerId
        : null;
    if (players[scorerId]) players[scorerId].goals += 1;
    if (assistId != null) players[assistId].assists += 1;
    goals.push({
      side: eventSide,
      minute: input.minuteLabel,
      playerId: scorerId,
      name: nameOf(scorerId),
      assistId,
      assistName: assistId == null ? null : nameOf(assistId),
    });
  }

  if (highlight.event === EMatchEvent.GOALKEEPER_SAVE) {
    const keeper = lineupOf(oppositeSide(eventSide)).find((player) => normalizeRole(player.role) === "GK");
    if (keeper) players[keeper.userPlayerId].saves += 1;
  }

  if (input.beatsMan && highlight.actorPlayerId != null && players[highlight.actorPlayerId]) {
    players[highlight.actorPlayerId].dribbles += 1;
  }

  trail.assist = getNextAssist(trail.assist, highlight, eventSide);
}
