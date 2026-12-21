/**
 * logic.md 8.0: only special players have a skill.
 *
 * SP1/SP2: generated opponents (tour / story) are ordinary players, so none of
 * them gets a skill, even when the spec saved before the rule still carries a
 * skillRate; a story star keeps his own skill.
 * SP3: a skill drill in the training room needs a player who owns that skill.
 *
 * Run: node --test test/special-only-skills.test.js
 */
const path = require("node:path");
const fs = require("node:fs");

const root = fs.realpathSync.native(path.resolve(__dirname, ".."));
process.env.NODE_PATH = root;
require("node:module").Module._initPaths();
require("reflect-metadata");
require(path.join(root, "node_modules/ts-node")).register({
  transpileOnly: true,
  project: path.join(root, "tsconfig.json"),
});

const test = require("node:test");
const assert = require("node:assert/strict");

const src = (file) => require(path.join(root, "src", file));
const { generateTeamRoster, placeCustomStars } = src("modules/campain/generated-team.util.ts");
const { ETeamFormation } = src("modules/team/enums/team-formation.enum.ts");
const { EPlayerSkill } = src("modules/player/enum/player-skill.enum.ts");
const { TrainingRoomService, TRAINING_SKILL_EVENTS } = src(
  "modules/training/training-room.service.ts",
);

test("SP1/SP2: generated players never have a skill, even with an old saved skillRate", () => {
  for (let index = 1; index <= 40; index += 1) {
    // 0.35 was the boss rate before 2026-12-21; such specs are still in the database.
    const spec = { strength: 55 + index, skillRate: 0.35, countrySlug: "vietnam", formation: null, stars: [] };
    const roster = generateTeamRoster({
      generatedTeamId: index,
      teamId: index,
      seed: 5000 + index,
      spec,
      formation: ETeamFormation.F433,
    });
    assert.equal(roster.length, 11);
    for (const player of roster) {
      assert.deepEqual(player.skills, [], `${player.name} of team ${index} has no skill`);
      assert.deepEqual(player.skillSlugs, []);
    }
  }
});

test("SP1: a story star keeps his skill; the rest of the team stays without one", () => {
  const spec = { strength: 60, skillRate: 0.2, countrySlug: "vietnam", formation: null, stars: [] };
  const roster = generateTeamRoster({ generatedTeamId: 2, teamId: 2, seed: 99, spec, formation: ETeamFormation.F433 });
  const star = {
    name: "Kiên",
    position: "GK",
    strength: 75,
    skill: EPlayerSkill.IRON_GRIP,
    skillSlug: "iron-grip",
    intro: "",
  };
  const placed = placeCustomStars({ roster, stars: [star], seed: 99, teamId: 2, formation: ETeamFormation.F433 });
  const skilled = placed.filter((player) => player.skills.length);
  assert.deepEqual(skilled.map((player) => player.name), ["Kiên"]);
  assert.deepEqual(skilled[0].skills, [EPlayerSkill.IRON_GRIP]);
});

function card(userPlayerId, name, skills) {
  return {
    userPlayerId,
    name,
    positions: [{ position: "ST", effect: 1 }],
    totalStats: { pace: 70 },
    skills: skills.map((id) => ({ id, name: `skill-${id}` })),
  };
}

function trainingRoom() {
  const players = [card(1, "Thường", []), card(2, "Loki", [EPlayerSkill.SHOOT_THUNDER, EPlayerSkill.LIGHTNING_DRIBBLE])];
  return new TrainingRoomService({ getMyPlayers: async () => players });
}

test("SP3: every skill drill names the skill it shows", () => {
  assert.deepEqual(TRAINING_SKILL_EVENTS, {
    skill: EPlayerSkill.SHOOT_THUNDER,
    dribble_magic: EPlayerSkill.DRIBBLE_MAGIC,
    dribble_lightning: EPlayerSkill.LIGHTNING_DRIBBLE,
    tank_tackle: EPlayerSkill.TANK_TACKLE,
  });
});

test("SP3: an ordinary player cannot run a skill drill; the owner of the skill can", async () => {
  const service = trainingRoom();
  const user = { id: 1 };
  for (const event of Object.keys(TRAINING_SKILL_EVENTS)) {
    await assert.rejects(
      service.triggerEvent(user, { event, selectedPlayerId: 1 }),
      (error) => error.getStatus?.() === 400 && /không có skill/.test(error.message),
      `${event} is refused to an ordinary player`,
    );
  }
  const shot = await service.triggerEvent(user, { event: "skill", selectedPlayerId: 2 });
  assert.equal(shot.snapshot.highlight.skill, EPlayerSkill.SHOOT_THUNDER);
  await assert.rejects(
    service.triggerEvent(user, { event: "tank_tackle", selectedPlayerId: 2 }),
    /không có skill/,
    "Loki has no Tank Tackle",
  );
  const drill = await service.triggerEvent(user, { event: "shooting", selectedPlayerId: 1 });
  assert.equal(drill.snapshot.highlight.skill, null, "ordinary drills stay open to everyone");
});
