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
