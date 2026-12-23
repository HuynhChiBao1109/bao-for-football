const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const { evaluateBuildUpPass } = require("../src/modules/match/match-build-up.util.ts");
const {
  findSupportPocket,
  getMidfieldDutyTarget,
  getShowForBallPoint,
} = require("../src/modules/match/match-midfield.util.ts");
const {
  MIDFIELD_ROUTES,
  MIDFIELD_ROUTE_CODES,
  classifyMidfieldRoute,
  countBypassedOpponents,
  crossesMidfieldLine,
  drawSupportPocket,
  evaluateCrowdSwitch,
  evaluateLinePass,
  evaluateMidfieldFeed,
  evaluateWideRun,
  funnelQuality,
  funnelRoll,
  getOpenBodyValue,
  getOpponentMidfieldLineY,
  getShowForBallChance,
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

// --- MF1 / MF3: midfielders make themselves available --------------------------

const metres = (a, b) => Math.hypot((a.x - b.x) * 0.68, (a.y - b.y) * 1.05);

test("MF1: coming short is likelier with no outlet, a pressed carrier and awareness", () => {
  const chance = (overrides = {}) =>
    getShowForBallChance({
      duty: "connector",
      role: "CM",
      hasOutlet: true,
      carrierPressure: 0,
      awareness: 55,
      ...overrides,
    });
  assert.ok(Math.abs(chance() - 0.12) < 1e-9, "anybody comes short now and then");
  assert.ok(Math.abs(chance({ hasOutlet: false }) - 0.52) < 1e-9, "mostly when nobody is on");
  assert.ok(Math.abs(chance({ carrierPressure: 1 }) - 0.32) < 1e-9);
  assert.ok(Math.abs(chance({ awareness: 95 }) - 0.32) < 1e-9);
  // Never a certainty.
  const most = chance({ hasOutlet: false, carrierPressure: 1, awareness: 99 });
  assert.ok(most > 0.9 && most <= 0.92, String(most));
  // Only the connector: the anchor is already deep, the advanced midfielder and the CAM keep their pocket.
  assert.equal(chance({ duty: "advanced" }), 0);
  assert.equal(chance({ duty: "anchor", role: "DM" }), 0);
  assert.equal(chance({ role: "CAM" }), 0.12, "a role label is read through toMatchRole by the caller");
  assert.equal(chance({ role: "AM" }), 0);
});

test("MF1: he shows 8-14 m from the ball, off the line of attack, on the open side", () => {
  const ball = { x: 44, y: 80 };
  const current = { x: 40, y: 60 };
  const angleOf = (point) =>
    (Math.atan2(Math.abs(point.x - ball.x) * 0.68, (ball.y - point.y) * 1.05) * 180) / Math.PI;
  const open = getShowForBallPoint({ side: "home", ball, current, opponents: [{ x: 50, y: 40 }] });
  assert.ok(metres(open, ball) >= 8 && metres(open, ball) <= 14, String(metres(open, ball)));
  assert.ok(open.y < ball.y, "ahead of the ball");
  assert.ok(angleOf(open) >= 25 && angleOf(open) <= 60, String(angleOf(open)));
  // Opponents in the left lane: he shows on the right.
  const blocked = getShowForBallPoint({
    side: "home",
    ball,
    current: { x: 44, y: 62 },
    opponents: [{ x: 38, y: 74 }, { x: 35, y: 70 }],
  });
  assert.ok(blocked.x > ball.x, "away from the blocked lane");
  // On the touchline only the inside is left.
  const wide = getShowForBallPoint({
    side: "home",
    ball: { x: 6, y: 70 },
    current,
    opponents: [{ x: 50, y: 40 }],
  });
  assert.ok(wide.x > 6);
  // Away attacks the other way.
  const away = getShowForBallPoint({
    side: "away",
    ball: { x: 44, y: 20 },
    current: { x: 40, y: 40 },
    opponents: [{ x: 50, y: 60 }],
  });
  assert.ok(away.y > 20);
});

test("MF1: with a centre back on the ball the connector comes short in some windows, not all", () => {
  const ball = { x: 44, y: 80 };
  const opponents = [{ x: 30, y: 52 }, { x: 50, y: 50 }, { x: 68, y: 52 }, { x: 50, y: 66 }];
  const target = (tick, awareness, overrides = {}) =>
    getMidfieldDutyTarget({
      duty: "connector",
      side: "home",
      ball,
      carrierRole: "CB",
      player: { id: 8, role: "CM", position: { x: 34, y: 60 } },
      opponents,
      funnel: { tick, awareness, carrierPressure: 0.2, hasOutlet: false },
      ...overrides,
    });
  const shows = (awareness, overrides) =>
    Array.from({ length: 300 }, (_, window) => target(window * 6, awareness, overrides)).filter(
      (point) => metres(point, ball) <= 16,
    ).length / 300;
  const aware = shows(95);
  const plain = shows(55);
  assert.ok(plain > 0.35 && plain < 0.75, `plain ${plain}`);
  assert.ok(aware > plain + 0.08 && aware < 0.95, `aware ${aware}`);
  // The advanced midfielder and the CAM do not drop; a forward on the ball calls nobody short.
  assert.equal(shows(95, { duty: "advanced" }), 0);
  assert.equal(shows(95, { player: { id: 8, role: "CAM", position: { x: 34, y: 60 } } }), 0);
  assert.equal(shows(95, { carrierRole: "ST" }), 0);
  // The draw holds for the whole window.
  assert.deepEqual(target(60, 75), target(65, 75));
  // Without the funnel input nothing changes: the fixed offset and the best pocket.
  assert.ok(metres(target(0, 75, { funnel: undefined }), ball) > 16);
});

test("MF3: the pocket is drawn among the best, the best one most often", () => {
  const pockets = [
    { name: "best", score: 1.5 },
    { name: "close", score: 1.44 },
    { name: "far", score: 1.2 },
  ];
  const picks = (awareness) => {
    const counts = { best: 0, close: 0, far: 0 };
    for (let index = 0; index < 1000; index += 1)
      counts[drawSupportPocket(pockets, { roll: (index + 0.5) / 1000, awareness }).name] += 1;
    return counts;
  };
  const plain = picks(55);
  const aware = picks(95);
  assert.equal(plain.far, 0, "a clearly worse pocket is never drawn");
  assert.ok(plain.best > plain.close && plain.close > 200, JSON.stringify(plain));
  assert.ok(aware.best > plain.best && aware.close > 50, JSON.stringify(aware));
  assert.equal(drawSupportPocket([], { roll: 0.5, awareness: 70 }), null);
  assert.equal(drawSupportPocket([pockets[2]], { roll: 0.9, awareness: 70 }).name, "far");

  // In the pocket search: with a marker behind him he steps toward the ball;
  // counting the receiving angle, he steps off the line straight ahead of it.
  const from = { x: 50, y: 74 };
  const search = (extra) =>
    findSupportPocket({
      base: { x: 50, y: 62 },
      from,
      current: { x: 50, y: 62 },
      opponents: [{ x: 50, y: 56 }],
      ...extra,
    });
  const straight = search({});
  assert.equal(straight.x, 50, JSON.stringify(straight));
  const angled = search({ attackDirection: HOME });
  assert.ok(Math.abs(angled.x - 50) >= 7, JSON.stringify(angled));
  assert.equal(getOpenBodyValue(from, angled, HOME), 1);
  assert.ok(getOpenBodyValue(from, straight, HOME) < 1);
  const draw = { roll: 0.4, awareness: 70 };
  assert.deepEqual(search({ attackDirection: HOME, draw }), search({ attackDirection: HOME, draw }));
});

// logic.md 28 MF10 / MF13 / MF15 / MF16: the route draw.
const {
  MIDFIELD_FUNNEL_BALANCE,
  drawMidfieldRoute,
  getRouteDrawSettings,
  getRouteSeenShift,
  getRouteTilts,
} = require("../src/modules/match/match-midfield-routes.util.ts");

/** Share of each route over an even spread of pick rolls (every candidate seen unless told otherwise). */
function drawShares(input, steps = 2000) {
  const shares = {};
  for (let index = 0; index < steps; index += 1) {
    const route = drawMidfieldRoute({
      seenChance: 1,
      temperature: MIDFIELD_FUNNEL_BALANCE.routeTemperature,
      seenRoll: () => 0.5,
      ...input,
      pickRoll: (index + 0.5) / steps,
    });
    shares[route] = (shares[route] ?? 0) + 1;
  }
  for (const route of Object.keys(shares)) shares[route] /= steps;
  return shares;
}

test("MF10 / MF13: every role can see a second route, the CM most often, and vision helps", () => {
  const settings = (overrides = {}) =>
    getRouteDrawSettings({ role: "CM", vision: 70, balance: 70, closePressure: 0, ...overrides });
  const order = ["CM", "AM", "DM", "FB", "W", "CB", "ST"];
  const chances = order.map((role) => settings({ role }).seenChance);
  for (let index = 1; index < chances.length; index += 1)
    assert.ok(chances[index] < chances[index - 1], `${order[index]} sees less than ${order[index - 1]}`);
  assert.equal(settings({ role: "GK" }).seenChance, 0);
  // Easy for anyone: even a striker with no vision sees a second route now and then.
  assert.ok(settings({ role: "ST", vision: 30 }).seenChance > 0.1);
  let last = -1;
  for (let vision = 30; vision <= 100; vision += 5) {
    for (const role of order) {
      const { seenChance, tiltSeen } = settings({ role, vision });
      assert.ok(seenChance > 0 && seenChance <= MIDFIELD_FUNNEL_BALANCE.routeSeenMax, `${role} ${vision}: ${seenChance}`);
      assert.ok(tiltSeen > 0 && tiltSeen <= MIDFIELD_FUNNEL_BALANCE.routeTiltSeen);
    }
    const chance = settings({ vision }).seenChance;
    assert.ok(chance >= last, `vision ${vision}`);
    last = chance;
  }
  assert.ok(settings({ vision: 95 }).seenChance > settings({ vision: 55 }).seenChance + 0.4);
  // The draw is sharper the calmer he is: pressure blurs it, balance holds it.
  const base = MIDFIELD_FUNNEL_BALANCE.routeTemperature;
  const top = base + MIDFIELD_FUNNEL_BALANCE.routePressureTemperature;
  assert.equal(settings().temperature, base);
  assert.ok(settings({ closePressure: 0.6 }).temperature > settings({ closePressure: 0.2 }).temperature);
  assert.ok(
    settings({ closePressure: 0.6, balance: 90 }).temperature < settings({ closePressure: 0.6, balance: 60 }).temperature,
  );
  assert.equal(settings({ closePressure: 1, balance: 95 }).temperature, base);
  for (const closePressure of [0, 0.5, 1, 3])
    for (const balance of [20, 55, 75, 99]) {
      const { temperature } = settings({ closePressure, balance });
      assert.ok(temperature >= base && temperature <= top, `temperature ${temperature}`);
    }
});

test("MF10: the draw follows the scores, within the band, among the routes he sees", () => {
  const band = MIDFIELD_FUNNEL_BALANCE.routeBand;
  const pair = (gap) => [
    { route: "wall", score: 60 },
    { route: "switch", score: 60 - gap },
  ];
  assert.equal(drawMidfieldRoute({ candidates: [], seenChance: 1, temperature: 3, seenRoll: () => 0, pickRoll: 0.5 }), null);
  assert.deepEqual(drawShares({ candidates: [{ route: "carry", score: 40 }] }), { carry: 1 });
  // Level routes share the choice; the better route is drawn more often the further ahead it is.
  const level = drawShares({ candidates: pair(0) });
  assert.ok(Math.abs(level.wall - 0.5) < 0.01, JSON.stringify(level));
  let last = 0.5;
  for (const gap of [1, 3, 5, 7, 9]) {
    const shares = drawShares({ candidates: pair(gap) });
    assert.ok(shares.wall > last, `gap ${gap}: ${shares.wall}`);
    assert.ok(shares.switch > 0, `gap ${gap}: the other route is still a chance`);
    last = shares.wall;
  }
  // Outside the band the other route is no choice at all, and neither is a route he does not see.
  assert.deepEqual(drawShares({ candidates: pair(band + 0.5) }), { wall: 1 });
  assert.deepEqual(drawShares({ candidates: pair(1), seenChance: 0.4, seenRoll: () => 0.41 }), { wall: 1 });
  assert.ok(drawShares({ candidates: pair(1), seenChance: 0.4, seenRoll: () => 0.39 }).switch > 0.3);
  // The best route always takes part, seen or not.
  assert.ok(drawShares({ candidates: pair(2), seenChance: 0.4, seenRoll: (route) => (route === "wall" ? 0.99 : 0) }).wall > 0.5);
  // A calm head picks the better route more often than one under pressure.
  const calm = drawShares({ candidates: pair(4), temperature: 3.5 }).wall;
  const rushed = drawShares({ candidates: pair(4), temperature: 6 }).wall;
  assert.ok(calm > rushed && rushed > 0.5, `calm ${calm}, rushed ${rushed}`);
});

test("MF15: the coach's style tilts the draw, and only the draw", () => {
  const limit = MIDFIELD_FUNNEL_BALANCE.routeTiltLimit;
  const stats = { vision: 75, lowPass: 75, loftedPass: 75, dribbling: 75 };
  assert.deepEqual(getRouteTilts({ stats }), {});
  assert.deepEqual(getRouteTilts({ coachStyle: null, playerStyle: null, stats }), {});
  assert.deepEqual(getRouteTilts({ coachStyle: "no_such_style", stats }), {});
  // The table of logic.md 28.5.
  assert.deepEqual(getRouteTilts({ coachStyle: "possession_game", stats }), {
    switch: 1, line_pass: 2, wide_combo: 1, carry: -1, wall: 3, recycle: 3, long: -3,
  });
  assert.deepEqual(getRouteTilts({ coachStyle: "long_ball", stats }), {
    switch: 1, line_pass: -2, through: 1, carry: -1, wall: -1, recycle: -2, long: 4,
  });
  for (const style of Object.keys(MIDFIELD_FUNNEL_BALANCE.styleRouteTilts))
    for (const points of Object.values(getRouteTilts({ coachStyle: style, stats })))
      assert.ok(Math.abs(points) <= limit, `${style}: ${points}`);
  // In the draw: the favoured route is drawn more often, the other one stays a chance.
  const candidates = [
    { route: "wall", score: 60 },
    { route: "long", score: 58 },
  ];
  const plain = drawShares({ candidates });
  const possession = drawShares({ candidates, tilts: getRouteTilts({ coachStyle: "possession_game", stats }) });
  const longBall = drawShares({ candidates, tilts: getRouteTilts({ coachStyle: "long_ball", stats }) });
  assert.ok(possession.wall > plain.wall && plain.wall > longBall.wall, `${possession.wall} > ${plain.wall} > ${longBall.wall}`);
  assert.ok(possession.long > 0 && longBall.wall > 0, "a tilt, not a switch");
  // A favoured route may come in from a little further off, a route played down from less far.
  const far = [
    { route: "wall", score: 60 },
    { route: "long", score: 60 - MIDFIELD_FUNNEL_BALANCE.routeBand - 2 },
  ];
  assert.deepEqual(drawShares({ candidates: far }), { wall: 1 });
  assert.ok(drawShares({ candidates: far, tilts: { long: 4, wall: -1 } }).long > 0);
  const near = [
    { route: "wall", score: 60 },
    { route: "long", score: 60 - MIDFIELD_FUNNEL_BALANCE.routeBand + 2 },
  ];
  assert.ok(drawShares({ candidates: near }).long > 0);
  assert.deepEqual(drawShares({ candidates: near, tilts: { long: -3, wall: 3 } }), { wall: 1 });
  // A drilled side looks for its routes: seen more often, never for certain.
  const seenWith = (tilt, roll) =>
    drawShares({ candidates, seenChance: 0.5, tiltSeen: 0.05, seenRoll: () => roll, tilts: { long: tilt } }).long ?? 0;
  assert.equal(seenWith(0, 0.6), 0);
  assert.ok(seenWith(4, 0.6) > 0, "seen with the tilt");
  assert.equal(seenWith(-4, 0.4), 0, "missed with the tilt against it");
  assert.equal(
    drawShares({ candidates, seenChance: 1, tiltSeen: 0.05, seenRoll: () => MIDFIELD_FUNNEL_BALANCE.routeSeenMax + 0.01, tilts: { long: 4 } }).long ?? 0,
    0,
    "no route is seen for certain",
  );
});

test("MF16: the player's own style tilts his draw with its strength and his stats", () => {
  const limit = MIDFIELD_FUNNEL_BALANCE.routeTiltLimit;
  const stats = (value) => ({ vision: value, lowPass: value, loftedPass: value, dribbling: value });
  const tilt = (style, value = 95, strength = 1, coachStyle = null) =>
    getRouteTilts({ coachStyle, playerStyle: style, playerStyleStrength: strength, stats: stats(value) });
  assert.deepEqual(tilt("orchestrator"), { switch: 3, line_pass: 2, recycle: 1, carry: -1 });
  assert.deepEqual(tilt("creative_playmaker"), { through: 3, line_pass: 2, recycle: -1 });
  assert.deepEqual(tilt("anchor_man"), { recycle: 2, switch: 1, through: -2, carry: -2 });
  assert.deepEqual(tilt("destroyer"), { recycle: 2, line_pass: -1, through: -2 });
  assert.deepEqual(tilt("box_to_box"), { wall: 2, carry: 1 });
  assert.deepEqual(tilt("hole_player"), { wall: 2, through: 1 });
  assert.deepEqual(tilt("build_up"), { line_pass: 2 });
  assert.deepEqual(tilt("goal_poacher"), {});
  // The stat that makes the route work scales it; what needs no stat stays.
  assert.deepEqual(tilt("orchestrator", 55), { recycle: 1, carry: -1 });
  let last = -1;
  for (let value = 40; value <= 100; value += 5) {
    const points = tilt("creative_playmaker", value).through ?? 0;
    assert.ok(points >= last && points <= 3, `vision ${value}: ${points}`);
    last = points;
  }
  // The strength of the style scales everything.
  assert.equal(tilt("orchestrator", 95, 0.5).switch, 1.5);
  assert.deepEqual(tilt("orchestrator", 95, 0), {});
  assert.equal(tilt("anchor_man", 95, 5).recycle, 2, "strength is clamped to 1");
  // Coach and player add up, inside the limit.
  const both = tilt("orchestrator", 95, 1, "out_wide");
  assert.equal(both.switch, limit);
  assert.equal(both.wide_combo, 4);
  assert.equal(both.line_pass, 1);
  for (const coachStyle of Object.keys(MIDFIELD_FUNNEL_BALANCE.styleRouteTilts))
    for (const style of ["orchestrator", "creative_playmaker", "anchor_man", "destroyer", "box_to_box", "hole_player", "build_up"])
      for (const points of Object.values(tilt(style, 99, 1, coachStyle)))
        assert.ok(Math.abs(points) <= limit, `${coachStyle} + ${style}: ${points}`);
  // Seeing a second route: the playmaker a little more, the destroyer a little less.
  assert.equal(getRouteSeenShift({ playerStyle: "creative_playmaker", playerStyleStrength: 1 }), 0.1);
  assert.equal(getRouteSeenShift({ playerStyle: "destroyer", playerStyleStrength: 0.5 }), -0.05);
  assert.equal(getRouteSeenShift({ playerStyle: "orchestrator", playerStyleStrength: 1 }), 0);
  assert.equal(getRouteSeenShift({}), 0);
});
