const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  SKILL_DRIBBLE_BALANCE,
  applySkillDribbleEase,
  buildSkillDribbleTrajectory,
  getBeatenDefenderTurnSlowChance,
  getSkillDribbleCleanness,
  getSkillDribbleEase,
  getSkillDribbleEvadeChance,
  getSkillTakeOnChance,
  resolveSkillActivation,
  resolveSkillDribbleMove,
} = require("../src/modules/match/match-skills.util.ts");
const { EPlayerSkill } = require("../src/modules/player/enum/player-skill.enum.ts");
const { EMatchEvent } = require("../src/modules/match/enums");
const { createBatchMatchup } = require("../src/modules/match/simulation-lab/sim-batch.ts");
const {
  createSimReplay,
  replayMatch,
} = require("../src/modules/match/simulation-lab/sim-runner.ts");

// logic.md 8.3 DS1–DS8: a dribble skill that works takes the carrier past the
// defender. Every outcome is a chance or a range set by the players' stats.

const MAGIC = EPlayerSkill.DRIBBLE_MAGIC;
const LIGHTNING = EPlayerSkill.LIGHTNING_DRIBBLE;
const SKILLS = [MAGIC, LIGHTNING];

const player = (overrides = {}) => ({
  dribbling: 70,
  tackle: 70,
  balance: 70,
  acceleration: 70,
  speed: 70,
  ...overrides,
});

/** Seeded generator so the sampled rates are the same on every run. */
function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

const metres = (left, right) =>
  Math.hypot((left.x - right.x) * 0.68, (left.y - right.y) * 1.05);

/** Metres the point is beyond the defender toward the goal `side` attacks. */
const goalSideOf = (point, defender, side) =>
  (point.y - defender.y) * (side === "home" ? -1 : 1) * 1.05;

test("DS1: the take-on is a chance that rises with the dribbler's stats and falls with the defender's", () => {
  for (const skill of SKILLS) {
    const even = getSkillTakeOnChance({ skill, carrier: player(), defender: player() });
    const betterFeet = getSkillTakeOnChance({
      skill,
      carrier: player({ dribbling: 90, acceleration: 85 }),
      defender: player(),
    });
    const betterTackler = getSkillTakeOnChance({
      skill,
      carrier: player(),
      defender: player({ tackle: 90, acceleration: 85 }),
    });
    assert.ok(betterFeet > even && even > betterTackler, `${skill}: ${betterFeet} > ${even} > ${betterTackler}`);
    // Never certain, never hopeless.
    const best = getSkillTakeOnChance({
      skill,
      carrier: player({ dribbling: 99, acceleration: 99, balance: 99, speed: 99 }),
      defender: player({ tackle: 30, acceleration: 30, balance: 30, speed: 30 }),
    });
    const worst = getSkillTakeOnChance({
      skill,
      carrier: player({ dribbling: 30, acceleration: 30, balance: 30, speed: 30 }),
      defender: player({ tackle: 99, acceleration: 99, balance: 99, speed: 99 }),
    });
    assert.ok(best <= SKILL_DRIBBLE_BALANCE.takeOnRange[1] && best < 1);
    assert.ok(worst >= SKILL_DRIBBLE_BALANCE.takeOnRange[0] && worst > 0);
  }
  // Lightning is the stronger skill in an even duel.
  assert.ok(
    getSkillTakeOnChance({ skill: LIGHTNING, carrier: player(), defender: player() }) >
      getSkillTakeOnChance({ skill: MAGIC, carrier: player(), defender: player() }),
  );
});

test("DS1: the skill's roll follows its chance over many duels (no fixed outcome)", () => {
  for (const skill of SKILLS) {
    const random = seeded(skill * 101);
    const rate = (carrier, defender) => {
      let wins = 0;
      for (let index = 0; index < 4000; index += 1) {
        const activation = resolveSkillActivation(skill, {
          actorFinish: 60,
          actorDribbling: carrier.dribbling,
          actorSpeed: carrier.speed,
          actorAcceleration: carrier.acceleration,
          actorBalance: carrier.balance,
          keeperReflex: 70,
          keeperDiving: 70,
          keeperReach: 70,
          defenderTackle: defender.tackle,
          defenderAcceleration: defender.acceleration,
          defenderBalance: defender.balance,
          defenderSpeed: defender.speed,
          attackScore: 130,
          defenseScore: 140,
          random,
        });
        if (activation.dribbleSuccess) wins += 1;
      }
      return wins / 4000;
    };
    const strong = rate(player({ dribbling: 90 }), player({ tackle: 60 }));
    const weak = rate(player({ dribbling: 55 }), player({ tackle: 88 }));
    assert.ok(strong > weak + 0.2, `${skill}: strong ${strong} vs weak ${weak}`);
    assert.ok(strong < 1 && weak > 0, `${skill}: never always / never`);
    const expected = getSkillTakeOnChance({
      skill,
      carrier: player({ dribbling: 90 }),
      defender: player({ tackle: 60 }),
    });
    assert.ok(Math.abs(strong - expected) < 0.03, `${skill}: ${strong} ≈ ${expected}`);
  }
});

test("DS8: a far, wrong-footed or recovering defender makes the duel easy for anyone", () => {
  const set = getSkillDribbleEase({
    defenderDistanceMeters: 1.5,
    defenderMomentumToward: 0.5,
    defenderRecovering: false,
  });
  const far = getSkillDribbleEase({
    defenderDistanceMeters: 8,
    defenderMomentumToward: 0,
    defenderRecovering: false,
  });
  const wrongFooted = getSkillDribbleEase({
    defenderDistanceMeters: 2,
    defenderMomentumToward: -1,
    defenderRecovering: false,
  });
  const recovering = getSkillDribbleEase({
    defenderDistanceMeters: 2,
    defenderMomentumToward: 0,
    defenderRecovering: true,
  });
  assert.equal(set, 0);
  for (const ease of [far, wrongFooted, recovering]) {
    assert.ok(ease >= 0.6 && ease <= SKILL_DRIBBLE_BALANCE.maxEase, `ease ${ease}`);
  }
  // Even a poor dribbler gets through an easy duel most of the time.
  const poor = getSkillTakeOnChance({
    skill: MAGIC,
    carrier: player({ dribbling: 45, acceleration: 50 }),
    defender: player({ tackle: 85 }),
  });
  assert.ok(poor < 0.4);
  assert.ok(applySkillDribbleEase(poor, far) > 0.8);
  assert.ok(applySkillDribbleEase(poor, far) < 1);
});

test("DS2: a cleaner duel gains more ground; stats move the mean, the roll spreads it", () => {
  const meanCleanness = (carrier, defender) => {
    const random = seeded(7);
    let sum = 0;
    for (let index = 0; index < 2000; index += 1) {
      sum += getSkillDribbleCleanness({ skill: MAGIC, carrier, defender, ease: 0, roll: random() });
    }
    return sum / 2000;
  };
  const good = meanCleanness(player({ dribbling: 90, acceleration: 88 }), player({ tackle: 60 }));
  const poor = meanCleanness(player({ dribbling: 55 }), player({ tackle: 88, acceleration: 85 }));
  assert.ok(good > poor + 0.15, `good ${good} vs poor ${poor}`);
  const spread = [0, 1].map((roll) =>
    getSkillDribbleCleanness({ skill: MAGIC, carrier: player(), defender: player(), ease: 0, roll }),
  );
  assert.ok(spread[1] - spread[0] >= 0.4, "the roll spreads the result");

  for (const skill of SKILLS) {
    const move = (cleanness) =>
      resolveSkillDribbleMove({
        skill,
        side: "home",
        carrier: { x: 40, y: 52 },
        defender: { x: 41, y: 49 },
        aim: { x: 44, y: 47 },
        cleanness,
      });
    const scrappy = move(0);
    const clean = move(1);
    const defender = { x: 41, y: 49 };
    assert.ok(goalSideOf(clean.end, defender, "home") > goalSideOf(scrappy.end, defender, "home"));
  }
});

test("DS2: the move always ends on the goal side of the defender, on one side of him", () => {
  const random = seeded(99);
  for (const skill of SKILLS) {
    for (const side of ["home", "away"]) {
      for (let index = 0; index < 300; index += 1) {
        const defender = { x: 15 + random() * 70, y: 25 + random() * 50 };
        // A duel: the defender within ~4 m in front of him.
        const carrier = {
          x: defender.x + (random() - 0.5) * 4,
          y: defender.y + (side === "home" ? 1 : -1) * (1 + random() * 3),
        };
        const aim = {
          x: carrier.x + (random() - 0.5) * 8,
          y: carrier.y + (side === "home" ? -1 : 1) * (1 + random() * 4),
        };
        const move = resolveSkillDribbleMove({
          skill,
          side,
          carrier,
          defender,
          aim,
          cleanness: random(),
        });
        assert.ok(move.around, "a defender in front is gone round");
        assert.ok(goalSideOf(move.end, defender, side) >= 1.5, `${skill} ${side} ${index}`);
        assert.ok(Math.abs(move.end.x - defender.x) * 0.68 >= 1.2, "ends to one side of him");
      }
    }
  }
});

test("DS2: a defender further than one move is reached and gone beside, never run through", () => {
  for (const skill of SKILLS) {
    const defender = { x: 50, y: 40 };
    const carrier = { x: 50, y: 52 };
    const move = resolveSkillDribbleMove({
      skill,
      side: "home",
      carrier,
      defender,
      aim: { x: 50, y: 44 },
      cleanness: 1,
    });
    const cap = skill === LIGHTNING ? 10 : 7.5;
    assert.ok(metres(move.end, carrier) <= cap + 0.05, `${skill}: within one move`);
    const path = buildSkillDribbleTrajectory({ skill, from: carrier, move, segments: 7 });
    assert.ok(Math.min(...path.map((point) => metres(point, defender))) >= 1.1);
  }
});

test("DS2: he goes past on the side the AI wanted, and inside near the touchline", () => {
  const base = { skill: MAGIC, side: "home", carrier: { x: 50, y: 52 }, defender: { x: 50, y: 49 }, cleanness: 0.5 };
  assert.equal(resolveSkillDribbleMove({ ...base, aim: { x: 56, y: 47 } }).passSide, 1);
  assert.equal(resolveSkillDribbleMove({ ...base, aim: { x: 44, y: 47 } }).passSide, -1);
  const byTouchline = resolveSkillDribbleMove({
    ...base,
    carrier: { x: 5, y: 52 },
    defender: { x: 5, y: 49 },
    aim: { x: 2, y: 47 },
  });
  assert.equal(byTouchline.passSide, 1);
  assert.ok(byTouchline.end.x >= SKILL_DRIBBLE_BALANCE.edgeUnits);
});

test("DS7: with nobody left in front the skill is a burst forward", () => {
  const move = resolveSkillDribbleMove({
    skill: LIGHTNING,
    side: "away",
    carrier: { x: 50, y: 60 },
    defender: { x: 50, y: 55 },
    aim: { x: 52, y: 66 },
    cleanness: 0.5,
  });
  assert.equal(move.around, null);
  assert.ok(move.end.y > 60, "forward for the away side");
});

test("DS3: the path goes round the defender smoothly and ends at the end point", () => {
  for (const skill of SKILLS) {
    const defender = { x: 41, y: 49 };
    const move = resolveSkillDribbleMove({
      skill,
      side: "home",
      carrier: { x: 40.5, y: 52 },
      defender,
      aim: { x: 44, y: 47 },
      cleanness: 0.5,
    });
    const path = buildSkillDribbleTrajectory({ skill, from: { x: 40.5, y: 52 }, move, segments: 7 });
    assert.deepEqual(path.at(-1), move.end);
    const closest = Math.min(...path.map((point) => metres(point, defender)));
    assert.ok(closest >= 1.1, `${skill}: passes ${closest.toFixed(2)} m from him`);
    // No jump back and forth between points (the old Magic path flipped side every point).
    const steps = path.slice(1).map((point, index) => metres(point, path[index]));
    const mean = steps.reduce((sum, value) => sum + value, 0) / steps.length;
    assert.ok(Math.max(...steps) <= mean * 2.6, `${skill}: steps ${steps.map((s) => s.toFixed(2))}`);
  }
});

test("DS5 / DS6: turning and escaping a second presser are chances set by stats", () => {
  const slowTurner = getBeatenDefenderTurnSlowChance({
    carrier: player({ dribbling: 88 }),
    defender: player({ balance: 55, acceleration: 55 }),
    ease: 0,
  });
  const quickTurner = getBeatenDefenderTurnSlowChance({
    carrier: player({ dribbling: 60 }),
    defender: player({ balance: 88, acceleration: 90 }),
    ease: 0,
  });
  assert.ok(slowTurner > quickTurner);
  assert.ok(slowTurner < 1 && quickTurner > 0);
  for (const skill of SKILLS) {
    const escapes = getSkillDribbleEvadeChance({
      skill,
      carrier: player({ dribbling: 88 }),
      presser: player({ tackle: 60 }),
    });
    const caught = getSkillDribbleEvadeChance({
      skill,
      carrier: player({ dribbling: 55 }),
      presser: player({ tackle: 90 }),
    });
    assert.ok(escapes > caught && escapes < 1 && caught > 0);
  }
});

test("whole matches: a skill frame is a take-on that worked and leaves him past the defender", () => {
  const timelines = [0, 1, 2, 3, 4, 5].map((index) => {
    const { home, away, simulationSeed } = createBatchMatchup({ matches: 200, seed: 20261216 }, index);
    return replayMatch(createSimReplay({ home, away, simulationSeed })).timeline;
  });
  let uses = 0;
  let past = 0;
  let challengedAgain = 0;
  for (const timeline of timelines) {
    timeline.forEach((frame, index) => {
      const { event, skill, teamSide, secondaryPlayerId, actorPlayerId } = frame.highlight;
      if (event !== EMatchEvent.SKILL_USED || !SKILLS.includes(skill) || index === 0) return;
      const players = [...frame.homePlayers, ...frame.awayPlayers];
      const defender = players.find((item) => item.userPlayerId === secondaryPlayerId);
      if (!defender) return;
      uses += 1;
      // DS4: he ends the frame on the ball.
      const carrier = players.find((item) => item.userPlayerId === actorPlayerId);
      assert.ok(metres(carrier, frame.ball) < 1.5, `frame ${frame.frameId}: carrier on the ball`);
      if (goalSideOf(frame.ball, defender, teamSide) >= 2) past += 1;
      const following = timeline.slice(index + 1, index + 3);
      if (
        following.some(
          (next) =>
            [EMatchEvent.TACKLE, EMatchEvent.SLIDE_TACKLE, EMatchEvent.FOUL].includes(next.highlight.event) &&
            [next.highlight.actorPlayerId, next.highlight.secondaryPlayerId].includes(secondaryPlayerId),
        )
      ) {
        challengedAgain += 1;
      }
    });
  }
  assert.ok(uses >= 10, `enough skill moves to judge (${uses})`);
  assert.ok(past / uses >= 0.8, `past the defender in ${past}/${uses}`);
  assert.ok(challengedAgain / uses <= 0.1, `same defender back in ${challengedAgain}/${uses}`);
});
