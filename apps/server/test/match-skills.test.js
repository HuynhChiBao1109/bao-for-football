const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  isSkillAllowedForRole,
  tryActivateSkill,
} = require("../src/modules/match/match-skills.util.ts");
const { EPlayerSkill } = require("../src/modules/player/enum/player-skill.enum.ts");

// plan.md 1.2: one gate decides whether a skill fires: owned, fully charged,
// matching situation and a role allowed to use it.

const full = (skill) => ({ skill, charge: 100 });

test("a fully charged, owned skill fires in its situation", () => {
  assert.equal(
    tryActivateSkill({
      skills: [EPlayerSkill.EAGLE_EYE],
      charges: [full(EPlayerSkill.EAGLE_EYE)],
      role: "CM",
      phase: "build_up",
    }),
    EPlayerSkill.EAGLE_EYE,
  );
});

test("a skill does not fire before its charge is full", () => {
  assert.equal(
    tryActivateSkill({
      skills: [EPlayerSkill.KAISER_SHOT],
      charges: [{ skill: EPlayerSkill.KAISER_SHOT, charge: 99.5 }],
      role: "ST",
      phase: "shoot",
    }),
    null,
  );
});

test("a skill never fires in another situation or for a role that may not use it", () => {
  const thunder = {
    skills: [EPlayerSkill.SHOOT_THUNDER],
    charges: [full(EPlayerSkill.SHOOT_THUNDER)],
  };
  assert.equal(tryActivateSkill({ ...thunder, role: "ST", phase: "dribble" }), null);
  assert.equal(tryActivateSkill({ ...thunder, role: "CB", phase: "shoot" }), null);
  assert.equal(isSkillAllowedForRole(EPlayerSkill.TANK_TACKLE, "ST"), false);
  assert.equal(isSkillAllowedForRole(EPlayerSkill.TANK_TACKLE, "CB"), true);
});

test("the gate follows the priority order within a situation", () => {
  assert.equal(
    tryActivateSkill({
      skills: [EPlayerSkill.SHOOT_THUNDER, EPlayerSkill.KAISER_SHOT],
      charges: [full(EPlayerSkill.SHOOT_THUNDER), full(EPlayerSkill.KAISER_SHOT)],
      role: "ST",
      phase: "shoot",
    }),
    EPlayerSkill.KAISER_SHOT,
  );
  assert.equal(
    tryActivateSkill({
      skills: [EPlayerSkill.DRIBBLE_MAGIC, EPlayerSkill.LIGHTNING_DRIBBLE],
      charges: [
        full(EPlayerSkill.DRIBBLE_MAGIC),
        { skill: EPlayerSkill.LIGHTNING_DRIBBLE, charge: 40 },
      ],
      role: "LW",
      phase: "dribble",
    }),
    EPlayerSkill.DRIBBLE_MAGIC,
  );
});
