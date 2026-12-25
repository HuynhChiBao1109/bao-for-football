import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { ITeamService } from "./interfaces/team-service.interface";
import { TeamRepository } from "./team.repository";
import { TeamEntity } from "./entities/team.entity";
import { ReferenceService } from "../reference/reference.service";
import { CreateTeamByClubDTO } from "./dto/create-team-by-club.dto";
import { PlayerService } from "../player/player.service";
import { ETeamType } from "./enums/team-type.enum";
import { ETeamFormation } from "./enums/team-formation.enum";
import { AuthUser } from "../auth/types";
import { findDuplicateIdentities, resolveIdentityKey } from "../player/player-identity.util";
import {
  MANAGER_NAME_RULE_MESSAGE,
  TEAM_NAME_RULE_MESSAGE,
  normalizeManagerName,
  normalizeTeamName,
  resolveTeamName,
} from "./team-name.util";
import { STARTER_CLUBS, STARTER_LINEUP, crestImageUrl } from "./starter-squad.config";
import { assignStarterLineup } from "./starter-squad";
import {
  getLegacyTacticRatios,
  NEW_TEAM_PLAY_STYLE,
  normalizeTeamTactics,
  type TeamTacticsInput,
} from "./team-tactics";
import { describeTeamKits, getDefaultTeamKits, validateTeamKits } from "./team-kit.util";
import { buildMatchAppearance, type MatchAppearance } from "./match-appearance.util";
import {
  mergeTeamInstructions,
  normalizeStoredTeamInstructions,
  validateTeamInstructions,
  type TeamPlayerInstructions,
} from "./player-instructions";
import { readStoredBench, validateBench } from "./squad-groups";
import { buildLeaderboard, type Leaderboard, type LeaderboardTeam } from "./team-leaderboard";
import { getOwnedPrimaryPosition, getOwnedStats } from "../player/player-owned-stats.util";
import { computeOvr } from "../player/player-progress.util";

type TacticsLineupItem = {
  slotId: string;
  position: string;
  userPlayerId: number;
  x?: number | null;
  y?: number | null;
};

export type SaveTacticsInput = TeamTacticsInput & {
  teamId: string | number;
  formation?: string | number;
  passRatio?: number;
  shotRatio?: number;
  pressure?: number;
  mode?: string;
  gameplay?: Record<string, unknown>;
  lineup?: TacticsLineupItem[];
  /**
   * logic.md 7.8 IA: `{ [userPlayerId]: PlayerInstructions | null }`. Not sent
   * (or null): nothing changes. Each player in it gets his instructions
   * replaced (null or {} removes them); the others keep theirs.
   */
  instructions?: unknown;
  /** logic.md 6.7 SG3: the bench, by userPlayerId. Not sent (or null): nothing changes. */
  bench?: unknown;
};

const FORMATION_BY_KEY: Record<string, ETeamFormation> = {
  "4-4-2": ETeamFormation.F442,
  "4-3-3": ETeamFormation.F433,
  "3-5-2": ETeamFormation.F352,
  "3-4-3": ETeamFormation.F343,
  "4-5-1": ETeamFormation.F451,
  "5-4-1": ETeamFormation.F541,
};

const FORMATION_LABEL_BY_VALUE: Record<number, string> = {
  [ETeamFormation.F442]: "4-4-2",
  [ETeamFormation.F433]: "4-3-3",
  [ETeamFormation.F352]: "3-5-2",
  [ETeamFormation.F343]: "3-4-3",
  [ETeamFormation.F451]: "4-5-1",
  [ETeamFormation.F541]: "5-4-1",
};

const LINEUP_POSITIONS = new Set([
  "GK",
  "LB",
  "CB",
  "RB",
  "CDM",
  "CM",
  "CAM",
  "LM",
  "RM",
  "LW",
  "RW",
  "SS",
  "ST",
]);

/** Older lineups and clients still send AM: it is the same position as CAM. */
function normalizeLineupPosition(value: unknown): string {
  const position = String(value || "").trim().toUpperCase();
  return position === "AM" ? "CAM" : position;
}

function parseTeamId(value: string | number): number {
  const raw = String(value ?? "").trim();
  const match = raw.match(/\d+/);
  const teamId = Number(match?.[0] ?? raw);
  if (!Number.isFinite(teamId) || teamId <= 0) {
    throw new BadRequestException("Invalid teamId");
  }
  return Math.trunc(teamId);
}

function normalizePercent(value: unknown, fallback: number): number {
  const num = Number(value ?? fallback);
  if (!Number.isFinite(num)) {
    return fallback;
  }
  const percent = num <= 1 ? num * 100 : num;
  return Math.max(0, Math.min(100, Math.round(percent)));
}

function normalizeFormation(value: unknown): ETeamFormation {
  const key = String(value ?? "4-3-3").trim();
  const numeric = Number(key);
  if (Number.isFinite(numeric) && FORMATION_LABEL_BY_VALUE[numeric]) {
    return numeric as ETeamFormation;
  }
  return FORMATION_BY_KEY[key] ?? ETeamFormation.F433;
}

function normalizePitchCoordinate(value: unknown): number | null {
  const coordinate = Number(value);
  if (!Number.isFinite(coordinate)) {
    return null;
  }
  return Math.round(Math.max(0, Math.min(100, coordinate)) * 10) / 10;
}

function isGoalkeeperPosition(value: unknown): boolean {
  return String(value ?? "").trim().toUpperCase() === "GK";
}

function isGoalkeeperLineupSlot(item: TacticsLineupItem): boolean {
  return isGoalkeeperPosition(item.position) || String(item.slotId).toLowerCase() === "gk";
}

@Injectable()
export class TeamService implements ITeamService {
  constructor(
    private readonly repository: TeamRepository,
    private readonly referenceService: ReferenceService,
    private readonly playerService: PlayerService,
  ) {}

  async getListTeamByUserId(userId: number): Promise<TeamEntity[]> {
    return await this.repository.getListTeamByUserId(userId);
  }

  /**
   * logic.md 1.9 OB7–OB8: the 3-step set-up. `logo` is the crest of one of the twenty
   * default clubs (STARTER_CLUBS), whose 20 players the team gets; then the club
   * name (OB6 rule) and the manager name (OB7 rule).
   * Every rule is checked before anything is written.
   */
  async createStarterTeam(data: {
    user: AuthUser;
    logo: unknown;
    name: unknown;
    managerName: unknown;
  }): Promise<TeamEntity> {
    const { user } = data;
    const logo = typeof data.logo === "string" ? data.logo.trim() : "";
    const starterClub = STARTER_CLUBS.find((club) => club.crest === logo);
    if (!starterClub) {
      throw new BadRequestException("Hãy chọn một trong 20 đội mặc định.");
    }
    const teamName = normalizeTeamName(data.name);
    if (!teamName) {
      throw new BadRequestException(TEAM_NAME_RULE_MESSAGE);
    }
    const managerName = normalizeManagerName(data.managerName);
    if (!managerName) {
      throw new BadRequestException(MANAGER_NAME_RULE_MESSAGE);
    }

    const existingTeams = await this.repository.getListTeamByUserId(user.id);
    if (existingTeams.length > 0) {
      throw new BadRequestException("Can only create one team per user");
    }

    // Players first: an empty pool fails before the team row exists.
    const squad = await this.playerService.insertStarterSquadToUser(user, starterClub.slug);
    const team = await this.repository.create({
      userId: user.id,
      teamName,
      managerName,
      imgUrl: crestImageUrl(logo),
      // logic.md 6.6 KT9: the default kits of the crest, until the manager edits them.
      kits: getDefaultTeamKits({ teamName, imgUrl: crestImageUrl(logo) }),
      type: ETeamType.USER,
    });
    // OB8: a saved 4-3-3 XI, so the first match (the tour's Story stage) can start at once.
    // logic.md 7.7 PS10: a new team starts with a coach's play style.
    await this.saveTactics(user, {
      teamId: team.id,
      formation: STARTER_LINEUP.formation,
      lineup: assignStarterLineup(squad),
      playStyle: NEW_TEAM_PLAY_STYLE,
    });
    return team;
  }

  async createByClub(data: CreateTeamByClubDTO): Promise<TeamEntity> {
    const { clubId, user } = data;
    const club = await this.referenceService.getClubById(clubId);
    if (!club) {
      throw new BadRequestException("Club not found");
    }

    // logic.md 1.9 OB6: the FC name the user typed, or the club's name.
    const teamName = resolveTeamName(data.name, club.name);
    if ("message" in teamName) {
      throw new BadRequestException(teamName.message);
    }

    const existingTeams = await this.repository.getListTeamByUserId(user.id);
    if (existingTeams.length > 0) {
      throw new BadRequestException("Can only create one team per user");
    }

    const isDefaultClub = STARTER_CLUBS.some((item) => item.slug === club.slug);
    const imgUrl = club.slug && !isDefaultClub ? `/clubs/${club.slug}.svg` : club.imgUrl;
    const createTeamData: Partial<TeamEntity> = {
      userId: user.id,
      teamName: teamName.name,
      imgUrl,
      // logic.md 6.6 KT9.
      kits: getDefaultTeamKits({ teamName: teamName.name, imgUrl }),
      type: ETeamType.USER,
    };

    // Players first: a club that is not a default one is refused before the team exists.
    await this.playerService.insertPlayerToUserByClubId(user, clubId);

    return this.repository.create(createTeamData);
  }

  /** logic.md 1.10: the top clubs by the overall of their saved XI, and the caller's own place. */
  async getLeaderboard(user: AuthUser): Promise<Leaderboard> {
    const { teams, owned, templates } = await this.repository.getLeaderboardSources();
    const ownedById = new Map(owned.map((item) => [Number(item.id), item]));
    const templateById = new Map(templates.map((item) => [Number(item.id), item]));
    return buildLeaderboard(
      teams.map(
        (team): LeaderboardTeam => ({
          teamId: Number(team.id),
          userId: Number(team.userId),
          teamName: team.teamName,
          // The account's name stays private: only a coach name typed for the club is shown.
          managerName: team.managerName ?? null,
          imgUrl: team.imgUrl ?? null,
          formation: FORMATION_LABEL_BY_VALUE[Number(team.formation)] ?? "4-3-3",
          lineup: (team.teamFormations ?? []).flatMap((slot) => {
            const card = ownedById.get(Number(slot.userPlayerId));
            const template = card ? templateById.get(Number(card.playerId)) : undefined;
            if (!card || !template || Number(card.userId) !== Number(team.userId)) return [];
            return [
              {
                slotId: String(slot.position?.slotId ?? ""),
                position: normalizeLineupPosition(slot.position?.position ?? ""),
                x: normalizePitchCoordinate(slot.position?.x ?? undefined),
                y: normalizePitchCoordinate(slot.position?.y ?? undefined),
                name: template.name,
                shirtNumber: card.shirtNumber ?? null,
                overall: computeOvr(
                  getOwnedStats(template, card),
                  getOwnedPrimaryPosition(template, card),
                ),
              },
            ];
          }),
        }),
      ),
      Number(user.id),
    );
  }

  /** logic.md 6.6 KT2: the kits of the manager's own team (saved, or the defaults of KT3). */
  async getKit(teamIdValue: string | number, user: AuthUser) {
    return describeTeamKits(await this.getOwnedTeam(teamIdValue, user));
  }

  /** logic.md 6.6 KT4: a kit that breaks a rule is refused with the reason, never fixed silently. */
  async saveKit(user: AuthUser, teamIdValue: string | number, input: unknown) {
    const team = await this.getOwnedTeam(teamIdValue, user);
    const checked = validateTeamKits(input);
    // `=== false`, not `!checked.ok`: this project compiles without strictNullChecks, where only that narrows.
    if (checked.ok === false) {
      throw new BadRequestException(checked.message);
    }
    await this.repository.saveKits(team.id, checked.kits);
    return describeTeamKits({
      id: team.id,
      teamName: team.teamName,
      imgUrl: team.imgUrl,
      kits: checked.kits,
    });
  }

  /**
   * logic.md 6.6 KT6–KT7, SN7: the kits and the shirt numbers of one match.
   * Asked once per match by the client; nothing of it is in the snapshots.
   */
  async getMatchAppearance(matchIdValue: string | number): Promise<MatchAppearance> {
    const matchId = Number(matchIdValue);
    if (!Number.isInteger(matchId) || matchId <= 0) {
      throw new BadRequestException("Mã trận đấu không hợp lệ.");
    }
    const sides = await this.repository.getMatchSides(matchId);
    if (!sides) {
      throw new NotFoundException("Không tìm thấy trận đấu.");
    }
    return buildMatchAppearance(matchId, sides.home, sides.away);
  }

  private async getOwnedTeam(teamIdValue: string | number, user: AuthUser): Promise<TeamEntity> {
    const team = await this.repository.getById(parseTeamId(teamIdValue));
    if (!team) {
      throw new BadRequestException("Team not found");
    }
    if (String(team.userId || "") !== String(user.id)) {
      throw new BadRequestException("You do not own this team");
    }
    return team;
  }

  async getTactics(teamIdValue: string | number, user: AuthUser) {
    const teamId = parseTeamId(teamIdValue);
    const team = await this.repository.getByIdWithFormations(teamId);
    if (!team) {
      throw new BadRequestException("Team not found");
    }
    if (String(team.userId || "") !== String(user.id)) {
      throw new BadRequestException("You do not own this team");
    }

    return this.toTacticsResponse(team);
  }

  async saveTactics(user: AuthUser, input: SaveTacticsInput) {
    const teamId = parseTeamId(input.teamId);
    const team = await this.repository.getById(teamId);
    if (!team) {
      throw new BadRequestException("Team not found");
    }
    if (String(team.userId || "") !== String(user.id)) {
      throw new BadRequestException("You do not own this team");
    }

    const hasLineupUpdate = Array.isArray(input.lineup);
    const lineup = hasLineupUpdate
      ? input.lineup
          .map((item) => ({
            slotId: String(item?.slotId || "").trim(),
            position: normalizeLineupPosition(item?.position),
            userPlayerId: Number(item?.userPlayerId || 0),
            x: normalizePitchCoordinate(item?.x),
            y: normalizePitchCoordinate(item?.y),
          }))
          .filter((item) => item.slotId && item.position && item.userPlayerId > 0)
      : [];

    const uniqueUserPlayerIds = Array.from(new Set(lineup.map((item) => item.userPlayerId)));
    if (uniqueUserPlayerIds.length !== lineup.length) {
      throw new BadRequestException("Lineup contains duplicated players");
    }
    if (new Set(lineup.map((item) => item.slotId)).size !== lineup.length) {
      throw new BadRequestException("Lineup contains duplicated slots");
    }
    if (lineup.some((item) => !LINEUP_POSITIONS.has(item.position))) {
      throw new BadRequestException("Lineup contains an invalid position");
    }

    const ownedPlayers = await this.repository.getUserPlayersByIds(user.id, uniqueUserPlayerIds);
    if (ownedPlayers.length !== uniqueUserPlayerIds.length) {
      throw new BadRequestException("Lineup contains players you do not own");
    }
    const ownedPlayerById = new Map(ownedPlayers.map((player) => [Number(player.id), player]));
    for (const item of lineup) {
      const player = ownedPlayerById.get(Number(item.userPlayerId));
      const isGoalkeeperSlotId = item.slotId.toLowerCase() === "gk";
      if (isGoalkeeperSlotId !== isGoalkeeperPosition(item.position)) {
        throw new BadRequestException("The GK slot must keep the GK position");
      }
      const isPlayerGoalkeeper = Boolean(
        player?.positions?.some((position) => isGoalkeeperPosition(position.position)),
      );
      const isSlotGoalkeeper = isGoalkeeperLineupSlot(item);
      if (isSlotGoalkeeper && !isPlayerGoalkeeper) {
        throw new BadRequestException("Only GK players can be placed in the GK slot");
      }
      if (!isSlotGoalkeeper && isPlayerGoalkeeper) {
        throw new BadRequestException("GK players can only be placed in the GK slot");
      }
    }

    // logic.md 6.5 S1: one version of a footballer per matchday squad.
    const templates = new Map(
      (await this.repository.getPlayerIdentities(ownedPlayers.map((player) => player.playerId))).map(
        (template) => [Number(template.id), template],
      ),
    );
    const duplicates = findDuplicateIdentities(
      lineup.map((item) => {
        const template = templates.get(Number(ownedPlayerById.get(item.userPlayerId)?.playerId));
        return {
          userPlayerId: item.userPlayerId,
          name: template?.name ?? `#${item.userPlayerId}`,
          identityKey: template ? resolveIdentityKey(template) : `user-player-${item.userPlayerId}`,
        };
      }),
    );
    if (duplicates.length) {
      const [first, second] = duplicates[0];
      throw new BadRequestException(
        `Chỉ được chọn một phiên bản của cùng một cầu thủ: ${first.name} và ${second.name}`,
      );
    }

    const hasBenchUpdate = input.bench !== undefined && input.bench !== null;
    const benchPlayerIds = hasBenchUpdate
      ? await this.resolveBench(
          user,
          input.bench,
          hasLineupUpdate
            ? uniqueUserPlayerIds
            : await this.repository.getLineupUserPlayerIds(team.id),
        )
      : null;

    // logic.md 7.8 IA / PI10: checked before anything is written; a client that
    // does not send the field changes nothing.
    const hasInstructionsUpdate = input.instructions !== undefined && input.instructions !== null;
    const playerInstructions = hasInstructionsUpdate
      ? await this.resolvePlayerInstructions(
          team,
          user,
          input.instructions,
          hasLineupUpdate ? uniqueUserPlayerIds : null,
        )
      : null;

    const tactics = normalizeTeamTactics(input, team);
    const legacyRatios = getLegacyTacticRatios(tactics);

    await this.repository.saveTactics(
      teamId,
      {
        formation: normalizeFormation(input.formation),
        passRatio:
          input.passRatio === undefined
            ? legacyRatios.passRatio
            : normalizePercent(input.passRatio, Number(team.passRatio ?? legacyRatios.passRatio)),
        shotRatio:
          input.shotRatio === undefined
            ? legacyRatios.shotRatio
            : normalizePercent(input.shotRatio, Number(team.shotRatio ?? legacyRatios.shotRatio)),
        pressure:
          input.pressure === undefined
            ? legacyRatios.pressure
            : normalizePercent(input.pressure, Number(team.pressure ?? legacyRatios.pressure)),
        ...tactics,
        ...(hasInstructionsUpdate ? { playerInstructions } : {}),
        ...(hasBenchUpdate ? { benchPlayerIds } : {}),
      },
      hasLineupUpdate ? lineup : undefined,
    );

    const updated = await this.repository.getByIdWithFormations(teamId);
    if (!updated) {
      throw new BadRequestException("Team not found after saving tactics");
    }
    return this.toTacticsResponse(updated, input);
  }

  /** logic.md 6.7 SG3: the bench to store; a broken rule refuses the whole save with its reason. */
  private async resolveBench(
    user: AuthUser,
    input: unknown,
    starterIds: number[],
  ): Promise<number[]> {
    const askedIds = (Array.isArray(input) ? input : []).map(Number).filter(Number.isInteger);
    const owned = await this.repository.getUserPlayersByIds(user.id, [
      ...new Set([...starterIds, ...askedIds]),
    ]);
    const templates = new Map(
      (await this.repository.getPlayerIdentities(owned.map((player) => player.playerId))).map(
        (template) => [Number(template.id), template],
      ),
    );
    const checked = validateBench(
      input,
      starterIds,
      owned.map((player) => {
        const template = templates.get(Number(player.playerId));
        return {
          userPlayerId: Number(player.id),
          name: template?.name ?? `#${player.id}`,
          identityKey: template ? resolveIdentityKey(template) : `user-player-${player.id}`,
        };
      }),
    );
    // `=== false`, not `!checked.ok`: this project compiles without strictNullChecks.
    if (checked.ok === false) {
      throw new BadRequestException(checked.message);
    }
    return checked.bench;
  }

  /**
   * logic.md 7.8 IA / PI8 / PI10: the instruction map to store after a save
   * that sent `instructions`: the stored map with the sent players replaced,
   * without the players the user does not own (any more). The team limits
   * (4 man-marking orders, 2 markers per target) are checked on the starting
   * XI: the lineup of this save, or the stored one when the save has none.
   * A rule broken refuses the whole save with its reason. null: no player has
   * instructions left (the column goes back to NULL).
   */
  private async resolvePlayerInstructions(
    team: TeamEntity,
    user: AuthUser,
    patch: unknown,
    savedLineupUserPlayerIds: number[] | null,
  ): Promise<TeamPlayerInstructions | null> {
    const merged = mergeTeamInstructions(
      team.playerInstructions,
      patch,
      await this.repository.getUserPlayerIds(user.id),
    );
    // `=== false`, not `!merged.ok`: this project compiles without strictNullChecks.
    if (merged.ok === false) {
      throw new BadRequestException(merged.message);
    }
    const checked = validateTeamInstructions(merged.instructions, {
      startingUserPlayerIds:
        savedLineupUserPlayerIds ?? (await this.repository.getLineupUserPlayerIds(team.id)),
    });
    if (checked.ok === false) {
      throw new BadRequestException(checked.message);
    }
    return Object.keys(merged.instructions).length ? merged.instructions : null;
  }

  private toTacticsResponse(team: TeamEntity, input?: Pick<SaveTacticsInput, "mode" | "gameplay">) {
    return {
      teamId: team.id,
      formation: FORMATION_LABEL_BY_VALUE[Number(team.formation)] ?? "4-3-3",
      passRatio: Number(team.passRatio ?? 50),
      shotRatio: Number(team.shotRatio ?? 50),
      pressure: Number(team.pressure ?? 50),
      ...normalizeTeamTactics(team),
      mode: input?.mode ?? "casual",
      gameplay: input?.gameplay ?? {
        passSpeedScale: 1.05,
        interceptionRadius: 1.02,
        gkBuildUpBias: 1,
        tempoScale: 1.05,
      },
      lineup: (team.teamFormations ?? []).map((item) => ({
        slotId: String(item.position?.slotId ?? ""),
        position: normalizeLineupPosition(item.position?.position ?? ""),
        userPlayerId: Number(item.userPlayerId),
        x: Number.isFinite(Number(item.position?.x)) ? Number(item.position.x) : undefined,
        y: Number.isFinite(Number(item.position?.y)) ? Number(item.position.y) : undefined,
      })),
      // logic.md 6.7 SG2: null when the coach never picked a bench.
      bench: readStoredBench(team.benchPlayerIds),
      // logic.md 7.8 IA: per player, keyed by userPlayerId; {} when the team has none.
      instructions: normalizeStoredTeamInstructions(team.playerInstructions),
    };
  }
}
