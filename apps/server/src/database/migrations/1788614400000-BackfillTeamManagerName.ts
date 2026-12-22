import { MigrationInterface, QueryRunner } from "typeorm";
import { ETeamType } from "../../modules/team/enums/team-type.enum";
import { normalizeManagerName } from "../../modules/team/team-name.util";

/**
 * logic.md 1.9 OB7: a coach name for the clubs that have none.
 *
 * A club made before the set-up screen asked for a coach name (or through the
 * older "pick a club" route) has `teams.manager_name` NULL. It gets the name
 * of the account that owns it (`users.userName`), when that name passes the
 * coach-name rule (normalizeManagerName: 2–24 characters, letters, spaces and
 * . ' - only). An account name that does not pass ("chis1", "ui_review_bot")
 * leaves the row NULL: the server and the app then show the account's name as
 * it is written (resolveManagerName), so no name is invented and no name that
 * breaks the rule is stored.
 *
 * Only a manager's own club: type USER, with an owner that exists in `users`.
 * Generated opponents (tour, story) have no owner, and seeded bot teams are
 * type BOT whoever owns them: neither is touched.
 *
 * Data only: no column, index or constraint changes. It fills NULL or blank
 * values and never replaces a name that is there, so it is safe to run more
 * than once.
 */
const SELECT_UNNAMED_CLUBS = `SELECT t.id AS id, u.userName AS userName
   FROM teams t
   INNER JOIN users u ON u.id = t.user_id
  WHERE t.type = ?
    AND (t.manager_name IS NULL OR TRIM(t.manager_name) = '')
  ORDER BY t.id ASC`;

const FILL_NAME =
  "UPDATE teams SET manager_name = ? WHERE id = ? AND (manager_name IS NULL OR TRIM(manager_name) = '')";

export class BackfillTeamManagerName1788614400000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    const clubs: Array<{ id: number; userName: string | null }> = await queryRunner.query(
      SELECT_UNNAMED_CLUBS,
      [String(ETeamType.USER)],
    );
    for (const club of clubs) {
      const name = normalizeManagerName(club.userName);
      if (!name) continue;
      await queryRunner.query(FILL_NAME, [name, club.id]);
    }
  }

  /**
   * Deliberately changes nothing. Once `up` has run, a name it filled cannot
   * be told from a name a player typed (a player may well have typed his
   * account name), so putting NULL back would delete real coach names. The
   * filled names are valid coach names and nothing depends on a NULL, so
   * leaving them is the state that loses no data. To undo it by hand, restore
   * `manager_name` from a backup of `teams` taken before the run.
   */
  async down(_queryRunner: QueryRunner): Promise<void> {
    // Nothing to do: see above.
  }
}
