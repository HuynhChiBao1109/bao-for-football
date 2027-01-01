#!/usr/bin/env node
/**
 * Batch match simulation (plan.md, Phase 0.1 / 0.3).
 *
 *   npm run sim:batch                         # 200 matches, compare with the baseline
 *   npm run sim:batch -- --matches 40         # quicker run
 *   npm run sim:baseline                      # re-record test/fixtures/sim-baseline.json
 *
 * Options:
 *   --matches N        number of matches (default 200)
 *   --seed S           batch seed (default 20261216); same seed => same matches
 *   --workers K        parallel child processes (default: CPU count - 1, max 8)
 *   --out FILE         JSON report path (default tmp/sim-report-<date>.json)
 *   --compare FILE     baseline to compare against (default test/fixtures/sim-baseline.json)
 *   --no-compare       skip the baseline comparison
 *   --save-baseline    write this run as the new baseline (to --compare path)
 *   --tolerance T      relative change that flags a metric (default 0.15)
 *   --fail-on-diff     exit with code 1 when a metric exceeds the tolerance
 *   --skill-rate R     share of outfield players with a skill (default 0.45);
 *                      0 = only ordinary players, as in real matches (logic.md 8.0)
 *   --styles A,B       coach play styles of home and away (logic.md 7.7): a style,
 *                      "none" or "mix" (the six styles spread over the batch)
 *   --style-matrix N   every ordered pair of the six styles plays N matches at
 *                      equal strength (36 × N matches; --matches is ignored)
 *   --player-styles    every player gets a player style from his stats (logic.md 5.10)
 *   --instructions FILE          individual instructions for the home side
 *                      (logic.md 7.8 IM2): a JSON object keyed by "*", a position
 *                      group (CB, FB, CDM, CM, CAM, W, ST) or a lineup role (LB, ...),
 *                      each value a PlayerInstructions object
 *   --instructions-control       with --instructions: measure the same players but
 *                      give nobody an instruction (the control arm of an A/B)
 *   --instructions-compare FILE  the report of the other arm: prints the A/B table
 *   --subs             both teams get a bench of seven and the AI coach makes their
 *                      substitutions (logic.md 7.9 GD5); without it no team has a bench
 */
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");
const { fork, execSync } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");
process.env.NODE_PATH = ROOT;
require("node:module").Module._initPaths();
require("ts-node").register({ transpileOnly: true, project: path.join(ROOT, "tsconfig.json") });

const LAB = path.join(ROOT, "src/modules/match/simulation-lab");
const { runBatchMatch } = require(path.join(LAB, "sim-batch.ts"));
const { buildDefenceReport, printDefenceReport } = require(path.join(LAB, "sim-defence-metrics.ts"));
const { buildStyleReport } = require(path.join(LAB, "sim-style-report.ts"));
const { aggregateMetrics, checkTargets, compareToBaseline } = require(
  path.join(LAB, "sim-metrics.ts"),
);
const { buildAttackReport } = require(path.join(LAB, "sim-attack-metrics.ts"));
const { compareInstructionArms } = require(path.join(LAB, "sim-instruction-metrics.ts"));

const DEFAULT_BASELINE = path.join(ROOT, "test/fixtures/sim-baseline.json");

function parseArgs(argv) {
  const args = {
    matches: 200,
    seed: 20261216,
    workers: Math.max(1, Math.min(8, (os.availableParallelism?.() ?? os.cpus().length) - 1)),
    out: null,
    compare: DEFAULT_BASELINE,
    saveBaseline: false,
    tolerance: 0.15,
    failOnDiff: false,
    worker: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    const next = () => argv[++i];
    if (key === "--matches") args.matches = Number(next());
    else if (key === "--seed") args.seed = Number(next());
    else if (key === "--workers") args.workers = Math.max(1, Number(next()));
    else if (key === "--out") args.out = path.resolve(next());
    else if (key === "--compare") args.compare = path.resolve(next());
    else if (key === "--no-compare") args.compare = null;
    else if (key === "--save-baseline") args.saveBaseline = true;
    else if (key === "--tolerance") args.tolerance = Number(next());
    else if (key === "--fail-on-diff") args.failOnDiff = true;
    else if (key === "--skill-rate") args.skillRate = Number(next());
    else if (key === "--styles") args.styles = String(next()).split(",").map((item) => item.trim());
    else if (key === "--style-matrix") args.styleMatrix = Number(next());
    else if (key === "--player-styles") args.playerStyles = true;
    else if (key === "--instructions") args.instructions = path.resolve(next());
    else if (key === "--instructions-control") args.instructionsControl = true;
    else if (key === "--instructions-compare") args.instructionsCompare = path.resolve(next());
    else if (key === "--subs") args.subs = true;
    else if (key === "--worker") args.worker = true;
    else throw new Error(`Unknown option ${key}`);
  }
  if (!Number.isInteger(args.matches) || args.matches < 1)
    throw new Error("--matches must be >= 1");
  if (!Number.isFinite(args.seed)) throw new Error("--seed must be a number");
  if (args.skillRate !== undefined && !(args.skillRate >= 0 && args.skillRate <= 1))
    throw new Error("--skill-rate must be between 0 and 1");
  if (args.styles) {
    if (args.styles.length === 1) args.styles.push(args.styles[0]);
    if (args.styles.length !== 2) throw new Error("--styles takes two values: home,away");
  }
  if (args.styleMatrix !== undefined) {
    if (!Number.isInteger(args.styleMatrix) || args.styleMatrix < 1)
      throw new Error("--style-matrix must be >= 1");
    args.matches = 36 * args.styleMatrix;
  }
  if ((args.instructionsControl || args.instructionsCompare) && !args.instructions)
    throw new Error("--instructions-control and --instructions-compare need --instructions");
  return args;
}

// --- worker side ------------------------------------------------------------

function runWorker() {
  process.on("message", ({ config, indices }) => {
    for (const index of indices) {
      process.send({ type: "record", record: runBatchMatch(config, index) });
    }
    process.send({ type: "done" });
  });
}

// --- parent side ------------------------------------------------------------

function runShards(config, workers) {
  const indices = Array.from({ length: config.matches }, (_, index) => index);
  const shardCount = Math.min(workers, indices.length);
  const records = new Array(config.matches);
  let completed = 0;
  const startedAt = Date.now();

  return Promise.all(
    Array.from({ length: shardCount }, (_, shard) => {
      const shardIndices = indices.filter((index) => index % shardCount === shard);
      return new Promise((resolve, reject) => {
        const child = fork(__filename, ["--worker"], {
          stdio: ["ignore", "inherit", "inherit", "ipc"],
        });
        child.on("message", (message) => {
          if (message.type === "record") {
            records[message.record.matchup.index] = message.record;
            completed += 1;
            if (completed % 10 === 0 || completed === config.matches) {
              const seconds = ((Date.now() - startedAt) / 1000).toFixed(0);
              process.stderr.write(`  ${completed}/${config.matches} trận (${seconds}s)\n`);
            }
          } else if (message.type === "done") {
            child.disconnect();
            resolve();
          }
        });
        child.on("exit", (code) => {
          if (code) reject(new Error(`worker ${shard} exited with code ${code}`));
        });
        child.on("error", reject);
        child.send({ config, indices: shardIndices });
      });
    }),
  ).then(() => records);
}

function gitCommit() {
  try {
    return execSync("git rev-parse --short HEAD", {
      cwd: ROOT,
      stdio: ["ignore", "pipe", "ignore"],
    })
      .toString()
      .trim();
  } catch {
    return null;
  }
}

function localDate() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function fmt(value) {
  if (typeof value !== "number") return String(value);
  return Number.isInteger(value) ? String(value) : value.toFixed(3);
}

function printReport(report, diffs, baseline) {
  const { aggregate, targets } = report;
  console.log(
    `\n=== Batch: ${aggregate.matches} trận, seed ${report.config.seed}, commit ${report.gitCommit ?? "?"} ===`,
  );
  if (aggregate.unfinishedMatches) {
    console.log(`!! ${aggregate.unfinishedMatches} trận không tới MATCH_END`);
  }

  console.log("\n-- Mục tiêu bóng đá (plan.md 0.1) --");
  console.table(
    targets.map((t) => ({
      "Chỉ số": t.label,
      "Giá trị": fmt(t.value),
      "Mục tiêu": `${t.min} – ${t.max}`,
      "": t.ok ? "OK" : "LỆCH",
    })),
  );

  console.log("-- Trung bình mỗi trận --");
  console.table(
    Object.fromEntries(Object.entries(aggregate.perMatch).map(([k, v]) => [k, { value: fmt(v) }])),
  );
  console.table(
    Object.fromEntries(Object.entries(aggregate.ratios).map(([k, v]) => [k, { value: fmt(v) }])),
  );

  console.log("-- Phễu tấn công / trận (quyết định của người cầm bóng theo khoảng cách tới khung thành) --");
  const pm = aggregate.perMatch;
  console.table({
    "Tổng quyết định": { value: fmt(pm.carrierDecisions) },
    "Trong vòng cấm (≤16.5 m)": { value: fmt(pm.decisionsInBox) },
    "Sát vòng cấm (16.5–25 m)": { value: fmt(pm.decisionsNearBox) },
    "Tầm trung (25–35 m)": { value: fmt(pm.decisionsMidRange) },
    "Quyết định sút": { value: fmt(pm.shootDecisions) },
  });
  console.log("-- Lý do loại phương án sút / trận --");
  console.table(
    Object.fromEntries(
      Object.entries(aggregate.shotRejectionsPerMatch ?? {}).map(([k, v]) => [k, { value: fmt(v) }]),
    ),
  );

  console.log("-- Kích hoạt skill / trận --");
  console.table(
    Object.fromEntries(
      Object.entries(aggregate.skillActivationsPerMatch).map(([k, v]) => [
        k,
        { value: fmt(v), "": v === 0 ? "KHÔNG BAO GIỜ" : "" },
      ]),
    ),
  );

  console.log("-- Khoảng cách sút trung bình theo vai trò (m) --");
  const roleOrder = ["ST", "W", "CM", "DM", "FB", "CB", "GK"];
  console.table(
    roleOrder
      .filter((role) => aggregate.shotDistanceByRole[role])
      .map((role) => ({
        role,
        shots: aggregate.shotDistanceByRole[role].shots,
        avgMeters: aggregate.shotDistanceByRole[role].avgMeters,
      })),
  );

  if (baseline) {
    // A control arm applies nothing: its matches are the plain batch's.
    const appliedInstructions = (config) =>
      config?.instructions && !config.instructionsControl ? config.instructions : null;
    const sameConfig =
      JSON.stringify(appliedInstructions(baseline.config)) ===
        JSON.stringify(appliedInstructions(report.config)) &&
      baseline.config?.seed === report.config.seed &&
      baseline.config?.matches === report.config.matches &&
      baseline.config?.skillRate === report.config.skillRate &&
      JSON.stringify(baseline.config?.styles ?? null) === JSON.stringify(report.config.styles ?? null) &&
      (baseline.config?.styleMatrix ?? null) === (report.config.styleMatrix ?? null) &&
      Boolean(baseline.config?.playerStyles) === Boolean(report.config.playerStyles) &&
      Boolean(baseline.config?.subs) === Boolean(report.config.subs);
    const sameHashes =
      sameConfig &&
      JSON.stringify(baseline.finalFrameHashes) === JSON.stringify(report.finalFrameHashes);
    console.log(
      `-- So với baseline (commit ${baseline.gitCommit ?? "?"}, ${baseline.createdAt}) --`,
    );
    if (sameConfig) {
      console.log(
        sameHashes
          ? "Hash mọi trận GIỐNG HỆT baseline (không đổi hành vi)."
          : "Hash trận KHÁC baseline (hành vi engine đã thay đổi).",
      );
    } else {
      console.log(
        "Cấu hình (seed / số trận / skill-rate / lối chơi) khác baseline: chỉ so được chỉ số, không so hash.",
      );
    }
    const exceeded = diffs.filter((d) => d.exceeded);
    if (!exceeded.length) {
      console.log(`Không chỉ số nào lệch quá ${report.config.tolerance * 100}%.`);
    } else {
      console.table(
        exceeded.map((d) => ({
          metric: d.metric,
          baseline: fmt(d.baseline),
          current: fmt(d.current),
          change: d.change === null ? "mới" : `${(d.change * 100).toFixed(1)}%`,
        })),
      );
    }
  }
}

function printStyleReport(styleReport) {
  console.log("\n-- Lối chơi HLV (logic.md 7.7): chỉ số đặc trưng / đội / trận --");
  console.table(
    styleReport.rows.map((row) => ({
      style: row.style,
      n: row.teamMatches,
      "điểm%": fmt(row.winShare),
      bàn: fmt(row.goals),
      thủng: fmt(row.goalsAgainst),
      sút: fmt(row.shots),
      "giữ bóng": fmt(row.possession),
      "chuyền%": fmt(row.passCompletion),
      "bóng dài%": fmt(row.longBallShare),
      tạt: fmt(row.crosses),
      "hàng thủ m": fmt(row.defensiveLineM),
      "dâng m": fmt(row.highLineM),
      "đoạt cao": fmt(row.highRegains),
      "đoạt→sút": fmt(row.regainShots),
      "đoạt→sút s": fmt(row.regainToShotSeconds),
      "đoạt→sút ch": fmt(row.regainToShotPasses),
      "phía bóng": fmt(row.ballSidePlayers),
      "rộng m": fmt(row.widthM),
    })),
  );
  const styles = Object.keys(styleReport.matrix);
  if (styles.some((style) => Object.keys(styleReport.matrix[style]).length)) {
    console.log("-- Ma trận: điểm của hàng gặp cột (thắng 1, hoà 0,5) --");
    console.table(
      Object.fromEntries(
        styles.map((a) => [
          a,
          Object.fromEntries(
            styles.map((b) => [b, styleReport.matrix[a][b] ? fmt(styleReport.matrix[a][b].share) : "-"]),
          ),
        ]),
      ),
    );
  }
}

/** logic.md 7.8 IM2: the instructed players against the same players without the instruction. */
function printInstructionReport(report, other) {
  const own = report.instructionReport;
  console.log(
    `\n-- Chỉ đạo cá nhân (logic.md 7.8): ${own.control ? "nhánh đối chứng (không áp chỉ đạo)" : "nhánh có chỉ đạo"}, ` +
      `${JSON.stringify(own.plan)} --`,
  );
  const tracked = own.perMatch.reduce((sum, item) => sum + (item?.players ?? 0), 0);
  console.log(`Cầu thủ được đo: ${(tracked / Math.max(1, own.perMatch.length)).toFixed(2)} / trận.`);
  if (!other?.instructionReport) return;
  if (Boolean(other.instructionReport.control) === Boolean(own.control)) {
    console.log("Hai báo cáo cùng một nhánh: cần một nhánh đối chứng và một nhánh có chỉ đạo.");
    return;
  }
  const control = own.control ? own.perMatch : other.instructionReport.perMatch;
  const treated = own.control ? other.instructionReport.perMatch : own.perMatch;
  console.table(
    compareInstructionArms(control, treated)
      .filter((row) => row.matches > 0 && (row.control !== 0 || row.treated !== 0))
      .map((row) => ({
        "Chỉ số": row.label,
        n: row.matches,
        "Đối chứng": fmt(row.control),
        "Có chỉ đạo": fmt(row.treated),
        "Chênh": `${row.difference >= 0 ? "+" : ""}${row.difference.toFixed(3)} ± ${row.standardError.toFixed(3)}`,
        "Tỉ lệ": row.ratio == null ? "-" : `× ${row.ratio.toFixed(2)}`,
      })),
  );
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.worker) return runWorker();

  const config = { matches: args.matches, seed: args.seed };
  if (args.skillRate !== undefined) config.skillRate = args.skillRate;
  if (args.styles) config.styles = args.styles;
  if (args.styleMatrix) config.styleMatrix = args.styleMatrix;
  if (args.playerStyles) config.playerStyles = true;
  if (args.instructions) {
    config.instructions = JSON.parse(fs.readFileSync(args.instructions, "utf8"));
    if (args.instructionsControl) config.instructionsControl = true;
  }
  if (args.subs) config.subs = true;
  const startedAt = Date.now();
  process.stderr.write(
    `Chạy ${config.matches} trận với ${Math.min(args.workers, config.matches)} worker...\n`,
  );
  const records = await runShards(config, args.workers);
  const unfinishedMatches = records.filter((record) => !record.finished).length;
  const aggregate = aggregateMetrics(
    records.map((record) => record.metrics),
    { unfinishedMatches },
  );

  const report = {
    createdAt: new Date().toISOString(),
    gitCommit: gitCommit(),
    durationSeconds: Math.round((Date.now() - startedAt) / 1000),
    config: { ...config, tolerance: args.tolerance },
    aggregate,
    targets: checkTargets(aggregate),
    defenceReport: buildDefenceReport(records.map((record) => record.defenceMetrics)),
    attack: buildAttackReport(records.map((record) => record.attackMetrics)),
    finalFrameHashes: records.map((record) => record.finalFrameHash),
    ...(config.styles || config.styleMatrix ? { styleReport: buildStyleReport(records) } : {}),
    ...(config.instructions
      ? {
          instructionReport: {
            plan: config.instructions,
            control: Boolean(config.instructionsControl),
            perMatch: records.map((record) => record.instructionMetrics ?? null),
          },
        }
      : {}),
    matches: records.map((record) => ({
      ...record.matchup,
      finished: record.finished,
      score: `${record.metrics.homeGoals}-${record.metrics.awayGoals}`,
      shots: record.metrics.shots,
      fouls: record.metrics.fouls,
      frames: record.metrics.frames,
    })),
  };

  const out = args.out ?? path.join(ROOT, "tmp", `sim-report-${localDate()}.json`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(report, null, 2));

  let baseline = null;
  let diffs = [];
  if (args.compare && !args.saveBaseline && fs.existsSync(args.compare)) {
    baseline = JSON.parse(fs.readFileSync(args.compare, "utf8"));
    diffs = compareToBaseline(baseline.aggregate, aggregate, { tolerance: args.tolerance });
  }

  printReport(report, diffs, baseline);
  printDefenceReport(report.defenceReport);
  console.log("-- Tấn công (logic.md 25.58) --");
  console.table(report.attack);
  if (report.styleReport) printStyleReport(report.styleReport);
  if (report.instructionReport) {
    printInstructionReport(
      report,
      args.instructionsCompare ? JSON.parse(fs.readFileSync(args.instructionsCompare, "utf8")) : null,
    );
  }
  console.log(`\nBáo cáo: ${out} (${report.durationSeconds}s)`);

  if (args.saveBaseline) {
    const target = args.compare ?? DEFAULT_BASELINE;
    const { matches: _matches, ...baselineReport } = report;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, JSON.stringify(baselineReport, null, 2) + "\n");
    console.log(`Đã ghi baseline: ${target}`);
  }

  if (args.failOnDiff && diffs.some((d) => d.exceeded)) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
