const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const {
  toAttackingAiRole,
  toCoreMatchRole,
  toMatchRole,
} = require("../src/modules/match/match-roles.util.ts");

// plan.md 1.4: one role table for every match module.

test("every position code maps to one role", () => {
  const expected = {
    GK: "GK",
    CB: "CB",
    LCB: "CB",
    LB: "FB",
    RWB: "FB",
    LWB: "FB",
    CDM: "DM",
    CM: "CM",
    LCM: "CM",
    RCM: "CM",
    CAM: "AM",
    LM: "W",
    RM: "W",
    LW: "W",
    RW: "W",
    ST: "ST",
    LST: "ST",
    RST: "ST",
    CF: "ST",
    SS: "ST",
  };
  Object.entries(expected).forEach(([code, role]) => {
    assert.equal(toMatchRole(code), role, code);
    assert.equal(toMatchRole(code.toLowerCase()), role, `${code} lower case`);
  });
  assert.equal(toMatchRole("unknown"), "CM");
});

test("narrower views fold attacking and defensive midfielders consistently", () => {
  assert.equal(toCoreMatchRole("CAM"), "CM");
  assert.equal(toCoreMatchRole("CDM"), "DM");
  assert.equal(toAttackingAiRole("CDM"), "CM");
  assert.equal(toAttackingAiRole("LM"), "W");
});

test("wing-backs are full backs and LCM/RCM are midfielders in every module", () => {
  assert.equal(toCoreMatchRole("LWB"), "FB");
  assert.equal(toCoreMatchRole("LCM"), "CM");
  assert.equal(toCoreMatchRole("RCM"), "CM");
});

test("match modules no longer carry their own role tables", () => {
  const dir = path.resolve(__dirname, "../src/modules/match");
  [
    "match-movement.util.ts",
    "match-simulation.util.ts",
    "match-defensive-ai.util.ts",
    "match-attacking-runs.util.ts",
    "match-attacking-structure.util.ts",
    "match-attacking-ai.util.ts",
  ].forEach((file) => {
    const source = fs.readFileSync(path.join(dir, file), "utf8");
    const body = source.slice(source.indexOf("function normalizeRole("));
    const fn = body.slice(0, body.indexOf("\n}\n"));
    assert.match(
      fn,
      /return to(Core|Attacking|)\w*Role\(role\);/,
      `${file} delegates to match-roles.util`,
    );
  });
});
