/**
 * What the mobile screens show, where the rule is plain logic:
 *  - a position code is written one way on every screen (apps/mobile/src/i18n/GLOSSARY.md: CAM, CDM);
 *  - a player has one overall (OVR), the server's (logic.md 5.8 G1);
 *  - an image whose address failed stays on its fallback, whatever object carries the address;
 *  - on the lineup pitch no name plate meets another token, in any default formation;
 *  - an instruction mark of a token lies inside its disc: it meets no role, number, plate or neighbour.
 *
 * No database and no React Native: the mobile files are loaded with helpers/mobile-module.
 *
 * Run: node --test test/mobile-display.test.js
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

const { test } = require("node:test");
const assert = require("node:assert/strict");

const src = (file) => require(path.join(root, "src", file));
const progress = src("modules/player/player-progress.util.ts");
const { loadMobileModule } = require("./helpers/mobile-module");
const formations = loadMobileModule("lib/formations.ts");
const story = loadMobileModule("lib/story.ts");
const lineupRules = loadMobileModule("features/squad/lineupRules.ts");
const rating = loadMobileModule("lib/lineupRating.ts");
const images = loadMobileModule("lib/imageSource.ts");
const plates = loadMobileModule("components/lineupPitchLayout.ts");

// ─── Position codes ─────────────────────────────────────────────────────────

test("position code: one written form on every screen, AM as CAM and DM as CDM", () => {
  const { displayPosition } = formations;
  assert.equal(displayPosition("AM"), "CAM");
  assert.equal(displayPosition("DM"), "CDM");
  assert.equal(displayPosition(" am "), "CAM");
  for (const code of ["GK", "LB", "CB", "RB", "CDM", "CM", "CAM", "LM", "RM", "LW", "RW", "SS", "ST", "CF", "FB", "WB"]) {
    assert.equal(displayPosition(code), code);
  }
  assert.equal(displayPosition(null), "");
  assert.equal(displayPosition(undefined), "");

  // The story screens and the rows of the squad list go through the same mapping.
  for (const code of ["AM", "DM", "CF", "st", null, undefined]) {
    assert.equal(story.storyPositionLabel(code), displayPosition(code));
  }
  assert.equal(lineupRules.primaryPosition({ positions: [{ position: "DM", rating: 1 }] }), "CDM");
  assert.equal(lineupRules.primaryPosition({ positions: [{ position: "AM", rating: 1 }] }), "CAM");
  assert.equal(lineupRules.primaryPosition({ positions: [{ position: "ST", rating: 1 }] }), "ST");
  assert.equal(lineupRules.primaryPosition({ positions: [] }), "ANY");
});

test("position code: display only, the code the fit rules use is not rewritten", () => {
  assert.equal(formations.normalizePositionCode("AM"), "CAM");
  assert.equal(formations.normalizePositionCode("DM"), "DM");
  assert.equal(formations.normalizePositionCode("CF"), "CF");
});

// ─── Overall (logic.md 5.8 G1) ──────────────────────────────────────────────

/** Deterministic engine stats between 40 and 99. */
function engineStats(index) {
  let state = (index + 1) * 2654435761;
  const next = () => {
    state = (Math.imul(state ^ (state >>> 15), 2246822519) + 0x9e3779b9) >>> 0;
    return state / 0x1_0000_0000;
  };
  const stats = {};
  for (const key of progress.GROWTH_STAT_KEYS) stats[key] = 40 + Math.floor(next() * 60);
  return stats;
}

/** logic.md 5.3: the card stats of the API from the engine stats (player.service.ts); `half` rounds as the card does. */
function cardStats(stats, half = (value) => value) {
  return {
    finish: stats.finish,
    heading: stats.heading,
    kickingPower: stats.kickingPower,
    lowPass: stats.lowPass,
    loftedPass: stats.loftedPass,
    vision: stats.vision,
    jumping: stats.jumping,
    attackingAwareness: stats.attackAwareness,
    defensiveAwareness: stats.defenseAwareness,
    duels: half((stats.tackle + stats.balance) / 2),
    pace: stats.speed,
    stamina: stats.stamina,
    balance: stats.balance,
    technique: half((stats.dribbling + stats.vision) / 2),
    determination: half((stats.stamina + stats.balance) / 2),
    strength: stats.balance,
    standingTackle: stats.tackle,
    slidingTackle: stats.tackle,
    dribbling: stats.dribbling,
    curve: half((stats.finish + stats.loftedPass) / 2),
    gkParrying: stats.gkKeeping,
    gkReflex: stats.gkReflex,
    gkReach: stats.gkReach,
  };
}

const POSITION_CODES = [
  "GK", "LB", "RB", "LWB", "RWB", "FB", "WB", "CB", "LCB", "RCB", "CDM", "DM", "LDM", "RDM", "DMF",
  "CM", "LCM", "RCM", "CAM", "AM", "LAM", "RAM", "AMF", "LM", "RM", "LMF", "RMF", "LW", "RW", "LF", "RF",
  "SS", "ST", "CF", "LST", "RST", "ST2", "FW", " st ", "am", "", "XX",
];

test("overall: the mobile playerOverall is the server's computeOvr of the primary position", () => {
  POSITION_CODES.forEach((position, index) => {
    for (let sample = 0; sample < 6; sample += 1) {
      const stats = engineStats(index * 6 + sample);
      const server = progress.computeOvr(stats, position);
      const exact = rating.playerOverall({ positions: [{ position, rating: 1 }], totalStats: cardStats(stats) });
      // The mobile score is rounded to two decimals.
      assert.ok(Math.abs(exact - server) <= 0.0051, `${position}: mobile ${exact}, server ${server}`);
      // The API rounds the four card stats that are a mean of two engine stats: half a point at most.
      const card = rating.playerOverall({ positions: [{ position, rating: 1 }], totalStats: cardStats(stats, Math.round) });
      assert.ok(Math.abs(card - server) <= 0.5, `${position}: card ${card}, server ${server}`);
    }
  });
});

test("overall: the first listed position decides, and a card without one reads as the server does", () => {
  const stats = engineStats(99);
  const totalStats = cardStats(stats);
  const striker = rating.playerOverall({ positions: [{ position: "ST" }, { position: "CB" }], totalStats });
  const defender = rating.playerOverall({ positions: [{ position: "CB" }, { position: "ST" }], totalStats });
  assert.ok(Math.abs(striker - progress.computeOvr(stats, "ST")) <= 0.0051);
  assert.ok(Math.abs(defender - progress.computeOvr(stats, "CB")) <= 0.0051);
  assert.notEqual(striker, defender);
  assert.ok(Math.abs(rating.playerOverall({ positions: [], totalStats }) - progress.computeOvr(stats, null)) <= 0.0051);
  // A stored full-back code without a side is a full-back, not a central midfielder.
  const fullBack = rating.playerOverall({ positions: [{ position: "FB" }], totalStats });
  assert.equal(fullBack, rating.playerOverall({ positions: [{ position: "LB" }], totalStats }));
  assert.notEqual(fullBack, rating.playerOverall({ positions: [{ position: "CM" }], totalStats }));
});

// ─── Image fallback ─────────────────────────────────────────────────────────

test("image: a failed address stays on the fallback for every new object that carries it", () => {
  const fallback = 7; // a bundled asset
  const crest = () => ({ uri: "http://localhost:3002/media/crest/1.png" }); // resolveMedia: a new object on each call
  assert.deepEqual(images.pickImageSource(crest(), fallback, null), crest());

  const failed = images.imageSourceKey(crest());
  assert.equal(failed, "http://localhost:3002/media/crest/1.png");
  assert.equal(images.pickImageSource(crest(), fallback, failed), fallback);
  assert.equal(images.pickImageSource(crest(), fallback, failed), fallback);

  // Another address is tried again; so is a bundled asset.
  const other = { uri: "http://localhost:3002/media/crest/2.png" };
  assert.equal(images.pickImageSource(other, fallback, failed), other);
  assert.equal(images.pickImageSource(12, fallback, failed), 12);
  assert.equal(images.pickImageSource(12, fallback, 12), fallback);

  // No source at all: the fallback, and nothing to remember.
  assert.equal(images.pickImageSource(null, fallback, null), fallback);
  assert.equal(images.pickImageSource(undefined, fallback, failed), fallback);
  assert.equal(images.imageSourceKey(null), null);
  assert.equal(images.imageSourceKey(undefined), null);
});

// ─── Lineup pitch: name plates ──────────────────────────────────────────────

// LineupPitch.tsx: the field inside the grass. The pitches: phone widths 360 and 390, and the
// heights SquadScreen (0.96 to 1.22 of the width) and PreMatchScreen (1.16) give.
const INSET_X = 22;
const INSET_Y = 14;
const PITCHES = [
  [360, 346], [360, 418], [360, 439],
  [390, 374], [390, 452], [390, 476],
];

/** The centre of each disc, as LineupPitch places it. */
function discPoints(slots, [width, height]) {
  return slots.map((slot) => ({
    slotId: slot.slotId,
    x: INSET_X + (slot.x / 100) * (width - INSET_X * 2),
    y: INSET_Y + (slot.y / 100) * (height - INSET_Y * 2) - (plates.TOKEN_HEIGHT - plates.DISC) / 2,
  }));
}

/** The widest plate each token may show: a name longer than any plate. */
function widestPlates(points, width) {
  const places = plates.placeLineupPlates(points, width);
  return points.map((point) => {
    const place = places[point.slotId];
    const span = plates.plateSpan(point, place, Infinity);
    const band = plates.plateBand(point, place.side);
    return { slotId: point.slotId, place, left: span.left, right: span.right, top: band.top, bottom: band.bottom };
  });
}

/** How deep a circle reaches into a rectangle; 0 or less = apart. */
function discInPlate(point, plate) {
  const nx = Math.max(plate.left, Math.min(point.x, plate.right));
  const ny = Math.max(plate.top, Math.min(point.y, plate.bottom));
  return plates.DISC / 2 - Math.hypot(nx - point.x, ny - point.y);
}

test("lineup pitch: no name plate meets another plate, another disc or the edge, in any default formation", () => {
  let narrowest = Infinity;
  for (const [formation, slots] of Object.entries(formations.FORMATION_SLOTS)) {
    for (const pitch of PITCHES) {
      const where = `${formation} at ${pitch[0]}x${pitch[1]}`;
      const points = discPoints(slots, pitch);
      const drawn = widestPlates(points, pitch[0]);
      drawn.forEach((plate, i) => {
        assert.ok(plate.left >= 0 && plate.right <= pitch[0] && plate.top >= 0 && plate.bottom <= pitch[1], `${where}: ${plate.slotId} leaves the pitch`);
        // Whole along its own disc, so the name still reads as his.
        assert.ok(plate.left <= points[i].x - 12 && plate.right >= points[i].x + 12, `${where}: ${plate.slotId} is off its disc`);
        narrowest = Math.min(narrowest, plate.right - plate.left);
        drawn.forEach((other, j) => {
          if (i === j) return;
          const wide = Math.min(plate.right, other.right) - Math.max(plate.left, other.left);
          const high = Math.min(plate.bottom, other.bottom) - Math.max(plate.top, other.top);
          assert.ok(wide <= 0.001 || high <= 0.001, `${where}: plates of ${plate.slotId} and ${other.slotId} overlap ${wide.toFixed(1)}x${high.toFixed(1)}`);
          assert.ok(discInPlate(points[j], plate) <= 0.001, `${where}: disc of ${other.slotId} on the plate of ${plate.slotId}`);
        });
      });
    }
  }
  // Room for the text is what is given up for this: never less than 50 points of plate.
  assert.ok(narrowest >= 50, `narrowest plate ${narrowest.toFixed(1)}`);
});

test("lineup pitch: the centre-back in front of the goalkeeper has his plate over his disc", () => {
  for (const formation of ["5-4-1", "3-5-2", "3-4-3"]) {
    const slots = formations.FORMATION_SLOTS[formation];
    const places = plates.placeLineupPlates(discPoints(slots, [360, 439]), 360);
    assert.equal(places.cb.side, "above", formation);
    assert.ok(Math.abs(places.cb.left + places.cb.right - plates.TOKEN_WIDTH) < 0.001, formation);
    for (const slot of slots) if (slot.slotId !== "cb") assert.equal(places[slot.slotId].side, "below", `${formation} ${slot.slotId}`);
  }
  // Nobody stands behind the centre-backs of a back four.
  const four = plates.placeLineupPlates(discPoints(formations.FORMATION_SLOTS["4-3-3"], [360, 439]), 360);
  for (const place of Object.values(four)) assert.equal(place.side, "below");
});

test("lineup pitch: two strikers side by side keep whole plates, moved apart", () => {
  const points = discPoints(formations.FORMATION_SLOTS["4-4-2"], [360, 439]);
  const places = plates.placeLineupPlates(points, 360);
  const st = points.find((point) => point.slotId === "st");
  const st2 = points.find((point) => point.slotId === "st2");
  assert.ok(st2.x - st.x < plates.TOKEN_WIDTH, "the two slots are closer than one plate is wide");
  assert.ok(Math.abs(places.st.left + places.st.right - plates.TOKEN_WIDTH) < 0.001);
  assert.ok(Math.abs(places.st2.left + places.st2.right - plates.TOKEN_WIDTH) < 0.001);
  assert.ok(places.st.right < places.st.left && places.st2.left < places.st2.right);
  assert.ok(places.st.right + places.st2.left <= st2.x - st.x - 1.999);

  // A short name stays centred under its disc; a long one leans away from the neighbour.
  const short = plates.plateSpan(st, places.st, 40);
  assert.ok(Math.abs((short.left + short.right) / 2 - st.x) < 0.001);
  const long = plates.plateSpan(st, places.st, 68);
  assert.ok(Math.abs(long.right - (st.x + places.st.right)) < 0.001);
  assert.ok(Math.abs(long.right - long.left - 68) < 0.001);
});

// ─── Lineup pitch: instruction marks (logic.md 7.8 IU3) ─────────────────────

const MARK_SIDES = ["left", "right"];

/** How far a circle is from a rectangle; 0 or less = they meet. */
function circleClearOfBox(circle, box) {
  const nx = Math.max(box.left, Math.min(circle.x, box.right));
  const ny = Math.max(box.top, Math.min(circle.y, box.bottom));
  return Math.hypot(nx - circle.x, ny - circle.y) - circle.radius;
}

/** Where the role and the shirt number are written on the disc at `point` (lineupPitchLayout). */
function discRole(point) {
  const { halfWidth, bottom } = plates.DISC_ROLE;
  return { left: point.x - halfWidth, right: point.x + halfWidth, top: point.y - plates.DISC / 2, bottom: point.y + bottom };
}
function discNumber(point) {
  const { halfWidth, top } = plates.DISC_NUMBER;
  return { left: point.x - halfWidth, right: point.x + halfWidth, top: point.y + top, bottom: point.y + plates.DISC / 2 };
}

test("lineup pitch: an instruction mark is legible and lies inside its disc, clear of the role and the number", () => {
  // Eight points of shape where there were five, on an ink pad that edges it all round.
  assert.ok(plates.MARK_SIZE >= 8, `mark of ${plates.MARK_SIZE} points`);
  assert.ok(plates.MARK_PAD >= plates.MARK_SIZE + 2, `pad of ${plates.MARK_PAD} points`);

  // The shape stays inside the ink rim of the disc. The pad ends at the edge of the disc, which cuts it there.
  const reach = Math.hypot(plates.MARK_OFFSET_X, plates.MARK_OFFSET_Y);
  assert.ok(reach + plates.MARK_SIZE / 2 <= plates.DISC / 2 - 0.5, `the shape reaches ${(reach + plates.MARK_SIZE / 2).toFixed(2)} from the centre`);
  assert.ok(reach + plates.MARK_PAD / 2 <= plates.DISC / 2 + 0.25, `the pad reaches ${(reach + plates.MARK_PAD / 2).toFixed(2)} from the centre`);

  const disc = { x: 0, y: 0 };
  const [left, right] = MARK_SIDES.map((side) => plates.markPad(disc, side));
  assert.ok(left.x < 0 && right.x > 0 && left.y === right.y, "one mark on each side of the number");
  for (const pad of [left, right]) {
    const shape = { ...pad, radius: plates.MARK_SIZE / 2 };
    // The pad is ink, as the letters of the role are: half a point of cyan stays between them.
    assert.ok(circleClearOfBox(pad, discRole(disc)) >= 0.5 - 1e-9, `the pad is ${circleClearOfBox(pad, discRole(disc)).toFixed(2)} from the role`);
    // The shape is a point from the widest number (44); the pad under it is the ink of the band.
    assert.ok(circleClearOfBox(shape, discNumber(disc)) >= 1 - 1e-9, `the shape is ${circleClearOfBox(shape, discNumber(disc)).toFixed(2)} from the number`);
  }
});

test("lineup pitch: no instruction mark meets a name plate, a neighbour's disc or number, or the edge, in any default formation", () => {
  let checked = 0;
  for (const [formation, slots] of Object.entries(formations.FORMATION_SLOTS)) {
    for (const pitch of PITCHES) {
      const where = `${formation} at ${pitch[0]}x${pitch[1]}`;
      const points = discPoints(slots, pitch);
      // Every plate at its widest, the token's own too (under its disc, or over it).
      const drawn = widestPlates(points, pitch[0]);
      points.forEach((point, i) => {
        for (const side of MARK_SIDES) {
          const pad = plates.markPad(point, side);
          const mark = `${where}: the ${side} mark of ${point.slotId}`;
          assert.ok(
            pad.x - pad.radius >= 0 && pad.x + pad.radius <= pitch[0] && pad.y - pad.radius >= 0 && pad.y + pad.radius <= pitch[1],
            `${mark} leaves the pitch`,
          );
          for (const plate of drawn) {
            const clear = circleClearOfBox(pad, plate);
            assert.ok(clear > 0.001, `${mark} is on the plate of ${plate.slotId} (${clear.toFixed(1)})`);
          }
          points.forEach((other, j) => {
            if (i === j) return;
            const fromDisc = Math.hypot(other.x - pad.x, other.y - pad.y) - plates.DISC / 2 - pad.radius;
            assert.ok(fromDisc > 0.001, `${mark} is on the disc of ${other.slotId} (${fromDisc.toFixed(1)})`);
            assert.ok(circleClearOfBox(pad, discNumber(other)) > 0.001, `${mark} is on the number of ${other.slotId}`);
          });
          checked += 1;
        }
      });
    }
  }
  // Six formations, six pitches, eleven tokens, two marks each.
  assert.equal(checked, Object.keys(formations.FORMATION_SLOTS).length * PITCHES.length * 11 * 2);
});

// ─── The engine's lines on the pitch (apps/mobile/src/match/serverLabels.ts) ─

const { setMobileLanguage } = require("./helpers/mobile-module");
const serverLabels = loadMobileModule("match/serverLabels.ts");
const matchEvents = loadMobileModule("match/matchEvents.ts");
const { match: matchTexts } = loadMobileModule("i18n/locales/match.ts");
const serverMatchSource = (file) => fs.readFileSync(path.join(root, "src/modules/match", file), "utf8");

/** A frame as the pitch reads it: only what the banners look at. */
function stoppageFrame(event, label, extra = {}) {
  return {
    highlight: { event, label, teamSide: "home", actorPlayerId: "7", secondaryPlayerId: "9", ...extra },
    homePlayers: [{ id: "7", name: "Kairo" }],
    awayPlayers: [{ id: "9", name: "Loki" }],
    homeScore: 0,
    awayScore: 0,
    ball: { x: 50, y: 50 },
  };
}

function inBothLanguages(check) {
  try {
    for (const language of ["vi", "en"]) {
      setMobileLanguage(language);
      check(language);
    }
  } finally {
    setMobileLanguage("vi");
  }
}

test("offside banner: the engine's line is said in the app's words, with diacritics, in both languages", () => {
  // The line of the report: "Loki viet vi khi nhan cang ngang".
  assert.deepEqual(serverLabels.offsideLine("Tick 412: Loki viet vi khi nhan cang ngang"), {
    key: "match.offside.cross",
    params: { name: "Loki" },
  });
  // Every pass style the engine can name has its own entry (getPassStyleLabel, match-pass.util.ts).
  const passSource = serverMatchSource("match-pass.util.ts");
  const body = passSource.slice(passSource.indexOf("export function getPassStyleLabel"));
  const styles = [...body.slice(0, body.indexOf("\n}\n")).matchAll(/"([a-z][a-z -]+ [a-z -]+)"/g)].map((item) => item[1]);
  assert.ok(styles.length >= 12, `pass style labels read from the server: ${styles.length}`);
  for (const style of styles) {
    const line = serverLabels.offsideLine(`Tick 3: Crimson Akio viet vi khi nhan ${style}`);
    assert.notEqual(line.key, "match.offside.plain", `"${style}" has its own offside entry`);
    assert.deepEqual(line.params, { name: "Crimson Akio" });
    const entry = matchTexts[line.key.replace(/^match\./, "")];
    assert.ok(entry?.vi && entry?.en, `${line.key} has both languages`);
  }
  // The server still builds the line this way.
  assert.match(serverMatchSource("match-tick-offside.ts"), /\$\{offender\.shortName\} viet vi khi nhan \$\{getPassStyleLabel\(/);

  // A pass the table does not know: who was offside is still said. Nobody named: no line.
  assert.deepEqual(serverLabels.offsideLine("Tick 9: Loki viet vi khi nhan mot kieu chuyen moi"), {
    key: "match.offside.plain",
    params: { name: "Loki" },
  });
  assert.deepEqual(serverLabels.offsideLine("", "Loki"), { key: "match.offside.plain", params: { name: "Loki" } });
  assert.equal(serverLabels.offsideLine("Tick 9: something else"), null);
  assert.equal(serverLabels.offsideLine(null), null);

  const frame = stoppageFrame(matchEvents.MATCH_EVENT.OFFSIDE, "Tick 412: Loki viet vi khi nhan cang ngang");
  inBothLanguages((language) => {
    const info = matchEvents.getStoppageInfo(frame);
    assert.equal(info.title, matchTexts["stoppage.OFFSIDE.title"][language]);
    assert.equal(info.detail, language === "vi" ? "Loki việt vị khi nhận quả tạt" : "Loki is offside from a cross");
    assert.doesNotMatch(info.detail, /viet vi|cang ngang|Tick/);
  });
  // While the whistle is pending the frame shows nothing (logic.md 25.39 OF3).
  assert.equal(matchEvents.getStoppageInfo({ ...frame, whistlePending: true }), null);
});

test("foul banner: every form of the engine's line has words, the four of the loose-ball challenge included", () => {
  const looseBall = serverMatchSource("match-loose-ball.util.ts");
  // The four forms logic.md 30 BL5 added, as the server writes them today.
  for (const form of [
    "pham loi voi ${fouled.shortName} khi tranh bong",
    "pham loi voi ${winner.shortName} o cham bong dau tien",
    "day nguoi khi tranh chap tren khong voi ${defender.shortName}",
    "pham loi khi tranh chap tren khong voi ${receiver.shortName}",
  ]) {
    assert.ok(looseBall.includes(form), `the server still writes "${form}"`);
  }
  const cases = [
    ["Tick 5: Akio pham loi voi Loki khi tranh bong", "match.foul.looseBall", null],
    ["Tick 5: Akio pham loi voi Loki khi tranh bong, nhan the yellow", "match.foul.looseBall", "yellow"],
    ["Tick 5: Akio pham loi voi Loki o cham bong dau tien, nhan the red", "match.foul.firstTouch", "red"],
    ["Tick 5: Akio day nguoi khi tranh chap tren khong voi Loki", "match.foul.aerialPush", null],
    ["Tick 5: Akio pham loi khi tranh chap tren khong voi Loki", "match.foul.aerial", null],
    ["Tick 5: Akio tac bong pham loi voi Loki", "match.foul.tackle", null],
    ["Tick 5: Akio xoac bong pham loi, nhan the yellow voi Loki", "match.foul.slide", "yellow"],
    ["Tick 5: Akio keo nguoi pham loi chien thuat, nhan the yellow voi Loki", "match.foul.tactical", "yellow"],
    ["Tick 5: Akio pham loi voi Loki", "match.foul.plain", null],
  ];
  for (const [label, key, card] of cases) {
    assert.deepEqual(serverLabels.foulLine(label), { key, params: { offender: "Akio", fouled: "Loki" }, card }, label);
    const entry = matchTexts[key.replace(/^match\./, "")];
    assert.ok(entry?.vi && entry?.en, `${key} has both languages`);
  }
  // A name of two words on either side.
  assert.deepEqual(serverLabels.foulLine("Tick 5: Crimson Akio tac bong pham loi voi Vu Gia Bao").params, {
    offender: "Crimson Akio",
    fouled: "Vu Gia Bao",
  });
  // The line names only the offender: the frame's own player is the fouled one, else the short form.
  assert.deepEqual(serverLabels.foulLine("Tick 5: Akio xoac bong pham loi", { fouled: "Kairo" }), {
    key: "match.foul.slide",
    params: { offender: "Akio", fouled: "Kairo" },
    card: null,
  });
  assert.deepEqual(serverLabels.foulLine("Tick 5: Akio xoac bong pham loi"), {
    key: "match.foul.slideAlone",
    params: { offender: "Akio" },
    card: null,
  });
  // A form the table does not know: the frame's two players, or nothing. Never the raw line.
  assert.deepEqual(serverLabels.foulLine("Tick 5: mot dong moi", { offender: "Loki", fouled: "Kairo" }), {
    key: "match.foul.plain",
    params: { offender: "Loki", fouled: "Kairo" },
    card: null,
  });
  assert.equal(serverLabels.foulLine("Tick 5: mot dong moi"), null);

  // On a foul frame the engine names the fouled player as the actor and the offender second.
  const frame = stoppageFrame(matchEvents.MATCH_EVENT.FOUL, "Tick 5: Loki pham loi voi Kairo khi tranh bong, nhan the yellow");
  inBothLanguages((language) => {
    const info = matchEvents.getStoppageInfo(frame);
    assert.equal(
      info.detail,
      language === "vi"
        ? "Loki phạm lỗi với Kairo khi tranh bóng. Thẻ vàng."
        : "Loki fouls Kairo going for a loose ball. Yellow card.",
    );
    const unknown = matchEvents.getStoppageInfo(stoppageFrame(matchEvents.MATCH_EVENT.FOUL, "Tick 5: mot dong moi"));
    assert.equal(unknown.detail, language === "vi" ? "Loki phạm lỗi với Kairo" : "Loki fouls Kairo");
    // Nobody known: the title stands alone.
    const bare = matchEvents.getStoppageInfo(
      stoppageFrame(matchEvents.MATCH_EVENT.FOUL, "Tick 5: mot dong moi", { actorPlayerId: null, secondaryPlayerId: null }),
    );
    assert.equal(bare.detail, "");
    // A restart whose side the frame does not give shows no raw line either.
    const corner = matchEvents.getStoppageInfo(
      stoppageFrame(matchEvents.MATCH_EVENT.CORNER_KICK, "Tick 6: Akio treo bong phat goc cho Loki", { teamSide: null }),
    );
    assert.equal(corner.detail, "");
  });
});

test("commentary: every case id the engine publishes has a title, and a foul keeps its own", () => {
  const source = serverMatchSource("match-rebound.util.ts");
  const union = source.slice(source.indexOf("export type MatchOutcomeCode"), source.indexOf("export const REBOUND_BALANCE"));
  const codes = [...union.matchAll(/"([A-Z]+\d+)"/g)].map((item) => item[1]);
  assert.ok(codes.length >= 34, `case ids read from the server: ${codes.length}`);
  for (const code of codes) {
    assert.ok(matchEvents.OUTCOME_VIEWS[code], `case ${code} has a title`);
    const entry = matchTexts[`event.${code}`];
    assert.ok(entry?.vi && entry?.en, `event.${code} has both languages`);
  }
  inBothLanguages((language) => {
    // A foul in a 50/50 (case B8) is a foul in the feed, not a duel.
    assert.equal(matchEvents.getEventView(matchEvents.MATCH_EVENT.FOUL, "B8").title, matchTexts["event.FOUL"][language]);
    assert.equal(matchEvents.getEventView(matchEvents.MATCH_EVENT.TACKLE, "B8").title, matchTexts["event.B8"][language]);
    assert.equal(matchEvents.getEventView(matchEvents.MATCH_EVENT.PASS, "AD4").title, matchTexts["event.AD4"][language]);
  });
});

test("goal card: the line under it is the scorer's name, never the engine's line", () => {
  const goal = stoppageFrame(matchEvents.MATCH_EVENT.GOAL, "Tick 88: Kairo sut cang ghi ban");
  assert.equal(matchEvents.getGoalLine(goal), "Kairo");
  const celebration = { ...stoppageFrame(matchEvents.MATCH_EVENT.GOAL_RESET, "Tick 89: Kairo an mung ban thang"), matchStep: "goal_celebration" };
  assert.equal(matchEvents.getGoalLine(celebration), "Kairo");
  assert.equal(matchEvents.getGoalLine(stoppageFrame(matchEvents.MATCH_EVENT.GOAL, "Tick 88: x", { actorPlayerId: "404" })), "");
  assert.equal(matchEvents.getGoalLine(stoppageFrame(matchEvents.MATCH_EVENT.PASS, "Tick 90: Kairo chuyen ngan")), "");
});

// ─── Nothing outside the pitch box (apps/mobile/src/match/pitchLayout.ts) ────

const pitchLayout = loadMobileModule("match/pitchLayout.ts");
/** The pitch box on a phone 360 points wide, and on a wide one. */
const PITCH_BOXES = [
  { width: 344, height: 531, size: 21 },
  { width: 420, height: 648, size: 26 },
  { width: 260, height: 401, size: 18 },
];

test("match pitch: a shirt anywhere on the engine's pitch is drawn whole inside the box, gauge and caret included", () => {
  for (const box of PITCH_BOXES) {
    const half = box.size / 2;
    for (const barCount of [0, 1, 3]) {
      const gauge = pitchLayout.tokenGauge(box.size, barCount);
      for (const mirrorY of [false, true]) {
        for (const x of [-5, 0, 1.5, 4, 50, 96, 98.5, 100, 140]) {
          for (const y of [-5, 0, 4, 8, 50, 92, 96, 100, 140]) {
            const at = pitchLayout.tokenPoint({ ...box, x, y, barCount, marked: true, mirrorY });
            const where = `x ${x}, y ${y}, ${barCount} bars, ${box.width} wide`;
            assert.ok(at.x - Math.max(half + 5, gauge.barsWidth / 2) >= 0, `${where}: left`);
            assert.ok(at.x + Math.max(half + 5, gauge.barsWidth / 2) <= box.width, `${where}: right`);
            const top = at.y - half - (barCount ? gauge.barsLift + gauge.barsHeight : 0) - pitchLayout.TOKEN_CARET;
            assert.ok(top >= 0, `${where}: top ${top}`);
            assert.ok(at.y + half + 5 <= box.height, `${where}: bottom`);
          }
        }
      }
    }
    // Away from the edges nothing is moved, and the ends change at half-time.
    const middle = pitchLayout.tokenPoint({ ...box, x: 30, y: 40, barCount: 2, mirrorY: false });
    assert.deepEqual(middle, { x: 0.3 * box.width, y: 0.4 * box.height });
    const mirrored = pitchLayout.tokenPoint({ ...box, x: 30, y: 40, barCount: 2, mirrorY: true });
    assert.deepEqual(mirrored, { x: 0.3 * box.width, y: 0.6 * box.height });
  }
});

test("match pitch: the ball is drawn inside the box on the grass and in the air", () => {
  for (const box of PITCH_BOXES) {
    const size = Math.max(9, Math.round(box.size * 0.46)) * 1.24;
    for (const x of [-10, 0, 2, 50, 98, 100, 130]) {
      for (const y of [-10, 0, 1, 50, 99, 100, 130]) {
        const at = pitchLayout.ballPoint({ ...box, x, y, size, mirrorY: false });
        assert.ok(at.x - size / 2 >= 0 && at.x + size / 2 <= box.width, `ball x ${x}: ${at.x}`);
        assert.ok(at.y - size / 2 >= 0 && at.y + size / 2 <= box.height, `ball y ${y}: ${at.y}`);
        for (const metres of [0, 0.5, 3, 12, 40]) {
          const flight = pitchLayout.ballFlight({ centreX: at.x, centreY: at.y, width: box.width, size, metres });
          const radius = (size / 2) * flight.scale;
          assert.ok(flight.rise >= 0 && flight.scale >= 1);
          assert.ok(at.y - flight.rise - radius >= 0, `a ball ${metres} m up at y ${y} leaves the top`);
          assert.ok(at.x - radius >= 0 && at.x + radius <= box.width, `a ball ${metres} m up at x ${x} leaves a side`);
        }
      }
    }
    // In the middle of the pitch a high ball rises and grows as before.
    const free = pitchLayout.ballFlight({ centreX: box.width / 2, centreY: box.height / 2, width: box.width, size, metres: 4 });
    assert.ok(Math.abs(free.rise - 4 * size * 0.55) < 1e-9 && Math.abs(free.scale - 1.2) < 1e-9);
  }
});

test("match pitch: a name tag stays in the box and out from under the ball", () => {
  const box = PITCH_BOXES[0];
  const tagWidth = 88;
  const place = (x, y, extra = {}) => {
    const centre = pitchLayout.tokenPoint({ ...box, x, y, barCount: 1, marked: true, mirrorY: false });
    return { centre, ...pitchLayout.nameTagPlace({ ...box, centre, tagWidth, barCount: 1, ...extra }) };
  };
  // On either touchline the tag is moved in, whole.
  for (const x of [0, 2, 98, 100]) {
    const tag = place(x, 50);
    assert.ok(tag.centre.x + tag.shift - tagWidth / 2 >= 0, `left edge at x ${x}`);
    assert.ok(tag.centre.x + tag.shift + tagWidth / 2 <= box.width, `right edge at x ${x}`);
    assert.notEqual(tag.shift, 0);
  }
  assert.deepEqual({ shift: place(50, 50).shift, above: place(50, 50).above }, { shift: 0, above: false });
  // On the bottom goal line it goes over the gauge; on the top one it stays under the disc.
  assert.equal(place(50, 99).above, true);
  assert.equal(place(50, 1).above, false);

  // A kick-off: the ball on the spot, the kicker just above it. The tag would lie under the ball.
  const kicker = place(50, 47.5);
  const ball = pitchLayout.ballPoint({ ...box, x: 50, y: 50, size: 10, mirrorY: false });
  assert.ok(ball.y > kicker.centre.y + box.size / 2, "the ball is under the kicker's disc");
  const moved = place(50, 47.5, { ball, ballSize: 10 });
  assert.equal(moved.above, true);
  // It comes back only when the ball is well clear, not at the first point of daylight.
  const near = { x: ball.x, y: kicker.centre.y + box.size / 2 + pitchLayout.NAME_TAG_GAP + pitchLayout.NAME_TAG_HEIGHT + 8 };
  assert.equal(place(50, 47.5, { ball: near, ballSize: 10 }).above, false);
  assert.equal(place(50, 47.5, { ball: near, ballSize: 10, wasAbove: true }).above, true);
  const far = { x: ball.x, y: near.y + 20 };
  assert.equal(place(50, 47.5, { ball: far, ballSize: 10, wasAbove: true }).above, false);
});

test("match pitch: a goalkeeper who comes on for the goalkeeper is drawn in goal, and follows the engine once there", () => {
  const players = [
    { id: "1", x: 98.5, y: 92, name: "new keeper" },
    { id: "4", x: 40, y: 70, name: "defender" },
  ];
  const arrival = { frameId: 100, onId: "1", role: "GK", by: "coach", window: 1, entry: { x: 98.5, y: 92 } };
  // The substitution's frame: the engine has him by the corner flag, the pitch draws him in goal.
  const first = pitchLayout.placeArrivingKeepers(players, [arrival], 100);
  assert.notEqual(first, players);
  assert.ok(Math.abs(first[0].x - 50) < 1e-9 && Math.abs(first[0].y - 92) < 1e-9);
  assert.equal(first[1], players[1]);
  assert.deepEqual(players[0], { id: "1", x: 98.5, y: 92, name: "new keeper" });
  // While the engine runs him across, he stays in goal; the drawing never jumps.
  let last = first[0];
  for (let step = 1; step <= 20; step += 1) {
    const x = 98.5 - (48.5 * step) / 20;
    const drawn = pitchLayout.placeArrivingKeepers([{ ...players[0], x }, players[1]], [arrival], 100 + step)[0];
    assert.ok(Math.abs(drawn.x - 50) < 1e-6, `step ${step}: drawn at ${drawn.x}`);
    assert.ok(Math.hypot(drawn.x - last.x, drawn.y - last.y) < 0.5);
    last = drawn;
  }
  // In goal, he is where the engine has him: the same array comes back.
  const home = [{ ...players[0], x: 50, y: 92 }, players[1]];
  assert.equal(pitchLayout.placeArrivingKeepers(home, [arrival], 125), home);
  // And wherever the engine takes him near his goal, the drawing is close to the engine.
  const out = pitchLayout.placeArrivingKeepers([{ ...players[0], x: 53, y: 88 }, players[1]], [arrival], 126)[0];
  assert.ok(Math.hypot(out.x - 53, out.y - 88) < 6);

  // Not moved: an outfield substitute, a half-time change, the bench keeper who already starts on his line (RV7),
  // an old substitution, a match without substitutions.
  assert.equal(pitchLayout.placeArrivingKeepers(players, [{ ...arrival, role: "LB" }], 100), players);
  assert.equal(pitchLayout.placeArrivingKeepers(players, [{ ...arrival, window: null }], 100), players);
  assert.equal(pitchLayout.placeArrivingKeepers(players, [{ ...arrival, by: "keeper", entry: { x: 50, y: 92 } }], 100), players);
  assert.equal(pitchLayout.placeArrivingKeepers(players, [arrival], 400), players);
  assert.equal(pitchLayout.placeArrivingKeepers(players, undefined, 100), players);
  assert.equal(pitchLayout.placeArrivingKeepers(players, [], 100), players);
});

test("match pitch: with no room over the disc, the tag of a keeper on the top line steps aside of the ball", () => {
  const box = PITCH_BOXES[0];
  const ballSize = 10;
  for (const [x, name] of [[50, 44], [50, 94], [12, 94], [88, 94], [2, 60], [98, 60]]) {
    const centre = pitchLayout.tokenPoint({ ...box, x, y: 2, barCount: 1, marked: true, mirrorY: false });
    const top = centre.y + box.size / 2 + pitchLayout.NAME_TAG_GAP;
    for (const dx of [-14, -3, 0, 3, 14]) {
      const ball = { x: Math.min(box.width - 6, Math.max(6, centre.x + dx)), y: top + 8 };
      const free = pitchLayout.nameTagPlace({ ...box, centre, tagWidth: name, barCount: 1 });
      const tag = pitchLayout.nameTagPlace({ ...box, centre, tagWidth: name, barCount: 1, ball, ballSize });
      const where = `keeper at x ${x}, tag ${name} wide, ball ${dx} from him`;
      assert.equal(free.aside, false, where);
      assert.equal(tag.above, false, `${where}: there is no room above`);
      assert.equal(tag.aside, true, where);
      const left = centre.x + tag.shift - name / 2;
      const right = centre.x + tag.shift + name / 2;
      assert.ok(left >= 0 && right <= box.width, `${where}: tag ${left}..${right} in the box`);
      assert.ok(right <= ball.x - ballSize / 2 || left >= ball.x + ballSize / 2, `${where}: tag ${left}..${right} clear of the ball at ${ball.x}`);
      // It stays aside while the ball is near, and goes back once the ball has left.
      const near = { x: ball.x, y: top + pitchLayout.NAME_TAG_HEIGHT + ballSize / 2 + 4 };
      assert.equal(pitchLayout.nameTagPlace({ ...box, centre, tagWidth: name, barCount: 1, ball: near, ballSize, wasAbove: true }).aside, true, where);
      const gone = { x: ball.x, y: near.y + 30 };
      const back = pitchLayout.nameTagPlace({ ...box, centre, tagWidth: name, barCount: 1, ball: gone, ballSize, wasAbove: true });
      assert.deepEqual({ shift: back.shift, aside: back.aside }, { shift: free.shift, aside: false }, where);
    }
  }
  // Away from the top line the tag goes over the disc, never aside.
  const centre = pitchLayout.tokenPoint({ ...box, x: 50, y: 40, barCount: 1, marked: true, mirrorY: false });
  const under = { x: centre.x, y: centre.y + box.size / 2 + pitchLayout.NAME_TAG_GAP + 8 };
  const tag = pitchLayout.nameTagPlace({ ...box, centre, tagWidth: 80, barCount: 1, ball: under, ballSize });
  assert.deepEqual({ above: tag.above, aside: tag.aside, shift: tag.shift }, { above: true, aside: false, shift: 0 });
});
