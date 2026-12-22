const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const { evaluateBuildUpPass } = require("../src/modules/match/match-build-up.util.ts");
const {
  MIDFIELD_ROUTES,
  MIDFIELD_ROUTE_CODES,
  classifyMidfieldRoute,
  countBypassedOpponents,
  crossesMidfieldLine,
  evaluateCrowdSwitch,
  evaluateLinePass,
  evaluateMidfieldFeed,
  evaluateWideRun,
  funnelQuality,
  funnelRoll,
  getOpenBodyValue,
  getOpponentMidfieldLineY,
  isBallSideCrowded,
  isFeetPassToFreeMan,
} = require("../src/modules/match/match-midfield-routes.util.ts");

// Home attacks towards y = 4 (direction -1); its own goal is at y = 96.
const HOME = -1;

test("28.2: every route has a code and each action gets exactly one route", () => {
  assert.equal(new Set(MIDFIELD_ROUTES.map((route) => MIDFIELD_ROUTE_CODES[route])).size, MIDFIELD_ROUTES.length);
  const pass = (overrides) => classifyMidfieldRoute({ kind: "pass", passStyle: "short", ...overrides });

  assert.equal(classifyMidfieldRoute({ kind: "carry_ball" }), "carry");
  assert.equal(classifyMidfieldRoute({ kind: "dribble" }), "carry");
  assert.equal(classifyMidfieldRoute({ kind: "shoot" }), null);
  assert.equal(classifyMidfieldRoute({ kind: "hold" }), null);
  assert.equal(pass({ passStyle: "cross" }), null);

  // T1: the switch style, or any lofted ball far across that gains little ground.
  assert.equal(pass({ passStyle: "switch", passMeters: 40, forwardMeters: 20 }), "switch");
  assert.equal(pass({ passStyle: "long", passMeters: 30, forwardMeters: 10, lateralUnits: 38 }), "switch");
  // T8: the same long ball played up the pitch.
  assert.equal(pass({ passStyle: "long", passMeters: 34, forwardMeters: 30, lateralUnits: 12 }), "long");
  // T3: through ball and lob in behind.
  assert.equal(pass({ passStyle: "through", passMeters: 22, forwardMeters: 20 }), "through");
  assert.equal(pass({ passStyle: "lob", passMeters: 30, forwardMeters: 28 }), "through");
  // T6: one-two, one touch, or any pass inside a combination.
  assert.equal(pass({ passStyle: "one_two", passMeters: 9, forwardMeters: 4 }), "wall");
  assert.equal(pass({ passMeters: 9, forwardMeters: 8, isCombination: true }), "wall");
  // T7: back or square to a player behind the ball.
  assert.equal(pass({ passStyle: "back", passMeters: 12, forwardMeters: -10, receiverRole: "CB" }), "recycle");
  assert.equal(pass({ passMeters: 14, forwardMeters: 1, receiverRole: "LCM" }), "recycle");
  // A square ball to a forward is not a recycle.
  assert.equal(pass({ passMeters: 14, forwardMeters: 1, receiverRole: "ST", targetX: 50 }), "short");
  // T2: a ground pass that takes two opponents out, or crosses their midfield line.
  assert.equal(pass({ passMeters: 18, forwardMeters: 16, receiverRole: "CAM", bypassedOpponents: 2 }), "line_pass");
  assert.equal(pass({ passMeters: 14, forwardMeters: 12, receiverRole: "CAM", crossesMidfieldLine: true }), "line_pass");
  assert.equal(pass({ passMeters: 14, forwardMeters: 12, receiverRole: "CAM", bypassedOpponents: 1, targetX: 50 }), "short");
  // T4: short to the full-back or winger outside the central lane.
  assert.equal(pass({ passMeters: 15, forwardMeters: 8, receiverRole: "RB", targetX: 84 }), "wide_combo");
  assert.equal(pass({ passMeters: 15, forwardMeters: 8, receiverRole: "RW", targetX: 55 }), "short");
  assert.equal(pass({ passMeters: 15, forwardMeters: 8, receiverRole: "CM", targetX: 84 }), "short");
});

test("MF7: packing counts the opponents a forward pass takes out of the game", () => {
  const from = { x: 50, y: 70 };
  const to = { x: 54, y: 48 };
  const opponents = [
    { x: 48, y: 62 }, // between the two, on the line: bypassed
    { x: 60, y: 55 }, // between, 8 units from the line: bypassed
    { x: 80, y: 58 }, // between in depth but far from the line
    { x: 50, y: 40 }, // beyond the receiver
    { x: 50, y: 80 }, // behind the passer
  ];
  assert.equal(countBypassedOpponents({ from, to, direction: HOME, opponents }), 2);
  // The same pass played backwards, or square, bypasses nobody.
  assert.equal(countBypassedOpponents({ from: to, to: from, direction: HOME, opponents }), 0);
  assert.equal(countBypassedOpponents({ from, to: { x: 80, y: 69 }, direction: HOME, opponents }), 0);
  // Away attacks the other way: mirrored points give the same count.
  const mirror = (point) => ({ x: 100 - point.x, y: 100 - point.y });
  assert.equal(
    countBypassedOpponents({ from: mirror(from), to: mirror(to), direction: 1, opponents: opponents.map(mirror) }),
    2,
  );
});

test("MF2 / MF7: the opponents' midfield line is the median of their midfielders", () => {
  const opponents = [
    { role: "GK", position: { x: 50, y: 5 } },
    { role: "CB", position: { x: 44, y: 22 } },
    { role: "CB", position: { x: 56, y: 22 } },
    { role: "CDM", position: { x: 50, y: 34 } },
    { role: "LCM", position: { x: 40, y: 40 } },
    { role: "CAM", position: { x: 50, y: 47 } },
    { role: "ST", position: { x: 50, y: 60 } },
  ];
  assert.equal(getOpponentMidfieldLineY(opponents), 40);
  // No midfielder on the pitch: the median of the outfield players.
  assert.equal(getOpponentMidfieldLineY(opponents.filter((item) => ["GK", "CB", "ST"].includes(item.role))), 22);
  assert.equal(getOpponentMidfieldLineY([{ role: "GK", position: { x: 50, y: 5 } }]), null);

  const lineY = 40;
  assert.equal(crossesMidfieldLine({ from: { x: 50, y: 52 }, to: { x: 50, y: 36 }, direction: HOME, lineY }), true);
  // Already behind the line, or stopping in front of it.
  assert.equal(crossesMidfieldLine({ from: { x: 50, y: 38 }, to: { x: 50, y: 30 }, direction: HOME, lineY }), false);
  assert.equal(crossesMidfieldLine({ from: { x: 50, y: 52 }, to: { x: 50, y: 41 }, direction: HOME, lineY }), false);
  assert.equal(crossesMidfieldLine({ from: { x: 50, y: 52 }, to: { x: 50, y: 36 }, direction: HOME, lineY: null }), false);
});

test("28.3: Q(stat) and the funnel's own deterministic draw", () => {
  assert.equal(funnelQuality(55), 0);
  assert.equal(funnelQuality(95), 1);
  assert.equal(funnelQuality(75), 0.5);
  assert.equal(funnelQuality(undefined), 0.25);
  const first = funnelRoll(123456);
  assert.equal(funnelRoll(123456), first);
  assert.notEqual(funnelRoll(123457), first);
  const draws = Array.from({ length: 4000 }, (_, index) => funnelRoll(index * 7919 + 13));
  assert.ok(draws.every((value) => value > 0 && value < 1));
  const mean = draws.reduce((sum, value) => sum + value, 0) / draws.length;
  assert.ok(mean > 0.47 && mean < 0.53, `mean ${mean}`);
});

test("MF3 / MF6: a ball received off the line of attack opens the body", () => {
  const from = { x: 50, y: 70 };
  // Straight ahead of the passer: back to goal.
  assert.equal(getOpenBodyValue(from, { x: 51, y: 58 }, HOME), 0.3);
  // 20 to 70 degrees off the line of attack: half-turned.
  assert.equal(getOpenBodyValue(from, { x: 62, y: 60 }, HOME), 1);
  // Square, or behind the ball: side-on.
  assert.equal(getOpenBodyValue(from, { x: 75, y: 68 }, HOME), 0.6);
  assert.equal(getOpenBodyValue(from, { x: 56, y: 78 }, HOME), 0.6);
  // Away attacks the other way.
  assert.equal(getOpenBodyValue({ x: 50, y: 30 }, { x: 38, y: 40 }, 1), 1);
});

test("MF6: the free midfielder is looked for first, a little more with vision", () => {
  const feed = (overrides = {}) =>
    evaluateMidfieldFeed({
      zone: "progress",
      carrierRole: "CM",
      receiverRole: "AM",
      receiverDuty: "advanced",
      isLofted: false,
      forwardMeters: 14,
      completion: 0.8,
      receiverGap: 9,
      receiverBetweenLines: true,
      openBody: 0.3,
      passerVision: 95,
      ...overrides,
    });
  // (a) the man between the lines.
  assert.deepEqual(feed(), { adjustment: 7, codes: ["MF6"] });
  assert.ok(Math.abs(feed({ passerVision: 55 }).adjustment - 4.2) < 1e-9, "everybody sees him");
  assert.ok(feed({ passerVision: 75 }).adjustment > feed({ passerVision: 55 }).adjustment);
  assert.ok(feed({ receiverGap: 6 }).adjustment < feed().adjustment, "less free, fewer points");
  assert.equal(feed({ receiverBetweenLines: false }).adjustment, 0);
  assert.equal(feed({ completion: 0.6 }).adjustment, 0);
  // Not marked men, high balls, passes back, or the final third (logic.md 28.6).
  assert.equal(feed({ receiverGap: 3 }).adjustment, 0);
  assert.equal(feed({ isLofted: true }).adjustment, 0);
  assert.equal(feed({ forwardMeters: -6 }).adjustment, 0);
  assert.equal(feed({ zone: "finish" }).adjustment, 0);
  // (b) a midfielder receiving half-turned.
  assert.equal(feed({ openBody: 1 }).adjustment, 11);
  assert.equal(feed({ openBody: 1, receiverBetweenLines: false }).adjustment, 4);
  // (c) from a defender: the free DM / CM before the flank.
  const fromBack = { carrierRole: "CB", receiverRole: "CM", receiverDuty: "connector", receiverBetweenLines: false };
  assert.equal(feed(fromBack).adjustment, 3);
  assert.equal(feed({ ...fromBack, carrierRole: "FB", openBody: 1 }).adjustment, 7);
  assert.equal(feed({ ...fromBack, completion: 0.7 }).adjustment, 0);
  assert.equal(feed({ ...fromBack, receiverRole: "W", receiverDuty: null }).adjustment, 0);
});

test("MF7: a ground pass to feet is worth the opponents it takes out", () => {
  const line = (overrides = {}) =>
    evaluateLinePass({
      zone: "progress",
      passStyle: "short",
      isLofted: false,
      passMeters: 18,
      forwardMeters: 16,
      completion: 0.75,
      receiverGap: 7,
      bypassedOpponents: 2,
      crossesMidfieldLine: true,
      passerVision: 95,
      ...overrides,
    });
  // Two opponents and their midfield line: 2 x 0.14 + 0.22 = 0.5 of the 9 points.
  assert.ok(Math.abs(line().adjustment - 4.5) < 1e-9);
  assert.deepEqual(line().codes, ["MF7"]);
  assert.ok(line({ bypassedOpponents: 4 }).adjustment > line().adjustment, "more men out, more points");
  assert.ok(line({ crossesMidfieldLine: false }).adjustment < line().adjustment);
  // Everybody plays it; vision makes it happen more often.
  assert.ok(Math.abs(line({ passerVision: 55 }).adjustment - 2.25) < 1e-9);
  assert.ok(line({ passerVision: 75 }).adjustment > line({ passerVision: 55 }).adjustment);
  // Nothing bypassed, nothing earned.
  assert.equal(line({ bypassedOpponents: 0, crossesMidfieldLine: false }).adjustment, 0);
  // Not a high ball, a through ball, a long pass, a risky one, a marked man or the final third.
  assert.equal(line({ isLofted: true }).adjustment, 0);
  assert.equal(line({ passStyle: "through" }).adjustment, 0);
  assert.equal(line({ passMeters: 34 }).adjustment, 0);
  assert.equal(line({ forwardMeters: 3 }).adjustment, 0);
  assert.equal(line({ completion: 0.5 }).adjustment, 0);
  assert.equal(line({ receiverGap: 2 }).adjustment, 0);
  assert.equal(line({ zone: "finish" }).adjustment, 0);
});

test("MF7 (U7): into the feet of a free man is not a direct pass to refuse", () => {
  const feet = (overrides = {}) =>
    isFeetPassToFreeMan({
      passStyle: "short",
      isLofted: false,
      passMeters: 24,
      receiverGap: 8,
      completion: 0.7,
      offsideRisk: 0,
      ...overrides,
    });
  assert.equal(feet(), true);
  assert.equal(feet({ isLofted: true }), false);
  assert.equal(feet({ passStyle: "through" }), false);
  assert.equal(feet({ passMeters: 36 }), false);
  assert.equal(feet({ receiverGap: 4 }), false);
  assert.equal(feet({ completion: 0.55 }), false);
  assert.equal(feet({ offsideRisk: 0.5 }), false);
});

test("MF8: with the ball side crowded, the switch to the free far side is worth more", () => {
  const ball = { x: 24, y: 55 };
  const crowd = [
    { x: 20, y: 50 },
    { x: 30, y: 58 },
    { x: 36, y: 48 },
    { x: 14, y: 62 },
    { x: 40, y: 66 },
  ];
  assert.equal(isBallSideCrowded(ball, crowd), true);
  // Four around the ball and one on the far side is an ordinary block.
  assert.equal(isBallSideCrowded(ball, [...crowd.slice(0, 4), { x: 70, y: 55 }]), false);

  const change = (overrides = {}) =>
    evaluateCrowdSwitch({
      zone: "progress",
      isBallSideCrowded: true,
      isSwitch: true,
      lateralUnits: 48,
      receiverRole: "W",
      receiverGap: 14,
      completion: 0.7,
      passerLoftedPass: 95,
      ...overrides,
    });
  assert.deepEqual(change(), { adjustment: 8, codes: ["MF8"] });
  assert.equal(change({ passerLoftedPass: 55 }).adjustment, 4, "anybody sees it");
  assert.ok(change({ passerLoftedPass: 75 }).adjustment > 4);
  assert.equal(change({ isBallSideCrowded: false }).adjustment, 0);
  assert.equal(change({ isSwitch: false }).adjustment, 0);
  assert.equal(change({ receiverGap: 6 }).adjustment, 0, "the far man must be free");
  assert.equal(change({ receiverRole: "ST" }).adjustment, 0);
  assert.equal(change({ completion: 0.4 }).adjustment, 0);
  assert.equal(change({ zone: "finish" }).adjustment, 0);

  // U8 keeps only its "free switch" share for that pass, even when it gains ground.
  const longSwitch = (isCrowdSwitch) =>
    evaluateBuildUpPass({
      zone: "progress",
      carrierRole: "CM",
      receiverRole: "W",
      receiverDuty: null,
      isLofted: true,
      isSwitch: true,
      passMeters: 40,
      forwardMeters: 22,
      completion: 0.7,
      receiverGap: 14,
      targetOwnDepth: 60,
      targetOffCentre: 30,
      closePressure: 0.1,
      directness: 0.45,
      prefersPossession: false,
      hasTimedRun: false,
      bestShortCompletion: 0.85,
      bestMidfieldCompletion: 0.8,
      ...(isCrowdSwitch ? { isCrowdSwitch: true } : {}),
    }).adjustment;
  assert.ok(longSwitch(false) < -15);
  assert.ok(Math.abs(longSwitch(true) - longSwitch(false) * 0.3) < 1e-9);
});

test("MF9: a midfielder plays the wide man on the ball side into his run", () => {
  const wide = (overrides = {}) =>
    evaluateWideRun({
      zone: "progress",
      carrierRole: "CM",
      receiverRole: "FB",
      isLofted: false,
      passMeters: 14,
      forwardMeters: 9,
      isBallSideFlank: true,
      receiverForwardSpeed: 4,
      completion: 0.8,
      passerLowPass: 95,
      ...overrides,
    });
  assert.deepEqual(wide(), { adjustment: 5, codes: ["MF9"] });
  assert.equal(wide({ passerLowPass: 55 }).adjustment, 2.5, "an easy pass for everybody");
  assert.equal(wide({ receiverRole: "W" }).adjustment, 5);
  assert.equal(wide({ carrierRole: "DM" }).adjustment, 5);
  // The wide man must be running forward, close, on the ball side; the passer a midfielder in Z2.
  assert.equal(wide({ receiverForwardSpeed: 0 }).adjustment, 0);
  assert.equal(wide({ passMeters: 25 }).adjustment, 0);
  assert.equal(wide({ isBallSideFlank: false }).adjustment, 0);
  assert.equal(wide({ forwardMeters: -4 }).adjustment, 0);
  assert.equal(wide({ carrierRole: "CB" }).adjustment, 0);
  assert.equal(wide({ receiverRole: "ST" }).adjustment, 0);
  assert.equal(wide({ zone: "launch" }).adjustment, 0);
  assert.equal(wide({ zone: "finish" }).adjustment, 0);
  assert.equal(wide({ completion: 0.5 }).adjustment, 0);
});
