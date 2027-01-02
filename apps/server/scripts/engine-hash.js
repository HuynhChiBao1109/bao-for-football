/**
 * Prints a short hash of the match engine's source (src/modules/match and the
 * player modules it reads). Every result in the test log of plan.md names the
 * hash it was measured on: the same hash means the result still holds and the
 * batch does not have to be run again.
 *
 *   npm run sim:hash
 */
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const files = [];
const collect = (folder) => {
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) collect(full);
    else if (entry.name.endsWith(".ts")) files.push(full);
  }
};
collect(path.join(root, "src/modules/match"));
collect(path.join(root, "src/modules/player"));

const hash = crypto.createHash("sha256");
for (const file of files.sort()) {
  hash.update(path.relative(root, file).replace(/\\/g, "/"));
  // Line endings differ between checkouts, the engine does not.
  hash.update(fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n"));
}
console.log(hash.digest("hex").slice(0, 12));
