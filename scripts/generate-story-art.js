#!/usr/bin/env node
/**
 * logic.md 1.8 S14: regenerates every Story portrait and background from
 * story/art/manifest.json.
 *
 *   node scripts/generate-story-art.js            portraits + backgrounds
 *   node scripts/generate-story-art.js portraits  only story/art/characters
 *   node scripts/generate-story-art.js scenes     only story/art/scenes
 *   node scripts/generate-story-art.js prompts    only story/art/prompts (image-generator prompts)
 *
 * Hand-made art is never overwritten: put it next to the generated file with
 * the same name as .webp or .png, and the server uses it first.
 */
const { spawnSync } = require("node:child_process");
const path = require("node:path");

const parts = {
  portraits: path.join(__dirname, "story-art", "portraits.js"),
  scenes: path.join(__dirname, "story-art", "scenes.js"),
  prompts: path.join(__dirname, "story-art", "prompts.js"),
};

const wanted = process.argv.slice(2);
const names = wanted.length ? wanted : Object.keys(parts);
let failed = false;
for (const name of names) {
  const script = parts[name];
  if (!script) {
    console.error(`Không có phần "${name}" (có: ${Object.keys(parts).join(", ")})`);
    failed = true;
    continue;
  }
  console.log(`> ${name}`);
  const result = spawnSync(process.execPath, [script], { stdio: "inherit", cwd: path.resolve(__dirname, "..") });
  if (result.status !== 0) failed = true;
}
process.exit(failed ? 1 : 0);
