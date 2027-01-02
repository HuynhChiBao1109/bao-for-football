import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { IMatchService } from "./interfaces/match-service.interface";
import { MatchRepository, type StoryPlayerGrant } from "./match.repository";
import { MatchEntity } from "./entities/match.entity";
import { AuthUser } from "../auth/types";
import { EMatchStatus } from "./enums";
import {
  AUTO_TICK_INTERVAL_MS,
  generateNextMatchTick,
  MatchRenderPlayer,
  MatchSnapshot,
  prepareMatchKickoffLineups,
  SimulationRosterPlayer,
} from "./match-simulation.util";
import { PlayerEntity } from "../player/entities/player-admin.entity";
import { UserPlayerEntity, UserPlayerSkillEntity } from "../player/entities/player-user.entity";
import { ESocketChannel, ESocketEvent } from "../socket/enums";
import { SocketService } from "../socket/socket.service";
import { ETeamFormation } from "../team/enums/team-formation.enum";
import { EMatchEvent } from "./enums";
import { RedisService } from "../redis/redis.service";
import { getPlayerSkillSlug } from "../player/enum/player-skill.enum";
import {
  getGrowthOwner,
  getOwnedBaseStats,
  getOwnedPrimaryPosition,
  getOwnedStats,
} from "../player/player-owned-stats.util";
import { resolvePreferredFoot, resolveWeakFoot } from "../player/player-stats.util";
import {
  applyExpGain,
  computeMatchExp,
  computeOvr,
  getEarnedStatPoints,
  hashProgressSeed,
} from "../player/player-progress.util";
import { partitionSquadByIdentity, resolveIdentityKey } from "../player/player-identity.util";
import { resolveTemplatePlayStyle } from "../player/player-template-style";
import { TeamEntity } from "../team/entities/team.entity";
import { ETeamType } from "../team/enums/team-type.enum";
import { PlayerAiService } from "../player/player-ai.service";
import {
  applyMatchCommandWithResult,
  cancelSubstitutionCommand,
  checkSubstitutionCommand,
  createMatchCommandQueue,
  createMatchReplayLog,
  enqueueMatchCommand,
  getMatchCommandApplyAt,
  getPendingSubstitutions,
  isMatchCommandType,
  MatchCommand,
  MatchCommandApplyAt,
  MatchCommandQueue,
  MatchCommandRejection,
  MatchCommandSide,
  MatchCommandType,
  MatchLineups,
  MatchReplayLog,
  QueuedMatchCommand,
  takeDueMatchCommands,
  getShoutReadyFrame,
} from "./match-commands.util";
import {
  advanceCoachView,
  CoachSideReport,
  MatchCoachView,
  readCoachReport,
} from "./match-coach-view.util";
import { isMatchShoutKind } from "./match-shout.util";
import {
  SUBSTITUTION_BALANCE,
  createSubstitutionState,
  getMinutesPlayed,
  normalizeSubstitutionOrder,
  rejectSubstitution,
  selectMatchBench,
  toClientSubstitutions,
} from "./match-substitution.util";
import type { MatchBenchPlayer, MatchSubstitutions, Side } from "./match-types";
import { resolveSavedBench } from "../team/squad-groups";
import {
  appendMatchHistory,
  buildEngineHistory,
  getNextFrameId,
  MatchHistoryFrame,
} from "./match-history.util";
import {
  toClientMatchLineup,
  toClientMatchSnapshot,
  toStoredMatchSnapshot,
  withoutCoachOrders,
} from "./match-client-snapshot.util";
import {
  getFrameRealMs,
  getPlaybackRefusal,
  MATCH_PLAYBACK,
  type MatchPlaybackSpeed,
  type MatchPlaybackState,
  parsePlaybackSpeed,
  rescaleRemainingMs,
} from "./match-playback.util";
import { createPlayerTally, getMatchGoals } from "./match-player-tally.util";
import {
  generateTeamBench,
  generateTeamRoster,
  placeCustomStars,
  placeNamedPlayers,
} from "../campain/generated-team.util";
import { buildStarterClubRoster } from "../campain/starter-club-roster.util";
import type { GeneratedTeamSpec } from "../campain/entities/generated-team.entity";
import type { StoryStep } from "../campain/story.parser";
import type { CampainEntity } from "../campain/entities/campain.entity";
import type { CampainMatchEntity } from "../campain/entities/campain-match.entity";
import { findStoryStage, withCurrentStoryPlayers } from "../campain/story.catalogue";
import { evaluateObjective, type ObjectiveCheck } from "../campain/story.objective";
import {
  hasSpentStatPoints,
  isRequiredPlayer,
  requiredPlayerMessage,
  UPGRADE_REQUIRED_MESSAGE,
} from "../campain/story.required-player";
import type { StoryStage } from "../campain/story.parser";
import type { AssuredWin } from "./match-assured-win.util";
import {
  getTourCountryBonus,
  getTourCountryCard,
  getTourCountryIndex,
} from "../campain/tour.config";
import { LeagueService, type LeagueCompletion } from "../league/league.service";
import { toMatchRole } from "./match-roles.util";
import {
  getLegacyTacticRatios,
  normalizeTeamTactics,
  type TeamTacticsInput,
} from "../team/team-tactics";
import {
  getActiveInstructions,
  normalizeStoredTeamInstructions,
  validatePlayerInstructions,
  validateTeamInstructions,
  type TeamPlayerInstructions,
} from "../team/player-instructions";
import {
  readLineupInstructions,
  type ResolvedPlayerInstructions,
} from "./match-player-instruction.util";

type KickoffLineups = Awaited<ReturnType<MatchService["buildKickoffLineups"]>>;

type MatchStartPayload = {
  matchId: string;
  homeLineup: unknown[];
  awayLineup: unknown[];
};

type MatchRuntimeState = {
  matchId: number;
  simulationRunId: string;
  homeTeamId: number | null;
  awayTeamId: number | null;
  status: EMatchStatus;
  currentMinute: number;
  clockSeconds: number;
  homeScore: number;
  awayScore: number;
  /**
   * Lineups for the next frame when they differ from latestSnapshot's players
   * (kickoff, or after a coach command). Null: use latestSnapshot's players.
   * Storing them only when needed avoids a second copy of 22 players per tick.
   */
  homeLineup: unknown[] | null;
  awayLineup: unknown[] | null;
  latestSnapshot: MatchSnapshot | null;
  /**
   * Light frames the engine still reads (see match-history.util). Replaces the
   * full timeline that used to be rewritten to Redis on every tick (~50 MB of
   * JSON by full time).
   */
  history: MatchHistoryFrame[];
  simulationSeed: number;
  /**
   * plan.md 2.1: accepted coach commands not applied yet, plus the rate-limit
   * memory. Missing in caches written before the queue existed.
   */
  commandQueue?: MatchCommandQueue;
  /**
   * logic.md 7.9 GD1: the substitution state the first frame starts from (both
   * benches and the `auto` flags). From then on the latest snapshot carries it.
   * Missing / null: a match without a bench.
   */
  substitutions?: MatchSubstitutions | null;
  /** logic.md 1.8 S15: the side a story stage promises the win to, and by how much; missing elsewhere. */
  assuredWin?: AssuredWin | null;
  /**
   * logic.md 7.10 YD5: who coaches each side and the formation it kicked off
   * in. Read once per match; `userId` null: nobody to tell anything to.
   */
  coaches?: Record<MatchCommandSide, MatchSideCoach>;
  /** logic.md 7.10 YD / PH: what each coach is told about his own side. Never an input of the engine. */
  coachView?: MatchCoachView;
  /** Legacy caches (written before light history) carry the full timeline. */
  timeline?: MatchSnapshot[];
};

type MatchSideCoach = { userId: number | null; formation: number | null };

/** One message for one coach (socket `match:coach`). */
type CoachMessage = { userId: number; report: CoachSideReport };

/** A command's type and payload in engine form, before it gets its side and id. */
type MatchCommandBody =
  | Pick<Extract<QueuedMatchCommand, { type: "tactics" }>, "type" | "payload">
  | Pick<Extract<QueuedMatchCommand, { type: "instructions" }>, "type" | "payload">
  | Pick<Extract<QueuedMatchCommand, { type: "substitution" }>, "type" | "payload">
  | Pick<Extract<QueuedMatchCommand, { type: "formation" }>, "type" | "payload">
  | Pick<Extract<QueuedMatchCommand, { type: "shout" }>, "type" | "payload">;

/** logic.md 7.10 DO / HH: why a `formation` or `shout` command is refused (shown to the coach). */
export const MATCH_COACH_MESSAGES = Object.freeze({
  malformedFormation:
    "Lệnh đổi sơ đồ không hợp lệ: cần formation là một trong 4-4-2, 4-3-3, 3-5-2, 3-4-3, 4-5-1, 5-4-1.",
  sameFormation: "Đội đang đá đúng sơ đồ này rồi.",
  malformedShout: "Lời hô không hợp lệ: cần shout là push_up, keep_ball hoặc press_now.",
});

/** logic.md 7.9 LA: why a `substitution` command cannot be read (shown to the coach). */
export const MATCH_SUBSTITUTION_MESSAGES = Object.freeze({
  malformed:
    "Lệnh thay người không hợp lệ: cần offUserPlayerId và onUserPlayerId (hai cầu thủ khác nhau), hoặc assistant: true / false.",
});

/** logic.md 7.8 PI9 / PI10: why an `instructions` command is refused (shown to the coach). */
export const MATCH_INSTRUCTION_MESSAGES = Object.freeze({
  malformed: "Lệnh chỉ đạo cá nhân không hợp lệ: cần userPlayerId và instructions.",
  missingPlayer: "Lệnh chỉ đạo cá nhân thiếu mã cầu thủ (userPlayerId).",
  missingInstructions: "Lệnh chỉ đạo cá nhân thiếu instructions (gửi null để xoá chỉ đạo).",
  notOnPitch: "Cầu thủ này không có trên sân của đội bạn.",
});

/** "4-4-2", "442" or the ETeamFormation number; null when it is none of the six. */
function readFormation(value: unknown): ETeamFormation | null {
  const label = typeof value === "string" ? `F${value.replace(/[^0-9]/g, "")}` : "";
  const formation =
    label in ETeamFormation
      ? ETeamFormation[label as keyof typeof ETeamFormation]
      : typeof value === "number" && value in ETeamFormation
        ? value
        : null;
  return formation as ETeamFormation | null;
}

type MatchTickOptions = {
  emitSocket?: boolean;
};

/** logic.md 7.9 TN9: a queued command that could not be applied, and why. */
export type DroppedMatchCommand = { command: MatchCommand; rejection: MatchCommandRejection };

/** Body of POST /matches/:id/commands and of the match:command socket message. */
export type MatchCommandInput = {
  type?: unknown;
  payload?: unknown;
};

/** What the coach gets back when a command is queued (plan.md 2.1). */
export type MatchCommandReceipt = {
  matchId: number;
  commandId: string;
  type: MatchCommandType;
  side: MatchCommandSide;
  teamId: number;
  applyAt: MatchCommandApplyAt;
  /** The next frame when the command was accepted; it applies there or later. */
  acceptedFrameId: number;
  payload: QueuedMatchCommand["payload"];
  /** logic.md 7.9 LA3: queued substitutions this one replaced (same player named, TN7). */
  replacedCommandIds?: string[];
};

/** A refused command: HTTP status plus the reason sent to the coach. */
export class MatchCommandRejectedException extends HttpException {
  constructor(readonly rejection: MatchCommandRejection) {
    super(
      { message: rejection.message, reason: rejection.reason, retryAfterFrames: rejection.retryAfterFrames },
      rejection.reason === "rate_limited"
        ? HttpStatus.TOO_MANY_REQUESTS
        : rejection.reason === "match_not_found" || rejection.reason === "command_not_found"
          ? HttpStatus.NOT_FOUND
          : HttpStatus.BAD_REQUEST,
    );
  }
}

type CampaignCompletionResult = {
  stageCleared: boolean;
  completedLevel: number;
  unlockedLevel: number | null;
  nextStageUnlocked: boolean;
  campaignCompleted: boolean;
  rewardGranted: number;
  /** logic.md 1.7 / 1.8: "normal", "tour" or "story". */
  mode?: string;
  stageKey?: string | null;
  /** Story: each objective and whether it was met. */
  objectiveChecks?: ObjectiveCheck[] | null;
  /** Story: stage title and its "Thắng" / "Thua" text. */
  stageTitle?: string | null;
  storyText?: string | null;
  /** Story (1.8 S11): the same text as dialogue steps. */
  storySteps?: StoryStep[] | null;
  /** Tour: the country bonus paid with the last stage. */
  bonusGranted?: number;
  /** Training card added to the inventory (tour country / story stage). */
  itemGranted?: string | null;
  /** Story (1.8 S13): the special player who joined the club on this first clear. */
  playerGranted?: StoryPlayerGrant | null;
};

/** logic.md 5.8: what one player got from a finished match (result screen). */
export type PlayerProgressAward = {
  userPlayerId: number;
  teamId: number;
  name: string;
  expGained: number;
  totalExp: number;
  levelBefore: number;
  levelAfter: number;
  /** Stat points spread by the old automatic growth (matches before 2026-12-25), else null. */
  statGains: Record<string, number> | null;
  /** logic.md 5.8 G4: stat points the new levels gave, for the manager to spend. */
  pointsGained: number;
};

/** logic.md 22.2 TK7: a finished match stays in Redis this long; the database has it for good. */
const FINISHED_MATCH_CACHE_SECONDS = 60 * 60;

@Injectable()
export class MatchService implements IMatchService {
  private readonly autoTickTimers = new Map<number, NodeJS.Timeout>();
  private readonly autoTickInFlight = new Set<number>();
  private readonly autoTickSettleWaiters = new Map<number, Set<() => void>>();
  private readonly autoTickStopOperations = new Map<number, Promise<void>>();
  /** logic.md 21.4 TD4: matches played faster than x1, until they end. */
  private readonly playbackSpeeds = new Map<number, MatchPlaybackSpeed>();
  /** TD4: the tick each match is waiting for; no entry while it is being computed. */
  private readonly nextAutoTicks = new Map<
    number,
    { dueAt: number; schedule: (delayMs: number) => void }
  >();
  private readonly matchResetOperations = new Map<number, Promise<MatchEntity>>();

  constructor(
    private readonly repository: MatchRepository,
    private readonly socketService: SocketService,
    private readonly redisService: RedisService,
    private readonly playerAiService: PlayerAiService,
    private readonly leagueService: LeagueService,
  ) {}

  async startCampaignMatch(user: AuthUser, campaignMatchId: number): Promise<MatchStartPayload> {
    if (!campaignMatchId) {
      throw new BadRequestException("campainMatchId is required");
    }

    const campaignMatch = await this.repository.findCampaignMatchById(campaignMatchId);
    if (!campaignMatch) {
      throw new NotFoundException("Campaign match not found");
    }

    const homeTeam = campaignMatch.campain?.team;
    const awayTeam = campaignMatch.competitor;

    if (!homeTeam || !awayTeam) {
      throw new BadRequestException("Campaign match is missing team data");
    }

    if (String(homeTeam.userId || "") !== String(user.id)) {
      throw new BadRequestException("You do not own this campaign match");
    }

    const campaignLevel = await this.completePreviousCampaignProgress(
      Number(campaignMatch.campainId),
      Number(campaignMatch.level),
    );

    if (Number(campaignMatch.level) > campaignLevel) {
      throw new BadRequestException("Campaign match level is not unlocked yet");
    }
    // logic.md 1.8 S16/S18: only until the stage is cleared, and never for a match already under way.
    const entryStage =
      Number(campaignMatch.level) >= campaignLevel
        ? this.getStoryStage(campaignMatch.campain, campaignMatch)
        : null;

    const existingMatch = await this.repository.findMatchByCampaignMatchId(campaignMatchId);
    if (existingMatch) {
      if (existingMatch.status === EMatchStatus.IN_PROGRESS) {
        return this.resumeMatch(existingMatch, homeTeam, awayTeam, (lineups) =>
          this.assertStageEntry(entryStage, homeTeam, lineups.homeLineup),
        );
      }

      if (existingMatch.status === EMatchStatus.FINISHED) {
        const { cleared: campaignStageCleared } = await this.isCampaignStageCleared(
          existingMatch,
          campaignMatch.campain ?? { teamId: homeTeam.id, mode: "normal", chapterKey: null },
          campaignMatch,
        );
        if (!campaignStageCleared) {
          if (entryStage?.requiredPlayer || entryStage?.requiresUpgrade) {
            const { homeLineup } = await this.buildKickoffLineups(homeTeam, awayTeam);
            await this.assertStageEntry(entryStage, homeTeam, homeLineup);
          }
          const retryMatch = await this.resetMatch(existingMatch.id);
          return {
            matchId: String(retryMatch.id),
            homeLineup: retryMatch.homeLineup ?? [],
            awayLineup: retryMatch.awayLineup ?? [],
          };
        }

        await this.completeCampaignProgress(existingMatch.id);
        return {
          matchId: String(existingMatch.id),
          homeLineup: existingMatch.homeLineup ?? [],
          awayLineup: existingMatch.awayLineup ?? [],
        };
      }

      await this.repository.deleteById(existingMatch.id);
      await this.deleteRuntimeState(existingMatch.id);
    }

    const lineups = await this.buildKickoffLineups(homeTeam, awayTeam);
    await this.assertStageEntry(entryStage, homeTeam, lineups.homeLineup);

    return this.createMatch(campaignMatch.id, homeTeam, awayTeam, lineups);
  }

  /**
   * logic.md 1.11 LG5, LG6: plays the user's fixture of the current round, or
   * goes on with it when he left. His team may be the away side.
   */
  async startLeagueMatch(user: AuthUser, fixtureId: number): Promise<MatchStartPayload> {
    if (!fixtureId) {
      throw new BadRequestException("fixtureId is required");
    }
    const { matchId, homeTeam, awayTeam } = await this.leagueService.openFixture(
      Number(fixtureId),
      user,
    );
    const existingMatch = matchId ? await this.repository.findMatchById(Number(matchId)) : null;
    if (existingMatch?.status === EMatchStatus.FINISHED) {
      // It ended but its round was not written: written now, the match is not played again.
      await this.leagueService.settleMatch(existingMatch.id);
      return {
        matchId: String(existingMatch.id),
        homeLineup: existingMatch.homeLineup ?? [],
        awayLineup: existingMatch.awayLineup ?? [],
      };
    }
    if (existingMatch) return this.resumeMatch(existingMatch, homeTeam, awayTeam);

    const started = await this.createMatch(
      null,
      homeTeam,
      awayTeam,
      await this.buildKickoffLineups(homeTeam, awayTeam),
    );
    if (await this.leagueService.attachMatch(Number(fixtureId), Number(started.matchId))) {
      return started;
    }
    // Pressed twice: the other request's match is the one that counts.
    await this.repository.deleteById(Number(started.matchId));
    await this.deleteRuntimeState(Number(started.matchId));
    return this.startLeagueMatch(user, fixtureId);
  }

  /**
   * A match that is not over: goes on as it is, or, before its first tick, gets
   * the lineups of now. `beforeKickoff` may refuse those.
   */
  private async resumeMatch(
    match: MatchEntity,
    homeTeam: TeamEntity,
    awayTeam: TeamEntity,
    beforeKickoff?: (lineups: KickoffLineups) => Promise<void>,
  ): Promise<MatchStartPayload> {
    const runtimeState = await this.readRuntimeState(match.id);
    const persistedTimeline = ((match.timeline ?? []) as MatchSnapshot[]).filter(
      Boolean,
    );
    const hasStarted = Boolean(
      this.hasRuntimeStarted(runtimeState) ||
      match.latestSnapshot ||
      persistedTimeline.length,
    );

    if (!hasStarted) {
      await this.stopAutoTick(match.id);
      const settledRuntimeState = await this.readRuntimeState(match.id);
      const tickCompletedWhileSettling = this.hasRuntimeStarted(settledRuntimeState);

      if (tickCompletedWhileSettling) {
        const settledLineups = this.getRuntimeLineups(settledRuntimeState);
        return {
          matchId: String(match.id),
          homeLineup: settledLineups.homeLineup,
          awayLineup: settledLineups.awayLineup,
        };
      }

      const lineups = await this.buildKickoffLineups(homeTeam, awayTeam);
      await beforeKickoff?.(lineups);
      await this.repository.update(match.id, {
        homeLineup: lineups.homeLineup,
        awayLineup: lineups.awayLineup,
        homeBench: lineups.homeBench,
        awayBench: lineups.awayBench,
        currentMinute: 0,
        clockSeconds: 0,
        homeScore: 0,
        awayScore: 0,
        latestSnapshot: null,
        timeline: [],
        replayLog: null,
      });

      match.homeLineup = lineups.homeLineup;
      match.awayLineup = lineups.awayLineup;
      match.homeBench = lineups.homeBench;
      match.awayBench = lineups.awayBench;
      match.currentMinute = 0;
      match.clockSeconds = 0;
      match.homeScore = 0;
      match.awayScore = 0;
      match.latestSnapshot = null;
      match.timeline = [];

      await this.cacheMatchRuntimeState(match, {
        simulationSeed:
          settledRuntimeState?.simulationSeed ??
          runtimeState?.simulationSeed ??
          this.createSimulationSeed(match.id),
      });

      return {
        matchId: String(match.id),
        homeLineup: lineups.homeLineup,
        awayLineup: lineups.awayLineup,
      };
    }

    if (!runtimeState) {
      await this.cacheMatchRuntimeState(match, {
        simulationSeed: this.createSimulationSeed(match.id),
      });
    }

    const runtimeLineups = runtimeState ? this.getRuntimeLineups(runtimeState) : null;
    return {
      matchId: String(match.id),
      homeLineup: runtimeLineups?.homeLineup ?? match.homeLineup ?? [],
      awayLineup: runtimeLineups?.awayLineup ?? match.awayLineup ?? [],
    };
  }

  private async createMatch(
    /** campain_matches.id; null for a league match (1.11 LG12). */
    campainId: number | null,
    homeTeam: TeamEntity,
    awayTeam: TeamEntity,
    lineups: KickoffLineups,
  ): Promise<MatchStartPayload> {
    const match = await this.repository.create({
      campainId,
      homeTeamId: homeTeam.id,
      awayTeamId: awayTeam.id,
      status: EMatchStatus.IN_PROGRESS,
      currentMinute: 0,
      clockSeconds: 0,
      homeScore: 0,
      awayScore: 0,
      homeLineup: lineups.homeLineup,
      awayLineup: lineups.awayLineup,
      // logic.md 7.9 GD1: the bench is fixed with the lineups.
      homeBench: lineups.homeBench,
      awayBench: lineups.awayBench,
      latestSnapshot: null,
      timeline: [],
    });

    await this.cacheMatchRuntimeState(match);

    return {
      matchId: String(match.id),
      homeLineup: lineups.homeLineup,
      awayLineup: lineups.awayLineup,
    };
  }

  /**
   * `user`: who asks. logic.md 7.8 IA: the answer carries `instructions`, the
   * instructions of the side that user coaches with each man order's resolved
   * target (`{}` for anyone else), and never the other team's stored ones.
   */
  async getById(matchId: number, user?: AuthUser | null): Promise<MatchEntity> {
    const match = await this.repository.findMatchById(matchId);
    if (!match) {
      throw new NotFoundException("Match not found");
    }
    const coachedSide = this.getCoachedSide(match, user);
    this.hideOtherTeamsInstructions(match, coachedSide);
    // logic.md 21.4 TD5: a client that opens the match, or comes back to it, learns its speed.
    const playback: MatchPlaybackState = {
      speed: this.getPlaybackSpeed(matchId),
      canChange: getPlaybackRefusal(user?.id, this.getCoachUserIds(match)) === null,
    };

    const runtimeState = await this.readRuntimeState(matchId);
    const persistedRunId = (match.latestSnapshot as MatchSnapshot | null)?.simulationRunId;
    // logic.md 1.11 LG14: which round of which season; null for any other match.
    const league = (await this.leagueService?.getMatchContext(matchId)) ?? null;

    if (runtimeState) {
      const lineups = this.getRuntimeLineups(runtimeState);
      const latestSnapshot = toClientMatchSnapshot(runtimeState.latestSnapshot);
      const coachTeam = coachedSide === "home" ? match.homeTeam : match.awayTeam;
      // Redis is the authoritative live-simulation view. Reading every mutable
      // field from the same generation prevents a GET spanning Reset from
      // combining an old database snapshot with the new runtime run ID.
      return Object.assign(match, {
        league,
        playback,
        simulationRunId: runtimeState.simulationRunId ?? persistedRunId,
        status: runtimeState.status,
        currentMinute: runtimeState.currentMinute,
        clockSeconds: runtimeState.clockSeconds,
        homeScore: runtimeState.homeScore,
        awayScore: runtimeState.awayScore,
        homeLineup: toClientMatchLineup(lineups.homeLineup as Record<string, unknown>[]),
        awayLineup: toClientMatchLineup(lineups.awayLineup as Record<string, unknown>[]),
        // Only the latest frame is kept; the web client reads latestSnapshot.
        timeline: latestSnapshot ? [latestSnapshot] : [],
        latestSnapshot,
        instructions: coachedSide ? this.getSideInstructions(runtimeState, coachedSide) : {},
        // The replay log holds both coaches' commands and the kick-off lineups
        // with their orders; no client reads it.
        replayLog: undefined,
        // logic.md 7.9 TH6 / TH7: the benches go out trimmed, never as stored
        // (a bench player carries his card data and his coach's orders).
        homeBench: undefined,
        awayBench: undefined,
        substitutions: toClientSubstitutions(this.getRuntimeLineups(runtimeState).substitutions),
        pendingSubstitutions: coachedSide
          ? getPendingSubstitutions(runtimeState.commandQueue, coachedSide)
          : [],
        // logic.md 7.10 YD6: his own side only; the same as the last `match:coach`.
        coach: coachedSide
          ? this.readCoachReport(runtimeState, coachedSide, coachTeam?.formation ?? null)
          : null,
      });
    }

    const storedLineup = coachedSide === "home" ? match.homeLineup : match.awayLineup;
    const instructions = coachedSide
      ? readLineupInstructions(storedLineup as unknown as MatchRenderPlayer[])
      : {};
    // A stored match sends its lineups whole: only the coach's orders come off.
    return withoutCoachOrders(
      Object.assign(match, {
        league,
        playback,
        simulationRunId: persistedRunId,
        latestSnapshot: toClientMatchSnapshot(match.latestSnapshot as MatchSnapshot | null),
        instructions,
        replayLog: undefined,
        homeBench: undefined,
        awayBench: undefined,
        substitutions: toClientSubstitutions(
          (match.latestSnapshot as MatchSnapshot | null)?.substitutions,
        ),
        pendingSubstitutions: [],
      }),
    );
  }

  /** The side of the match this user coaches, if any. */
  private getCoachedSide(
    match: Pick<MatchEntity, "homeTeam" | "awayTeam">,
    user?: AuthUser | null,
  ): MatchCommandSide | null {
    if (!user) return null;
    const coaches = (team?: TeamEntity | null) =>
      Boolean(team) && String(team.userId ?? "") === String(user.id);
    return coaches(match.homeTeam) ? "home" : coaches(match.awayTeam) ? "away" : null;
  }

  /** logic.md 7.8 IA: a coach never reads the stored instructions of a team that is not his. */
  private hideOtherTeamsInstructions(match: MatchEntity, coachedSide: MatchCommandSide | null) {
    if (match.homeTeam && coachedSide !== "home") {
      match.homeTeam = Object.assign(new TeamEntity(), match.homeTeam, {
        playerInstructions: undefined,
      });
    }
    if (match.awayTeam && coachedSide !== "away") {
      match.awayTeam = Object.assign(new TeamEntity(), match.awayTeam, {
        playerInstructions: undefined,
      });
    }
  }

  /**
   * logic.md 7.8 IA: one side's instructions as its coach reads them: what its
   * players on the pitch carry now (the engine keeps them frame to frame).
   */
  private getSideInstructions(
    state: MatchRuntimeState,
    side: MatchCommandSide,
  ): Record<string, ResolvedPlayerInstructions> {
    const lineups = this.getRuntimeLineups(state);
    return readLineupInstructions(side === "home" ? lineups.homeLineup : lineups.awayLineup);
  }

  async getNextTick(matchId: number, options: MatchTickOptions = {}) {
    const shouldEmitSocket = options.emitSocket ?? true;
    const runtimeState = await this.readRuntimeState(matchId);

    if (!runtimeState) {
      throw new NotFoundException(
        "Match runtime cache not found. Start the match before requesting ticks.",
      );
    }

    if (runtimeState.status !== EMatchStatus.IN_PROGRESS) {
      throw new BadRequestException("Match is not in progress");
    }

    const simulationRunId = runtimeState.simulationRunId ?? this.createSimulationRunId(matchId);
    // plan.md 2.1: queued coach commands that are due take effect in this frame.
    const { queue: dueQueue, commands: dueCommands } = takeDueMatchCommands(
      runtimeState.commandQueue,
      runtimeState.latestSnapshot,
      getNextFrameId(runtimeState.latestSnapshot),
    );
    // logic.md 7.9 TN9: a command is checked again when it is applied. One that
    // no longer fits the match changes nothing, is not logged, and its coach is told.
    const appliedCommands: MatchCommand[] = [];
    const droppedCommands: DroppedMatchCommand[] = [];
    let lineups: MatchLineups = this.getRuntimeLineups(runtimeState);
    for (const command of dueCommands) {
      const result = applyMatchCommandWithResult(lineups, command);
      if (result.rejection) {
        droppedCommands.push({ command, rejection: result.rejection });
        continue;
      }
      lineups = result.lineups;
      appliedCommands.push(command);
    }
    const nextTick = generateNextMatchTick({
      previousTicks: buildEngineHistory(runtimeState.history, runtimeState.latestSnapshot),
      homeLineup: lineups.homeLineup,
      awayLineup: lineups.awayLineup,
      homeTeamId: runtimeState.homeTeamId ?? null,
      simulationSeed: runtimeState.simulationSeed,
      substitutions: lineups.substitutions ?? null,
      coachOrders: lineups.coachOrders ?? null,
      assuredWin: runtimeState.assuredWin ?? null,
    });

    if (!nextTick) {
      throw new BadRequestException("No more debug ticks to generate");
    }

    nextTick.snapshot.simulationRunId = simulationRunId;
    const isFinished = nextTick.snapshot.highlight?.event === EMatchEvent.MATCH_END;
    // logic.md 7.9 TC10: a substitution still waiting at the final whistle is dropped.
    const expired = isFinished
      ? dueQueue.pending.filter((queued) => queued.type === "substitution")
      : [];
    expired.forEach((queued) =>
      droppedCommands.push({
        command: { ...queued, frameId: nextTick.snapshot.frameId } as MatchCommand,
        rejection: rejectSubstitution("match_ended"),
      }),
    );
    const commandQueue = expired.length
      ? { ...dueQueue, pending: dueQueue.pending.filter((queued) => queued.type !== "substitution") }
      : dueQueue;
    let campaignCompletion: CampaignCompletionResult | null = null;
    let leagueCompletion: LeagueCompletion | null = null;
    let playerProgress: PlayerProgressAward[] = [];
    const nextRuntimeState: MatchRuntimeState = {
      ...runtimeState,
      simulationRunId,
      status: isFinished ? EMatchStatus.FINISHED : EMatchStatus.IN_PROGRESS,
      currentMinute: nextTick.snapshot.minute,
      clockSeconds: nextTick.snapshot.second,
      homeScore: nextTick.snapshot.homeScore,
      awayScore: nextTick.snapshot.awayScore,
      // The next frame starts from this snapshot's players.
      homeLineup: null,
      awayLineup: null,
      latestSnapshot: nextTick.snapshot,
      history: appendMatchHistory(runtimeState.history, nextTick.snapshot),
      commandQueue,
      // logic.md 7.9 TH1: from here on the snapshot carries the substitution state.
      substitutions: null,
      coachView: advanceCoachView(runtimeState.coachView, {
        snapshot: nextTick.snapshot,
        commands: appliedCommands,
        before: this.getRuntimeLineups(runtimeState),
        after: lineups,
      }),
    };
    const coaches = runtimeState.coaches ?? (await this.readMatchCoaches(runtimeState));
    if (coaches) nextRuntimeState.coaches = coaches;
    const coachMessages = this.getCoachMessages(runtimeState, nextRuntimeState);

    // Applied commands join the replay log (Redis, and the database as before).
    // null: a run resumed mid-match, which cannot be replayed.
    let replayLog: MatchReplayLog | null | undefined;
    if (appliedCommands.length) {
      const recorded = await this.redisService.getJson<MatchReplayLog>(
        this.getMatchReplayKey(matchId),
      );
      replayLog = Array.isArray(recorded?.commands)
        ? { ...recorded, commands: [...recorded.commands, ...appliedCommands] }
        : null;
    }

    await Promise.all([
      this.redisService.setJson(
        this.getMatchRuntimeKey(matchId),
        nextRuntimeState,
        isFinished ? FINISHED_MATCH_CACHE_SECONDS : undefined,
      ),
      replayLog ? this.redisService.setJson(this.getMatchReplayKey(matchId), replayLog) : null,
      appliedCommands.length && !isFinished
        ? this.repository.update(matchId, { replayLog: replayLog ?? null })
        : null,
    ]);

    if (isFinished) {
      await this.repository.update(matchId, {
        currentMinute: nextTick.snapshot.minute,
        clockSeconds: nextTick.snapshot.second,
        latestSnapshot: toStoredMatchSnapshot(nextTick.snapshot),
        homeLineup: nextTick.snapshot.homePlayers,
        awayLineup: nextTick.snapshot.awayPlayers,
        homeScore: nextTick.snapshot.homeScore,
        awayScore: nextTick.snapshot.awayScore,
        status: EMatchStatus.FINISHED,
        endedAt: new Date(),
        replayLog:
          replayLog !== undefined
            ? replayLog
            : await this.redisService.getJson<MatchReplayLog>(this.getMatchReplayKey(matchId)),
      });
      // logic.md 22.2 TK7: the database has it now.
      await this.redisService.del(this.getMatchReplayKey(matchId));

      campaignCompletion = await this.completeCampaignProgress(matchId);
      // logic.md 1.11 LG5: the round ends with the user's match. A failure is
      // made good when the league is read again.
      try {
        leagueCompletion = campaignCompletion
          ? null
          : ((await this.leagueService?.settleMatch(matchId)) ?? null);
      } catch (error) {
        console.error(`League round of match ${matchId} was not written`, error);
      }
      // logic.md 5.8: EXP must never stop a match from finishing.
      try {
        playerProgress = await this.awardPlayerExp(matchId, simulationRunId, nextTick.snapshot);
      } catch (error) {
        console.error(`Player EXP award failed for match ${matchId}`, error);
      }
      nextTick.event.payload = {
        ...nextTick.event.payload,
        campaignCompletion,
        leagueCompletion,
        playerProgress,
      };
    }

    if (shouldEmitSocket) {
      this.emitTickResult(
        matchId,
        nextTick.snapshot,
        isFinished,
        { campaignCompletion, leagueCompletion, playerProgress, coachMessages },
        appliedCommands,
      );
      await this.emitDroppedCommands(matchId, runtimeState, droppedCommands);
    }

    return {
      ...nextTick,
      campaignCompletion,
      leagueCompletion,
      playerProgress,
      appliedCommands,
      droppedCommands,
      coachMessages,
    };
  }

  /** logic.md 7.10 YD5: null when the teams cannot be read now; the next frame tries again. */
  private async readMatchCoaches(
    state: MatchRuntimeState,
  ): Promise<Record<MatchCommandSide, MatchSideCoach> | null> {
    try {
      const [home, away] = await Promise.all(
        [state.homeTeamId, state.awayTeamId].map(async (teamId) => {
          const team = teamId ? await this.repository.findTeamById(Number(teamId)) : null;
          return {
            userId: team?.userId ? Number(team.userId) : null,
            formation: team?.formation ? Number(team.formation) : null,
          };
        }),
      );
      return { home, away };
    } catch (error) {
      console.error(`Coaches of match ${state.matchId} were not read`, error);
      return null;
    }
  }

  /** logic.md 7.10 YD5: what the coach of one side knows about it now. */
  private readCoachReport(
    state: MatchRuntimeState,
    side: MatchCommandSide,
    formation: number | null = null,
  ): CoachSideReport {
    return readCoachReport({
      view: state.coachView,
      side,
      coachOrders: state.latestSnapshot?.coachOrders,
      startFormation: state.coaches?.[side]?.formation ?? formation,
      shoutReadyFrame: getShoutReadyFrame(
        state.commandQueue,
        side,
        getNextFrameId(state.latestSnapshot),
      ),
    });
  }

  /** YD5: one message per coach whose picture changed with this frame. */
  private getCoachMessages(before: MatchRuntimeState, after: MatchRuntimeState): CoachMessage[] {
    return (["home", "away"] as const).flatMap((side) => {
      const userId = after.coaches?.[side]?.userId;
      if (!userId) return [];
      const report = this.readCoachReport(after, side);
      const isNew =
        !before.coachView ||
        !before.coaches ||
        JSON.stringify(this.readCoachReport(before, side)) !== JSON.stringify(report);
      return isNew ? [{ userId, report }] : [];
    });
  }

  /**
   * logic.md 7.9 LA7: tells the coach of each dropped command why (room
   * user:<id>, like a refusal at acceptance). Never stops a tick.
   */
  private async emitDroppedCommands(
    matchId: number,
    state: MatchRuntimeState,
    dropped: readonly DroppedMatchCommand[],
  ) {
    for (const { command, rejection } of dropped) {
      try {
        const teamId = command.side === "home" ? state.homeTeamId : state.awayTeamId;
        const team = teamId ? await this.repository.findTeamById(Number(teamId)) : null;
        if (!team?.userId) continue;
        this.socketService.emitToRoom({
          roomId: `${ESocketChannel.USER}${String(team.userId)}`,
          event: ESocketEvent.MATCH_COMMAND_REJECTED,
          data: {
            matchId: Number(matchId),
            type: command.type,
            commandId: command.id ?? null,
            ...rejection,
          },
        });
      } catch (error) {
        console.error(`Dropped command notice failed for match ${matchId}`, error);
      }
    }
  }

  /**
   * logic.md 5.8: EXP for the players of the user teams (never BOT teams), once
   * per finished run; levels them up and stores the stat growth on the owned
   * copies. What each did in the match joins his totals with it (22.2 TK6).
   * A run already awarded returns the stored awards.
   */
  private async awardPlayerExp(
    matchId: number,
    runId: string,
    snapshot: MatchSnapshot,
  ): Promise<PlayerProgressAward[]> {
    const match = await this.repository.findMatchById(matchId);
    if (!match) return [];
    const existing = await this.repository.findExpAwards(matchId, runId);
    if (existing.length) return this.describeExpAwards(existing);

    // logic.md 22.2 TK1: everybody who was on the pitch, with what he did.
    const tallies = snapshot.matchStats?.players ?? {};
    const sides = [
      {
        team: match.homeTeam ?? (await this.repository.findTeamById(Number(match.homeTeamId))),
        onPitch: snapshot.homePlayers ?? [],
        substitutions: snapshot.substitutions?.home ?? null,
        scored: Number(snapshot.homeScore ?? 0),
        conceded: Number(snapshot.awayScore ?? 0),
      },
      {
        team: match.awayTeam ?? (await this.repository.findTeamById(Number(match.awayTeamId))),
        onPitch: snapshot.awayPlayers ?? [],
        substitutions: snapshot.substitutions?.away ?? null,
        scored: Number(snapshot.awayScore ?? 0),
        conceded: Number(snapshot.homeScore ?? 0),
      },
    ];
    // logic.md 7.9 NR3: minutes on the pitch, read for those who came on or went off.
    const minutesPlayed = getMinutesPlayed(snapshot);
    const awards: Array<Omit<PlayerProgressAward, "name"> & { runId: string }> = [];
    const updates: Parameters<MatchRepository["saveExpAwards"]>[1] = [];

    for (const { team, onPitch, substitutions, scored, conceded } of sides) {
      if (!team?.userId || Number(team.type) === ETeamType.BOT) continue;
      const squad = await this.repository.getUserPlayersByUserId(Number(team.userId));
      const templates = new Map(
        (await this.repository.getPlayersByIds(squad.map((item) => item.playerId))).map((item) => [
          item.id,
          item,
        ]),
      );
      // Played: on the pitch at the end, or at any time before (a player sent off).
      const played = new Set(onPitch.map((player) => Number(player.userPlayerId)));
      squad.forEach((owned) => {
        if (tallies[owned.id]) played.add(owned.id);
      });
      // logic.md 7.9 NR5: a player who was substituted off played too; he and
      // the one who came on earn the appearance by the minute.
      (substitutions?.off ?? []).forEach((player) => played.add(Number(player.userPlayerId)));
      const partMatch = new Set(
        (substitutions?.made ?? []).flatMap((record) => [record.offId, record.onId]),
      );
      const result = scored > conceded ? "win" : scored === conceded ? "draw" : "loss";
      // logic.md 22.2 TK8: the bench of this match, those who never came on.
      const benched = new Set((substitutions?.bench ?? []).map((player) => Number(player.userPlayerId)));
      // logic.md 6.5 S5: a second version of a footballer who played (or sat on the
      // bench) waits outside the squad and earns nothing.
      const matchday = partitionSquadByIdentity(
        squad.flatMap((owned) => {
          const template = templates.get(owned.playerId);
          return template
            ? [
                {
                  id: owned.id,
                  identityKey: resolveIdentityKey(template),
                  rating: computeOvr(
                    getOwnedBaseStats(template, owned),
                    getOwnedPrimaryPosition(template, owned),
                  ),
                },
              ]
            : [];
        }),
        [
          ...squad.filter((owned) => played.has(owned.id)),
          ...squad.filter((owned) => benched.has(owned.id) && !played.has(owned.id)),
        ].map((owned) => owned.id),
      );
      const inSquad = new Set([...matchday.starters, ...matchday.bench]);

      for (const owned of squad) {
        const template = templates.get(owned.playerId);
        if (!template) continue;
        if (!inSquad.has(owned.id) && !played.has(owned.id)) continue;
        const position = getOwnedPrimaryPosition(template, owned);
        const tally = tallies[owned.id] ?? createPlayerTally();
        const gained = computeMatchExp({
          played: played.has(owned.id),
          result,
          goals: tally.goals,
          assists: tally.assists,
          saves: tally.saves,
          cleanSheet: conceded === 0,
          position,
          seed: hashProgressSeed(`${matchId}:${runId}:${owned.id}`),
          ...(partMatch.has(owned.id)
            ? { minutesPlayed: minutesPlayed.get(owned.id) ?? 0 }
            : {}),
        });
        // logic.md 5.9 SH4: the same level-up path as the training cards.
        const gain = applyExpGain({
          exp: owned.exp,
          level: owned.level,
          base: getOwnedBaseStats(template, owned),
          position,
          amount: gained,
        });
        awards.push({
          runId,
          userPlayerId: owned.id,
          teamId: Number(team.id),
          expGained: gain.expGained,
          totalExp: gain.totalExp,
          levelBefore: gain.levelBefore,
          levelAfter: gain.levelAfter,
          statGains: null,
          pointsGained: gain.pointsGained,
        });
        updates.push({
          id: owned.id,
          exp: gain.totalExp,
          level: gain.levelAfter,
          totals: {
            // The youth team earns EXP (6.7 SG7) but was not in the match.
            matches: played.has(owned.id) || benched.has(owned.id) ? 1 : 0,
            goals: tally.goals,
            assists: tally.assists,
            passes: tally.passes,
            passesCompleted: tally.passesCompleted,
            dribbles: tally.dribbles,
          },
        });
      }
    }

    const saved = await this.repository.saveExpAwards(
      awards.map((award) => ({
        matchId,
        runId: award.runId,
        userPlayerId: award.userPlayerId,
        teamId: award.teamId,
        expGained: award.expGained,
        levelBefore: award.levelBefore,
        levelAfter: award.levelAfter,
        statGains: award.statGains,
      })),
      updates,
    );
    // Another request finished the same run first: show what it awarded.
    return this.describeExpAwards(saved ? null : await this.repository.findExpAwards(matchId, runId), awards);
  }

  private async describeExpAwards(
    stored: Array<{
      userPlayerId: number;
      teamId: number;
      expGained: number;
      levelBefore: number;
      levelAfter: number;
      statGains: Partial<Record<string, number>> | null;
    }> | null,
    fresh: Array<Omit<PlayerProgressAward, "name"> & { totalExp?: number }> = [],
  ): Promise<PlayerProgressAward[]> {
    const rows = stored ?? fresh;
    if (!rows.length) return [];
    const ownedById = new Map<number, UserPlayerEntity>();
    const userIds = new Set<number>();
    for (const row of rows) {
      const team = await this.repository.findTeamById(Number(row.teamId));
      if (team?.userId) userIds.add(Number(team.userId));
    }
    for (const userId of userIds) {
      (await this.repository.getUserPlayersByUserId(userId)).forEach((item) => ownedById.set(item.id, item));
    }
    const templates = new Map(
      (await this.repository.getPlayersByIds([...ownedById.values()].map((item) => item.playerId))).map(
        (item) => [item.id, item],
      ),
    );
    return rows.map((row) => {
      const owned = ownedById.get(Number(row.userPlayerId));
      const template = owned ? templates.get(owned.playerId) : undefined;
      const owner = owned && template && !row.statGains ? getGrowthOwner(template, owned) : null;
      return {
        userPlayerId: Number(row.userPlayerId),
        teamId: Number(row.teamId),
        name: template?.name ?? `#${row.userPlayerId}`,
        expGained: Number(row.expGained),
        totalExp: Number((row as { totalExp?: number }).totalExp ?? owned?.exp ?? 0),
        levelBefore: Number(row.levelBefore),
        levelAfter: Number(row.levelAfter),
        statGains: (row.statGains as Record<string, number> | null) ?? null,
        pointsGained: owner
          ? getEarnedStatPoints(owner, Number(row.levelAfter)) - getEarnedStatPoints(owner, Number(row.levelBefore))
          : 0,
      };
    });
  }

  /**
   * plan.md 2.1: the one entry for coach commands (HTTP and socket). The
   * command is checked and queued now; it takes effect when it is due (the
   * next tick for most types), where it is stamped with that frame and written
   * to the replay log. Refusals reach the coach with a reason.
   */
  async submitCommand(
    matchId: number,
    user: AuthUser,
    input: MatchCommandInput,
  ): Promise<MatchCommandReceipt> {
    const reject = (rejection: MatchCommandRejection) =>
      this.rejectCommand(matchId, user, input?.type, rejection);

    const match = await this.repository.findMatchById(matchId);
    if (!match) {
      throw reject({ reason: "match_not_found", message: "Match not found" });
    }
    if (match.status !== EMatchStatus.IN_PROGRESS) {
      throw reject({ reason: "not_in_progress", message: "Match is not in progress" });
    }
    const ownedTeam = [match.homeTeam, match.awayTeam].find(
      (team) => team && String(team.userId ?? "") === String(user.id),
    );
    if (!ownedTeam) {
      throw reject({ reason: "not_your_match", message: "You do not own a team in this match" });
    }
    const type = input?.type;
    if (!isMatchCommandType(type)) {
      throw reject({ reason: "unsupported_type", message: `Unsupported command type: ${String(type)}` });
    }
    const normalized = this.normalizeCommand(type, input.payload, ownedTeam);
    if ("message" in normalized) {
      throw reject({ reason: "invalid_payload", message: normalized.message });
    }
    const side: MatchCommandSide =
      Number(ownedTeam.id) === Number(match.homeTeamId) ? "home" : "away";

    let receipt: MatchCommandReceipt;
    await this.acquireMatchRuntimeLock(matchId);
    try {
      const runtimeState = await this.readRuntimeState(matchId);
      if (!runtimeState || runtimeState.status !== EMatchStatus.IN_PROGRESS) {
        throw reject({
          reason: "not_in_progress",
          message: runtimeState ? "Match is not in progress" : "Match runtime cache not found",
        });
      }

      const command = this.withStartFormation(normalized.command, side, runtimeState);
      const refusal = this.checkCommandAgainstMatch(command, side, runtimeState);
      if (refusal) {
        throw reject(refusal);
      }

      const result = enqueueMatchCommand(
        runtimeState.commandQueue,
        { ...command, id: randomUUID(), side },
        getNextFrameId(runtimeState.latestSnapshot),
      );
      if (result.ok === false) {
        throw reject(result.rejection);
      }

      await Promise.all([
        this.redisService.setJson(this.getMatchRuntimeKey(matchId), {
          ...runtimeState,
          commandQueue: result.queue,
        }),
        this.persistAcceptedCommand(Number(ownedTeam.id), result.queued),
      ]);

      receipt = {
        matchId: Number(matchId),
        commandId: result.queued.id,
        type,
        side,
        teamId: Number(ownedTeam.id),
        applyAt: getMatchCommandApplyAt(type),
        acceptedFrameId: result.queued.acceptedFrameId,
        payload: result.queued.payload,
        ...(result.replacedIds?.length ? { replacedCommandIds: result.replacedIds } : {}),
      };
    } finally {
      this.markAutoTickSettled(matchId);
    }

    this.socketService.emitToRoom({
      roomId: `${ESocketChannel.USER}${String(user.id)}`,
      event: ESocketEvent.MATCH_COMMAND_ACCEPTED,
      data: receipt,
    });
    return receipt;
  }

  /**
   * POST /matches/:id/substitutions: a `substitution` command (logic.md 7.9
   * LA). Body `{ offUserPlayerId, onUserPlayerId }`, or `{ assistant }`.
   */
  async submitSubstitution(matchId: number, user: AuthUser, input: unknown) {
    return this.submitCommand(matchId, user, { type: "substitution", payload: input });
  }

  /**
   * DELETE /matches/:id/commands/:commandId (logic.md 7.9 TN7 / LA3): takes a
   * substitution that is still waiting for a stoppage out of the queue. One
   * that was applied cannot be undone: `command_not_found`.
   */
  async cancelCommand(matchId: number, user: AuthUser, commandId: string) {
    const reject = (rejection: MatchCommandRejection) =>
      this.rejectCommand(matchId, user, "substitution", rejection);

    const match = await this.repository.findMatchById(matchId);
    if (!match) {
      throw reject({ reason: "match_not_found", message: "Match not found" });
    }
    const ownedTeam = [match.homeTeam, match.awayTeam].find(
      (team) => team && String(team.userId ?? "") === String(user.id),
    );
    if (!ownedTeam) {
      throw reject({ reason: "not_your_match", message: "You do not own a team in this match" });
    }
    const side: MatchCommandSide =
      Number(ownedTeam.id) === Number(match.homeTeamId) ? "home" : "away";

    await this.acquireMatchRuntimeLock(matchId);
    try {
      const runtimeState = await this.readRuntimeState(matchId);
      if (!runtimeState || runtimeState.status !== EMatchStatus.IN_PROGRESS) {
        throw reject({
          reason: "not_in_progress",
          message: runtimeState ? "Match is not in progress" : "Match runtime cache not found",
        });
      }
      const result = cancelSubstitutionCommand(runtimeState.commandQueue, side, String(commandId));
      if (result.ok === false) {
        throw reject(result.rejection);
      }
      await this.redisService.setJson(this.getMatchRuntimeKey(matchId), {
        ...runtimeState,
        commandQueue: result.queue,
      });
    } finally {
      this.markAutoTickSettled(matchId);
    }

    const cancelled = {
      matchId: Number(matchId),
      commandId: String(commandId),
      type: "substitution" as const,
      side,
    };
    this.socketService.emitToRoom({
      roomId: `${ESocketChannel.USER}${String(user.id)}`,
      event: ESocketEvent.MATCH_COMMAND_CANCELLED,
      data: cancelled,
    });
    return cancelled;
  }

  /** PATCH /matches/:id/tactics: a `tactics` command, answered in the old shape. */
  async updateTactics(matchId: number, user: AuthUser, input: TeamTacticsInput) {
    const receipt = await this.submitCommand(matchId, user, { type: "tactics", payload: input });
    return {
      ...receipt,
      ...receipt.payload,
    };
  }

  /**
   * PATCH /matches/:id/instructions: an `instructions` command (logic.md 7.8
   * PI9). Body `{ userPlayerId, instructions }`; only the match changes.
   */
  async updateInstructions(matchId: number, user: AuthUser, input: unknown) {
    return this.submitCommand(matchId, user, { type: "instructions", payload: input });
  }

  /** The command in engine form, or the reason its payload cannot be used. */
  private normalizeCommand(
    type: MatchCommandType,
    payload: unknown,
    ownedTeam: TeamEntity,
  ): { command: MatchCommandBody } | { message: string } {
    const isObject = Boolean(payload) && typeof payload === "object" && !Array.isArray(payload);
    switch (type) {
      case "tactics":
        return isObject
          ? {
              command: {
                type,
                payload: normalizeTeamTactics(payload as TeamTacticsInput, ownedTeam),
              },
            }
          : { message: `Invalid ${type} command payload` };
      case "instructions": {
        // logic.md 7.8 PI10: refused with the reason, never fixed silently.
        if (!isObject) return { message: MATCH_INSTRUCTION_MESSAGES.malformed };
        const body = payload as Record<string, unknown>;
        const userPlayerId = Number(body.userPlayerId);
        if (!Number.isInteger(userPlayerId) || userPlayerId <= 0) {
          return { message: MATCH_INSTRUCTION_MESSAGES.missingPlayer };
        }
        if (body.instructions === undefined) {
          return { message: MATCH_INSTRUCTION_MESSAGES.missingInstructions };
        }
        const checked = validatePlayerInstructions(body.instructions);
        if (checked.ok === false) return { message: checked.message };
        return { command: { type, payload: { userPlayerId, instructions: checked.instructions } } };
      }
      case "substitution": {
        const order = normalizeSubstitutionOrder(payload);
        return order
          ? { command: { type, payload: order } }
          : { message: MATCH_SUBSTITUTION_MESSAGES.malformed };
      }
      case "formation": {
        // logic.md 7.10 DO1: "4-4-2" (or its ETeamFormation number).
        const formation = isObject
          ? readFormation((payload as Record<string, unknown>).formation)
          : null;
        return formation
          ? { command: { type, payload: { formation, startFormation: ownedTeam.formation ?? null } } }
          : { message: MATCH_COACH_MESSAGES.malformedFormation };
      }
      case "shout": {
        const shout = isObject ? (payload as Record<string, unknown>).shout : null;
        return isMatchShoutKind(shout)
          ? { command: { type, payload: { shout } } }
          : { message: MATCH_COACH_MESSAGES.malformedShout };
      }
      default:
        return { message: `Invalid ${String(type)} command payload` };
    }
  }

  /**
   * logic.md 7.10 DO4: the formation the side kicked off in, as this match
   * remembers it (the saved one may have been changed since).
   */
  private withStartFormation(
    command: MatchCommandBody,
    side: MatchCommandSide,
    state: MatchRuntimeState,
  ): MatchCommandBody {
    const startFormation = state.coaches?.[side]?.formation;
    return command.type === "formation" && startFormation
      ? { ...command, payload: { ...command.payload, startFormation } }
      : command;
  }

  /**
   * What only the running match can tell about a command: the reason to refuse
   * it, or null. logic.md 7.8 PI9 / PI10: an `instructions` command needs its
   * player on the pitch for that side, and the side's orders with his new ones
   * must keep the team limits (4 man orders, 2 markers per target).
   */
  private checkCommandAgainstMatch(
    command: MatchCommandBody,
    side: MatchCommandSide,
    state: MatchRuntimeState,
  ): MatchCommandRejection | null {
    if (command.type === "substitution") {
      // logic.md 7.9 TN9: who may go off and come on, the five substitutions
      // (queued ones counted) and the stoppages, with the reason when refused.
      return checkSubstitutionCommand({
        queue: state.commandQueue,
        lineups: this.getRuntimeLineups(state),
        latestSnapshot: state.latestSnapshot,
        side,
        payload: command.payload,
      });
    }
    if (command.type === "formation") {
      const current =
        state.latestSnapshot?.coachOrders?.[side]?.formation?.formation ??
        command.payload.startFormation;
      return Number(current) === command.payload.formation
        ? { reason: "invalid_payload", message: MATCH_COACH_MESSAGES.sameFormation }
        : null;
    }
    if (command.type !== "instructions") return null;
    const invalid = (message: string): MatchCommandRejection => ({
      reason: "invalid_payload",
      message,
    });
    const lineups = this.getRuntimeLineups(state);
    const onPitch = (side === "home" ? lineups.homeLineup : lineups.awayLineup).filter(
      (item) => item.card !== "red",
    );
    const player = onPitch.find(
      (item) => Number(item.userPlayerId) === command.payload.userPlayerId,
    );
    if (!player) return invalid(MATCH_INSTRUCTION_MESSAGES.notOnPitch);

    const current = this.getSideInstructions(state, side);
    const orders: TeamPlayerInstructions = {};
    for (const mate of onPitch) {
      if (mate === player) continue;
      const { markTargetId: _resolved, ...own } = current[String(mate.userPlayerId)] ?? {};
      if (Object.keys(own).length) orders[String(mate.userPlayerId)] = own;
    }
    const active = getActiveInstructions(command.payload.instructions, player.role);
    if (active) orders[String(player.userPlayerId)] = active;
    const checked = validateTeamInstructions(orders, {
      startingUserPlayerIds: onPitch.map((item) => item.userPlayerId),
    });
    return checked.ok === false ? invalid(checked.message) : null;
  }

  /** Side effects of an accepted command outside the match (none for most types). */
  private async persistAcceptedCommand(teamId: number, command: QueuedMatchCommand) {
    if (command.type === "tactics") {
      // The team keeps the tactics for its next matches too.
      await this.repository.updateTeamTactics(teamId, {
        ...command.payload,
        ...getLegacyTacticRatios(command.payload),
      });
    }
  }

  /** Tells the coach why a command was refused and returns the HTTP error. */
  private rejectCommand(
    matchId: number,
    user: AuthUser,
    type: unknown,
    rejection: MatchCommandRejection,
  ) {
    this.socketService.emitToRoom({
      roomId: `${ESocketChannel.USER}${String(user.id)}`,
      event: ESocketEvent.MATCH_COMMAND_REJECTED,
      data: {
        matchId: Number(matchId),
        type: typeof type === "string" ? type : null,
        ...rejection,
      },
    });
    return new MatchCommandRejectedException(rejection);
  }

  /** POST /matches/:id/next-tick: one frame, never alongside an auto tick or a command. */
  async stepNextTick(matchId: number) {
    await this.acquireMatchRuntimeLock(matchId);
    try {
      return await this.getNextTick(matchId);
    } finally {
      this.markAutoTickSettled(matchId);
    }
  }

  async startAutoTick(matchId: number) {
    if (this.matchResetOperations.has(matchId)) {
      throw new BadRequestException("Match is resetting");
    }

    if (this.autoTickStopOperations.has(matchId)) {
      throw new BadRequestException("Match auto tick is stopping");
    }

    if (this.autoTickTimers.has(matchId)) {
      return { matchId: String(matchId), autoTicking: true };
    }

    const scheduleTick = (delayMs: number) => {
      const timer = setTimeout(() => {
        this.nextAutoTicks.delete(matchId);
        void runTick();
      }, delayMs);
      this.autoTickTimers.set(matchId, timer);
      this.nextAutoTicks.set(matchId, { dueAt: Date.now() + delayMs, schedule: scheduleTick });
    };

    const runTick = async () => {
      if (this.autoTickInFlight.has(matchId)) {
        if (this.autoTickTimers.has(matchId)) {
          scheduleTick(AUTO_TICK_INTERVAL_MS);
        }
        return;
      }

      const tickStartedAt = Date.now();
      this.autoTickInFlight.add(matchId);
      let shouldContinue = true;
      let frameMs: number = AUTO_TICK_INTERVAL_MS;
      try {
        const nextTick = await this.getNextTick(matchId, { emitSocket: false });
        const isFinished = nextTick.snapshot.highlight?.event === EMatchEvent.MATCH_END;
        frameMs = Number(nextTick.snapshot.durationMs);

        // A tick that already started must finish as one atomic unit: persist,
        // emit its snapshot, then settle. Public Stop cancels only future work
        // and waits for this block before returning.
        this.emitTickResult(
          matchId,
          nextTick.snapshot,
          isFinished,
          nextTick,
          nextTick.appliedCommands,
        );

        if (isFinished) {
          shouldContinue = false;
          this.cancelAutoTickTimer(matchId);
          this.playbackSpeeds.delete(Number(matchId));
        }
      } catch (error) {
        shouldContinue = false;
        this.cancelAutoTickTimer(matchId);
        console.error(`Auto tick stopped for match ${matchId}`, error);
      } finally {
        this.markAutoTickSettled(matchId);
        if (shouldContinue && this.autoTickTimers.has(matchId)) {
          // The speed of now: it may have changed while the tick was computed (21.4 TD4).
          const nextDelayMs = getFrameRealMs(
            frameMs,
            this.getPlaybackSpeed(matchId),
            AUTO_TICK_INTERVAL_MS,
          );
          const tickProcessingMs = Date.now() - tickStartedAt;
          scheduleTick(Math.max(0, nextDelayMs - tickProcessingMs));
        }
      }
    };

    scheduleTick(0);

    return { matchId: String(matchId), autoTicking: true };
  }

  async stopAutoTick(matchId: number) {
    const pendingStop = this.autoTickStopOperations.get(matchId);
    if (pendingStop) {
      await pendingStop;
      return { matchId: String(matchId), autoTicking: false };
    }

    const stopOperation = (async () => {
      this.cancelAutoTickTimer(matchId);
      await this.waitForAutoTickToSettle(matchId);
      this.cancelAutoTickTimer(matchId);
    })();
    this.autoTickStopOperations.set(matchId, stopOperation);

    try {
      await stopOperation;
    } finally {
      if (this.autoTickStopOperations.get(matchId) === stopOperation) {
        this.autoTickStopOperations.delete(matchId);
      }
    }

    return { matchId: String(matchId), autoTicking: false };
  }

  /** 21.4 TD3: who coaches the two teams. A BOT team belongs to the admin account, but nobody coaches it. */
  private getCoachUserIds(match: MatchEntity) {
    return [match.homeTeam, match.awayTeam].map((team) =>
      Number(team?.type) === ETeamType.BOT ? null : team?.userId,
    );
  }

  private getPlaybackSpeed(matchId: number | string): MatchPlaybackSpeed {
    return this.playbackSpeeds.get(Number(matchId)) ?? MATCH_PLAYBACK.defaultSpeed;
  }

  /**
   * logic.md 21.4 TD1, TD3, TD4: plays the match at x1 or x2 for everybody who watches it.
   * The frames stay the same; a paused match takes the speed when it goes on,
   * and a reset keeps it.
   */
  async setPlaybackSpeed(matchId: number, user: AuthUser, value: unknown) {
    const speed = parsePlaybackSpeed(value);
    if (speed === null) throw new BadRequestException("speed must be 1 or 2");
    const match = await this.repository.findMatchById(matchId);
    if (!match) throw new NotFoundException("Match not found");
    const refusal = getPlaybackRefusal(user?.id, this.getCoachUserIds(match));
    if (refusal) {
      throw new ForbiddenException(
        refusal === "not_your_match"
          ? "You do not own a team in this match"
          : "Another coach is in this match",
      );
    }
    const isFinished = match.status === EMatchStatus.FINISHED;
    if (isFinished) throw new BadRequestException("Match is not in progress");

    const previous = this.getPlaybackSpeed(matchId);
    if (speed !== previous) {
      if (speed === MATCH_PLAYBACK.defaultSpeed) this.playbackSpeeds.delete(Number(matchId));
      else this.playbackSpeeds.set(Number(matchId), speed);
      const next = this.nextAutoTicks.get(matchId);
      if (next) {
        clearTimeout(this.autoTickTimers.get(matchId));
        next.schedule(rescaleRemainingMs(next.dueAt - Date.now(), previous, speed));
      }
    }
    const playback = { matchId: String(matchId), speed };
    this.socketService.emitToRoom({
      roomId: `${ESocketChannel.MATCH}${String(matchId)}`,
      event: ESocketEvent.MATCH_PLAYBACK,
      data: playback,
    });
    return playback;
  }

  private cancelAutoTickTimer(matchId: number) {
    this.nextAutoTicks.delete(matchId);
    const timer = this.autoTickTimers.get(matchId);
    if (timer) {
      clearTimeout(timer);
      this.autoTickTimers.delete(matchId);
    }
  }

  async resetMatch(matchId: number): Promise<MatchEntity> {
    const pendingReset = this.matchResetOperations.get(matchId);
    if (pendingReset) {
      return pendingReset;
    }

    const resetOperation = this.performMatchReset(matchId);
    this.matchResetOperations.set(matchId, resetOperation);

    try {
      return await resetOperation;
    } finally {
      if (this.matchResetOperations.get(matchId) === resetOperation) {
        this.matchResetOperations.delete(matchId);
      }
    }
  }

  private async performMatchReset(matchId: number): Promise<MatchEntity> {
    const match = await this.repository.findMatchById(matchId);
    if (!match) {
      throw new NotFoundException("Match not found");
    }
    // logic.md 1.11 LG6: a league match is played once.
    if (await this.leagueService?.getMatchContext(matchId)) {
      throw new BadRequestException("Trận đấu giải không thể đá lại");
    }

    await this.stopAutoTick(matchId);
    await this.deleteRuntimeState(matchId);

    const [homeTeam, awayTeam] = await Promise.all([
      this.repository.findTeamById(Number(match.homeTeamId)),
      this.repository.findTeamById(Number(match.awayTeamId)),
    ]);

    if (!homeTeam || !awayTeam) {
      throw new BadRequestException("Match is missing team data");
    }

    const lineups = await this.buildKickoffLineups(homeTeam, awayTeam);
    await this.repository.resetMatchProgress(matchId, {
      homeLineup: lineups.homeLineup,
      awayLineup: lineups.awayLineup,
      homeBench: lineups.homeBench,
      awayBench: lineups.awayBench,
    });
    const resetMatch = await this.repository.findMatchById(matchId);
    if (!resetMatch) {
      throw new NotFoundException("Match not found");
    }

    const simulationRunId = this.createSimulationRunId(matchId);
    await this.cacheMatchRuntimeState(resetMatch, {
      simulationSeed: this.createSimulationSeed(matchId),
      simulationRunId,
    });
    this.hideOtherTeamsInstructions(resetMatch, null);
    // logic.md 7.9 TH6: the stored benches never go out as they are.
    return Object.assign(resetMatch, {
      simulationRunId,
      homeBench: undefined,
      awayBench: undefined,
    });
  }

  async finalize(matchId: number, payload: Partial<MatchEntity>): Promise<MatchEntity> {
    await this.repository.update(matchId, payload);
    const match = await this.repository.findMatchById(matchId);
    if (!match) {
      throw new NotFoundException("Match not found");
    }
    return match;
  }

  private getMatchRuntimeKey(matchId: number) {
    return `match:${matchId}:runtime`;
  }

  /** Written at kickoff and on coach commands only, not on every tick. */
  private getMatchReplayKey(matchId: number) {
    return `match:${matchId}:replay`;
  }

  private async deleteRuntimeState(matchId: number) {
    await Promise.all([
      this.redisService.del(this.getMatchRuntimeKey(matchId)),
      this.redisService.del(this.getMatchReplayKey(matchId)),
    ]);
  }

  /** Reads the runtime cache, upgrading a legacy full-timeline cache in memory. */
  private async readRuntimeState(matchId: number): Promise<MatchRuntimeState | null> {
    const state = await this.redisService.getJson<MatchRuntimeState>(
      this.getMatchRuntimeKey(matchId),
    );
    if (!state) return null;
    if (Array.isArray(state.history)) return state;

    const timeline = (state.timeline ?? [])
      .filter(Boolean)
      .sort((left, right) => left.frameId - right.frameId);
    const { timeline: _legacyTimeline, ...rest } = state;
    return {
      ...rest,
      latestSnapshot: timeline.at(-1) ?? state.latestSnapshot ?? null,
      history: timeline.reduce<MatchHistoryFrame[]>(
        (history, snapshot) => appendMatchHistory(history, snapshot),
        [],
      ),
    };
  }

  private hasRuntimeStarted(state: MatchRuntimeState | null) {
    return Boolean(state?.latestSnapshot || state?.history?.length);
  }

  private getRuntimeLineups(state: MatchRuntimeState): MatchLineups {
    return {
      homeLineup: (state.homeLineup ??
        state.latestSnapshot?.homePlayers ??
        []) as MatchRenderPlayer[],
      awayLineup: (state.awayLineup ??
        state.latestSnapshot?.awayPlayers ??
        []) as MatchRenderPlayer[],
      // logic.md 7.9 TH1: the latest snapshot's state; before the first frame, the kick-off one.
      substitutions: state.latestSnapshot
        ? (state.latestSnapshot.substitutions ?? null)
        : (state.substitutions ?? null),
      // logic.md 7.10: the shout and the formation change in force.
      coachOrders: state.latestSnapshot?.coachOrders ?? null,
    };
  }

  private createSimulationSeed(matchId: number) {
    return Date.now() + matchId * 1009;
  }

  private createSimulationRunId(matchId: number) {
    return `${matchId}:${randomUUID()}`;
  }

  private waitForAutoTickToSettle(matchId: number): Promise<void> {
    if (!this.autoTickInFlight.has(matchId)) return Promise.resolve();

    return new Promise((resolve) => {
      const waiters = this.autoTickSettleWaiters.get(matchId) ?? new Set<() => void>();
      waiters.add(resolve);
      this.autoTickSettleWaiters.set(matchId, waiters);
    });
  }

  private async acquireMatchRuntimeLock(matchId: number): Promise<void> {
    while (this.autoTickInFlight.has(matchId)) {
      await this.waitForAutoTickToSettle(matchId);
    }
    this.autoTickInFlight.add(matchId);
  }

  private markAutoTickSettled(matchId: number) {
    this.autoTickInFlight.delete(matchId);
    const waiters = this.autoTickSettleWaiters.get(matchId);
    this.autoTickSettleWaiters.delete(matchId);
    waiters?.forEach((resolve) => resolve());
  }

  private async cacheMatchRuntimeState(
    match: MatchEntity,
    options: { simulationSeed?: number; simulationRunId?: string } = {},
  ) {
    const simulationSeed = options.simulationSeed ?? this.createSimulationSeed(match.id);
    const timeline = ((match.timeline ?? []) as MatchSnapshot[]).filter(Boolean);
    // logic.md 7.9 GD1: a run that starts at kick-off starts with the stored benches.
    const substitutions =
      timeline.length || match.latestSnapshot ? null : await this.readKickoffSubstitutions(match);
    const assuredWin = await this.readAssuredWin(match);
    const runtimeState: MatchRuntimeState = {
      matchId: match.id,
      simulationRunId: options.simulationRunId ?? this.createSimulationRunId(match.id),
      homeTeamId: match.homeTeamId ?? null,
      awayTeamId: match.awayTeamId ?? null,
      status: match.status,
      currentMinute: Number(match.currentMinute ?? 0),
      clockSeconds: Number(match.clockSeconds ?? 0),
      homeScore: Number(match.homeScore ?? 0),
      awayScore: Number(match.awayScore ?? 0),
      homeLineup: match.homeLineup ?? [],
      awayLineup: match.awayLineup ?? [],
      latestSnapshot: timeline.at(-1) ?? (match.latestSnapshot as MatchSnapshot | null) ?? null,
      history: timeline.reduce<MatchHistoryFrame[]>(
        (history, snapshot) => appendMatchHistory(history, snapshot),
        [],
      ),
      simulationSeed,
      commandQueue: createMatchCommandQueue(),
      ...(substitutions ? { substitutions } : {}),
      ...(assuredWin ? { assuredWin } : {}),
    };
    // A replay must start at kickoff; a run resumed mid-match cannot be recorded.
    // (The database keeps latestSnapshot but not the timeline, so check both.)
    const replay =
      timeline.length || match.latestSnapshot
        ? null
        : createMatchReplayLog({
            simulationSeed,
            homeTeamId: match.homeTeamId ?? null,
            homeLineup: (match.homeLineup ?? []) as unknown as MatchRenderPlayer[],
            awayLineup: (match.awayLineup ?? []) as unknown as MatchRenderPlayer[],
            substitutions,
            assuredWin,
          });

    await Promise.all([
      this.redisService.setJson(this.getMatchRuntimeKey(match.id), runtimeState),
      replay
        ? this.redisService.setJson(this.getMatchReplayKey(match.id), replay)
        : this.redisService.del(this.getMatchReplayKey(match.id)),
    ]);
  }

  private getStoryStage(
    campaign: Pick<CampainEntity, "mode" | "chapterKey"> | null | undefined,
    campaignMatch: Pick<CampainMatchEntity, "stageKey"> | null | undefined,
  ) {
    return campaign?.mode === "story"
      ? findStoryStage(campaign.chapterKey, campaignMatch?.stageKey)
      : null;
  }

  /** logic.md 1.8 S15: the manager's side in a story stage marked `chac_thang`, else null. */
  private async readAssuredWin(match: MatchEntity): Promise<AssuredWin | null> {
    if (!match.campainId) return null;
    const campaignMatch = await this.repository.findCampaignMatchById(Number(match.campainId));
    const campaign = campaignMatch?.campain;
    const by = this.getStoryStage(campaign, campaignMatch)?.assuredWinBy;
    if (!by) return null;
    return { side: Number(match.homeTeamId) === Number(campaign?.teamId) ? "home" : "away", by };
  }

  /**
   * logic.md 1.8: what a story stage asks for before it is played. S16: the
   * player it names is in the XI. S18: the manager has spent a stat point on
   * one of his players.
   */
  private async assertStageEntry(
    stage: Pick<StoryStage, "requiredPlayer" | "requiresUpgrade"> | null,
    team: Pick<TeamEntity, "userId">,
    lineup: ReadonlyArray<{ name?: unknown }>,
  ) {
    const name = stage?.requiredPlayer;
    if (name && !lineup.some((player) => isRequiredPlayer(player, name))) {
      throw new BadRequestException(requiredPlayerMessage(name));
    }
    if (stage?.requiresUpgrade) {
      const squad = await this.repository.getUserPlayersByUserId(Number(team.userId));
      if (!squad.some((owned) => hasSpentStatPoints(owned.statGrowth))) {
        throw new BadRequestException(UPGRADE_REQUIRED_MESSAGE);
      }
    }
  }

  /**
   * logic.md 7.9 GD1 / HM1: the substitution state at kick-off from the stored
   * benches, or null when the match has none. The AI coach runs the sides
   * nobody coaches (a generated opponent, a BOT club), and only while its
   * switch is on.
   */
  private async readKickoffSubstitutions(match: MatchEntity): Promise<MatchSubstitutions | null> {
    const homeBench = (match.homeBench ?? []) as unknown as MatchBenchPlayer[];
    const awayBench = (match.awayBench ?? []) as unknown as MatchBenchPlayer[];
    if (!homeBench.length && !awayBench.length) return null;
    const isMachineCoached = async (team: TeamEntity | null | undefined, teamId: unknown) => {
      if (!SUBSTITUTION_BALANCE.ai.enabled) return false;
      const loaded = team ?? (teamId ? await this.repository.findTeamById(Number(teamId)) : null);
      return !loaded?.userId || Number(loaded.type) === ETeamType.BOT;
    };
    return createSubstitutionState({
      homeBench,
      awayBench,
      auto: {
        home: await isMachineCoached(match.homeTeam, match.homeTeamId),
        away: await isMachineCoached(match.awayTeam, match.awayTeamId),
      },
    });
  }

  private async completeCampaignProgress(
    matchId: number,
  ): Promise<CampaignCompletionResult | null> {
    const match = await this.repository.findMatchById(matchId);
    const campaignMatch = match?.campainMatch;
    const campaign = campaignMatch?.campain;

    if (!match || !campaignMatch || !campaign) {
      return null;
    }

    if (match.status !== EMatchStatus.FINISHED) {
      return null;
    }

    const completedLevel = Number(campaignMatch.level ?? 0);
    const nextLevel = completedLevel + 1;
    const currentLevel = Number(campaign.level ?? 1);
    // logic.md 1.8 S5: a story stage is cleared by its objective, the others by a win.
    const { cleared: stageCleared, checks: objectiveChecks } = await this.isCampaignStageCleared(
      match,
      campaign,
      campaignMatch,
    );
    const storyStage =
      campaign.mode === "story" ? findStoryStage(campaign.chapterKey, campaignMatch.stageKey) : null;
    const modeFields = {
      mode: campaign.mode ?? "normal",
      stageKey: campaignMatch.stageKey ?? null,
      objectiveChecks,
      // 1.8 S8: the "Thắng" text when the objective is met, "Thua" otherwise.
      stageTitle: storyStage?.title ?? null,
      storyText: storyStage ? (stageCleared ? storyStage.winText : storyStage.loseText) || null : null,
      // 1.8 S11: the same text as dialogue steps ({doi_nha} is filled by the web).
      storySteps: storyStage ? (stageCleared ? storyStage.winSteps : storyStage.loseSteps) : null,
      bonusGranted: 0,
      itemGranted: null as string | null,
      playerGranted: null as StoryPlayerGrant | null,
    };

    if (!stageCleared) {
      return {
        stageCleared: false,
        completedLevel,
        unlockedLevel: null,
        nextStageUnlocked: false,
        campaignCompleted: false,
        rewardGranted: 0,
        ...modeFields,
      };
    }

    if (nextLevel <= currentLevel) {
      const nextStage = await this.repository.findCampaignMatchByLevel(
        Number(campaign.id),
        nextLevel,
      );
      return {
        stageCleared: true,
        completedLevel,
        unlockedLevel: nextStage ? nextLevel : null,
        nextStageUnlocked: Boolean(nextStage),
        campaignCompleted: !nextStage,
        rewardGranted: 0,
        ...modeFields,
      };
    }

    const nextStage = await this.repository.findCampaignMatchByLevel(
      Number(campaign.id),
      nextLevel,
    );
    const extras = this.getStageCompletionExtras(campaign, campaignMatch, !nextStage);
    const completion = await this.repository.completeCampaignMatch({
      campaignId: campaign.id,
      teamId: campaign.teamId,
      nextLevel,
      reward: Number(campaignMatch.matchReward ?? 0),
      bonusReward: extras.bonusReward,
      itemCode: extras.itemCode,
      rewardPlayerName: extras.rewardPlayerName,
      userId: match.homeTeam?.userId ?? null,
    });

    return {
      stageCleared: true,
      completedLevel,
      unlockedLevel: nextStage ? nextLevel : null,
      nextStageUnlocked: Boolean(nextStage),
      campaignCompleted: !nextStage,
      rewardGranted: completion.progressUpdated ? Number(campaignMatch.matchReward ?? 0) : 0,
      ...modeFields,
      bonusGranted: completion.progressUpdated ? extras.bonusReward : 0,
      itemGranted: completion.progressUpdated ? extras.itemCode : null,
      playerGranted: completion.progressUpdated ? (completion.playerGranted ?? null) : null,
    };
  }

  /**
   * logic.md 1.3 / 1.7 T3: a campaign or tour stage is cleared by a win;
   * 1.8 S5: a story stage by meeting its objective (a stage no longer in
   * story.md falls back to a win).
   */
  private async isCampaignStageCleared(
    match: MatchEntity,
    campaign: Pick<CampainEntity, "teamId" | "mode" | "chapterKey">,
    campaignMatch: Pick<CampainMatchEntity, "stageKey">,
  ): Promise<{ cleared: boolean; checks: ObjectiveCheck[] | null }> {
    if (match.status !== EMatchStatus.FINISHED) return { cleared: false, checks: null };
    const teamId = Number(campaign.teamId);
    const stage = campaign.mode === "story" ? findStoryStage(campaign.chapterKey, campaignMatch.stageKey) : null;
    if (!stage) return { cleared: this.didCampaignTeamWin(match, teamId), checks: null };

    const isHome = Number(match.homeTeamId) === teamId;
    const goalsFor = Number((isHome ? match.homeScore : match.awayScore) ?? 0);
    const goalsAgainst = Number((isHome ? match.awayScore : match.homeScore) ?? 0);
    // logic.md 22.2 TK2: in the order they were scored.
    const goals = getMatchGoals((match.latestSnapshot as MatchSnapshot | null)?.matchStats);
    const side = isHome ? "home" : "away";
    const lineup = (isHome ? match.homeLineup : match.awayLineup) ?? [];
    const nameById = new Map(
      lineup.map((player) => [Number(player.userPlayerId), String(player.name ?? "")]),
    );
    // logic.md 7.9 NR6: a scorer who was substituted off is not in the final lineup.
    const departed =
      (match.latestSnapshot as MatchSnapshot | null)?.substitutions?.[isHome ? "home" : "away"]
        ?.off ?? [];
    departed.forEach((player) =>
      nameById.set(Number(player.userPlayerId), String(player.name ?? "")),
    );
    const result = evaluateObjective(stage.objective, {
      goalsFor,
      goalsAgainst,
      scorers: goals
        .filter((goal) => goal.side === side)
        .map((goal) => nameById.get(Number(goal.playerId)) ?? goal.name),
      concededFirst: Boolean(goals[0]) && goals[0].side !== side,
      // S16: he counts when he started, or came on, whoever took his place later.
      players: [...nameById.values()],
      requiredPlayer: stage.requiredPlayer,
    });
    return { cleared: result.met, checks: result.checks };
  }

  /**
   * logic.md 1.7 T6: finishing a tour country pays a bonus and a training
   * card with its last stage; 1.8 S7: a story stage may give a card, and
   * S13 a special player.
   */
  private getStageCompletionExtras(
    campaign: Pick<CampainEntity, "mode" | "countryId" | "chapterKey">,
    campaignMatch: Pick<CampainMatchEntity, "stageKey">,
    isLastStage: boolean,
  ): { bonusReward: number; itemCode: string | null; rewardPlayerName: string | null } {
    if (campaign.mode === "tour" && isLastStage) {
      const slug = String(campaignMatch.stageKey ?? "").split(":")[1] ?? "";
      const countryIndex = getTourCountryIndex(slug);
      if (countryIndex >= 0) {
        return {
          bonusReward: getTourCountryBonus(countryIndex),
          itemCode: getTourCountryCard(countryIndex),
          rewardPlayerName: null,
        };
      }
    }
    if (campaign.mode === "story") {
      const stage = findStoryStage(campaign.chapterKey, campaignMatch.stageKey);
      return { bonusReward: 0, itemCode: stage?.card ?? null, rewardPlayerName: stage?.rewardPlayer ?? null };
    }
    return { bonusReward: 0, itemCode: null, rewardPlayerName: null };
  }

  private async completePreviousCampaignProgress(campaignId: number, targetLevel: number) {
    const previousMatches = await this.repository.findCampaignMatchesUpToLevel(
      campaignId,
      targetLevel,
    );
    // Stages below the stored level stay cleared even when a replay of one is
    // lost (logic.md 1.8 S6) or a story objective changed since it was cleared.
    let unlockedLevel = Math.max(1, Number(previousMatches[0]?.campain?.level ?? 1));

    for (const campaignMatch of previousMatches) {
      const match = campaignMatch.match;
      const campaign = campaignMatch.campain;
      const completedLevel = Number(campaignMatch.level ?? 0);

      if (completedLevel < unlockedLevel) {
        continue;
      }

      if (completedLevel > unlockedLevel) {
        break;
      }

      if (
        !match ||
        !campaign ||
        match.status !== EMatchStatus.FINISHED ||
        !(await this.isCampaignStageCleared(match, campaign, campaignMatch)).cleared
      ) {
        break;
      }

      const nextLevel = completedLevel + 1;
      if (nextLevel <= unlockedLevel) {
        continue;
      }

      // An earlier stage is never the last one, so only story rewards (card,
      // player) can come with it.
      const extras = this.getStageCompletionExtras(campaign, campaignMatch, false);
      await this.repository.completeCampaignMatch({
        campaignId: campaign.id,
        teamId: campaign.teamId,
        nextLevel,
        reward: Number(campaignMatch.matchReward ?? 0),
        bonusReward: extras.bonusReward,
        itemCode: extras.itemCode,
        rewardPlayerName: extras.rewardPlayerName,
        userId: Number(campaign.team?.userId ?? 0) || null,
      });
      unlockedLevel = nextLevel;
    }

    return unlockedLevel;
  }

  private didCampaignTeamWin(match: MatchEntity, campaignTeamId: number) {
    const homeScore = Number(match.homeScore ?? 0);
    const awayScore = Number(match.awayScore ?? 0);

    if (Number(match.homeTeamId) === campaignTeamId) {
      return homeScore > awayScore;
    }

    if (Number(match.awayTeamId) === campaignTeamId) {
      return awayScore > homeScore;
    }

    return false;
  }

  private emitSnapshot(matchIdValue: number | string, snapshot: MatchSnapshot) {
    const matchId = String(matchIdValue);
    const roomId = `${ESocketChannel.MATCH}${matchId}`;

    this.socketService.emitToRoom({
      roomId,
      event: ESocketEvent.MATCH_SNAPSHOT,
      data: {
        matchId,
        simulationRunId: snapshot.simulationRunId,
        frameId: snapshot.frameId,
        tick: snapshot.tick,
        minute: snapshot.minute,
        // logic.md 21.4 TD5: every frame says how fast it is played, so clients cannot drift apart.
        playbackSpeed: this.getPlaybackSpeed(matchId),
        snapshot: toClientMatchSnapshot(snapshot),
      },
    });

    if (snapshot.highlight?.event || snapshot.highlight?.skill) {
      this.socketService.emitToRoom({
        roomId,
        event: ESocketEvent.MATCH_EVENT,
        data: {
          matchId,
          simulationRunId: snapshot.simulationRunId,
          frameId: snapshot.frameId,
          tick: snapshot.tick,
          minute: snapshot.minute,
          highlight: snapshot.highlight,
        },
      });
    }
  }

  private emitTickResult(
    matchId: number | string,
    snapshot: MatchSnapshot,
    isFinished: boolean,
    {
      campaignCompletion = null,
      leagueCompletion = null,
      playerProgress = [],
      coachMessages = [],
    }: {
      campaignCompletion?: CampaignCompletionResult | null;
      leagueCompletion?: LeagueCompletion | null;
      playerProgress?: PlayerProgressAward[];
      coachMessages?: CoachMessage[];
    } = {},
    appliedCommands: MatchCommand[] = [],
  ) {
    // logic.md 7.10 YD5: to the coach alone (room user:<id>), never to the match room.
    coachMessages.forEach(({ userId, report }) =>
      this.socketService.emitToRoom({
        roomId: `${ESocketChannel.USER}${String(userId)}`,
        event: ESocketEvent.MATCH_COACH,
        data: {
          matchId: String(matchId),
          simulationRunId: snapshot.simulationRunId,
          frameId: snapshot.frameId,
          coach: report,
        },
      }),
    );
    // plan.md 2.1: the coach sees which frame a command took effect in.
    appliedCommands.forEach((command) =>
      this.socketService.emitToRoom({
        roomId: `${ESocketChannel.MATCH}${String(matchId)}`,
        event: ESocketEvent.MATCH_COMMAND_APPLIED,
        data: {
          matchId: String(matchId),
          simulationRunId: snapshot.simulationRunId,
          commandId: command.id ?? null,
          type: command.type,
          side: command.side,
          frameId: command.frameId,
          minute: snapshot.minute,
          clockLabel: snapshot.clockLabel,
        },
      }),
    );
    this.emitSubstitutions(matchId, snapshot);
    this.emitSnapshot(matchId, snapshot);

    if (isFinished) {
      this.socketService.emitToRoom({
        roomId: `${ESocketChannel.MATCH}${String(matchId)}`,
        event: ESocketEvent.MATCH_COMPLETED,
        data: {
          matchId: String(matchId),
          simulationRunId: snapshot.simulationRunId,
          homeScore: snapshot.homeScore,
          awayScore: snapshot.awayScore,
          campaignCompletion,
          leagueCompletion,
          playerProgress,
        },
      });
    }
  }

  /**
   * logic.md 7.9 TH5: every substitution of this frame (a coach's, the AI
   * coach's, the emergency keeper change) is announced to the match room.
   */
  private emitSubstitutions(matchId: number | string, snapshot: MatchSnapshot) {
    (["home", "away"] as const).forEach((side) => {
      const state = snapshot.substitutions?.[side];
      if (!state) return;
      const players = side === "home" ? snapshot.homePlayers : snapshot.awayPlayers;
      state.made
        .filter((record) => record.frameId === snapshot.frameId)
        .forEach((record) => {
          const off = state.off.find((player) => player.userPlayerId === record.offId);
          const on = players.find((player) => player.userPlayerId === record.onId);
          this.socketService.emitToRoom({
            roomId: `${ESocketChannel.MATCH}${String(matchId)}`,
            event: ESocketEvent.MATCH_SUBSTITUTION,
            data: {
              matchId: String(matchId),
              simulationRunId: snapshot.simulationRunId,
              frameId: snapshot.frameId,
              minute: snapshot.minute,
              clockLabel: snapshot.clockLabel,
              side,
              by: record.by,
              window: record.window,
              role: record.role,
              off: { id: record.offId, name: off?.name ?? null },
              on: { id: record.onId, name: on?.name ?? null },
              subsUsed: state.subsUsed,
              subsAllowed: state.subsAllowed,
              subWindowsUsed: state.subWindowsUsed,
              subWindowsAllowed: state.subWindowsAllowed,
            },
          });
        });
    });
  }

  private async buildKickoffLineups(homeTeam: TeamEntity, awayTeam: TeamEntity) {
    const [homePlayers, awayPlayers] = await Promise.all([
      this.buildRosterForTeam(homeTeam),
      this.buildRosterForTeam(awayTeam),
    ]);

    if (homePlayers.length < 11 || awayPlayers.length < 11) {
      throw new BadRequestException("One of the teams does not have enough players to start");
    }

    const lineups = prepareMatchKickoffLineups(
      {
        id: homeTeam.id,
        name: homeTeam.teamName,
        formation: homeTeam.formation ?? ETeamFormation.F433,
        passRatio: Number(homeTeam.passRatio ?? 50),
        shotRatio: Number(homeTeam.shotRatio ?? 50),
        pressure: Number(homeTeam.pressure ?? 50),
        mentality: homeTeam.mentality,
        defensiveWidth: homeTeam.defensiveWidth,
        defensiveDepth: homeTeam.defensiveDepth,
        buildUpPlay: homeTeam.buildUpPlay,
        chanceCreation: homeTeam.chanceCreation,
        attackingWidth: homeTeam.attackingWidth,
        playersInBox: homeTeam.playersInBox,
        corners: homeTeam.corners,
        freeKicks: homeTeam.freeKicks,
        // logic.md 7.7 PS1: null = no style (plays as before).
        playStyle: homeTeam.playStyle ?? null,
        // logic.md 7.8 PI8: null = no instructions (everyone plays as before).
        playerInstructions: this.readTeamInstructions(homeTeam),
        players: homePlayers,
      },
      {
        id: awayTeam.id,
        name: awayTeam.teamName,
        formation: awayTeam.formation ?? ETeamFormation.F433,
        passRatio: Number(awayTeam.passRatio ?? 50),
        shotRatio: Number(awayTeam.shotRatio ?? 50),
        pressure: Number(awayTeam.pressure ?? 50),
        mentality: awayTeam.mentality,
        defensiveWidth: awayTeam.defensiveWidth,
        defensiveDepth: awayTeam.defensiveDepth,
        buildUpPlay: awayTeam.buildUpPlay,
        chanceCreation: awayTeam.chanceCreation,
        attackingWidth: awayTeam.attackingWidth,
        playersInBox: awayTeam.playersInBox,
        corners: awayTeam.corners,
        freeKicks: awayTeam.freeKicks,
        playStyle: awayTeam.playStyle ?? null,
        playerInstructions: this.readTeamInstructions(awayTeam),
        players: awayPlayers,
      },
    );
    // logic.md 7.9 GD1–GD4: the bench is fixed with the XI. A generated team
    // brings its own; the others sit the best of the squad outside the XI.
    const [homeGeneratedBench, awayGeneratedBench] = await Promise.all([
      this.buildGeneratedBench(homeTeam),
      this.buildGeneratedBench(awayTeam),
    ]);
    return {
      ...lineups,
      homeBench: selectMatchBench(
        {
          players: homePlayers,
          // logic.md 6.7 SG4: the coach's own bench, when he picked one.
          bench:
            homeGeneratedBench ??
            resolveSavedBench(homeTeam.benchPlayerIds, homePlayers, lineups.homeLineup),
          playerInstructions: this.readTeamInstructions(homeTeam),
        },
        lineups.homeLineup,
      ) as unknown as Record<string, unknown>[],
      awayBench: selectMatchBench(
        {
          players: awayPlayers,
          bench:
            awayGeneratedBench ??
            resolveSavedBench(awayTeam.benchPlayerIds, awayPlayers, lineups.awayLineup),
          playerInstructions: this.readTeamInstructions(awayTeam),
        },
        lineups.awayLineup,
      ) as unknown as Record<string, unknown>[],
    };
  }

  /** logic.md 7.8 PI8: the team's stored instructions as a clean map, or null when it has none. */
  private readTeamInstructions(team: TeamEntity): TeamPlayerInstructions | null {
    if (!team.playerInstructions) return null;
    const instructions = normalizeStoredTeamInstructions(team.playerInstructions);
    return Object.keys(instructions).length ? instructions : null;
  }

  /**
   * logic.md 1.7 T5: a generated opponent (tour / story) has no saved squad;
   * its XI is built at kickoff from its seed and spec. Other teams use theirs.
   */
  private async buildRosterForTeam(team: TeamEntity): Promise<SimulationRosterPlayer[]> {
    const generated = team.userId
      ? null
      : await this.repository.findGeneratedTeamByTeamId(Number(team.id));
    if (!generated) {
      return this.buildTeamRoster(team.id, team.userId, team.teamName);
    }
    const stored: GeneratedTeamSpec = generated.spec ?? {
      strength: Number(generated.strength),
      countrySlug: null,
      formation: null,
      stars: [],
    };
    // logic.md 1.11 LG9: a default club plays with its own players.
    if (stored.starterClub) {
      return buildStarterClubRoster({
        generatedTeamId: Number(generated.id),
        teamId: Number(team.id),
        players: await this.repository.getPlayersOfClub(stored.starterClub),
        aiProfileOf: (player) => this.playerAiService.getProfileForPlayer(player),
      });
    }
    // logic.md 1.8 S17: who stands out in a story opponent follows story.md as it is
    // now, also for a chapter that was opened before the file changed.
    const spec = generated.kind === "story" ? withCurrentStoryPlayers(stored, generated.key) : stored;
    const roster = generateTeamRoster({
      generatedTeamId: Number(generated.id),
      teamId: Number(team.id),
      seed: Number(generated.seed),
      spec,
      formation: team.formation ?? ETeamFormation.F433,
    });
    const cast = spec.namedPlayers?.length ? placeNamedPlayers(roster, spec.namedPlayers) : roster;
    const withStars = spec.stars?.length ? await this.placeStoryStars(cast, spec.stars) : cast;
    // logic.md 1.8 S10: the stage's own ```sao stars.
    return spec.customStars?.length
      ? placeCustomStars({
          roster: withStars,
          stars: spec.customStars,
          seed: Number(generated.seed),
          teamId: Number(team.id),
          formation: team.formation ?? ETeamFormation.F433,
        })
      : withStars;
  }

  /**
   * logic.md 7.9 GD4: the seven substitutes of a generated opponent, from the
   * seed its XI is built from. Other teams: undefined, their bench is picked
   * from the squad.
   */
  private async buildGeneratedBench(
    team: TeamEntity,
  ): Promise<SimulationRosterPlayer[] | undefined> {
    const generated = team.userId
      ? null
      : await this.repository.findGeneratedTeamByTeamId(Number(team.id));
    // A default club (1.11 LG9) has its substitutes in its squad.
    if (!generated || generated.spec?.starterClub) return undefined;
    return generateTeamBench({
      generatedTeamId: Number(generated.id),
      teamId: Number(team.id),
      seed: Number(generated.seed),
      spec: generated.spec ?? {
        strength: Number(generated.strength),
        countrySlug: null,
        formation: null,
        stars: [],
      },
    });
  }

  /**
   * logic.md 1.8 S4: template players named in a story stage take the
   * generated slot of their own position (or the last outfield slot left).
   */
  private async placeStoryStars(
    roster: SimulationRosterPlayer[],
    names: string[],
  ): Promise<SimulationRosterPlayer[]> {
    const players = await this.repository.getPlayersByNames(names);
    const result = [...roster];
    const replaced = new Set<number>();
    names.forEach((name, starIndex) => {
      const player = players.find((item) => item.name === name);
      if (!player) return;
      const position = String(player.positions?.[0]?.position ?? "ST");
      const role = toMatchRole(position);
      const slotIndex = result.findIndex(
        (item, index) => !replaced.has(index) && toMatchRole(item.positions[0]?.position) === role,
      );
      const fallback = [...result.keys()]
        .reverse()
        .find((index) => !replaced.has(index) && toMatchRole(result[index].positions[0]?.position) !== "GK");
      const index = slotIndex >= 0 ? slotIndex : fallback;
      if (index == null) return;
      const slot = result[index];
      replaced.add(index);
      const skills = (player.skills ?? []).map((item) => item.skill);
      result[index] = {
        ...slot,
        // A reserved id next to the generated ones: never a real user_players id.
        userPlayerId: slot.userPlayerId + 50 + starIndex,
        playerId: Number(player.id),
        name: player.name,
        slug: player.slug,
        identityKey: resolveIdentityKey(player),
        aiProfile: this.playerAiService.getProfileForPlayer(player),
        // logic.md 5.10: a template star keeps his own style.
        playStyle: resolveTemplatePlayStyle(player),
        skills,
        skillSlugs: (player.skills ?? []).map(
          (item) => item.slug ?? getPlayerSkillSlug(item.skill) ?? `skill-${item.skill}`,
        ),
        stats: {
          ...getOwnedStats(player, {
            bonusAttack: 0,
            bonusDefense: 0,
            bonusAgility: 0,
            bonusPass: 0,
            bonusGoalkeeping: 0,
            statGrowth: null,
          }),
          height: player.height,
        },
      } as SimulationRosterPlayer;
    });
    return result;
  }

  private async buildTeamRoster(
    teamId: number,
    userId: number | null | undefined,
    teamName: string,
  ): Promise<SimulationRosterPlayer[]> {
    if (!userId) {
      return [];
    }

    const [formations, userPlayers] = await Promise.all([
      this.repository.getTeamFormations(teamId),
      this.repository.getUserPlayersByUserId(userId),
    ]);

    const playerIds = userPlayers.map((item) => item.playerId);
    const userPlayerIds = userPlayers.map((item) => item.id);
    const [players, userSkills] = await Promise.all([
      this.repository.getPlayersByIds(playerIds),
      this.repository.getUserPlayerSkills(userPlayerIds),
    ]);

    const playerMap = new Map<string, PlayerEntity>(players.map((item) => [String(item.id), item]));
    const skillMap = new Map<string, UserPlayerSkillEntity[]>(
      userPlayers.map((item) => [String(item.id), []]),
    );
    userSkills.forEach((item) => {
      const key = String(item.userPlayerId);
      const current = skillMap.get(key) ?? [];
      current.push(item);
      skillMap.set(key, current);
    });

    const formationByUserPlayerId = formations.reduce<
      Record<
        string,
        {
          order: number;
          slotId: string | null;
          position: string | null;
          x: number | null;
          y: number | null;
        }
      >
    >((acc, item, index) => {
      const savedX = Number(item.position?.x);
      const savedY = Number(item.position?.y);
      acc[String(item.userPlayerId)] = {
        order: index,
        slotId: item.position?.slotId ? String(item.position.slotId) : null,
        position: item.position?.position ? String(item.position.position) : null,
        x:
          item.position?.x !== null && item.position?.x !== undefined && Number.isFinite(savedX)
            ? savedX
            : null,
        y:
          item.position?.y !== null && item.position?.y !== undefined && Number.isFinite(savedY)
            ? savedY
            : null,
      };
      return acc;
    }, {});

    return userPlayers
      .map((item) => {
        const player = playerMap.get(String(item.playerId));
        if (!player) {
          return null;
        }

        const skills = skillMap.get(String(item.id)) ?? [];
        return {
          userPlayerId: item.id,
          playerId: item.playerId,
          teamId,
          name: player.name,
          slug: player.slug,
          // logic.md 6.5 S4: the engine keeps one version per footballer in the XI.
          identityKey: resolveIdentityKey(player),
          aiProfile: this.playerAiService.getProfileForPlayer(player),
          savedSlotId: formationByUserPlayerId[String(item.id)]?.slotId ?? null,
          savedPosition: formationByUserPlayerId[String(item.id)]?.position ?? null,
          savedX: formationByUserPlayerId[String(item.id)]?.x ?? null,
          savedY: formationByUserPlayerId[String(item.id)]?.y ?? null,
          positions: (item.positions ?? []).map((position) => ({
            position: String(position.position),
            effect: Number(position.rating ?? 1),
          })),
          skills: skills.map((skill) => skill.skill),
          skillSlugs: skills.map((skill) => {
            const playerSkill = player.skills?.find((item) => item.skill === skill.skill);
            return playerSkill?.slug ?? getPlayerSkillSlug(skill.skill) ?? `skill-${skill.skill}`;
          }),
          // Template + group bonuses + level growth (logic.md 5.2, 5.8).
          stats: { ...getOwnedStats(player, item), height: player.height },
          // logic.md 25.38: the template's feet. Age is display only: not sent.
          feet: {
            preferredFoot: resolvePreferredFoot(player),
            weakFoot: resolveWeakFoot(player),
          },
          // logic.md 5.10 ST1 / ST3: the card's style; the lineup slot decides if it works.
          playStyle: resolveTemplatePlayStyle(player),
        } satisfies SimulationRosterPlayer;
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item))
      .sort(
        (left, right) =>
          (formationByUserPlayerId[String(left.userPlayerId)]?.order ?? Number.MAX_SAFE_INTEGER) -
          (formationByUserPlayerId[String(right.userPlayerId)]?.order ?? Number.MAX_SAFE_INTEGER),
      );
  }
}
