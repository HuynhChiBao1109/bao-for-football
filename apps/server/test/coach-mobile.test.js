/**
 * logic.md 7.10: the app's reading of `match:coach` (apps/mobile
 * src/lib/coachReport.ts) against the server's words and numbers.
 *
 * Run: node --test test/coach-mobile.test.js
 */
const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const { loadMobileModule, setMobileLanguage } = require("./helpers/mobile-module");
const { MATCH_SHOUTS, SHOUT_BALANCE } = require("../src/modules/match/match-shout.util.ts");
const { TEAM_IDEAS } = require("../src/modules/match/match-team-read.util.ts");
const { ETeamFormation } = require("../src/modules/team/enums/team-formation.enum.ts");

const app = loadMobileModule("lib/coachReport.ts");
const { tryT } = loadMobileModule("i18n/translate.ts");

const report = (over = {}) => ({
  side: "home",
  formation: 1,
  idea: null,
  shout: null,
  shoutReadyFrame: null,
  review: null,
  ...over,
});
const entry = (frameId, over, runId = "r1") => ({
  runId,
  frameId,
  report: app.normalizeCoachReport(report(over)),
});
const review = (over = {}) => ({
  id: "c1",
  type: "shout",
  shout: "push_up",
  frameId: 10,
  clockLabel: "20:00",
  status: "running",
  minutes: 10,
  before: null,
  after: null,
  ...over,
});

test("the app knows the server's shouts, formations and wait", () => {
  assert.deepEqual([...app.COACH_SHOUTS], [...MATCH_SHOUTS]);
  assert.equal(app.SHOUT_COOLDOWN_FRAMES, SHOUT_BALANCE.cooldownFrames);
  app.COACH_FORMATIONS.forEach((label, index) =>
    assert.equal(ETeamFormation[`F${label.replace(/-/g, "")}`], index + 1),
  );
});

test("YD4: every idea has words in both languages, with its side", () => {
  for (const language of ["vi", "en"]) {
    setMobileLanguage(language);
    for (const kind of TEAM_IDEAS) {
      for (const flank of [-1, 0, 1]) {
        const { idea } = app.normalizeCoachReport(report({ idea: { kind, flank } }));
        assert.ok(tryT(app.ideaKey(idea)), `${kind} ${flank}`);
      }
    }
  }
  setMobileLanguage("vi");
  assert.equal(tryT(app.ideaKey({ kind: "overload_flank", flank: -1 })), "Đang dồn biên trái");
});

test("a message waits for its frame; the old ones and those of another run go", () => {
  let entries = app.addCoachEntry([], entry(10, { formation: 1 }), 10);
  entries = app.addCoachEntry(entries, entry(14, { formation: 2 }), 11);
  assert.equal(app.coachEntryAt(entries, "r1", 12).report.formation, "4-4-2");
  assert.equal(app.coachEntryAt(entries, "r1", 14).report.formation, "4-3-3");
  // The answer of GET may come after a later message.
  entries = app.addCoachEntry(entries, entry(12, { formation: 3 }), 12);
  assert.deepEqual(entries.map((item) => item.frameId), [12, 14]);
  entries = app.addCoachEntry(entries, entry(0, {}, "r2"), 0);
  assert.deepEqual(entries.map((item) => item.runId), ["r2"]);
  assert.equal(app.coachEntryAt(entries, "r1", 20), null);
});

test("PH: the bar tells the change, then the idea, then the result, then the idea", () => {
  let entries = app.addCoachEntry([], entry(10, { review: review() }), 10);
  const subject = (frame) => app.barSubject(app.coachEntryAt(entries, "r1", frame), frame);
  assert.equal(subject(11), "change");
  assert.equal(subject(30), "idea");
  const done = review({ status: "done", verdict: "unclear", reason: "close" });
  entries = app.addCoachEntry(entries, entry(52, { review: done }), 51);
  assert.equal(subject(53), "result");
  // Later messages with the same result do not tell it anew.
  entries = app.addCoachEntry(entries, entry(70, { review: done, idea: { kind: "keep", flank: 0 } }), 70);
  assert.equal(subject(71), "result");
  assert.equal(subject(90), "idea");
});

test("HH3: the wait in match minutes", () => {
  assert.equal(app.shoutWaitMinutes(null, 10), 0);
  assert.equal(app.shoutWaitMinutes(90, 90), 0);
  assert.equal(app.shoutWaitMinutes(91, 90), 1);
  assert.equal(app.shoutWaitMinutes(170, 90), 20);
});

test("words the app does not know are left out, not shown raw", () => {
  const odd = app.normalizeCoachReport(
    report({
      formation: 9,
      idea: { kind: "dance", flank: 1 },
      shout: { kind: "sing" },
      review: review({ type: "tactics", effects: [{ key: "line", direction: 1 }, { key: "mood", direction: 1 }] }),
    }),
  );
  assert.equal(odd.formation, null);
  assert.equal(odd.idea, null);
  assert.equal(odd.shout, null);
  assert.deepEqual(odd.review.effects, [{ key: "line", direction: 1 }]);
  assert.equal(app.normalizeCoachReport(null), null);
});
