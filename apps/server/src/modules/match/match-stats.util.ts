/**
 * Match summary statistics and highlights.
 * Split out of match-simulation.util.ts (plan.md Phase 4.2); that file re-exports the public names.
 */
import { EPlayerSkill, getPlayerSkillSlug } from "src/modules/player/enum/player-skill.enum";
import { EMatchEvent } from "./enums";
import type { MatchOutcomeCode } from "./match-rebound.util";
import type {
  Side,
  MatchStep,
  PassStyle,
  MatchCombination,
  PassCredit,
  MatchTeamSummary,
  MatchSummary,
  MatchSnapshot,
  InternalLineupPlayer,
} from "./match-types";
import { oppositeSide } from "./match-geometry.util";
import { shouldFreezeMatchClock, getDisplayMatchMinute } from "./match-clock.util";
import { getMatchMinuteLabel } from "./match-added-time.util";

function createEmptyTeamSummary(): MatchTeamSummary {
  return {
    shots: 0,
    shotsOnTarget: 0,
    passesAttempted: 0,
    passesCompleted: 0,
    possessionMs: 0,
    tackles: 0,
    fouls: 0,
    offsides: 0,
    corners: 0,
    saves: 0,
  };
}

export function cloneMatchSummary(summary?: MatchSummary): MatchSummary {
  return {
    home: { ...(summary?.home ?? createEmptyTeamSummary()) },
    away: { ...(summary?.away ?? createEmptyTeamSummary()) },
    scorers: (summary?.scorers ?? []).map((scorer) => ({
      ...scorer,
      minutes: [...scorer.minutes],
      ...(scorer.minuteLabels ? { minuteLabels: [...scorer.minuteLabels] } : {}),
    })),
  };
}

export function resolveMatchPossessionCreditSide(
  event: EMatchEvent | null,
  possession: Side,
  eventSide: Side,
): Side {
  return event === EMatchEvent.OFFSIDE ? oppositeSide(eventSide) : possession;
}

export function updateMatchSummary(input: {
  previous?: MatchSummary;
  durationMs: number;
  matchStep: MatchStep;
  phase: MatchSnapshot["phase"];
  possession: Side;
  highlight: MatchSnapshot["highlight"];
  second: number;
  homeLineup: InternalLineupPlayer[];
  awayLineup: InternalLineupPlayer[];
  passCredit?: PassCredit;
}): MatchSummary {
  const summary = cloneMatchSummary(input.previous);
  const event = input.highlight.event;
  const eventSide = input.highlight.teamSide ?? input.possession;

  if (
    input.matchStep === "play" &&
    (input.phase === "first_half" || input.phase === "second_half") &&
    !shouldFreezeMatchClock(event)
  ) {
    const possessionCreditSide = resolveMatchPossessionCreditSide(
      event,
      input.possession,
      eventSide,
    );
    summary[possessionCreditSide].possessionMs += Math.max(0, input.durationMs);
  }

  if (input.passCredit) {
    const team = summary[input.passCredit.side];
    team.passesAttempted = Math.max(0, team.passesAttempted + input.passCredit.attempted);
    team.passesCompleted = Math.max(0, team.passesCompleted + input.passCredit.completed);
  } else if (event === EMatchEvent.PASS) {
    summary[eventSide].passesAttempted += 1;
    summary[eventSide].passesCompleted += 1;
  } else if (event === EMatchEvent.INTERCEPTION) {
    // logic.md 25.39 OF6: an offside frame counts no pass. The pass was counted
    // in the frame it was played; the offside frame only takes its completion back.
    summary[oppositeSide(eventSide)].passesAttempted += 1;
  }

  if (
    event === EMatchEvent.SHOOT ||
    event === EMatchEvent.GOALKEEPER_SAVE ||
    event === EMatchEvent.GOAL ||
    event === EMatchEvent.BLOCK
  ) {
    // Blocked shots are attempts too (plan.md 1.3); they are never on target.
    summary[eventSide].shots += 1;
    if (event === EMatchEvent.GOALKEEPER_SAVE || event === EMatchEvent.GOAL) {
      summary[eventSide].shotsOnTarget += 1;
    }
    if (event === EMatchEvent.GOALKEEPER_SAVE) {
      summary[oppositeSide(eventSide)].saves += 1;
    }
  }

  // Scrambles for a loose ball are shown as TACKLE frames but are no tackles.
  const isScramble = input.highlight.outcome != null;
  if (!isScramble && (event === EMatchEvent.TACKLE || event === EMatchEvent.SLIDE_TACKLE)) {
    summary[eventSide].tackles += 1;
  }

  if (event === EMatchEvent.FOUL) {
    summary[oppositeSide(eventSide)].fouls += 1;
  }

  if (event === EMatchEvent.OFFSIDE) {
    summary[oppositeSide(eventSide)].offsides += 1;
  }

  if (event === EMatchEvent.CORNER_KICK) {
    summary[eventSide].corners += 1;
  }

  if (event === EMatchEvent.GOAL && input.highlight.actorPlayerId != null) {
    const lineup = eventSide === "home" ? input.homeLineup : input.awayLineup;
    const scorer = lineup.find((player) => player.userPlayerId === input.highlight.actorPlayerId);
    const scorerId = input.highlight.actorPlayerId;
    const existingScorer = summary.scorers.find(
      (item) => item.playerId === scorerId && item.side === eventSide,
    );
    const minute = Math.max(1, getDisplayMatchMinute(input.second, input.phase));
    const minuteLabel = getMatchMinuteLabel(input.second, input.phase);

    if (existingScorer) {
      existingScorer.goals += 1;
      // A match begun before the labels: his earlier goals get theirs from the minute.
      existingScorer.minuteLabels = [...(existingScorer.minuteLabels ?? existingScorer.minutes.map(String)), minuteLabel];
      existingScorer.minutes.push(minute);
    } else {
      summary.scorers.push({
        playerId: scorerId,
        name: scorer?.name ?? scorer?.shortName ?? "Player",
        side: eventSide,
        goals: 1,
        minutes: [minute],
        minuteLabels: [minuteLabel],
      });
    }
  }

  return summary;
}

export function createHighlight(
  event: EMatchEvent | null,
  label: string,
  teamSide: Side | null,
  actorPlayerId: number | null,
  secondaryPlayerId: number | null,
  skill: EPlayerSkill | null,
  tactical?: {
    passStyle?: PassStyle;
    combination?: MatchCombination | null;
    outcome?: MatchOutcomeCode;
  },
): MatchSnapshot["highlight"] {
  return {
    event,
    label,
    teamSide,
    actorPlayerId,
    secondaryPlayerId,
    skill,
    skillSlug: getPlayerSkillSlug(skill),
    passStyle: tactical?.passStyle,
    combination: tactical?.combination,
    ...(tactical?.outcome ? { outcome: tactical.outcome } : {}),
  };
}
