#!/usr/bin/env node
/**
 * logic.md 1.9 OB8: writes the ten default clubs a new manager chooses from,
 * apps/server/src/database/migrations/starter_clubs.json (read by migrate.js).
 *
 *   node scripts/generate-starter-clubs.js
 *
 * 10 clubs × 20 players, every overall (logic.md 5.8, main position) between 60
 * and 65, no skill. Deterministic: the same script always writes the same file.
 * Running it again after editing CLUBS or NAMES changes the players of new
 * teams only by name: a renamed player is a new template, the old one stays.
 */
const fs = require("node:fs");
const path = require("node:path");

const server = path.resolve(__dirname, "../apps/server");
process.env.NODE_PATH = server;
require("node:module").Module._initPaths();
require(path.join(server, "node_modules/ts-node")).register({
  transpileOnly: true,
  project: path.join(server, "tsconfig.json"),
});
const { computeOvr } = require(path.join(server, "src/modules/player/player-progress.util.ts"));
const { deriveIdentityKey } = require(path.join(server, "src/modules/player/player-identity.util.ts"));
const { STARTER_CLUBS, STARTER_SQUAD_CONFIG } = require(path.join(server, "src/modules/team/starter-squad.config.ts"));

const OUT = path.join(server, "src/database/migrations/starter_clubs.json");
const MIN = STARTER_SQUAD_CONFIG.minOverall;
const MAX = STARTER_SQUAD_CONFIG.maxOverall;

/** Country of the club's players and the stats its players lean towards. */
const CLUBS = {
  "red-card": { country: "England", lean: { tackle: 4, finish: 2 } },
  "iron-lion": { country: "Scotland", lean: { balance: 5, heading: 3 } },
  "night-hawk": { country: "Netherlands", lean: { vision: 5, lowPass: 2 } },
  "crown-shield": { country: "Spain", lean: { lowPass: 5, dribbling: 2 } },
  "thunder-bolt": { country: "France", lean: { speed: 5, acceleration: 4 } },
  "river-waves": { country: "Portugal", lean: { dribbling: 5, acceleration: 2 } },
  "red-star": { country: "Vietnam", lean: { stamina: 5, acceleration: 2 } },
  "stadium-light": { country: "Germany", lean: { defenseAwareness: 4, kickingPower: 3 } },
  "mountain-peak": { country: "Norway", lean: { jumping: 5, heading: 4 } },
  "black-bull": { country: "Argentina", lean: { finish: 4, attackAwareness: 3 } },
};

/** 20 first and 20 last names per country, joined with a different offset each. */
const NAMES = {
  England: ["Alfie Archie Barney Callum Dexter Elliot Freddie Gareth Harvey Isaac Jasper Kieron Lewis Miles Nathan Ollie Percy Reece Toby Wesley", "Ashdown Barlow Cobbett Danby Eastwick Fairley Garside Haddon Ilsley Jessop Kerridge Langton Marlow Norbury Oakes Pickard Rudd Selwyn Thorley Wickham"],
  Scotland: ["Alasdair Blair Cameron Duncan Euan Fergus Gregor Hamish Innes Keir Lachlan Magnus Murdo Niall Rory Ruaridh Struan Tavish Ewan Finlay", "Abernethy Balfour Carnegie Dunbar Erskine Forsyth Galbraith Heriot Irvine Kinnear Lockhart Mackie Nairn Ogilvie Pringle Rankine Sinclair Tulloch Urquhart Weir"],
  Netherlands: ["Aart Bram Cas Daan Evert Floris Gijs Hidde Joost Koen Lars Mees Niek Olaf Pim Ruben Sem Teun Wout Jelle", "Achterberg Boonstra Coster Dekkers Eikema Feenstra Groothuis Hoekman Janssens Kuipers Lammers Meulen Noordam Oosterhof Postma Roelofs Schipper Terpstra Veldkamp Zijlstra"],
  Spain: ["Adrian Bruno Carlos Diego Emilio Felipe Gonzalo Hector Ignacio Javier Lorenzo Manuel Nicolas Oscar Pablo Rafael Santiago Tomas Vicente Aitor", "Aranda Barroso Calderon Duarte Escudero Figueroa Galindo Herrero Ibarra Lozano Mendoza Navas Olmedo Pascual Quintero Robledo Salcedo Tejada Urrutia Zamorano"],
  France: ["Antoine Bastien Cedric Damien Etienne Florian Gaspard Hugues Julien Killian Lucien Mathis Noel Olivier Pascal Quentin Remi Simon Thibault Yann", "Aubert Blanchard Carpentier Delorme Faucher Garnier Hebert Jacquet Lambert Marchand Nadeau Perrin Renaud Savary Tessier Vasseur Bonnard Chapelle Duval Leclerc"],
  Portugal: ["Afonso Bernardim Cristovao Duarte Edgar Fabio Gil Henrique Ivo Jaime Leandro Marcio Nelson Otavio Paulo Rogerio Salvador Telmo Vasco Xavier", "Abrantes Barreto Cardoso Domingos Esteves Fonseca Guedes Lacerda Machado Nogueira Osorio Pacheco Queiros Ramalho Saraiva Teles Valadares Vidigal Brandao Moreno"],
  Vietnam: ["Anh Binh Cuong Dat Giang Hai Hung Kien Khoa Lam Long Minh Nghia Phong Quan Son Thanh Trung Viet Vinh", "Nguyen Tran Le Pham Hoang Vu Dang Bui Do Ngo Duong Ly Dinh Truong Phan Mai Cao Lam Ta Trinh"],
  Germany: ["Anton Benno Clemens Dieter Emil Fabian Georg Henrik Ingo Jannik Konrad Lukas Moritz Nils Oskar Philipp Ralf Sebastian Till Valentin", "Adler Bergmann Dahlke Ebert Falk Gerlach Hartwig Imhof Jansen Kessler Lindner Metzger Neubauer Ohlsen Pfeiffer Rademacher Scholz Thiele Ulrich Wegener"],
  Norway: ["Aksel Birk Didrik Eirik Fredrik Gard Havard Isak Jonas Kristian Leif Mathias Njal Odin Petter Rune Sander Tarjei Ulrik Vetle", "Aasen Bakken Dahl Engen Foss Grindheim Hauge Iversen Jensrud Kvam Lunde Moen Nygard Opdal Rostad Solheim Tangen Ulvestad Vik Brekke"],
  Argentina: ["Agustin Benjamin Ciro Dante Ezequiel Facundo Gaston Hernan Joaquin Kevin Lautaro Mateo Nahuel Octavio Patricio Ramiro Sergio Thiago Valentino Walter", "Acosta Bustos Cabrera Dominguez Espinola Farias Godoy Heredia Juarez Ledesma Molina Nievas Ojeda Peralta Quiroga Rojas Sosa Toledo Vallejos Zarate"],
};

/** The shape of each position at about 62; `gk*` only matter in goal. Height range in cm. */
const SHAPES = {
  GK: { height: [186, 194], body: "NORMAL", stats: { lowPass: 52, loftedPass: 55, vision: 50, finish: 26, heading: 38, jumping: 64, kickingPower: 60, attackAwareness: 26, defenseAwareness: 52, tackle: 30, balance: 58, dribbling: 34, acceleration: 48, speed: 47, stamina: 52, gkKeeping: 62, gkReflex: 64, gkDiving: 63, gkReach: 62 } },
  CB: { height: [183, 191], body: "STOCKY", stats: { lowPass: 56, loftedPass: 53, vision: 48, finish: 34, heading: 65, jumping: 64, kickingPower: 58, attackAwareness: 36, defenseAwareness: 64, tackle: 64, balance: 66, dribbling: 45, acceleration: 54, speed: 56, stamina: 62 } },
  FB: { height: [172, 181], body: "LEAN", stats: { lowPass: 59, loftedPass: 61, vision: 55, finish: 42, heading: 51, jumping: 58, kickingPower: 56, attackAwareness: 52, defenseAwareness: 61, tackle: 62, balance: 60, dribbling: 58, acceleration: 66, speed: 67, stamina: 68 } },
  CDM: { height: [177, 186], body: "NORMAL", stats: { lowPass: 63, loftedPass: 60, vision: 59, finish: 45, heading: 58, jumping: 59, kickingPower: 62, attackAwareness: 48, defenseAwareness: 64, tackle: 64, balance: 64, dribbling: 55, acceleration: 56, speed: 56, stamina: 68 } },
  CM: { height: [173, 183], body: "NORMAL", stats: { lowPass: 65, loftedPass: 62, vision: 63, finish: 55, heading: 50, jumping: 54, kickingPower: 62, attackAwareness: 59, defenseAwareness: 54, tackle: 54, balance: 60, dribbling: 62, acceleration: 60, speed: 59, stamina: 68 } },
  CAM: { height: [170, 180], body: "LEAN", stats: { lowPass: 64, loftedPass: 60, vision: 66, finish: 61, heading: 46, jumping: 50, kickingPower: 62, attackAwareness: 63, defenseAwareness: 40, tackle: 38, balance: 60, dribbling: 66, acceleration: 64, speed: 62, stamina: 60 } },
  W: { height: [168, 178], body: "LEAN", stats: { lowPass: 58, loftedPass: 58, vision: 58, finish: 59, heading: 45, jumping: 52, kickingPower: 60, attackAwareness: 61, defenseAwareness: 38, tackle: 36, balance: 60, dribbling: 66, acceleration: 69, speed: 69, stamina: 62 } },
  ST: { height: [175, 188], body: "NORMAL", stats: { lowPass: 53, loftedPass: 46, vision: 53, finish: 65, heading: 62, jumping: 62, kickingPower: 65, attackAwareness: 65, defenseAwareness: 34, tackle: 30, balance: 63, dribbling: 60, acceleration: 63, speed: 63, stamina: 60 } },
};

/** Main position → the shape and the positions he can play (first = main). */
const POSITIONS = {
  GK: ["GK", [["GK", 1]]],
  CB: ["CB", [["CB", 1]]],
  LB: ["FB", [["LB", 1], ["LM", 0.86], ["CB", 0.78]]],
  RB: ["FB", [["RB", 1], ["RM", 0.86], ["CB", 0.78]]],
  CDM: ["CDM", [["CDM", 1], ["CM", 0.88], ["CB", 0.8]]],
  CM: ["CM", [["CM", 1], ["CDM", 0.86], ["CAM", 0.84]]],
  CAM: ["CAM", [["CAM", 1], ["CM", 0.86]]],
  LW: ["W", [["LW", 1], ["RW", 0.9], ["LM", 0.88]]],
  RW: ["W", [["RW", 1], ["LW", 0.9], ["RM", 0.88]]],
  ST: ["ST", [["ST", 1], ["CAM", 0.8]]],
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Moves every stat together until the rounded overall is exactly `target`. */
function fitOverall(stats, position, target) {
  const fitted = { ...stats };
  const keys = Object.keys(fitted);
  for (let step = 0; step < 400; step += 1) {
    const gap = target - computeOvr(fitted, position);
    if (Math.abs(gap) < 0.4) return fitted;
    const key = keys[step % keys.length];
    fitted[key] = Math.max(20, Math.min(78, fitted[key] + Math.sign(gap)));
  }
  throw new Error(`No ${position} with overall ${target}`);
}

function buildClub(club, clubIndex) {
  const spec = CLUBS[club.crest];
  const [firsts, lasts] = NAMES[spec.country].map((list) => list.split(" "));
  const random = mulberry32(6000 + clubIndex * 101);
  const span = MAX - MIN + 1;
  let index = 0;
  const players = STARTER_SQUAD_CONFIG.slots.flatMap(({ position, count }) =>
    Array.from({ length: count }, () => {
      const at = index;
      index += 1;
      const [shapeKey, positions] = POSITIONS[position];
      const shape = SHAPES[shapeKey];
      // Every value of the window shows up in every club, in a different order.
      const overall = MIN + ((at * 5 + Math.floor(at / span) + clubIndex) % span);
      const raw = Object.fromEntries(
        Object.entries(shape.stats).map(([key, value]) => [
          key,
          Math.round(value + (random() - 0.5) * 10 + (position === "GK" ? 0 : (spec.lean[key] ?? 0))),
        ]),
      );
      const stats = fitOverall(raw, position, overall);
      const [low, high] = shape.height;
      const leftFooted = position.startsWith("L") || (!position.startsWith("R") && random() < 0.2);
      const first = firsts[at];
      const last = lasts[(at * 7 + 3) % lasts.length];
      return {
        // Vietnamese names keep the family name first.
        name: spec.country === "Vietnam" ? `${last} ${first}` : `${first} ${last}`,
        season: "normal",
        avatarUrl: null,
        country: spec.country,
        height: low + Math.floor(random() * (high - low + 1)),
        bodyType: shape.body,
        ...stats,
        preferredFoot: leftFooted ? "left" : "right",
        weakFoot: 2 + Math.floor(random() * 3),
        age: 18 + Math.floor(random() * 13),
        positions: positions.map(([code, rating]) => ({ position: code, rating })),
        skills: [],
        archetype: position,
      };
    }),
  );
  return { name: club.name, img_url: `/crests/${club.crest}.svg`, players };
}

const clubs = STARTER_CLUBS.map(buildClub);
const identities = clubs.flatMap((club) => club.players.map((player) => deriveIdentityKey(player.name)));
if (new Set(identities).size !== identities.length) throw new Error("Two default players share one identity");

const league = { name: "B4F Starter League", country: "World", logo: null, starter: true, clubs };
fs.writeFileSync(OUT, `${JSON.stringify([league], null, 2)}\n`);
console.log(`${clubs.length} clubs, ${identities.length} players → ${path.relative(process.cwd(), OUT)}`);
