#!/usr/bin/env node
/**
 * What the coach's in-match commands do (logic.md 7.10 DO), on pairs: the same
 * frames played with and without the command.
 *
 *   node scripts/sim-coach.js --matches 40 --workers 2
 *
 * Options:
 *   --matches N   matches to branch from (default 40)
 *   --seed S      batch seed (default 20261216)
 *   --workers K   parallel child processes (default 2)
 *   --starts A,B  frames to branch at (default 60,130,230,300)
 *   --frames F    frames played in each arm (default: as long as a shout lasts)
 *   --after A     frames skipped first, to look at the time after a shout (default 0)
 *   --arms LIST   push_up,keep_ball,press_now and f1..f6 for a formation (default: the shouts)
 *   --json FILE   also write the pairs
 *   --review 1    instead: how far apart the two windows of a change review (PH2)
 *                 lie when nothing is changed, and what PH3 would say of them
 */
const path = require("node:path");
const fs = require("node:fs");
const { fork } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");
process.env.NODE_PATH = ROOT;
require("node:module").Module._initPaths();
require("ts-node").register({ transpileOnly: true, project: path.join(ROOT, "tsconfig.json") });

const MATCH = path.join(ROOT, "src/modules/match");
const { createBatchMatchup } = require(path.join(MATCH, "simulation-lab/sim-batch.ts"));
const { createSimReplay, replayMatch } = require(path.join(MATCH, "simulation-lab/sim-runner.ts"));
const { compareCoachArms, computeCoachWindow, playOnFrom } = require(
  path.join(MATCH, "simulation-lab/sim-coach-metrics.ts"),
);
const { SHOUT_BALANCE } = require(path.join(MATCH, "match-shout.util.ts"));
const { advanceCoachView, judgeReview } = require(path.join(MATCH, "match-coach-view.util.ts"));

function parseArgs(argv) {
  const args = {
    matches: 40,
    seed: 20261216,
    workers: 2,
    starts: [60, 130, 230, 300],
    frames: SHOUT_BALANCE.durationFrames,
    after: 0,
    arms: ["push_up", "keep_ball", "press_now"],
    json: null,
    review: 0,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const value = argv[i + 1];
    if (argv[i] === "--starts") args.starts = value.split(",").map(Number);
    else if (argv[i] === "--arms") args.arms = value.split(",");
    else if (argv[i] === "--json") args.json = path.resolve(value);
    else if (argv[i].slice(2) in args) args[argv[i].slice(2)] = Number(value);
    else throw new Error(`Unknown option ${argv[i]}`);
    i += 1;
  }
  return args;
}

function commandOf(arm, side, frameId) {
  return /^f[1-6]$/.test(arm)
    ? { type: "formation", side, frameId, payload: { formation: Number(arm[1]), startFormation: null } }
    : { type: "shout", side, frameId, payload: { shout: arm } };
}

/** Reviews opened on a match in which nobody changed anything: what chance alone shows. */
function runReviews(args, timeline, index) {
  return args.starts.flatMap((start, position) => {
    if (start + 1 >= timeline.length) return [];
    const side = (index + position) % 2 ? "away" : "home";
    const none = { homeLineup: [], awayLineup: [] };
    let view = null;
    for (const snapshot of timeline) {
      const commands =
        snapshot.frameId === start + 1 ? [commandOf("keep_ball", side, snapshot.frameId)] : [];
      view = advanceCoachView(view, { snapshot, commands, before: none, after: none });
      if (view[side].review?.status === "done") break;
    }
    const review = view[side].review;
    return review?.status === "done" && review.reason !== "short"
      ? [{ index, start, side, ...review }]
      : [];
  });
}

function reportReviews(rows) {
  const spread = (values) => {
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1);
    return `${mean.toFixed(3)} ± ${Math.sqrt(variance).toFixed(3)}`;
  };
  const full = rows.filter((row) => row.minutes === 10);
  console.log(`${rows.length} reviews without a change, ${full.length} of ten minutes`);
  console.log(`  possession  ${spread(full.map((row) => row.after.possession - row.before.possession))}`);
  console.log(`  territory   ${spread(full.map((row) => row.after.territory - row.before.territory))}`);
  console.log(
    `  shots       ${spread(
      full.map((row) => row.after.shots - row.after.shotsAgainst - row.before.shots + row.before.shotsAgainst),
    )}`,
  );
  for (const purpose of ["tactics", "push_up", "keep_ball", "press_now"]) {
    const told = rows.map((row) => judgeReview(row.before, row.after, row.minutes, purpose));
    const share = (verdict) =>
      ((told.filter((item) => item.verdict === verdict).length / told.length) * 100).toFixed(1);
    console.log(
      `  ${purpose.padEnd(10)} score ${spread(told.map((item) => item.score))}` +
        `  better ${share("better")} %  worse ${share("worse")} %  unclear ${share("unclear")} %`,
    );
  }
}

function runMatch(args, index) {
  const matchup = createBatchMatchup(args, index);
  const replay = createSimReplay({
    home: matchup.home,
    away: matchup.away,
    simulationSeed: matchup.simulationSeed,
  });
  const { timeline } = replayMatch(replay);
  if (args.review) return runReviews(args, timeline, index);
  const rows = [];
  for (const [position, start] of args.starts.entries()) {
    if (start + args.after + args.frames >= timeline.length) continue;
    // Both sides take turns.
    const side = (index + position) % 2 ? "away" : "home";
    const measure = (frames) =>
      computeCoachWindow(args.after ? frames[args.after - 1] : timeline[start], frames.slice(args.after), side);
    const base = measure(timeline.slice(start + 1, start + 1 + args.after + args.frames));
    for (const arm of args.arms) {
      const played = playOnFrom({
        replay,
        timeline,
        frameId: start,
        frames: args.after + args.frames,
        commands: [commandOf(arm, side, start + 1)],
      });
      rows.push({ index, start, side, arm, base, measured: measure(played) });
    }
  }
  return rows;
}

if (process.send && process.argv[2] === "--child") {
  process.on("message", ({ args, indexes }) => {
    const rows = indexes.flatMap((index) => runMatch(args, index));
    process.send(rows, () => process.exit(0));
  });
} else {
  const args = parseArgs(process.argv.slice(2));
  const indexes = Array.from({ length: args.matches }, (_, index) => index);
  const jobs = Array.from({ length: args.workers }, (_, worker) =>
    new Promise((resolve, reject) => {
      const child = fork(__filename, ["--child"], { serialization: "advanced" });
      child.on("message", resolve);
      child.on("error", reject);
      child.send({ args, indexes: indexes.filter((index) => index % args.workers === worker) });
    }),
  );
  Promise.all(jobs).then((results) => {
    const rows = results.flat();
    if (args.json) fs.writeFileSync(args.json, JSON.stringify(rows));
    if (args.review) {
      reportReviews(rows);
      return;
    }
    for (const arm of args.arms) {
      const pairs = rows
        .filter((row) => row.arm === arm)
        .map((row) => ({ base: row.base, arm: row.measured }));
      console.log(`\n${arm}: ${pairs.length} pairs of ${args.frames} frames${args.after ? `, ${args.after} frames after the command` : ""}`);
      for (const [key, value] of Object.entries(compareCoachArms(pairs))) {
        console.log(
          `  ${key.padEnd(22)} ${value.base.toFixed(3).padStart(8)} -> ${value.arm.toFixed(3).padStart(8)}` +
            `  ${value.diff >= 0 ? "+" : ""}${value.diff.toFixed(3)} (± ${value.se.toFixed(3)}, ${(value.diff / (value.se || 1)).toFixed(1)} se)`,
        );
      }
    }
  });
}
