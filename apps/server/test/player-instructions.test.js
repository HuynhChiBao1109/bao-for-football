/**
 * logic.md 7.8: individual player instructions ("chỉ đạo cá nhân"), plan.md 40.1.
 *
 * The catalogue, the checks on save (PI10), the merge (IA / PI8), the filter by
 * lineup slot (PI7) and the man-marking targets (MM1 / MM2) of
 * team/player-instructions.ts, and the pure engine helpers of
 * match/match-player-instruction.util.ts (tables IT, DS, MM). No database, no
 * match is played.
 * Run: node --test test/player-instructions.test.js
 */
const path = require("node:path");
const fs = require("node:fs");

const root = fs.realpathSync.native(path.resolve(__dirname, ".."));
process.env.NODE_PATH = root;
require("node:module").Module._initPaths();
require(path.join(root, "node_modules/ts-node")).register({
  transpileOnly: true,
  project: path.join(root, "tsconfig.json"),
});

const test = require("node:test");
const assert = require("node:assert/strict");

const src = (file) => require(path.join(root, "src", file));
const pi = src("modules/team/player-instructions.ts");
const mi = src("modules/match/match-player-instruction.util.ts");
const { DEFAULT_PLAYER_AI_PROFILE } = src("modules/player/player-ai.types.ts");
const { toMatchRole } = src("modules/match/match-roles.util.ts");
const { PLAYER_STYLE_BALANCE, applyPlayerStyleTendencies } = src(
  "modules/match/match-player-style.util.ts",
);

const M = pi.PLAYER_INSTRUCTION_MESSAGES;
const B = mi.PLAYER_INSTRUCTION_BALANCE;
const OUTFIELD = ["CB", "FB", "CDM", "CM", "CAM", "W", "ST"];

const near = (actual, expected, message) =>
  assert.ok(Math.abs(actual - expected) < 1e-9, `${message ?? "value"}: ${actual} ≠ ${expected}`);
const clone = (value) => JSON.parse(JSON.stringify(value));
/** The refusal reason, or a failure when the input was accepted. */
const reasonOf = (result) => {
  assert.equal(result.ok, false, `expected a refusal, got ${JSON.stringify(result)}`);
  return result.message;
};

// ─── Catalogue (IG / IT) ─────────────────────────────────────────────────────

/** logic.md 7.8 table IG, written out again so a change in the catalogue is noticed. */
const IG = {
  defensiveSupport: {
    label: "Hỗ trợ phòng ngự",
    options: { stay_forward: "Ở lại phía trên", come_back: "Lùi về phòng ngự" },
    positions: ["CAM", "W", "ST"],
  },
  marking: {
    label: "Kèm người",
    options: { tight: "Kèm sát trong khu vực", man: "Kèm 1 đối 1" },
    positions: OUTFIELD,
  },
  pressing: {
    label: "Áp sát",
    options: { press_more: "Áp sát quyết liệt", hold_shape: "Giữ vị trí" },
    positions: OUTFIELD,
  },
  tackling: {
    label: "Tắc bóng",
    options: { hard: "Vào bóng quyết liệt", careful: "Giữ chân" },
    positions: OUTFIELD,
  },
  forwardRuns: {
    label: "Dâng lên khi tấn công",
    options: { stay_back: "Ở lại", get_forward: "Dâng cao" },
    positions: ["FB", "CDM", "CM", "CAM"],
  },
  boxRuns: {
    label: "Vào vòng cấm khi tạt",
    options: { into_box: "Xâm nhập vòng cấm", edge: "Đứng rìa vòng cấm" },
    positions: ["FB", "CDM", "CM", "CAM", "W"],
  },
  runType: {
    label: "Kiểu chạy chỗ",
    options: { in_behind: "Chạy sau lưng hàng thủ", come_short: "Lùi nhận bóng" },
    positions: ["W", "ST"],
  },
  width: {
    label: "Bám biên / bó vào",
    options: { stay_wide: "Bám biên", cut_inside: "Bó vào trong" },
    positions: ["FB", "W"],
  },
  shooting: {
    label: "Dứt điểm",
    options: { more: "Sút nhiều hơn", less: "Hạn chế sút" },
    positions: OUTFIELD,
  },
  dribbling: {
    label: "Rê dắt",
    options: { more: "Rê nhiều hơn", less: "Hạn chế rê" },
    positions: OUTFIELD,
  },
  passing: {
    label: "Chuyền bóng",
    options: { safe: "Chuyền an toàn", risky: "Chuyền mạo hiểm" },
    positions: ["GK", ...OUTFIELD],
  },
  crossing: {
    label: "Tạt bóng",
    options: { more: "Tạt nhiều hơn", less: "Hạn chế tạt" },
    positions: ["FB", "W"],
  },
};

test("IG: the catalogue is the table: 12 groups, two choices each, the positions of each", () => {
  const keys = pi.PLAYER_INSTRUCTION_CATALOG.map((group) => group.key);
  assert.deepEqual(keys, Object.keys(IG));
  assert.deepEqual(keys, [...pi.PLAYER_INSTRUCTION_GROUP_KEYS]);
  assert.ok(!keys.includes("keeper") && !keys.includes("duties"), "phase 2 groups are not here");
  for (const group of pi.PLAYER_INSTRUCTION_CATALOG) {
    const expected = IG[group.key];
    assert.equal(group.label, expected.label);
    assert.equal(group.options.length, 2, `${group.key}: left and right choice`);
    assert.deepEqual(
      Object.fromEntries(group.options.map((option) => [option.value, option.label])),
      expected.options,
    );
    assert.deepEqual([...group.positions], expected.positions, `${group.key}: positions`);
    assert.equal(pi.getInstructionGroup(group.key), group);
  }
  assert.equal(pi.getInstructionGroup("keeper"), null);
  assert.equal(pi.getInstructionGroup(undefined), null);
  assert.equal(pi.PLAYER_INSTRUCTION_DEFAULT_LABEL, "Mặc định");
});

test("IT: every choice has one short line for the effect and one for the cost", () => {
  for (const group of pi.PLAYER_INSTRUCTION_CATALOG) {
    for (const option of group.options) {
      for (const line of [option.effect, option.cost]) {
        const label = `${group.key}.${option.value}: "${line}"`;
        assert.equal(typeof line, "string", label);
        assert.ok(Array.from(line).length >= 12, `${label} says something`);
        assert.ok(Array.from(line).length <= 50, `${label} fits one line on a phone`);
        assert.ok(!line.includes("\n"), `${label} is one line`);
        assert.ok(line.endsWith("."), `${label} ends with a full stop`);
      }
      assert.notEqual(option.effect, option.cost);
    }
  }
});

test("IG: the catalogue cannot be changed in place", () => {
  assert.ok(Object.isFrozen(pi.PLAYER_INSTRUCTION_CATALOG));
  const group = pi.PLAYER_INSTRUCTION_CATALOG[0];
  assert.ok(Object.isFrozen(group) && Object.isFrozen(group.options) && Object.isFrozen(group.options[0]));
  assert.ok(Object.isFrozen(group.positions));
  assert.ok(Object.isFrozen(pi.PLAYER_INSTRUCTION_LIMITS));
  assert.deepEqual({ ...pi.PLAYER_INSTRUCTION_LIMITS }, { maxManOrders: 4, maxMarkersPerTarget: 2 });
});

test("IU2: the target positions on the Squad page, none of them the goalkeeper", () => {
  assert.deepEqual(
    [...pi.MARK_TARGET_POSITIONS],
    ["ST", "SS", "CAM", "LW", "RW", "LM", "RM", "CM", "CDM", "LB", "RB", "CB"],
  );
  for (const position of pi.MARK_TARGET_POSITIONS) {
    assert.equal(pi.normalizeInstructionPosition(position), position);
    assert.notEqual(pi.toMarkTargetGroup(position), "GK");
  }
  assert.equal(pi.MARK_TARGET_STAR_LABEL, "Ngôi sao của họ");
});

// ─── Positions (5.7, IG header, MM1) ─────────────────────────────────────────

test("IG: position groups are the engine's roles (5.7), with CDM and CAM written out", () => {
  const codes = [
    "GK", "CB", "LCB", "RCB", "SW", "LB", "RB", "LWB", "RWB", "WB", "FB", "CDM", "DM", "LDM", "RDM",
    "CM", "LCM", "RCM", "CAM", "AM", "LAM", "RAM", "LW", "RW", "LM", "RM", "W", "ST", "LST", "RST",
    "CF", "SS", "FW", "LF", "RF", "DMF", "XYZ", "", null, undefined, " lw ", "cam", "constructor",
  ];
  const written = { DM: "CDM", AM: "CAM" };
  for (const code of codes) {
    const role = toMatchRole(code);
    assert.equal(pi.toInstructionPositionGroup(code), written[role] ?? role, `code ${code}`);
  }
  // The header of table IG.
  for (const code of ["LW", "RW", "LM", "RM"]) assert.equal(pi.toInstructionPositionGroup(code), "W");
  for (const code of ["ST", "CF", "SS"]) assert.equal(pi.toInstructionPositionGroup(code), "ST");
  for (const code of ["LB", "RB", "LWB", "RWB"]) assert.equal(pi.toInstructionPositionGroup(code), "FB");
  // Legacy codes: the attacking midfielder is always written CAM.
  assert.equal(pi.toInstructionPositionGroup("AM"), "CAM");
  assert.equal(pi.toInstructionPositionGroup("DM"), "CDM");
  assert.equal(pi.normalizeInstructionPosition("am"), "CAM");
  assert.equal(pi.normalizeInstructionPosition("dm"), "CDM");
  assert.equal(pi.normalizeInstructionPosition(" st "), "ST");
  assert.equal(pi.normalizeInstructionPosition("XYZ"), null);
  assert.equal(pi.normalizeInstructionPosition(""), null);
  assert.equal(pi.normalizeInstructionPosition(null), null);
  assert.equal(pi.normalizeInstructionPosition("constructor"), null);
});

test("MM1: mark-target groups keep the side", () => {
  const groups = {
    ST: "ST", SS: "ST", CF: "ST", LST: "ST", RST: "ST",
    LW: "LW", LM: "LW", RW: "RW", RM: "RW",
    CAM: "CAM", AM: "CAM", CM: "CM", LCM: "CM", RCM: "CM", CDM: "CDM", DM: "CDM",
    LB: "LB", LWB: "LB", RB: "RB", RWB: "RB", CB: "CB", LCB: "CB", RCB: "CB",
    GK: "GK", XYZ: "CM",
  };
  for (const [code, group] of Object.entries(groups)) {
    assert.equal(pi.toMarkTargetGroup(code), group, code);
  }
});

const GROUPS_AT = {
  GK: ["passing"],
  CB: ["marking", "pressing", "tackling", "shooting", "dribbling", "passing"],
  FB: [
    "marking", "pressing", "tackling", "forwardRuns", "boxRuns", "width", "shooting", "dribbling",
    "passing", "crossing",
  ],
  CDM: ["marking", "pressing", "tackling", "forwardRuns", "boxRuns", "shooting", "dribbling", "passing"],
  CM: ["marking", "pressing", "tackling", "forwardRuns", "boxRuns", "shooting", "dribbling", "passing"],
  CAM: [
    "defensiveSupport", "marking", "pressing", "tackling", "forwardRuns", "boxRuns", "shooting",
    "dribbling", "passing",
  ],
  W: [
    "defensiveSupport", "marking", "pressing", "tackling", "boxRuns", "runType", "width", "shooting",
    "dribbling", "passing", "crossing",
  ],
  ST: ["defensiveSupport", "marking", "pressing", "tackling", "runType", "shooting", "dribbling", "passing"],
};

test("PI7: the groups each position offers", () => {
  for (const [position, keys] of Object.entries(GROUPS_AT)) {
    assert.deepEqual(
      pi.getInstructionGroupsForPosition(position).map((group) => group.key),
      keys,
      position,
    );
    for (const key of pi.PLAYER_INSTRUCTION_GROUP_KEYS) {
      assert.equal(pi.isInstructionAvailable(key, position), keys.includes(key), `${key} at ${position}`);
    }
  }
  assert.equal(pi.isInstructionAvailable("width", "RWB"), true);
  assert.equal(pi.isInstructionAvailable("forwardRuns", "CB"), false, "centre-backs stay anyway");
  assert.equal(pi.isInstructionAvailable("boxRuns", "ST"), false, "strikers go in anyway");
  assert.equal(pi.isInstructionAvailable("roam", "CM"), false);
});

// ─── One player's instructions (PI10) ────────────────────────────────────────

test("PI10: no instructions is fine and means null", () => {
  for (const input of [{}, null, undefined, { pressing: null, tackling: undefined }]) {
    assert.deepEqual(pi.validatePlayerInstructions(input), { ok: true, instructions: null });
  }
});

test("PI10: a valid object comes back clean, in catalogue order", () => {
  const input = {
    crossing: "more",
    markTarget: { by: "position", position: " lm " },
    pressing: "press_more",
    marking: "man",
    defensiveSupport: "come_back",
  };
  const before = clone(input);
  const result = pi.validatePlayerInstructions(input);
  assert.deepEqual(result, {
    ok: true,
    instructions: {
      defensiveSupport: "come_back",
      marking: "man",
      markTarget: { by: "position", position: "LM" },
      pressing: "press_more",
      crossing: "more",
    },
  });
  assert.deepEqual(Object.keys(result.instructions), [
    "defensiveSupport", "marking", "markTarget", "pressing", "crossing",
  ]);
  assert.deepEqual(input, before, "the input is not changed");

  // Every choice of every group is accepted.
  for (const group of pi.PLAYER_INSTRUCTION_CATALOG) {
    for (const option of group.options) {
      const one = { [group.key]: option.value };
      if (option.value === "man") one.markTarget = { by: "star" };
      assert.deepEqual(pi.validatePlayerInstructions(one), { ok: true, instructions: one });
    }
  }
});

test("PI10 / MM: the three ways to write a target", () => {
  const target = (markTarget) =>
    pi.validatePlayerInstructions({ marking: "man", markTarget }).instructions.markTarget;
  assert.deepEqual(target({ by: "star", note: "kept out" }), { by: "star" });
  assert.deepEqual(target({ by: "position", position: "am" }), { by: "position", position: "CAM" });
  assert.deepEqual(target({ by: "position", position: "RST" }), { by: "position", position: "RST" });
  assert.deepEqual(target({ by: "player", playerId: 77 }), { by: "player", playerId: 77 });
  assert.deepEqual(target({ by: "player", playerId: "77", position: "dm" }), {
    by: "player",
    playerId: 77,
    position: "CDM",
  });
  assert.deepEqual(target({ by: "player", playerId: 5, position: null }), { by: "player", playerId: 5 });
});

test("PI10: refused with the reason: input that is not an object", () => {
  for (const input of ["press_more", 5, true, [], [{ pressing: "press_more" }]]) {
    assert.equal(
      reasonOf(pi.validatePlayerInstructions(input)),
      "Chỉ đạo cá nhân không hợp lệ: cần gửi các nhóm chỉ đạo của một cầu thủ.",
    );
  }
});

test("PI10: refused with the reason: unknown group", () => {
  assert.equal(
    reasonOf(pi.validatePlayerInstructions({ roam: "free" })),
    'Nhóm chỉ đạo "roam" không tồn tại.',
  );
  // Phase 2 groups are not accepted yet.
  assert.equal(
    reasonOf(pi.validatePlayerInstructions({ keeper: "sweeper" })),
    'Nhóm chỉ đạo "keeper" không tồn tại.',
  );
  assert.equal(
    reasonOf(pi.validatePlayerInstructions({ pressing: "press_more", duties: ["penalty"] })),
    'Nhóm chỉ đạo "duties" không tồn tại.',
  );
  assert.equal(
    reasonOf(pi.validatePlayerInstructions({ toString: "x" })),
    'Nhóm chỉ đạo "toString" không tồn tại.',
  );
});

test("PI10: refused with the reason: unknown choice", () => {
  assert.equal(
    reasonOf(pi.validatePlayerInstructions({ pressing: "always" })),
    'Nhóm "Áp sát" không có lựa chọn "always". Hãy chọn "Áp sát quyết liệt", "Giữ vị trí" hoặc để Mặc định.',
  );
  assert.equal(
    reasonOf(pi.validatePlayerInstructions({ shooting: 1 })),
    'Nhóm "Dứt điểm" không có lựa chọn "1". Hãy chọn "Sút nhiều hơn", "Hạn chế sút" hoặc để Mặc định.',
  );
  // A choice of another group, a different case, an empty text: all unknown here.
  for (const input of [
    { pressing: "hard" },
    { pressing: "Press_More" },
    { pressing: "" },
    { marking: "zonal" },
    { passing: "more" },
  ]) {
    assert.match(reasonOf(pi.validatePlayerInstructions(input)), /không có lựa chọn/);
  }
});

test("PI10: refused with the reason: man marking without a target", () => {
  for (const input of [{ marking: "man" }, { marking: "man", markTarget: null }]) {
    assert.equal(
      reasonOf(pi.validatePlayerInstructions(input)),
      'Chỉ đạo "Kèm 1 đối 1" cần có mục tiêu: hãy chọn cầu thủ đối phương cần kèm.',
    );
  }
});

test("PI10: refused with the reason: a target without man marking (not dropped silently)", () => {
  for (const input of [
    { markTarget: { by: "star" } },
    { marking: "tight", markTarget: { by: "star" } },
    { pressing: "press_more", markTarget: { by: "position", position: "ST" } },
  ]) {
    assert.equal(
      reasonOf(pi.validatePlayerInstructions(input)),
      'Mục tiêu kèm chỉ dùng cùng chỉ đạo "Kèm 1 đối 1". Hãy bỏ mục tiêu hoặc chọn "Kèm 1 đối 1".',
    );
  }
});

test("PI10: refused with the reason: malformed target", () => {
  const malformed = [
    "ST",
    7,
    [],
    {},
    { by: "zone" },
    { position: "ST" },
    { by: "position" },
    { by: "position", position: 9 },
    { by: "position", position: "   " },
    { by: "player" },
    { by: "player", playerId: 0 },
    { by: "player", playerId: -3 },
    { by: "player", playerId: 1.5 },
    { by: "player", playerId: "abc" },
    { by: "player", playerId: null, position: "ST" },
    { by: "player", playerId: 7, position: 3 },
  ];
  for (const markTarget of malformed) {
    assert.equal(
      reasonOf(pi.validatePlayerInstructions({ marking: "man", markTarget })),
      "Mục tiêu kèm không hợp lệ: hãy chọn ngôi sao của họ, một vị trí hoặc một cầu thủ của đối phương.",
      JSON.stringify(markTarget),
    );
  }
  assert.equal(
    reasonOf(pi.validatePlayerInstructions({ marking: "man", markTarget: { by: "position", position: "QB" } })),
    'Vị trí mục tiêu "QB" không hợp lệ.',
  );
  assert.equal(
    reasonOf(
      pi.validatePlayerInstructions({
        marking: "man",
        markTarget: { by: "player", playerId: 7, position: "QB" },
      }),
    ),
    'Vị trí mục tiêu "QB" không hợp lệ.',
  );
});

test("PI10: refused with the reason: the goalkeeper as target", () => {
  for (const markTarget of [
    { by: "position", position: "GK" },
    { by: "position", position: " gk " },
    { by: "player", playerId: 7, position: "GK" },
  ]) {
    assert.equal(
      reasonOf(pi.validatePlayerInstructions({ marking: "man", markTarget })),
      "Không thể kèm thủ môn. Hãy chọn một cầu thủ khác của đối phương.",
    );
  }
});

test("PI10: refused with the reason: stay back together with into the box", () => {
  assert.equal(
    reasonOf(pi.validatePlayerInstructions({ forwardRuns: "stay_back", boxRuns: "into_box" })),
    '"Ở lại" (Dâng lên khi tấn công) và "Xâm nhập vòng cấm" (Vào vòng cấm khi tạt) trái nhau. Hãy bỏ một trong hai.',
  );
  // The other three combinations of the two groups are fine.
  for (const input of [
    { forwardRuns: "stay_back", boxRuns: "edge" },
    { forwardRuns: "get_forward", boxRuns: "into_box" },
    { forwardRuns: "get_forward", boxRuns: "edge" },
  ]) {
    assert.deepEqual(pi.validatePlayerInstructions(input), { ok: true, instructions: input });
  }
});

test("PI10: the fixed reasons are exported for the service and the UI", () => {
  assert.ok(Object.isFrozen(M));
  assert.deepEqual(Object.keys(M).sort(), [
    "contradictoryRuns", "manNeedsTarget", "mapNotAnObject", "notAnObject", "targetGoalkeeper",
    "targetMalformed", "targetWithoutMan",
  ]);
  assert.equal(reasonOf(pi.validatePlayerInstructions({ marking: "man" })), M.manNeedsTarget);
});

// ─── The team's map: stored column, merge, team rules (IA, PI8, PI10) ────────

test("PI8: the stored column is read without ever failing", () => {
  assert.deepEqual(pi.normalizeStoredTeamInstructions(null), {});
  assert.deepEqual(pi.normalizeStoredTeamInstructions(undefined), {});
  assert.deepEqual(pi.normalizeStoredTeamInstructions("not json"), {});
  assert.deepEqual(pi.normalizeStoredTeamInstructions("[1,2]"), {});
  assert.deepEqual(pi.normalizeStoredTeamInstructions(7), {});
  const stored = {
    12: { pressing: "press_more" },
    13: { pressing: "no_such_choice" },
    14: {},
    15: null,
    abc: { pressing: "press_more" },
    "-4": { pressing: "press_more" },
    16: { marking: "man", markTarget: { by: "position", position: "am" } },
  };
  const expected = {
    12: { pressing: "press_more" },
    16: { marking: "man", markTarget: { by: "position", position: "CAM" } },
  };
  assert.deepEqual(pi.normalizeStoredTeamInstructions(stored), expected);
  assert.deepEqual(pi.normalizeStoredTeamInstructions(JSON.stringify(stored)), expected);
});

const STORED = {
  1: { pressing: "press_more", tackling: "hard" },
  2: { tackling: "hard" },
  3: { shooting: "more" },
  9: { passing: "safe" },
};
const OWNED = [1, 2, 3, 4];

test("IA / PI8: a save without the field keeps everything, minus players the team lost", () => {
  for (const patch of [undefined, null]) {
    assert.deepEqual(pi.mergeTeamInstructions(STORED, patch, OWNED), {
      ok: true,
      instructions: { 1: STORED[1], 2: STORED[2], 3: STORED[3] },
    });
  }
  assert.deepEqual(pi.mergeTeamInstructions(null, undefined, OWNED), { ok: true, instructions: {} });
  assert.deepEqual(pi.mergeTeamInstructions(STORED, {}, []), { ok: true, instructions: {} });
});

test("IA / PI8: each player in the patch is replaced, deleted or added; the others are kept", () => {
  const before = clone(STORED);
  const patch = {
    2: { dribbling: "less" },
    3: null,
    4: { marking: "man", markTarget: { by: "star" } },
  };
  const merged = pi.mergeTeamInstructions(STORED, patch, OWNED);
  assert.deepEqual(merged, {
    ok: true,
    instructions: {
      1: { pressing: "press_more", tackling: "hard" },
      2: { dribbling: "less" },
      4: { marking: "man", markTarget: { by: "star" } },
    },
  });
  assert.equal(merged.instructions[2].tackling, undefined, "replaced as a whole, not merged group by group");
  assert.deepEqual(STORED, before, "the stored map is not changed");

  assert.deepEqual(pi.mergeTeamInstructions(STORED, { 1: {} }, OWNED).instructions, {
    2: STORED[2],
    3: STORED[3],
  });
  assert.deepEqual(pi.mergeTeamInstructions(STORED, { 1: { shooting: "less" } }, OWNED).instructions[1], {
    shooting: "less",
  });
  // The stored column may arrive as JSON text; the owned ids as a Set or as strings.
  assert.deepEqual(
    pi.mergeTeamInstructions(JSON.stringify(STORED), { 2: null }, new Set(["1", "2", "3"])).instructions,
    { 1: STORED[1], 3: STORED[3] },
  );
});

test("PI8: a player the team does not own is never stored, from the patch either", () => {
  const merged = pi.mergeTeamInstructions(STORED, { 9: { passing: "risky" }, 50: { tackling: "hard" } }, OWNED);
  assert.deepEqual(merged, { ok: true, instructions: { 1: STORED[1], 2: STORED[2], 3: STORED[3] } });
});

test("IA / PI10: a bad patch refuses the whole save, with the player it belongs to", () => {
  for (const patch of [[], "x", 5]) {
    assert.deepEqual(pi.mergeTeamInstructions(STORED, patch, OWNED), {
      ok: false,
      message: "Dữ liệu chỉ đạo cá nhân không hợp lệ: cần danh sách chỉ đạo theo mã cầu thủ.",
    });
  }
  assert.deepEqual(pi.mergeTeamInstructions(STORED, { abc: {} }, OWNED), {
    ok: false,
    message: 'Mã cầu thủ "abc" trong chỉ đạo cá nhân không hợp lệ.',
  });
  assert.deepEqual(pi.mergeTeamInstructions(STORED, { 1: { shooting: "less" }, 2: { pressing: "nope" } }, OWNED), {
    ok: false,
    message:
      'Nhóm "Áp sát" không có lựa chọn "nope". Hãy chọn "Áp sát quyết liệt", "Giữ vị trí" hoặc để Mặc định.',
    userPlayerId: 2,
  });
  assert.deepEqual(pi.mergeTeamInstructions(STORED, { 4: { marking: "man" } }, OWNED), {
    ok: false,
    message: M.manNeedsTarget,
    userPlayerId: 4,
  });
});

const man = (markTarget) => ({ marking: "man", markTarget });

test("PI10: at most four man-marking orders in a team", () => {
  const four = {
    1: man({ by: "position", position: "ST" }),
    2: man({ by: "position", position: "ST" }),
    3: man({ by: "star" }),
    4: man({ by: "star" }),
    5: { marking: "tight" },
    6: { pressing: "press_more" },
  };
  assert.deepEqual(pi.validateTeamInstructions(four), { ok: true });
  const five = { ...four, 7: man({ by: "position", position: "CAM" }) };
  assert.deepEqual(pi.validateTeamInstructions(five), {
    ok: false,
    message:
      "Mỗi đội chỉ được tối đa 4 lệnh kèm 1 đối 1 (đang có 5): khối phòng ngự cần đủ người giữ hàng.",
  });
  assert.deepEqual(pi.validateTeamInstructions({}), { ok: true });
  assert.deepEqual(pi.validateTeamInstructions(null), { ok: true });
  assert.deepEqual(pi.validateTeamInstructions(undefined), { ok: true });
});

test("PI10: at most two orders with the same target", () => {
  const three = (markTarget) => ({ 1: man(markTarget), 2: man(markTarget), 3: man(markTarget) });
  assert.deepEqual(pi.validateTeamInstructions(three({ by: "position", position: "ST" })), {
    ok: false,
    message: 'Tối đa 2 cầu thủ cùng kèm một mục tiêu. Đang có 3 lệnh kèm "Vị trí ST của họ".',
  });
  assert.deepEqual(pi.validateTeamInstructions(three({ by: "star" })), {
    ok: false,
    message: 'Tối đa 2 cầu thủ cùng kèm một mục tiêu. Đang có 3 lệnh kèm "Ngôi sao của họ".',
  });
  assert.deepEqual(pi.validateTeamInstructions(three({ by: "player", playerId: 77, position: "ST" })), {
    ok: false,
    message: 'Tối đa 2 cầu thủ cùng kèm một mục tiêu. Đang có 3 lệnh kèm "Cầu thủ đối phương đã chọn".',
  });
  // The legacy code is the same position.
  assert.equal(
    reasonOf(
      pi.validateTeamInstructions({
        1: man({ by: "position", position: "am" }),
        2: man({ by: "position", position: "CAM" }),
        3: man({ by: "position", position: "CAM" }),
      }),
    ),
    'Tối đa 2 cầu thủ cùng kèm một mục tiêu. Đang có 3 lệnh kèm "Vị trí CAM của họ".',
  );
  // Two on one target (double marking, MM12) and two on another are fine.
  assert.deepEqual(
    pi.validateTeamInstructions({
      1: man({ by: "position", position: "ST" }),
      2: man({ by: "position", position: "ST" }),
      3: man({ by: "player", playerId: 77, position: "ST" }),
      4: man({ by: "player", playerId: 78, position: "ST" }),
    }),
    { ok: true },
  );
});

test("PI10: nobody in the team with both stay back and into the box", () => {
  assert.deepEqual(
    pi.validateTeamInstructions({
      3: { pressing: "press_more" },
      7: { forwardRuns: "stay_back", boxRuns: "into_box" },
    }),
    { ok: false, message: M.contradictoryRuns, userPlayerId: 7 },
  );
});

test("PI10 / PI8: with the starting XI given, a benched player's order is not counted", () => {
  const five = {
    1: man({ by: "position", position: "ST" }),
    2: man({ by: "position", position: "ST" }),
    3: man({ by: "position", position: "ST" }),
    4: man({ by: "star" }),
    5: man({ by: "star" }),
  };
  assert.equal(pi.validateTeamInstructions(five).ok, false);
  assert.deepEqual(pi.validateTeamInstructions(five, { startingUserPlayerIds: [1, 2, 4, 5, 20, 21] }), {
    ok: true,
  });
  assert.match(
    reasonOf(pi.validateTeamInstructions(five, { startingUserPlayerIds: new Set([1, 2, 3, 4]) })),
    /Đang có 3 lệnh kèm "Vị trí ST của họ"/,
  );
});

test("MM: a target in words", () => {
  assert.equal(pi.describeMarkTarget({ by: "star" }), "Ngôi sao của họ");
  assert.equal(pi.describeMarkTarget({ by: "position", position: "lw" }), "Vị trí LW của họ");
  assert.equal(pi.describeMarkTarget({ by: "player", playerId: 3 }), "Cầu thủ đối phương đã chọn");
  assert.equal(pi.describeMarkTarget(null), "Không có mục tiêu");
});

// ─── In the lineup (PI7) ─────────────────────────────────────────────────────

const FULL = {
  defensiveSupport: "stay_forward",
  marking: "man",
  markTarget: { by: "position", position: "ST" },
  pressing: "press_more",
  tackling: "hard",
  forwardRuns: "get_forward",
  boxRuns: "edge",
  runType: "in_behind",
  width: "stay_wide",
  shooting: "more",
  dribbling: "less",
  passing: "risky",
  crossing: "more",
};

test("PI7: only the groups of the slot position work (GK, CB, FB, CDM, CM, CAM, W, ST)", () => {
  const before = clone(FULL);
  const slots = {
    GK: "GK", CB: "LCB", FB: "RWB", CDM: "DM", CM: "RCM", CAM: "AM", W: "LM", ST: "SS",
  };
  for (const [group, slot] of Object.entries(slots)) {
    const active = pi.getActiveInstructions(FULL, slot);
    const expected = {};
    for (const key of GROUPS_AT[group]) {
      expected[key] = FULL[key];
      if (key === "marking") expected.markTarget = FULL.markTarget;
    }
    assert.deepEqual(active, expected, `slot ${slot}`);
    assert.notEqual(active, FULL);
  }
  assert.deepEqual(pi.getActiveInstructions(FULL, "GK"), { passing: "risky" });
  assert.equal("markTarget" in pi.getActiveInstructions(FULL, "GK"), false, "no target without the order");
  assert.deepEqual(FULL, before, "the stored instructions are kept as they are");
});

test("PI7: nothing left means null", () => {
  assert.equal(pi.getActiveInstructions({ width: "stay_wide", crossing: "more" }, "CM"), null);
  assert.equal(pi.getActiveInstructions({ defensiveSupport: "stay_forward" }, "CB"), null);
  assert.equal(pi.getActiveInstructions({ marking: "man", markTarget: { by: "star" } }, "GK"), null);
  for (const empty of [null, undefined, {}, "x", []]) {
    assert.equal(pi.getActiveInstructions(empty, "ST"), null);
  }
});

test("PI7: the target only travels with a man order that has one", () => {
  assert.deepEqual(pi.getActiveInstructions({ marking: "tight", markTarget: { by: "star" } }, "CB"), {
    marking: "tight",
  });
  assert.equal(pi.getActiveInstructions({ marking: "man" }, "CB"), null, "a man order without a target does nothing");
  assert.deepEqual(
    pi.getActiveInstructions({ marking: "man", markTarget: { by: "zone" }, tackling: "hard" }, "CB"),
    { tackling: "hard" },
  );
  assert.deepEqual(
    pi.getActiveInstructions({ marking: "man", markTarget: { by: "position", position: "am" } }, "ST"),
    { marking: "man", markTarget: { by: "position", position: "CAM" } },
  );
  // Values that are not a choice of the group are ignored, never passed on to the engine.
  assert.deepEqual(pi.getActiveInstructions({ pressing: "always", tackling: "hard" }, "CM"), {
    tackling: "hard",
  });
  // An unknown slot code plays as a central midfielder in the engine (5.7).
  assert.deepEqual(Object.keys(pi.getActiveInstructions(FULL, "XYZ")), Object.keys(pi.getActiveInstructions(FULL, "CM")));
});

// ─── Man-marking targets (MM1, MM2) ──────────────────────────────────────────

/** An away 4-4-2 in the match frame (already turned round: its strikers stand near y = 76). */
const AWAY = [
  { userPlayerId: 201, playerId: 901, position: "GK", x: 50, y: 6, ovr: 99 },
  { userPlayerId: 202, playerId: 902, position: "LB", x: 16, y: 24, ovr: 74 },
  { userPlayerId: 203, playerId: 903, position: "CB", x: 38, y: 20, ovr: 76 },
  { userPlayerId: 204, playerId: 904, position: "CB", x: 62, y: 20, ovr: 77 },
  { userPlayerId: 205, playerId: 905, position: "RB", x: 84, y: 24, ovr: 73 },
  { userPlayerId: 206, playerId: 906, position: "LM", x: 16, y: 50, ovr: 80 },
  { userPlayerId: 207, playerId: 907, position: "LCM", x: 40, y: 46, ovr: 82 },
  { userPlayerId: 208, playerId: 908, position: "RCM", x: 60, y: 46, ovr: 82 },
  { userPlayerId: 209, playerId: 909, position: "RM", x: 84, y: 50, ovr: 79 },
  { userPlayerId: 210, playerId: 910, position: "LST", x: 40, y: 76, ovr: 85 },
  { userPlayerId: 211, playerId: 911, position: "RST", x: 60, y: 76, ovr: 84 },
];
const LEFT_CB = { id: 1, position: "CB", x: 38, y: 80 };
const RIGHT_CB = { id: 2, position: "CB", x: 62, y: 80 };
const HOLDER = { id: 3, position: "CDM", x: 50, y: 66 };
const STRIKER = { id: 4, position: "ST", x: 58, y: 22 };

/** The target one marker gets against an XI. */
const targetOf = (marker, markTarget, opponents = AWAY) =>
  pi.resolveMarkTargets([{ ...marker, markTarget }], opponents)[0].targetId;
const byPosition = (position) => ({ by: "position", position });

test("MM1: by position: the opponent on exactly that position code", () => {
  assert.equal(targetOf(LEFT_CB, byPosition("LM")), 206);
  assert.equal(targetOf(LEFT_CB, byPosition("RM")), 209);
  // The exact code wins over a nearer player of the same group.
  assert.equal(targetOf(LEFT_CB, byPosition("RST")), 211);
  assert.equal(targetOf(RIGHT_CB, byPosition("LST")), 210);
  // Legacy code on either side is the same position.
  const withTen = [...AWAY, { userPlayerId: 212, playerId: 912, position: "AM", x: 50, y: 60, ovr: 80 }];
  assert.equal(targetOf(HOLDER, byPosition("CAM"), withTen), 212);
  assert.equal(targetOf(HOLDER, byPosition("am"), withTen), 212);
});

test("MM1: by position: no such code, then the same group", () => {
  assert.equal(targetOf(RIGHT_CB, byPosition("LW")), 206, "LW ↔ LM");
  assert.equal(targetOf(LEFT_CB, byPosition("RW")), 209, "RW ↔ RM");
  assert.equal(targetOf(LEFT_CB, byPosition("LWB")), 202, "LB ↔ LWB");
  assert.equal(targetOf(LEFT_CB, byPosition("RWB")), 205, "RB ↔ RWB");
  assert.equal(targetOf(LEFT_CB, byPosition("SS")), 210, "ST ↔ SS ↔ CF");
  assert.equal(targetOf(RIGHT_CB, byPosition("CF")), 211);
  assert.equal(targetOf(HOLDER, byPosition("CM")), 207, "CM: LCM / RCM, equally near, the smaller id");
  // The side is kept: a left winger order never ends on the right midfielder.
  const noLeft = AWAY.filter((player) => player.position !== "LM");
  assert.equal(targetOf(LEFT_CB, byPosition("LW"), noLeft), null);
});

test("MM1: several candidates: the home anchor nearest to the marker's own anchor, then the smaller id", () => {
  assert.equal(targetOf(LEFT_CB, byPosition("ST")), 210);
  assert.equal(targetOf(RIGHT_CB, byPosition("ST")), 211);
  assert.equal(targetOf({ id: 9, position: "CB", x: 50, y: 80 }, byPosition("ST")), 210, "a tie: the smaller id");
  // Two players on the exact code as well.
  assert.equal(targetOf(STRIKER, byPosition("CB")), 204);
  assert.equal(targetOf({ ...STRIKER, x: 42 }, byPosition("CB")), 203);
  // Each of two markers with the same order gets his own striker.
  assert.deepEqual(
    pi.resolveMarkTargets(
      [
        { ...RIGHT_CB, markTarget: byPosition("ST") },
        { ...LEFT_CB, markTarget: byPosition("ST") },
      ],
      AWAY,
    ),
    [
      { markerId: 2, targetId: 211 },
      { markerId: 1, targetId: 210 },
    ],
  );
});

test("MM1: the star: a special card first, then the highest OVR, then the smaller id; never the keeper", () => {
  // No special: the highest OVR of the outfield players (the keeper has 99).
  assert.equal(targetOf(HOLDER, { by: "star" }), 210);
  // A special card is the star whatever his OVR.
  const withSpecial = AWAY.map((player) => (player.userPlayerId === 209 ? { ...player, special: true } : player));
  assert.equal(targetOf(HOLDER, { by: "star" }, withSpecial), 209);
  // Two specials: the higher OVR; equal OVR: the smaller id.
  const twoSpecials = withSpecial.map((player) => (player.userPlayerId === 206 ? { ...player, special: true } : player));
  assert.equal(targetOf(HOLDER, { by: "star" }, twoSpecials), 206);
  const level = twoSpecials.map((player) => ({ ...player, ovr: 80 }));
  assert.equal(targetOf(HOLDER, { by: "star" }, level), 206);
  // A special keeper is still not a target.
  const specialKeeper = AWAY.map((player) => (player.position === "GK" ? { ...player, special: true } : player));
  assert.equal(targetOf(HOLDER, { by: "star" }, specialKeeper), 210);
  // Everybody level, no special: the smallest outfield id.
  assert.equal(targetOf(HOLDER, { by: "star" }, AWAY.map((player) => ({ ...player, ovr: 75 }))), 202);
});

test("MM1: by player: that player, else the recorded position, else nobody", () => {
  assert.equal(targetOf(LEFT_CB, { by: "player", playerId: 908, position: "RCM" }), 208);
  assert.equal(targetOf(LEFT_CB, { by: "player", playerId: 908 }), 208);
  // In a match the client knows opponents by userPlayerId: accepted too.
  assert.equal(targetOf(LEFT_CB, { by: "player", playerId: 208 }), 208);
  // The card id comes first when one number is both.
  const clash = [
    { userPlayerId: 300, playerId: 301, position: "ST", x: 40, y: 76, ovr: 70 },
    { userPlayerId: 301, playerId: 999, position: "ST", x: 60, y: 76, ovr: 70 },
  ];
  assert.equal(targetOf(RIGHT_CB, { by: "player", playerId: 301 }, clash), 300);
  // Not in this XI: the recorded position decides.
  assert.equal(targetOf(LEFT_CB, { by: "player", playerId: 555, position: "RM" }), 209);
  assert.equal(targetOf(RIGHT_CB, { by: "player", playerId: 555, position: "ST" }), 211);
  assert.equal(targetOf(LEFT_CB, { by: "player", playerId: 555 }), null);
  // The keeper is never the target, by id either.
  assert.equal(targetOf(LEFT_CB, { by: "player", playerId: 901 }), null);
  assert.equal(targetOf(STRIKER, { by: "player", playerId: 901, position: "CB" }), 204);
});

test("MM1: nobody found: the order has no target", () => {
  assert.equal(targetOf(HOLDER, byPosition("CAM")), null, "no number ten in a 4-4-2");
  assert.equal(targetOf(HOLDER, byPosition("CDM")), null);
  assert.equal(targetOf(HOLDER, byPosition("QB")), null, "an unknown code matches nobody");
  assert.equal(targetOf(HOLDER, { by: "star" }, []), null);
  assert.equal(targetOf(HOLDER, { by: "star" }, [AWAY[0]]), null, "only a keeper left");
  assert.equal(targetOf(HOLDER, null), null);
  assert.equal(targetOf(HOLDER, undefined), null);
  // MM2: a goalkeeper marks nobody.
  assert.equal(targetOf({ id: 8, position: "GK", x: 50, y: 94 }, { by: "star" }), null);
});

test("MM2: a third marker on one opponent gets nobody", () => {
  const result = pi.resolveMarkTargets(
    [
      { ...LEFT_CB, markTarget: { by: "star" } },
      { ...RIGHT_CB, markTarget: byPosition("LST") },
      { ...HOLDER, markTarget: { by: "player", playerId: 910 } },
      { ...STRIKER, markTarget: byPosition("CB") },
    ],
    AWAY,
  );
  assert.deepEqual(result, [
    { markerId: 1, targetId: 210 },
    { markerId: 2, targetId: 210 },
    { markerId: 3, targetId: null },
    { markerId: 4, targetId: 204 },
  ]);
});

test("MM2: after four orders with a target the next one gets nobody", () => {
  const orders = [
    { ...LEFT_CB, markTarget: byPosition("LST") },
    { id: 5, position: "LB", x: 16, y: 76, markTarget: byPosition("CAM") },
    { ...RIGHT_CB, markTarget: byPosition("RST") },
    { ...HOLDER, markTarget: byPosition("LCM") },
    { ...STRIKER, markTarget: byPosition("CB") },
    { id: 6, position: "RB", x: 84, y: 76, markTarget: byPosition("LM") },
  ];
  assert.deepEqual(pi.resolveMarkTargets(orders, AWAY), [
    { markerId: 1, targetId: 210 },
    { markerId: 5, targetId: null },
    { markerId: 2, targetId: 211 },
    { markerId: 3, targetId: 207 },
    { markerId: 4, targetId: 204 },
    { markerId: 6, targetId: null },
  ]);
  assert.deepEqual(pi.resolveMarkTargets([], AWAY), []);
});

test("MM1 / PI9: an in-match order keeps the team-mates' targets and counts them", () => {
  const striker = { ...STRIKER, markTarget: byPosition("CB") };
  const onStar = { ...HOLDER, markTarget: { by: "star" } };
  const resolve = (marker, assigned) => pi.resolveMarkTargets([marker], AWAY, { assigned })[0].targetId;

  // Nothing assigned, or an empty list: as at kick-off.
  assert.equal(resolve(onStar), 210);
  assert.equal(resolve(onStar, []), 210);
  assert.equal(resolve(onStar, null), 210);
  // One team-mate already marks the star: the pair is a double mark (MM12).
  assert.equal(resolve(onStar, [210]), 210);
  // Two already do: the third marker gets nobody.
  assert.equal(resolve(onStar, [210, 210]), null);
  assert.equal(resolve(striker, [210, 210]), 204, "another target is still free");
  // Four team-mates hold a target: a fifth order gets nobody (PI10).
  assert.equal(resolve(striker, [210, 211, 207, 208]), null);
  assert.equal(resolve(striker, [210, 211, 207]), 204);
  // An order without a target (null) and a target who left the pitch count for nothing.
  assert.equal(resolve(striker, [210, 211, 207, null, undefined]), 204);
  assert.equal(resolve(striker, [210, 211, 207, 999]), 204);
  assert.equal(resolve(onStar, [210, 999, 999]), 210);
  // The goalkeeper is nobody's target, so an id that points at him counts for nothing.
  assert.equal(resolve(striker, [210, 211, 207, 201]), 204);
});

test("MM1: the anchors of both teams are read in one frame", () => {
  // The same XI given in its own formation-editor frame (not turned round) picks the other
  // striker: the caller must pass match-frame anchors.
  const ownFrame = AWAY.map((player) => ({ ...player, x: 100 - player.x, y: 100 - player.y }));
  assert.equal(targetOf(LEFT_CB, byPosition("ST"), AWAY), 210);
  assert.equal(targetOf(LEFT_CB, byPosition("ST"), ownFrame), 211);
});

// ─── Engine helpers: tendencies (IT, PI1, PI5) ───────────────────────────────

const PROFILE = DEFAULT_PLAYER_AI_PROFILE;
const withTendencies = (tendencies) => ({
  code: "custom",
  label: "Custom",
  tendencies: { ...PROFILE.tendencies, ...tendencies },
});

test("PI1: without instructions the profile is the same object", () => {
  for (const active of [
    null,
    undefined,
    {},
    { tackling: "hard" },
    { tackling: "careful" },
    { marking: "tight" },
    { marking: "man", markTarget: { by: "star" } },
    { pressing: "hold_shape" },
  ]) {
    assert.equal(mi.applyInstructionTendencies(PROFILE, active), PROFILE, JSON.stringify(active));
  }
});

/** logic.md 7.8 table IT on the neutral profile: [instruction, the tendencies it leaves changed]. */
const IT_ROWS = [
  [{ defensiveSupport: "stay_forward" }, { defensiveWorkRate: 0.45, stayForwardBias: 0.6 }],
  [{ defensiveSupport: "come_back" }, { defensiveWorkRate: 1.35, stayForwardBias: 0 }],
  [{ pressing: "press_more" }, { defensiveWorkRate: 1.15 }],
  [{ forwardRuns: "stay_back" }, { offBallRunBias: 0.6, boxInfiltrationBias: 0, defensiveWorkRate: 1.1 }],
  [{ forwardRuns: "get_forward" }, { offBallRunBias: 1.35, boxInfiltrationBias: 0.2, defensiveWorkRate: 0.9 }],
  [{ boxRuns: "into_box" }, { boxInfiltrationBias: 0.5 }],
  [{ boxRuns: "edge" }, { boxInfiltrationBias: 0 }],
  [{ runType: "in_behind" }, { offBallRunBias: 1.35, comboBias: 0.9 }],
  [{ runType: "come_short" }, { offBallRunBias: 0.8, comboBias: 1.25, passBias: 1.1 }],
  // × 0.6 on the neutral 1 is exactly the engine's floor for this tendency.
  [{ width: "stay_wide" }, { cutInsideBias: 0.6, crossBias: 1.2 }],
  [{ width: "cut_inside" }, { cutInsideBias: 1.4, crossBias: 0.8, shootBias: 1.08 }],
  [{ shooting: "more" }, { shootBias: 1.25 }],
  [{ shooting: "less" }, { shootBias: 0.75 }],
  [{ dribbling: "more" }, { dribbleBias: 1.25 }],
  [{ dribbling: "less" }, { dribbleBias: 0.75 }],
  [{ passing: "safe" }, { passBias: 1.12, riskTaking: 0.35 }],
  [{ passing: "risky" }, { riskTaking: 0.65, assistBias: 1.15, passBias: 0.95 }],
  [{ crossing: "more" }, { crossBias: 1.4 }],
  [{ crossing: "less" }, { crossBias: 0.6 }],
];

test("IT: every row of the table on the neutral profile", () => {
  const before = clone(PROFILE);
  for (const [active, changed] of IT_ROWS) {
    const result = mi.applyInstructionTendencies(PROFILE, active);
    assert.notEqual(result, PROFILE);
    assert.notEqual(result.tendencies, PROFILE.tendencies);
    assert.deepEqual(result.tendencies, { ...PROFILE.tendencies, ...changed }, JSON.stringify(active));
    assert.equal(result.code, "balanced+instructions");
    assert.equal(result.label, PROFILE.label);
  }
  assert.deepEqual(PROFILE, before, "the input profile is untouched");
});

test("IT: the table of the engine helper covers exactly the catalogue's groups and choices", () => {
  assert.deepEqual(Object.keys(mi.PLAYER_INSTRUCTION_TENDENCIES), [...pi.PLAYER_INSTRUCTION_GROUP_KEYS]);
  for (const group of pi.PLAYER_INSTRUCTION_CATALOG) {
    assert.deepEqual(
      Object.keys(mi.PLAYER_INSTRUCTION_TENDENCIES[group.key]),
      group.options.map((option) => option.value),
      group.key,
    );
  }
  assert.ok(Object.isFrozen(mi.PLAYER_INSTRUCTION_TENDENCIES));
  assert.ok(Object.isFrozen(mi.PLAYER_INSTRUCTION_TENDENCIES.width.stay_wide.mul));
  // The row's own number, away from the floor.
  const curler = withTendencies({ cutInsideBias: 1.7 });
  near(mi.applyInstructionTendencies(curler, { width: "stay_wide" }).tendencies.cutInsideBias, 1.02);
  assert.equal(mi.PLAYER_INSTRUCTION_TENDENCIES.width.stay_wide.mul.cutInsideBias, 0.6);
});

test("IT: \"về 0\" sets the tendency to 0, whatever was there or is added", () => {
  const runner = withTendencies({ stayForwardBias: 0.88, boxInfiltrationBias: 0.4, defensiveWorkRate: 0.18 });
  const back = mi.applyInstructionTendencies(runner, { defensiveSupport: "come_back" }).tendencies;
  assert.equal(back.stayForwardBias, 0);
  assert.equal(back.defensiveWorkRate, 0.243, "a lazy player comes back a little more, not like a worker");
  assert.equal(mi.applyInstructionTendencies(runner, { forwardRuns: "stay_back" }).tendencies.boxInfiltrationBias, 0);
  assert.equal(mi.applyInstructionTendencies(runner, { boxRuns: "edge" }).tendencies.boxInfiltrationBias, 0);
  // "edge" wins over the + 0.2 of "get_forward", in either key order.
  for (const active of [
    { forwardRuns: "get_forward", boxRuns: "edge" },
    { boxRuns: "edge", forwardRuns: "get_forward" },
  ]) {
    assert.equal(mi.applyInstructionTendencies(runner, active).tendencies.boxInfiltrationBias, 0);
  }
});

test("PI5: the result stays inside the range of each tendency", () => {
  const cases = [
    [{ shootBias: 1.8 }, { shooting: "more" }, "shootBias", 1.8],
    [{ shootBias: 0.7 }, { shooting: "less" }, "shootBias", 0.65],
    [{ riskTaking: 0.95 }, { passing: "risky" }, "riskTaking", 1],
    [{ riskTaking: 0.1 }, { passing: "safe" }, "riskTaking", 0],
    [{ stayForwardBias: 0.88 }, { defensiveSupport: "stay_forward" }, "stayForwardBias", 1],
    [{ defensiveWorkRate: 1.6 }, { defensiveSupport: "come_back" }, "defensiveWorkRate", 1.8],
    [{ defensiveWorkRate: 0.18 }, { defensiveSupport: "stay_forward" }, "defensiveWorkRate", 0.081],
    [{ defensiveWorkRate: 0.1 }, { defensiveSupport: "stay_forward" }, "defensiveWorkRate", 0.05],
    [{ offBallRunBias: 1.68 }, { runType: "in_behind" }, "offBallRunBias", 2],
    [{ offBallRunBias: 0.7 }, { forwardRuns: "stay_back" }, "offBallRunBias", 0.6],
    [{ passBias: 1.3 }, { passing: "safe" }, "passBias", 1.4],
    [{ boxInfiltrationBias: 0.94 }, { boxRuns: "into_box" }, "boxInfiltrationBias", 1],
    [{ crossBias: 0.9 }, { crossing: "less" }, "crossBias", 0.6],
    [{ crossBias: 1.9 }, { crossing: "more" }, "crossBias", 2],
    [{ dribbleBias: 0.8 }, { dribbling: "less" }, "dribbleBias", 0.65],
    [{ dribbleBias: 1.6 }, { dribbling: "more" }, "dribbleBias", 1.75],
    [{ comboBias: 1.5 }, { runType: "come_short" }, "comboBias", 1.8],
    [{ assistBias: 1.3 }, { passing: "risky" }, "assistBias", 1.4],
    [{ cutInsideBias: 1.7 }, { width: "cut_inside" }, "cutInsideBias", 2],
  ];
  for (const [tendencies, active, name, expected] of cases) {
    const result = mi.applyInstructionTendencies(withTendencies(tendencies), active);
    assert.equal(result.tendencies[name], expected, `${name} ${JSON.stringify(active)}`);
  }
  for (const [name, [min, max]] of Object.entries(mi.PLAYER_INSTRUCTION_TENDENCY_RANGES)) {
    assert.ok(min < max, name);
  }
  // A tendency no instruction touched is left alone, even outside its range.
  const odd = withTendencies({ passBias: 0.3, shootSkillChargeMultiplier: 2, flairBias: 0.84 });
  const result = mi.applyInstructionTendencies(odd, { shooting: "more" }).tendencies;
  assert.equal(result.passBias, 0.3);
  assert.equal(result.shootSkillChargeMultiplier, 2);
  assert.equal(result.flairBias, 0.84);
  assert.equal("comboBias" in result, false, "an optional tendency nobody touched stays missing");
});

test("PI5: instructions stack with each other and with the player style", () => {
  const stacked = (active) => mi.applyInstructionTendencies(PROFILE, active).tendencies;
  assert.equal(stacked({ width: "cut_inside", shooting: "more" }).shootBias, 1.35);
  assert.equal(stacked({ pressing: "press_more", forwardRuns: "get_forward" }).defensiveWorkRate, 1.035);
  assert.equal(stacked({ defensiveSupport: "stay_forward", pressing: "press_more" }).defensiveWorkRate, 0.5175);
  assert.equal(stacked({ width: "cut_inside", crossing: "more" }).crossBias, 1.12);
  assert.equal(stacked({ runType: "come_short", passing: "safe" }).passBias, 1.232);
  assert.equal(stacked({ forwardRuns: "get_forward", boxRuns: "into_box" }).boxInfiltrationBias, 0.7);
  // The order of the keys does not matter.
  assert.deepEqual(
    stacked({ passing: "risky", runType: "come_short", shooting: "less" }),
    stacked({ shooting: "less", runType: "come_short", passing: "risky" }),
  );

  // On top of a style (5.10): same direction adds up, opposite directions cancel.
  const winger = applyPlayerStyleTendencies(PROFILE, { style: "prolific_winger", strength: 1 });
  const inside = mi.applyInstructionTendencies(winger, { width: "cut_inside" });
  assert.equal(inside.tendencies.cutInsideBias, 1.96);
  assert.equal(inside.tendencies.shootBias, 1.296);
  assert.equal(inside.tendencies.crossBias, 0.68);
  assert.equal(inside.code, "balanced+prolific_winger+instructions");
  const crosser = applyPlayerStyleTendencies(PROFILE, { style: "cross_specialist", strength: 1 });
  assert.equal(mi.applyInstructionTendencies(crosser, { crossing: "less" }).tendencies.crossBias, 0.9);
  // Applying again from the base profile gives the same result (in-match orders, PI9).
  assert.deepEqual(mi.applyInstructionTendencies(winger, { width: "cut_inside" }), inside);
});

// ─── Engine helpers: effort and stamina (PI6, IT) ────────────────────────────

test("PI6: the extra work fades from stamina 45 down to 25", () => {
  assert.equal(mi.getInstructionEffort(100), 1);
  assert.equal(mi.getInstructionEffort(45), 1);
  assert.equal(mi.getInstructionEffort(35), 0.5);
  assert.equal(mi.getInstructionEffort(30), 0.25);
  assert.equal(mi.getInstructionEffort(25), 0);
  assert.equal(mi.getInstructionEffort(0), 0);
  for (const missing of [null, undefined, Number.NaN]) assert.equal(mi.getInstructionEffort(missing), 1);
});

test("IT: stamina drain, each instruction only in the phase it works in", () => {
  const out = { outOfPossession: true };
  const on = { outOfPossession: false };
  const scale = (active, context) => mi.getInstructionStaminaScale(active, context);
  const rows = [
    [{ defensiveSupport: "stay_forward" }, 0.94, 1],
    [{ defensiveSupport: "come_back" }, 1.08, 1],
    [{ marking: "tight" }, 1.03, 1],
    [{ pressing: "press_more" }, 1.06, 1],
    [{ pressing: "hold_shape" }, 0.97, 1],
    [{ forwardRuns: "stay_back" }, 1, 0.96],
    [{ forwardRuns: "get_forward" }, 1, 1.05],
    [{ tackling: "hard", shooting: "more", passing: "risky", width: "stay_wide" }, 1, 1],
  ];
  for (const [active, without, withBall] of rows) {
    near(scale(active, out), without, `${JSON.stringify(active)} out of possession`);
    near(scale(active, on), withBall, `${JSON.stringify(active)} in possession`);
  }
  // Man marking costs only while the order is working.
  const marker = { marking: "man", markTarget: { by: "star" } };
  near(scale(marker, out), 1);
  near(scale(marker, { outOfPossession: true, manActive: false }), 1);
  near(scale(marker, { outOfPossession: true, manActive: true }), 1.08);
  near(scale(marker, { outOfPossession: false, manActive: true }), 1);
  // Several instructions multiply.
  near(scale({ defensiveSupport: "come_back", pressing: "press_more" }, out), 1.08 * 1.06);
  near(scale({ defensiveSupport: "stay_forward", pressing: "hold_shape" }, out), 0.94 * 0.97);
  near(scale({ marking: "tight", pressing: "press_more", forwardRuns: "get_forward" }, out), 1.03 * 1.06);
  near(scale({ marking: "tight", pressing: "press_more", forwardRuns: "get_forward" }, on), 1.05);
  // MM15: while the man order is working it replaces staying forward.
  const both = { ...marker, defensiveSupport: "stay_forward" };
  near(scale(both, { outOfPossession: true, manActive: true }), 1.08);
  near(scale(both, { outOfPossession: true, manActive: false }), 0.94);
});

test("PI6: a tired player stops paying for extra work he no longer does", () => {
  const scale = (active, stamina, manActive = false) =>
    mi.getInstructionStaminaScale(active, { outOfPossession: true, manActive, stamina });
  near(scale({ pressing: "press_more" }, 35), 1.03);
  near(scale({ pressing: "press_more" }, 20), 1);
  near(scale({ defensiveSupport: "come_back" }, 35), 1.04);
  near(scale({ marking: "tight" }, 25), 1);
  near(scale({ marking: "man", markTarget: { by: "star" } }, 35, true), 1.04);
  near(mi.getInstructionStaminaScale({ forwardRuns: "get_forward" }, { outOfPossession: false, stamina: 35 }), 1.025);
  // The savings are not effort: they stay.
  near(scale({ defensiveSupport: "stay_forward" }, 10), 0.94);
  near(scale({ pressing: "hold_shape" }, 10), 0.97);
  near(mi.getInstructionStaminaScale({ forwardRuns: "stay_back" }, { outOfPossession: false, stamina: 10 }), 0.96);
});

// ─── Engine helpers: pressing, tackling, box (IT) ────────────────────────────

test("IT: the cost of being sent to press, with fatigue", () => {
  assert.equal(mi.getInstructionPressUnits({ pressing: "press_more" }), -2.4);
  assert.equal(mi.getInstructionPressUnits({ pressing: "press_more" }, 80), -2.4);
  near(mi.getInstructionPressUnits({ pressing: "press_more" }, 35), -1.2);
  assert.equal(mi.getInstructionPressUnits({ pressing: "press_more" }, 25), 0);
  assert.equal(mi.getInstructionPressUnits({ pressing: "press_more" }, 5), 0);
  assert.equal(mi.getInstructionPressUnits({ pressing: "hold_shape" }), 2.4);
  assert.equal(mi.getInstructionPressUnits({ pressing: "hold_shape" }, 5), 2.4, "holding is not extra work");
  assert.equal(mi.getInstructionPressUnits({ tackling: "hard" }, 80), 0);
});

test("IT: the second presser: further out for press_more, never hold_shape", () => {
  assert.equal(mi.canInstructionSecondPress({ pressing: "press_more" }), true);
  assert.equal(mi.canInstructionSecondPress({ pressing: "hold_shape" }), false);
  assert.equal(mi.canInstructionSecondPress({ tackling: "hard" }), true);
  // 3 units × effort on top of the engine's own radius (15 today).
  assert.equal(B.secondPressExtraReach, 3);
  assert.equal(mi.getInstructionSecondPressReach({ pressing: "press_more" }, 15), 18);
  assert.equal(mi.getInstructionSecondPressReach({ pressing: "press_more" }, 15, 80), 18);
  assert.equal(mi.getInstructionSecondPressReach({ pressing: "press_more" }, 15, 35), 16.5);
  assert.equal(mi.getInstructionSecondPressReach({ pressing: "press_more" }, 15, 25), 15);
  // Whatever radius the engine uses for him, the same 3 units.
  assert.equal(mi.getInstructionSecondPressReach({ pressing: "press_more" }, 11), 14);
  assert.equal(mi.getInstructionSecondPressReach({ pressing: "hold_shape" }, 15), 0);
  assert.equal(mi.getInstructionSecondPressReach({ tackling: "hard" }, 15), 15);
});

test("IT: tackling: risk in the tackle and aggression", () => {
  assert.equal(mi.getInstructionTackleRisk({ tackling: "hard" }), 0.25);
  assert.equal(mi.getInstructionTackleRisk({ tackling: "careful" }), -0.25);
  assert.equal(mi.getInstructionAggression({ tackling: "hard" }), 8);
  assert.equal(mi.getInstructionAggression({ tackling: "careful" }), -8);
  assert.equal(mi.getInstructionTackleRisk({ pressing: "press_more" }), 0);
  assert.equal(mi.getInstructionAggression({ pressing: "press_more" }), 0);
});

test("IT: runs into the box at a cross", () => {
  // The engine's weights today: ST 1, CAM 0.8, W 0.75, CM 0.35, CDM 0.12, a full back 0.08.
  // into_box: × 1.6, and never less than the base weight + 0.3.
  near(mi.getInstructionBoxWeight({ boxRuns: "into_box" }, 0.8), 1.28);
  near(mi.getInstructionBoxWeight({ boxRuns: "into_box" }, 0.75), 1.2);
  near(mi.getInstructionBoxWeight({ boxRuns: "into_box" }, 0.5), 0.8, "× 1.6 and + 0.3 meet at 0.5");
  near(mi.getInstructionBoxWeight({ boxRuns: "into_box" }, 0.35), 0.65);
  near(mi.getInstructionBoxWeight({ boxRuns: "into_box" }, 0.12), 0.42);
  near(mi.getInstructionBoxWeight({ boxRuns: "into_box" }, 0.08), 0.38);
  near(mi.getInstructionBoxWeight({ boxRuns: "into_box" }, 0), 0.3);
  // A full back sent into the box is now picked ahead of a central midfielder without the order.
  assert.ok(mi.getInstructionBoxWeight({ boxRuns: "into_box" }, 0.08) > 0.35);
  near(mi.getInstructionBoxWeight({ boxRuns: "edge" }, 0.8), 0.32);
  near(mi.getInstructionBoxWeight({ boxRuns: "edge" }, 0.35), 0.14);
  assert.equal(mi.getInstructionBoxWeight({ boxRuns: "edge" }, 0), 0);
  // No box-run instruction: the very same number.
  for (const base of [0, 0.08, 0.35, 1]) {
    assert.equal(mi.getInstructionBoxWeight({ forwardRuns: "get_forward" }, base), base);
    assert.equal(mi.getInstructionBoxWeight({}, base), base);
  }
  assert.equal(B.intoBoxWeight, 1.6);
  assert.equal(B.intoBoxMinGain, 0.3);
  assert.equal(B.edgeBoxWeight, 0.4);
  assert.equal(mi.prefersBoxEdge({ boxRuns: "edge" }), true);
  assert.equal(mi.prefersBoxEdge({ boxRuns: "into_box" }), false);
  assert.equal(mi.prefersBoxEdge({}), false);
});

// ─── Engine helpers: shape (IT "đội hình") ───────────────────────────────────

/** Home attacks toward y = 0 (own goal line y = 96). The ball at y = 40 is past the build-up. */
const BALL_UP = { x: 50, y: 40 };
const BALL_DEEP = { x: 50, y: 70 };
const shape = (active, role, target, ball = BALL_UP, extra = {}) =>
  mi.applyInstructionShape({ active, role, target, ball, side: "home", ...extra });
const turn = (point) => ({ x: 100 - point.x, y: 100 - point.y });

test("IT shape: stay back and get forward, once the ball is past the build-up", () => {
  const target = { x: 12, y: 60 };
  assert.deepEqual(shape({ forwardRuns: "stay_back" }, "LB", target), { x: 12, y: 65 });
  assert.deepEqual(shape({ forwardRuns: "get_forward" }, "LB", target), { x: 12, y: 56 });
  assert.deepEqual(shape({ forwardRuns: "get_forward" }, "CM", { x: 45, y: 50 }), { x: 45, y: 46 });
  // The build-up phase ends where the player style's does.
  assert.equal(PLAYER_STYLE_BALANCE.buildUpDepth, 38);
  assert.equal(shape({ forwardRuns: "stay_back" }, "LB", target, BALL_DEEP), target);
  assert.equal(shape({ forwardRuns: "get_forward" }, "LB", target, { x: 50, y: 58 }), target, "depth 38 is build-up");
  assert.deepEqual(shape({ forwardRuns: "get_forward" }, "LB", target, { x: 50, y: 57.9 }), { x: 12, y: 56 });
  // PI6: going forward is extra work.
  assert.deepEqual(shape({ forwardRuns: "get_forward" }, "LB", target, BALL_UP, { stamina: 35 }), { x: 12, y: 58 });
  assert.equal(shape({ forwardRuns: "get_forward" }, "LB", target, BALL_UP, { stamina: 20 }), target);
  assert.deepEqual(shape({ forwardRuns: "stay_back" }, "LB", target, BALL_UP, { stamina: 20 }), { x: 12, y: 65 });
});

test("IT shape: in behind and come short, outside the build-up", () => {
  const target = { x: 50, y: 25 };
  assert.deepEqual(shape({ runType: "in_behind" }, "ST", target), { x: 50, y: 22 });
  assert.deepEqual(shape({ runType: "come_short" }, "ST", target), { x: 50, y: 32 });
  assert.deepEqual(shape({ runType: "come_short" }, "RW", { x: 85, y: 30 }), { x: 85, y: 37 });
  assert.equal(shape({ runType: "in_behind" }, "ST", target, BALL_DEEP), target);
  assert.equal(shape({ runType: "come_short" }, "ST", target, BALL_DEEP), target);
  // Never off the pitch.
  assert.deepEqual(shape({ runType: "in_behind" }, "ST", { x: 50, y: 4 }), { x: 50, y: 3 });
  assert.deepEqual(shape({ runType: "come_short" }, "ST", { x: 50, y: 95 }, { x: 50, y: 10 }), { x: 50, y: 97 });
});

test("IT shape: stay wide", () => {
  assert.equal(B.stayWideOffCentre, 42);
  assert.deepEqual(shape({ width: "stay_wide" }, "LW", { x: 30, y: 40 }), { x: 8, y: 40 });
  assert.deepEqual(shape({ width: "stay_wide" }, "RM", { x: 70, y: 40 }), { x: 92, y: 40 });
  const wide = { x: 5, y: 40 };
  assert.equal(shape({ width: "stay_wide" }, "LW", wide), wide, "already wider than 42");
  // A full back goes 3 units wider, never past the touchline margin.
  assert.deepEqual(shape({ width: "stay_wide" }, "LB", { x: 15, y: 70 }), { x: 12, y: 70 });
  assert.deepEqual(shape({ width: "stay_wide" }, "RWB", { x: 85, y: 70 }), { x: 88, y: 70 });
  assert.deepEqual(shape({ width: "stay_wide" }, "LB", { x: 6, y: 70 }), { x: 4, y: 70 });
  // No build-up condition on the width.
  assert.deepEqual(shape({ width: "stay_wide" }, "LW", { x: 30, y: 40 }, BALL_DEEP), { x: 8, y: 40 });
  // A winger exactly on the centre line goes to his team's default side.
  assert.deepEqual(shape({ width: "stay_wide" }, "LW", { x: 50, y: 40 }), { x: 92, y: 40 });
});

test("IT shape: cut inside, never further in than the half space", () => {
  assert.equal(PLAYER_STYLE_BALANCE.halfSpaceOffCentre, 14);
  assert.deepEqual(shape({ width: "cut_inside" }, "LW", { x: 12, y: 40 }), { x: 18, y: 40 });
  assert.deepEqual(shape({ width: "cut_inside" }, "RW", { x: 88, y: 40 }), { x: 82, y: 40 });
  assert.deepEqual(shape({ width: "cut_inside" }, "LW", { x: 34, y: 40 }), { x: 36, y: 40 });
  assert.deepEqual(shape({ width: "cut_inside" }, "RB", { x: 80, y: 70 }), { x: 74, y: 70 });
  const inside = { x: 40, y: 40 };
  assert.equal(shape({ width: "cut_inside" }, "LW", inside), inside, "already inside the half space");
});

test("IT shape: depth and width together; players it does not move", () => {
  const target = { x: 15, y: 60 };
  assert.deepEqual(shape({ forwardRuns: "get_forward", width: "stay_wide" }, "LB", target), { x: 12, y: 56 });
  assert.deepEqual(shape({ forwardRuns: "get_forward", width: "stay_wide" }, "LB", target, BALL_DEEP), {
    x: 12,
    y: 60,
  });
  assert.deepEqual(shape({ runType: "in_behind", width: "cut_inside" }, "RW", { x: 88, y: 30 }), { x: 82, y: 27 });
  // The same object comes back when nothing moves.
  assert.equal(shape(null, "LB", target), target);
  assert.equal(shape(undefined, "LB", target), target);
  assert.equal(shape({}, "LB", target), target);
  assert.equal(shape({ pressing: "press_more", shooting: "more", boxRuns: "edge" }, "LB", target), target);
  assert.equal(shape({ width: "stay_wide", forwardRuns: "get_forward" }, "GK", target), target);
  assert.equal(shape({ width: "stay_wide" }, "CM", target), target, "only wingers and full backs go wide");
});

test("IT shape: away is home turned round", () => {
  const cases = [
    [{ forwardRuns: "stay_back" }, "LB", { x: 12, y: 60 }],
    [{ forwardRuns: "get_forward" }, "RB", { x: 88, y: 62 }],
    [{ forwardRuns: "get_forward" }, "CM", { x: 45, y: 50 }],
    [{ runType: "in_behind" }, "ST", { x: 50, y: 25 }],
    [{ runType: "come_short" }, "ST", { x: 55, y: 25 }],
    [{ width: "stay_wide" }, "LW", { x: 30, y: 40 }],
    [{ width: "stay_wide" }, "LW", { x: 50, y: 40 }],
    [{ width: "stay_wide" }, "LB", { x: 15, y: 70 }],
    [{ width: "cut_inside" }, "RW", { x: 88, y: 40 }],
    [{ forwardRuns: "get_forward", width: "stay_wide" }, "LWB", { x: 15, y: 60 }],
    [{ runType: "come_short", width: "cut_inside" }, "LM", { x: 14, y: 35 }],
  ];
  for (const ball of [BALL_UP, BALL_DEEP]) {
    for (const [active, role, target] of cases) {
      const home = mi.applyInstructionShape({ active, role, target, ball, side: "home" });
      const away = mi.applyInstructionShape({ active, role, target: turn(target), ball: turn(ball), side: "away" });
      assert.deepEqual(turn(away), home, `${JSON.stringify(active)} ${role} ball y ${ball.y}`);
    }
  }
  // Written out once: an away full back attacks toward y = 100 and his own goal line is y = 4.
  const away = (active, target, ball) =>
    mi.applyInstructionShape({ active, role: "RB", target, ball, side: "away" });
  assert.deepEqual(away({ forwardRuns: "stay_back" }, { x: 88, y: 40 }, { x: 50, y: 60 }), { x: 88, y: 35 });
  assert.deepEqual(away({ forwardRuns: "get_forward" }, { x: 88, y: 40 }, { x: 50, y: 60 }), { x: 88, y: 44 });
  const held = { x: 88, y: 40 };
  assert.equal(away({ forwardRuns: "get_forward" }, held, { x: 50, y: 30 }), held, "the away build-up");
});

// ─── Engine helpers: DS and MM numbers ───────────────────────────────────────

test("DS2 / DS3: staying forward still presses a ball within 9 units", () => {
  const forward = { defensiveSupport: "stay_forward" };
  assert.equal(mi.getStayForwardPressUnits(forward, 0), 0);
  assert.equal(mi.getStayForwardPressUnits(forward, 9), 0);
  assert.equal(mi.getStayForwardPressUnits(forward, 9.1), 8);
  assert.equal(mi.getStayForwardPressUnits(forward, 40), 8);
  assert.equal(mi.getStayForwardPressUnits({ defensiveSupport: "come_back" }, 40), 0);
  assert.equal(mi.getStayForwardPressUnits(forward, 40, true), 0, "MM15: the man order wins while it works");
});

test("DS8: a tired player comes back less far", () => {
  const normal = { x: 50, y: 30 };
  const dropped = { x: 46, y: 50 };
  assert.equal(mi.blendComeBackSpot(normal, dropped, 80), dropped);
  assert.equal(mi.blendComeBackSpot(normal, dropped, undefined), dropped);
  assert.equal(mi.blendComeBackSpot(normal, dropped, 25), normal);
  assert.deepEqual(mi.blendComeBackSpot(normal, dropped, 35), { x: 48, y: 40 });
  assert.deepEqual(mi.blendComeBackSpot(normal, dropped, 30), { x: 49, y: 35 });
});

test("MM4: how close a man-marker stands comes from his marking stat and his stamina", () => {
  assert.equal(mi.getMarkingQuality(95), 1);
  assert.equal(mi.getMarkingQuality(99), 1);
  assert.equal(mi.getMarkingQuality(75), 0.5);
  assert.equal(mi.getMarkingQuality(55), 0);
  assert.equal(mi.getMarkingQuality(30), 0);
  assert.equal(mi.getMarkingQuality(null), 0.25, "a missing stat counts as 65");
  near(mi.getManMarkDistance(1), 1.6);
  near(mi.getManMarkDistance(0.5), 2.1);
  near(mi.getManMarkDistance(0), 2.6);
  near(mi.getManMarkDistance(1, 80), 1.6);
  near(mi.getManMarkDistance(1, 35), 2.35);
  near(mi.getManMarkDistance(1, 25), 3.1);
  near(mi.getManMarkDistance(0, 10), 4.1);
  near(mi.getManMarkDistance(7), 1.6, "the quality is kept in 0–1");
});

test("IT tight: closer and tighter by his marking stat, while he has the legs", () => {
  near(mi.getTightMarkDistance(2.6, 1), 1.8);
  near(mi.getTightMarkDistance(2.6, 0.5), 2.2);
  near(mi.getTightMarkDistance(2.6, 0), 2.6);
  near(mi.getTightMarkDistance(2.8, 1, 35), 2.4);
  assert.equal(mi.getTightMarkDistance(2.6, 1, 25), 2.6);
  near(mi.getTightMarkTightness(0.5), 0.75);
  near(mi.getTightMarkTightness(0.5, 35), 0.625);
  assert.equal(mi.getTightMarkTightness(0.9), 1);
  assert.equal(mi.getTightMarkTightness(0.5, 25), 0.5);
  assert.equal(B.tightMarkerUnits, 1.5);
});

test("MM5: reading the target's run comes from awareness", () => {
  near(mi.getMarkReadAheadSeconds(1), 0.55);
  near(mi.getMarkReadAheadSeconds(0.5), 0.55 * 0.675);
  near(mi.getMarkReadAheadSeconds(0), 0.55 * 0.35);
  near(mi.getMarkReadAheadSeconds(3), 0.55);
  near(mi.getMarkReadAheadSeconds(-1), 0.55 * 0.35);
});

test("MM7: the leash by line, with a 4 unit hysteresis", () => {
  for (const role of ["CB", "LCB", "LB", "RWB"]) assert.equal(mi.getMarkLeashDepth(role), 58, role);
  for (const role of ["CDM", "DM", "CM", "RCM", "CAM", "AM"]) assert.equal(mi.getMarkLeashDepth(role), 78, role);
  for (const role of ["LW", "RM", "ST", "SS", "LST"]) assert.equal(mi.getMarkLeashDepth(role), 90, role);
  assert.equal(mi.getMarkLeashDepth("GK"), 0);
  assert.equal(mi.getDepthFromOwnGoal({ x: 50, y: 38 }, "home"), 58);
  assert.equal(mi.getDepthFromOwnGoal({ x: 50, y: 62 }, "away"), 58);
  assert.equal(mi.getDepthFromOwnGoal({ x: 50, y: 96 }, "home"), 0);

  const inLeash = (role, targetDepth, wasActive) => mi.isMarkTargetInLeash({ role, targetDepth, wasActive });
  // A centre-back follows up to 58 and lets go beyond it.
  assert.equal(inLeash("CB", 30, true), true);
  assert.equal(inLeash("CB", 58, true), true);
  assert.equal(inLeash("CB", 58.1, true), false);
  // Once let go, he picks the target up again only 4 units inside the leash.
  assert.equal(inLeash("CB", 57, false), false);
  assert.equal(inLeash("CB", 54.1, false), false);
  assert.equal(inLeash("CB", 54, false), true);
  assert.equal(inLeash("CM", 78, true), true);
  assert.equal(inLeash("CM", 76, false), false);
  assert.equal(inLeash("CM", 74, false), true);
  assert.equal(inLeash("ST", 90, true), true);
  assert.equal(inLeash("ST", 91, true), false);
  assert.equal(inLeash("GK", 1, true), false);
});

test("MM8: reading the offside line is a chance from awareness", () => {
  near(mi.getMarkOffsideReadChance(0), 0.55);
  near(mi.getMarkOffsideReadChance(0.5), 0.75);
  near(mi.getMarkOffsideReadChance(1), 0.95);
  near(mi.getMarkOffsideReadChance(4), 0.95);
});

test("IT / DS / MM: every number of the tables, in one frozen constant", () => {
  assert.deepEqual(clone(B), {
    effortEmptyStamina: 25,
    effortFullStamina: 45,
    staminaDrain: {
      stay_forward: 0.94,
      come_back: 1.08,
      tight: 1.03,
      man: 1.08,
      press_more: 1.06,
      hold_shape: 0.97,
      stay_back: 0.96,
      get_forward: 1.05,
    },
    pressUnits: 2.4,
    secondPressExtraReach: 3,
    tackleRisk: 0.25,
    tackleAggression: 8,
    stayBackDrop: 5,
    getForwardPush: 4,
    inBehindPush: 3,
    comeShortDrop: 7,
    stayWideOffCentre: 42,
    stayWideFullBack: 3,
    cutInsideInward: 6,
    intoBoxWeight: 1.6,
    intoBoxMinGain: 0.3,
    edgeBoxWeight: 0.4,
    stayForwardNearBall: 9,
    stayForwardFarCost: 8,
    stayForwardBallShift: 0.12,
    stayForwardMinDepth: 46,
    comeBackStrikerAhead: 6,
    stayForwardJobPriority: 0.5,
    markDistance: 2.6,
    markDistanceQuality: 1,
    markFatigueSlack: 1.5,
    markReadAhead: 0.55,
    markReadAheadBase: 0.35,
    markReadAheadAwareness: 0.65,
    markLeashDepth: { defence: 58, midfield: 78, attack: 90 },
    markLeashHysteresis: 4,
    markOffsideReadBase: 0.55,
    markOffsideReadAwareness: 0.4,
    markCarrierPressUnits: 6,
    markLeaveTargetUnits: 2,
    doubleMarkBallSide: 2.2,
    markJobPriority: 1,
    markRunSpeed: 3,
    markInPlayMeters: 25,
    tightTightness: 0.25,
    tightDistanceQuality: 0.8,
    tightMarkerUnits: 1.5,
  });
  assert.ok(Object.isFrozen(B) && Object.isFrozen(B.staminaDrain) && Object.isFrozen(B.markLeashDepth));
  // DS1: the halfway line is 46 units from either goal line.
  assert.equal(mi.getDepthFromOwnGoal({ x: 50, y: 50 }, "home"), B.stayForwardMinDepth);
  assert.equal(mi.getDepthFromOwnGoal({ x: 50, y: 50 }, "away"), B.stayForwardMinDepth);
});

test("PI1: a player without instructions is untouched and no random number is drawn", () => {
  const target = { x: 30, y: 40 };
  const realRandom = Math.random;
  Math.random = () => {
    throw new Error("an instruction helper drew a random number");
  };
  try {
    for (const none of [null, undefined]) {
      assert.equal(mi.applyInstructionTendencies(PROFILE, none), PROFILE);
      assert.equal(mi.getInstructionStaminaScale(none, { outOfPossession: true, manActive: true, stamina: 10 }), 1);
      assert.equal(mi.getInstructionStaminaScale(none, { outOfPossession: false }), 1);
      assert.equal(mi.getInstructionPressUnits(none, 10), 0);
      assert.equal(mi.canInstructionSecondPress(none), true);
      assert.equal(mi.getInstructionSecondPressReach(none, 15, 10), 15);
      assert.equal(mi.getInstructionTackleRisk(none), 0);
      assert.equal(mi.getInstructionAggression(none), 0);
      assert.equal(mi.getInstructionBoxWeight(none, 0.35), 0.35);
      assert.equal(mi.prefersBoxEdge(none), false);
      assert.equal(mi.getStayForwardPressUnits(none, 40), 0);
      for (const side of ["home", "away"]) {
        assert.equal(
          mi.applyInstructionShape({ active: none, target, role: "LW", side, ball: BALL_UP, stamina: 10 }),
          target,
        );
      }
    }
    // With instructions nothing is random either: the same input gives the same output.
    const active = pi.getActiveInstructions(FULL, "LW");
    assert.deepEqual(
      mi.applyInstructionTendencies(PROFILE, active),
      mi.applyInstructionTendencies(PROFILE, active),
    );
    mi.applyInstructionShape({ active, target, role: "LW", side: "home", ball: BALL_UP, stamina: 50 });
    mi.getInstructionStaminaScale(active, { outOfPossession: true, manActive: true, stamina: 50 });
    pi.resolveMarkTargets([{ ...LEFT_CB, markTarget: { by: "star" } }], AWAY);
  } finally {
    Math.random = realRandom;
  }
});

test("PI7 → engine: what does not apply at the slot never reaches the helpers", () => {
  // A centre-back keeps his stored winger instructions (PI8) but plays without them.
  const stored = { width: "cut_inside", crossing: "more", runType: "in_behind", shooting: "more" };
  const active = pi.getActiveInstructions(stored, "CB");
  assert.deepEqual(active, { shooting: "more" });
  assert.deepEqual(mi.applyInstructionTendencies(PROFILE, active).tendencies, {
    ...PROFILE.tendencies,
    shootBias: 1.25,
  });
  const target = { x: 40, y: 80 };
  assert.equal(mi.applyInstructionShape({ active, target, role: "CB", side: "home", ball: BALL_UP }), target);
  // The goalkeeper only ever has the passing group.
  const keeper = pi.getActiveInstructions(FULL, "GK");
  assert.deepEqual(mi.applyInstructionTendencies(PROFILE, keeper).tendencies, {
    ...PROFILE.tendencies,
    riskTaking: 0.65,
    assistBias: 1.15,
    passBias: 0.95,
  });
});
