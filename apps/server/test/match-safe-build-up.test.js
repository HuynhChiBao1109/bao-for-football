const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  SAFE_BUILD_UP_BALANCE: B,
  breaksCommitment,
  getBuildUpThird,
  getCarryStopPoint,
  getEarlyQuickPassPenalty,
  getEarlyReleaseShare,
  getEarlyTakeOnPenalty,
  getMarkedReceiverPenalty,
  getPressedCarryPenalty,
  getSeesChallengeChance,
} = require("../src/modules/match/match-safe-build-up.util.ts");
const { selectAttackingAction } = require("../src/modules/match/match-attacking-ai.util.ts");

// logic.md 25.61: looking after the ball outside the final third.

const meters = (a, b) => Math.hypot((a.x - b.x) * 0.68, (a.y - b.y) * 1.05);

test("the thirds are seen from the side that has the ball", () => {
  assert.equal(getBuildUpThird("home", { x: 50, y: 80 }), "own");
  assert.equal(getBuildUpThird("away", { x: 50, y: 80 }), "final");
  assert.equal(getBuildUpThird("home", { x: 50, y: 50 }), "middle");
  assert.equal(getBuildUpThird("home", { x: 50, y: 30 }), "final");
  assert.equal(getBuildUpThird("away", { x: 50, y: 20 }), "own");
});

test("SB1: the carrier stops the ball short of the man who comes to meet him", () => {
  const ball = { x: 50, y: 70 };
  const meetingPoint = { x: 50, y: 60 };
  const stop = getCarryStopPoint({ ball, meetingPoint, defender: { x: 50, y: 50 } });
  assert.ok(stop);
  assert.ok(Math.abs(meters(stop, meetingPoint) - B.stopShortMeters) < 0.01);
  // From right next to him nobody is seen coming; and there must be a carry left.
  assert.equal(getCarryStopPoint({ ball, meetingPoint, defender: { x: 52, y: 69 } }), null);
  assert.equal(
    getCarryStopPoint({ ball, meetingPoint: { x: 50, y: 67 }, defender: { x: 50, y: 50 } }),
    null,
  );
});

test("SB1: a better player sees it more often, a pressed one less, and nobody always", () => {
  const see = (skill, closePressure, third = "middle") =>
    getSeesChallengeChance({
      third,
      vision: skill,
      composure: skill,
      dribbling: skill,
      closePressure,
    });
  assert.ok(see(85, 0) > see(60, 0));
  assert.ok(see(70, 0) > see(70, 1));
  assert.ok(see(65, 0, "own") > see(65, 0, "middle"));
  assert.ok(see(130, 0, "own") <= B.seeMax);
  assert.ok(see(1, 1) >= 0.15);
});

test("SB2: with a safe pass on, a take-on and a pressed carry cost more the deeper he is", () => {
  const carry = (third, hasSafeOutlet = true, closePressure = 0.5) =>
    getPressedCarryPenalty({ third, closePressure, hasSafeOutlet });
  for (const cost of [(third, safe) => getEarlyTakeOnPenalty(third, safe ?? true), carry]) {
    assert.ok(cost("own") > cost("middle"));
    assert.ok(cost("middle") > 0);
    assert.equal(cost("final"), 0);
    assert.equal(cost("own", false), 0);
  }
  assert.equal(carry("own", true, 0), 0);
});

test("SB4: one-twos and through balls lose points, but not one that makes a chance", () => {
  const cost = (passStyle, third, expectedChanceXg = 0, hasSafeOutlet = true) =>
    getEarlyQuickPassPenalty({ third, passStyle, hasSafeOutlet, expectedChanceXg });
  assert.ok(cost("through", "own") > cost("through", "middle"));
  assert.ok(cost("one_two", "middle") > 0);
  assert.equal(cost("short", "own"), 0);
  assert.equal(cost("through", "final"), 0);
  assert.equal(cost("through", "own", 0, false), 0);
  assert.equal(cost("through", "own", B.quickPassXg), 0);
});

test("SB5: he plays it before the foot comes in when he saw the man and has an outlet", () => {
  const share = (third, bestOutlet, sawPresser) =>
    getEarlyReleaseShare({ third, bestOutlet, sawPresser });
  assert.equal(share("own", 0.9, true), B.earlyReleaseShare.own);
  assert.equal(share("middle", 0.9, true), B.earlyReleaseShare.middle);
  assert.equal(share("own", 0.9, false), 1);
  assert.equal(share("own", 0.5, true), 1);
  assert.equal(share("final", 0.9, true), 1);
});

test("SB7: a marked man in the own third is the wrong one to pass to", () => {
  const cost = (targetThird, receiverGap) => getMarkedReceiverPenalty({ targetThird, receiverGap });
  assert.ok(cost("own", 2) > cost("own", 6));
  assert.equal(cost("own", B.markedReceiverUnits), 0);
  assert.equal(cost("middle", 0), 0);
});

// SB6: in the decision itself.
const carrying = (y, passScore) => {
  const option = (kind, baseScore, pass) => ({
    id: kind,
    kind,
    baseScore,
    target: { x: 50, y },
    pass,
  });
  const pass = {
    lineBreakValue: 0,
    chanceCreationValue: 0,
    possessionRetention: 0.9,
    supportConnection: 0.9,
    pressureRelief: 0,
    switchPlayValue: 0,
    completionProbability: 0.9,
  };
  return selectAttackingAction(
    [option("carry_ball", 50), option("pass", passScore, pass)],
    () => 0.5,
    {
      side: "home",
      tick: 10,
      closePressure: 0.2,
      carrier: { id: 1, role: "CB", position: { x: 50, y }, stats: { vision: 0, balance: 0 } },
      tactics: {},
      ball: { x: 50, y },
      goal: { x: 50, y: 4 },
      teammates: [],
      opponents: [],
      actionMemory: {
        currentAction: "carry_ball",
        minimumCommitUntilTick: 12,
        decisionCooldownUntilTick: 12,
      },
    },
  ).kind;
};

test("SB6: a clearly better pass ends the carry, in the final third he goes on", () => {
  assert.equal(carrying(80, 50 + B.commitBreakPoints.own + 4), "pass");
  assert.equal(carrying(80, 50 + B.commitBreakPoints.own - 4), "carry_ball");
  assert.equal(carrying(20, 90), "carry_ball");
  assert.equal(breaksCommitment({ third: "middle", currentScore: 50, passScore: 63 }), false);
  assert.equal(breaksCommitment({ third: "middle", currentScore: 50, passScore: 64 }), true);
});
