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
