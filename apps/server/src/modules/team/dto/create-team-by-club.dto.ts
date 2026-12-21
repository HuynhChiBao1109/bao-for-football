import { IsOptional, IsString, MaxLength } from "class-validator";
import { AuthUser } from "src/modules/auth/types";

export class CreateTeamByClubDTO {
  clubId: number;
  user: AuthUser;
  /** logic.md 1.9 OB6: the FC name the user typed; missing = the club's name. */
  name?: string | null;
}

/** Body of POST /api/v1/teams/club/:clubId. Optional, so older clients send nothing. */
export class CreateTeamByClubBodyDTO {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;
}

/**
 * logic.md 1.9 OB7: body of POST /api/v1/teams, the 3-step set-up (crest,
 * club name, manager name). Rules are checked in team-name.util.ts.
 */
export class CreateStarterTeamBodyDTO {
  @IsString()
  @MaxLength(64)
  logo: string;

  @IsString()
  @MaxLength(120)
  name: string;

  @IsString()
  @MaxLength(120)
  managerName: string;
}
