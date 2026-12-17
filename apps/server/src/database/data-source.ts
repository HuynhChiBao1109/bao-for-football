import "reflect-metadata";
import { existsSync, realpathSync } from "fs";
import Module = require("module");
import { config } from "dotenv";
import { delimiter, resolve } from "path";
import { DataSource } from "typeorm";

/**
 * Data source of the TypeORM CLI (`npm run migration:run`, `migration:show`, …).
 * The app itself connects through app.module.ts.
 */

// apps/server, worked out from this file so the CLI behaves the same whatever
// folder it is started from. realpath gives the path as stored on disk ("C:\…"),
// the form TypeORM's entity glob returns too.
const serverRoot = realpathSync.native(resolve(__dirname, "../.."));

// The same .env files as the app (app.module.ts): apps/server first, then the
// folders above it. dotenv never overwrites a value that is already set.
[resolve(serverRoot, ".env"), resolve(serverRoot, "../.env"), resolve(serverRoot, "../../.env")]
  .filter((path) => existsSync(path))
  .forEach((path) => config({ path }));

// Entities import each other as "src/…" (tsconfig baseUrl). Resolve those from
// the same root as the entity glob below: on Windows, started from "c:\…", the
// imports resolved to "c:\…" while the glob returned "C:\…", the same entity was
// loaded twice and TypeORM failed with "Entity metadata … was not found".
process.env.NODE_PATH = [serverRoot, process.env.NODE_PATH].filter(Boolean).join(delimiter);
(Module as unknown as { _initPaths: () => void })._initPaths();

export default new DataSource({
  type: "mysql",
  host: process.env.MYSQL_HOST,
  port: Number(process.env.MYSQL_PORT),
  username: process.env.MYSQL_USER,
  password: process.env.MYSQL_PASSWORD,
  database: process.env.MYSQL_DATABASE,
  entities: [serverRoot + "/src/modules/**/entities/*{.ts,.js}"],
  // Only the numbered migrations: migrate.js in the same folder is the seed
  // script and starts writing to the database as soon as it is loaded.
  migrations: [__dirname + "/migrations/[0-9]*{.ts,.js}"],
  synchronize: false,
});
